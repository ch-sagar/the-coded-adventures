# The Coded Adventure (TCA) — Website

A low-maintenance, minimal site built with HTML, CSS, JavaScript and Bootstrap 5.
No build step, no framework, no server. Dark and light mode included.

## Structure

```
tca-website/
├── index.html          # home: hero, resources, articles (+ add button), community
├── register.html       # registration page
├── login.html          # log-in page
├── css/style.css       # black-and-white design tokens for light/dark + styling
├── css/features.css    # theme switch, add-article button and modal, auth pages
├── js/main.js          # theme switch + renders content from JSON (every page)
├── js/compose.js       # add-article form: validation, counters, attachments
├── js/auth.js          # register/log-in forms and header state (placeholder, see below)
├── data/content.json   # ← edit this to add resources and articles
└── assets/
    ├── logo-icon.png       # laptop icon (hero, footer, favicon); transparent PNG
    └── logo-mountain.png   # mountain mark (header); transparent PNG
```

## Adding content

Open `data/content.json` and add an entry to `resources` or `articles`.

```json
{
  "title": "Your title",
  "description": "One or two sentences.",
  "type": "Guide",
  "url": "https://..."
}
```

Articles use `title`, `excerpt`, `date` (YYYY-MM-DD) and `url`.
Save, commit, and the site updates. Nothing else to touch.

## Run locally

The site loads `data/content.json` with `fetch`, so open it through a local server
(opening `index.html` directly from the file system blocks that request):

```bash
cd tca-website
python -m http.server 8000
# then visit http://localhost:8000
```

## Deploy (free, about five minutes)

**GitHub Pages**
1. Create a public repo, e.g. `tca-website`, and push these files to the `main` branch.
2. Repo → Settings → Pages → Build and deployment → Source: *Deploy from a branch* → `main` / `/ (root)`.
3. The site appears at `https://<your-username>.github.io/tca-website/`.

**Netlify or Cloudflare Pages**
Drag the folder onto the dashboard, or connect the repo. No build command, publish directory `/`.

## Customising

- **Colours:** the primary theme is black and white. Edit the `--tca-*` tokens at the top of `css/style.css`. Pastel tokens (`--tca-pastel-*`) are reserved for article accents later.
- **Logos:** dark mode inverts the logo images with a CSS filter, so they stay legible. Keep the source files black on white.
- **Header:** the mountain mark sits beside the brand name, set horizontally in uppercase.
- **Name:** the site uses "The Coded Adventures". "TCA" is not used as a logo or acronym anywhere on the site.
- **Fonts:** Inter and Space Grotesk are loaded from Google Fonts in `index.html`.
- **Brand links:** update the YouTube and Instagram URLs in `index.html` if they change.

## Accounts and article submissions (placeholders)

A static site has no server, so this version has no real accounts:

- **Register / log in** keep the name and email in the visitor's browser. Passwords are not stored or checked.
- **Add article (+ button)** saves the article in the visitor's browser and lists it on the home page. Attached files are listed by name but not uploaded.

Both are placeholders. In `js/auth.js` the functions marked `ADAPTER` are the only places to change when a real backend is connected (for example Supabase or Firebase Auth). Article saving in `js/compose.js` needs the same treatment.

## Roadmap

- **Now:** curated resources and articles from `content.json`.
- **Next:** a separate `articles/` page per post, with a short markdown-to-HTML step if the volume grows.
- **Later:** community submissions. This needs a backend or a hosted service (for example Supabase or Firebase) for accounts and moderation. The static front end here will not need a rewrite; only the data source changes.
