/* Posts: feed cards (home and articles pages), like, clock it, comments with
   replies, share, read, and owner-only edit and delete from the three-dot menu.
   Feed container: #articles-list (optional data-limit="6" for the home page).
   Exposes window.TCAPosts for the profile page.
*/
(() => {
  "use strict";

  // On pages without a feed (profile), the helpers still load; the feed code stays idle.
  const HAS_FEED = Boolean(document.getElementById("articles-list"));
  const feed = document.getElementById("articles-list") || document.createElement("div");

  const sb = () => window.tcaClient;
  const { escapeHTML: esc, formatDate, dateLine, excerpt } = window.TCA;
  const { toast, modal, confirmDelete, menuHTML } = window.TCAUI;
  const IMG_RE = /\.(png|jpe?g|gif|webp|avif)$/i;
  const TITLE_MAX = 200;
  const CONTENT_MAX = 2000;

  let me = null;            // logged-in user id
  let list = [];            // posts currently shown
  const byId = new Map();

  const SELECT = [
    "id", "title", "content", "author_id", "author_username", "created_at", "updated_at", "attachments",
    "profiles(avatar_url)",
    "article_likes(user_id)",
    "article_clocks(user_id)",
    "article_comments(id)"
  ].join(", ");

  /* ---------- Icons ---------- */
  const svg = (d, fill = "none") =>
    `<svg width="22" height="22" viewBox="0 0 24 24" fill="${fill}" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round" stroke-linecap="round" aria-hidden="true">${d}</svg>`;
  const HEART = "M12 20.5s-7.5-4.6-7.5-10.1A4.2 4.2 0 0 1 12 7.6a4.2 4.2 0 0 1 7.5 2.8c0 5.5-7.5 10.1-7.5 10.1z";
  const ICON = {
    heart: svg(`<path d="${HEART}"/>`),
    heartFill: svg(`<path d="${HEART}"/>`, "currentColor"),
    comment: svg('<path d="M21 12a8.5 8.5 0 0 1-12.4 7.5L3 21l1.6-5.2A8.5 8.5 0 1 1 21 12z"/>'),
    share: svg('<path d="M22 3 11 14M22 3l-7 19-4-8-8-4z"/>'),
    clock: svg('<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>'),
    clockFill: svg('<circle cx="12" cy="12" r="9" fill="currentColor"/><path d="M12 7v5l3 2" stroke="var(--tca-bg)"/>', "none")
  };

  /* ---------- Shared pieces (also used by profile.js) ---------- */
  const IMG_IS = (name) => IMG_RE.test(name || "");
  const firstImage = (a) =>
    Array.isArray(a.attachments) ? a.attachments.find((f) => IMG_IS(f.name)) || null : null;

  // Uploaded image as the cover, otherwise a monochrome placeholder design.
  const coverHTML = (a) => {
    const img = firstImage(a);
    if (img) return `<img class="post-img" src="${esc(img.url)}" alt="" loading="lazy">`;
    const pattern = parseInt(String(a.id).replace(/-/g, "").slice(0, 2), 16) % 4;
    return `
      <div class="cover-default cover-p${pattern}" aria-hidden="true">
        <img class="cover-logo" src="assets/logo-mountain.png" alt="">
        <span class="cover-title">${esc(a.title)}</span>
      </div>`;
  };

  const avatarHTML = (url, username, extra = "") => {
    if (url) return `<img class="avatar ${extra}" src="${esc(url)}" alt="" loading="lazy">`;
    const initial = esc((username || "?").charAt(0).toUpperCase());
    return `<span class="avatar avatar-initial ${extra}" aria-hidden="true">${initial}</span>`;
  };

  /* ---------- Counts and state ---------- */
  const likesOf = (a) => (a.article_likes || []).length;
  const clocksOf = (a) => (a.article_clocks || []).length;
  const commentsOf = (a) => (a.article_comments || []).length;
  const likedByMe = (a) => Boolean(me) && (a.article_likes || []).some((l) => l.user_id === me);
  const clockedByMe = (a) => Boolean(me) && (a.article_clocks || []).some((l) => l.user_id === me);
  const isMine = (a) => Boolean(me) && a.author_id === me;
  const plural = (n, one, many) => `${n} ${n === 1 ? one : many}`;

  /* ---------- Card ---------- */
  const postHTML = (a) => {
    const liked = likedByMe(a);
    const clocked = clockedByMe(a);
    const u = esc(a.author_username);
    const c = commentsOf(a);
    const menu = isMine(a)
      ? menuHTML([{ action: "edit", label: "Edit post" }, { action: "delete", label: "Delete post", danger: true }])
      : "";
    return `
      <article class="post" data-id="${esc(a.id)}">
        <header class="post-head">
          ${avatarHTML(a.profiles && a.profiles.avatar_url, a.author_username)}
          <div class="post-who">
            <span class="post-user">@${u}</span>
            <span class="post-date">${esc(dateLine(a))}</span>
          </div>
          ${menu}
        </header>
        <div class="post-media" data-act="read" role="button" tabindex="0" aria-label="Read ${esc(a.title)}">${coverHTML(a)}</div>
        <div class="post-actions">
          <button type="button" class="act-btn${liked ? " is-liked" : ""}" data-act="like"
                  aria-pressed="${liked}" aria-label="${liked ? "Unlike" : "Like"}">${liked ? ICON.heartFill : ICON.heart}</button>
          <button type="button" class="act-btn" data-act="comment" aria-label="Comments">${ICON.comment}</button>
          <button type="button" class="act-btn act-clock${clocked ? " is-clocked" : ""}" data-act="clock"
                  aria-pressed="${clocked}" aria-label="${clocked ? "Unclock it" : "Clock it"}">${clocked ? ICON.clockFill : ICON.clock}<span class="act-label">Clock it</span></button>
          <button type="button" class="act-btn act-share" data-act="share" aria-label="Share">${ICON.share}</button>
        </div>
        <div class="post-body">
          <p class="post-likes"><span data-count="likes">${plural(likesOf(a), "like", "likes")}</span>
            <span class="muted"> · </span><span data-count="clocks">${plural(clocksOf(a), "clock", "clocks")}</span></p>
          <p class="post-caption"><strong>@${u}</strong> ${esc(a.title)}
            <span class="muted">${esc(excerpt(a.content, 140))}</span></p>
          <div class="post-links">
            <button type="button" class="link-btn" data-act="read">Read full post</button>
            <button type="button" class="link-btn" data-act="comment">${c ? `View ${plural(c, "comment", "comments")}` : "Add a comment"}</button>
          </div>
        </div>
      </article>`;
  };

  const rerenderCard = (id) => {
    const a = byId.get(id);
    const el = feed.querySelector(`[data-id="${CSS.escape(id)}"]`);
    if (a && el) el.outerHTML = postHTML(a);
  };

  const render = () => {
    if (!list.length) {
      feed.innerHTML = '<p class="muted">No posts yet. Be the first to publish.</p>';
      return;
    }
    feed.innerHTML = list.map(postHTML).join("");
  };

  const remember = (rows) => {
    list = rows;
    byId.clear();
    rows.forEach((a) => byId.set(a.id, a));
  };

  /* ---------- Load ---------- */
  const loadFeed = async () => {
    if (!HAS_FEED) return;
    if (!sb()) {
      feed.innerHTML = '<p class="muted">Posts will appear here once the site is connected to its database.</p>';
      return;
    }
    const limit = Number(feed.dataset.limit) || 100;
    const { data, error } = await sb()
      .from("articles")
      .select(SELECT)
      .order("created_at", { ascending: false })
      .limit(limit);
    if (error) {
      console.error(error);
      feed.innerHTML = '<p class="muted">Posts could not be loaded right now.</p>';
      return;
    }
    remember(data || []);
    render();
  };

  const fetchOne = async (id) => {
    const { data, error } = await sb().from("articles").select(SELECT).eq("id", id).maybeSingle();
    if (error || !data) return null;
    byId.set(id, data);
    return data;
  };

  /* ---------- Like and clock it (with animation) ---------- */
  const pulse = (btn, cls) => {
    btn.classList.remove(cls);
    void btn.offsetWidth;           // restart the CSS animation
    btn.classList.add(cls);
    setTimeout(() => btn.classList.remove(cls), 700);
  };

  const toggle = async (id, kind) => {
    if (!sb()) return;
    if (!me) return toast(kind === "like" ? "Log in to like posts." : "Log in to clock it.");
    const a = byId.get(id);
    if (!a) return;

    const key = kind === "like" ? "article_likes" : "article_clocks";
    const prev = a[key] || [];
    const was = kind === "like" ? likedByMe(a) : clockedByMe(a);
    a[key] = was ? prev.filter((l) => l.user_id !== me) : [...prev, { user_id: me }];
    rerenderCard(id);

    const card = feed.querySelector(`[data-id="${CSS.escape(id)}"]`);
    const btn = card?.querySelector(kind === "like" ? '[data-act="like"]' : '[data-act="clock"]');
    if (btn && !was) pulse(btn, kind === "like" ? "anim-pop" : "anim-tick");
    if (card && !was && kind === "like") burstHearts(card);

    const { error } = was
      ? await sb().from(key).delete().eq("article_id", id).eq("user_id", me)
      : await sb().from(key).insert({ article_id: id, user_id: me });
    if (error) {
      a[key] = prev;
      rerenderCard(id);
      toast("Could not update. Please try again.");
    }
  };

  // Little hearts float up from the like button.
  const burstHearts = (card) => {
    const media = card.querySelector(".post-media");
    if (!media) return;
    for (let i = 0; i < 6; i++) {
      const h = document.createElement("span");
      h.className = "float-heart";
      h.innerHTML = ICON.heartFill;
      h.style.left = `${30 + Math.random() * 40}%`;
      h.style.animationDelay = `${i * 60}ms`;
      media.appendChild(h);
      setTimeout(() => h.remove(), 1200);
    }
  };

  /* ---------- Read ---------- */
  const openRead = (a) => {
    document.getElementById("read-cover").innerHTML = coverHTML(a);
    document.getElementById("read-title").textContent = a.title;
    document.getElementById("read-meta").textContent = `by @${a.author_username} · ${dateLine(a)}`;
    document.getElementById("read-body").textContent = a.content;
    const atts = (Array.isArray(a.attachments) ? a.attachments : []).filter((f) => !IMG_IS(f.name));
    document.getElementById("read-files").innerHTML = atts.length
      ? `<h3 class="h6 mt-4 mb-2">Attachments</h3><ul class="file-list">${atts.map((f) =>
          `<li><a href="${esc(f.url)}" target="_blank" rel="noopener">${esc(f.name)}</a></li>`).join("")}</ul>`
      : "";
    modal("read-modal")?.show();
  };

  const openReadById = async (id) => {
    const a = byId.get(id) || (await fetchOne(id));
    if (a) openRead(a); else toast("That post could not be found.");
  };

  /* ---------- Comments and replies ---------- */
  let commentsFor = null;
  let replyTo = null;   // { id, username } when replying to a top-level comment

  const setReply = (target) => {
    replyTo = target;
    document.getElementById("reply-banner").hidden = !target;
    document.getElementById("reply-to").textContent = target ? `@${target.username}` : "";
    if (target) document.getElementById("comment-input").focus();
  };

  const commentHTML = (c, replies, canReply) => {
    const p = c.profiles || {};
    const mine = me && c.user_id === me;
    return `
      <div class="comment" data-comment-id="${esc(c.id)}">
        ${avatarHTML(p.avatar_url, p.username, "avatar-sm")}
        <div class="flex-grow-1 min-w-0">
          <p class="mb-0"><strong>@${esc(p.username || "user")}</strong> ${esc(c.body)}</p>
          <p class="comment-meta mb-0">${esc(formatDate(c.created_at))}
            ${canReply ? `<button type="button" class="link-btn small ms-2" data-reply="${esc(c.id)}" data-username="${esc(p.username || "user")}">Reply</button>` : ""}
            ${mine ? '<button type="button" class="link-btn small ms-2" data-del-comment>Delete</button>' : ""}</p>
          ${replies.map((r) => commentHTML(r, [], false).replace('class="comment"', 'class="comment is-reply"')).join("")}
        </div>
      </div>`;
  };

  const loadComments = async (id) => {
    const box = document.getElementById("comments-list");
    box.innerHTML = '<p class="muted small">Loading comments…</p>';
    const { data, error } = await sb()
      .from("article_comments")
      .select("id, body, created_at, user_id, parent_id, profiles(username, avatar_url)")
      .eq("article_id", id)
      .order("created_at", { ascending: true });
    if (error) { box.innerHTML = '<p class="muted small">Comments could not be loaded.</p>'; return; }
    if (!data || !data.length) { box.innerHTML = '<p class="muted small">No comments yet. Start the conversation.</p>'; return; }

    const top = data.filter((c) => !c.parent_id);
    const kids = data.filter((c) => c.parent_id);
    box.innerHTML = top.map((c) =>
      commentHTML(c, kids.filter((k) => k.parent_id === c.id), true)).join("");
  };

  const openComments = async (id) => {
    const a = byId.get(id);
    if (!a) return;
    commentsFor = id;
    setReply(null);
    document.getElementById("comments-title").textContent = a.title;
    document.getElementById("comment-status").textContent = "";
    document.getElementById("comment-form").hidden = !me;
    document.getElementById("comment-login").hidden = Boolean(me);
    modal("comments-modal")?.show();
    await loadComments(id);
  };

  document.getElementById("reply-cancel")?.addEventListener("click", () => setReply(null));

  document.getElementById("comments-list")?.addEventListener("click", async (e) => {
    const replyBtn = e.target.closest("[data-reply]");
    if (replyBtn) return setReply({ id: replyBtn.dataset.reply, username: replyBtn.dataset.username });

    if (e.target.matches("[data-del-comment]")) {
      const row = e.target.closest("[data-comment-id]");
      const { error } = await sb().from("article_comments").delete().eq("id", row.dataset.commentId).eq("user_id", me);
      if (error) return toast("Could not delete the comment.");
      await loadComments(commentsFor);
      refreshCommentCount(commentsFor);
    }
  });

  document.getElementById("comment-form")?.addEventListener("submit", async (e) => {
    e.preventDefault();
    const input = document.getElementById("comment-input");
    const status = document.getElementById("comment-status");
    const body = input.value.trim();
    if (!body || !me || !commentsFor) return;
    const btn = e.target.querySelector('button[type="submit"]');
    btn.disabled = true;
    const { error } = await sb().from("article_comments").insert({
      article_id: commentsFor,
      user_id: me,
      body,
      parent_id: replyTo ? replyTo.id : null
    });
    btn.disabled = false;
    if (error) { status.textContent = "Could not post your comment. Please try again."; return; }
    input.value = "";
    status.textContent = "";
    setReply(null);
    await loadComments(commentsFor);
    refreshCommentCount(commentsFor);
  });

  // Re-fetch just the comment count for the card.
  const refreshCommentCount = async (id) => {
    const { count } = await sb()
      .from("article_comments").select("id", { count: "exact", head: true }).eq("article_id", id);
    const a = byId.get(id);
    if (a) {
      a.article_comments = Array.from({ length: count || 0 }, (_, i) => ({ id: i }));
      rerenderCard(id);
    }
  };

  /* ---------- Share ---------- */
  const shareUrl = (id) => new URL(`articles.html?article=${encodeURIComponent(id)}`, location.href).href;

  const openShare = (id) => {
    const url = shareUrl(id);
    document.getElementById("share-url").value = url;
    const native = document.getElementById("share-native");
    native.hidden = !navigator.share;
    native.onclick = () => navigator.share({ title: byId.get(id)?.title || "The Coded Adventures", url }).catch(() => {});
    modal("share-modal")?.show();
  };

  document.getElementById("share-copy")?.addEventListener("click", async () => {
    const input = document.getElementById("share-url");
    try { await navigator.clipboard.writeText(input.value); }
    catch (_) { input.select(); document.execCommand("copy"); }
    toast("Link copied");
  });

  /* ---------- Edit (author only) ---------- */
  const editForm = document.getElementById("edit-form");
  const editTitle = document.getElementById("edit-title-input");
  const editContent = document.getElementById("edit-content");
  const editStatus = document.getElementById("edit-status");
  let editingId = null;

  const updateEditCounts = () => {
    document.getElementById("edit-title-count").textContent = `${editTitle.value.length} / ${TITLE_MAX}`;
    document.getElementById("edit-content-count").textContent = `${editContent.value.length} / ${CONTENT_MAX}`;
  };
  editTitle.addEventListener("input", updateEditCounts);
  editContent.addEventListener("input", updateEditCounts);

  const openEdit = (id) => {
    const a = byId.get(id);
    if (!a) return;
    editingId = id;
    editTitle.value = a.title;
    editContent.value = a.content;
    editStatus.className = "form-status";
    editStatus.textContent = "";
    updateEditCounts();
    modal("edit-modal")?.show();
  };

  editForm.addEventListener("submit", async (e) => {
    e.preventDefault();
    const title = editTitle.value.trim();
    const content = editContent.value.trim();
    editTitle.classList.toggle("is-invalid", !title);
    editContent.classList.toggle("is-invalid", !content);
    if (!title || !content) return;

    const btn = editForm.querySelector('button[type="submit"]');
    btn.disabled = true;
    editStatus.className = "form-status";
    editStatus.textContent = "Saving…";
    const { error } = await sb().from("articles").update({ title, content })
      .eq("id", editingId).eq("author_id", me);
    btn.disabled = false;
    if (error) {
      editStatus.className = "form-status is-error";
      editStatus.textContent = "Could not save changes. Please try again.";
      return;
    }
    modal("edit-modal")?.hide();
    await refreshOne(editingId);
    toast("Post updated");
  });

  /* ---------- Delete (author only) ---------- */
  const storagePathFromUrl = (url) => {
    const marker = "/object/public/attachments/";
    const i = url.indexOf(marker);
    return i === -1 ? null : decodeURIComponent(url.slice(i + marker.length));
  };

  const deletePost = (id) => {
    const a = byId.get(id);
    if (!a) return;
    confirmDelete({
      title: a.title,
      note: "This removes the post, its likes, clocks, comments and attachments for everyone.",
      onConfirm: async () => {
        const paths = (a.attachments || []).map((f) => storagePathFromUrl(f.url)).filter(Boolean);
        if (paths.length) {
          const { error: stErr } = await sb().storage.from("attachments").remove(paths);
          if (stErr) throw stErr;
        }
        const { error } = await sb().from("articles").delete().eq("id", id).eq("author_id", me);
        if (error) throw error;
        byId.delete(id);
        list = list.filter((x) => x.id !== id);
        render();
        document.dispatchEvent(new CustomEvent("tca:post-deleted", { detail: { id } }));
        toast("Post deleted");
      }
    });
  };

  const refreshOne = async (id) => {
    const fresh = await fetchOne(id);
    if (!fresh) return;
    list = list.map((x) => (x.id === id ? fresh : x));
    rerenderCard(id);
    document.dispatchEvent(new CustomEvent("tca:post-updated", { detail: { id } }));
  };

  /* ---------- Feed clicks ---------- */
  feed.addEventListener("click", (e) => {
    const btn = e.target.closest("[data-act], [data-action]");
    if (!btn) return;
    const id = btn.closest("[data-id]")?.dataset.id;
    if (!id) return;
    const act = btn.dataset.act || btn.dataset.action;
    switch (act) {
      case "like": return toggle(id, "like");
      case "clock": return toggle(id, "clock");
      case "comment": return openComments(id);
      case "share": return openShare(id);
      case "read": return openReadById(id);
      case "edit": return openEdit(id);
      case "delete": return deletePost(id);
    }
  });

  feed.addEventListener("keydown", (e) => {
    if (e.key === "Enter" && e.target.matches(".post-media")) openReadById(e.target.closest("[data-id]").dataset.id);
  });

  /* ---------- Auth and events ---------- */
  document.addEventListener("tca:auth-changed", (e) => {
    me = e.detail.userId || null;
    if (list.length) render();
  });

  // Compose publishes → reload the feed. Profile/resources listen for their own events.
  document.addEventListener("tca:article-added", loadFeed);

  /* ---------- Expose ---------- */
  // setList lets the profile page put its own posts into the shared cache, so
  // edit, delete, like and clock work on those cards too.
  window.TCAPosts = {
    coverHTML, avatarHTML, firstImage, shareUrl, openRead, openEdit, deletePost, postHTML, byId,
    setList: (rows) => remember(rows),
    isMine
  };

  if (HAS_FEED) {
    loadFeed().then(() => {
      const deep = new URLSearchParams(location.search).get("article");
      if (deep) openReadById(deep);
    });
  }
})();
