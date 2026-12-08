/* The Coded Adventures: shared site behaviour (every page)
   1. Dark / light switch, remembered per visitor
   2. Resources from data/content.json (home page)
   3. Article list from the database (articles page) with a read popup
   Helpers are shared through window.TCA for profile.js.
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

  // "Posted 7 Dec 2026" and, if it was changed later, "· Edited 9 Dec 2026".
  // Edited is shown only when updated_at is more than a minute after created_at.
  const dateLine = (a) => {
    const created = new Date(a.created_at);
    const updated = new Date(a.updated_at || a.created_at);
    const edited = updated - created > 60 * 1000;
    return `Posted ${formatDate(a.created_at)}${edited ? ` · Edited ${formatDate(a.updated_at)}` : ""}`;
  };

  const excerpt = (text, max = 180) =>
    text.length > max ? text.slice(0, max).trimEnd() + "…" : text;

  // First uploaded image is the article's cover; null means show the placeholder design.
  const IMAGE_EXT = /\.(png|jpe?g|gif|webp|avif|svg)$/i;
  const coverFor = (a) => {
    const list = Array.isArray(a.attachments) ? a.attachments : [];
    const img = list.find((f) => IMAGE_EXT.test(f.name || ""));
    return img ? img.url : null;
  };

  // Placeholder cover: colours picked from the title, so each post looks a little different.
  const placeholderStyle = (seed = "") => {
    let h = 0;
    for (const ch of String(seed)) h = (h * 31 + ch.charCodeAt(0)) % 360;
    return `background:linear-gradient(135deg,hsl(${h} 75% 62%),hsl(${(h + 50) % 360} 70% 42%))`;
  };

  const avatarHTML = (url, name, size = "") => url
    ? `<img class="avatar ${size}" src="${escapeHTML(url)}" alt="" loading="lazy">`
    : `<span class="avatar avatar--initial ${size}" aria-hidden="true">${escapeHTML((name || "?").charAt(0).toUpperCase())}</span>`;

  const imagesFor = (a) => (Array.isArray(a.attachments) ? a.attachments : [])
    .filter((f) => IMAGE_EXT.test(f.name || ""))
    .map((f) => f.url);

  /* ---------- Markdown ---------- */
  // Articles are stored as Markdown. Output is sanitised, so scripts and unsafe links are removed.
  const renderMarkdown = (text = "") => {
    const md = window.marked;
    const purify = window.DOMPurify;
    if (!md || !purify) return escapeHTML(String(text)).replace(/\n/g, "<br>");
    return purify.sanitize(md.parse(String(text), { gfm: true, breaks: true }));
  };

  // Plain-text preview of Markdown, for one-line summaries.
  const plainPreview = (text = "", max = 140) => {
    const div = document.createElement("div");
    div.innerHTML = renderMarkdown(text);
    return excerpt(div.textContent.replace(/\s+/g, " ").trim(), max);
  };

  // Each article opens on its own page.
  const articleLink = (id) => `article.html?id=${encodeURIComponent(id)}`;

  window.TCA = { escapeHTML, formatDate, dateLine, excerpt, coverFor, imagesFor, placeholderStyle, avatarHTML, renderMarkdown, plainPreview, articleLink };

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

  /* ---------- Resources (home page) ---------- */
  // Fixed-size cards. Long text is trimmed on the card and shown in full in a popup.
  const resourceCache = new Map();

  const openResourceDetail = (id) => {
    const r = resourceCache.get(id);
    const modalEl = document.getElementById("resource-detail-modal");
    if (!r || !modalEl) return;
    document.getElementById("resource-detail-title").textContent = r.title;
    document.getElementById("resource-detail-meta").textContent =
      r.author_username ? `Shared by @${r.author_username}` : "";
    document.getElementById("resource-detail-desc").textContent = r.description;
    const tags = [r.type, ...(r.tags || [])].filter(Boolean);
    document.getElementById("resource-detail-tags").innerHTML =
      tags.map((t) => `<span class="tag">${escapeHTML(t)}</span>`).join("");
    const link = document.getElementById("resource-detail-link");
    link.href = r.url || "#";
    link.hidden = !r.url;
    window.bootstrap?.Modal.getOrCreateInstance(modalEl).show();
  };

  const renderResources = (items = []) => {
    const grid = document.getElementById("resources-grid");
    if (!grid) return;
    resourceCache.clear();
    if (!items.length) {
      grid.innerHTML = '<div class="col-12"><p class="muted">No resources yet. Be the first to add one.</p></div>';
      return;
    }
    items.forEach((r) => resourceCache.set(String(r.id), r));
    grid.innerHTML = items.map((r) => `
      <div class="col-md-6 col-lg-4">
        <article class="res-card" data-resource-id="${escapeHTML(String(r.id))}" tabindex="0" role="button"
                 aria-label="Open details for ${escapeHTML(r.title)}">
          ${r.type ? `<span class="tag">${escapeHTML(r.type)}</span>` : ""}
          <h3>${escapeHTML(r.title)}</h3>
          <p class="res-desc">${escapeHTML(r.description)}</p>
          ${r.author_username ? `<p class="muted small mb-0">by @${escapeHTML(r.author_username)}</p>` : ""}
          <span class="res-more">Details →</span>
        </article>
      </div>`).join("");
  };

  document.getElementById("resources-grid")?.addEventListener("click", (e) => {
    const card = e.target.closest("[data-resource-id]");
    if (card) openResourceDetail(card.dataset.resourceId);
  });
  document.getElementById("resources-grid")?.addEventListener("keydown", (e) => {
    if (e.key !== "Enter" && e.key !== " ") return;
    const card = e.target.closest("[data-resource-id]");
    if (card) { e.preventDefault(); openResourceDetail(card.dataset.resourceId); }
  });

  /* ---------- Articles (articles page) ---------- */
  // Each article is a horizontal card that opens its own page.
  const renderArticles = (items) => {
    const list = document.getElementById("articles-list");
    if (!list) return;
    if (!items.length) {
      list.innerHTML = '<p class="muted">No articles yet. Be the first to publish.</p>';
      return;
    }
    list.innerHTML = items.map((a) => `
      <a class="article-card" href="${articleLink(a.id)}">
        <h3 class="article-card-title">${escapeHTML(a.title)}</h3>
        <p class="article-card-meta">by @${escapeHTML(a.author_username)} · ${escapeHTML(dateLine(a))}</p>
      </a>`).join("");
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
      .select("id, title, author_username, created_at, updated_at")
      .order("created_at", { ascending: false })
      .limit(100);
    if (error) {
      console.error(error);
      list.innerHTML = '<p class="muted">Articles could not be loaded right now.</p>';
      return;
    }
    renderArticles(data || []);
  };

  // Old links like articles.html#<id> go to the article's own page.
  const redirectOldHash = () => {
    const id = decodeURIComponent(location.hash.slice(1));
    if (id && document.getElementById("articles-list")) location.replace(articleLink(id));
  };

  // compose.js dispatches this after publishing.
  document.addEventListener("tca:article-added", loadArticles);

  /* ---------- Init ---------- */
  initTheme();

  // Resources: ones added by members (database) first, then the site picks (content.json).
  const loadResources = async () => {
    const picks = fetch("data/content.json", { cache: "no-cache" })
      .then((r) => { if (!r.ok) throw new Error(`HTTP ${r.status}`); return r.json(); })
      .then((data) => data.resources || [])
      .catch((err) => { console.error("Could not load resources:", err); return []; });
    const added = window.tcaClient
      ? window.tcaClient.from("resources")
          .select("id, type, tags, title, description, url, author_username, created_at")
          .order("created_at", { ascending: false })
          .limit(100)
          .then(({ data, error }) => { if (error) { console.error(error); return []; } return data || []; })
      : Promise.resolve([]);
    const [picksList, addedList] = await Promise.all([picks, added]);
    renderResources([...addedList, ...picksList]);
  };

  document.addEventListener("tca:resource-added", loadResources);

  if (document.getElementById("resources-grid")) loadResources();

  redirectOldHash();
  if (document.getElementById("articles-list")) loadArticles();

  const year = document.getElementById("year");
  if (year) year.textContent = new Date().getFullYear();
})();
