# The Coded Adventures

Community site for tech, business and ideas. Plain HTML, CSS and JavaScript with Bootstrap 5 and Supabase (free tier). Hosted on GitHub Pages.

## Structure

```
index.html        Home: welcome banner, hero, resources, latest posts
articles.html     All posts
profile.html      Your profile (posts and resources tabs, grid/list view); hidden when logged out
login.html        Log in with username or email
register.html     Create an account
css/style.css     Base tokens, layout, typography (light by default, dark via data-bs-theme)
css/features.css  Theme switch, modals, auth, plus menu, default avatars
css/social.css    Posts, likes, "clock it", comments, resource cards, profile tabs
js/config.js      Supabase URL and public anon key (never put the service_role key here)
js/backend.js     Creates the Supabase client
js/main.js        Theme switch, shared helpers (window.TCA), footer year
js/ui.js          Shared modals, toast, three-dot menu (window.TCAUI)
js/auth.js        Register, log in, log out, header, one-time welcome banner
js/compose.js     Publish a post (attachments upload to storage)
js/posts.js       Feed, likes, clock it, comments and replies, share, edit, delete (window.TCAPosts)
js/resources.js   Resource cards, details popup, add/edit/delete (window.TCAResources)
js/profile.js     Profile page: header, posts, resources, edit picture and bio
assets/           Logos and default avatars
supabase/         SQL: schema.sql (full schema), 002 and 003 (incremental, already applied)
```

## Setup

1. Create a Supabase project and run `supabase/schema.sql` in the SQL editor. For an existing project, run the files in order (002, 003) instead.
2. Put the project URL and anon key in `js/config.js`.
3. In Supabase Auth settings, set the Site URL to your GitHub Pages address.
4. Push to GitHub and enable Pages (Settings → Pages → Deploy from branch `main`, folder `/`).

## Rules

- Anyone can read posts and resources.
- Only logged-in users can publish, and posts show their username as author.
- Only authors can edit or delete their own posts and resources (three-dot menu).
- Usernames are unique, 3–20 characters: letters, numbers or underscores.
- Resources: type (fixed list or Other), tags from a fixed list (cards show the first two), title up to 100 characters, description up to 500, required https link.
- Posts: title up to 200 characters, content up to 2000, optional attachments.
- Bios: up to 160 characters.
