# Reflex agent rules

Reflex is a build-free static PWA: vanilla ES modules, no framework, no bundler, no build step. Board conventions live in the ops hub at `wiki/products/product-board.md`; this file holds only what is specific to this repo.

Read order: this file, then the card, then the linked spec.

- **Test command:** `npm test` (`node --test tests/*.test.mjs`). Lint: `npm run lint`.
- **Browser tests:** `npm install` then `npx playwright install chromium` once; run with `npm run test:browser` (Playwright, headless; serves the app with `node server.js` on port 4173). Specs live in `tests/browser/`, are tagged by area (`@ui`, `@build`), and take a screenshot on failure. Kept separate from `npm test`, which needs no browser.
- **Preview:** `npm install` once, then `npm run dev` (`node server.js`). Without it, `python3 -m http.server` in the repo root serves the static files.
- **Worker dev:** `npx wrangler d1 migrations apply reflex-sync --local` once, then `npx wrangler dev` serves the app and `/api/sync` from a local D1 binding.
- **Staging:** none. The app is served two ways: a Cloudflare Worker with static assets at `reflex.topearebi.workers.dev` (deployed by Workers Builds on push to `main`, `npx wrangler deploy`; config `wrangler.jsonc`, headers `_headers`, Worker `src/worker.js`), and GitHub Pages at `reflex.topearebi.com` (the rollback during the soak). A visible change to the app waits for Tope before the merge.
- **Cloud sync (optional, D1):** `#45` adds opt-in sync through the Worker, no GitHub token. A device holds a high-entropy sync key; the Worker (`GET`/`PUT /api/sync`) stores only its SHA-256 hash plus an opaque `exportData()` payload in the D1 `sync` table (`DB` binding, database `reflex-sync`). The local copy stays the source of truth; sync is off by default and skipped offline. The GitHub file sync (`js/github-sync.js`) is unchanged.
- **D1 setup (Tope):** `npx wrangler d1 create reflex-sync` with **EU jurisdiction** (fixed at creation), then paste the `database_id` into `wrangler.jsonc`; apply migrations with `npx wrangler d1 migrations apply reflex-sync --remote`. Needs the Cloudflare account.
- **Media fields (audio and image, R2):** `#46`/`#47` add local-first clips. A deck's `audio`-system field (`#46`) or `image`-system field (`#47`, rendering-only, `role: context`) holds an opaque media id; the bytes live in an IndexedDB blob store (`js/media-store.js`, the source of truth) and mirror to the `MEDIA` → `reflex-media` R2 bucket through `POST`/`GET /api/media/<id>` (auth = the device sync key, stored under `SHA-256(key)`). The audio controller plays a clip through its Web Audio tier (legacy `card.audio` URLs still play); an image shows above the prompt from a local blob URL. The allowlist is `audio/*` + `image/*` minus `image/svg+xml` (scriptable). The only CSP loosening is `blob:` in `media-src`/`img-src`.
- **R2 setup (Tope):** create `reflex-media` with **EU jurisdiction** (fixed at creation), then deploy. Local `npx wrangler dev` simulates the `MEDIA` binding with no extra step. Needs the Cloudflare account.
- **Release version:** the app, the service worker and the tests share one number (`css/app.css?v=N`, `js/app.js?v=N`, `sw.js?v=N`, `sw.js` `CACHE_NAME = "reflex-vN"`, and the tests that pin them). Bump them together with any asset change, or installed clients keep the cached files.
- **Production:** promoted by Tope only.
- **Areas:** `area/ui`, `area/drill`, `area/audio`, `area/data`, `area/build`, `area/docs`.
- **Board:** issues on GitHub project #3, native `#nn` IDs.
- **Pick up a card:** it must be in Ready (Next Up) with the Definition of Ready met. Create a worktree `<tool>/<issue>-<slug>`; move the card to In Progress.
- **Build:** tests first for bugs; one small reviewable change; no new dependencies without a card. Write the spec at `specs/<issue>-<slug>.md` when the card moves to In Progress.
- **Finish:** independent review from another model family, then `git merge --no-ff` into `main`, push, and delete the merged branch and worktree; no pull request. The merge commit names the card ID with one proof line per criterion; update the spec and `CHANGELOG.md` when behaviour changes; move the card to Verify.
- **Never:** commit secrets, edit another agent's audit-log line, change production directly, or move a card to Done.
- **High-risk areas (human review first):** none declared yet; name one here if a change touches data loss, auth or migrations.
