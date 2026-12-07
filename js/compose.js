/* Add-article form (modal opened by the plus button on the home page).
   Validates title (max 200) and content (max 2000), checks attachments,
   and saves the article in this browser. Attached files are listed but
   not uploaded: uploads need a backend (see README, "Roadmap").
*/

(() => {
  "use strict";

  const form = document.getElementById("compose-form");
  if (!form) return;

  const USER_ARTICLES_KEY = "tca-user-articles";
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
      `<li>${escape(f.name)} · ${(f.size / 1024 / 1024).toFixed(1)} MB</li>`).join("");
  };
  filesInput.addEventListener("change", () => {
    setError("files", "");
    showFiles();
  });

  /* ---------- Errors ---------- */
  const setError = (field, message) => {
    const el = form.querySelector(`[data-for="${field}"]`);
    if (el) el.textContent = message;
    const input = form.querySelector(`[name="${field}"]`);
    if (input) input.classList.toggle("is-invalid", Boolean(message));
  };

  const validate = () => {
    let ok = true;
    const title = titleInput.value.trim();
    const content = contentInput.value.trim();
    const files = Array.from(filesInput.files || []);

    if (!title) { setError("title", "Please add a title."); ok = false; } else setError("title", "");
    if (title.length > TITLE_MAX) { setError("title", `Title must be ${TITLE_MAX} characters or fewer.`); ok = false; }

    if (!content) { setError("content", "Please write some content."); ok = false; } else setError("content", "");
    if (content.length > CONTENT_MAX) { setError("content", `Content must be ${CONTENT_MAX} characters or fewer.`); ok = false; }

    if (files.length > MAX_FILES) {
      setError("files", `Attach up to ${MAX_FILES} files.`); ok = false;
    } else if (files.some((f) => f.size > MAX_FILE_MB * 1024 * 1024)) {
      setError("files", `Each file must be ${MAX_FILE_MB} MB or smaller.`); ok = false;
    } else {
      setError("files", "");
    }
    return ok;
  };

  /* ---------- Save ---------- */
  const readUserArticles = () => {
    try { return JSON.parse(localStorage.getItem(USER_ARTICLES_KEY) || "[]"); } catch (_) { return []; }
  };

  const saveArticle = (article) => {
    const list = readUserArticles();
    list.unshift(article);
    try { localStorage.setItem(USER_ARTICLES_KEY, JSON.stringify(list)); } catch (_) { /* storage full or blocked */ }
  };

  form.addEventListener("submit", (event) => {
    event.preventDefault();
    if (!validate()) {
      form.querySelector(".is-invalid")?.focus();
      return;
    }

    const title = titleInput.value.trim();
    const content = contentInput.value.trim();
    const files = Array.from(filesInput.files || []).map((f) => f.name);

    saveArticle({
      title,
      excerpt: content.length > 180 ? content.slice(0, 180).trimEnd() + "…" : content,
      body: content,
      files,
      date: new Date().toISOString().slice(0, 10),
      url: "#",
      local: true
    });

    form.reset();
    fileList.innerHTML = "";
    updateCounts();
    window.bootstrap?.Modal.getOrCreateInstance(modalEl).hide();
    document.dispatchEvent(new CustomEvent("tca:article-added"));
    document.getElementById("articles")?.scrollIntoView({ behavior: "smooth" });
  });

  // Clear errors and attachment list whenever the modal closes.
  modalEl.addEventListener("hidden.bs.modal", () => {
    form.querySelectorAll(".is-invalid").forEach((el) => el.classList.remove("is-invalid"));
    form.querySelectorAll(".invalid-feedback").forEach((el) => (el.textContent = ""));
  });

  function escape(value) {
    return String(value).replace(/[&<>"']/g, (c) => ({
      "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;"
    }[c]));
  }
})();
