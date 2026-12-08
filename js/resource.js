/* Add-resource form (modal opened from the + menu on the home and articles pages).
   Only logged-in users can add a resource. It is saved with the user's id and username.
*/
(() => {
  "use strict";

  const form = document.getElementById("resource-form");
  if (!form) return;

  const TITLE_MAX = 100;
  const DESC_MAX = 500;
  const TYPE_OTHER_MAX = 30;
  const URL_MAX = 2048;

  const sb = () => window.tcaClient;
  const modalEl = document.getElementById("resource-modal");
  const loginPrompt = document.getElementById("resource-login-prompt");
  const authorLine = document.getElementById("resource-author");
  const typeSelect = document.getElementById("resource-type");
  const otherWrap = document.getElementById("resource-type-other-wrap");
  const otherInput = document.getElementById("resource-type-other");
  const titleInput = document.getElementById("resource-title-input");
  const descInput = document.getElementById("resource-description");
  const urlInput = document.getElementById("resource-url");
  const titleCount = document.getElementById("resource-title-count");
  const descCount = document.getElementById("resource-desc-count");
  const statusBox = document.getElementById("resource-status");

  let profile = null;

  const setError = (field, message) => {
    const el = form.querySelector(`[data-for="${field}"]`);
    if (el) el.textContent = message;
    const input = form.querySelector(`[name="${field}"]`);
    if (input) input.classList.toggle("is-invalid", Boolean(message));
  };

  const setStatus = (type, message) => {
    statusBox.className = "form-status" + (type ? ` is-${type}` : "");
    statusBox.textContent = message || "";
  };

  /* ---------- Login gate ---------- */
  const showGate = () => {
    const loggedIn = Boolean(profile);
    form.classList.toggle("d-none", !loggedIn);
    loginPrompt.classList.toggle("d-none", loggedIn);
    authorLine.textContent = loggedIn ? `Adding as @${profile.username}` : "";
  };

  document.addEventListener("tca:auth-changed", (e) => {
    profile = e.detail.profile;
    showGate();
  });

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

  /* ---------- Type and counters ---------- */
  const syncOther = () => {
    const other = typeSelect.value === "Other";
    otherWrap.classList.toggle("d-none", !other);
    if (!other) { otherInput.value = ""; setError("typeOther", ""); }
  };
  typeSelect.addEventListener("change", syncOther);

  const updateCounts = () => {
    titleCount.textContent = `${titleInput.value.length} / ${TITLE_MAX}`;
    descCount.textContent = `${descInput.value.length} / ${DESC_MAX}`;
  };
  titleInput.addEventListener("input", updateCounts);
  descInput.addEventListener("input", updateCounts);

  /* ---------- Validation ---------- */
  const isHttpUrl = (value) => {
    try {
      const u = new URL(value);
      return (u.protocol === "http:" || u.protocol === "https:") && value.length <= URL_MAX;
    } catch (_) {
      return false;
    }
  };

  // Returns the cleaned values, or null when something needs fixing.
  const validate = () => {
    let ok = true;
    const type = typeSelect.value;
    const other = otherInput.value.trim();
    const title = titleInput.value.trim();
    const desc = descInput.value.trim();
    const url = urlInput.value.trim();

    setError("type", type ? "" : "Choose a type.");
    if (!type) ok = false;

    let typeName = type;
    if (type === "Other") {
      const err = !other ? "Enter a custom type."
        : other.length > TYPE_OTHER_MAX ? `Keep the custom type to ${TYPE_OTHER_MAX} characters or fewer.` : "";
      setError("typeOther", err);
      if (err) ok = false;
      typeName = other;
    }

    const titleErr = !title ? "Add a title." : title.length > TITLE_MAX ? `Title must be ${TITLE_MAX} characters or fewer.` : "";
    setError("title", titleErr);
    if (titleErr) ok = false;

    const descErr = !desc ? "Add a description." : desc.length > DESC_MAX ? `Description must be ${DESC_MAX} characters or fewer.` : "";
    setError("description", descErr);
    if (descErr) ok = false;

    const urlErr = !url ? "Add a link to the resource." : !isHttpUrl(url) ? "Enter a full link starting with https://" : "";
    setError("url", urlErr);
    if (urlErr) ok = false;

    return ok ? { typeName, title, desc, url } : null;
  };

  /* ---------- Submit ---------- */
  form.addEventListener("submit", async (event) => {
    event.preventDefault();
    const values = validate();
    if (!values) {
      form.querySelector(".is-invalid")?.focus();
      return;
    }
    if (!sb() || !profile) {
      setStatus("error", "Please log in to add a resource.");
      return;
    }

    const tags = [...form.querySelectorAll('input[name="tags"]:checked')].map((input) => input.value);
    const btn = form.querySelector('button[type="submit"]');
    btn.disabled = true;
    setStatus("", "Saving…");

    try {
      const { data: { session } } = await sb().auth.getSession();
      if (!session) throw new Error("Your session has ended. Please log in again.");

      const { error } = await sb().from("resources").insert({
        author_id: session.user.id,
        author_username: profile.username,
        type: values.typeName,
        tags,
        title: values.title,
        description: values.desc,
        url: values.url
      });
      if (error) throw error;

      form.reset();
      syncOther();
      updateCounts();
      setStatus("", "");
      window.bootstrap?.Modal.getOrCreateInstance(modalEl).hide();
      document.dispatchEvent(new CustomEvent("tca:resource-added"));
    } catch (err) {
      setStatus("error", err.message || "Could not save the resource. Please try again.");
    } finally {
      btn.disabled = false;
    }
  });

  modalEl.addEventListener("hidden.bs.modal", () => {
    form.querySelectorAll(".is-invalid").forEach((el) => el.classList.remove("is-invalid"));
    form.querySelectorAll(".invalid-feedback").forEach((el) => (el.textContent = ""));
    setStatus("", "");
  });
})();
