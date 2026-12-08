/* Article page: one article, rendered from Markdown. The article id comes from ?id= in the URL.
   Anyone can read. Content is sanitised by renderMarkdown (see main.js).
*/
(() => {
  "use strict";

  const view = document.getElementById("article-view");
  if (!view) return;

  const { escapeHTML, dateLine, renderMarkdown } = window.TCA;
  const id = new URLSearchParams(location.search).get("id");

  const notFound = () => {
    view.innerHTML = '<p class="muted">This article could not be found.</p>';
  };

  const load = async () => {
    const client = window.tcaClient;
    if (!id || !client) return notFound();

    const { data: a, error } = await client
      .from("articles")
      .select("id, title, content, author_username, created_at, updated_at, attachments")
      .eq("id", id)
      .maybeSingle();
    if (error) console.error(error);
    if (error || !a) return notFound();

    document.title = `${a.title} · The Coded Adventures`;
    const files = Array.isArray(a.attachments) ? a.attachments : [];
    view.innerHTML = `
      <h1 class="page-title mb-2">${escapeHTML(a.title)}</h1>
      <p class="article-card-meta mb-4">by @${escapeHTML(a.author_username)} · ${escapeHTML(dateLine(a))}</p>
      <div class="md-body">${renderMarkdown(a.content)}</div>
      ${files.length ? `<h2 class="h6 mt-5 mb-2">Attachments</h2><ul class="file-list">${files.map((f) =>
        `<li><a href="${escapeHTML(f.url)}" target="_blank" rel="noopener">${escapeHTML(f.name)}</a></li>`).join("")}</ul>` : ""}`;
  };

  load();
})();
