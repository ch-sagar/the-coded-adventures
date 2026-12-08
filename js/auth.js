/* Registration, log-in, log-out and header state (uses Supabase Auth).
   Passwords are handled entirely by Supabase; this file never stores them.
   Dispatches "tca:auth-changed" with { profile } whenever the user changes.
*/
(() => {
  "use strict";

  const USERNAME_RE = /^[a-z0-9_]{3,20}$/;
  const WELCOME_KEY = "tca-just-logged-in";

  const esc = (value = "") =>
    String(value).replace(/[&<>"']/g, (c) => ({
      "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;"
    }[c]));

  const sb = () => window.tcaClient;
  const isEmail = (v) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v);

  /* ---------- Profile and header ---------- */
  const loadProfile = async (userId) => {
    const { data, error } = await sb().from("profiles").select("username, is_admin").eq("id", userId).maybeSingle();
    if (error) console.error(error);
    return data || null;
  };

  const renderHeader = (profile) => {
    const holder = document.getElementById("auth-links");
    if (!holder) return;
    if (profile) {
      holder.innerHTML = `
        <button type="button" class="btn btn-outline-soft btn-pill btn-sm" id="logout-btn">Log out</button>`;
      // The nav item (hidden when logged out) is the username and links to the profile.
      document.querySelectorAll("[data-nav-profile]").forEach((el) => (el.textContent = `@${profile.username}`));
      document.getElementById("logout-btn")?.addEventListener("click", () => sb().auth.signOut());
    } else {
      holder.innerHTML = `
        <a class="nav-link-soft" href="login.html">Log in</a>
        <a class="btn btn-primary btn-pill btn-sm" href="register.html">Register</a>`;
    }
  };

  // Elements marked data-auth="in" show only when logged in; data-auth="out" only when logged out.
  const applyAuthVisibility = (profile) => {
    document.querySelectorAll('[data-auth="in"]').forEach((el) => (el.hidden = !profile));
    // The Admin tab shows only for admin accounts (codey).
    document.querySelectorAll("[data-admin]").forEach((el) => (el.hidden = !profile?.is_admin));
    document.querySelectorAll('[data-auth="out"]').forEach((el) => (el.hidden = Boolean(profile)));
    document.querySelectorAll("[data-username]").forEach((el) => (el.textContent = profile ? profile.username : ""));
  };

  // The welcome banner shows once, straight after logging in or signing up, then hides.
  const showWelcome = (profile) => {
    const banner = document.getElementById("welcome-banner");
    let flagged = false;
    try { flagged = sessionStorage.getItem(WELCOME_KEY) === "1"; } catch (_) { /* private mode */ }
    if (!banner || !profile || !flagged) return;
    try { sessionStorage.removeItem(WELCOME_KEY); } catch (_) { /* private mode */ }
    banner.hidden = false;
    setTimeout(() => { banner.hidden = true; }, 5000);
  };

  const handleSession = async (session) => {
    const profile = session ? await loadProfile(session.user.id) : null;
    renderHeader(profile);
    applyAuthVisibility(profile);
    showWelcome(profile);
    document.dispatchEvent(new CustomEvent("tca:auth-changed", { detail: { profile } }));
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

  const setBusy = (form, busy) => {
    const btn = form.querySelector('button[type="submit"]');
    if (btn) { btn.disabled = busy; btn.dataset.label ??= btn.textContent; btn.textContent = busy ? "Please wait…" : btn.dataset.label; }
  };

  const notConfigured = (form) =>
    setStatus(form, "error", "Accounts are not connected yet. The site owner needs to add the Supabase keys.");

  /* ---------- Register ---------- */
  const registerForm = document.getElementById("register-form");
  if (registerForm) {
    registerForm.addEventListener("submit", async (event) => {
      event.preventDefault();
      if (!sb()) return notConfigured(registerForm);

      const data = Object.fromEntries(new FormData(registerForm));
      const username = (data.username || "").trim().toLowerCase();
      const email = (data.email || "").trim().toLowerCase();
      const password = data.password || "";
      const confirm = data.confirm || "";
      let ok = true;

      const usernameErr = USERNAME_RE.test(username)
        ? "" : "Use 3–20 letters, numbers or underscores.";
      setFieldError(registerForm, "username", usernameErr);
      if (usernameErr) ok = false;

      setFieldError(registerForm, "avatar", data.avatar ? "" : "Please choose an avatar.");
      if (!data.avatar) ok = false;

      setFieldError(registerForm, "email", isEmail(email) ? "" : "Please enter a valid email.");
      if (!isEmail(email)) ok = false;

      setFieldError(registerForm, "password", password.length >= 8 ? "" : "Use at least 8 characters.");
      if (password.length < 8) ok = false;

      setFieldError(registerForm, "confirm", confirm === password && confirm ? "" : "Passwords do not match.");
      if (confirm !== password || !confirm) ok = false;

      if (!ok) return setStatus(registerForm, "error", "Please fix the highlighted fields.");

      setBusy(registerForm, true);
      try {
        // Check the username is free before creating the account.
        const { data: taken } = await sb().from("profiles").select("id").eq("username", username).maybeSingle();
        if (taken) {
          setFieldError(registerForm, "username", "That username is already taken.");
          return setStatus(registerForm, "error", "Please choose another username.");
        }

        // Stop new sign-ups once the user limit is reached (the database enforces this too).
        const { data: status } = await sb().rpc("registration_status");
        if (status && status.open === false) {
          return setStatus(registerForm, "error", "Sorry, the user quota is full at the moment. Please try again later.");
        }

        const { data: res, error } = await sb().auth.signUp({
          email,
          password,
          options: {
            data: { username, avatar_url: data.avatar || undefined },
            emailRedirectTo: new URL("login.html", location.href).href
          }
        });
        if (error) throw error;

        if (res.session) {
          try { sessionStorage.setItem(WELCOME_KEY, "1"); } catch (_) { /* private mode */ }
          setStatus(registerForm, "success", "Account created. Taking you to the home page…");
          setTimeout(() => { location.href = "index.html"; }, 900);
        } else {
          setStatus(registerForm, "success", `Confirm via your email to proceed. We've sent a confirmation link to ${email}. Open it, then log in.`);
        }
      } catch (err) {
        setStatus(registerForm, "error", err.message || "Something went wrong. Please try again.");
      } finally {
        setBusy(registerForm, false);
      }
    });
  }

  /* ---------- Forgot password (login page) ---------- */
  const forgotForm = document.getElementById("forgot-form");
  const loginFormEl = document.getElementById("login-form");
  if (forgotForm && loginFormEl) {
    const showForgot = (on) => {
      forgotForm.hidden = !on;
      loginFormEl.hidden = on;
      setStatus(loginFormEl, "", "");
      setStatus(forgotForm, "", "");
    };
    document.getElementById("forgot-link")?.addEventListener("click", (e) => { e.preventDefault(); showForgot(true); });
    document.getElementById("back-to-login")?.addEventListener("click", (e) => { e.preventDefault(); showForgot(false); });

    forgotForm.addEventListener("submit", async (event) => {
      event.preventDefault();
      if (!sb()) return notConfigured(forgotForm);
      const identifier = (new FormData(forgotForm).get("identifier") || "").trim().toLowerCase();
      const isName = identifier !== "" && !identifier.includes("@");
      const valid = isName ? USERNAME_RE.test(identifier) : isEmail(identifier);
      setFieldError(forgotForm, "identifier", valid ? "" : "Enter your email or username.");
      if (!valid) return setStatus(forgotForm, "error", "Please fix the highlighted field.");

      setBusy(forgotForm, true);
      try {
        // Resolve a username to its email. Unknown names get the same message as unknown emails,
        // so the form never reveals which accounts exist.
        let email = identifier;
        if (isName) {
          const { data: found } = await sb().rpc("email_for_username", { p_username: identifier });
          email = found || "";
        }
        if (email) {
          const { error } = await sb().auth.resetPasswordForEmail(email, {
            redirectTo: new URL("reset-password.html", location.href).href
          });
          if (error) throw error;
        }
        setStatus(forgotForm, "success", "If an account matches that, we've sent a reset link. Check your email, then open the link to set a new password.");
      } catch (err) {
        setStatus(forgotForm, "error", err.message || "Could not send the reset link. Please try again.");
      } finally {
        setBusy(forgotForm, false);
      }
    });
  }

  /* ---------- Log in ---------- */
  const loginForm = document.getElementById("login-form");
  if (loginForm) {
    loginForm.addEventListener("submit", async (event) => {
      event.preventDefault();
      if (!sb()) return notConfigured(loginForm);

      const data = Object.fromEntries(new FormData(loginForm));
      const identifier = (data.identifier || "").trim().toLowerCase();
      const isName = identifier !== "" && !identifier.includes("@");
      let ok = true;

      const validId = isName ? USERNAME_RE.test(identifier) : isEmail(identifier);
      setFieldError(loginForm, "identifier", validId ? "" : "Enter your email or username.");
      if (!validId) ok = false;
      setFieldError(loginForm, "password", data.password ? "" : "Please enter your password.");
      if (!data.password) ok = false;
      if (!ok) return setStatus(loginForm, "error", "Please fix the highlighted fields.");

      setBusy(loginForm, true);
      try {
        // A username is looked up to its email; an unknown username reads as a wrong password.
        let email = identifier;
        if (isName) {
          const { data: found, error: lookupErr } = await sb().rpc("email_for_username", { p_username: identifier });
          if (lookupErr) throw lookupErr;
          if (!found) throw new Error("Invalid login credentials");
          email = found;
        }
        const { error } = await sb().auth.signInWithPassword({ email, password: data.password });
        if (error) throw error;
        try { sessionStorage.setItem(WELCOME_KEY, "1"); } catch (_) { /* private mode */ }
        setStatus(loginForm, "success", "Logged in. Taking you to the home page…");
        setTimeout(() => { location.href = "index.html"; }, 700);
      } catch (err) {
        setStatus(loginForm, "error", err.message === "Invalid login credentials"
          ? "Email or password is incorrect." : (err.message || "Could not log in. Please try again."));
      } finally {
        setBusy(loginForm, false);
      }
    });
  }

  /* ---------- Init ---------- */
  if (!sb()) {
    renderHeader(null);
    return;
  }
  // Fires once on load with the current session, then on every change.
  sb().auth.onAuthStateChange((_event, session) => { handleSession(session); });
})();
