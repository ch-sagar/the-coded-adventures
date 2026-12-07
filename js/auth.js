/* Registration, login and header auth state.

   IMPORTANT: this is a front-end placeholder. A static site has no server,
   so accounts are kept in this browser only and passwords are NOT stored
   or checked. Real accounts need a backend (for example Supabase or
   Firebase Auth). Replace the functions marked ADAPTER with calls to that
   service; the forms and header stay the same.
*/

(() => {
  "use strict";

  const USER_KEY = "tca-user";

  /* ---------- ADAPTER (swap for a real backend) ---------- */
  const getUser = () => {
    try { return JSON.parse(localStorage.getItem(USER_KEY) || "null"); } catch (_) { return null; }
  };

  const createAccount = async ({ name, email }) => {
    // ADAPTER: send { name, email, password } to your auth service here.
    const user = { name, email, createdAt: new Date().toISOString() };
    localStorage.setItem(USER_KEY, JSON.stringify(user));
    return user;
  };

  const signIn = async ({ email }) => {
    // ADAPTER: verify email and password with your auth service here.
    const user = getUser();
    if (!user || user.email !== email) {
      throw new Error("No account found for that email. Please register first.");
    }
    return user;
  };

  const signOut = () => {
    localStorage.removeItem(USER_KEY);
  };

  /* ---------- Header state ---------- */
  const escapeHTML = (value = "") =>
    String(value).replace(/[&<>"']/g, (c) => ({
      "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;"
    }[c]));

  const renderHeader = () => {
    const holder = document.getElementById("auth-links");
    if (!holder) return;
    const user = getUser();
    if (user) {
      const first = (user.name || "").split(" ")[0];
      holder.innerHTML = `
        <span class="nav-link-soft d-none d-md-inline">Hi, ${escapeHTML(first)}</span>
        <button type="button" class="btn btn-outline-soft btn-pill btn-sm" id="logout-btn">Log out</button>`;
      document.getElementById("logout-btn")?.addEventListener("click", () => {
        signOut();
        renderHeader();
      });
    } else {
      holder.innerHTML = `
        <a class="nav-link-soft" href="login.html">Log in</a>
        <a class="btn btn-primary btn-pill btn-sm" href="register.html">Register</a>`;
    }
  };

  /* ---------- Form helpers ---------- */
  const setFieldError = (form, name, message) => {
    const input = form.querySelector(`[name="${name}"]`);
    const feedback = form.querySelector(`[data-for="${name}"]`);
    if (input) input.classList.toggle("is-invalid", Boolean(message));
    if (feedback) feedback.textContent = message;
  };

  const setStatus = (form, type, message) => {
    const box = form.querySelector(".form-status");
    if (!box) return;
    box.className = "form-status" + (type ? ` is-${type}` : "");
    box.textContent = message || "";
  };

  const isEmail = (value) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value);

  /* ---------- Register ---------- */
  const registerForm = document.getElementById("register-form");
  if (registerForm) {
    registerForm.addEventListener("submit", async (event) => {
      event.preventDefault();
      const data = Object.fromEntries(new FormData(registerForm));
      const name = (data.name || "").trim();
      const email = (data.email || "").trim().toLowerCase();
      const password = data.password || "";
      const confirm = data.confirm || "";
      let ok = true;

      setFieldError(registerForm, "name", name ? "" : "Please enter your name.");
      if (!name) ok = false;

      setFieldError(registerForm, "email", isEmail(email) ? "" : "Please enter a valid email.");
      if (!isEmail(email)) ok = false;

      setFieldError(registerForm, "password", password.length >= 8 ? "" : "Use at least 8 characters.");
      if (password.length < 8) ok = false;

      setFieldError(registerForm, "confirm", confirm === password && confirm ? "" : "Passwords do not match.");
      if (confirm !== password || !confirm) ok = false;

      if (!ok) {
        setStatus(registerForm, "error", "Please fix the highlighted fields.");
        return;
      }

      try {
        await createAccount({ name, email });
        setStatus(registerForm, "success", "Account created. Taking you to the home page…");
        setTimeout(() => { window.location.href = "index.html"; }, 1000);
      } catch (err) {
        setStatus(registerForm, "error", "Something went wrong. Please try again.");
      }
    });
  }

  /* ---------- Log in ---------- */
  const loginForm = document.getElementById("login-form");
  if (loginForm) {
    loginForm.addEventListener("submit", async (event) => {
      event.preventDefault();
      const data = Object.fromEntries(new FormData(loginForm));
      const email = (data.email || "").trim().toLowerCase();
      let ok = true;

      setFieldError(loginForm, "email", isEmail(email) ? "" : "Please enter a valid email.");
      if (!isEmail(email)) ok = false;
      setFieldError(loginForm, "password", data.password ? "" : "Please enter your password.");
      if (!data.password) ok = false;

      if (!ok) {
        setStatus(loginForm, "error", "Please fix the highlighted fields.");
        return;
      }

      try {
        await signIn({ email });
        setStatus(loginForm, "success", "Logged in. Taking you to the home page…");
        setTimeout(() => { window.location.href = "index.html"; }, 800);
      } catch (err) {
        setStatus(loginForm, "error", err.message);
      }
    });
  }

  renderHeader();
})();
