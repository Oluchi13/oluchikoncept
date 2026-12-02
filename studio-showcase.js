/* Oluchi Koncept — live studio display (Pictures of the Day carousel) */
(() => {
  const URL_ = "https://hmhqjfutgenaxuozdwuv.supabase.co";
  const KEY = "sb_publishable_b9JE2VwVm_Iutt7IKNT4Nw_7Fww-S-t"; // public key, safe in the browser

  const css = `
.oks{position:relative;isolation:isolate;display:flex;flex-direction:column;height:560px;width:100%;max-width:1100px;margin:32px auto;min-width:0;box-sizing:border-box;padding:28px 0 16px;overflow:hidden;background:#0e121b;border-radius:18px}
.oks[hidden]{display:none}
.oks:before{content:"";position:absolute;z-index:-1;top:28px;left:50%;width:430px;height:430px;transform:translateX(-50%);border:1px solid #438cff33;border-radius:50%;box-shadow:0 0 70px #438cff12}
.oks-title{margin:0;text-align:center;color:#f2d995;font:400 clamp(42px,5vw,58px)/1 'Allura',cursive;text-shadow:0 4px 24px #d7b56d2b}
.oks-title:after{content:"";display:block;width:130px;height:1px;margin:10px auto 0;background:linear-gradient(90deg,transparent,#438cff,transparent)}
.oks-stage{position:relative;flex:1;min-height:0;margin-top:12px;perspective:1100px;isolation:isolate}
.oks-card{position:absolute;top:50%;left:50%;margin:0;padding:0;overflow:hidden;border:1px solid #d9b56d66;border-radius:10px;background:#0e121b;box-shadow:0 24px 65px #0008;cursor:zoom-in;transition:transform .95s cubic-bezier(.2,.72,.18,1),opacity .8s ease,filter .8s ease}
.oks-card img{width:100%;height:100%;display:block;object-fit:contain}
.oks-card[data-pos="center"]{transform:translate(-50%,-50%);z-index:3}
.oks-card[data-pos="left"],.oks-card[data-pos="right"]{opacity:.72;filter:brightness(.62);z-index:1}
.oks-card[data-pos="left"]{transform:translate(-92%,-50%) rotateY(28deg) scale(.7)}
.oks-card[data-pos="right"]{transform:translate(-8%,-50%) rotateY(-28deg) scale(.7)}
.oks-card[data-pos="in"]{transform:translate(35%,-50%) rotateY(-35deg) scale(.5);opacity:0}
.oks-card[data-pos="out"]{transform:translate(-135%,-50%) rotateY(35deg) scale(.5);opacity:0;pointer-events:none}
@media(prefers-reduced-motion:reduce){.oks-card{transition:none}}
@media(max-width:620px){.oks{height:450px;padding-top:22px}.oks:before{top:22px}.oks-title{font-size:44px}}
.oks-view{border:1px solid #d9b56d55;border-radius:12px;background:#080a10f5;padding:12px;width:min(92vw,900px);color:#f3efe6}
.oks-view::backdrop{background:#000d}
.oks-view img{display:block;max-width:100%;max-height:76vh;margin:auto}
.oks-view button{display:block;margin:12px auto 0;background:#d9b56d;color:#111;border:0;border-radius:6px;padding:10px 24px;cursor:pointer}`;

  const api = async path => {
    const res = await fetch(`${URL_}/rest/v1/${path}`, { headers: { apikey: KEY }, cache: "no-store" });
    if (!res.ok) throw new Error(res.status);
    return res.json();
  };

  let root, stage, viewer, original;
  let items = [], head = 0, interval = 5, running = false, timer, visible = true, signature = "";
  const reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)");
  const cards = new Map();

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
    root.setAttribute("aria-label", "Pictures of the Day");
    root.innerHTML = `<h2 class="oks-title">Pictures of the Day</h2>
<div class="oks-stage"></div>
<dialog class="oks-view"><img alt=""><form method="dialog"><button>Close</button></form></dialog>`;
    original.after(root);
    stage = root.querySelector(".oks-stage");
    viewer = root.querySelector("dialog");
    viewer.addEventListener("close", schedule);
    new IntersectionObserver(([e]) => { visible = e.isIntersecting; schedule(); }).observe(root);
    new ResizeObserver(() => cards.forEach(fit)).observe(stage);
  }

  const item = n => items[((n % items.length) + items.length) % items.length];

  // Each card takes its picture's own shape, so portrait and landscape work is never cropped.
  function fit(el) {
    const img = el.firstChild;
    const ratio = img.naturalWidth ? img.naturalWidth / img.naturalHeight : .75;
    const width = Math.min(stage.clientWidth * (ratio > 1 ? .84 : .66), stage.clientHeight * .94 * ratio);
    el.style.width = `${width}px`;
    el.style.height = `${width / ratio}px`;
  }

  function makeCard(data) {
    const el = document.createElement("button");
    el.type = "button"; el.className = "oks-card"; el.dataset.pos = "in";
    const img = new Image(); img.decoding = "async";
    img.onload = () => fit(el);
    img.src = data.media_url; img.alt = data.title || "Studio work";
    el.append(img);
    el.onclick = () => {
      viewer.querySelector("img").src = img.src;
      viewer.querySelector("img").alt = img.alt;
      clearTimeout(timer); viewer.showModal();
    };
    stage.append(el); fit(el);
    void el.offsetWidth; // lets the entrance transition run
    return el;
  }

  function render() {
    const total = items.length, wanted = new Map();
    const add = (offset, pos) => {
      const data = item(head + offset);
      if (!wanted.has(data.id)) wanted.set(data.id, { data, pos });
    };
    if (running) {
      add(0, "center");
      if (total > 1) add(1, "right");
      if (total > 2) add(-1, "left");
    }
    cards.forEach((el, id) => {
      if (wanted.has(id)) return;
      cards.delete(id); el.dataset.pos = "out";
      setTimeout(() => el.remove(), 1000);
    });
    wanted.forEach(({ data, pos }, id) => {
      let el = cards.get(id);
      if (!el) cards.set(id, el = makeCard(data));
      if (el.firstChild.getAttribute("src") !== data.media_url) el.firstChild.src = data.media_url;
      el.dataset.pos = pos;
      el.tabIndex = pos === "center" ? 0 : -1;
      el.setAttribute("aria-label", `View ${data.title || "studio work"}`);
    });
  }

  function schedule() {
    clearTimeout(timer);
    // Automatic movement is disabled when the visitor requests reduced motion.
    if (running && !reduceMotion.matches && visible && !document.hidden && !viewer.open && items.length > 1)
      timer = setTimeout(() => { head = (head + 1) % items.length; render(); schedule(); }, interval * 1000);
  }

  async function sync() {
    try {
      const [[settings], list] = await Promise.all([
        api("studio_showcase_settings?id=eq.1&select=is_running,interval_seconds"),
        api("portfolio_items?is_showcase=eq.true&media_type=eq.image&select=id,title,media_url&order=sort_order.asc,created_at.desc,id.asc")
      ]);
      const next = JSON.stringify([settings, list]);
      if (next === signature) return;
      const current = items[head]?.id;
      signature = next; items = list;
      head = Math.max(0, list.findIndex(x => x.id === current));
      running = !!settings?.is_running && list.length > 0;
      interval = settings?.interval_seconds || 5;
      root.hidden = !running;
      original.style.display = running ? "none" : "";
      render(); schedule();
    } catch (err) { console.warn("Studio display unavailable", err); }
  }

  function init() {
    original = findOriginal();
    if (!original) return false;
    build(); sync();
    setInterval(() => document.hidden || sync(), 30000);
    document.addEventListener("visibilitychange", () => { if (!document.hidden) sync(); schedule(); });
    reduceMotion.addEventListener?.("change", schedule);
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
