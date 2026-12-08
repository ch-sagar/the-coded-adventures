/* Publish-post form. Opened by any element with data-open-compose (the + button,
   "Write a post" links with ?new=1). Only logged-in users can publish. Posts are
   saved with the user's id and username. Attachments go to the "attachments"
   bucket in a folder named after the user's id. The first image becomes the cover.
*/
(() => {
  "use strict";

  const form = document.getElementById("compose-form");
  if (!form) return;

  const sb = () => window.tcaClient;
  const { toast, modal } = window.TCAUI;
  const TITLE_MAX = 200;
  const CONTENT_MAX = 2000;
  const MAX_FILES = 5;
  const MAX_FILE_MB = 10;

  const titleInput = document.getElementById("compose-title-input");
  const contentInput = document.getElementById("compose-content");
  const filesInput = document.getElementById("compose-files");
  const fileList = document.getElementById("file-list");
  const titleCount = document.getElementById("title-count");
  const contentCount = document.getElementById("content-count");
  const modalEl = document.getElementById("compose-modal");
  const authorLine = document.getElementById("compose-author");
  const loginPrompt = document.getElementById("compose-login-prompt");
  const status = document.getElementById("compose-status");

  let me = null;
  let username = null;

  const esc = (v) => String(v).replace(/[&<>"']/g, (c) => ({
    "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;"
  }[c]));

  /* ---------- Login gate ---------- */
  const showGate = () => {
    const ok = Boolean(me);
    form.hidden = !ok;
    loginPrompt.hidden = ok;
    authorLine.textContent = ok ? `Posting as @${username}` : "";
  };

  document.addEventListener("tca:auth-changed", (e) => {
    me = e.detail.userId || null;
    username = e.detail.profile?.username || null;
    showGate();
  });

  // Open the form from any "+ / Write a post" control. ?new=1 opens it on load.
  document.addEventListener("click", (e) => {
    if (e.target.closest("[data-open-compose]")) {
      e.preventDefault();
      modal("compose-modal")?.show();
    }
  });
  if (new URLSearchParams(location.search).get("new") === "1") modal("compose-modal")?.show();

  /* ---------- Counters and attachments ---------- */
  const updateCounts = () => {
    titleCount.textContent = `${titleInput.value.length} / ${TITLE_MAX}`;
    contentCount.textContent = `${contentInput.value.length} / ${CONTENT_MAX}`;
  };
  titleInput.addEventListener("input", updateCounts);
  contentInput.addEventListener("input", updateCounts);

  const showFiles = () => {
    const files = Array.from(filesInput.files || []);
    fileList.innerHTML = files.map((f) =>
      `<li>${esc(f.name)} · ${(f.size / 1024 / 1024).toFixed(1)} MB</li>`).join("");
  };
  filesInput.addEventListener("change", () => { setError("files", ""); showFiles(); });

  const setError = (field, message) => {
    const el = form.querySelector(`[data-for="${field}"]`);
    if (el) el.textContent = message;
    const input = form.querySelector(`[name="${field}"]`);
    if (input) input.classList.toggle("is-invalid", Boolean(message));
    return !message;
  };

  const validate = () => {
    const title = titleInput.value.trim();
    const content = contentInput.value.trim();
    const files = Array.from(filesInput.files || []);
    let ok = true;
    ok = setError("title", !title ? "Please add a title." : title.length > TITLE_MAX ? `Up to ${TITLE_MAX} characters.` : "") && ok;
    ok = setError("content", !content ? "Please write some content." : content.length > CONTENT_MAX ? `Up to ${CONTENT_MAX} characters.` : "") && ok;
    if (files.length > MAX_FILES) ok = setError("files", `Attach up to ${MAX_FILES} files.`) && ok;
    else if (files.some((f) => f.size > MAX_FILE_MB * 1024 * 1024)) ok = setError("files", `Each file must be ${MAX_FILE_MB} MB or smaller.`) && ok;
    else setError("files", "");
    return ok;
  };

  const safeName = (name) => name.replace(/[^a-zA-Z0-9._-]/g, "_");

  /* ---------- Submit ---------- */
  form.addEventListener("submit", async (event) => {
    event.preventDefault();
    if (!validate()) { form.querySelector(".is-invalid")?.focus(); return; }
    if (!sb() || !me) { status.textContent = "Please log in to publish."; return; }

    const btn = form.querySelector('button[type="submit"]');
    btn.disabled = true;
    status.className = "form-status";
    status.textContent = "Publishing…";

    try {
      const { data: { session } } = await sb().auth.getSession();
      if (!session) throw new Error("Your session has ended. Please log in again.");
      const uid = session.user.id;

      const attachments = [];
      for (const file of Array.from(filesInput.files || [])) {
        const path = `${uid}/${Date.now()}-${safeName(file.name)}`;
        const { error: upErr } = await sb().storage.from("attachments").upload(path, file, { upsert: false });
        if (upErr) throw upErr;
        const { data: pub } = sb().storage.from("attachments").getPublicUrl(path);
        attachments.push({ name: file.name, url: pub.publicUrl });
      }

      const { error } = await sb().from("articles").insert({
        author_id: uid,
        author_username: username,
        title: titleInput.value.trim(),
        content: contentInput.value.trim(),
        attachments
      });
      if (error) throw error;

      form.reset();
      fileList.innerHTML = "";
      updateCounts();
      status.textContent = "";
      modal("compose-modal")?.hide();
      toast("Post published");
      document.dispatchEvent(new CustomEvent("tca:article-added"));
    } catch (err) {
      status.className = "form-status is-error";
      status.textContent = err.message || "Could not publish. Please try again.";
    } finally {
      btn.disabled = false;
    }
  });

  modalEl.addEventListener("hidden.bs.modal", () => {
    form.querySelectorAll(".is-invalid").forEach((el) => el.classList.remove("is-invalid"));
    form.querySelectorAll(".invalid-feedback").forEach((el) => (el.textContent = ""));
    status.className = "form-status";
    status.textContent = "";
  });
})();
