/* Resources: user-added cards with a fixed size, a details popup, and an add/edit
   form. Owners edit or delete from the three-dot menu.
   Container: #resources-grid. Add: any element with data-open-resource.
   Exposes window.TCAResources for the profile page.
*/
(() => {
  "use strict";

  const grid = document.getElementById("resources-grid");
  const sb = () => window.tcaClient;
  const { escapeHTML: esc, formatDate } = window.TCA;
  const { toast, modal, confirmDelete, menuHTML } = window.TCAUI;

  const TITLE_MAX = 100;
  const DESC_MAX = 500;
  const OTHER_MAX = 30;
  const URL_MAX = 2048;
  const TAGS = ["AI", "Data Structure", "DevOps", "Cloud", "Web Development"];
  const SELECT = "id, title, description, type, tags, url, author_id, author_username, created_at, updated_at";

  let me = null;
  let list = [];
  const byId = new Map();
  let editingId = null;

  const isMine = (r) => Boolean(me) && r.author_id === me;
  const tagsOf = (r) => (Array.isArray(r.tags) ? r.tags : []);

  /* ---------- Card ---------- */
  const cardHTML = (r) => {
    const menu = isMine(r)
      ? menuHTML([{ action: "edit", label: "Edit resource" }, { action: "delete", label: "Delete resource", danger: true }])
      : "";
    const tags = tagsOf(r);
    const shown = tags.slice(0, 2).map((t) => `<span class="tag-chip">${esc(t)}</span>`).join("");
    const more = tags.length > 2 ? `<span class="tag-chip">+${tags.length - 2}</span>` : "";
    return `
      <article class="res-card" data-id="${esc(r.id)}">
        <div class="res-card-top">
          <span class="tag">${esc(r.type)}</span>
          ${menu}
        </div>
        <h3 class="res-title" data-act="view" role="button" tabindex="0">${esc(r.title)}</h3>
        <p class="res-desc" data-act="view">${esc(r.description)}</p>
        ${tags.length ? `<div class="tag-row">${shown}${more}</div>` : ""}
        <div class="res-card-foot">
          <span class="muted small">@${esc(r.author_username)} · ${esc(formatDate(r.created_at))}</span>
          <button type="button" class="link-btn" data-act="view">Details</button>
        </div>
      </article>`;
  };

  const render = () => {
    if (!grid) return;
    if (!list.length) {
      grid.innerHTML = '<div class="col-12"><p class="muted">No resources yet. Add the first one with the + button.</p></div>';
      return;
    }
    grid.innerHTML = list.map((r) => `<div class="col-md-6 col-lg-4">${cardHTML(r)}</div>`).join("");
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

  /* ---------- Details popup ---------- */
  const openView = (id) => {
    const r = byId.get(id);
    if (!r) return;
    document.getElementById("rv-kind").textContent = r.type;
    document.getElementById("resource-view-title").textContent = r.title;
    const tags = tagsOf(r).length ? ` · ${tagsOf(r).join(", ")}` : "";
    document.getElementById("rv-meta").textContent = `by @${r.author_username} · ${formatDate(r.created_at)}${tags}`;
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
  const typeIn = document.getElementById("res-type");
  const otherWrap = document.getElementById("res-type-other-wrap");
  const otherIn = document.getElementById("res-type-other");
  const titleIn = document.getElementById("res-title");
  const titleCount = document.getElementById("res-title-count");
  const descIn = document.getElementById("res-desc");
  const descCount = document.getElementById("res-desc-count");
  const urlIn = document.getElementById("res-url");

  const syncOther = () => {
    const other = typeIn.value === "Other";
    otherWrap.hidden = !other;
    if (!other) otherIn.value = "";
  };
  typeIn?.addEventListener("change", syncOther);
  titleIn?.addEventListener("input", () => { titleCount.textContent = `${titleIn.value.length} / ${TITLE_MAX}`; });
  descIn?.addEventListener("input", () => { descCount.textContent = `${descIn.value.length} / ${DESC_MAX}`; });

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

  const setTags = (values) => {
    form.querySelectorAll('input[name="tags"]').forEach((box) => { box.checked = values.includes(box.value); });
  };

  const showForm = (editing) => {
    loginPrompt.hidden = Boolean(me);
    fields.hidden = !me;
    footer.hidden = !me;
    document.getElementById("resource-modal-title").textContent = editing ? "Edit resource" : "Add a resource";
    clearErrors();
  };

  const openAdd = () => {
    if (!form) return;
    editingId = null;
    form.reset();
    setTags([]);
    syncOther();
    titleCount.textContent = `0 / ${TITLE_MAX}`;
    descCount.textContent = `0 / ${DESC_MAX}`;
    showForm(false);
    modal("resource-modal")?.show();
  };

  const openEdit = (id) => {
    const r = byId.get(id);
    if (!r) return;
    editingId = id;
    const known = ["Code", "Guide", "Reading", "Tools"].includes(r.type);
    typeIn.value = known ? r.type : "Other";
    syncOther();
    otherIn.value = known ? "" : r.type;
    setTags(tagsOf(r));
    titleIn.value = r.title;
    descIn.value = r.description;
    urlIn.value = r.url || "";
    titleCount.textContent = `${r.title.length} / ${TITLE_MAX}`;
    descCount.textContent = `${r.description.length} / ${DESC_MAX}`;
    showForm(true);
    modal("resource-modal")?.show();
  };

  const validUrl = (v) => {
    try { const u = new URL(v); return (u.protocol === "https:" || u.protocol === "http:") && v.length <= URL_MAX; }
    catch (_) { return false; }
  };

  form?.addEventListener("submit", async (e) => {
    e.preventDefault();
    if (!me) return;
    clearErrors();

    const typeChoice = typeIn.value;
    const other = otherIn.value.trim();
    const type = typeChoice === "Other" ? other : typeChoice;
    const title = titleIn.value.trim();
    const description = descIn.value.trim();
    const url = urlIn.value.trim();
    const tags = [...form.querySelectorAll('input[name="tags"]:checked')].map((b) => b.value);

    let ok = true;
    ok = setError("type", !typeChoice ? "Choose a type." : "") && ok;
    if (typeChoice === "Other") {
      ok = setError("typeOther", !other ? "Enter your type." : other.length > OTHER_MAX ? `Up to ${OTHER_MAX} characters.` : "") && ok;
    }
    ok = setError("title", !title ? "Please add a title." : title.length > TITLE_MAX ? `Up to ${TITLE_MAX} characters.` : "") && ok;
    ok = setError("description", !description ? "Please describe the resource." : description.length > DESC_MAX ? `Up to ${DESC_MAX} characters.` : "") && ok;
    ok = setError("url", !url ? "Add a link to the resource." : !validUrl(url) ? "Use a full link starting with https://" : "") && ok;
    if (!ok) return;

    const payload = { type, tags, title, description, url };
    const btn = form.querySelector('button[type="submit"]');
    btn.disabled = true;
    status.className = "form-status";
    status.textContent = "Saving…";

    let error;
    if (editingId) {
      ({ error } = await sb().from("resources").update(payload).eq("id", editingId).eq("author_id", me));
    } else {
      const { data: prof } = await sb().from("profiles").select("username").eq("id", me).maybeSingle();
      ({ error } = await sb().from("resources").insert({ ...payload, author_id: me, author_username: prof?.username }));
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

  // Any "add a resource" control (the + dropdown) opens the form.
  document.addEventListener("click", (e) => {
    if (e.target.closest("[data-open-resource]")) {
      e.preventDefault();
      openAdd();
    }
  });

  document.addEventListener("tca:auth-changed", (e) => {
    me = e.detail.userId || null;
    render();
  });

  window.TCAResources = { cardHTML, byId, openView, openEdit, deleteResource, openAdd, load, list: () => list };

  load();
})();
