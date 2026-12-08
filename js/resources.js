/* User-created resources: fixed-size cards on the home page, a full view popup,
   and an add/edit form. Owner-only edit and delete from the three-dot menu.
   Container: #resources-grid. Add button: #add-resource-btn (optional).
   Exposes window.TCAResources for the profile page.
*/
(() => {
  "use strict";

  const grid = document.getElementById("resources-grid");
  const sb = () => window.tcaClient;
  const { escapeHTML: esc, formatDate } = window.TCA;
  const { toast, modal, confirmDelete, menuHTML } = window.TCAUI;

  const TITLE_MAX = 120;
  const DESC_MAX = 1000;
  const KIND_MAX = 24;

  const SELECT = "id, title, description, kind, url, author_id, author_username, created_at, updated_at";

  let me = null;
  let list = [];
  const byId = new Map();
  let editingId = null;

  const isMine = (r) => Boolean(me) && r.author_id === me;

  /* ---------- Card (fixed size, trimmed text) ---------- */
  const cardHTML = (r, { compact = false } = {}) => {
    const menu = isMine(r)
      ? menuHTML([{ action: "edit", label: "Edit resource" }, { action: "delete", label: "Delete resource", danger: true }])
      : "";
    return `
      <article class="res-card${compact ? " is-compact" : ""}" data-id="${esc(r.id)}">
        <div class="res-card-top">
          <span class="tag">${esc(r.kind || "Resource")}</span>
          ${menu}
        </div>
        <h3 class="res-title" data-act="view" role="button" tabindex="0">${esc(r.title)}</h3>
        <p class="res-desc" data-act="view">${esc(r.description)}</p>
        <div class="res-card-foot">
          <span class="muted small">@${esc(r.author_username)} · ${esc(formatDate(r.created_at))}</span>
          <button type="button" class="link-btn" data-act="view">Details</button>
        </div>
      </article>`;
  };

  const render = () => {
    if (!grid) return;
    if (!list.length) {
      grid.innerHTML = '<div class="col-12"><p class="muted">No resources yet. Add the first one.</p></div>';
      return;
    }
    grid.innerHTML = list.map((r) =>
      `<div class="col-md-6 col-lg-4">${cardHTML(r)}</div>`).join("");
  };

  /* ---------- Load ---------- */
  const load = async () => {
    if (!sb()) {
      if (grid) grid.innerHTML = '<div class="col-12"><p class="muted">Resources will appear here once the site is connected.</p></div>';
      return [];
    }
    const { data, error } = await sb().from("resources").select(SELECT).order("created_at", { ascending: false });
    if (error) {
      console.error(error);
      if (grid) grid.innerHTML = '<div class="col-12"><p class="muted">Resources could not be loaded right now.</p></div>';
      return [];
    }
    list = data || [];
    byId.clear();
    list.forEach((r) => byId.set(r.id, r));
    render();
    return list;
  };

  /* ---------- View popup ---------- */
  const openView = (id) => {
    const r = byId.get(id);
    if (!r) return;
    document.getElementById("rv-kind").textContent = r.kind || "Resource";
    document.getElementById("resource-view-title").textContent = r.title;
    document.getElementById("rv-meta").textContent = `by @${r.author_username} · ${formatDate(r.created_at)}`;
    document.getElementById("rv-body").textContent = r.description;
    const link = document.getElementById("rv-link");
    link.hidden = !r.url;
    if (r.url) link.href = r.url;
    modal("resource-view-modal")?.show();
  };

  /* ---------- Add / edit form ---------- */
  const form = document.getElementById("resource-form");
  const fields = document.getElementById("resource-fields");
  const footer = document.getElementById("resource-footer");
  const loginPrompt = document.getElementById("resource-login-prompt");
  const status = document.getElementById("resource-status");
  const titleIn = document.getElementById("res-title");
  const kindIn = document.getElementById("res-kind");
  const urlIn = document.getElementById("res-url");
  const descIn = document.getElementById("res-desc");
  const descCount = document.getElementById("res-desc-count");

  const updateDescCount = () => { descCount.textContent = `${descIn.value.length} / ${DESC_MAX}`; };
  descIn.addEventListener("input", updateDescCount);

  const clearErrors = () => {
    form.querySelectorAll(".is-invalid").forEach((el) => el.classList.remove("is-invalid"));
    form.querySelectorAll(".invalid-feedback").forEach((el) => (el.textContent = ""));
    status.className = "form-status";
    status.textContent = "";
  };

  const setError = (name, message) => {
    const input = form.querySelector(`[name="${name}"]`);
    const fb = form.querySelector(`[data-for="${name}"]`);
    if (input) input.classList.toggle("is-invalid", Boolean(message));
    if (fb) fb.textContent = message;
    return !message;
  };

  const openAdd = () => {
    if (!form) return;
    editingId = null;
    document.getElementById("resource-modal-title").textContent = "Add a resource";
    form.reset();
    updateDescCount();
    clearErrors();
    loginPrompt.hidden = Boolean(me);
    fields.hidden = !me;
    footer.hidden = !me;
    modal("resource-modal")?.show();
  };

  const openEdit = (id) => {
    const r = byId.get(id);
    if (!r) return;
    editingId = id;
    document.getElementById("resource-modal-title").textContent = "Edit resource";
    titleIn.value = r.title;
    kindIn.value = r.kind || "";
    urlIn.value = r.url || "";
    descIn.value = r.description;
    updateDescCount();
    clearErrors();
    loginPrompt.hidden = true;
    fields.hidden = false;
    footer.hidden = false;
    modal("resource-modal")?.show();
  };

  const validUrl = (v) => {
    try { const u = new URL(v); return u.protocol === "http:" || u.protocol === "https:"; }
    catch (_) { return false; }
  };

  form?.addEventListener("submit", async (e) => {
    e.preventDefault();
    if (!me) return;
    clearErrors();

    const title = titleIn.value.trim();
    const kind = kindIn.value.trim() || "Resource";
    const url = urlIn.value.trim();
    const description = descIn.value.trim();

    let ok = true;
    ok = setError("title", !title ? "Please add a title." : title.length > TITLE_MAX ? `Up to ${TITLE_MAX} characters.` : "") && ok;
    ok = setError("kind", kind.length > KIND_MAX ? `Up to ${KIND_MAX} characters.` : "") && ok;
    ok = setError("url", url && !validUrl(url) ? "Use a full link starting with https://" : "") && ok;
    ok = setError("description", !description ? "Please describe the resource." : description.length > DESC_MAX ? `Up to ${DESC_MAX} characters.` : "") && ok;
    if (!ok) return;

    const payload = { title, kind, description, url: url || null };
    const btn = form.querySelector('button[type="submit"]');
    btn.disabled = true;
    status.className = "form-status";
    status.textContent = "Saving…";

    let error;
    if (editingId) {
      ({ error } = await sb().from("resources").update(payload).eq("id", editingId).eq("author_id", me));
    } else {
      const { data: prof } = await sb().from("profiles").select("username").eq("id", me).maybeSingle();
      ({ error } = await sb().from("resources").insert({
        ...payload, author_id: me, author_username: prof?.username
      }));
    }
    btn.disabled = false;

    if (error) {
      status.className = "form-status is-error";
      status.textContent = "Could not save. Please try again.";
      return;
    }
    modal("resource-modal")?.hide();
    toast(editingId ? "Resource updated" : "Resource added");
    await load();
    document.dispatchEvent(new CustomEvent("tca:resources-changed"));
  });

  /* ---------- Delete ---------- */
  const deleteResource = (id) => {
    const r = byId.get(id);
    if (!r) return;
    confirmDelete({
      title: r.title,
      note: "This removes the resource for everyone.",
      onConfirm: async () => {
        const { error } = await sb().from("resources").delete().eq("id", id).eq("author_id", me);
        if (error) throw error;
        toast("Resource deleted");
        await load();
        document.dispatchEvent(new CustomEvent("tca:resources-changed"));
      }
    });
  };

  /* ---------- Clicks ---------- */
  const handleClick = (e) => {
    const el = e.target.closest("[data-act], [data-action]");
    if (!el) return;
    const id = el.closest("[data-id]")?.dataset.id;
    if (!id) return;
    const act = el.dataset.act || el.dataset.action;
    if (act === "view") return openView(id);
    if (act === "edit") return openEdit(id);
    if (act === "delete") return deleteResource(id);
  };

  grid?.addEventListener("click", handleClick);
  grid?.addEventListener("keydown", (e) => {
    if (e.key === "Enter" && e.target.matches("[data-act]")) openView(e.target.closest("[data-id]").dataset.id);
  });

  document.getElementById("add-resource-btn")?.addEventListener("click", openAdd);

  document.addEventListener("tca:auth-changed", (e) => {
    me = e.detail.userId || null;
    render();
  });

  // Profile page reuses the same card and menu.
  window.TCAResources = { cardHTML, byId, openView, openEdit, deleteResource, openAdd, load, list: () => list };

  load();
})();
