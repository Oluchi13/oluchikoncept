/* Oluchi Koncept — live studio display (three curved screens) */
(() => {
  const URL_ = "https://hmhqjfutgenaxuozdwuv.supabase.co";
  const KEY = "sb_publishable_b9JE2VwVm_Iutt7IKNT4Nw_7Fww-S-t"; // public key, safe in the browser
  const SLIDE_MS = 1300;
  const SLOTS = [[0, .312], [.321, .679], [.688, 1]]; // screen 3, screen 2, screen 1
  const reduce = matchMedia("(prefers-reduced-motion: reduce)");

  const css = `
.oks{position:relative;width:100%;max-width:1100px;margin:32px auto;min-width:0;container-type:inline-size;color:#f3efe6;font-family:inherit;box-sizing:border-box}
.oks[hidden]{display:none}
.oks-head,.oks-foot{display:flex;justify-content:space-between;align-items:center;gap:12px;font-size:11px;letter-spacing:.2em;text-transform:uppercase;color:#9a9ca6}
.oks-live{display:flex;align-items:center;gap:8px;color:#eed595}
.oks-live i{width:7px;height:7px;border-radius:50%;background:#4a90ff;box-shadow:0 0 12px 3px #4a90ff99;animation:oks-p 2s ease-in-out infinite}
@keyframes oks-p{50%{opacity:.35}}
.oks-stage{position:relative;aspect-ratio:4/3.5;margin:14px 0;overflow:hidden;isolation:isolate}
@container (min-width:700px){.oks-stage{aspect-ratio:16/8}}
.oks-card{position:absolute;inset:0;border:0;padding:0;margin:0;background:#10151f;cursor:zoom-in;will-change:clip-path}
.oks-pane{position:absolute;top:0;bottom:0;overflow:hidden}
.oks-pane img{position:absolute;inset:0;width:100%;height:100%;display:block}
.oks-bg{object-fit:cover;filter:blur(18px) brightness(.5);transform:scale(1.2)}
.oks-fg{object-fit:contain;padding:9% 2%;box-sizing:border-box}
.oks-pane:after{content:"";position:absolute;inset:0;background:linear-gradient(180deg,#0a0d1355,transparent 25% 75%,#0a0d1388);box-shadow:inset 0 0 40px #0006}
.oks-lines{position:absolute;inset:0;width:100%;height:100%;pointer-events:none;z-index:2}
.oks-title{font-family:"Cormorant Garamond",Georgia,serif;font-style:italic;font-size:22px;letter-spacing:0;text-transform:none;color:#eed595;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.oks-count{white-space:nowrap}
.oks-view{border:1px solid #d9b56d55;border-radius:12px;background:#080a10f5;padding:12px;width:min(92vw,900px);color:#f3efe6}
.oks-view::backdrop{background:#000d}
.oks-view img{display:block;max-width:100%;max-height:76vh;margin:auto}
.oks-view button{display:block;margin:12px auto 0;background:#d9b56d;color:#111;border:0;border-radius:6px;padding:10px 24px;cursor:pointer}`;

  // Screen outline, following the sketch (x and y run 0..1)
  const lerp = (a, b, t) => a + (b - a) * t;
  const [a, b] = [SLOTS[0][1], SLOTS[2][0]];
  const arc = x => Math.sin(Math.PI * Math.min(1, Math.max(0, (x - a) / (b - a))));
  const top = x => x < a ? lerp(.15, .035, x / a) : x > b ? .065 : lerp(.035, .065, (x - a) / (b - a)) - arc(x) * .03;
  const bottom = x => x > b ? lerp(.945, .85, (x - b) / (1 - b)) : x < a ? .955 : lerp(.955, .945, (x - a) / (b - a)) + arc(x) * .04;

  // Left/right edge of a card at position p (-1 = gone left, 0..2 = screens, 3 = waiting right)
  const edges = p => {
    const all = [[-.321, -.009], ...SLOTS, [1.009, 1.321]];
    const i = Math.min(3, Math.max(0, Math.floor(p + 1))), t = p + 1 - i;
    return [lerp(all[i][0], all[i + 1][0], t), lerp(all[i][1], all[i + 1][1], t)];
  };
  const outline = (l, r) => {
    const xs = Array.from({ length: 17 }, (_, i) => lerp(l, r, i / 16));
    return [xs.map(x => [x, top(x)]), xs.reverse().map(x => [x, bottom(x)])].flat();
  };

  const api = async path => {
    const res = await fetch(`${URL_}/rest/v1/${path}`, { headers: { apikey: KEY }, cache: "no-store" });
    if (!res.ok) throw new Error(res.status);
    return res.json();
  };

  let root, stage, titleEl, countEl, viewer, original;
  let items = [], cards = [], head = 0, interval = 6, running = false, timer, busy = false, visible = true, signature = "";

  function findOriginal() {
    const marked = document.querySelector("[data-studio-showcase]");
    if (marked) return marked;
    const has = (el, s) => el.textContent.replace(/\s+/g, " ").toLowerCase().includes(s);
    let el = [...document.querySelectorAll("body *:not(script):not(style)")]
      .reverse().find(e => has(e, "point of view"));
    while (el && el !== document.body && !has(el, "interface / 001")) el = el.parentElement;
    return el && el !== document.body && !has(el, "start a digital project") ? el : null;
  }

  function build() {
    document.head.append(Object.assign(document.createElement("style"), { textContent: css }));
    root = document.createElement("section");
    root.className = "oks"; root.hidden = true;
    root.setAttribute("aria-label", "Current studio work");
    root.innerHTML = `<div class="oks-head"><span class="oks-live"><i></i>Now in the studio</span><span>OK / Current work</span></div>
<div class="oks-stage"><svg class="oks-lines" viewBox="0 0 1000 1000" preserveAspectRatio="none" aria-hidden="true"></svg></div>
<div class="oks-foot"><span class="oks-title"></span><span class="oks-count"></span></div>
<dialog class="oks-view"><img alt=""><form method="dialog"><button>Close</button></form></dialog>`;
    original.after(root);
    stage = root.querySelector(".oks-stage");
    titleEl = root.querySelector(".oks-title");
    countEl = root.querySelector(".oks-count");
    viewer = root.querySelector("dialog");
    viewer.addEventListener("close", schedule);
    root.querySelector("svg").innerHTML = SLOTS.map(([l, r]) =>
      `<polygon points="${outline(l, r).map(([x, y]) => `${x * 1000},${y * 1000}`).join(" ")}" fill="none" stroke="#d9b56d" stroke-opacity=".65" stroke-width="1.2" vector-effect="non-scaling-stroke"/>`).join("");
    new IntersectionObserver(([e]) => { visible = e.isIntersecting; schedule(); }).observe(root);
  }

  const item = n => items[((n % items.length) + items.length) % items.length];

  function place(card, p) {
    card.p = p;
    const [l, r] = edges(p);
    card.el.style.clipPath = `polygon(${outline(l, r).map(([x, y]) => `${x * 100}% ${y * 100}%`).join(",")})`;
    card.pane.style.left = `${l * 100}%`;
    card.pane.style.width = `${(r - l) * 100}%`;
  }

  function makeCard(data, p) {
    const el = document.createElement("button");
    el.type = "button"; el.className = "oks-card";
    el.setAttribute("aria-label", `View ${data.title}`);
    const pane = document.createElement("span"); pane.className = "oks-pane";
    for (const cls of ["oks-bg", "oks-fg"]) {
      const img = new Image(); img.className = cls; img.src = data.media_url; img.alt = ""; img.decoding = "async";
      pane.append(img);
    }
    el.append(pane);
    el.onclick = () => {
      viewer.querySelector("img").src = data.media_url;
      viewer.querySelector("img").alt = data.title;
      clearTimeout(timer); viewer.showModal();
    };
    stage.prepend(el);
    const card = { el, pane, data }; place(card, p); return card;
  }

  function caption() {
    const n = (head + 1) % items.length;
    titleEl.textContent = item(n).title;
    countEl.textContent = `${String(n + 1).padStart(2, "0")} / ${String(items.length).padStart(2, "0")}`;
  }

  function render() {
    cards.forEach(c => c.el.remove());
    head %= items.length;
    // screen 3 holds the oldest picture, screen 1 the newest
    cards = [0, 1, 2].map(i => makeCard(item(head + i), i));
    caption(); busy = false;
  }

  function schedule() {
    clearTimeout(timer);
    if (running && visible && !document.hidden && !viewer.open && items.length > 1)
      timer = setTimeout(shift, interval * 1000);
  }

  async function shift() {
    if (busy) return;
    busy = true;
    const data = item(head + 3), mine = signature;
    const probe = new Image(); probe.src = data.media_url;
    try { await probe.decode(); } catch { /* slow or broken image: carry on */ }
    if (mine !== signature || !running) { busy = false; return; }
    const moving = [...cards, makeCard(data, 3)], from = moving.map(c => c.p);
    const duration = reduce.matches ? 0 : SLIDE_MS, start = performance.now();
    const frame = now => {
      if (mine !== signature) return;
      const t = duration ? Math.min(1, Math.max(0, (now - start) / duration)) : 1;
      const e = t < .5 ? 4 * t ** 3 : 1 - (-2 * t + 2) ** 3 / 2; // ease in-out
      moving.forEach((c, i) => place(c, from[i] - e));
      if (t < 1) return requestAnimationFrame(frame);
      moving[0].el.remove();
      cards = moving.slice(1); head = (head + 1) % items.length;
      busy = false; caption(); schedule();
    };
    requestAnimationFrame(frame);
  }

  async function sync() {
    try {
      const [[settings], list] = await Promise.all([
        api("studio_showcase_settings?id=eq.1&select=is_running,interval_seconds"),
        api("portfolio_items?is_showcase=eq.true&media_type=eq.image&select=id,title,media_url&order=sort_order.asc,created_at.asc,id.asc")
      ]);
      const next = JSON.stringify([settings, list]);
      if (next === signature) return;
      signature = next; items = list;
      running = !!settings?.is_running && list.length > 0;
      interval = settings?.interval_seconds || 6;
      clearTimeout(timer);
      root.hidden = !running;
      original.style.display = running ? "none" : "";
      if (running) { render(); schedule(); }
    } catch (err) { console.warn("Studio display unavailable", err); }
  }

  function init() {
    original = findOriginal();
    if (!original) return false;
    build(); sync();
    setInterval(() => document.hidden || sync(), 30000);
    document.addEventListener("visibilitychange", () => { if (!document.hidden) sync(); schedule(); });
    return true;
  }

  const boot = () => {
    if (init()) return;
    const watch = new MutationObserver(() => { if (init()) watch.disconnect(); });
    watch.observe(document.body, { childList: true, subtree: true });
    setTimeout(() => watch.disconnect(), 15000);
  };
  document.readyState === "loading" ? document.addEventListener("DOMContentLoaded", boot) : boot();
})();
