/* Registration, log-in (username or email), log-out and header state (Supabase Auth).
   Passwords are handled entirely by Supabase; this file never stores them.
   Dispatches "tca:auth-changed" with { profile, userId } on every change.
*/
(() => {
  "use strict";

  const USERNAME_RE = /^[a-z0-9_]{3,20}$/;
  const { escapeHTML: esc } = window.TCA;

  const sb = () => window.tcaClient;
  const isEmail = (v) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v);

  /* ---------- Profile and header ---------- */
  const loadProfile = async (userId) => {
    const { data, error } = await sb().from("profiles").select("username, avatar_url").eq("id", userId).maybeSingle();
    if (error) console.error(error);
    return data || null;
  };

  // Elements with data-auth="in" show only when logged in; data-auth="out" only when logged out.
  const applyAuthVisibility = (profile) => {
    document.querySelectorAll('[data-auth="in"]').forEach((el) => (el.hidden = !profile));
    document.querySelectorAll('[data-auth="out"]').forEach((el) => (el.hidden = Boolean(profile)));
    document.querySelectorAll("[data-username]").forEach((el) => (el.textContent = profile ? profile.username : ""));
    document.querySelectorAll("[data-profile-link]").forEach((el) => {
      el.textContent = profile ? `@${profile.username}` : "Profile";
    });
  };

  const renderHeader = (profile) => {
    const holder = document.getElementById("auth-links");
    if (!holder) return;
    if (profile) {
      holder.innerHTML = `
        <span class="nav-link-soft d-none d-md-inline">@${esc(profile.username)}</span>
        <button type="button" class="btn btn-outline-soft btn-pill btn-sm" id="logout-btn">Log out</button>`;
      document.getElementById("logout-btn")?.addEventListener("click", () => sb().auth.signOut());
    } else {
      holder.innerHTML = `
        <a class="nav-link-soft" href="login.html">Log in</a>
        <a class="btn btn-primary btn-pill btn-sm" href="register.html">Register</a>`;
    }
  };

  // One-time welcome after logging in or registering (flag lives for this browser tab only).
  const markJustLoggedIn = () => {
    try { sessionStorage.setItem("tca-just-logged-in", "1"); } catch (_) { /* storage blocked */ }
  };
  const showWelcomeOnce = () => {
    const banner = document.getElementById("welcome-banner");
    let pending = false;
    try { pending = sessionStorage.getItem("tca-just-logged-in") === "1"; } catch (_) { /* storage blocked */ }
    if (!banner || !pending) return;
    try { sessionStorage.removeItem("tca-just-logged-in"); } catch (_) { /* storage blocked */ }
    banner.hidden = false;
    setTimeout(() => { banner.hidden = true; }, 5000);
  };

  const handleSession = async (session) => {
    const profile = session ? await loadProfile(session.user.id) : null;
    renderHeader(profile);
    applyAuthVisibility(profile);
    if (profile) showWelcomeOnce();
    else document.getElementById("welcome-banner")?.setAttribute("hidden", "");
    document.dispatchEvent(new CustomEvent("tca:auth-changed", {
      detail: { profile, userId: session ? session.user.id : null }
    }));
  };

  /* ---------- Form helpers ---------- */
  const setFieldError = (form, name, message) => {
    const input = form.querySelector(`[name="${name}"]`) || form.querySelector(`#${name}`);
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
    if (!btn) return;
    btn.dataset.label ??= btn.textContent;
    btn.disabled = busy;
    btn.textContent = busy ? "Please wait…" : btn.dataset.label;
  };

  const notConfigured = (form) =>
    setStatus(form, "error", "Accounts are not connected yet. The site owner needs to add the Supabase keys.");

  // Where to go after logging in: ?next=profile.html (same site only), else home.
  const nextPage = () => {
    const next = new URLSearchParams(location.search).get("next");
    return next && /^[a-z0-9_-]+\.html$/i.test(next) ? next : "index.html";
  };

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

      const usernameErr = USERNAME_RE.test(username) ? "" : "Use 3–20 letters, numbers or underscores.";
      setFieldError(registerForm, "username", usernameErr); if (usernameErr) ok = false;
      setFieldError(registerForm, "email", isEmail(email) ? "" : "Please enter a valid email.");
      if (!isEmail(email)) ok = false;
      setFieldError(registerForm, "password", password.length >= 8 ? "" : "Use at least 8 characters.");
      if (password.length < 8) ok = false;
      const confirmErr = confirm === password && confirm ? "" : "Passwords do not match.";
      setFieldError(registerForm, "confirm", confirmErr); if (confirmErr) ok = false;

      if (!ok) return setStatus(registerForm, "error", "Please fix the highlighted fields.");

      setBusy(registerForm, true);
      try {
        const { data: taken } = await sb().from("profiles").select("id").eq("username", username).maybeSingle();
        if (taken) {
          setFieldError(registerForm, "username", "That username is already taken.");
          return setStatus(registerForm, "error", "Please choose another username.");
        }

        const { data: res, error } = await sb().auth.signUp({
          email,
          password,
          options: { data: { username }, emailRedirectTo: new URL("login.html", location.href).href }
        });
        if (error) throw error;

        if (res.session) {
          markJustLoggedIn();
          setStatus(registerForm, "success", "Account created. Taking you to the home page…");
          setTimeout(() => { location.href = "index.html"; }, 900);
        } else {
          setStatus(registerForm, "success", "Almost done. Check your email to confirm your account, then log in.");
        }
      } catch (err) {
        setStatus(registerForm, "error", err.message || "Something went wrong. Please try again.");
      } finally {
        setBusy(registerForm, false);
      }
    });
  }

  /* ---------- Log in (username or email) ---------- */
  const loginForm = document.getElementById("login-form");
  if (loginForm) {
    loginForm.addEventListener("submit", async (event) => {
      event.preventDefault();
      if (!sb()) return notConfigured(loginForm);

      const data = Object.fromEntries(new FormData(loginForm));
      const identifier = (data.identifier || "").trim();
      const password = data.password || "";
      let ok = true;

      setFieldError(loginForm, "identifier", identifier ? "" : "Enter your username or email.");
      if (!identifier) ok = false;
      setFieldError(loginForm, "password", password ? "" : "Please enter your password.");
      if (!password) ok = false;
      if (!ok) return setStatus(loginForm, "error", "Please fix the highlighted fields.");

      setBusy(loginForm, true);
      try {
        // A username is looked up to its email (the database returns only the email).
        let email = identifier.toLowerCase();
        if (!isEmail(email)) {
          const { data: found, error: lookupErr } = await sb().rpc("email_for_username", { p_username: email });
          if (lookupErr) throw lookupErr;
          if (!found) throw new Error("Username or password is incorrect.");
          email = found;
        }

        const { error } = await sb().auth.signInWithPassword({ email, password });
        if (error) throw error;

        markJustLoggedIn();
        setStatus(loginForm, "success", "Logged in. Taking you back…");
        setTimeout(() => { location.href = nextPage(); }, 600);
      } catch (err) {
        const msg = err.message === "Invalid login credentials"
          ? "Username/email or password is incorrect."
          : (err.message || "Could not log in. Please try again.");
        setStatus(loginForm, "error", msg);
      } finally {
        setBusy(loginForm, false);
      }
    });
  }

  /* ---------- Init ---------- */
  if (!sb()) {
    renderHeader(null);
    applyAuthVisibility(null);
    document.dispatchEvent(new CustomEvent("tca:auth-changed", { detail: { profile: null, userId: null } }));
    return;
  }
  // Fires once on load with the current session, then on every change.
  sb().auth.onAuthStateChange((_event, session) => { handleSession(session); });
})();
