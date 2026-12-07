/* Profile page: the logged-in user's own articles, with edit and delete.
   Row-level security also enforces this on the server: users can only
   update or delete rows they authored, and only their own attachments.
*/
(() => {
  "use strict";

  const root = document.getElementById("my-articles");
  if (!root) return;

  const sb = () => window.tcaClient;
  const { escapeHTML, formatDate, dateLine, excerpt } = window.TCA;

  const TITLE_MAX = 200;
  const CONTENT_MAX = 2000;

  let user = null;      // { id, email }
  let profile = null;   // { username, created_at }
  let articles = [];
  let pendingDelete = null;

  const $ = (sel) => document.querySelector(sel);

  /* ---------- Load ---------- */
  const loadProfileInfo = async () => {
    const { data: { session } } = await sb().auth.getSession();
    if (!session) return;
    user = { id: session.user.id, email: session.user.email };

    const { data } = await sb().from("profiles").select("username, created_at").eq("id", user.id).maybeSingle();
    profile = data;

    document.querySelectorAll("[data-username]").forEach((el) => (el.textContent = profile?.username || ""));
    document.querySelectorAll("[data-email]").forEach((el) => (el.textContent = user.email || ""));
    document.querySelectorAll("[data-joined]").forEach((el) => (el.textContent = profile ? formatDate(profile.created_at) : ""));
    const initial = document.querySelector("[data-initial]");
    if (initial) initial.textContent = (profile?.username || "?").charAt(0).toUpperCase();
  };

  const loadMyArticles = async () => {
    if (!user) return;
    const { data, error } = await sb()
      .from("articles")
      .select("id, title, content, created_at, updated_at, attachments, author_username")
      .eq("author_id", user.id)
      .order("created_at", { ascending: false });
    if (error) {
      root.innerHTML = '<p class="muted">Your articles could not be loaded right now.</p>';
      return;
    }
    articles = data || [];
    document.querySelectorAll("[data-count]").forEach((el) => (el.textContent = articles.length));
    render();
  };

  /* ---------- Render ---------- */
  const render = () => {
    if (!articles.length) {
      root.innerHTML = `
        <div class="empty-state">
          <p class="mb-2">You haven't published anything yet.</p>
          <a class="btn btn-primary btn-pill" href="articles.html?new=1">Write your first article</a>
        </div>`;
      return;
    }
    root.innerHTML = articles.map((a) => `
      <article class="my-article" data-id="${escapeHTML(a.id)}">
        <div class="flex-grow-1 min-w-0">
          <p class="article-date mb-1">${escapeHTML(dateLine(a))}</p>
          <h3 class="my-article-title">
            <a href="articles.html#${escapeHTML(a.id)}" class="text-reset">${escapeHTML(a.title)}</a>
          </h3>
          <p class="mb-0 muted">${escapeHTML(excerpt(a.content, 140))}</p>
        </div>
        <div class="my-article-actions">
          <button type="button" class="btn btn-outline-soft btn-pill btn-sm" data-action="edit">Edit</button>
          <button type="button" class="btn btn-outline-soft btn-pill btn-sm btn-danger-text" data-action="delete">Delete</button>
        </div>
      </article>`).join("");
  };

  /* ---------- Edit ---------- */
  const editModalEl = $("#edit-modal");
  const editForm = $("#edit-form");
  const editTitle = $("#edit-title-input");
  const editContent = $("#edit-content");
  const editStatus = $("#edit-status");
  let editingId = null;

  const updateEditCounts = () => {
    $("#edit-title-count").textContent = `${editTitle.value.length} / ${TITLE_MAX}`;
    $("#edit-content-count").textContent = `${editContent.value.length} / ${CONTENT_MAX}`;
  };
  editTitle.addEventListener("input", updateEditCounts);
  editContent.addEventListener("input", updateEditCounts);

  const setEditError = (field, message) => {
    const el = editForm.querySelector(`[data-for="${field}"]`);
    if (el) el.textContent = message;
    const input = editForm.querySelector(`[name="${field}"]`);
    if (input) input.classList.toggle("is-invalid", Boolean(message));
  };

  const setStatus = (el, type, message) => {
    el.className = "form-status" + (type ? ` is-${type}` : "");
    el.textContent = message || "";
  };

  const openEdit = (id) => {
    const a = articles.find((x) => x.id === id);
    if (!a) return;
    editingId = id;
    editTitle.value = a.title;
    editContent.value = a.content;
    setStatus(editStatus, "", "");
    updateEditCounts();
    window.bootstrap?.Modal.getOrCreateInstance(editModalEl).show();
  };

  editForm.addEventListener("submit", async (event) => {
    event.preventDefault();
    const title = editTitle.value.trim();
    const content = editContent.value.trim();
    let ok = true;

    setEditError("title", !title ? "Please add a title." : "");
    if (!title) ok = false;
    setEditError("content", !content ? "Please write some content." : "");
    if (!content) ok = false;
    if (!ok) return;

    const btn = editForm.querySelector('button[type="submit"]');
    btn.disabled = true;
    setStatus(editStatus, "", "Saving…");
    try {
      const { error } = await sb()
        .from("articles")
        .update({ title, content })
        .eq("id", editingId)
        .eq("author_id", user.id);
      if (error) throw error;

      window.bootstrap?.Modal.getOrCreateInstance(editModalEl).hide();
      await loadMyArticles();
    } catch (err) {
      setStatus(editStatus, "error", err.message || "Could not save changes. Please try again.");
    } finally {
      btn.disabled = false;
    }
  });

  /* ---------- Delete ---------- */
  const deleteModalEl = $("#delete-modal");
  const deleteStatus = $("#delete-status");
  const confirmBtn = $("#confirm-delete");

  const openDelete = (id) => {
    const a = articles.find((x) => x.id === id);
    if (!a) return;
    pendingDelete = a;
    $("#delete-article-title").textContent = a.title;
    setStatus(deleteStatus, "", "");
    window.bootstrap?.Modal.getOrCreateInstance(deleteModalEl).show();
  };

  // Public URLs look like .../storage/v1/object/public/attachments/<path>
  const storagePathFromUrl = (url) => {
    const marker = "/object/public/attachments/";
    const i = url.indexOf(marker);
    return i === -1 ? null : decodeURIComponent(url.slice(i + marker.length));
  };

  confirmBtn.addEventListener("click", async () => {
    if (!pendingDelete) return;
    confirmBtn.disabled = true;
    setStatus(deleteStatus, "", "Deleting…");
    try {
      // 1. Remove this article's attachment files (the owner's folder only).
      const paths = (pendingDelete.attachments || [])
        .map((f) => storagePathFromUrl(f.url))
        .filter(Boolean);
      if (paths.length) {
        const { error: stErr } = await sb().storage.from("attachments").remove(paths);
        if (stErr) throw stErr;
      }

      // 2. Delete the article row.
      const { error } = await sb()
        .from("articles")
        .delete()
        .eq("id", pendingDelete.id)
        .eq("author_id", user.id);
      if (error) throw error;

      pendingDelete = null;
      window.bootstrap?.Modal.getOrCreateInstance(deleteModalEl).hide();
      await loadMyArticles();
    } catch (err) {
      setStatus(deleteStatus, "error", err.message || "Could not delete. Please try again.");
    } finally {
      confirmBtn.disabled = false;
    }
  });

  /* ---------- Wiring ---------- */
  root.addEventListener("click", (e) => {
    const btn = e.target.closest("[data-action]");
    if (!btn) return;
    const id = btn.closest("[data-id]")?.dataset.id;
    if (btn.dataset.action === "edit") openEdit(id);
    if (btn.dataset.action === "delete") openDelete(id);
  });

  $("#logout-profile")?.addEventListener("click", () => sb().auth.signOut());

  document.addEventListener("tca:auth-changed", async (e) => {
    if (!e.detail.profile) { user = null; return; }
    await loadProfileInfo();
    await loadMyArticles();
  });

  document.addEventListener("tca:article-added", loadMyArticles);
})();
