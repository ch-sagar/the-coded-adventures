/* Admin page: set the user limit, list users and delete accounts.
   Only admin accounts (is_admin on the profile, set for codey) can open it. Every action is
   also checked in the database, so hiding the tab is not what keeps others out.
*/
(() => {
  "use strict";

  const page = document.getElementById("users-body");
  if (!page) return;

  const sb = () => window.tcaClient;
  const { escapeHTML, formatDate } = window.TCA;
  const $ = (sel) => document.querySelector(sel);
  const bootstrapModal = (el) => window.bootstrap?.Modal.getOrCreateInstance(el);
  let pendingUser = null;

  const setStatus = (el, type, message) => {
    el.className = "form-status" + (type ? ` is-${type}` : "");
    el.textContent = message || "";
  };

  const sendAway = () => window.location.replace("index.html");

  /* ---------- User limit ---------- */
  const loadLimit = async () => {
    const { data, error } = await sb().from("site_settings").select("value").eq("key", "max_users").maybeSingle();
    if (error) console.error(error);
    const limit = data?.value ?? "";
    $("#limit-input").value = limit;
    $("#limit-current").textContent = limit;
  };

  $("#limit-form").addEventListener("submit", async (event) => {
    event.preventDefault();
    const input = $("#limit-input");
    const n = Number(input.value);
    const status = $("#limit-status");
    if (!Number.isInteger(n) || n < 1 || n > 100000) {
      return setStatus(status, "error", "Enter a whole number between 1 and 100000.");
    }
    const btn = event.target.querySelector('button[type="submit"]');
    btn.disabled = true;
    setStatus(status, "", "Saving…");
    const { error } = await sb().rpc("admin_set_max_users", { n });
    btn.disabled = false;
    if (error) return setStatus(status, "error", error.message || "Could not save the limit.");
    setStatus(status, "success", "Limit saved.");
    await loadLimit();
    await loadUsers();
  });

  /* ---------- Users ---------- */
  const row = (u) => `
    <tr>
      <td><strong>@${escapeHTML(u.username)}</strong>${u.is_admin ? ' <span class="tag">Admin</span>' : ""}</td>
      <td class="small muted">${escapeHTML(u.email || "")}</td>
      <td class="small">${escapeHTML(formatDate(u.created_at))}</td>
      <td>${Number(u.articles)}</td>
      <td>${Number(u.resources)}</td>
      <td class="text-end">${u.is_admin
        ? '<span class="muted small">—</span>'
        : `<button type="button" class="btn btn-outline-soft btn-pill btn-sm btn-danger-text" data-delete="${escapeHTML(u.id)}" data-name="${escapeHTML(u.username)}">Delete</button>`}</td>
    </tr>`;

  const loadUsers = async () => {
    const { data, error } = await sb().rpc("admin_list_users");
    if (error) {
      console.error(error);
      $("#users-body").innerHTML = '<tr><td colspan="6" class="muted">Users could not be loaded.</td></tr>';
      return;
    }
    const users = data || [];
    $("#user-count").textContent = users.length;
    $("#users-body").innerHTML = users.length
      ? users.map(row).join("")
      : '<tr><td colspan="6" class="muted">No users yet.</td></tr>';
  };

  $("#users-body").addEventListener("click", (e) => {
    const btn = e.target.closest("[data-delete]");
    if (!btn) return;
    pendingUser = { id: btn.dataset.delete, name: btn.dataset.name };
    $("#admin-delete-name").textContent = `@${pendingUser.name}`;
    setStatus($("#admin-delete-status"), "", "");
    bootstrapModal($("#admin-delete-modal")).show();
  });

  $("#confirm-admin-delete").addEventListener("click", async () => {
    if (!pendingUser) return;
    const btn = $("#confirm-admin-delete");
    btn.disabled = true;
    setStatus($("#admin-delete-status"), "", "Deleting…");
    const { error } = await sb().rpc("admin_delete_user", { uid: pendingUser.id });
    btn.disabled = false;
    if (error) return setStatus($("#admin-delete-status"), "error", error.message || "Could not delete this user.");
    pendingUser = null;
    bootstrapModal($("#admin-delete-modal")).hide();
    await loadUsers();
  });

  /* ---------- Access ---------- */
  const load = async () => {
    await loadLimit();
    await loadUsers();
  };

  const init = async () => {
    if (!sb()) return;
    const { data: { session } } = await sb().auth.getSession();
    if (!session) return sendAway();
    const { data } = await sb().from("profiles").select("is_admin").eq("id", session.user.id).maybeSingle();
    if (!data?.is_admin) return sendAway();
    await load();
  };

  document.addEventListener("tca:auth-changed", (e) => {
    if (!e.detail.profile?.is_admin) return sendAway();
    load();
  });

  init();
})();
