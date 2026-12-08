/* Home-page feed: articles shown as posts, with like, clock it, comment (with replies) and share.
   Likes, clocks and comments are stored in article_likes, article_clocks and article_comments
   (RLS: logged-in users only add their own). Logged-out visitors can read and share.
*/
(() => {
  "use strict";

  const feed = document.getElementById("post-feed");
  if (!feed) return;

  const { escapeHTML, formatDate, dateLine, excerpt, imagesFor, avatarHTML, renderMarkdown, articleLink } = window.TCA;
  const COMMENT_MAX = 500;

  const icon = (path) =>
    `<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${path}</svg>`;
  const HEART = icon('<path d="M20.8 4.6a5.5 5.5 0 0 0-7.8 0L12 5.7l-1-1.1a5.5 5.5 0 0 0-7.8 7.8l1 1.1L12 21l7.8-7.5 1-1.1a5.5 5.5 0 0 0 0-7.8z"/>');
  const COMMENT = icon('<path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z"/>');
  const PINCH = `<svg width="20" height="20" viewBox="0 0 24 24" fill="#ffffff" stroke="#000000" stroke-width="1.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M7.4 15.4 C5.9 14.1 5.6 12.2 6.6 11.1 L8.3 9.4 L8.1 6.1 C8 4.6 9.1 3.5 10.5 3.6 C11.6 3.7 12.2 4.5 12.2 5.5 V9.8 V7.4 C12.2 6.3 13 5.6 13.9 5.7 C14.8 5.8 15.4 6.5 15.4 7.5 V10.1 C15.4 9.3 16.1 8.7 16.9 8.8 C17.8 8.9 18.4 9.6 18.4 10.5 V13.6 C18.4 17.4 16.1 20.4 12.6 20.4 H11.6 C9.8 20.4 8.5 19.4 7.4 17.5 Z"/><path d="M10 4.4 C9 5.5 9.5 6.9 10.7 6.9 C11.4 6.9 11.9 6.4 12 5.7" fill="none"/></svg>`;
  const SHARE = icon('<circle cx="18" cy="5" r="3"/><circle cx="6" cy="12" r="3"/><circle cx="18" cy="19" r="3"/><path d="m8.6 13.5 6.8 4M15.4 6.5l-6.8 4"/>');

  let user = null;            // { id } when logged in
  const posts = new Map();    // article id -> { article, avatar, likes, liked, clocks, clocked, comments }

  const linkFor = (id) => new URL(articleLink(id), location.href).href;

  // Restart a CSS animation on a button (used for the like pop and the clock burst).
  const animate = (btn, cls) => {
    btn.classList.remove(cls);
    void btn.offsetWidth;
    btn.classList.add(cls);
    setTimeout(() => btn.classList.remove(cls), 700);
  };

  /* ---------- Load ---------- */
  const loadFeed = async () => {
    const client = window.tcaClient;
    if (!client) {
      feed.innerHTML = '<p class="muted">Posts will appear here once the site is connected to its database.</p>';
      return;
    }
    const { data: articles, error } = await client
      .from("articles")
      .select("id, title, content, author_username, created_at, updated_at, attachments")
      .order("created_at", { ascending: false })
      .limit(30);
    if (error) {
      console.error(error);
      feed.innerHTML = '<p class="muted">Posts could not be loaded right now.</p>';
      return;
    }
    if (!articles || !articles.length) {
      feed.innerHTML = '<p class="muted">No posts yet. Be the first to publish.</p>';
      return;
    }

    const ids = articles.map((a) => a.id);
    const names = [...new Set(articles.map((a) => a.author_username))];
    const [{ data: authors }, { data: likes }, { data: clocks }, { data: comments }] = await Promise.all([
      client.from("profiles").select("username, avatar_url").in("username", names),
      client.from("article_likes").select("article_id, user_id").in("article_id", ids),
      client.from("article_clocks").select("article_id, user_id").in("article_id", ids),
      client.from("article_comments").select("article_id").in("article_id", ids)
    ]);

    const avatarBy = new Map((authors || []).map((p) => [p.username, p.avatar_url]));
    posts.clear();
    articles.forEach((a) => posts.set(a.id, {
      article: a, avatar: avatarBy.get(a.author_username) || null,
      likes: 0, liked: false, clocks: 0, clocked: false, comments: 0
    }));
    (likes || []).forEach((l) => {
      const p = posts.get(l.article_id);
      if (!p) return;
      p.likes += 1;
      if (user && l.user_id === user.id) p.liked = true;
    });
    (clocks || []).forEach((c) => {
      const p = posts.get(c.article_id);
      if (!p) return;
      p.clocks += 1;
      if (user && c.user_id === user.id) p.clocked = true;
    });
    (comments || []).forEach((c) => {
      const p = posts.get(c.article_id);
      if (p) p.comments += 1;
    });

    feed.innerHTML = ids.map(render).join("");
  };

  /* ---------- Render ---------- */
  const render = (id) => {
    const p = posts.get(id);
    const a = p.article;
    const images = imagesFor(a);
    // Posts with images show them; text-only posts show the article itself.
    const preview = images.length ? 160 : 600;
    const truncated = a.content.length > preview;
    const media = images.length
      ? `<div class="post-images${images.length > 1 ? " is-multi" : ""}">${images.slice(0, 4).map((src) =>
          `<img src="${escapeHTML(src)}" alt="" loading="lazy">`).join("")}</div>`
      : "";

    return `
    <article class="post-card" data-id="${escapeHTML(id)}">
      <header class="post-head">
        ${avatarHTML(p.avatar, a.author_username)}
        <div class="min-w-0">
          <strong>@${escapeHTML(a.author_username)}</strong>
          <div class="muted small">${escapeHTML(dateLine(a))}</div>
        </div>
      </header>
      <div class="post-body">
        <h3 class="post-title"><a href="${articleLink(id)}">${escapeHTML(a.title)}</a></h3>
        ${media}
        <div class="post-excerpt md-preview">${renderMarkdown(a.content.slice(0, preview))}</div>
        ${truncated ? `<a class="post-more" href="${articleLink(id)}">Read more</a>` : ""}
      </div>
      <div class="post-actions">
        <button type="button" class="post-btn${p.liked ? " is-active" : ""}" data-action="like" aria-pressed="${p.liked}">
          ${HEART}<span data-count="likes">${p.likes}</span><span class="visually-hidden">likes</span>
        </button>
        <button type="button" class="post-btn${p.clocked ? " is-clocked" : ""}" data-action="clock" aria-pressed="${p.clocked}"
                aria-label="Clock it" title="Clock it">
          ${PINCH}<span data-count="clocks">${p.clocks}</span><span class="visually-hidden">clocks</span>
        </button>
        <button type="button" class="post-btn" data-action="comments" aria-expanded="false">
          ${COMMENT}<span data-count="comments">${p.comments}</span><span class="visually-hidden">comments</span>
        </button>
        <div class="share-wrap">
          <button type="button" class="post-btn" data-action="share" aria-expanded="false">${SHARE}<span>Share</span></button>
          <div class="share-pop" hidden>
            <label class="visually-hidden" for="share-${escapeHTML(id)}">Link to this post</label>
            <input id="share-${escapeHTML(id)}" class="form-control form-control-sm" readonly value="${escapeHTML(linkFor(id))}">
            <div class="d-flex align-items-center gap-2">
              <button type="button" class="btn btn-primary btn-pill btn-sm" data-action="copy">Copy link</button>
              <span class="share-msg small muted" aria-live="polite"></span>
            </div>
          </div>
        </div>
      </div>
      <p class="post-note small muted" aria-live="polite"></p>
      <div class="post-comments" hidden>
        <div class="comment-list small"></div>
        ${commentForm(id, null)}
      </div>
    </article>`;
  };

  const commentForm = (articleId, parentId) => {
    const key = parentId || "root";
    return `
        <form class="comment-form${parentId ? " comment-reply-form" : ""}" novalidate data-parent="${escapeHTML(parentId || "")}">
          <label class="visually-hidden" for="comment-${escapeHTML(articleId)}-${key}">${parentId ? "Write a reply" : "Write a comment"}</label>
          <textarea id="comment-${escapeHTML(articleId)}-${key}" class="form-control" rows="2" maxlength="${COMMENT_MAX}"
                    placeholder="${parentId ? "Write a reply…" : "Write a comment…"}"></textarea>
          <div class="d-flex justify-content-between align-items-center mt-2">
            <span class="small muted">Up to ${COMMENT_MAX} characters</span>
            <button type="submit" class="btn btn-primary btn-pill btn-sm">${parentId ? "Reply" : "Comment"}</button>
          </div>
          <div class="form-status small mt-2" role="status"></div>
        </form>`;
  };

  const paintLike = (card, p) => {
    const btn = card.querySelector('[data-action="like"]');
    btn.classList.toggle("is-active", p.liked);
    btn.setAttribute("aria-pressed", String(p.liked));
    btn.querySelector('[data-count="likes"]').textContent = p.likes;
  };

  const paintClock = (card, p) => {
    const btn = card.querySelector('[data-action="clock"]');
    btn.classList.toggle("is-clocked", p.clocked);
    btn.setAttribute("aria-pressed", String(p.clocked));
    btn.querySelector('[data-count="clocks"]').textContent = p.clocks;
  };

  const paintComments = (card, p) => {
    card.querySelector('[data-action="comments"] [data-count="comments"]').textContent = p.comments;
  };

  const note = (card, message) => {
    card.querySelector(".post-note").textContent = message;
  };

  /* ---------- Like ---------- */
  const toggleLike = async (card, id, btn) => {
    if (!user) return note(card, "Log in to like posts.");
    const p = posts.get(id);
    const was = p.liked;
    p.liked = !was;
    p.likes += was ? -1 : 1;
    paintLike(card, p);
    if (!was) animate(btn, "is-popping");

    const client = window.tcaClient;
    const req = was
      ? client.from("article_likes").delete().eq("article_id", id).eq("user_id", user.id)
      : client.from("article_likes").insert({ article_id: id, user_id: user.id });
    const { error } = await req;
    if (error) {
      console.error(error);
      p.liked = was;
      p.likes += was ? 1 : -1;
      paintLike(card, p);
      note(card, "Could not update your like. Please try again.");
    }
  };

  /* ---------- Clock it ---------- */
  const toggleClock = async (card, id, btn) => {
    if (!user) return note(card, "Log in to clock posts.");
    const p = posts.get(id);
    const was = p.clocked;
    p.clocked = !was;
    p.clocks += was ? -1 : 1;
    paintClock(card, p);
    if (!was) {
      animate(btn, "is-popping");
      animate(btn, "is-bursting");
    }

    const client = window.tcaClient;
    const req = was
      ? client.from("article_clocks").delete().eq("article_id", id).eq("user_id", user.id)
      : client.from("article_clocks").insert({ article_id: id, user_id: user.id });
    const { error } = await req;
    if (error) {
      console.error(error);
      p.clocked = was;
      p.clocks += was ? 1 : -1;
      paintClock(card, p);
      note(card, "Could not clock this post. Please try again.");
    }
  };

  /* ---------- Comments and replies ---------- */
  const commentItem = (c, isReply) => `
      <div class="comment${isReply ? " comment-reply" : ""}" data-comment-id="${escapeHTML(c.id)}">
        ${avatarHTML(c.author?.avatar_url, c.author?.username, "xs")}
        <div class="min-w-0 flex-grow-1">
          <strong>@${escapeHTML(c.author?.username || "user")}</strong>
          <span class="muted"> · ${escapeHTML(formatDate(c.created_at))}</span>
          <p class="mb-0 comment-body">${escapeHTML(c.body)}</p>
          ${user ? `<div class="comment-tools"><button type="button" data-action="reply" data-reply-to="${escapeHTML(c.id)}">Reply</button></div>` : ""}
        </div>
      </div>`;

  const loadComments = async (card, id) => {
    const list = card.querySelector(".comment-list");
    list.textContent = "Loading comments…";
    const { data, error } = await window.tcaClient
      .from("article_comments")
      .select("id, body, created_at, parent_id, author:profiles(username, avatar_url)")
      .eq("article_id", id)
      .order("created_at", { ascending: true })
      .limit(500);
    if (error) {
      console.error(error);
      list.textContent = "Comments could not be loaded.";
      return;
    }
    if (!data.length) {
      list.innerHTML = '<p class="muted mb-0">No comments yet. Start the conversation.</p>';
      return;
    }

    // Group replies under their parent comment. Replies to replies are kept one level deep.
    const topLevel = data.filter((c) => !c.parent_id);
    const repliesBy = new Map();
    data.filter((c) => c.parent_id).forEach((c) => {
      if (!repliesBy.has(c.parent_id)) repliesBy.set(c.parent_id, []);
      repliesBy.get(c.parent_id).push(c);
    });

    list.innerHTML = topLevel.map((c) => {
      const replies = repliesBy.get(c.id) || [];
      return `
        ${commentItem(c, false)}
        ${replies.length || user ? `
        <div class="comment-replies">
          ${replies.map((r) => commentItem(r, true)).join("")}
          <div class="reply-slot" data-reply-slot="${escapeHTML(c.id)}" hidden>${commentForm(id, c.id)}</div>
        </div>` : ""}`;
    }).join("");
  };

  const toggleComments = async (card, id, btn) => {
    const box = card.querySelector(".post-comments");
    const open = box.hidden;
    box.hidden = !open;
    btn.setAttribute("aria-expanded", String(open));
    if (open) await loadComments(card, id);
  };

  const openReply = (card, commentId) => {
    card.querySelectorAll(".reply-slot").forEach((el) => {
      el.hidden = el.dataset.replySlot !== commentId ? true : !el.hidden;
    });
    const slot = card.querySelector(`[data-reply-slot="${CSS.escape(commentId)}"]`);
    if (slot && !slot.hidden) slot.querySelector("textarea").focus();
  };

  const submitComment = async (form) => {
    const card = form.closest("[data-id]");
    const id = card.dataset.id;
    const status = form.querySelector(".form-status");
    const field = form.querySelector("textarea");
    const body = field.value.trim();
    const parentId = form.dataset.parent || null;

    if (!user) return (status.textContent = parentId ? "Log in to reply." : "Log in to comment.");
    if (!body) return (status.textContent = "Write something first.");
    if (body.length > COMMENT_MAX) return (status.textContent = `Keep comments to ${COMMENT_MAX} characters or fewer.`);

    status.textContent = "Posting…";
    const row = { article_id: id, user_id: user.id, body };
    if (parentId) row.parent_id = parentId;
    const { error } = await window.tcaClient.from("article_comments").insert(row);
    if (error) {
      console.error(error);
      status.textContent = "Could not post your comment. Please try again.";
      return;
    }
    field.value = "";
    status.textContent = "";
    const p = posts.get(id);
    p.comments += 1;
    paintComments(card, p);
    await loadComments(card, id);
  };

  /* ---------- Share ---------- */
  const toggleShare = (card, btn) => {
    const pop = card.querySelector(".share-pop");
    const open = pop.hidden;
    closeShares();
    pop.hidden = !open;
    btn.setAttribute("aria-expanded", String(open));
    if (open) card.querySelector(".share-pop input").select();
  };

  const closeShares = () => {
    feed.querySelectorAll(".share-pop").forEach((el) => { el.hidden = true; });
    feed.querySelectorAll('[data-action="share"]').forEach((el) => el.setAttribute("aria-expanded", "false"));
  };

  const copyLink = async (card) => {
    const input = card.querySelector(".share-pop input");
    const msg = card.querySelector(".share-msg");
    try {
      await navigator.clipboard.writeText(input.value);
      msg.textContent = "Link copied";
    } catch (_) {
      input.select();
      const ok = document.execCommand && document.execCommand("copy");
      msg.textContent = ok ? "Link copied" : "Press Ctrl+C to copy";
    }
  };

  /* ---------- Events ---------- */
  feed.addEventListener("click", (e) => {
    const btn = e.target.closest("[data-action]");
    if (!btn) return;
    const card = btn.closest("[data-id]");
    if (!card) return;
    const id = card.dataset.id;
    switch (btn.dataset.action) {
      case "like": return toggleLike(card, id, btn);
      case "clock": return toggleClock(card, id, btn);
      case "comments": return toggleComments(card, id, btn);
      case "share": return toggleShare(card, btn);
      case "copy": return copyLink(card);
      case "reply": return openReply(card, btn.dataset.replyTo);
    }
  });

  feed.addEventListener("submit", (e) => {
    const form = e.target.closest(".comment-form");
    if (!form) return;
    e.preventDefault();
    submitComment(form);
  });

  // Click outside a share popover closes it.
  document.addEventListener("click", (e) => {
    if (!e.target.closest(".share-wrap")) closeShares();
  });

  /* ---------- Init ---------- */
  const init = async () => {
    const client = window.tcaClient;
    if (client) {
      const { data: { session } } = await client.auth.getSession();
      user = session ? { id: session.user.id } : null;
    }
    await loadFeed();
  };

  document.addEventListener("tca:article-added", loadFeed);

  init();
})();
