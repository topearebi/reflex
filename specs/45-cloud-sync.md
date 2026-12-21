# #45: Card model v2 slice 6 — optional D1 cloud sync

Status: built · Last verified against: (pending merge)

**Approved by Tope (2026-12-21):** identity **A — anonymous device-key**; build now; **Tope runs the Cloudflare account steps** (D1 create in EU, remote migrations, deploy) while the agent builds and verifies locally with `wrangler dev` and a local D1 binding.

## As built (2026-12-21, branch `opencode/45-cloud-sync`)

- `src/worker.js` (`handleSync`, `keyFromRequest`, `hashKey`), `migrations/0001_sync.sql`, `wrangler.jsonc` (`main`, `assets.binding`, `run_worker_first: ["/api/*"]`, `d1_databases` → `DB`/`reflex-sync`, placeholder `database_id`), `.assetsignore` (`src`, `migrations`).
- `js/cloud-sync.js` (device key, pull/merge/push, 409 retry), wired into `js/app.js`; new Cloud Sync tab in `index.html`; one CSS rule. Release **v17** (`index.html`, `js/app.js`, `sw.js` incl. `./js/cloud-sync.js` in `CORE`, pinning tests).
- `npm test` 191 pass; `npm run lint` clean.
- `wrangler dev` smoke (local D1): app paths 200, private paths 404 (`/src/worker.js`, `/migrations/…`, `/specs/…`); `GET /api/sync` no key 400, unknown key 404, `PUT` baseRev 0 → rev 1, `GET` round-trips, stale `baseRev` 409, bad JSON 400, `/api/other` 404.
- Playwright on the Worker origin: 6 decks, service worker registers, Cloud Sync tab opens, Enable generates a key and syncs, **no console errors**. Two-context proof: device A pushes a custom deck + progress, device B adopts the key and receives both.
- Remaining: Tope creates the EU D1 and pastes `database_id`; remote migration + deploy; independent review.

## The card             (copied from the issue; never edited here — change the card, then recopy)

Parent: #38 (epic) · Spec: `specs/typed-card-fields.md` §5 (the locked brief) plus a per-card spec written on pickup
Ships with: follows slice 5 (#44, v16, host live at `reflex.topearebi.workers.dev`). Second of the platform phase (slices 5–7).

**Story:** As the operator, I want optional cloud sync that keeps my decks and progress in step across my devices through the Reflex Worker, so I can move between devices without wiring a per-device GitHub token, while the app still works fully offline from its local copy.

**Outcome:** The Reflex Worker gains a D1-backed `GET`/`PUT /api/sync` endpoint. A device opts in, gets a sync key, and syncs decks + progress with a last-write-wins merge (reusing `exportData`/`mergeData`). Local storage stays the source of truth: sync is optional, never required to use the app, and skipped cleanly offline. The GitHub file sync stays as an option; it is no longer the only path. D1 is created in the EU jurisdiction.

**Acceptance criteria**
- [ ] `wrangler.jsonc` adds a `main` Worker script and a `d1_databases` binding (binding `DB`, database `reflex-sync`), keeping the static `assets` config; app paths still serve as static assets and `GET`/`PUT /api/sync` reach the Worker script.
- [ ] A D1 migration creates a `sync` table (primary key = a hash of the sync key; revision; payload; `updated_at`); `wrangler d1 migrations apply` runs it.
- [ ] `GET /api/sync` returns the caller's `{ rev, payload }`, or 404 for an unknown key; `PUT /api/sync` stores a payload with compare-and-swap on the revision (409 on a stale `baseRev`); a cap on payload size and non-JSON or oversized bodies are rejected 4xx.
- [ ] The Worker stores only a SHA-256 hash of the sync key, never the raw key; no key or payload is logged.
- [ ] A client module (`js/cloud-sync.js`) enables sync from Settings, generates and stores a sync key locally, and syncs by pulling the remote payload, merging into local via `mergeData`, then pushing via `exportData` (on a conflict: pull, merge, retry). The local state is never replaced, only merged.
- [ ] Sync is optional and offline-safe: with sync off, or with no network, the app loads and drills with no cloud call; `js/github-sync.js` still works unchanged.
- [ ] `npm test` and `npm run lint` pass; a `wrangler dev` smoke test (local D1 binding) shows `GET` 404 on a fresh key, `PUT` then `GET` round-trips, and a stale `baseRev` 409s; a Playwright pass shows the app loads, the Settings panel renders, and there are no console or CSP errors.
- [ ] The sync-identity decision (anonymous device-key vs optional accounts) is recorded; the CSP `connect-src 'self'` covers the same-origin `/api/sync` with no loosening; the release is v17.
- [ ] Repo `AGENTS.md`, the spec and the hub record the D1 binding, the sync design and the Cloudflare steps Tope runs.

**Out of scope:** slice 7 (R2 media fields); accounts, sign-in, email, password reset, account deletion and a full privacy policy beyond the minimal notice the chosen identity needs; the custom-domain cutover; replacing the GitHub export path.
**Constraints:** build-free, no framework; the app stays offline-first and works from cache with no network; no secrets committed; static asset requests stay free (the Worker script runs only for `/api/*`); D1 EU jurisdiction is fixed at creation.
**Decisions already made (Tope, 2026-12-20):** the cloud layer is optional and local-first; D1/R2 jurisdiction is EU at creation; no data migration (app unreleased).
**Open decision (put to Tope):** sync identity — anonymous device-key (recommended) vs optional accounts. Recommendation and trade-offs are in the spec.
**Context:** brief §5; slice-5 spec `specs/44-cloudflare-host.md`; `js/state.js` already holds `exportData`/`mergeData`; `js/github-sync.js` is the existing token-based sync pattern.

**Verification**
- Command: `npm test`, `npm run lint`, `npx wrangler dev` (with `wrangler d1 migrations apply DB --local`), and a Playwright pass.
- Test scope: shared sync/storage code with a visible Settings surface → unit/static tests plus the browser pass.
- Required tests: one per criterion.
- Proof in the merge commit: one line per criterion.

**Risk and rollback:** a public write endpoint keyed by a secret the client holds; mitigate with an unguessable key, size caps and same-origin-only use. No local data is at risk (sync merges, never replaces). Cloud sync is opt-in and off by default. Revert the merge commit and delete the D1 database to undo; local offline use is unaffected.
**Dependencies:** Blocked by: none · Blocks: slice 7 (R2 media) · Needs the Cloudflare account for D1 creation and the Worker deploy (a Tope step).

**Definition of Done:** see `wiki/products/product-board.md` (Definitions) in the ops hub.

**Audit log**
- 2026-12-21: OpenCode (deepseek-v4.1-flash) filed this slice from the locked brief and slice 5's host; spec to be written on pickup.
- 2026-12-21: OpenCode wrote this spec, moved the card to In Progress and created the worktree `opencode/45-cloud-sync`; awaiting Tope's approval before building. Open: the sync-identity decision (below) and the Cloudflare-account steps (D1 creation, deploy).

## How it happens now

- **The app is a static Worker with no server code.** `wrangler.jsonc` has `assets.directory: "./"`, `not_found_handling: "404-page"` and **no `main`**; every request is served as a static asset. `_headers` sets `connect-src 'self' https://api.github.com`.
- **Two copies of state exist already: local storage and a GitHub file.** `Store.exportData()` (`js/state.js:859-873`) builds a `{ app, schema: 3, customDecks, extraCards, deletedDecks, progress, prefs }` payload; `Store.mergeData()` (`:880-942`) merges a payload into local state without deleting local cards, with newest-wins progress and per-deck prefs (adopt on first sync).
- **The only sync today needs a per-user GitHub token.** `js/github-sync.js` reads `reflex_github_sync_cfg_v1` (token, repo, filePath), pulls `reflex-data.json` via the GitHub Contents API, merges, then pushes the merged `exportData()`. The token is stored in `localStorage` and entered in Settings → GitHub Sync (`index.html:325-357`; `js/app.js:1104-1112`, `:1245-1305`). The service worker ignores cross-origin requests (`sw.js:96`), so GitHub API traffic never hits the cache.
- **Settings has four tabs.** Decks, Local Backup, GitHub Sync, Options (`index.html:241-243`; `js/app.js:1080-1098`).
- **The release number is pinned in five places.** `index.html` (`css/app.css?v=16`, `js/app.js?v=16`), `js/app.js:585` (`register("./sw.js?v=16")`), `sw.js:9` (`CACHE_NAME = "reflex-v16"`), and `tests/integration.test.mjs:111-168` + `tests/theme.test.mjs:35`.
- **The Worker assets are the repo root minus `.assetsignore`.** The worker script and migrations do not exist yet and are not ignored.
- **`Store` is an `EventTarget`** and dispatches `deck-changed`, `stats-changed`, `save-failed`, etc.; the app re-renders on those events (`js/app.js`), which a sync can reuse. `store.init()` runs at launch (`js/app.js:122-135`).

## Design

### 0. Sync identity — the decision (recommendation: anonymous device-key)

| | **A. Anonymous device-key (recommended)** | **B. Optional accounts** |
|---|---|---|
| What the user has | a high-entropy sync key (a "sync code"), generated on the device, copyable to another device | email + password (or magic link), then the data is tied to the account |
| Server stores | only `SHA-256(key)` → payload; no PII | a users table (email, password hash), sessions, reset tokens |
| New obligations | none beyond a one-line privacy note ("your data is stored to sync between your devices; delete it by disabling sync") | privacy notice, email delivery, account export and deletion, breach handling, password reset (the brief §5 "new obligations once accounts ship") |
| Costs | free (D1 + Worker free tier) | Workers Paid for email to non-self recipients (~$5/mo) if magic links |
| Offline / no login wall | untouched (no account prompt ever) | an account prompt, unless carefully optional |
| Recovery | lose the key → the local copy is still the source of truth; re-enable makes a new bucket | account recovery possible |
| Build size | one Worker route + one client module | auth module, email, sessions, tables, tests |

**Recommendation: A.** It matches the brief's local-first, no-login-wall principle (`PRODUCT.md:22`), needs no PII and no email, and is the smallest thing that does what was asked. B decides the identity, so it is a `Needs Decision`-strength choice: the card asks Tope to pick A or B. B can layer on later without changing the stored row (bind a `user_id` to the same payload when accounts arrive).

**If B is chosen:** the shape below still holds, but the key becomes an account-issued session token, an auth module and a `users` table are added, and the client gets sign-in/reset screens; the effort roughly doubles and the spec would be revised before building.

### 1. Worker script (`src/worker.js`)

A small ES-module Worker. It handles only `/api/sync` and lets everything else fall through to static assets.

```
GET  /api/sync   Authorization: Bearer <key>
  -> 200 { rev, payload }        known key
  -> 404 { error: "unknown" }    no row
  -> 400 missing/weak key
PUT  /api/sync   Authorization: Bearer <key>   body { baseRev, payload }
  -> 200 { rev }
  -> 409 { error: "conflict", rev }   baseRev is stale
  -> 413 payload over the cap
  -> 400 bad key / non-JSON / payload not an object
```

- The key is read from `Authorization: Bearer <key>`, hashed with `crypto.subtle.digest("SHA-256", …)`, and the **hash** is the row key. The raw key is never written or logged.
- A payload cap (512 KB) is checked from the request text before parsing.
- The response carries `Cache-Control: no-store`.
- The Worker never reads `env.ASSETS` for `/api/*`; unknown non-API paths are served by assets as today (`run_worker_first` is scoped to `/api/*`, so static requests stay free — see §2).
- No secret is needed: the key *is* the credential, and there is no server secret to leak.

### 2. `wrangler.jsonc`

```jsonc
{
  "$schema": "node_modules/wrangler/config-schema.json",
  "name": "reflex",
  "compatibility_date": "2026-12-20",
  "main": "src/worker.js",
  "assets": {
    "directory": "./",
    "not_found_handling": "404-page",
    "binding": "ASSETS",
    "run_worker_first": ["/api/*"]
  },
  "d1_databases": [
    {
      "binding": "DB",
      "database_name": "reflex-sync",
      "database_id": "<filled after Tope creates the D1 database>",
      "migrations_dir": "migrations"
    }
  ]
}
```

- `run_worker_first: ["/api/*"]` routes API calls to the Worker and leaves every other path served as a static asset with no Worker invocation. It replaces the implicit ordering so a 404-page miss can never swallow `/api/*`. (Verify this key is accepted by the pinned `wrangler`; if not, rely on the default assets-first routing and drop the key — the smoke test decides.)
- `database_id` is a placeholder until Tope runs `npx wrangler d1 create reflex-sync` with EU jurisdiction (the id cannot be changed after creation; the jurisdiction is fixed). Local `wrangler dev` only needs the binding, so it can be built and verified before Tope's step.

### 3. D1 migration (`migrations/0001_sync.sql`)

```sql
CREATE TABLE IF NOT EXISTS sync (
  key_hash   TEXT PRIMARY KEY,
  rev        INTEGER NOT NULL DEFAULT 1,
  payload    TEXT NOT NULL,
  updated_at INTEGER NOT NULL
);
```

The payload is the opaque `JSON.stringify(store.exportData())` blob: the server does not read it, so the sync schema is decoupled from the app's `schema: 3`. One row per sync key (one bucket per user); a deck-per-row split is deliberately not done (it is more queries and more merge complexity for no gain at this scale).

### 4. Client module (`js/cloud-sync.js`)

A class mirroring `GitHubSync`, so the app already knows the shape.

- Config in `localStorage` under `reflex_cloud_sync_cfg_v1`: `{ enabled, key, baseRev, lastSynced }`. `enabled` is off by default.
- `generateKey()` makes 32 random bytes (`crypto.getRandomValues`) and renders them as Crockford base32 in 5-char groups (`XXXXX-XXXXX-…`) for easy copying. `setKey(text)` accepts a pasted code (strips separators, validates length).
- `configured` = `enabled && key`.
- `testConnection()` → `GET /api/sync`; a 404 with a valid key means "ready, nothing stored yet"; a 400 means a bad key.
- `sync()`:
  1. If not `configured`, or `navigator.onLine` is false, return without a fetch (offline-safe).
  2. `GET /api/sync`; on 404 set `remote = null`; else remember `remote.rev` and `mergeData(remote.payload, { adoptPrefs: !this.lastSynced })`.
  3. `PUT /api/sync` with `{ baseRev: remote?.rev ?? 0, payload: store.exportData() }`.
  4. On 409, `GET` again, merge, and retry once (same pattern as `GitHubSync.sync`).
  5. Save `baseRev`/`lastSynced`.
- The local state is only ever merged into (`mergeData`), never replaced; a failed or skipped sync leaves the app exactly as it was.

### 5. Settings UI

A new **Cloud Sync** tab (`tabCloud` / `panelCloud`) beside GitHub Sync, so the existing GitHub panel is untouched:

- An "Enable cloud sync" toggle; turning it on generates and shows the sync key with a **Copy** button and a one-line note that anyone with the key can read the data and that the local copy is the source of truth.
- A "Use an existing key" field + Connect button for a second device.
- "Sync now" button + a status line (`role="status"`), mirroring the GitHub panel.
- "Disable" clears the key from the device (server data is untouched) and says so.
- All controls degrade when offline (a clear "You're offline." message).

The app wires the module in `init()` and `bindSettings()` following the `sync`/`GitHubSync` pattern (`js/app.js:41`, `:1104-1112`, `:1245-1305`).

### 6. Assets, CSP and release

- `.assetsignore` gains `src/` and `migrations/` so the Worker source and SQL are not served (they are not app assets).
- CSP is unchanged: `/api/sync` is same-origin, already covered by `connect-src 'self'`. No `_headers` loosening.
- `sw.js` `CORE` gains `./js/cloud-sync.js`; the release number moves 16 → 17 in `index.html`, `js/app.js`, `sw.js` and the pinning tests.

## Steps

1. `src/worker.js`: the `/api/sync` handler, key hashing, size cap, compare-and-swap; export the handler separately from `export default` so tests can call it with a fake D1.
2. `migrations/0001_sync.sql`.
3. `wrangler.jsonc`: add `main`, the `ASSETS` binding + `run_worker_first`, and the `d1_databases` binding (placeholder id); add `src/` and `migrations/` to `.assetsignore`.
4. `js/cloud-sync.js`; wire it into `js/app.js` (import, construct, init, bind panel) and add the Cloud Sync tab to `index.html`.
5. `css/app.css` for any new classes the panel needs.
6. Bump the release to v17 (`index.html`, `js/app.js`, `sw.js`, tests) and add `./js/cloud-sync.js` to `sw.js` `CORE`; extend `npm run lint` to the new JS.
7. Tests (below).
8. `wrangler d1 migrations apply reflex-sync --local`, then `npx wrangler dev` smoke; Playwright pass on the Worker origin.
9. Update the repo `AGENTS.md` (D1 binding, migration and deploy steps) and the hub; merge; Tope creates the D1 database (EU), fills `database_id`, and Workers Builds deploys.

## Tests                (one per criterion)

- **Worker round-trip (unit):** `handleSync` with a fake D1: unknown key 404; `PUT` baseRev 0 stores and returns `rev`; `GET` returns the payload; a stale `PUT` 409s; a fresh `PUT` after a re-`GET` succeeds.
- **Worker validation (unit):** missing/short key 400; non-JSON body 400; payload over the cap 413; only the hash reaches D1 (assert the raw key is never passed to the fake).
- **Config (static):** `wrangler.jsonc` parses, has `main`, `assets.directory`, `assets.binding`, `run_worker_first` covering `/api/*`, and a `d1_databases` entry binding `DB`.
- **Migration (static):** `migrations/0001_sync.sql` creates `sync` with `key_hash` primary key, `rev`, `payload`, `updated_at`.
- **Client (unit, mocked fetch):** key generation length/shape; `sync()` merges then pushes; a 409 causes a re-pull and retry; offline (no fetch) and `configured === false` are no-ops; the payload pushed equals `exportData()`.
- **Assets (static):** `.assetsignore` contains `src` and `migrations`.
- **Release (static):** v17 pins match in `index.html`, `js/app.js`, `sw.js`, `tests/integration.test.mjs`, `tests/theme.test.mjs`.
- **App (Playwright):** the app loads on the Worker origin, the Cloud Sync tab opens, the Enable control renders, no console or CSP errors; with sync off and no network the app still drills.
- **Behaviour preserved:** `npm test` and `npm run lint` pass.

## Constraints          (only those not in AGENTS.md)

- Build-free, no framework; the Worker is plain ES-module JS and is the only server code. `wrangler` stays a devDependency.
- The Worker script must not run for static assets (`run_worker_first` scoped to `/api/*`).
- No secret is committed; the sync key lives only in `localStorage` and the request header. Never log it.
- Local state is the source of truth; sync merges and never replaces. The app must work with sync off and offline.

## Open questions

1. **Sync identity (Tope):** A, anonymous device-key (recommended), or B, optional accounts? This is the brief §9 question. Everything below assumes A; B revises the spec before building.
2. **Cloudflare steps (Tope):** who runs `npx wrangler d1 create reflex-sync` with **EU jurisdiction** and pastes the `database_id` into `wrangler.jsonc` — Tope, or a scoped API token the agent uses? The migration (`wrangler d1 migrations apply reflex-sync --remote`) and the deploy also need the account. Proposed: the agent builds and verifies everything locally (`wrangler dev --local`), and Tope runs the create/apply/deploy steps (or connects Workers Builds, which already deploys on `main`).
3. **Payload cap:** 512 KB is proposed. A heavy progress history over many decks could grow; confirm or set another cap.
4. **`run_worker_first` support:** the pinned `wrangler` must accept the array form; if not, fall back to default assets-first routing (the smoke test decides).
5. **Delete-my-data:** with A there is no account to delete; proposed minimal path is "Disable" clearing the local key plus a documented note that the server row is keyed by the (now-lost) hash. Confirm whether a "delete remote copy" button is wanted now or left for the accounts/privacy slice.
