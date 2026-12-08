/* Add-article form (modal opened by the plus button on the home page).
   Only logged-in users can publish. The article is saved with the user's
   id and username as author. Attachments go to the "attachments" bucket
   in a folder named after the user's id.
*/
(() => {
  "use strict";

  const form = document.getElementById("compose-form");
  if (!form) return;

  const TITLE_MAX = 200;
  const CONTENT_MAX = 10000;
  const MAX_FILES = 5;
  const MAX_FILE_MB = 10;

  const sb = () => window.tcaClient;
  const titleInput = document.getElementById("compose-title-input");
  const contentInput = document.getElementById("compose-content");
  const filesInput = document.getElementById("compose-files");
  const fileList = document.getElementById("file-list");
  const titleCount = document.getElementById("title-count");
  const contentCount = document.getElementById("content-count");
  const modalEl = document.getElementById("compose-modal");
  const authorLine = document.getElementById("compose-author");
  const loginPrompt = document.getElementById("compose-login-prompt");

  let profile = null;

  const esc = (value) => String(value).replace(/[&<>"']/g, (c) => ({
    "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;"
  }[c]));

  /* ---------- Login gate ---------- */
  const showGate = () => {
    const loggedIn = Boolean(profile);
    form.classList.toggle("d-none", !loggedIn);
    loginPrompt.classList.toggle("d-none", loggedIn);
    authorLine.textContent = loggedIn ? `Posting as @${profile.username}` : "";
  };

  document.addEventListener("tca:auth-changed", (e) => {
    profile = e.detail.profile;
    showGate();
  });

  // Also check on open, in case the header hasn't reported yet.
  modalEl.addEventListener("show.bs.modal", async () => {
    if (!sb()) { profile = null; showGate(); return; }
    const { data: { session } } = await sb().auth.getSession();
    if (session && !profile) {
      const { data } = await sb().from("profiles").select("username").eq("id", session.user.id).maybeSingle();
      profile = data || null;
    }
    if (!session) profile = null;
    showGate();
  });

  /* ---------- Live counters ---------- */
  const updateCounts = () => {
    titleCount.textContent = `${titleInput.value.length} / ${TITLE_MAX}`;
    contentCount.textContent = `${contentInput.value.length} / ${CONTENT_MAX}`;
  };
  titleInput.addEventListener("input", updateCounts);
  contentInput.addEventListener("input", updateCounts);

  /* ---------- Attachments ---------- */
  const showFiles = () => {
    const files = Array.from(filesInput.files || []);
    fileList.innerHTML = files.map((f) =>
      `<li>${esc(f.name)} · ${(f.size / 1024 / 1024).toFixed(1)} MB</li>`).join("");
  };
  filesInput.addEventListener("change", () => { setError("files", ""); showFiles(); });

  /* ---------- Errors and status ---------- */
  const setError = (field, message) => {
    const el = form.querySelector(`[data-for="${field}"]`);
    if (el) el.textContent = message;
    const input = form.querySelector(`[name="${field}"]`);
    if (input) input.classList.toggle("is-invalid", Boolean(message));
  };

  const setStatus = (type, message) => {
    const box = document.getElementById("compose-status");
    if (!box) return;
    box.className = "form-status" + (type ? ` is-${type}` : "");
    box.textContent = message || "";
  };

  const validate = () => {
    let ok = true;
    const title = titleInput.value.trim();
    const content = contentInput.value.trim();
    const files = Array.from(filesInput.files || []);

    setError("title", !title ? "Please add a title." : title.length > TITLE_MAX ? `Title must be ${TITLE_MAX} characters or fewer.` : "");
    if (!title || title.length > TITLE_MAX) ok = false;

    setError("content", !content ? "Please write some content." : content.length > CONTENT_MAX ? `Content must be ${CONTENT_MAX} characters or fewer.` : "");
    if (!content || content.length > CONTENT_MAX) ok = false;

    if (files.length > MAX_FILES) { setError("files", `Attach up to ${MAX_FILES} files.`); ok = false; }
    else if (files.some((f) => f.size > MAX_FILE_MB * 1024 * 1024)) { setError("files", `Each file must be ${MAX_FILE_MB} MB or smaller.`); ok = false; }
    else setError("files", "");

    return ok;
  };

  const safeName = (name) => name.replace(/[^a-zA-Z0-9._-]/g, "_");

  /* ---------- Submit ---------- */
  form.addEventListener("submit", async (event) => {
    event.preventDefault();
    if (!validate()) {
      form.querySelector(".is-invalid")?.focus();
      return;
    }
    if (!sb() || !profile) {
      setStatus("error", "Please log in to publish.");
      return;
    }

    const btn = form.querySelector('button[type="submit"]');
    btn.disabled = true;
    setStatus("", "Publishing…");

    try {
      const { data: { session } } = await sb().auth.getSession();
      if (!session) throw new Error("Your session has ended. Please log in again.");
      const uid = session.user.id;

      // 1. Upload attachments into the user's own folder.
      const attachments = [];
      for (const file of Array.from(filesInput.files || [])) {
        const path = `${uid}/${Date.now()}-${safeName(file.name)}`;
        const { error: upErr } = await sb().storage.from("attachments").upload(path, file, { upsert: false });
        if (upErr) throw upErr;
        const { data: pub } = sb().storage.from("attachments").getPublicUrl(path);
        attachments.push({ name: file.name, url: pub.publicUrl });
      }

      // 2. Save the article. The database checks that the author is the logged-in user.
      const { error } = await sb().from("articles").insert({
        author_id: uid,
        author_username: profile.username,
        title: titleInput.value.trim(),
        content: contentInput.value.trim(),
        attachments
      });
      if (error) throw error;

      form.reset();
      fileList.innerHTML = "";
      updateCounts();
      setStatus("", "");
      window.bootstrap?.Modal.getOrCreateInstance(modalEl).hide();
      document.dispatchEvent(new CustomEvent("tca:article-added"));
      document.getElementById("articles")?.scrollIntoView({ behavior: "smooth" });
    } catch (err) {
      setStatus("error", err.message || "Could not publish. Please try again.");
    } finally {
      btn.disabled = false;
    }
  });

  // Links like articles.html?new=1 (from "Write an article") open the form straight away.
  if (new URLSearchParams(location.search).get("new") === "1") {
    window.bootstrap?.Modal.getOrCreateInstance(modalEl).show();
  }

  modalEl.addEventListener("hidden.bs.modal", () => {
    form.querySelectorAll(".is-invalid").forEach((el) => el.classList.remove("is-invalid"));
    form.querySelectorAll(".invalid-feedback").forEach((el) => (el.textContent = ""));
    setStatus("", "");
  });
})();
