# #90: The service worker must not serve stale app code after a deploy

Status: built · Last verified against: (merge commit, v44)

## The card

Parent: none · Relates to: #48 · From: the English kids deck work (ops-hub `work/reflex-kids-deck.md`)

**Story:** As a returning user, I want one reload after a deploy to run the new app, so fixes are not stuck behind the cache.

**Outcome:** A client holding a cached older app runs the new app **within one reload**; offline still opens the app.

**Acceptance criteria**
- [ ] Given a cached older app, when a new version is deployed and the page is reloaded **once**, then the new JS/CSS run (no second-load requirement).
- [ ] `ignoreSearch` no longer lets an older cached asset satisfy a `?v=`-bumped request.
- [ ] On `controllerchange`, the page applies the new app (a guarded reload or equivalent).
- [ ] Offline still opens the app from the cache.
- [ ] Where practical, a test; no new dependency; release version bumped.

**Out of scope:** the custom-domain cutover (#48); cross-device sync.

**Constraints:** keep the offline promise; do not serve stale app code; a reload loop must be impossible.

**Context:** `sw.js:95-117` is cache-first and matches with `cache.match(request, { ignoreSearch: true })`, so `js/app.js?v=43` is satisfied by the cached (older) `app.js` — the `?v=N` scheme is defeated (`sw.js:9` CACHE_NAME). The `controllerchange` handler (`js/app.js:944-962`) re-inits the store but never reloads, so the already-loaded old JS keeps running; the update only lands on a later full navigation. Reproduced (2026-12-22): a client with a stale app showed no media (no image, audio fell back to the keyword) while a fresh browser on the same origin was correct — the fix was shipped and 200 but the client never ran it.

**Verification**
- Command: `npm test` and `npm run test:browser -- --workers=1`.
- Test scope: build/service worker (`area/build`), visible across the app.
- Required tests: a unit/source assertion that the fetch strategy cannot serve a stale versioned asset; a browser spec that a cached older shell is replaced after one reload (block or drive the SW as the project's existing SW tests do).
- Proof in the merge commit: one line per criterion.

**Risk and rollback:** a reload loop or an offline break is the main risk; guard with a once-only reload and keep the offline fallback. Roll back the commit.

**Dependencies:** Blocked by: none · Relates to: #48, #87 · Blocks: none

**Definition of Done:** see `wiki/products/product-board.md` (Definitions) in the ops hub

**Audit log**
- 2026-12-22: OpenCode (deepseek-v4.1-flash) filed from the kids deck work (a shipped fix never reached the client).

## How it happens now

- `sw.js` `fetch` (95-117) is cache-first for every same-origin GET and matches with `{ ignoreSearch: true }` (103), so a request for `js/app.js?v=44` is satisfied by the cached `js/app.js` (or `…?v=43`). The `?v=` bump is defeated; only a hard cache miss reaches the network.
- `sw.js` install (60-77) precaches the **unversioned** `CORE` list, which is exactly why `ignoreSearch` was needed — the unversioned entry answered the versioned request.
- `js/app.js` `bindServiceWorker` (942-967) listens for `controllerchange`, toasts and re-runs `store.init()`, but never reloads; the already-parsed old module keeps running.
- The stale document is the root: `index.html` has no version query, so a cache-first navigation returns the old shell forever (the own comments claim "picked up on the next launch").

## Steps

1. `sw.js`: derive `VERSION` from `CACHE_NAME` (`reflex-v44` → `44`) and precache the versioned entry points (`./css/app.css?v=44`, `./js/app.js?v=44`) so the cache holds what `index.html` asks for (offline keeps working).
2. `sw.js`: **code and content are network-first** (`isNetworkFirst`: a navigation, a `script`/`style`/`worker` destination, or a `.js`/`.mjs`/`.css`/`.json`/`.webmanifest` path) so a deploy is picked up on the next load; the cache is the offline/error fallback. Everything else (images, audio, fonts, icons) is cache-first but matched on the **exact URL** (`cache.match(request)`, no `ignoreSearch`), so an older `?v=` entry can never answer a newer request. ES-module imports are unversioned, so this is what stops mixed-version code (and a broken module link) after a deploy.
3. `sw.js` `activate`: delete stale caches, `clients.claim()`, and — only when a **pre-fix** cache (`reflex-v<n>`, `n < FIXED_SW_VERSION = 44`) was present — navigate the controlled windows once (not awaited: the navigation is fetched only after activation, so awaiting it would deadlock). This lets a client running **pre-fix** code (whose old `controllerchange` handler never reloaded) pick up the new app without racing the app-side reload on v44+ updates. Generation bump stays (`self.skipWaiting()`).
4. `js/app.js` `bindServiceWorker`: on `controllerchange`, a first install refreshes live data only; an update reloads **once** (`refreshing` guard plus a 10s `sessionStorage` window). `hadController` is mutable so a first-install session can still reload on its next update.
5. Bump v43 → v44 (`index.html`, `js/app.js`, `sw.js`, `CACHE_NAME`, and the pin tests).

## Tests

| Criterion | Test |
|---|---|
| 1 (one reload runs the new app) | browser `tests/browser/sw-update.spec.mjs` "a poisoned shell and modules are replaced within one reload" (poisons the document, an unversioned ES module and a stale `?v=43` entry; one reload must run the real app); `sw.js` activate reloads pre-fix clients |
| 2 (`ignoreSearch` gone) | `tests/integration.test.mjs` "the fetch strategy cannot serve a stale versioned asset" (no `ignoreSearch`; exact `cache.match(request)`); browser `sw-update.spec.mjs` "a ?v-bumped static asset is not answered by an older cache entry" (poisons a `cacheFirst` asset under `?v=43`, requests `?v=44`) |
| 3 (controllerchange applies it) | `tests/integration.test.mjs` asserts `location.reload()` + the `refreshing` guard in `bindServiceWorker`; `sw.js` `client.navigate` on update |
| 4 (offline opens) | browser `sw-update.spec.mjs` "the app opens from the cache while offline" (`context.setOffline(true)`, reload); `sw.js` caches `./` / `./index.html` and the versioned entry points at install; `networkFirst` falls back to `cacheMatch` (exact, plus the document for a navigation) when the network fails or 5xxs |
| 5 (test, no dependency, version) | the above; `index.html`/`sw.js` pins bumped to v44; no `package.json` change |

- Command: `npm test` and `npm run test:browser -- --workers=1`.
- Fixture-free: the browser spec poisons the live SW cache with sentinels under the document and unversioned/`?v=43` code keys, then reloads once and asserts the real shell runs. Verified to fail against the pre-fix fetch handler (scripts cache-first) and pass with the fix.

## Constraints

Offline stays: install precaches the shell plus its versioned entry points, code falls back to the exact cached copy, and a navigation falls back to the cached document. A reload loop is impossible: the `activate` migration runs only for a pre-fix cache (once per legacy client) and never awaits its navigation, the reloaded page registers the already-current worker (no new `controllerchange`), and `refreshing` plus the 10s `sessionStorage` window guard the app-side reload. `networkFirst` passes the request's `redirect` mode and hands an `opaqueredirect` back untouched, so a redirected navigation is not cached or masked; it falls back to the cache only on a network failure or a 5xx, never on a 4xx.

## Open questions

- The dev-server fallback `app.get('*')` serves `index.html` for a missing asset; not a production concern (the Worker/Pages host 404s missing files).
