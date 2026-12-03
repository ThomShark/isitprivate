// Writes everything that comes from data/landscape.json into static files, so search engines
// and AI crawlers that don't run JavaScript still see every score:
//   index.html      the score table, column statements, shutdown list, JSON-LD and checked dates
//   <product>.html  one page per product, such as duck-ai.html, served at /duck-ai by cleanUrls
//   sitemap.xml     every page, with its latest checked or updated date as lastmod
//   llms.txt        summary, score table and page links as Markdown (llmstxt.org)
//   llms-full.txt   every score with its reason and sources, plus the method and FAQ
// No dependencies. Run `node build.mjs` after changing the data, the method or the FAQ, and commit the output.
import { readFileSync, writeFileSync, readdirSync, unlinkSync } from "node:fs";

const SITE = "https://isitprivate.ai/";
const ORG = "https://www.txnlab.dev/";
const GEN = "<!-- Written by build.mjs from data/landscape.json and index.html. Change those, not this file. -->";
const file = p => new URL(p, import.meta.url);
const D = JSON.parse(readFileSync(file("data/landscape.json"), "utf8"));
const COLS = D.cols, PRODUCTS = D.products, SRC = D.sources, GROUPS = D.groups, QUITS = D.quits;
const TIE = COLS.filter(c => c.g === "tie"), TAKE = COLS.filter(c => c.g === "take");
const QTEXT = { tie: "Who can tie what you asked to you?", take: "Who can take it away?" }; // Same as QTEXT in assets/app.js
const dateText = iso => new Date(iso + "T00:00:00Z").toLocaleDateString("en-GB", { day: "numeric", month: "long", year: "numeric", timeZone: "UTC" });
const timeTag = iso => '<time class="checked" datetime="' + iso + '">' + dateText(iso) + '</time>';
// D.checked is the last date every row was checked. A row rechecked later carries its own `checked`.
const checkedOf = p => p.checked || D.checked; // Same as checkedOf in assets/app.js
// `updated` marks a change short of a recheck, such as a new note. It moves lastmod and dateModified, not "Checked".
const modifiedOf = p => [checkedOf(p), p.updated || ""].sort().pop();
const DATE = dateText(D.checked), TIME = timeTag(D.checked);
const LATEST = PRODUCTS.map(modifiedOf).concat(D.checked).sort().pop();
const SINCE = PRODUCTS.some(p => checkedOf(p) > D.checked) ? ", with some setups rechecked since" : ""; // Same as SINCE in assets/app.js
for (const p of PRODUCTS) for (const k of ["checked", "updated"]) {
  if (p[k] === undefined) continue;
  if (!/^\d{4}-\d{2}-\d{2}$/.test(p[k])) console.warn(p.id + ": " + k + ' "' + p[k] + '" is not YYYY-MM-DD.');
  else if (p[k] <= D.checked) console.warn(p.id + ": " + k + " " + p[k] + " isn't after the global checked date " + D.checked + ". Remove it.");
}
const WORDS = ["no", "one", "two", "three", "four", "five", "six"];
const esc = s => String(s).replace(/[&<>"']/g, ch => ({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[ch]));
const avg = (p, cols) => cols.reduce((a, c) => a + p.s[c.key], 0) / cols.length;
const one = v => (Math.round(v * 10) / 10).toFixed(1);
const full = p => p.mode ? p.name + ", " + p.mode : p.name;
const icon = id => '<svg aria-hidden="true"><use href="#' + id + '"/></svg>';
const slug = n => n.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, ""); // Same as slug in assets/app.js
const groupName = p => GROUPS.find(g => g.key === p.group).name;
const jsonld = o => '<script type="application/ld+json">\n' + JSON.stringify(o, null, 2).replace(/</g, "\\u003c") + "\n</script>";

// One page per product. Setups with the same name share a page, and a row that covers two
// products ("Lumo / Leo") gets a page for each, so each matches its own search.
const pages = [];
PRODUCTS.forEach(p => {
  const names = p.name.split(" / ");
  names.forEach(name => {
    let pg = pages.find(x => x.slug === slug(name));
    if (!pg) pages.push(pg = { slug: slug(name), name: name, shared: names.filter(n => n !== name), setups: [] });
    pg.setups.push(p);
  });
});

/* ---------- HTML: table, statements, shutdown list ---------- */
// A real <table>, laid out as grid rows by styles.css, so text extractors keep each score with its column.
function tile(p, c) {
  const s = p.s[c.key];
  return '<button class="tile s' + s + '" type="button" data-p="' + p.id + '" data-c="' + c.key + '" aria-label="' +
    esc(full(p) + ". " + c.name + ": " + s + " out of 5. Show the evidence.") + '">' + s + '</button>';
}
function row(p) {
  // The name links to the product's page. app.js opens the detail sheet instead on a plain click.
  // The summary is hidden; screen readers get it as the link's description and app.js shows it as a tooltip.
  return '<tr class="t-row" role="row">' +
    '<th class="t-name" role="rowheader" scope="row"><a class="pname" href="/' + slug(p.name.split(" / ")[0]) + '" data-prod="' + p.id + '" aria-label="' + esc("All scores for " + full(p)) + '" aria-describedby="r-' + p.id + '">' +
      '<span class="pn">' + esc(p.name) + (p.mode ? ' <span class="pm">' + esc(p.mode) + '</span>' : '') + '</span>' +
      '<span class="reason" id="r-' + p.id + '">' + esc(p.reason) + '</span></a></th>' +
    TIE.map(c => '<td class="t-cell" role="cell">' + tile(p, c) + '</td>').join("") +
    '<td class="t-gap" aria-hidden="true"></td>' +
    TAKE.map(c => '<td class="t-cell" role="cell">' + tile(p, c) + '</td>').join("") +
  '</tr>';
}
function colHead(c) {
  return '<th role="columnheader" scope="col"><button class="chead" type="button" data-col="' + c.key + '" aria-label="' +
    esc(c.name + ": " + c.q + " See what each score means.") + '">' + c.head.map(esc).join("<br>") + '</button></th>';
}
function grpHead(key, cols) {
  return '<th class="t-grp" role="columnheader" scope="colgroup" colspan="' + cols.length + '" style="grid-column:span ' + cols.length + '"><span>' + esc(QTEXT[key]) + '</span></th>';
}
function tableHTML() {
  const span = COLS.length + 2;
  return '<table class="t" role="table" aria-label="' + esc("Scores for " + PRODUCTS.length + " setups on " + COLS.length + " questions") + '">\n<thead>\n' +
    '<tr class="t-row t-h1" role="row"><td class="t-name t-corner" aria-hidden="true"></td>' + grpHead("tie", TIE) +
      '<td class="t-gap" aria-hidden="true"></td>' + grpHead("take", TAKE) + '</tr>\n' +
    '<tr class="t-row t-h2" role="row"><th class="t-name t-corner" role="columnheader" scope="col"><span class="sr">Setup</span></th>' + TIE.map(colHead).join("") +
      '<td class="t-gap" aria-hidden="true"></td>' + TAKE.map(colHead).join("") + '</tr>\n</thead>\n' +
    GROUPS.map(g => '<tbody>\n<tr class="t-group" role="row"><th role="rowheader" scope="rowgroup" colspan="' + span + '"><span>' + esc(g.name) + '</span></th></tr>\n' +
      PRODUCTS.filter(p => p.group === g.key).map(row).join("\n") + '\n</tbody>').join("\n") +
    '\n</table>';
}
function stmtsHTML() {
  return ["tie", "take"].map(key => '<div class="stmt-g"><h3>' + esc(QTEXT[key]) + '</h3><ul class="stmt-list">\n' +
    COLS.filter(c => c.g === key).map(c => '<li><button class="stmt" type="button" data-col="' + c.key + '"><b>' + esc(c.name) + '</b><span>' + esc(c.q) + '</span>' + icon("i-right") + '</button></li>').join("\n") +
    '\n</ul></div>').join("\n");
}
function quitsHTML() {
  return '<div class="q-row q-head" aria-hidden="true"><span></span><span>Stops</span><span>Keeps running</span></div>\n' +
    QUITS.map(q => '<div class="q-row"><div class="q-who">' + esc(q.who) + (q.list ? '<small>' + esc(q.list) + '</small>' : '') + '</div>' +
      '<div class="q-stop"><span class="q-lab">Stops: </span>' + esc(q.stops) + '</div>' +
      '<div class="q-keep"><span class="q-lab">Keeps running: </span>' + esc(q.keeps) + '</div></div>').join("\n");
}

/* ---------- Reading index.html ---------- */
const ENT = { "&amp;": "&", "&lt;": "<", "&gt;": ">", "&quot;": '"', "&#39;": "'", "&nbsp;": " " };
const decode = s => s.replace(/&(?:amp|lt|gt|quot|#39|nbsp);/g, e => ENT[e]);
const squash = s => s.replace(/\s+/g, " ").trim();
const text = h => squash(decode(h.replace(/<[^>]+>/g, "")));
const md = h => squash(decode(h.replace(/<a [^>]*href="([^"]+)"[^>]*>([\s\S]*?)<\/a>/g, "[$2]($1)").replace(/<[^>]+>/g, "")));
const paras = h => [...h.matchAll(/<p>([\s\S]*?)<\/p>/g)].map(m => m[1]);
const indexPath = file("index.html");
let html = readFileSync(indexPath, "utf8");
const meta = name => decode((html.match(new RegExp('<meta (?:name|property)="' + name + '" content="([^"]*)">')) || [, ""])[1]);
const title = text(html.match(/<title>([\s\S]*?)<\/title>/)[1]);
const description = meta("description");
const faq = [...html.matchAll(/<details>\s*<summary>([\s\S]*?)<svg[\s\S]*?<\/summary>\s*<div class="ans">([\s\S]*?)<\/div>\s*<\/details>/g)]
  .map(m => ({ q: text(m[1]), a: paras(m[2]) }));
const rules = [...html.matchAll(/<div class="rule">\s*<h3[^>]*>([\s\S]*?)<\/h3>([\s\S]*?)<\/div>/g)]
  .map(m => ({ h: text(m[1]), p: paras(m[2]) }));

/* ---------- index.html ---------- */
const ld = {
  "@context": "https://schema.org",
  "@graph": [
    { "@type": "WebSite", "@id": SITE + "#website", "url": SITE, "name": "isitprivate.ai", "inLanguage": "en", "publisher": { "@id": ORG + "#org" } },
    { "@type": "Organization", "@id": ORG + "#org", "name": "TxnLab", "url": ORG, "brand": { "@type": "Brand", "name": "ZeroSignal", "url": "https://zerosignal.ai/" } },
    { "@type": "WebPage", "@id": SITE + "#page", "url": SITE, "name": title, "description": description, "inLanguage": "en",
      "isPartOf": { "@id": SITE + "#website" }, "image": meta("og:image"), "dateModified": LATEST, "mainEntity": { "@id": SITE + "#data" } },
    { "@type": "Dataset", "@id": SITE + "#data", "name": "Private AI landscape", "url": SITE,
      "description": "Scores from 0 to 5 for " + PRODUCTS.length + " private AI setups on " + COLS.length + " questions: " + TIE.length +
        " on who can tie a prompt to you and " + TAKE.length + " on who can take the service away. Each score has a written reason and links to the public sources it rests on.",
      "creator": { "@id": ORG + "#org" }, "publisher": { "@id": ORG + "#org" }, "dateModified": LATEST, "isAccessibleForFree": true, "license": D.license,
      "keywords": ["private AI", "AI privacy", "private inference", "confidential computing", "trusted execution environment", "remote attestation"],
      "variableMeasured": COLS.map(c => ({ "@type": "PropertyValue", "name": c.name, "description": c.q, "minValue": 0, "maxValue": 5 })),
      "distribution": [
        { "@type": "DataDownload", "encodingFormat": "application/json", "contentUrl": SITE + "data/landscape.json" },
        { "@type": "DataDownload", "encodingFormat": "text/markdown", "contentUrl": SITE + "llms-full.txt" }
      ] },
    { "@type": "FAQPage", "@id": SITE + "#faq", "isPartOf": { "@id": SITE + "#page" },
      "mainEntity": faq.map(f => ({ "@type": "Question", "name": f.q, "acceptedAnswer": { "@type": "Answer", "text": f.a.map(text).join("\n\n") } })) }
  ]
};
function fill(name, content) {
  const re = new RegExp("^([ \\t]*)<!-- build:" + name + " -->[\\s\\S]*?<!-- /build:" + name + " -->", "m");
  if (!re.test(html)) throw new Error("index.html is missing the build:" + name + " markers");
  html = html.replace(re, (m, ind) => ind + "<!-- build:" + name + " -->\n" + content.split("\n").map(l => ind + l).join("\n") + "\n" + ind + "<!-- /build:" + name + " -->");
}
fill("ld", jsonld(ld));
fill("table", tableHTML());
fill("stmts", stmtsHTML());
fill("quits", quitsHTML());
html = html.replace(/<time class="checked" datetime="[^"]*">[^<]*<\/time>/g, TIME);
html = html.replace(/<span class="since">[^<]*<\/span>/g, '<span class="since">' + SINCE + '</span>');
writeFileSync(indexPath, html);

// Counts in the copy are written by hand, so flag any that no longer match the data.
for (const m of html.matchAll(/\b(\d+) ((?:[A-Za-z]+ ){0,2}setups|questions)\b/g)) {
  const want = m[2] === "questions" ? COLS.length : PRODUCTS.length;
  if (+m[1] !== want) console.warn('index.html says "' + m[0] + '" but the data has ' + want + ". Update it by hand.");
}

/* ---------- Product pages ---------- */
// The header, footer, social image and icon tags come from index.html, so the pages follow it.
const header = html.match(/<header class="top">[\s\S]*?<\/header>/)[0].replace(/href="#/g, 'href="/#').replace('aria-label="On this page"', 'aria-label="Private AI landscape"');
const footer = html.match(/<footer class="wrap foot">[\s\S]*?<\/footer>/)[0];
const ogImage = [...html.matchAll(/^<meta (?:property="og:image[^"]*"|name="twitter:card") content="[^"]*">$/gm)].map(m => m[0]).join("\n");
const icons = [...html.matchAll(/^<link rel="(?:icon|apple-touch-icon)"[^>]*>$/gm)].map(m => m[0]).join("\n");

function srcLinks(keys) {
  const ks = (keys || []).filter(k => SRC[k]);
  if (!ks.length) return '<p class="pg-src">No single page states this. It follows from how the service is built.</p>';
  return '<p class="pg-src">' + (ks.length > 1 ? "Sources: " : "Source: ") +
    ks.map(k => '<a href="' + esc(SRC[k][1]) + '" target="_blank" rel="noopener">' + esc(SRC[k][0]) + '</a>').join(", ") + '</p>';
}
function scoreList(p, key) {
  return '<ul class="pg-list">\n' + COLS.filter(c => c.g === key).map(c => '<li class="pg-row"><span class="tile s' + p.s[c.key] + '" aria-hidden="true">' + p.s[c.key] + '</span><div>' +
    '<p class="pg-n">' + esc(c.name) + '<span class="sr">: ' + p.s[c.key] + ' out of 5</span></p><p class="pg-q">' + esc(c.q) + '</p>' +
    '<p class="pg-w">' + esc(p.w[c.key]) + '</p>' + srcLinks(p.src[c.key]) + '</div></li>').join("\n") + '\n</ul>';
}
function setupHTML(p, multi, showDate) {
  const h = multi ? "h3" : "h2";
  const hd = (cls, t) => '<' + h + ' class="' + cls + '">' + esc(t) + '</' + h + '>';
  return '<section class="pg-set"' + (multi ? ' id="' + p.id + '"' : '') + '>\n' +
    (multi ? '<h2 class="h2">' + esc(p.name) + (p.mode ? ' <span class="pm">' + esc(p.mode) + '</span>' : '') + '</h2>\n<p class="line">' + esc(p.reason) + '</p>\n' : '') +
    '<div class="stats"><div class="stat"><b>' + one(avg(p, TIE)) + '</b><span>Average on who can tie it to you</span></div>' +
    '<div class="stat"><b>' + one(avg(p, TAKE)) + '</b><span>Average on who can take it away</span></div></div>\n' +
    hd("sh-h", "Setup scored") + '<p class="sh-m">' + esc(p.setup) + '</p>\n' +
    hd("sh-h", "If the company quits") + '<p class="sh-m">' + esc(p.quits) + '</p>\n' +
    (showDate ? hd("sh-h", "Checked") + '<p class="sh-m">' + timeTag(checkedOf(p)) + '</p>\n' : '') +
    ["tie", "take"].map(key => hd("h3 pg-gh", QTEXT[key]) + '\n' + scoreList(p, key)).join("\n") +
    ((p.notes && p.notes.length) ? '\n' + hd("h3 pg-gh", "Notes") + '\n<ul class="pg-notes">\n' + p.notes.map(n => '<li>' + esc(n[0]) + srcLinks(n[1]) + '</li>').join("\n") + '\n</ul>' : '') +
    '\n</section>';
}
function moreHTML(pg) {
  return '<section class="pg-more" aria-labelledby="more-title">\n<h2 class="h3" id="more-title">Also scored</h2>\n' +
    GROUPS.map(g => {
      const ps = pages.filter(x => x !== pg && x.setups[0].group === g.key);
      return ps.length ? '<h3 class="sh-h">' + esc(g.name) + '</h3><ul class="pg-links">' + ps.map(x => '<li><a class="chip" href="/' + x.slug + '">' + esc(x.name) + '</a></li>').join("") + '</ul>\n' : '';
    }).join("") +
    '<p class="pg-all"><a href="/#scores">Every score side by side</a></p>\n</section>';
}
const pageDates = pg => [...new Set(pg.setups.map(checkedOf))].sort();
const pageModified = pg => pg.setups.map(modifiedOf).sort().pop();
function pageHTML(pg) {
  const url = SITE + pg.slug, p0 = pg.setups[0], n = pg.setups.length, multi = n > 1, dates = pageDates(pg), mixed = dates.length > 1;
  // With setups checked on different dates, each date names its setup.
  const checkedHTML = mixed ? pg.setups.map(p => timeTag(checkedOf(p)) + " for " + esc(p.mode)).join(" and ") : timeTag(dates[0]);
  const modes = pg.setups.map(p => p.mode).join(" and ");
  const pageTitle = "Is " + pg.name + " private? Scored on " + COLS.length + " privacy questions";
  const desc = multi
    ? pg.name + ", scored as " + WORDS[n] + " setups (" + modes + ") on who can tie a prompt to you and who can take the service away. Every score cites its sources."
    : pg.name + " scores " + one(avg(p0, TIE)) + " out of 5 on who can tie a prompt to you and " + one(avg(p0, TAKE)) + " on who can take it away" +
      (pg.shared.length ? ", scored together with " + pg.shared.join(" and ") : "") + ". " + p0.reason;
  const pld = {
    "@context": "https://schema.org",
    "@graph": [
      { "@type": "WebPage", "@id": url + "#page", "url": url, "name": pageTitle, "description": desc, "inLanguage": "en",
        "isPartOf": { "@id": SITE + "#website" }, "about": { "@type": "Thing", "name": pg.name }, "image": meta("og:image"),
        "dateModified": pageModified(pg), "publisher": { "@id": ORG + "#org" }, "breadcrumb": { "@id": url + "#crumbs" } },
      { "@type": "BreadcrumbList", "@id": url + "#crumbs", "itemListElement": [
        { "@type": "ListItem", "position": 1, "name": "Private AI landscape", "item": SITE },
        { "@type": "ListItem", "position": 2, "name": pg.name, "item": url }
      ] }
    ]
  };
  return '<!doctype html>\n' + GEN + '\n<html lang="en">\n<head>\n<meta charset="utf-8">\n' +
    '<meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover">\n' +
    '<title>' + esc(pageTitle) + '</title>\n' +
    '<meta name="description" content="' + esc(desc) + '">\n' +
    '<meta name="robots" content="' + esc(meta("robots")) + '">\n' +
    '<link rel="canonical" href="' + url + '">\n' +
    '<meta name="theme-color" content="' + esc(meta("theme-color")) + '">\n<meta name="color-scheme" content="' + esc(meta("color-scheme")) + '">\n' +
    '<meta property="og:type" content="website">\n<meta property="og:site_name" content="isitprivate.ai">\n' +
    '<meta property="og:url" content="' + url + '">\n' +
    '<meta property="og:title" content="' + esc("Is " + pg.name + " private?") + '">\n' +
    '<meta property="og:description" content="' + esc(desc) + '">\n' + ogImage + '\n' +
    icons + '\n' +
    '<link rel="preload" href="assets/fonts/schibsted-grotesk-latin.woff2" as="font" type="font/woff2" crossorigin>\n' +
    '<script src="assets/theme.js"></script>\n<link rel="stylesheet" href="assets/styles.css">\n<script src="/_vercel/insights/script.js" defer></script>\n' + jsonld(pld) + '\n</head>\n<body>\n\n' + header + '\n\n' +
    '<main class="wrap pg">\n' +
    '<nav class="pg-crumb" aria-label="Breadcrumb"><a href="/">Private AI landscape</a> <span aria-hidden="true">/</span> ' + esc(pg.name) + '</nav>\n' +
    '<h1 class="display">Is ' + esc(pg.name) + ' private?</h1>\n' +
    '<p class="line">' + esc(multi ? "Scored as " + WORDS[n] + " setups: " + modes + "." : p0.reason) + '</p>\n' +
    (pg.shared.length ? '<p class="line">These scores cover ' + esc([pg.name].concat(pg.shared).join(" and ")) + ' together. Where they differ, each score is the lower one.</p>\n' : '') +
    '<ul class="meta">' + (!multi && p0.mode ? '<li>Scored on ' + esc(p0.mode) + '</li>' : '') + '<li>' + esc(groupName(p0)) + '</li>' +
      '<li><span>Checked ' + checkedHTML + '</span></li></ul>\n' +
    '<div class="pg-body">\n' + pg.setups.map(p => setupHTML(p, multi, mixed)).join("\n") + '\n' + moreHTML(pg) + '\n</div>\n</main>\n\n' +
    // The footer copied from index.html carries the landscape's date; a page states its own.
    footer.replace(/<time class="checked"[^>]*>[^<]*<\/time><span class="since">[^<]*<\/span>/, checkedHTML) + '\n\n</body>\n</html>\n';
}

const pageFiles = new Set(pages.map(pg => pg.slug + ".html"));
if (pageFiles.has("index.html")) throw new Error("A product's page would overwrite index.html");
pages.forEach(pg => writeFileSync(file(pg.slug + ".html"), pageHTML(pg)));
// Remove pages for products no longer in the data. Only files this script wrote carry GEN.
for (const f of readdirSync(file("./"))) {
  if (!f.endsWith(".html") || pageFiles.has(f) || f === "index.html") continue;
  if (readFileSync(file(f), "utf8").slice(0, 300).includes(GEN)) { unlinkSync(file(f)); console.log("Removed " + f + ", which is no longer in the data."); }
}

/* ---------- sitemap.xml ---------- */
writeFileSync(file("sitemap.xml"), '<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n' +
  [[SITE, LATEST]].concat(pages.map(pg => [SITE + pg.slug, pageModified(pg)])).map(u => "  <url><loc>" + u[0] + "</loc><lastmod>" + u[1] + "</lastmod></url>\n").join("") + "</urlset>\n");

/* ---------- llms.txt and llms-full.txt ---------- */
const summary = "> " + PRODUCTS.length + " private AI setups scored from 0 to 5 on " + COLS.length + " questions: " + TIE.length + " on who can tie a prompt to you and " +
  TAKE.length + " on who can take the service away. 5 means the statement is fully true and 0 means not at all. Every score has a written reason and links to the public sources it rests on. Checked " + DATE + SINCE + ".\n\n" +
  "Made by TxnLab, which also makes ZeroSignal, one of the products compared. ZeroSignal is scored by the same rules as the rest. " +
  "The data is free to reuse under [CC BY 4.0](" + D.license + ") with credit to isitprivate.ai.";
const qList = "## The " + COLS.length + " questions\n\n" + ["tie", "take"].map(key => QTEXT[key] + "\n\n" +
  COLS.filter(c => c.g === key).map(c => "- " + c.name + ": " + c.q).join("\n")).join("\n\n");
const scoreTable = "## Scores\n\nColumns follow the questions above. The averages are the ones the map on the page uses.\n\n" +
  "| Setup | Type | " + COLS.map(c => c.name).join(" | ") + " | Average, tie to you | Average, take away | Checked |\n" +
  "| --- | --- | " + COLS.map(() => "---").join(" | ") + " | --- | --- | --- |\n" +
  PRODUCTS.map(p => "| " + full(p) + " | " + groupName(p) + " | " + COLS.map(c => p.s[c.key]).join(" | ") + " | " + one(avg(p, TIE)) + " | " + one(avg(p, TAKE)) + " | " + checkedOf(p) + " |").join("\n");
const quitsMd = "## If the company quits tomorrow\n\n" + QUITS.map(q => "- " + q.who + (q.list ? " (" + q.list + ")" : "") + ". Stops: " + q.stops + ". Keeps running: " + q.keeps).join("\n");
const srcMd = keys => (keys && keys.length) ? "Sources: " + keys.filter(k => SRC[k]).map(k => "[" + SRC[k][0] + "](" + SRC[k][1] + ")").join(", ") : "No single page states this. It follows from how the service is built.";
const pagesMd = "## A page for each product\n\n" + pages.map(pg => "- [Is " + pg.name + " private?](" + SITE + pg.slug + ")").join("\n");
const head = "# isitprivate.ai: Private AI landscape\n\n" + summary;

writeFileSync(file("llms.txt"), [head, qList, scoreTable, quitsMd, pagesMd,
  "## More\n\n- [Every score with its reason and sources](" + SITE + "llms-full.txt)\n- [All the data as JSON](" + SITE + "data/landscape.json)\n- [The interactive page](" + SITE + ")"
].join("\n\n") + "\n");

const method = "## How the scores work\n\n" + rules.map(r => "### " + r.h + "\n\n" + r.p.map(md).join("\n\n")).join("\n\n");
const rubrics = "## What each score means\n\n" + COLS.map(c => "### " + c.name + "\n\n" + QTEXT[c.g] + " " + c.q + "\n\n" +
  Object.keys(c.r).map(Number).sort((a, b) => b - a).map(v => "- " + v + ": " + c.r[v]).join("\n")).join("\n\n");
const setups = "## Every setup\n\n" + PRODUCTS.map(p => "### " + full(p) + "\n\n" + groupName(p) + ". " + p.reason + "\n\n" +
  "Page: " + p.name.split(" / ").map(n => SITE + slug(n)).join(" and ") + "\n\n" +
  "Average on who can tie it to you: " + one(avg(p, TIE)) + ". Average on who can take it away: " + one(avg(p, TAKE)) + ".\n\n" +
  "Setup scored: " + p.setup + "\n\nIf the company quits: " + p.quits + "\n\nChecked " + dateText(checkedOf(p)) + ".\n\n" +
  ["tie", "take"].map(key => QTEXT[key] + "\n\n" + COLS.filter(c => c.g === key).map(c => "- " + c.name + ": " + p.s[c.key] + " out of 5. " + p.w[c.key] + " " + srcMd(p.src[c.key])).join("\n")).join("\n\n") +
  ((p.notes && p.notes.length) ? "\n\nNotes:\n\n" + p.notes.map(n => "- " + n[0] + " " + srcMd(n[1])).join("\n") : "")).join("\n\n");
const faqMd = "## Common questions\n\n" + faq.map(f => "### " + f.q + "\n\n" + f.a.map(md).join("\n\n")).join("\n\n");

writeFileSync(file("llms-full.txt"), [head, method, qList, rubrics, scoreTable, setups, quitsMd, faqMd].join("\n\n") + "\n");
console.log("Built index.html, " + pages.length + " product pages, sitemap.xml, llms.txt and llms-full.txt for " + PRODUCTS.length + " setups, checked " + DATE + ".");
