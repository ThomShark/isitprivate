// Sets the colour theme before the page paints, and runs the header toggle. Loaded without defer,
// before the stylesheet, on every page. A choice made with the toggle is remembered in this browser;
// until then the page follows the system setting.
(function(){
"use strict";
const root = document.documentElement, KEY = "theme";
const BAR = { dark: "#09090b", light: "#fafafa" }; // theme-color for each, matching --bg
const mq = window.matchMedia ? window.matchMedia("(prefers-color-scheme: light)") : null;
const saved = () => { try { const t = localStorage.getItem(KEY); return t === "light" || t === "dark" ? t : null; } catch (e) { return null; } };
const system = () => mq && mq.matches ? "light" : "dark";

function apply(t) {
  root.setAttribute("data-theme", t);
  const bar = document.querySelector('meta[name="theme-color"]');
  if (bar) bar.setAttribute("content", BAR[t]);
  const btn = document.querySelector(".themebtn");
  if (btn) { const label = t === "light" ? "Switch to dark mode" : "Switch to light mode"; btn.setAttribute("aria-label", label); btn.title = label; }
}
apply(saved() || system());

if (mq) {
  const follow = () => { if (!saved()) apply(system()); };
  if (mq.addEventListener) mq.addEventListener("change", follow); else if (mq.addListener) mq.addListener(follow);
}
document.addEventListener("DOMContentLoaded", () => apply(root.getAttribute("data-theme")));
document.addEventListener("click", e => {
  if (!e.target.closest || !e.target.closest(".themebtn")) return;
  const t = root.getAttribute("data-theme") === "light" ? "dark" : "light";
  try { localStorage.setItem(KEY, t); } catch (err) {}
  root.classList.add("theme-switch");
  apply(t);
  void root.offsetHeight; // Apply the new colours before transitions come back
  root.classList.remove("theme-switch");
});
})();
