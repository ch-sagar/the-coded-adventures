/* Shared UI: modals used across pages, toast, three-dot menus, confirm dialog.
   Injected once into <body>, so pages only need the scripts. Loads before
   posts.js, resources.js, compose.js and profile.js.
   Exposes window.TCAUI.
*/
(() => {
  "use strict";

  const esc = (v = "") => String(v).replace(/[&<>"']/g, (c) => ({
    "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;"
  }[c]));

  const MODALS = `
  <!-- Compose (new post) -->
  <div class="modal fade" id="compose-modal" tabindex="-1" aria-labelledby="compose-title" aria-hidden="true">
    <div class="modal-dialog modal-dialog-centered modal-lg modal-dialog-scrollable"><div class="modal-content">
      <div id="compose-login-prompt" class="modal-body" hidden>
        <h5 class="modal-title mb-2">Log in to publish</h5>
        <p class="muted">Anyone can read posts. You need an account to publish one.</p>
        <div class="d-flex gap-2 flex-wrap">
          <a class="btn btn-primary btn-pill" href="login.html">Log in</a>
          <a class="btn btn-outline-soft btn-pill" href="register.html">Create account</a>
        </div>
      </div>
      <form id="compose-form" novalidate>
        <div class="modal-header">
          <div><h5 class="modal-title" id="compose-title">New post</h5>
          <p id="compose-author" class="muted small mb-0 mt-1"></p></div>
          <button type="button" class="btn-close" data-bs-dismiss="modal" aria-label="Close"></button>
        </div>
        <div class="modal-body">
          <div class="mb-4">
            <label for="compose-title-input" class="form-label">Title</label>
            <input id="compose-title-input" name="title" type="text" class="form-control" maxlength="200" required>
            <div class="d-flex justify-content-between">
              <div class="invalid-feedback" data-for="title"></div>
              <div id="title-count" class="char-count">0 / 200</div>
            </div>
          </div>
          <div class="mb-4">
            <label for="compose-content" class="form-label">Content</label>
            <textarea id="compose-content" name="content" class="form-control" rows="8" maxlength="2000" required></textarea>
            <div class="d-flex justify-content-between">
              <div class="invalid-feedback" data-for="content"></div>
              <div id="content-count" class="char-count">0 / 2000</div>
            </div>
          </div>
          <div class="mb-2">
            <label for="compose-files" class="form-label">Attachments <span class="muted small">(optional: up to 5 files, 10 MB each. Add an image to use it as the cover)</span></label>
            <input id="compose-files" name="files" type="file" class="form-control" multiple accept="image/*,.pdf,.md,.txt,.docx">
            <ul id="file-list" class="file-list mt-2 mb-0"></ul>
            <div class="invalid-feedback d-block" data-for="files"></div>
          </div>
        </div>
        <div class="px-4"><div id="compose-status" class="form-status" role="status" aria-live="polite"></div></div>
        <div class="modal-footer">
          <button type="button" class="btn btn-outline-soft btn-pill" data-bs-dismiss="modal">Cancel</button>
          <button type="submit" class="btn btn-primary btn-pill">Publish</button>
        </div>
      </form>
    </div></div>
  </div>

  <!-- Edit post -->
  <div class="modal fade" id="edit-modal" tabindex="-1" aria-labelledby="edit-title" aria-hidden="true">
    <div class="modal-dialog modal-dialog-centered modal-lg modal-dialog-scrollable"><div class="modal-content">
      <form id="edit-form" novalidate>
        <div class="modal-header">
          <div><h5 class="modal-title" id="edit-title">Edit post</h5>
          <p class="muted small mb-0 mt-1">Saving updates the "Edited" date.</p></div>
          <button type="button" class="btn-close" data-bs-dismiss="modal" aria-label="Close"></button>
        </div>
        <div class="modal-body">
          <div class="mb-4">
            <label for="edit-title-input" class="form-label">Title</label>
            <input id="edit-title-input" name="title" type="text" class="form-control" maxlength="200" required>
            <div class="d-flex justify-content-between">
              <div class="invalid-feedback" data-for="title"></div>
              <div id="edit-title-count" class="char-count">0 / 200</div>
            </div>
          </div>
          <div class="mb-2">
            <label for="edit-content" class="form-label">Content</label>
            <textarea id="edit-content" name="content" class="form-control" rows="8" maxlength="2000" required></textarea>
            <div class="d-flex justify-content-between">
              <div class="invalid-feedback" data-for="content"></div>
              <div id="edit-content-count" class="char-count">0 / 2000</div>
            </div>
          </div>
        </div>
        <div class="px-4"><div id="edit-status" class="form-status" role="status" aria-live="polite"></div></div>
        <div class="modal-footer">
          <button type="button" class="btn btn-outline-soft btn-pill" data-bs-dismiss="modal">Cancel</button>
          <button type="submit" class="btn btn-primary btn-pill">Save changes</button>
        </div>
      </form>
    </div></div>
  </div>

  <!-- Read post -->
  <div class="modal fade" id="read-modal" tabindex="-1" aria-labelledby="read-title" aria-hidden="true">
    <div class="modal-dialog modal-dialog-centered modal-lg modal-dialog-scrollable"><div class="modal-content">
      <div class="modal-header">
        <div><h5 class="modal-title" id="read-title"></h5>
        <p id="read-meta" class="muted small mb-0 mt-1"></p></div>
        <button type="button" class="btn-close" data-bs-dismiss="modal" aria-label="Close"></button>
      </div>
      <div class="modal-body">
        <div id="read-cover" class="read-cover"></div>
        <div id="read-body" class="read-body"></div>
        <div id="read-files"></div>
      </div>
    </div></div>
  </div>

  <!-- Comments -->
  <div class="modal fade" id="comments-modal" tabindex="-1" aria-labelledby="comments-title" aria-hidden="true">
    <div class="modal-dialog modal-dialog-centered modal-dialog-scrollable"><div class="modal-content">
      <div class="modal-header">
        <h5 class="modal-title" id="comments-title">Comments</h5>
        <button type="button" class="btn-close" data-bs-dismiss="modal" aria-label="Close"></button>
      </div>
      <div class="modal-body">
        <div id="comments-list" class="comments-list"></div>
      </div>
      <div class="modal-footer flex-column align-items-stretch">
        <form id="comment-form" class="w-100" novalidate>
          <div id="reply-banner" class="reply-banner" hidden>
            <span>Replying to <strong id="reply-to"></strong></span>
            <button type="button" class="link-btn" id="reply-cancel">Cancel</button>
          </div>
          <div class="d-flex gap-2">
            <input id="comment-input" class="form-control" maxlength="500" placeholder="Add a comment…" aria-label="Comment">
            <button type="submit" class="btn btn-primary btn-pill">Post</button>
          </div>
          <div id="comment-status" class="form-text mt-2" role="status"></div>
        </form>
        <p id="comment-login" class="muted small mb-0 w-100" hidden>
          <a href="login.html">Log in</a> to comment.
        </p>
      </div>
    </div></div>
  </div>

  <!-- Share -->
  <div class="modal fade" id="share-modal" tabindex="-1" aria-labelledby="share-title" aria-hidden="true">
    <div class="modal-dialog modal-dialog-centered"><div class="modal-content">
      <div class="modal-header">
        <h5 class="modal-title" id="share-title">Share</h5>
        <button type="button" class="btn-close" data-bs-dismiss="modal" aria-label="Close"></button>
      </div>
      <div class="modal-body">
        <p class="muted small">Copy the link and send it to anyone.</p>
        <div class="input-group">
          <input id="share-url" class="form-control" readonly aria-label="Link">
          <button id="share-copy" class="btn btn-primary" type="button">Copy link</button>
        </div>
        <button id="share-native" class="btn btn-outline-soft btn-pill w-100 mt-3" type="button" hidden>More options…</button>
      </div>
    </div></div>
  </div>

  <!-- Resource: add / edit -->
  <div class="modal fade" id="resource-modal" tabindex="-1" aria-labelledby="resource-modal-title" aria-hidden="true">
    <div class="modal-dialog modal-dialog-centered modal-lg modal-dialog-scrollable"><div class="modal-content">
      <form id="resource-form" novalidate>
        <div class="modal-header">
          <h5 class="modal-title" id="resource-modal-title">Add a resource</h5>
          <button type="button" class="btn-close" data-bs-dismiss="modal" aria-label="Close"></button>
        </div>
        <div class="modal-body">
          <div id="resource-login-prompt" hidden>
            <p class="muted">Log in to add a resource.</p>
            <a class="btn btn-primary btn-pill" href="login.html">Log in</a>
          </div>
          <div id="resource-fields">
            <div class="row g-3 mb-3">
              <div class="col-md-6">
                <label for="res-type" class="form-label">Type</label>
                <select id="res-type" name="type" class="form-select">
                  <option value="">Choose a type</option>
                  <option value="Code">Code</option>
                  <option value="Guide">Guide</option>
                  <option value="Reading">Reading</option>
                  <option value="Tools">Tools</option>
                  <option value="Other">Other</option>
                </select>
                <div class="invalid-feedback" data-for="type"></div>
              </div>
              <div class="col-md-6" id="res-type-other-wrap" hidden>
                <label for="res-type-other" class="form-label">Your type</label>
                <input id="res-type-other" name="typeOther" class="form-control" maxlength="30">
                <div class="invalid-feedback" data-for="typeOther"></div>
              </div>
            </div>
            <div class="mb-3">
              <span class="form-label d-block">Tags <span class="muted small">(optional)</span></span>
              <div class="tag-picker">
                <input type="checkbox" class="btn-check" name="tags" value="AI" id="tag-ai" autocomplete="off">
                <label class="btn btn-outline-soft btn-sm btn-pill" for="tag-ai">AI</label>
                <input type="checkbox" class="btn-check" name="tags" value="Data Structure" id="tag-ds" autocomplete="off">
                <label class="btn btn-outline-soft btn-sm btn-pill" for="tag-ds">Data Structure</label>
                <input type="checkbox" class="btn-check" name="tags" value="DevOps" id="tag-devops" autocomplete="off">
                <label class="btn btn-outline-soft btn-sm btn-pill" for="tag-devops">DevOps</label>
                <input type="checkbox" class="btn-check" name="tags" value="Cloud" id="tag-cloud" autocomplete="off">
                <label class="btn btn-outline-soft btn-sm btn-pill" for="tag-cloud">Cloud</label>
                <input type="checkbox" class="btn-check" name="tags" value="Web Development" id="tag-web" autocomplete="off">
                <label class="btn btn-outline-soft btn-sm btn-pill" for="tag-web">Web Development</label>
              </div>
            </div>
            <div class="mb-3">
              <label for="res-title" class="form-label">Title</label>
              <input id="res-title" name="title" class="form-control" maxlength="100" required>
              <div class="d-flex justify-content-between">
                <div class="invalid-feedback" data-for="title"></div>
                <div id="res-title-count" class="char-count">0 / 100</div>
              </div>
            </div>
            <div class="mb-3">
              <label for="res-desc" class="form-label">Description</label>
              <textarea id="res-desc" name="description" class="form-control" rows="5" maxlength="500" required></textarea>
              <div class="d-flex justify-content-between">
                <div class="invalid-feedback" data-for="description"></div>
                <div id="res-desc-count" class="char-count">0 / 500</div>
              </div>
            </div>
            <div class="mb-2">
              <label for="res-url" class="form-label">Link</label>
              <input id="res-url" name="url" type="url" class="form-control" placeholder="https://" required>
              <div class="invalid-feedback" data-for="url"></div>
            </div>
          </div>
          <div class="px-0 pt-2"><div id="resource-status" class="form-status" role="status" aria-live="polite"></div></div>
        </div>
        <div class="modal-footer" id="resource-footer">
          <button type="button" class="btn btn-outline-soft btn-pill" data-bs-dismiss="modal">Cancel</button>
          <button type="submit" class="btn btn-primary btn-pill">Save resource</button>
        </div>
      </form>
    </div></div>
  </div>

  <!-- Resource: full view -->
  <div class="modal fade" id="resource-view-modal" tabindex="-1" aria-labelledby="resource-view-title" aria-hidden="true">
    <div class="modal-dialog modal-dialog-centered modal-lg modal-dialog-scrollable"><div class="modal-content">
      <div class="modal-header">
        <div><span class="tag" id="rv-kind"></span>
        <h5 class="modal-title mt-2" id="resource-view-title"></h5>
        <p id="rv-meta" class="muted small mb-0 mt-1"></p></div>
        <button type="button" class="btn-close" data-bs-dismiss="modal" aria-label="Close"></button>
      </div>
      <div class="modal-body">
        <div id="rv-body" class="read-body"></div>
        <a id="rv-link" class="btn btn-primary btn-pill mt-4" target="_blank" rel="noopener" hidden>Open link →</a>
      </div>
    </div></div>
  </div>

  <!-- Confirm delete (shared) -->
  <div class="modal fade" id="delete-modal" tabindex="-1" aria-labelledby="delete-title" aria-hidden="true">
    <div class="modal-dialog modal-dialog-centered"><div class="modal-content">
      <div class="modal-header">
        <h5 class="modal-title" id="delete-title">Delete?</h5>
        <button type="button" class="btn-close" data-bs-dismiss="modal" aria-label="Close"></button>
      </div>
      <div class="modal-body">
        <p class="mb-1 fw-semibold" id="delete-item-title"></p>
        <p class="muted mb-0" id="delete-item-note"></p>
        <div class="pt-3"><div id="delete-status" class="form-status" role="status" aria-live="polite"></div></div>
      </div>
      <div class="modal-footer">
        <button type="button" class="btn btn-outline-soft btn-pill" data-bs-dismiss="modal">Cancel</button>
        <button type="button" id="confirm-delete" class="btn btn-danger-soft btn-pill">Delete</button>
      </div>
    </div></div>
  </div>

  <div id="toast" class="toast-msg" role="status" aria-live="polite"></div>
  `;

  // Inject once, before the page scripts that use these elements run.
  const mount = document.createElement("div");
  mount.innerHTML = MODALS;
  document.body.appendChild(mount);
  // Move children out of the wrapper so they sit directly in <body>.
  while (mount.firstChild) document.body.insertBefore(mount.firstChild, mount);
  mount.remove();

  /* ---------- Toast ---------- */
  const toast = (message) => {
    const el = document.getElementById("toast");
    el.textContent = message;
    el.classList.add("show");
    clearTimeout(el._timer);
    el._timer = setTimeout(() => el.classList.remove("show"), 2200);
  };

  /* ---------- Modal helpers ---------- */
  const modal = (id) => {
    const el = document.getElementById(id);
    return el && window.bootstrap ? window.bootstrap.Modal.getOrCreateInstance(el) : null;
  };

  /* ---------- Confirm delete ---------- */
  // onConfirm must return a promise; the dialog closes when it resolves.
  let pendingConfirm = null;
  const confirmDelete = ({ title, note, onConfirm }) => {
    document.getElementById("delete-item-title").textContent = title;
    document.getElementById("delete-item-note").textContent = note || "This can't be undone.";
    const status = document.getElementById("delete-status");
    status.className = "form-status";
    status.textContent = "";
    pendingConfirm = onConfirm;
    modal("delete-modal")?.show();
  };

  document.getElementById("confirm-delete").addEventListener("click", async () => {
    if (!pendingConfirm) return;
    const btn = document.getElementById("confirm-delete");
    const status = document.getElementById("delete-status");
    btn.disabled = true;
    status.className = "form-status";
    status.textContent = "Deleting…";
    try {
      await pendingConfirm();
      pendingConfirm = null;
      modal("delete-modal")?.hide();
    } catch (err) {
      status.className = "form-status is-error";
      status.textContent = err.message || "Could not delete. Please try again.";
    } finally {
      btn.disabled = false;
    }
  });

  /* ---------- Three-dot menu ---------- */
  // Markup: <div class="menu"><button data-menu-toggle>…</button><div class="menu-pop">…</div></div>
  // Items: <button data-action="edit">…</button>. Each page module handles its own data-action clicks.
  const menuHTML = (items) => `
    <div class="menu">
      <button type="button" class="menu-toggle" data-menu-toggle aria-haspopup="menu" aria-expanded="false" aria-label="More options">
        <svg width="18" height="18" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><circle cx="5" cy="12" r="2"/><circle cx="12" cy="12" r="2"/><circle cx="19" cy="12" r="2"/></svg>
      </button>
      <div class="menu-pop" role="menu" hidden>
        ${items.map((i) => `<button type="button" role="menuitem" class="menu-item${i.danger ? " is-danger" : ""}" data-action="${esc(i.action)}">${esc(i.label)}</button>`).join("")}
      </div>
    </div>`;

  const closeMenus = (except) => {
    document.querySelectorAll(".menu-pop").forEach((p) => {
      if (p !== except) {
        p.hidden = true;
        p.parentElement.querySelector("[data-menu-toggle]")?.setAttribute("aria-expanded", "false");
      }
    });
  };

  document.addEventListener("click", (e) => {
    const toggle = e.target.closest("[data-menu-toggle]");
    if (toggle) {
      e.stopPropagation();
      const pop = toggle.parentElement.querySelector(".menu-pop");
      closeMenus(pop);
      pop.hidden = !pop.hidden;
      toggle.setAttribute("aria-expanded", String(!pop.hidden));
      return;
    }
    if (!e.target.closest(".menu-pop")) closeMenus(null);
  });

  document.addEventListener("keydown", (e) => { if (e.key === "Escape") closeMenus(null); });

  /* ---------- Expose ---------- */
  window.TCAUI = { toast, modal, confirmDelete, menuHTML, closeMenus, esc };
})();
