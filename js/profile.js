/* Profile page (logged-in only): profile info and picture, the user's articles (list or grid)
   and the resources they added, each with a three-dot menu for Edit and Delete.
   Row-level security also enforces ownership on the server.
*/
(() => {
  "use strict";

  const root = document.getElementById("my-articles");
  if (!root) return;

  const sb = () => window.tcaClient;
  const { escapeHTML, formatDate, dateLine, excerpt, coverFor, placeholderStyle, plainPreview, articleLink } = window.TCA;

  const TITLE_MAX = 200;
  const CONTENT_MAX = 10000;
  const BIO_MAX = 160;
  const AVATAR_MAX_MB = 2;
  const RES_TITLE_MAX = 100;
  const RES_DESC_MAX = 500;
  const VIEW_KEY = "tca-profile-view";
  const AVATAR_NAMES = ["Byte", "Pixel", "Circuit", "Nano", "Volt", "Chip"];
  const PRESET_AVATARS = [1, 2, 3, 4, 5, 6].map((n) => `assets/avatars/avatar-${n}.png`);

  let user = null;        // { id, email }
  let profile = null;     // { username, created_at, bio, avatar_url }
  let articles = [];
  let resources = [];
  let pendingDelete = null;     // article
  let pendingResourceDelete = null;
  let view = "list";
  let tab = "articles";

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

  // Three-dot menu: Edit and Delete sit behind the button, not on the row itself.
  const itemMenu = (label, kind, id) => `
    <div class="dropdown item-menu-wrap">
      <button type="button" class="item-menu-btn" data-bs-toggle="dropdown" aria-expanded="false"
              aria-label="More options for ${escapeHTML(label)}" title="More options">
        <svg width="18" height="18" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><circle cx="5" cy="12" r="2"/><circle cx="12" cy="12" r="2"/><circle cx="19" cy="12" r="2"/></svg>
      </button>
      <ul class="dropdown-menu dropdown-menu-end item-menu">
        <li><button class="dropdown-item" type="button" data-action="edit" data-kind="${kind}" data-id="${escapeHTML(id)}">Edit</button></li>
        <li><button class="dropdown-item text-danger" type="button" data-action="delete" data-kind="${kind}" data-id="${escapeHTML(id)}">Delete</button></li>
      </ul>
    </div>`;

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

    // Rename the page after the username: browser title, nav label and heading.
    if (profile?.username) {
      document.title = `@${profile.username} · The Coded Adventure`;
      document.querySelectorAll("[data-nav-profile]").forEach((el) => (el.textContent = `@${profile.username}`));
    }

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
              aria-label="${AVATAR_NAMES[i]}" title="${AVATAR_NAMES[i]}" data-src="${src}">
        <img src="${src}" alt=""><span class="avatar-name">${AVATAR_NAMES[i]}</span>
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

  /* ---------- Tabs (Articles / Resources) ---------- */
  const showTab = (name) => {
    tab = name;
    document.querySelectorAll("[data-tab]").forEach((b) => {
      const on = b.dataset.tab === name;
      b.classList.toggle("active", on);
      b.setAttribute("aria-selected", String(on));
    });
    $("#pane-articles").hidden = name !== "articles";
    $("#pane-resources").hidden = name !== "resources";
    $("#articles-view-toggle").hidden = name !== "articles";
  };

  document.querySelectorAll("[data-tab]").forEach((btn) => {
    btn.addEventListener("click", () => showTab(btn.dataset.tab));
  });

  const setCounts = () => {
    document.querySelectorAll("[data-count-articles]").forEach((el) => (el.textContent = articles.length));
    document.querySelectorAll("[data-count-resources]").forEach((el) => (el.textContent = resources.length));
  };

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
    setCounts();
    renderArticles();
  };

  /* ---------- Load resources ---------- */
  const loadMyResources = async () => {
    if (!user) return;
    const { data, error } = await sb()
      .from("resources")
      .select("id, type, tags, title, description, url, created_at")
      .eq("author_id", user.id)
      .order("created_at", { ascending: false });
    if (error) {
      $("#my-resources").innerHTML = '<p class="muted">Your resources could not be loaded right now.</p>';
      return;
    }
    resources = data || [];
    setCounts();
    renderResources();
  };

  /* ---------- Render articles (list or grid) ---------- */
  const listItem = (a) => `
    <article class="my-article" data-id="${escapeHTML(a.id)}">
      <div class="flex-grow-1 min-w-0">
        <p class="article-date mb-1">${escapeHTML(dateLine(a))}</p>
        <h3 class="my-article-title">
          <a href="${articleLink(a.id)}" class="text-reset">${escapeHTML(a.title)}</a>
        </h3>
        <p class="mb-0 muted">${escapeHTML(plainPreview(a.content, 140))}</p>
      </div>
      ${itemMenu(a.title, "article", a.id)}
    </article>`;

  const gridItem = (a) => {
    const cover = coverFor(a);
    const media = cover
      ? `<img class="grid-cover" src="${escapeHTML(cover)}" alt="">`
      : `<div class="grid-cover grid-cover--placeholder" style="${placeholderStyle(a.title)}" aria-hidden="true"><span>${escapeHTML((a.title || "?").charAt(0).toUpperCase())}</span></div>`;
    return `
    <article class="grid-item" data-id="${escapeHTML(a.id)}">
      <a class="grid-link" href="${articleLink(a.id)}" aria-label="Read ${escapeHTML(a.title)}">${media}</a>
      <div class="grid-meta">
        <div class="my-article-head">
          <h3 class="grid-title">${escapeHTML(a.title)}</h3>
          ${itemMenu(a.title, "article", a.id)}
        </div>
      </div>
    </article>`;
  };

  const applyView = () => {
    root.classList.toggle("is-grid", view === "grid");
    document.querySelectorAll("[data-view]").forEach((b) =>
      b.setAttribute("aria-pressed", String(b.dataset.view === view)));
  };

  const renderArticles = () => {
    applyView();
    if (!articles.length) {
      root.innerHTML = `
        <div class="empty-state">
          <p class="mb-2">You haven't published any articles yet.</p>
          <a class="btn btn-primary btn-pill" href="articles.html?new=1">Write your first article</a>
        </div>`;
      return;
    }
    root.innerHTML = articles.map(view === "grid" ? gridItem : listItem).join("");
  };

  /* ---------- Render resources ---------- */
  const renderResources = () => {
    const box = $("#my-resources");
    if (!resources.length) {
      box.innerHTML = `
        <div class="empty-state">
          <p class="mb-2">You haven't added any resources yet.</p>
          <p class="muted small mb-0">Use the + button on the home page to add one.</p>
        </div>`;
      return;
    }
    box.innerHTML = resources.map((r) => `
      <article class="my-resource" data-id="${escapeHTML(r.id)}">
        <div class="flex-grow-1 min-w-0">
          <p class="article-date mb-1">${escapeHTML(r.type || "Resource")}</p>
          <h3 class="my-resource-title">
            <a href="${escapeHTML(r.url)}" target="_blank" rel="noopener" class="text-reset">${escapeHTML(r.title)}</a>
          </h3>
          <p class="mb-0 muted">${escapeHTML(excerpt(r.description, 140))}</p>
        </div>
        ${itemMenu(r.title, "resource", r.id)}
      </article>`).join("");
  };

  document.querySelectorAll("[data-view]").forEach((btn) => {
    btn.addEventListener("click", () => {
      view = btn.dataset.view;
      try { localStorage.setItem(VIEW_KEY, view); } catch (_) { /* private mode */ }
      renderArticles();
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

      // 2. Delete the article row (likes, clocks and comments go with it).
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

  /* ---------- Edit resource ---------- */
  const resEditModalEl = $("#resource-edit-modal");
  const resEditForm = $("#resource-edit-form");
  const resTitle = $("#resource-edit-title-input");
  const resDesc = $("#resource-edit-desc");
  const resUrl = $("#resource-edit-url");
  const resEditStatus = $("#resource-edit-status");
  let editingResourceId = null;

  const updateResCounts = () => {
    $("#resource-edit-title-count").textContent = `${resTitle.value.length} / ${RES_TITLE_MAX}`;
    $("#resource-edit-desc-count").textContent = `${resDesc.value.length} / ${RES_DESC_MAX}`;
  };
  resTitle.addEventListener("input", updateResCounts);
  resDesc.addEventListener("input", updateResCounts);

  const setResError = (field, message) => {
    const el = resEditForm.querySelector(`[data-for="${field}"]`);
    if (el) el.textContent = message;
    const input = resEditForm.querySelector(`[name="${field}"]`);
    if (input) input.classList.toggle("is-invalid", Boolean(message));
  };

  const openResourceEdit = (id) => {
    const r = resources.find((x) => x.id === id);
    if (!r) return;
    editingResourceId = id;
    resTitle.value = r.title;
    resDesc.value = r.description;
    resUrl.value = r.url;
    setStatus(resEditStatus, "", "");
    ["title", "description", "url"].forEach((f) => setResError(f, ""));
    updateResCounts();
    bootstrapModal(resEditModalEl).show();
  };

  const isHttpUrl = (value) => {
    try {
      const u = new URL(value);
      return u.protocol === "http:" || u.protocol === "https:";
    } catch (_) {
      return false;
    }
  };

  resEditForm.addEventListener("submit", async (event) => {
    event.preventDefault();
    const title = resTitle.value.trim();
    const description = resDesc.value.trim();
    const url = resUrl.value.trim();
    let ok = true;

    const titleErr = !title ? "Add a title." : title.length > RES_TITLE_MAX ? `Title must be ${RES_TITLE_MAX} characters or fewer.` : "";
    setResError("title", titleErr); if (titleErr) ok = false;
    const descErr = !description ? "Add a description." : description.length > RES_DESC_MAX ? `Description must be ${RES_DESC_MAX} characters or fewer.` : "";
    setResError("description", descErr); if (descErr) ok = false;
    const urlErr = !url ? "Add a link to the resource." : !isHttpUrl(url) ? "Enter a full link starting with https://" : "";
    setResError("url", urlErr); if (urlErr) ok = false;
    if (!ok) return;

    const btn = resEditForm.querySelector('button[type="submit"]');
    btn.disabled = true;
    setStatus(resEditStatus, "", "Saving…");
    try {
      const { error } = await sb()
        .from("resources")
        .update({ title, description, url })
        .eq("id", editingResourceId)
        .eq("author_id", user.id);
      if (error) throw error;
      bootstrapModal(resEditModalEl).hide();
      await loadMyResources();
    } catch (err) {
      setStatus(resEditStatus, "error", err.message || "Could not save changes. Please try again.");
    } finally {
      btn.disabled = false;
    }
  });

  /* ---------- Delete resource ---------- */
  const resDelModalEl = $("#resource-delete-modal");
  const resDelStatus = $("#resource-delete-status");
  const confirmResDelete = $("#confirm-resource-delete");

  const openResourceDelete = (id) => {
    const r = resources.find((x) => x.id === id);
    if (!r) return;
    pendingResourceDelete = r;
    $("#resource-delete-name").textContent = r.title;
    setStatus(resDelStatus, "", "");
    bootstrapModal(resDelModalEl).show();
  };

  confirmResDelete.addEventListener("click", async () => {
    if (!pendingResourceDelete) return;
    confirmResDelete.disabled = true;
    setStatus(resDelStatus, "", "Deleting…");
    try {
      const { error } = await sb()
        .from("resources")
        .delete()
        .eq("id", pendingResourceDelete.id)
        .eq("author_id", user.id);
      if (error) throw error;
      pendingResourceDelete = null;
      bootstrapModal(resDelModalEl).hide();
      await loadMyResources();
    } catch (err) {
      setStatus(resDelStatus, "error", err.message || "Could not delete. Please try again.");
    } finally {
      confirmResDelete.disabled = false;
    }
  });

  /* ---------- Wiring: three-dot menu actions ---------- */
  const onMenuAction = (e) => {
    const btn = e.target.closest("[data-action][data-kind]");
    if (!btn) return;
    const { action, kind, id } = btn.dataset;
    if (kind === "article") {
      if (action === "edit") openEdit(id);
      if (action === "delete") openDelete(id);
    } else if (kind === "resource") {
      if (action === "edit") openResourceEdit(id);
      if (action === "delete") openResourceDelete(id);
    }
  };
  root.addEventListener("click", onMenuAction);
  $("#my-resources").addEventListener("click", onMenuAction);

  $("#logout-profile")?.addEventListener("click", () => sb().auth.signOut());

  /* ---------- Logged-out visitors: the profile page is not shown ---------- */
  // Loads everything the profile shows. Safe to call more than once.
  const loadAll = async () => {
    await loadProfileInfo();
    await Promise.all([loadMyArticles(), loadMyResources()]);
    showTab(tab);
  };

  // Send logged-out visitors to log in instead of showing a profile.
  const requireLogin = () => {
    user = null;
    window.location.replace("login.html");
  };

  // On a fresh page load the auth-changed event can fire before this script is listening,
  // so load from the current session directly. Later logins and logouts come through the event.
  const init = async () => {
    if (!sb()) return;
    const { data: { session } } = await sb().auth.getSession();
    if (!session) return requireLogin();
    await loadAll();
  };

  document.addEventListener("tca:auth-changed", (e) => {
    if (!e.detail.profile) return requireLogin();
    loadAll();
  });

  init();

  document.addEventListener("tca:article-added", loadMyArticles);
  document.addEventListener("tca:resource-added", loadMyResources);

  // Remember the chosen view between visits.
  try {
    if (localStorage.getItem(VIEW_KEY) === "grid") view = "grid";
  } catch (_) { /* private mode */ }
})();
