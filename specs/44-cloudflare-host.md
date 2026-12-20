# #44: Card model v2 slice 5 — host on Cloudflare Workers (static assets)

Status: built · Last verified against: (pending merge)

Approved as recommended: host `reflex.topearebi.workers.dev` (no DNS change), Workers Builds on `main`, root assets + `.assetsignore`, no HSTS preload, strict CSP after the inline cleanup. Tope connects Workers Builds for the first deploy; local verification is `npx wrangler dev`.

## As built

- `wrangler.jsonc` (static assets, `not_found_handling: "404-page"`, no `main`), `.assetsignore` (every non-app path), `_headers` (strict CSP, HSTS without preload, nosniff, referrer, permissions), `404.html`.
- `index.html`: the inline service-worker script is removed (`js/app.js` `bindServiceWorker` is the only registration); the five inline `style="…"` attributes are replaced by classes (`.action-row--spaced`, `.action-row--spaced-lg`, `.field--spaced`, `.field--grow-2`, `.field--grow-1-2`). The `flex` ones were inert in the `.field-row` grid, so the layout is unchanged.
- `package.json`: `wrangler` devDependency and an `npm run deploy` script. A `.gitignore` was added (`node_modules/`, `.wrangler/`, `.dev.vars`, `.env`, `package-lock.json`); the repo had none.
- `npx wrangler dev` smoke (checked): `/`, `/js/app.js`, `/data/manifest.json`, `/sw.js` return 200; `/specs/…`, `/.env.example`, `/AGENTS.md`, an unknown path return 404 (the last serves `404.html`); the response carries the CSP/HSTS/nosniff/referrer/permissions headers. A Playwright pass on the Worker origin: 6 decks load, the service worker registers, a drill completes, no CSP violations and no console errors.
- Release v16 (`index.html`, `js/app.js` registration, `sw.js` `CACHE_NAME`, the pinning tests). `AGENTS.md` records the host and the deploy.

## Findings

- The `_headers` file is parsed by Wrangler and not served as an asset; left out of `.assetsignore` on purpose.
- `wrangler deploy` and the Workers Builds connection need the Cloudflare account: a Tope step. Local verification is `wrangler dev`; the deployed check is a `curl -I` and Playwright pass after the first deploy.
- `/404.html` returns a 307 redirect in `wrangler dev` (html handling); the 404 path serves the page correctly.

## The card             (copied from the issue by hand; never edit the copy here — change the card, then recopy)

Parent: #38 (epic) · Spec: `specs/typed-card-fields.md` §5 (the locked brief) plus a per-card spec written on pickup
Ships with: follows the four model slices (#40–#43, v15). First of the platform phase (slices 5–7).

**Story:** As the operator, I want Reflex served from a Cloudflare Worker with static assets and a strict security policy, so the app has a modern host and a CSP/HSTS baseline before any server-side feature, without changing the app's offline-first behaviour.

**Outcome:** `reflex.topearebi.workers.dev` serves the app as a build-free static Worker (no Worker script, no per-request Worker billing), with a strict CSP, HSTS and the other security headers. The inline script and inline styles that block a strict CSP are gone. Deploys run from Workers Builds on `main`. GitHub Pages stays at `reflex.topearebi.com` during the soak.

**Acceptance criteria**
- [ ] `wrangler.jsonc` configures a static Worker (`assets.directory`, `not_found_handling: "404-page"`, `compatibility_date`), with no `main` script.
- [ ] `.assetsignore` excludes every non-app path (`tests/`, `specs/`, `docs/`, `server.js`, `node_modules`, `.git`, `.env*`, `.impeccable`, `.aistudio`, `metadata.json`, `package*.json`, `wrangler.jsonc`, `AGENTS.md`, `CLAUDE.md`, `README.md`, `PRODUCT.md`, `DESIGN_NOTES.md`, `CHANGELOG.md`, `theme.config.json`, `themes.lock.json`, `CNAME`); a `wrangler dev` smoke test returns 200 for the app and 404 for each private path.
- [ ] `_headers` sets `Content-Security-Policy` (`default-src 'self'`, `script-src 'self'`, `style-src 'self'`, `img-src 'self' data:`, `media-src 'self' data:`, `font-src 'self'`, `connect-src 'self' https://api.github.com`, `manifest-src 'self'`, `worker-src 'self'`, `object-src 'none'`, `base-uri 'none'`, `frame-ancestors 'none'`, `form-action 'none'`), `Strict-Transport-Security` (`max-age=31536000; includeSubDomains`, no `preload`), `X-Content-Type-Options: nosniff`, `Referrer-Policy: strict-origin-when-cross-origin` and a `Permissions-Policy`; verified by response headers.
- [ ] The inline service-worker `<script>` in `index.html` is removed; `js/app.js` is the only registration; no inline script remains.
- [ ] The five inline `style="…"` attributes in `index.html` are replaced by classes; the layout is unchanged (Playwright).
- [ ] A `404.html` is served for an unknown path.
- [ ] `npm test` and `npm run lint` pass; a `wrangler dev` smoke test passes; a Playwright pass on the Worker origin shows the app loads, the service worker registers, the decks load, a drill completes and there are no CSP violations in the console.
- [ ] Deploy is documented as Workers Builds on `main` running `npx wrangler deploy` (the first Cloudflare connection is a Tope dashboard step); the release is v16 (`index.html`, `js/app.js` registration, `sw.js` `CACHE_NAME`, the pinning tests).
- [ ] The repo `AGENTS.md` and the hub note the host; GitHub Pages stays at `reflex.topearebi.com` as the rollback during the soak.

**Out of scope:** the custom-domain cutover (a later card: delegate the `reflex` subdomain zone to Cloudflare and move DNS); D1 cloud sync (phase 2); R2 media fields (phase 3); accounts, privacy policy and analytics.
**Constraints:** build-free; no framework; the app stays an offline-first PWA and works from cache with no network; no secrets in the Worker (none exist); static asset requests stay free (no `main` script).
**Decisions already made (Tope, 2026-12-20):** host is the `*.workers.dev` URL `reflex.topearebi.workers.dev` (no DNS change now); deploy via Workers Builds on `main`; repo root as the assets directory with `.assetsignore`; no HSTS `preload`; strict `style-src 'self'` after refactoring the inline styles.
**Context:** brief §5 (Cloud layer); current host is GitHub Pages (`CNAME` → `topearebi.github.io`); the `topearebi.com` zone is at Porkbun; `index.html:506` holds the inline script; `js/app.js:130`/`:581` register the service worker.

**Verification**
- Command: `npm test`, `npm run lint`, plus `npx wrangler dev` and a Playwright pass against it.
- Test scope: a host and header change with a visible surface → unit/static tests plus the browser pass.
- Required tests: one per criterion.
- Proof in the merge commit: one line per criterion.

**Risk and rollback:** the app moves to a new origin, so installed clients on `reflex.topearebi.com` (Pages) start fresh on `workers.dev`; that is expected and the Pages site stays as the rollback. No user data is at stake (same-origin Pages unchanged). Revert the merge commit and delete the Worker to undo.

**Dependencies:** Blocked by: none · Blocks: the custom-domain cutover card, and phases 2–3

**Definition of Done:** see `wiki/products/product-board.md` (Definitions) in the ops hub.

**Audit log**
- 2026-12-20: OpenCode (deepseek-v4.1-flash) filed this slice from the locked brief and Tope's host/deploy decisions; spec to be written on pickup.

## How it happens now

- **GitHub Pages serves the app.** `CNAME` = `reflex.topearebi.com`; DNS is a CNAME to `topearebi.github.io`; the response carries `server: GitHub.com`. A push to `main` deploys Pages.
- **No Worker config.** There is no `wrangler.jsonc`, `.assetsignore`, `_headers`, `404.html` or Worker; `wrangler` is not installed.
- **An inline script blocks a strict CSP.** `index.html:506-510` registers the service worker inline; `js/app.js` already does the same in `bindServiceWorker()` (`:130`, `:581-585`), so the inline copy is redundant.
- **Inline styles block `style-src 'self'`.** Five `style="…"` attributes in `index.html` (lines 307, 387, 410, 414, 451). No `setAttribute("style")`/`innerHTML`/`<style>` injection anywhere in `js/` or `vendor/ui-themes`.
- **External requests:** only `https://api.github.com` (opt-in sync, `js/github-sync.js`). Themes use `data:` URIs; fonts are self-hosted.
- **The app is build-free and path-relative.** All asset references and the service worker `CORE` list use `./…`, so a root-served Worker keeps every path identical.

## Design

### 1. Worker config (`wrangler.jsonc`)

```jsonc
{
  "$schema": "node_modules/wrangler/config-schema.json",
  "name": "reflex",
  "compatibility_date": "2026-12-20",
  "assets": { "directory": "./", "not_found_handling": "404-page" }
}
```
No `main` script: static requests are served without invoking Worker code (free, and no per-request billing). `wrangler` is added as a devDependency and an `npm run deploy` script (`wrangler deploy`) is added.

### 2. `.assetsignore` (repo root, gitignore syntax)

Everything that is not the app:
```
.git
.wrangler
node_modules
.env*
.impeccable
.aistudio
metadata.json
tests
specs
docs
server.js
package.json
package-lock.json
wrangler.jsonc
AGENTS.md
CLAUDE.md
README.md
PRODUCT.md
DESIGN_NOTES.md
CHANGELOG.md
theme.config.json
themes.lock.json
CNAME
```
`_headers` and `.assetsignore` are control files Wrangler parses; they are not served. `404.html` is served for a miss (`not_found_handling: "404-page"`).

### 3. `_headers`

```
/*
  Content-Security-Policy: default-src 'self'; script-src 'self'; style-src 'self'; img-src 'self' data:; media-src 'self' data:; font-src 'self'; connect-src 'self' https://api.github.com; manifest-src 'self'; worker-src 'self'; object-src 'none'; base-uri 'none'; frame-ancestors 'none'; form-action 'none'
  Strict-Transport-Security: max-age=31536000; includeSubDomains
  X-Content-Type-Options: nosniff
  Referrer-Policy: strict-origin-when-cross-origin
  Permissions-Policy: camera=(), microphone=(), geolocation=(), payment=()
```
A strict CSP is possible only after the inline script and the five inline styles are gone (steps 4–5). The policy is checked in a real browser (Playwright) for CSP violations.

### 4. Remove the inline script

Delete `index.html:506-510`. `js/app.js`'s `bindServiceWorker()` is the only registration (and it is versioned `?v=N`).

### 5. Refactor the inline styles

Replace the five `style="…"` attributes with classes (e.g. `.field--grow-2`, `.field--grow-1-2`, `.action-row--spaced`, `.field--spaced`), added to `css/app.css`. Visually identical; checked in Playwright.

### 6. `404.html`

A minimal page in the app's style, linking home.

### 7. Deploy and release

- Workers Builds: a Cloudflare project connected to `topearebi/reflex`, build command `npx wrangler deploy`, deploys on push to `main`. The first connection is a Tope dashboard step (needs the Cloudflare account); documented in the repo `AGENTS.md`.
- Release v16: `index.html` (`css/app.css?v=16`, `js/app.js?v=16`, `sw.js?v=16`), `js/app.js` registration, `sw.js` `CACHE_NAME = "reflex-v16"`, and the pinning tests.
- GitHub Pages stays at `reflex.topearebi.com` during the soak (rollback). The custom-domain cutover is a later card.

## Steps

1. Add `wrangler.jsonc`, `.assetsignore`, `_headers`, `404.html`.
2. Remove the inline script from `index.html`; add the classes for the five inline styles and update `css/app.css`.
3. Add `wrangler` devDependency and an `npm run deploy` script; bump the release to v16.
4. Add a static test asserting the config, `.assetsignore` coverage, the `_headers` policy and the absence of inline script/style in `index.html`.
5. Run `npx wrangler dev`, then a Playwright pass against it.
6. Document the host and deploy in the repo `AGENTS.md`; merge, then Tope connects Workers Builds.

## Tests                (one per criterion)

- **Config:** `wrangler.jsonc` parses, has `assets.directory` and `not_found_handling`, no `main`.
- **Ignore coverage:** every listed private path is in `.assetsignore`; the app paths are not.
- **Headers:** `_headers` names the CSP directives, HSTS, nosniff, referrer and permissions policies; the CSP has no `'unsafe-inline'`.
- **No inline script/style:** `index.html` has no `<script>` without `src` and no `style="`.
- **404:** `wrangler dev` returns `404.html` for an unknown path.
- **Smoke:** `wrangler dev` serves `/`, `js/app.js`, `data/manifest.json`, `sw.js`, and 404s the private paths.
- **Browser:** Playwright on the Worker origin: app loads, service worker registers, decks load, a drill completes, no CSP violations.
- **Release:** the v16 pins (`index.html`, `js/app.js`, `sw.js`, tests) match.
- **Behaviour preserved:** `npm test` and `npm run lint` pass.

## Constraints          (only those not in AGENTS.md)

- Build-free, no framework. `wrangler` is a devDependency only. No `main` Worker script, so static requests stay free. No secrets in the Worker.

## Open questions

1. **First deploy.** I can build and verify locally with `npx wrangler dev`, but `wrangler deploy` and connecting Workers Builds need the Cloudflare account. Proposed: Tope connects the project (or provides a scoped API token) so the first deploy lands; confirm which.
2. **`_headers` scope.** The CSP applies to the whole origin (`/*`). Confirm no other path needs a looser policy (none known).
3. **`_headers` vs `.assetsignore`.** Per the binding docs, `_headers` is parsed and not served; it is left out of `.assetsignore`. Confirm during the `wrangler dev` smoke test that it is applied and not served.
