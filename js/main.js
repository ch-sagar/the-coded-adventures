/* The Coded Adventures — shared site behaviour (every page)
   1. Dark / light toggle, remembered per visitor
   2. Renders resources and articles from data/content.json
      plus any articles added in this browser (see compose.js)
   Edit the JSON to add content. No build step needed.
*/

(() => {
  "use strict";

  const THEME_KEY = "tca-theme";
  const USER_ARTICLES_KEY = "tca-user-articles";
  const root = document.documentElement;

  /* ---------- Theme ---------- */
  const systemPrefersDark = () =>
    window.matchMedia && window.matchMedia("(prefers-color-scheme: dark)").matches;

  const readStoredTheme = () => {
    try { return localStorage.getItem(THEME_KEY); } catch (_) { return null; }
  };

  const storeTheme = (value) => {
    try { localStorage.setItem(THEME_KEY, value); } catch (_) { /* private mode: ignore */ }
  };

  const applyTheme = (theme) => {
    root.setAttribute("data-bs-theme", theme);
    const meta = document.querySelector('meta[name="theme-color"]');
    if (meta) meta.setAttribute("content", theme === "dark" ? "#000000" : "#ffffff");
    const sw = document.getElementById("theme-switch");
    if (sw) sw.checked = theme === "dark";
  };

  const initTheme = () => {
    // Light is the primary theme. Dark applies only if the visitor chose it
    // or their OS asks for it.
    applyTheme(readStoredTheme() || (systemPrefersDark() ? "dark" : "light"));

    const sw = document.getElementById("theme-switch");
    sw?.addEventListener("change", () => {
      const next = sw.checked ? "dark" : "light";
      applyTheme(next);
      storeTheme(next);
    });
  };

  /* ---------- Helpers ---------- */
  const escapeHTML = (value = "") =>
    String(value).replace(/[&<>"']/g, (c) => ({
      "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;"
    }[c]));

  const formatDate = (iso) => {
    const d = new Date(iso);
    if (Number.isNaN(d.getTime())) return "";
    return d.toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" });
  };

  const readUserArticles = () => {
    try { return JSON.parse(localStorage.getItem(USER_ARTICLES_KEY) || "[]"); } catch (_) { return []; }
  };

  /* ---------- Rendering ---------- */
  const renderResources = (items = []) => {
    const grid = document.getElementById("resources-grid");
    if (!grid) return;
    if (!items.length) {
      grid.innerHTML = '<div class="col-12"><p class="muted">Resources are on their way.</p></div>';
      return;
    }
    grid.innerHTML = items.map((r) => `
      <div class="col-md-6 col-lg-4">
        <article class="res-card">
          ${r.type ? `<span class="tag">${escapeHTML(r.type)}</span>` : ""}
          <h3>${escapeHTML(r.title)}</h3>
          <p>${escapeHTML(r.description)}</p>
          ${r.url ? `<a class="res-link" href="${escapeHTML(r.url)}" target="_blank" rel="noopener">Open →</a>` : ""}
        </article>
      </div>`).join("");
  };

  const renderArticles = (items = []) => {
    const list = document.getElementById("articles-list");
    if (!list) return;
    if (!items.length) {
      list.innerHTML = '<p class="muted">New articles are coming soon.</p>';
      return;
    }
    list.innerHTML = items.map((a) => `
      <div class="article-item">
        <time class="article-date" datetime="${escapeHTML(a.date)}">${escapeHTML(formatDate(a.date))}</time>
        <div>
          <h3>${escapeHTML(a.title)}</h3>
          <p>${escapeHTML(a.excerpt)}</p>
        </div>
      </div>`).join("");
  };

  const renderAll = (data) => {
    renderResources(data.resources);
    // Newest user-added articles first, then the curated list.
    const userArticles = readUserArticles();
    renderArticles([...userArticles, ...(data.articles || [])]);
  };

  const loadContent = async () => {
    try {
      const res = await fetch("data/content.json", { cache: "no-cache" });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const data = await res.json();
      window.TCA_CONTENT = data;
      renderAll(data);
    } catch (err) {
      console.error("Could not load content:", err);
      renderResources([]);
      renderArticles(readUserArticles());
    }
  };

  // compose.js dispatches this after a new article is saved.
  document.addEventListener("tca:article-added", () => {
    renderAll(window.TCA_CONTENT || { resources: [], articles: [] });
  });

  /* ---------- Init ---------- */
  initTheme();
  if (document.getElementById("resources-grid") || document.getElementById("articles-list")) {
    loadContent();
  }

  const year = document.getElementById("year");
  if (year) year.textContent = new Date().getFullYear();
})();
