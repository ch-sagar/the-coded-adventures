/* Set a new password after following the reset link from the email.
   Supabase puts a temporary session in the link; updateUser saves the new password.
*/
(() => {
  "use strict";

  const form = document.getElementById("reset-form");
  if (!form) return;

  const sb = () => window.tcaClient;
  const statusBox = document.querySelector(".form-status");
  const btn = form.querySelector('button[type="submit"]');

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

  const init = async () => {
    if (!sb()) return setStatus("error", "The site is not connected to its database yet.");
    const { data: { session } } = await sb().auth.getSession();
    if (!session) {
      btn.disabled = true;
      setStatus("error", "This reset link has expired or was already used. Request a new one from the log in page.");
    }
  };

  form.addEventListener("submit", async (event) => {
    event.preventDefault();
    const password = form.password.value;
    const confirm = form.confirm.value;
    setError("password", password.length >= 8 ? "" : "Use at least 8 characters.");
    setError("confirm", password && password === confirm ? "" : "The passwords do not match.");
    if (password.length < 8 || password !== confirm) return setStatus("error", "Please fix the highlighted fields.");

    btn.disabled = true;
    setStatus("", "Saving…");
    const { error } = await sb().auth.updateUser({ password });
    if (error) {
      btn.disabled = false;
      return setStatus("error", error.message || "Could not save the new password. Please try again.");
    }
    await sb().auth.signOut();
    setStatus("success", "Your password has been changed. Taking you to log in…");
    setTimeout(() => { location.href = "login.html"; }, 1200);
  });

  init();
})();
