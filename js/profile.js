/* Profile page: your details and bio, your posts and resources (tabs), grid or
   list layout. Logged-out visitors are sent to log in; this page never shows.
*/
(() => {
  "use strict";

  const main = document.getElementById("main");
  if (!main || !document.getElementById("panel-posts")) return;

  const sb = () => window.tcaClient;
  const { escapeHTML: esc, formatDate, excerpt } = window.TCA;
  const { toast, modal, menuHTML } = window.TCAUI;
  const P = () => window.TCAPosts;
  const R = () => window.TCAResources;

  let me = null;
  let profile = null;
  let myPosts = [];
  let myResources = [];
  let ready = false;

  /* ---------- Access ---------- */
  const goLogin = () => location.replace("login.html?next=profile.html");

  document.addEventListener("tca:auth-changed", async (e) => {
    me = e.detail.userId || null;
    if (!me) return goLogin();
    profile = e.detail.profile;
    if (!ready) {
      ready = true;
      main.hidden = false;
    }
    await loadProfile();
    await Promise.all([loadPosts(), loadResources()]);
  });

  if (!sb()) goLogin();

  /* ---------- Header info ---------- */
  const loadProfile = async () => {
    const { data } = await sb().from("profiles").select("username, bio, avatar_url, created_at").eq("id", me).maybeSingle();
    profile = data || profile;
    if (!profile) return;
    const { data: { user } } = await sb().auth.getUser();
    document.querySelectorAll("[data-username]").forEach((el) => (el.textContent = profile.username));
    document.querySelectorAll("[data-email]").forEach((el) => (el.textContent = user?.email || ""));
    document.querySelectorAll("[data-joined]").forEach((el) => (el.textContent = formatDate(profile.created_at)));
    document.getElementById("profile-bio").textContent = profile.bio || "";
    document.getElementById("profile-avatar").innerHTML = P().avatarHTML(profile.avatar_url, profile.username, "avatar-xl");
    document.title = `@${profile.username} · The Coded Adventures`;
  };

  /* ---------- Posts ---------- */
  const TILE_FIELDS = "id, title, content, author_id, author_username, created_at, updated_at, attachments";

  const postTile = (a) => {
    const menu = menuHTML([{ action: "edit", label: "Edit post" }, { action: "delete", label: "Delete post", danger: true }]);
    return `
      <article class="p-tile" data-id="${esc(a.id)}">
        <div class="p-tile-media" data-act="read" role="button" tabindex="0" aria-label="Open ${esc(a.title)}">
          ${P().coverHTML(a)}
          <div class="p-tile-overlay"><span>${esc(a.title)}</span></div>
        </div>
        <div class="p-tile-foot">
          <span class="muted small">${esc(formatDate(a.created_at))}</span>
          ${menu}
        </div>
      </article>`;
  };

  const postRow = (a) => {
    const menu = menuHTML([{ action: "edit", label: "Edit post" }, { action: "delete", label: "Delete post", danger: true }]);
    return `
      <article class="p-row" data-id="${esc(a.id)}">
        <div class="p-row-thumb" data-act="read" role="button" tabindex="0" aria-label="Open ${esc(a.title)}">${P().coverHTML(a)}</div>
        <div class="p-row-body" data-act="read" role="button" tabindex="0">
          <p class="article-date mb-1">${esc(formatDate(a.created_at))}${a.updated_at && a.updated_at !== a.created_at && new Date(a.updated_at) - new Date(a.created_at) > 60000 ? ` · Edited ${esc(formatDate(a.updated_at))}` : ""}</p>
          <h3 class="p-row-title">${esc(a.title)}</h3>
          <p class="muted mb-0">${esc(excerpt(a.content, 160))}</p>
        </div>
        ${menu}
      </article>`;
  };

  const renderPosts = () => {
    const box = document.getElementById("my-posts");
    document.querySelectorAll('[data-count="posts"]').forEach((el) => (el.textContent = myPosts.length));
    if (!myPosts.length) {
      box.innerHTML = `<div class="empty-state"><p class="mb-2">No posts yet.</p>
        <button type="button" class="btn btn-primary btn-pill" data-open-compose>Write your first post</button></div>`;
      return;
    }
    const isList = box.classList.contains("view-list");
    box.innerHTML = isList ? myPosts.map(postRow).join("") : myPosts.map(postTile).join("");
  };

  const loadPosts = async () => {
    const { data, error } = await sb().from("articles").select(TILE_FIELDS)
      .eq("author_id", me).order("created_at", { ascending: false });
    if (error) {
      document.getElementById("my-posts").innerHTML = '<p class="muted">Your posts could not be loaded.</p>';
      return;
    }
    myPosts = data || [];
    P().setList(myPosts);
    renderPosts();
  };

  /* ---------- Resources ---------- */
  const resourceTile = (r) => R().cardHTML(r, { compact: true });

  const renderResources = () => {
    const box = document.getElementById("my-resources");
    document.querySelectorAll('[data-count="resources"]').forEach((el) => (el.textContent = myResources.length));
    if (!myResources.length) {
      box.innerHTML = `<div class="empty-state"><p class="mb-2">No resources yet.</p>
        <button type="button" class="btn btn-primary btn-pill" id="empty-add-resource">Add a resource</button></div>`;
      return;
    }
    box.innerHTML = myResources.map((r) => `<div class="p-res">${resourceTile(r)}</div>`).join("");
  };

  const loadResources = async () => {
    const all = await R().load();
    myResources = all.filter((r) => r.author_id === me);
    renderResources();
  };

  /* ---------- Tabs and layout ---------- */
  const tabs = document.querySelectorAll(".profile-tab");
  const showTab = (name) => {
    tabs.forEach((t) => {
      const on = t.dataset.tab === name;
      t.classList.toggle("active", on);
      t.setAttribute("aria-selected", String(on));
      t.tabIndex = on ? 0 : -1;
    });
    document.getElementById("panel-posts").hidden = name !== "posts";
    document.getElementById("panel-resources").hidden = name !== "resources";
  };
  tabs.forEach((t) => t.addEventListener("click", () => showTab(t.dataset.tab)));

  const VIEW_KEY = "tca-profile-view";

  // Only changes classes and button state (no re-render).
  const applyView = (view) => {
    document.querySelectorAll(".view-btn").forEach((b) => {
      const on = b.dataset.view === view;
      b.classList.toggle("active", on);
      b.setAttribute("aria-pressed", String(on));
    });
    ["my-posts", "my-resources"].forEach((id) => {
      const el = document.getElementById(id);
      el.classList.toggle("view-grid", view === "grid");
      el.classList.toggle("view-list", view === "list");
    });
  };

  const setView = (view) => {
    applyView(view);
    try { localStorage.setItem(VIEW_KEY, view); } catch (_) { /* storage blocked: keep going */ }
    renderPosts();
    renderResources();
  };
  document.querySelectorAll(".view-btn").forEach((b) => b.addEventListener("click", () => setView(b.dataset.view)));

  // Default is list; the last choice is remembered in this browser.
  let initialView = "list";
  try { initialView = localStorage.getItem(VIEW_KEY) === "grid" ? "grid" : "list"; } catch (_) { /* default */ }
  applyView(initialView);

  /* ---------- Clicks ---------- */
  document.getElementById("my-posts").addEventListener("click", (e) => {
    const el = e.target.closest("[data-act], [data-action]");
    if (!el) return;
    const id = el.closest("[data-id]")?.dataset.id;
    if (!id) return;
    const post = P().byId.get(id) || myPosts.find((x) => x.id === id);
    if (!post) return;
    const act = el.dataset.act || el.dataset.action;
    if (act === "read") return P().openRead(post);
    if (act === "edit") return P().openEdit(id);
    if (act === "delete") return P().deletePost(id);
  });

  document.getElementById("my-resources").addEventListener("click", (e) => {
    const el = e.target.closest("[data-act], [data-action]");
    if (!el) return;
    const id = el.closest("[data-id]")?.dataset.id;
    if (!id) return;
    const act = el.dataset.act || el.dataset.action;
    if (act === "view") return R().openView(id);
    if (act === "edit") return R().openEdit(id);
    if (act === "delete") return R().deleteResource(id);
  });

  document.getElementById("my-resources").addEventListener("click", (e) => {
    if (e.target.closest("#empty-add-resource")) R().openAdd();
  });

  // Keep both tabs in step after any change, from either tab.
  document.addEventListener("tca:post-updated", loadPosts);
  document.addEventListener("tca:post-deleted", loadPosts);
  document.addEventListener("tca:article-added", loadPosts);
  document.addEventListener("tca:resources-changed", loadResources);

  /* ---------- Edit profile (picture and bio) ---------- */
  const pForm = document.getElementById("profile-form");
  const pBio = document.getElementById("pm-bio");
  const pFile = document.getElementById("pm-avatar");
  const pStatus = document.getElementById("pm-status");
  const pPreview = document.getElementById("pm-avatar-preview");
  let pendingAvatar = null;
  let pendingPreset = null;

  // Default pictures, stored as absolute URLs so they work from any page.
  const PRESETS = [1, 2, 3, 4, 5, 6].map((n) => new URL(`assets/avatars/avatar-${n}.png`, location.href).href);
  const presetBox = document.getElementById("avatar-presets");

  const renderPresets = (current) => {
    presetBox.innerHTML = PRESETS.map((url, i) => {
      const on = url === current;
      return `<button type="button" class="avatar-preset" role="radio" aria-checked="${on}" aria-label="Default picture ${i + 1}" data-preset="${url}"><img src="${url}" alt=""></button>`;
    }).join("");
  };

  presetBox.addEventListener("click", (e) => {
    const btn = e.target.closest("[data-preset]");
    if (!btn) return;
    pendingPreset = btn.dataset.preset;
    pendingAvatar = null;
    pFile.value = "";
    document.querySelector('[data-for="avatar"]').textContent = "";
    renderPresets(pendingPreset);
    pPreview.innerHTML = P().avatarHTML(pendingPreset, profile?.username, "avatar-lg");
  });

  const updateBioCount = () => { document.getElementById("pm-bio-count").textContent = `${pBio.value.length} / 160`; };
  pBio.addEventListener("input", updateBioCount);

  document.getElementById("open-profile-edit").addEventListener("click", () => {
    pBio.value = profile?.bio || "";
    pendingAvatar = null;
    pendingPreset = null;
    pFile.value = "";
    renderPresets(profile?.avatar_url);
    pPreview.innerHTML = P().avatarHTML(profile?.avatar_url, profile?.username, "avatar-lg");
    pStatus.className = "form-status";
    pStatus.textContent = "";
    updateBioCount();
    modal("profile-modal")?.show();
  });

  pFile.addEventListener("change", () => {
    const f = pFile.files[0];
    const err = document.querySelector('[data-for="avatar"]');
    err.textContent = "";
    if (!f) return;
    if (f.size > 2 * 1024 * 1024) { err.textContent = "Please choose an image under 2 MB."; pFile.value = ""; return; }
    pendingAvatar = f;
    pendingPreset = null;
    renderPresets(null);
    pPreview.innerHTML = `<img class="avatar avatar-lg" src="${URL.createObjectURL(f)}" alt="">`;
  });

  pForm.addEventListener("submit", async (e) => {
    e.preventDefault();
    const btn = pForm.querySelector('button[type="submit"]');
    btn.disabled = true;
    pStatus.className = "form-status";
    pStatus.textContent = "Saving…";
    try {
      const update = { bio: pBio.value.trim() || null };
      if (pendingAvatar) {
        const ext = (pendingAvatar.name.split(".").pop() || "png").toLowerCase().replace(/[^a-z0-9]/g, "");
        const path = `${me}/avatar-${Date.now()}.${ext}`;
        const { error: upErr } = await sb().storage.from("avatars").upload(path, pendingAvatar, { upsert: false });
        if (upErr) throw upErr;
        update.avatar_url = sb().storage.from("avatars").getPublicUrl(path).data.publicUrl;
      } else if (pendingPreset) {
        update.avatar_url = pendingPreset;
      }
      const { error } = await sb().from("profiles").update(update).eq("id", me);
      if (error) throw error;
      modal("profile-modal")?.hide();
      toast("Profile saved");
      await loadProfile();
    } catch (err) {
      pStatus.className = "form-status is-error";
      pStatus.textContent = err.message || "Could not save. Please try again.";
    } finally {
      btn.disabled = false;
    }
  });

  document.getElementById("logout-profile").addEventListener("click", () => sb().auth.signOut());
})();
