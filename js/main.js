/* The Coded Adventures: shared site behaviour (every page)
   1. Dark / light switch, remembered per visitor
   2. Resources from data/content.json
   3. Articles from the database (readable by everyone), with a read popup
   Articles are published from the + button (compose.js), logged-in users only.
*/
(() => {
  "use strict";

  const THEME_KEY = "tca-theme";
  const root = document.documentElement;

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
    // Light is the primary theme. Dark applies only if the visitor chose it
    // or their OS asks for it.
    applyTheme(readStoredTheme() || (systemPrefersDark() ? "dark" : "light"));
    document.getElementById("theme-switch")?.addEventListener("change", (e) => {
      const next = e.target.checked ? "dark" : "light";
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

  const excerpt = (text, max = 180) =>
    text.length > max ? text.slice(0, max).trimEnd() + "…" : text;

  /* ---------- Resources (from data/content.json) ---------- */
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

  /* ---------- Articles (from Supabase) ---------- */
  const articleCache = new Map();

  const renderArticles = (items) => {
    const list = document.getElementById("articles-list");
    if (!list) return;
    articleCache.clear();
    if (!items.length) {
      list.innerHTML = '<p class="muted">No articles yet. Be the first to publish.</p>';
      return;
    }
    items.forEach((a) => articleCache.set(a.id, a));
    list.innerHTML = items.map((a) => `
      <button type="button" class="article-item" data-article-id="${escapeHTML(a.id)}">
        <time class="article-date" datetime="${escapeHTML(a.created_at)}">${escapeHTML(formatDate(a.created_at))}</time>
        <div>
          <h3>${escapeHTML(a.title)}</h3>
          <p class="article-meta">by @${escapeHTML(a.author_username)}</p>
          <p>${escapeHTML(excerpt(a.content))}</p>
        </div>
      </button>`).join("");
  };

  const loadArticles = async () => {
    const list = document.getElementById("articles-list");
    const client = window.tcaClient;
    if (!list) return;
    if (!client) {
      list.innerHTML = '<p class="muted">Articles will appear here once the site is connected to its database.</p>';
      return;
    }
    const { data, error } = await client
      .from("articles")
      .select("id, title, content, author_username, created_at, attachments")
      .order("created_at", { ascending: false })
      .limit(50);
    if (error) {
      console.error(error);
      list.innerHTML = '<p class="muted">Articles could not be loaded right now.</p>';
      return;
    }
    renderArticles(data || []);
  };

  /* ---------- Read popup (anyone can open an article) ---------- */
  const openArticle = (id) => {
    const a = articleCache.get(id);
    const modalEl = document.getElementById("read-modal");
    if (!a || !modalEl) return;

    document.getElementById("read-title").textContent = a.title;
    document.getElementById("read-meta").textContent =
      `by @${a.author_username} · ${formatDate(a.created_at)}`;
    document.getElementById("read-body").textContent = a.content;

    const files = document.getElementById("read-files");
    const atts = Array.isArray(a.attachments) ? a.attachments : [];
    files.innerHTML = atts.length
      ? `<h3 class="h6 mt-4 mb-2">Attachments</h3><ul class="file-list">${atts.map((f) =>
          `<li><a href="${escapeHTML(f.url)}" target="_blank" rel="noopener">${escapeHTML(f.name)}</a></li>`).join("")}</ul>`
      : "";

    window.bootstrap?.Modal.getOrCreateInstance(modalEl).show();
  };

  document.getElementById("articles-list")?.addEventListener("click", (e) => {
    const item = e.target.closest("[data-article-id]");
    if (item) openArticle(item.dataset.articleId);
  });

  // compose.js dispatches this after publishing.
  document.addEventListener("tca:article-added", loadArticles);

  /* ---------- Init ---------- */
  initTheme();

  if (document.getElementById("resources-grid")) {
    fetch("data/content.json", { cache: "no-cache" })
      .then((r) => { if (!r.ok) throw new Error(`HTTP ${r.status}`); return r.json(); })
      .then((data) => renderResources(data.resources || []))
      .catch((err) => { console.error("Could not load resources:", err); renderResources([]); });
  }

  if (document.getElementById("articles-list")) loadArticles();

  const year = document.getElementById("year");
  if (year) year.textContent = new Date().getFullYear();
})();
