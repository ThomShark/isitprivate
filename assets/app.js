(async function(){
"use strict";
const D = await fetch("data/landscape.json").then(r => { if (!r.ok) throw new Error("data/landscape.json: " + r.status); return r.json(); });
const COLS = D.cols, PRODUCTS = D.products, SRC = D.sources;
const dateText = iso => new Date(iso + "T00:00:00Z").toLocaleDateString("en-GB", { day: "numeric", month: "long", year: "numeric", timeZone: "UTC" });
const checkedOf = p => p.checked || D.checked; // Same as checkedOf in build.mjs
const DATE = dateText(D.checked);
const SINCE = PRODUCTS.some(p => checkedOf(p) > D.checked) ? ", with some setups rechecked since" : ""; // Same as SINCE in build.mjs
const TIE = COLS.filter(c => c.g === "tie"), TAKE = COLS.filter(c => c.g === "take");
const byId = {}; PRODUCTS.forEach(p => { byId[p.id] = p; });
const colByKey = {}; COLS.forEach(c => { colByKey[c.key] = c; });
const QTEXT = { tie: "Who can tie what you asked to you?", take: "Who can take it away?" };
const $ = s => document.querySelector(s);
const esc = s => String(s).replace(/[&<>"']/g, ch => ({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[ch]));
const avg = (p, cols) => cols.reduce((a, c) => a + p.s[c.key], 0) / cols.length;
const one = v => (Math.round(v * 10) / 10).toFixed(1);
const full = p => p.mode ? p.name + ", " + p.mode : p.name;
const icon = (id, cls) => '<svg aria-hidden="true"' + (cls ? ' class="' + cls + '"' : '') + '><use href="#' + id + '"/></svg>';
const host = u => { try { return new URL(u).hostname.replace(/^www\./, ""); } catch (e) { return ""; } };
const slug = n => n.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, ""); // Same as slug in build.mjs

/* ---------- Table (its markup, the statements and the shutdown list are pre-rendered by build.mjs) ---------- */
function setupTable() {
  const sc = $("#scroller"), card = sc.parentElement;
  const update = () => {
    sc.classList.toggle("scrolled", sc.scrollLeft > 2);
    card.classList.toggle("more", sc.scrollLeft + sc.clientWidth < sc.scrollWidth - 2);
  };
  sc.addEventListener("scroll", update, { passive: true });
  if (window.ResizeObserver) new ResizeObserver(update).observe(sc); else window.addEventListener("resize", update);
  update();
  setupSummaryTip(sc);
}
// Each setup's one-line summary shows under its name on hover or keyboard focus, so the name column stays one line a row.
// Touch skips it: a tap opens the sheet, which leads with the same summary.
function setupSummaryTip(sc) {
  const tip = document.createElement("div");
  tip.className = "tip rtip"; tip.hidden = true; tip.setAttribute("aria-hidden", "true");
  document.body.appendChild(tip);
  let cur = null, next = null, timer = 0, hiddenAt = 0;
  const show = a => {
    clearTimeout(timer); cur = a; next = null;
    tip.textContent = a.querySelector(".reason").textContent;
    tip.hidden = false;
    const r = a.getBoundingClientRect(), n = a.querySelector(".pn").getBoundingClientRect();
    const below = r.bottom + 6, above = r.top - tip.offsetHeight - 6;
    tip.style.left = Math.max(8, Math.min(n.left, window.innerWidth - tip.offsetWidth - 8)) + "px";
    tip.style.top = (below + tip.offsetHeight > window.innerHeight - 8 && above > 0 ? above : below) + "px";
  };
  const hide = () => {
    clearTimeout(timer); next = null;
    if (cur) { cur = null; tip.hidden = true; hiddenAt = Date.now(); }
  };
  // A short delay keeps it from flashing as the pointer crosses the column; moving between names swaps it at once.
  const soon = a => {
    clearTimeout(timer); next = a;
    if (cur || Date.now() - hiddenAt < 300) show(a); else timer = setTimeout(() => show(a), 250);
  };
  const tbl = $("#table");
  tbl.addEventListener("pointerover", e => {
    const a = e.target.closest(".pname");
    if (a && a !== cur && a !== next && e.pointerType !== "touch") soon(a);
  });
  tbl.addEventListener("pointerout", e => {
    const a = e.target.closest(".pname");
    if (a && !a.contains(e.relatedTarget)) hide();
  });
  tbl.addEventListener("focusin", e => {
    const a = e.target.closest(".pname");
    if (a && a.matches(":focus-visible")) show(a);
  });
  tbl.addEventListener("focusout", hide);
  tbl.addEventListener("click", hide);
  sc.addEventListener("scroll", hide, { passive: true });
  window.addEventListener("scroll", hide, { passive: true });
  document.addEventListener("keydown", e => { if (e.key === "Escape" && cur) hide(); });
}

/* ---------- Sheet ---------- */
const sheet = $("#sheet"), scrim = $("#scrim"), body = $("#sheet-body"), ctxEl = $("#sheet-ctx");
let opener = null, state = null;

function srcList(keys) {
  if (!keys || !keys.length) return '<p class="nosrc">No single page states this. It follows from how the service is built.</p>';
  return '<ul class="srcs">' + keys.map(k => {
    const s = SRC[k]; if (!s) return "";
    return '<li><a href="' + esc(s[1]) + '" target="_blank" rel="noopener"><span><span class="st">' + esc(s[0]) + '</span><span class="sd">' + esc(host(s[1])) + '</span></span>' + icon("i-out") + '</a></li>';
  }).join("") + '</ul>';
}
function cellHTML(p, c) {
  const s = p.s[c.key], i = COLS.indexOf(c);
  const prev = COLS[(i - 1 + COLS.length) % COLS.length], next = COLS[(i + 1) % COLS.length];
  return '<h2 class="sh-title" id="sheet-title">' + esc(c.name) + '</h2>' +
    '<p class="sh-q">' + esc(c.q) + '</p>' +
    '<div class="sh-score"><span class="tile big s' + s + '" aria-hidden="true">' + s + '</span><div><p class="sh-of">' + s + ' out of 5</p><p class="sh-means">' + esc(c.r[s] || "") + '</p></div></div>' +
    '<h3 class="sh-h">Why</h3><p class="sh-p">' + esc(p.w[c.key]) + '</p>' +
    '<h3 class="sh-h">Sources</h3>' + srcList(p.src[c.key]) +
    '<p class="sh-checked">Checked ' + dateText(checkedOf(p)) + '.</p>' +
    '<div class="sh-links"><button class="chip" type="button" data-prod="' + p.id + '">All scores for ' + esc(full(p)) + '</button>' +
    '<button class="chip" type="button" data-col="' + c.key + '">' + esc(c.name) + ' for every setup</button></div>' +
    '<div class="sh-nav"><button class="navbtn" type="button" data-p="' + p.id + '" data-c="' + prev.key + '">' + icon("i-left") + esc(prev.name) + '</button>' +
    '<button class="navbtn" type="button" data-p="' + p.id + '" data-c="' + next.key + '">' + esc(next.name) + icon("i-right") + '</button></div>';
}
function productHTML(p) {
  const list = cols => '<ul class="plist">' + cols.map(c => '<li><button class="prow" type="button" data-p="' + p.id + '" data-c="' + c.key + '">' +
    '<span class="tile s' + p.s[c.key] + '" aria-hidden="true">' + p.s[c.key] + '</span>' +
    '<span><span class="pr-n">' + esc(c.name) + '<span class="sr">: ' + p.s[c.key] + ' out of 5</span></span><span class="pr-w">' + esc(p.w[c.key]) + '</span></span></button></li>').join("") + '</ul>';
  const keys = [];
  COLS.forEach(c => (p.src[c.key] || []).forEach(k => { if (keys.indexOf(k) < 0) keys.push(k); }));
  (p.notes || []).forEach(n => (n[1] || []).forEach(k => { if (keys.indexOf(k) < 0) keys.push(k); }));
  return '<h2 class="sh-title" id="sheet-title">' + esc(p.name) + (p.mode ? ' <span class="pm">' + esc(p.mode) + '</span>' : '') + '</h2>' +
    '<p class="sh-q">' + esc(p.reason) + '</p>' +
    '<div class="stats"><div class="stat"><b>' + one(avg(p, TIE)) + '</b><span>Average on who can tie it to you</span></div>' +
    '<div class="stat"><b>' + one(avg(p, TAKE)) + '</b><span>Average on who can take it away</span></div></div>' +
    '<h3 class="sh-h">Setup scored</h3><p class="sh-m">' + esc(p.setup) + '</p>' +
    '<h3 class="sh-h">If the company quits</h3><p class="sh-m">' + esc(p.quits) + '</p>' +
    '<h3 class="sh-h">' + esc(QTEXT.tie) + '</h3>' + list(TIE) +
    '<h3 class="sh-h">' + esc(QTEXT.take) + '</h3>' + list(TAKE) +
    ((p.notes && p.notes.length) ? '<h3 class="sh-h">Notes</h3><ul class="limits">' + p.notes.map(n => '<li>' + esc(n[0]) + '</li>').join("") + '</ul>' : '') +
    '<h3 class="sh-h">Sources</h3>' + srcList(keys) +
    '<p class="sh-checked">Checked ' + dateText(checkedOf(p)) + '.</p>' +
    '<div class="sh-links">' + p.name.split(" / ").map(n => '<a class="chip" href="/' + slug(n) + '">Page for ' + esc(n) + '</a>').join("") + '</div>';
}
function columnHTML(c) {
  const lv = Object.keys(c.r).map(Number).sort((a, b) => b - a);
  const ranked = PRODUCTS.slice().sort((a, b) => b.s[c.key] - a.s[c.key]);
  return '<h2 class="sh-title" id="sheet-title">' + esc(c.name) + '</h2>' +
    '<p class="sh-q">' + esc(c.q) + '</p>' +
    '<h3 class="sh-h">What each score means</h3><ul class="levels">' + lv.map(v => '<li><span class="sw s' + v + '" aria-hidden="true">' + v + '</span><span><span class="sr">' + v + ': </span>' + esc(c.r[v]) + '</span></li>').join("") + '</ul>' +
    '<h3 class="sh-h">Every setup</h3><ul class="plist">' + ranked.map(p => '<li><button class="prow" type="button" data-p="' + p.id + '" data-c="' + c.key + '">' +
      '<span class="tile s' + p.s[c.key] + '" aria-hidden="true">' + p.s[c.key] + '</span>' +
      '<span><span class="pr-n">' + esc(full(p)) + '<span class="sr">: ' + p.s[c.key] + ' out of 5</span></span><span class="pr-w">' + esc(p.w[c.key]) + '</span></span></button></li>').join("") + '</ul>' +
    '<p class="sh-checked">Checked ' + DATE + SINCE + '.</p>';
}
function chooserHTML(ids) {
  return '<h2 class="sh-title" id="sheet-title">Same spot on the map</h2>' +
    '<p class="sh-q">These setups have the same two averages.</p><ul class="plist" style="margin-top:18px">' +
    ids.map(id => { const p = byId[id]; return '<li><button class="prow" type="button" data-prod="' + p.id + '"><span class="tile s' + Math.round(avg(p, TIE)) + '" aria-hidden="true">' + one(avg(p, TIE)) + '</span><span><span class="pr-n">' + esc(full(p)) + '</span><span class="pr-w">' + esc(p.reason) + '</span></span></button></li>'; }).join("") + '</ul>';
}

function mark(st) {
  document.querySelectorAll(".tile.on,.pname.on,.chead.on").forEach(e => e.classList.remove("on"));
  if (!st) return;
  if (st.t === "cell") { const e = document.querySelector('#table .tile[data-p="' + st.p + '"][data-c="' + st.c + '"]'); if (e) e.classList.add("on"); }
  if (st.t === "prod") { const e = document.querySelector('#table .pname[data-prod="' + st.p + '"]'); if (e) e.classList.add("on"); }
  if (st.t === "col") document.querySelectorAll('#table .chead[data-col="' + st.c + '"]').forEach(e => e.classList.add("on"));
}
function setHash(h) {
  try { history.replaceState(null, "", h ? "#" + h : location.pathname + location.search); } catch (e) {}
}
function lock(on) {
  // Hiding the page's scrollbar would widen the page and shift it sideways, so hold its width as padding.
  const root = document.documentElement, sbw = on ? window.innerWidth - root.clientWidth : 0;
  root.style.paddingRight = sbw > 0 ? sbw + "px" : "";
  root.classList.toggle("locked", on);
}
function show(ctx, html, st, trigger) {
  ctxEl.textContent = ctx;
  body.innerHTML = html;
  body.scrollTop = 0;
  if (sheet.hidden) {
    opener = trigger || document.activeElement;
    lock(true);
    sheet.hidden = false; scrim.hidden = false;
  }
  state = st; mark(st); setHash(st.h);
  const t = $("#sheet-title"); if (t) { t.setAttribute("tabindex", "-1"); t.focus({ preventScroll: true }); }
}
function close() {
  if (sheet.hidden) return;
  sheet.hidden = true; scrim.hidden = true;
  lock(false);
  mark(null); state = null; setHash("");
  if (opener && document.contains(opener)) opener.focus({ preventScroll: true });
  opener = null;
}
function openCell(pid, key, trigger) {
  const p = byId[pid], c = colByKey[key]; if (!p || !c) return;
  show(full(p) + " · " + (c.g === "tie" ? "Tie it to you" : "Take it away"), cellHTML(p, c), { t: "cell", p: pid, c: key, h: pid + "." + key }, trigger);
}
function openProduct(pid, trigger) {
  const p = byId[pid]; if (!p) return;
  show(D.groupNames[p.group], productHTML(p), { t: "prod", p: pid, h: pid }, trigger);
}
function openColumn(key, trigger) {
  const c = colByKey[key]; if (!c) return;
  show(QTEXT[c.g], columnHTML(c), { t: "col", c: key, h: "col." + key }, trigger);
}
function openChooser(ids, trigger) {
  show("Map", chooserHTML(ids), { t: "pick", h: "" }, trigger);
}
function route(e) {
  const b = e.target.closest("button,a[data-prod],[data-pick]"); if (!b) return;
  if (b.tagName === "A") {
    // Product names link to their page. A plain click opens the sheet; a modified click goes to the page.
    if (e.ctrlKey || e.metaKey || e.shiftKey || e.altKey || e.button) return;
    e.preventDefault();
  }
  if (b.dataset.p && b.dataset.c) openCell(b.dataset.p, b.dataset.c, b);
  else if (b.dataset.prod) openProduct(b.dataset.prod, b);
  else if (b.dataset.col) openColumn(b.dataset.col, b);
}
document.addEventListener("click", e => {
  if (e.target.closest("#sheet-close") || e.target === scrim) { close(); return; }
  if (e.target.closest("#table, #sheet-body, #stmts")) route(e);
});
document.addEventListener("keydown", e => {
  if (sheet.hidden) return;
  if (e.key === "Escape") { e.preventDefault(); close(); return; }
  if (state && state.t === "cell" && (e.key === "ArrowLeft" || e.key === "ArrowRight") && !e.target.closest("a")) {
    const i = COLS.findIndex(c => c.key === state.c);
    const n = COLS[(i + (e.key === "ArrowRight" ? 1 : -1) + COLS.length) % COLS.length];
    e.preventDefault(); openCell(state.p, n.key);
  }
  if (e.key === "Tab") {
    const f = Array.from(sheet.querySelectorAll('a[href],button:not([disabled]),[tabindex]:not([tabindex="-1"])')).filter(x => x.offsetParent !== null);
    if (!f.length) return;
    const first = f[0], last = f[f.length - 1];
    if (e.shiftKey && (document.activeElement === first || !sheet.contains(document.activeElement))) { e.preventDefault(); last.focus(); }
    else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus(); }
  }
});

/* ---------- Map ---------- */
const canvas = document.createElement("canvas");
const g2 = canvas.getContext("2d");
const FONT = getComputedStyle(document.documentElement).getPropertyValue("--font").trim(); // Same font as the map's labels
function textW(t, size, weight) {
  g2.font = (weight || 500) + " " + (size || 12.5) + "px " + FONT;
  return g2.measureText(t).width;
}
const DIRS = {
  r: [1, 0, "start"], l: [-1, 0, "end"], t: [0, -1, "middle"], b: [0, 1, "middle"],
  tr: [0.8, -0.8, "start"], br: [0.8, 0.8, "start"], tl: [-0.8, -0.8, "end"], bl: [-0.8, 0.8, "end"]
};
function drawMap() {
  const wrapEl = $("#mapplot"); if (!wrapEl) return;
  const W = Math.max(640, Math.round(wrapEl.clientWidth || 640));
  const H = Math.round(Math.max(420, Math.min(600, W * 0.54)));
  const m = { l: 60, r: 22, t: 46, b: 58 }; // Room above the top row so its labels can sit over their dots
  const pw = W - m.l - m.r, ph = H - m.t - m.b;
  const X = v => m.l + (v / 5) * pw, Y = v => m.t + (1 - v / 5) * ph;
  const FS = 12.5, ASC = 9.4, DESC = 3.4;
  const boxes = [];
  const hit = (a, b) => a.x0 < b.x1 && a.x1 > b.x0 && a.y0 < b.y1 && a.y1 > b.y0;
  let s = '<svg width="' + W + '" height="' + H + '" viewBox="0 0 ' + W + ' ' + H + '" role="group" aria-label="Map of the ' + PRODUCTS.length + ' setups. Across: harder to tie a prompt to you. Up: harder to take the service away.">';
  for (let v = 0; v <= 5; v++) {
    s += '<line class="grid" x1="' + X(v) + '" y1="' + m.t + '" x2="' + X(v) + '" y2="' + (m.t + ph) + '"/>';
    s += '<line class="grid" x1="' + m.l + '" y1="' + Y(v) + '" x2="' + (m.l + pw) + '" y2="' + Y(v) + '"/>';
    s += '<text class="tick" x="' + X(v) + '" y="' + (m.t + ph + 20) + '" text-anchor="middle">' + v + '</text>';
    s += '<text class="tick" x="' + (m.l - 12) + '" y="' + (Y(v) + 4) + '" text-anchor="end">' + v + '</text>';
  }
  s += '<line class="mid" x1="' + X(2.5) + '" y1="' + m.t + '" x2="' + X(2.5) + '" y2="' + (m.t + ph) + '"/>';
  s += '<line class="mid" x1="' + m.l + '" y1="' + Y(2.5) + '" x2="' + (m.l + pw) + '" y2="' + Y(2.5) + '"/>';
  s += '<line class="axis" x1="' + m.l + '" y1="' + (m.t + ph) + '" x2="' + (m.l + pw) + '" y2="' + (m.t + ph) + '"/>';
  s += '<line class="axis" x1="' + m.l + '" y1="' + m.t + '" x2="' + m.l + '" y2="' + (m.t + ph) + '"/>';
  s += '<text class="axt" x="' + (m.l + pw / 2) + '" y="' + (H - 12) + '" text-anchor="middle">Harder to tie a prompt to you →</text>';
  s += '<text class="axt" transform="translate(18 ' + (m.t + ph / 2) + ') rotate(-90)" text-anchor="middle">Harder to take away →</text>';

  const pts = PRODUCTS.map(p => ({ p: p, x: avg(p, TIE), y: avg(p, TAKE) }));
  const merge = list => {
    const out = [];
    list.forEach(d => {
      const k = d.x.toFixed(3) + "," + d.y.toFixed(3);
      let mk = out.find(o => o.k === k);
      if (!mk) { mk = { k: k, x: d.x, y: d.y, ps: [] }; out.push(mk); }
      mk.ps.push(d.p);
    });
    return out;
  };
  const markers = merge(pts.filter(d => d.p.group !== "main"));
  const mains = merge(pts.filter(d => d.p.group === "main"));
  const all = markers.concat(mains);
  all.forEach(mk => { mk.px = X(mk.x); mk.py = Y(mk.y); boxes.push({ x0: mk.px - 8, x1: mk.px + 8, y0: mk.py - 8, y1: mk.py + 8, dot: true }); });

  // Each quadrant label sits in its outer corner unless a dot is there, then moves in beside the midline.
  const quads = [
    ["Private and hard to stop", X(5) - 10, [m.t + 20, Y(2.5) - 10], "end", "hot"],
    ["Hard to stop, not private", X(0) + 10, [m.t + 20, Y(2.5) - 10], "start"],
    ["Private, easy to stop", X(5) - 10, [m.t + ph - 12, Y(2.5) + 20], "end"],
    ["Neither", X(0) + 10, [m.t + ph - 12, Y(2.5) + 20], "start"]
  ];
  quads.forEach(q => {
    const w = textW(q[0], 13, 600);
    const x0 = q[3] === "end" ? q[1] - w : q[1];
    const box = y => ({ x0: x0 - 3, x1: x0 + w + 3, y0: y - 11, y1: y + 4 });
    const y = q[2].find(v => !boxes.some(o => hit(box(v), o))) || q[2][0];
    boxes.push(box(y));
    s += '<text class="quad' + (q[4] ? " " + q[4] : "") + '" x="' + q[1] + '" y="' + y + '" text-anchor="' + q[3] + '">' + esc(q[0]) + '</text>';
  });

  let labels = "";
  if (mains.length) {
    const xs = mains.map(d => d.px), y = mains[0].py;
    const x0 = Math.min.apply(null, xs) - 7, x1 = Math.max.apply(null, xs) + 7, by = y - 15;
    labels += '<path class="brk" d="M' + x0 + ' ' + (by + 6) + 'V' + by + 'H' + x1 + 'V' + (by + 6) + '"/>';
    const names = mains.slice().sort((a, b) => a.x - b.x).reduce((a, d) => a.concat(d.ps.map(p => p.name)), []);
    const half = Math.ceil(names.length / 2);
    const l1 = names.slice(0, half).join(", ") + ",", l2 = names.slice(half).join(", ");
    const lx = Math.max(m.l + 6, x0);
    const w = Math.max(textW(l1), textW(l2));
    labels += '<text class="lab mute" x="' + lx + '" y="' + (by - 24) + '">' + esc(l1) + '</text>';
    labels += '<text class="lab mute" x="' + lx + '" y="' + (by - 8) + '">' + esc(l2) + '</text>';
    boxes.push({ x0: lx - 3, x1: lx + w + 3, y0: by - 24 - ASC - 2, y1: by + 2 });
  }

  const PREF = D.mapPref;
  const order = markers.slice().sort((a, b) => (b.y - a.y) || (b.x - a.x));
  order.forEach(mk => {
    const text = mk.ps.map(p => p.map || p.name).join(", ");
    const w = textW(text);
    const pref = (PREF[mk.ps[0].id] || []).concat(["r", "l", "t", "b", "tr", "br", "tl", "bl"]);
    const seen = {}; const dirs = pref.filter(d => !seen[d] && (seen[d] = 1));
    let pick = null;
    const tries = [];
    [11, 28, 46].forEach(dist => dirs.forEach(d => tries.push([d, dist])));
    for (const tr of tries) {
      const dv = DIRS[tr[0]], dist = tr[1];
      const ax = mk.px + dv[0] * dist, ay = mk.py + dv[1] * dist;
      let base = dv[1] < 0 ? ay - 1 : dv[1] > 0 ? ay + ASC + 1 : ay + ASC / 2 - 1;
      let x0 = dv[2] === "start" ? ax : dv[2] === "end" ? ax - w : ax - w / 2;
      const bx = { x0: x0 - 3, x1: x0 + w + 3, y0: base - ASC - 2, y1: base + DESC + 2 };
      if (bx.x0 < m.l + 2 || bx.x1 > W - 4 || bx.y0 < 4 || bx.y1 > m.t + ph - 2) continue;
      if (boxes.some(o => hit(bx, o) && !(o.dot && o.x0 === mk.px - 8 && o.y0 === mk.py - 8))) continue;
      pick = { ax: ax, ay: ay, base: base, anchor: dv[2], bx: bx, dist: dist, dv: dv };
      break;
    }
    if (!pick) {
      const dv = DIRS.r;
      pick = { ax: mk.px + 11, ay: mk.py, base: mk.py + ASC / 2 - 1, anchor: "start", bx: { x0: mk.px + 8, x1: mk.px + 11 + w, y0: mk.py - 8, y1: mk.py + 6 }, dist: 11, dv: dv };
    }
    boxes.push(pick.bx);
    if (pick.dist > 11) {
      const len = Math.hypot(pick.dv[0], pick.dv[1]) || 1, ux = pick.dv[0] / len, uy = pick.dv[1] / len;
      labels += '<line class="lead" x1="' + (mk.px + ux * 8) + '" y1="' + (mk.py + uy * 8) + '" x2="' + (pick.ax - ux * 3) + '" y2="' + (pick.ay - uy * 3) + '"/>';
    }
    labels += '<text class="lab" x="' + pick.ax + '" y="' + pick.base + '" text-anchor="' + pick.anchor + '">' + esc(text) + '</text>';
  });
  s += labels;

  all.forEach((mk, i) => {
    const ids = mk.ps.map(p => p.id);
    const name = mk.ps.map(full).join(", ");
    s +='<g class="pt" tabindex="0" role="button" data-ids="' + ids.join(" ") + '" aria-label="' + esc(name + ". " + one(mk.x) + " on tying a prompt to you, " + one(mk.y) + " on taking it away.") + '">' +
      '<circle cx="' + mk.px + '" cy="' + mk.py + '" r="16" fill="transparent"/>' +
      '<circle class="ring" cx="' + mk.px + '" cy="' + mk.py + '" r="11" fill="none" stroke="transparent"/>' +
      '<circle class="dot" cx="' + mk.px + '" cy="' + mk.py + '" r="6"/></g>';
  });
  s += '</svg>';
  wrapEl.innerHTML = s;
}
function mapTarget(e) { return e.target.closest && e.target.closest(".pt"); }
function activatePt(g) {
  const ids = g.getAttribute("data-ids").split(" ");
  if (ids.length === 1) openProduct(ids[0], g); else openChooser(ids, g);
}
function setupMapEvents() {
  const plot = $("#mapplot"), tip = $("#tip"), card = $("#mapcard");
  plot.addEventListener("click", e => { const g = mapTarget(e); if (g) activatePt(g); });
  plot.addEventListener("keydown", e => { const g = mapTarget(e); if (g && (e.key === "Enter" || e.key === " ")) { e.preventDefault(); activatePt(g); } });
  plot.addEventListener("pointerover", e => {
    const g = mapTarget(e); if (!g || e.pointerType === "touch") return;
    const ids = g.getAttribute("data-ids").split(" ");
    const p = byId[ids[0]];
    tip.innerHTML = '<b>' + esc(ids.map(id => full(byId[id])).join(", ")) + '</b><br><span>Tie to you ' + one(avg(p, TIE)) + ' · Take away ' + one(avg(p, TAKE)) + '</span>';
    tip.hidden = false;
    const r = g.getBoundingClientRect(), c = card.getBoundingClientRect();
    let left = r.left - c.left + r.width / 2 - tip.offsetWidth / 2;
    left = Math.max(8, Math.min(left, c.width - tip.offsetWidth - 8));
    tip.style.left = left + "px";
    tip.style.top = (r.top - c.top - tip.offsetHeight - 8) + "px";
  });
  plot.addEventListener("pointerout", e => { if (mapTarget(e)) tip.hidden = true; });
  plot.addEventListener("scroll", () => { tip.hidden = true; }, { passive: true });
}

/* ---------- Boot ---------- */
function fromHash() {
  let h = "";
  try { h = decodeURIComponent((location.hash || "").slice(1)); } catch (e) {}
  if (!h) return;
  const parts = h.split(".");
  if (parts[0] === "col" && colByKey[parts[1]]) openColumn(parts[1]);
  else if (byId[parts[0]] && parts[1] && colByKey[parts[1]]) openCell(parts[0], parts[1]);
  else if (byId[parts[0]] && !parts[1]) openProduct(parts[0]);
}
setupTable();
drawMap();
setupMapEvents();
// Where the map is wider than the screen, open it on the right, where most setups and the top quadrant are.
const ms = $(".mapscroll"); ms.scrollLeft = ms.scrollWidth;
let raf = 0;
const redraw = () => { cancelAnimationFrame(raf); raf = requestAnimationFrame(drawMap); };
if (window.ResizeObserver) new ResizeObserver(redraw).observe($("#mapplot")); else window.addEventListener("resize", redraw);
if (document.fonts && document.fonts.ready) document.fonts.ready.then(redraw);
fromHash();
})();
