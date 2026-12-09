# Luke van Zyl — lukevz.com

The third version of the site: one sheet of generated paper, set in a single
hand-drawn face, that opens into Writing, Photos, Career and Resources, with
Bookshelf, Gear, App stack and Places under the dog-eared corner. Static HTML,
CSS and three deferred scripts; no framework, no build step. `CLAUDE.md` is the
full description of how it works.

## Run it

```bash
npm install
npm run dev      # http://localhost:3000 — static server + the api/ routes the site uses
```

Optional keys go in `.env.local` (gitignored): `GEMINI_API_KEY` for the chat
backend and the vault index, `CHAT_INSIGHTS_KEY` for pulling production chat
logs, and `MAPBOX_PUBLIC_TOKEN` / `GOOGLE_MY_MAPS_ID` for Places. The site
renders without them.

## Audit chat logs

Visitor questions, bot replies, offline fallback messages, and KB gaps are
stored in Vercel KV and served by `/api/chat-insights`. To pull and audit them
locally:

1. Copy `CHAT_INSIGHTS_KEY` from Vercel Project Settings → Environment Variables
   into `.env.local` (gitignored):

   ```bash
   CHAT_INSIGHTS_KEY=your-secret-here
   ```

2. Run the audit exporter whenever you want an updated spreadsheet or JSON dump:

   ```bash
   npm run chat-audit
   ```

   This writes `logs/chat-audit.csv` (spreadsheet) and `logs/chat-audit.json`
   (structured log + open KB gaps). Both live in `logs/` (gitignored) and merge
   incrementally with earlier local runs so history past KV's 1,000-entry cap
   is preserved. Pass `--fresh` to rebuild from the current KV snapshot or
   `--limit=N` to cap how many records are fetched.

## Where things are

- `index.html`, `styles.css`, `intro.css`, `photos.css`, `more.css`, `career.css`
- `js/paper.js` (sections and routing), `js/photos.js`, `js/more.js`
- `content/` — writing, photos, the folio's JSON, and the second-brain vault
- `api/` — Vercel functions: content listing, Mapbox token, Places, chat
- `build/` — the dev server, the vault indexer (`npm run index`), the KB-gap
  check (`npm run gaps`), the chat audit exporter (`npm run chat-audit`), and
  one-off asset scripts (covers, collections, resource images)

## Deploy

Vercel project `lukevz`, served from the repo root with no build command.

## Earlier versions

Each is its own repo and Vercel project, archived but runnable:

- **v1** — the Lumos / Bear-notes garden: [`Lukevz/digital-garden-v1`](https://github.com/Lukevz/digital-garden-v1),
  https://v1.lukevz.com (`/v1` here redirects to it). Tag `v1-final` in this repo
  is the last commit that still had it under `v1/`.
- **v2** — the starfield / worlds site with the chat dock: [`Lukevz/digital-garden-v2`](https://github.com/Lukevz/digital-garden-v2),
  https://v2.lukevz.com. Tag `v2-final` (`8bda88c`) is its last commit here.
