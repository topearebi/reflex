# #46: Card model v2 slice 7 — media fields (R2)

Status: built · Last verified against: (pending merge)

**Approved by Tope (2026-12-21):** **audio only** (no image system yet); **Worker-mediated R2 binding** (no presigned S3); the agent builds and verifies locally, Tope creates the EU `reflex-media` bucket and deploys.

## As built (2026-12-21, branch `opencode/46-r2-media-fields`)

- `js/media-store.js` (`MediaStore` + `IndexedDbStore`, `newMediaId`/`isMediaId`), the local source of truth for clips.
- Media model: `cardView` gains `card.media` from the deck's `audio`-system field, and `speech` never reads a media field's id out loud.
- Worker `POST`/`GET`/`HEAD /api/media/<id>` under `media/<sha256(syncKey)>/<id>` in the `MEDIA` binding; audio-only allowlist, 5 MB cap, 401/400/415/413 guards; 201 create.
- `r2_buckets` binding `MEDIA`/`reflex-media` in `wrangler.jsonc`; `run_worker_first` already covers `/api/*`.
- Editor: an audio-system field renders a media cell (Attach / ▶ / clear) that stores locally and mirrors to R2 when cloud sync is on; a system change re-renders the grid.
- CSP `media-src`/`img-src` gain `blob:`; `sw.js` `CORE` gains `js/media-store.js`; release **v18**.
- `npm test` 205 pass; `npm run lint` clean.
- `wrangler dev` (local R2): POST no key 401, wrong type 415, bad id 400, audio 201; GET 200 with `Content-Type` and `Cache-Control: private,…`; another key 404; app 200; private paths 404.
- Playwright on the Worker origin: 6 decks, an audio field's cell attaches a clip (`clip ✓`), the id lands in IndexedDB, `GET /api/media/<id>` after attach is **200** (browser → Worker → R2), the play button plays it, and **no console errors**. A regression pass confirms the slice-6 Cloud Sync tab still syncs.
- Trap: the repo's `assets/audio/test-sample.opus` is a **0-byte placeholder**; an empty clip is now rejected by `MediaStore.put` ("That clip is empty.") and a 0-byte POST is a 400 at the Worker.
- **Review fix (2026-12-21):** the documented contract is now `POST /api/media/<id>` (client-supplied id, for offline-first attach and idempotent retry); `POST /api/media` with no id is routed to the handler and returns **400** (added tests). The editor's clip preview now calls the controller's new `AudioController.playBytes`, so it shares the controller's AudioContext lifecycle instead of creating its own.
- Remaining: Tope creates the EU `reflex-media` bucket and deploys; re-review.

## The card             (copied from the issue; never edited here — change the card, then recopy)

Parent: #38 (epic) · Spec: `specs/typed-card-fields.md` §5 (the locked brief) plus a per-card spec written on pickup
Ships with: follows slice 6 (#45, v17). Last of the platform phase (slices 5–7).

**Story:** As a deck author, I want to attach audio (and, if in scope, image) clips to cards as media fields — stored locally and optionally mirrored to R2 — so decks carry rich media without bloating JSON with base64 data URIs, and without the cloud being required to use the app offline.

**Outcome:** A media field (`role: audio`, `system: audio`) holds a reference to a clip, not inline data. Clips live in a local IndexedDB blob store (the source of truth) and, when cloud sync is on, are mirrored to an EU R2 bucket under a key namespaced by the device's sync key. The Worker authorises and streams media through an R2 binding. Cards reference keys; the audio controller plays a media field's clip through the existing Web Audio tier and falls back to TTS/silence as today.

**Acceptance criteria**
- [ ] A media field resolves its value to a clip reference; a field with `role: audio` / `system: audio` is defined and the editor can create one (plus an `image` system if that kind is in scope).
- [ ] A local IndexedDB blob store holds clips by media key; a card's media field plays the local blob when present, with no network.
- [ ] `cardView` / `js/audio.js` play a media field's clip via the Web Audio tier; the three-tier fallback (Web Audio → speech synthesis → silence) is unchanged, and legacy `card.audio` data URIs / relative paths still play.
- [ ] The Worker exposes media upload and read: `POST /api/media/<id>` stores a clip in the R2 `MEDIA` binding under a client-supplied id, `GET /api/media/<id>` streams it, and `POST /api/media` with no id is a 400; a device can read and write only under its own sync-key prefix, and only SHA-256(sync key) keys the namespace.
- [ ] Uploads enforce a size cap, a content-type allowlist (audio/*, image/*), and reject unauthenticated, oversized or wrong-type requests with 4xx; no key or media bytes are logged.
- [ ] Cards reference keys, not data URIs: deck export and backup emit media keys; the deck editor can attach and remove a clip.
- [ ] Optional and offline-safe: with cloud off or no network, locally stored clips play and the app works with no media call; the service worker caches media fetched from the Worker so a synced deck plays offline after first fetch.
- [ ] `npm test` and `npm run lint` pass; a `wrangler dev` smoke test (local R2 binding) round-trips upload→read and shows the 4xx guards; a Playwright pass attaches a clip in the editor and plays it, with no console or CSP errors.
- [ ] The R2 bucket uses EU jurisdiction (fixed at creation); CSP is narrowed to what media needs (same-origin plus `blob:`); repo `AGENTS.md`, the spec and the hub record the binding, the media design and the Cloudflare steps Tope runs; the release is v18.

**Out of scope:** video; server-side transcoding or resizing; sharing media between users; a public bucket or a CDN custom domain; migrating any existing deck data (the app is unreleased).
**Constraints:** build-free, no framework; offline-first with the local blob store as the source of truth (R2 is the optional reach layer); static asset requests stay free (the Worker runs only for `/api/*`); no secrets committed; R2 EU jurisdiction fixed at creation.
**Decisions already made (Tope, 2026-12-21):** sync identity is an anonymous device-key (slice 6, #45); the cloud layer is optional and local-first; D1/R2 jurisdiction EU at creation; no data migration.
**Open decisions (put to Tope):** media kinds (audio only, or audio + image); the upload path (Worker-mediated R2 binding vs presigned S3 URLs); the media reference shape; whether the local blob store is in scope for this card or split out.
**Context:** brief §5 (media fields via R2); slice 6 spec `specs/45-cloud-sync.md`; `js/audio.js` three-tier pipeline (`DESIGN_NOTES.md` §2.5); `DESIGN_NOTES.md:348` already names an IndexedDB blob store as the intended fix for data-URI bloat.

**Verification**
- Command: `npm test`, `npm run lint`, `npx wrangler dev` (R2 local binding), and a Playwright pass.
- Test scope: shared media/storage code plus a visible editor and playback surface → unit/static tests plus the browser pass.
- Required tests: one per criterion.
- Proof in the merge commit: one line per criterion.

**Risk and rollback:** a new upload surface can be abused for cost/storage; mitigate with an unguessable key, size caps, a content-type allowlist and owner-prefix scoping. No existing data is at risk. Cloud media is opt-in; local clips are unaffected by a server rollback. Revert the merge commit and delete the R2 bucket to undo.
**Dependencies:** Blocked by: none (the sync identity was decided in #45) · Blocks: none · Needs the Cloudflare account for R2 creation and the deploy (a Tope step).

**Definition of Done:** see `wiki/products/product-board.md` (Definitions) in the ops hub.

**Audit log**
- 2026-12-21: OpenCode (deepseek-v4.1-flash) filed this slice from the locked brief; spec to be written on pickup.

## How it happens now

- **Audio is a legacy card property, not a field.** `normalizeCard` keeps `raw.audio` as `card.audio` (`js/state.js:204,219`); `cardView` does **not** map any field value onto `card.audio`, so a `format: 2` deck cannot play a clip today (`js/state.js:317-353`). Test decks carry `audio` as a base64 `data:audio/wav;base64,…` string (`data/test-audio-cascade.json`).
- **The controller consumes a URL string.** `_defaultFetchAudio` reads `card.audio || card.audioUrl`, `fetch`es it and `decodeAudioData`s it (`js/audio.js:208-221`); `playCurrent` falls back Buffer → speech synthesis → silence (`:280-327`). The lookahead pre-decodes queue cards (`:180-203`).
- **The `audio` role and system already exist and are unused.** `Roles.AUDIO = "audio"` (`js/normalizer.js:29`) and `SYSTEMS.audio = { tolerant: null }` (`:58`) are in the locked registries; no built-in deck declares an `audio` field today. The editor offers role "Audio" but the system dropdown has no `image` entry (`js/app.js:1478-1482`).
- **Card values are strings.** `normalizeCards` stores `values: { id: string }` and `deckForExport` copies them (`js/state.js:409-459`); there is no object value or blob store.
- **`DESIGN_NOTES.md:348`** names an IndexedDB blob store for user-recorded clips as the intended fix for the `localStorage` 5 MB quota.
- **The Worker only handles `/api/sync` today.** `src/worker.js` has one route and delegates the rest to `env.ASSETS` (`src/worker.js:118-125`); `wrangler.jsonc` has no `r2_buckets` binding. CSP is `media-src 'self' data:` / `img-src 'self' data:` (`_headers`), with no `blob:`.
- **Cloud sync exists and can carry media keys.** `js/cloud-sync.js` syncs `store.exportData()` under a device sync key whose SHA-256 the Worker uses (`specs/45-cloud-sync.md`).

## Design

### 0. Decisions (recommendation in bold)

| Question | Options | Recommendation |
|---|---|---|
| Media kinds | audio only · audio + image (needs a new `image` system in the locked registry) | **audio only first.** The `audio` system is already locked; images need a registry change and their own rendering path. Image becomes a follow-up card |
| Upload path | Worker-mediated via the R2 binding · presigned S3 URLs | **Worker-mediated binding.** No S3 token secret to hold, no browser CORS, and it reuses the existing device sync key for authorisation. Presigned S3 is the alternative when bodies must bypass the Worker |
| Media reference | a bare id string in the field value · a `{id,type,size}` object | **a bare id string.** `values` stay strings (no schema change); the store owns type/size |
| Where bytes live first | local IndexedDB blob store (mirrored to R2) · R2 only | **local IndexedDB first.** It is what local-first requires and what `DESIGN_NOTES` already plans |
| Scope | one card · split into 7a local playback and 7b R2 mirror | **one card if audio-only**; split if images are added |

All below assumes the recommendations; the open questions name what changes if Tope picks differently.

### 1. Media model

- A field with `role: "audio"` / `system: "audio"` holds a **media id** in the card's `values`. The id is opaque (`m_<random>`), so `values` stay a string map and the export shape is unchanged.
- `cardView` (`js/state.js`) gains a `media` property: the id of the deck's audio field for the active card, and the controller resolves it. `format: 2` decks thus reference a clip without inlining it.
- A legacy `card.audio` data URI or path still plays (unchanged path in `_defaultFetchAudio`), so nothing regresses.

### 2. Local blob store (`js/media-store.js`, new)

- IndexedDB database `reflex_media`, object store `clips` (key = media id, value = `{ blob, type, size, created }`).
- Async API: `put(id, blob)`, `get(id)` → Blob, `delete(id)`, `list()`.
- The store is the source of truth; it works with no network and no cloud. Playback uses `URL.createObjectURL(blob)` for `<audio>`/`new Audio`, or `blob.arrayBuffer()` for `decodeAudioData`.
- `localStorage` is never used for media (quota).

### 3. Worker media endpoints (`src/worker.js`)

```
POST /api/media/<id>     Authorization: Bearer <sync key>   body: raw bytes, Content-Type: audio/*
  -> 201 { id, key }     stored under media/<sha256(key)>/<id> (the id is client-supplied)
  -> 401 no/weak key · 400 no id or bad id · 413 over the cap · 415 disallowed type
GET  /api/media/<id>     Authorization: Bearer <sync key>
  -> 200 <bytes>  Content-Type from R2, Cache-Control: private, max-age=31536000, immutable, ETag
  -> 401 · 404 not found
```

The id is client-supplied: the local blob store picks it before the upload, so a clip is playable offline the moment it is attached (and an upload retry is idempotent). `POST /api/media` with no id is a **400**, routed to the media handler rather than the static fallback.

- Authorisation is the slice-6 device key: the Worker hashes it and only ever touches `media/<hash>/…`, so one device cannot read another's clips.
- Size cap (proposed 2 MB for audio, 5 MB for image) and a content-type allowlist; the id is server-validated (`^m_[0-9a-z]{16,}$`) to stop path games.
- `run_worker_first: ["/api/*"]` already routes these; static assets stay free.

### 4. R2 bucket and binding

```jsonc
"r2_buckets": [
  { "binding": "MEDIA", "bucket_name": "reflex-media" }
]
```

- Bucket `reflex-media`, **EU jurisdiction** (fixed at creation; the hub rule for D1/R2).
- Private bucket, served only through the Worker (no `r2.dev`, no public bucket), so media stays scoped to the sync key.
- Object keys `media/<syncKeyHash>/<id>`; an optional lifecycle on a `trash/` prefix later for orphans.

### 5. Editor

- A media field row in the deck builder (`js/app.js` grid) shows a clip control: record (`MediaRecorder`) or pick a file. On attach: store the Blob locally under a new id, set the card's value to the id, and, if cloud sync is on and online, `POST /api/media`. Remove clears the value and (optionally) the local blob.
- TSV import/export for a media field uses the id string; a card without the blob locally still shows the id (and can fetch it from R2 when online).

### 6. Playback wiring

- `AudioController` gains an injected `mediaResolver(card)` (or a media store reference). `fetchAudio`/`_defaultFetchAudio` try the resolver first (local IndexedDB blob → `ArrayBuffer`), then an R2 URL (`/api/media/<id>`), then `card.audio`. The three-tier cascade and lookahead preload are otherwise unchanged.
- Route code that calls `audio.preloadQueue` needs no change: cards carry their `media` id and the resolver is injected once.

### 7. CSP, service worker, backup, release

- `_headers`: `media-src 'self' data: blob:` and `img-src 'self' data: blob:`; `connect-src 'self' …` already covers `/api/media`. This is the only CSP loosening, and it is what `URL.createObjectURL` needs.
- `sw.js`: media fetched from `/api/media/...` is same-origin and already cacheable by the stale-while-revalidate handler; confirm it is cached so a synced deck plays offline after first fetch. The new `js/media-store.js` is added to `CORE`.
- Backup/export: deck files emit media ids. The full backup (`exportData`) is unchanged unless local clips must travel with it (open question 4).
- Release **v18** (`index.html`, `js/app.js`, `sw.js` `CACHE_NAME`, the pinning tests).

## Steps

1. `js/media-store.js` (IndexedDB) with unit tests (fake IndexedDB).
2. Media model: `cardView`/`normalizeCards` carry a media id for `audio`-system fields; keep legacy `card.audio`.
3. Worker: `POST`/`GET /api/media` with the key-hash namespace, size cap and type allowlist; `r2_buckets` in `wrangler.jsonc`; add `src/worker.js` routes to the lint list.
4. `AudioController` media resolver; wire it in `js/app.js`.
5. Editor clip control (record/upload/remove); store locally, mirror to R2 when cloud sync is on.
6. `.assetsignore`/`sw.js` updates; CSP `blob:`; release v18.
7. Tests (below); `wrangler dev` (R2 local binding) smoke; Playwright attach-and-play pass.
8. Update `AGENTS.md`, the spec and the hub; merge; Tope creates the EU R2 bucket and deploys.

## Tests                (one per criterion)

- **Media field (unit):** a card's `audio`-system field resolves to a media id; legacy `card.audio` still resolves.
- **Local store (unit):** `put`/`get`/`delete`/`list` round-trip a Blob in a fake IndexedDB; a missing id returns null.
- **Playback (unit):** the resolver returns the local blob first, then the R2 URL; `playCurrent` still falls back to speech synthesis when there is no media.
- **Worker upload/read (unit):** `POST /api/media/<id>` stores under `media/<hash>/<id>` with the content type; `GET` streams it; a different key cannot read it (404); `POST /api/media` (no id) is a 400 through the real router; a lowercase `bearer` scheme works; 401/413/415 guards fire.
- **Assets/CSP (static):** `.assetsignore` unchanged for app paths; `_headers` has `blob:` in `media-src`/`img-src` and no `'unsafe-inline'`.
- **Reference keys (unit):** `deckForExport` emits the media id, not a data URI; editor attach sets the id.
- **Offline (unit):** with cloud off, no media fetch happens and the local store still plays.
- **Config (static):** `wrangler.jsonc` has `r2_buckets` binding `MEDIA`/`reflex-media`.
- **Release (static):** v18 pins match across `index.html`, `js/app.js`, `sw.js`, the pinning tests.
- **Browser (Playwright):** attach a clip in the editor, play it; no console or CSP errors.
- **Behaviour preserved:** `npm test` and `npm run lint` pass.

## Constraints          (only those not in AGENTS.md)

- Build-free, no framework; the Worker stays plain ES-module JS and the only server code. `wrangler` stays a devDependency.
- The local IndexedDB store is the source of truth; the app must play clips with cloud off and no network.
- The Worker runs only for `/api/*`; static assets stay free. No media bytes or sync keys in logs.

## Open questions

1. **Media kinds (Tope):** audio only (recommended), or audio **and** image now? Images add an `image` system to the locked registry and a rendering path alongside the audio controller; audio alone keeps the slice to one card.
2. **Upload path (Tope):** Worker-mediated R2 binding (recommended) or presigned S3 URLs? Presigned uploads need an R2 S3 API token stored as a Worker secret and browser CORS; the binding needs neither.
3. **Reference shape (Tope):** a bare media id string in the field value (recommended, no schema change) or a `{id,type,size}` object (self-describing, but `values` stop being strings)?
4. **Backup with media (Tope):** should a full local backup carry the clips (a media bundle or inlined base64, larger file) or only the media ids (portable JSON, clips stay on the device)? Recommendation: ids in the deck files; a separate opt-in "include media" backup later.
5. **Cloudflare steps (Tope):** who creates the `reflex-media` bucket with **EU jurisdiction** and adds the `r2_buckets` binding — Tope, as with the D1 create in #45? Recommend the agent builds and verifies locally (`wrangler dev` with a local R2 binding) and Tope runs the bucket create and the deploy.
