/* Profile page: the logged-in user's own articles (list or grid) with edit and delete,
   plus profile picture and bio. Row-level security also enforces ownership on the server.
*/
(() => {
  "use strict";

  const root = document.getElementById("my-articles");
  if (!root) return;

  const sb = () => window.tcaClient;
  const { escapeHTML, formatDate, dateLine, excerpt, coverFor, placeholderStyle } = window.TCA;

  const TITLE_MAX = 200;
  const CONTENT_MAX = 2000;
  const BIO_MAX = 160;
  const AVATAR_MAX_MB = 2;
  const VIEW_KEY = "tca-profile-view";
  const PRESET_AVATARS = [1, 2, 3, 4, 5, 6].map((n) => `assets/avatars/avatar-${n}.svg`);

  let user = null;        // { id, email }
  let profile = null;     // { username, created_at, bio, avatar_url }
  let articles = [];
  let pendingDelete = null;
  let view = "list";

  const $ = (sel) => document.querySelector(sel);
  const bootstrapModal = (el) => window.bootstrap?.Modal.getOrCreateInstance(el);

  const setStatus = (el, type, message) => {
    el.className = "form-status" + (type ? ` is-${type}` : "");
    el.textContent = message || "";
  };

  // Public URLs look like .../storage/v1/object/public/<bucket>/<path>
  const storagePathFromUrl = (url, bucket) => {
    const marker = `/object/public/${bucket}/`;
    const i = url.indexOf(marker);
    return i === -1 ? null : decodeURIComponent(url.slice(i + marker.length));
  };

  /* ---------- Profile info, avatar and bio ---------- */
  const paintAvatar = () => {
    const initial = (profile?.username || "?").charAt(0).toUpperCase();
    ["#profile-avatar", "#profile-avatar-preview"].forEach((sel) => {
      const el = $(sel);
      if (!el) return;
      el.innerHTML = profile?.avatar_url
        ? `<img src="${escapeHTML(profile.avatar_url)}" alt="">`
        : escapeHTML(initial);
    });
  };

  const loadProfileInfo = async () => {
    const { data: { session } } = await sb().auth.getSession();
    if (!session) return;
    user = { id: session.user.id, email: session.user.email };

    const { data } = await sb()
      .from("profiles")
      .select("username, created_at, bio, avatar_url")
      .eq("id", user.id)
      .maybeSingle();
    profile = data;

    document.querySelectorAll("[data-username]").forEach((el) => (el.textContent = profile?.username || ""));
    document.querySelectorAll("[data-email]").forEach((el) => (el.textContent = user.email || ""));
    document.querySelectorAll("[data-joined]").forEach((el) => (el.textContent = profile ? formatDate(profile.created_at) : ""));

    const bio = $("#profile-bio");
    if (bio) {
      bio.textContent = profile?.bio || "";
      bio.hidden = !profile?.bio;
    }
    paintAvatar();
  };

  const profileModalEl = $("#profile-modal");
  const profileForm = $("#profile-form");
  const profileStatus = $("#profile-status");
  const avatarInput = $("#profile-avatar-input");
  const bioInput = $("#profile-bio-input");
  const bioCount = $("#profile-bio-count");
  let newAvatarFile = null;
  let selectedPreset = null;

  const renderPresets = () => {
    const box = $("#avatar-presets");
    if (!box) return;
    box.innerHTML = PRESET_AVATARS.map((src, i) => `
      <button type="button" class="avatar-preset" role="radio" aria-checked="${src === selectedPreset}"
              aria-label="Default picture ${i + 1}" data-src="${src}">
        <img src="${src}" alt="">
      </button>`).join("");
  };

  $("#avatar-presets")?.addEventListener("click", (e) => {
    const btn = e.target.closest("[data-src]");
    if (!btn) return;
    selectedPreset = btn.dataset.src;
    newAvatarFile = null;
    avatarInput.value = "";
    setProfileError("avatar", "");
    $("#profile-avatar-preview").innerHTML = `<img src="${selectedPreset}" alt="">`;
    renderPresets();
  });

  const setProfileError = (field, message) => {
    const el = profileForm.querySelector(`[data-for="${field}"]`);
    if (el) el.textContent = message;
    const input = profileForm.querySelector(`[name="${field}"]`);
    if (input) input.classList.toggle("is-invalid", Boolean(message));
  };

  const openProfileEdit = () => {
    newAvatarFile = null;
    selectedPreset = null;
    avatarInput.value = "";
    renderPresets();
    bioInput.value = profile?.bio || "";
    bioCount.textContent = `${bioInput.value.length} / ${BIO_MAX}`;
    setProfileError("avatar", "");
    setProfileError("bio", "");
    setStatus(profileStatus, "", "");
    paintAvatar();
  };

  $("#edit-profile-btn")?.addEventListener("click", openProfileEdit);

  bioInput.addEventListener("input", () => {
    bioCount.textContent = `${bioInput.value.length} / ${BIO_MAX}`;
  });

  avatarInput.addEventListener("change", () => {
    const file = avatarInput.files?.[0] || null;
    setProfileError("avatar", "");
    if (file && file.size > AVATAR_MAX_MB * 1024 * 1024) {
      setProfileError("avatar", `Picture must be ${AVATAR_MAX_MB} MB or smaller.`);
      avatarInput.value = "";
      newAvatarFile = null;
      return;
    }
    newAvatarFile = file;
    if (file) selectedPreset = null;
    renderPresets();
    if (file) $("#profile-avatar-preview").innerHTML = `<img src="${URL.createObjectURL(file)}" alt="">`;
  });

  profileForm.addEventListener("submit", async (event) => {
    event.preventDefault();
    const bio = bioInput.value.trim();
    if (bio.length > BIO_MAX) {
      setProfileError("bio", `Bio must be ${BIO_MAX} characters or fewer.`);
      return;
    }
    setProfileError("bio", "");

    const btn = profileForm.querySelector('button[type="submit"]');
    btn.disabled = true;
    setStatus(profileStatus, "", "Saving…");
    try {
      const update = { bio: bio || null };

      if (selectedPreset) {
        update.avatar_url = selectedPreset;
      } else if (newAvatarFile) {
        const ext = ((newAvatarFile.name.split(".").pop() || "jpg").toLowerCase().replace(/[^a-z0-9]/g, "")) || "jpg";
        const path = `${user.id}/avatar-${Date.now()}.${ext}`;
        const { error: upErr } = await sb().storage
          .from("avatars")
          .upload(path, newAvatarFile, { upsert: false, contentType: newAvatarFile.type || undefined });
        if (upErr) throw upErr;
        update.avatar_url = sb().storage.from("avatars").getPublicUrl(path).data.publicUrl;
      }

      const { error } = await sb().from("profiles").update(update).eq("id", user.id);
      if (error) throw error;

      // Tidy up the previous picture (own folder only). A failure here doesn't matter.
      if (update.avatar_url && profile?.avatar_url) {
        const old = storagePathFromUrl(profile.avatar_url, "avatars");
        if (old) sb().storage.from("avatars").remove([old]).catch(() => {});
      }

      await loadProfileInfo();
      bootstrapModal(profileModalEl).hide();
    } catch (err) {
      setStatus(profileStatus, "error", err.message || "Could not save your profile. Please try again.");
    } finally {
      btn.disabled = false;
    }
  });

  /* ---------- Load articles ---------- */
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

  /* ---------- Render (list or grid) ---------- */
  const listItem = (a) => `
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
    </article>`;

  const gridItem = (a) => {
    const cover = coverFor(a);
    const media = cover
      ? `<img class="grid-cover" src="${escapeHTML(cover)}" alt="">`
      : `<div class="grid-cover grid-cover--placeholder" style="${placeholderStyle(a.title)}" aria-hidden="true"><span>${escapeHTML((a.title || "?").charAt(0).toUpperCase())}</span></div>`;
    return `
    <article class="grid-item" data-id="${escapeHTML(a.id)}">
      <a class="grid-link" href="articles.html#${escapeHTML(a.id)}" aria-label="Read ${escapeHTML(a.title)}">${media}</a>
      <div class="grid-meta">
        <h3 class="grid-title">${escapeHTML(a.title)}</h3>
        <div class="grid-actions">
          <button type="button" class="btn btn-outline-soft btn-pill btn-sm" data-action="edit">Edit</button>
          <button type="button" class="btn btn-outline-soft btn-pill btn-sm btn-danger-text" data-action="delete">Delete</button>
        </div>
      </div>
    </article>`;
  };

  const applyView = () => {
    root.classList.toggle("is-grid", view === "grid");
    document.querySelectorAll("[data-view]").forEach((b) =>
      b.setAttribute("aria-pressed", String(b.dataset.view === view)));
  };

  const render = () => {
    applyView();
    if (!articles.length) {
      root.innerHTML = `
        <div class="empty-state">
          <p class="mb-2">You haven't published anything yet.</p>
          <a class="btn btn-primary btn-pill" href="articles.html?new=1">Write your first article</a>
        </div>`;
      return;
    }
    root.innerHTML = articles.map(view === "grid" ? gridItem : listItem).join("");
  };

  document.querySelectorAll("[data-view]").forEach((btn) => {
    btn.addEventListener("click", () => {
      view = btn.dataset.view;
      try { localStorage.setItem(VIEW_KEY, view); } catch (_) { /* private mode */ }
      render();
    });
  });

  /* ---------- Edit article ---------- */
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

  const openEdit = (id) => {
    const a = articles.find((x) => x.id === id);
    if (!a) return;
    editingId = id;
    editTitle.value = a.title;
    editContent.value = a.content;
    setStatus(editStatus, "", "");
    updateEditCounts();
    bootstrapModal(editModalEl).show();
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

      bootstrapModal(editModalEl).hide();
      await loadMyArticles();
    } catch (err) {
      setStatus(editStatus, "error", err.message || "Could not save changes. Please try again.");
    } finally {
      btn.disabled = false;
    }
  });

  /* ---------- Delete article ---------- */
  const deleteModalEl = $("#delete-modal");
  const deleteStatus = $("#delete-status");
  const confirmBtn = $("#confirm-delete");

  const openDelete = (id) => {
    const a = articles.find((x) => x.id === id);
    if (!a) return;
    pendingDelete = a;
    $("#delete-article-title").textContent = a.title;
    setStatus(deleteStatus, "", "");
    bootstrapModal(deleteModalEl).show();
  };

  confirmBtn.addEventListener("click", async () => {
    if (!pendingDelete) return;
    confirmBtn.disabled = true;
    setStatus(deleteStatus, "", "Deleting…");
    try {
      // 1. Remove this article's attachment files (the owner's folder only).
      const paths = (pendingDelete.attachments || [])
        .map((f) => storagePathFromUrl(f.url, "attachments"))
        .filter(Boolean);
      if (paths.length) {
        const { error: stErr } = await sb().storage.from("attachments").remove(paths);
        if (stErr) throw stErr;
      }

      // 2. Delete the article row (likes and comments go with it).
      const { error } = await sb()
        .from("articles")
        .delete()
        .eq("id", pendingDelete.id)
        .eq("author_id", user.id);
      if (error) throw error;

      pendingDelete = null;
      bootstrapModal(deleteModalEl).hide();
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

  // Remember the chosen view between visits.
  try {
    if (localStorage.getItem(VIEW_KEY) === "grid") view = "grid";
  } catch (_) { /* private mode */ }
})();
