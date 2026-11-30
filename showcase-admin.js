import { createClient } from "https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2/+esm";

const db = createClient("https://hmhqjfutgenaxuozdwuv.supabase.co", "sb_publishable_b9JE2VwVm_Iutt7IKNT4Nw_7Fww-S-t");
const $ = id => document.getElementById(id);
let items = [], settings = { is_running: false, interval_seconds: 6 };

const say = text => { $("msg").textContent = text; $("msg").hidden = !text; };
const check = ({ data, error }) => { if (error) throw error; return data; };
// Row-level security hides refused writes, so require a changed row back
const changed = res => { const d = check(res); if (!d.length) throw new Error("This account is not allowed to make that change."); return d; };

async function run(task) {
  document.querySelectorAll("button,input").forEach(e => e.disabled = true);
  try { await task(); }
  catch (e) { say(`Something went wrong: ${e.message}`); }
  finally {
    document.querySelectorAll("button,input").forEach(e => e.disabled = false);
    paintStatus();
  }
}

function paintStatus() {
  const live = settings.is_running && items.length > 0;
  $("status").textContent = live ? "● LIVE on your website" : items.length ? "Stopped" : "Upload pictures, then press Start.";
  $("start").disabled = live || !items.length;
  $("stop").disabled = !settings.is_running;
  $("clear").disabled = !items.length;
  $("speed").value = settings.interval_seconds;
  $("secs").textContent = settings.interval_seconds;
}

async function load() {
  settings = check(await db.from("studio_showcase_settings").select("*").eq("id", 1).single());
  items = check(await db.from("portfolio_items").select("*").eq("is_showcase", true).order("sort_order").order("created_at").order("id"));
  $("total").textContent = `${items.length} picture${items.length === 1 ? "" : "s"} on display`;
  $("grid").replaceChildren(...items.map(it => {
    const fig = document.createElement("figure");
    const img = Object.assign(document.createElement("img"), { src: it.media_url, alt: "", loading: "lazy" });
    const cap = Object.assign(document.createElement("figcaption"), { textContent: it.title });
    const del = Object.assign(document.createElement("button"), { className: "danger", textContent: "Delete" });
    del.onclick = () => confirm(`Delete "${it.title}" from the display?`) && run(async () => { await remove(it); await load(); say("Deleted."); });
    fig.append(img, cap, del); return fig;
  }));
  paintStatus();
}

const save = async patch => {
  changed(await db.from("studio_showcase_settings").update({ ...patch, updated_at: new Date().toISOString() }).eq("id", 1).select());
  await load();
};

// Shrink large photos so the website stays fast on mobile data
async function shrink(file) {
  if (file.type === "image/gif") return file;
  const bmp = await createImageBitmap(file);
  const scale = Math.min(1, 1600 / Math.max(bmp.width, bmp.height));
  const c = Object.assign(document.createElement("canvas"), { width: Math.round(bmp.width * scale), height: Math.round(bmp.height * scale) });
  c.getContext("2d").drawImage(bmp, 0, 0, c.width, c.height);
  const blob = await new Promise(r => c.toBlob(r, "image/webp", .86));
  return blob && blob.type === "image/webp" && blob.size < file.size ? blob : file;
}

async function upload(file) {
  const body = await shrink(file);
  const ext = body.type.split("/")[1].replace("jpeg", "jpg");
  const path = `showcase/${Date.now()}-${crypto.randomUUID().slice(0, 8)}.${ext}`;
  const bucket = db.storage.from("portfolio");
  check(await bucket.upload(path, body, { contentType: body.type }));
  const res = await db.from("portfolio_items").insert({
    title: file.name.replace(/\.[^.]+$/, "").replace(/[_-]+/g, " ").trim() || "Studio work",
    category: "Studio Showcase", media_type: "image",
    media_url: bucket.getPublicUrl(path).data.publicUrl,
    is_showcase: true, is_published: false
  }).select();
  if (res.error) { await bucket.remove([path]); throw res.error; }
}

async function remove(it) {
  // A picture that is also in the portfolio only leaves the display
  if (it.is_published) {
    changed(await db.from("portfolio_items").update({ is_showcase: false }).eq("id", it.id).select());
    return;
  }
  changed(await db.from("portfolio_items").delete().eq("id", it.id).select());
  const path = it.media_url.split("/object/public/portfolio/")[1];
  if (path) check(await db.storage.from("portfolio").remove([decodeURIComponent(path)]));
}

$("upload").onclick = () => run(async () => {
  const files = [...$("files").files], failed = [];
  if (!files.length) return say("Choose your pictures first.");
  for (const [i, f] of files.entries()) {
    say(`Uploading ${i + 1} of ${files.length}…`);
    try { await upload(f); } catch (e) { failed.push(`${f.name} (${e.message})`); }
  }
  $("files").value = ""; await load();
  say(failed.length ? `Not uploaded: ${failed.join(", ")}` : "Upload complete. Press Start if the display is stopped.");
});
$("start").onclick = () => run(async () => { await save({ is_running: true }); say("Started. Your website updates within 30 seconds."); });
$("stop").onclick = () => run(async () => { await save({ is_running: false }); say("Stopped. Your website updates within 30 seconds."); });
$("speed").oninput = e => $("secs").textContent = e.target.value;
$("speed").onchange = e => { const v = Number(e.target.value); run(async () => { await save({ interval_seconds: v }); say("Speed saved."); }); };
$("clear").onclick = () => confirm(`Delete all ${items.length} pictures from the display? This cannot be undone.`) && run(async () => {
  await save({ is_running: false });
  for (const it of [...items]) await remove(it);
  await load(); say("Display cleared.");
});

async function show() {
  const { data: { session } } = await db.auth.getSession();
  $("login").hidden = !!session; $("panel").hidden = !session;
  if (session) await run(load);
}
$("login").onsubmit = async e => {
  e.preventDefault(); say("Signing in…");
  const { error } = await db.auth.signInWithPassword({ email: $("email").value, password: $("password").value });
  if (error) return say(error.message);
  say(""); await show();
};
$("logout").onclick = async () => { await db.auth.signOut(); say(""); await show(); };
show();
