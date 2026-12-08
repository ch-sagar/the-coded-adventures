/* The Coded Adventures: shared site behaviour (every page)
   1. Dark / light switch, remembered per visitor
   2. Shared formatting helpers, exposed as window.TCA
   Posts (posts.js), resources (resources.js), modals and menus (ui.js),
   accounts (auth.js) and profile (profile.js) have their own files.
*/
(() => {
  "use strict";

  const THEME_KEY = "tca-theme";
  const root = document.documentElement;

  /* ---------- Shared helpers ---------- */
  const escapeHTML = (value = "") =>
    String(value).replace(/[&<>"']/g, (c) => ({
      "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;"
    }[c]));

  const formatDate = (iso) => {
    const d = new Date(iso);
    if (Number.isNaN(d.getTime())) return "";
    return d.toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" });
  };

  // "Posted 7 Dec 2026" and, if changed later, "· Edited 9 Dec 2026".
  // Edited shows only when updated_at is more than a minute after created_at.
  const dateLine = (a) => {
    const created = new Date(a.created_at);
    const updated = new Date(a.updated_at || a.created_at);
    const edited = updated - created > 60 * 1000;
    return `Posted ${formatDate(a.created_at)}${edited ? ` · Edited ${formatDate(a.updated_at)}` : ""}`;
  };

  const excerpt = (text, max = 180) =>
    text.length > max ? text.slice(0, max).trimEnd() + "…" : text;

  window.TCA = { escapeHTML, formatDate, dateLine, excerpt };

  /* ---------- Theme ---------- */
  const systemPrefersDark = () =>
    window.matchMedia && window.matchMedia("(prefers-color-scheme: dark)").matches;

  const readStoredTheme = () => {
    try { return localStorage.getItem(THEME_KEY); } catch (_) { return null; }
  };
  const storeTheme = (value) => {
    try { localStorage.setItem(THEME_KEY, value); } catch (_) { /* private mode */ }
  };

  const applyTheme = (theme) => {
    root.setAttribute("data-bs-theme", theme);
    const meta = document.querySelector('meta[name="theme-color"]');
    if (meta) meta.setAttribute("content", theme === "dark" ? "#000000" : "#ffffff");
    const sw = document.getElementById("theme-switch");
    if (sw) sw.checked = theme === "dark";
  };

  const initTheme = () => {
    applyTheme(readStoredTheme() || (systemPrefersDark() ? "dark" : "light"));
    document.getElementById("theme-switch")?.addEventListener("change", (e) => {
      const next = e.target.checked ? "dark" : "light";
      applyTheme(next);
      storeTheme(next);
    });
  };

  /* ---------- Init ---------- */
  initTheme();

  const year = document.getElementById("year");
  if (year) year.textContent = new Date().getFullYear();
})();
