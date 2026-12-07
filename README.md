# The Coded Adventures: website

Minimal, black-and-white site built with HTML, CSS, JavaScript, Bootstrap 5 and Supabase (free tier).
No build step. Hosted on GitHub Pages.

- Anyone can read articles and resources.
- Users register with a username, log in, and publish articles with that username as author.
- Dark / light switch in the header.

## Structure

```
index.html            home: hero, resources, articles, + button, community
register.html         create account (username, email, password)
login.html            log in
css/style.css         black-and-white design tokens, light and dark
css/features.css      switch, add-article button, modals, auth pages
js/config.js          ← paste your Supabase URL and anon key here
js/backend.js         creates the Supabase client
js/auth.js            register, log in, log out, header state
js/compose.js         publish form (logged-in only)
js/profile.js        your articles: edit, delete, profile details
js/main.js            theme, resources, article list and read popup
data/content.json     resources (edit to add or change)
supabase/schema.sql   database tables, security rules and file storage
assets/               logos
```

## One-time setup

### 1. Create the Supabase project
1. Sign up at supabase.com and create a new project (the free plan is enough).
2. Wait for it to finish provisioning.

### 2. Create the database
1. In the Supabase dashboard, open **SQL Editor → New query**.
2. Paste the whole of `supabase/schema.sql` and click **Run**.

This creates the `profiles` and `articles` tables, the security rules (who can read and write what), and a public `attachments` storage bucket.

### 3. Connect the site
1. Go to **Project Settings → API**.
2. Copy the **Project URL** and the **anon public** key (never the `service_role` key).
3. Paste them into `js/config.js`:

```js
window.TCA_SUPABASE = {
  url: "https://abcdxyz.supabase.co",
  anonKey: "eyJhbGciOi..."
};
```

### 4. Configure sign-up and redirects
1. **Authentication → URL Configuration**: set **Site URL** to `https://ch-sagar.github.io/the-coded-adventures/`.
2. Under **Authentication → Providers → Email**, leave email confirmation on. New users then confirm by email before logging in (recommended). To skip this while testing, turn it off.

### 5. Deploy
Commit and push. GitHub Pages serves the updated site automatically.

## How it works

| Action | Who | Where it's enforced |
|---|---|---|
| Read articles and resources | Everyone | `articles are public` policy |
| Register and log in | Everyone | Supabase Auth (passwords are handled and hashed by Supabase, never by this site) |
| Publish an article | Logged-in users only | `logged-in users publish as themselves` policy: the author must be the logged-in user, and the username must match their profile |
| Attach files | Logged-in users only | Storage policy: uploads go only into the user's own folder |

Security rules live in the database, not the browser, so they hold even if someone edits the front-end code.

## Limits on the free tier
- The database is small (about 0.5 GB) and file storage is limited (about 1 GB). Check the current numbers on Supabase's pricing page.
- A free project pauses after a period without activity. Open the dashboard and resume it if needed.
- Attachments are capped at 5 files and 10 MB each (set in `js/compose.js`).

## Local preview
The site loads `js/config.js`, Supabase and data files, so open it through a local server:

```bash
python -m http.server 8000
# visit http://localhost:8000
```

## Customising
- **Colours:** the `--tca-*` tokens at the top of `css/style.css`. Pastel tokens (`--tca-pastel-*`) are reserved for article accents later.
- **Logos:** dark mode inverts the logo images with a CSS filter. Keep the source files black on white.
- **Resources:** edit `data/content.json`.
- **Article length:** change `TITLE_MAX` and `CONTENT_MAX` in `js/compose.js` and the matching `check` constraints in `supabase/schema.sql`.

## Roadmap
- Edit and delete your own articles.
- Full-page article view with a shareable link.
- Moderation tools for the site owner.
- Pastel accents for article categories.
