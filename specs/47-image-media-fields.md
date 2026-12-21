# #47: Card model v2 — image media fields (R2)

Status: built · Last verified against: (pending merge)

**Approved by Tope (2026-12-21):** reuse the **`context` role with a new `image` system** (no new role); the image shows **above the prompt, always visible**; one image per card; keep the 5 MB cap.

## As built (2026-12-21, branch `opencode/47-image-media-fields`)

- Registry: `SYSTEMS.image = { tolerant: null }` (`js/normalizer.js`), recorded in the brief's §2 table; rendering-only, never a `defaultPair.target`.
- `cardView` exposes `card.image` (the `image`-system field's media id); it never affects speech or grading.
- `index.html` adds `<img id="cardImage">` above `#cardPrompt`; `App.setCardImage` resolves it from the local blob store (or the Worker when synced) and shows it; the previous object URL is revoked on every card.
- Worker allowlist: `image/*` allowed, **`image/svg+xml` blocked** (scriptable and same-origin); the cap, key namespace and guards are unchanged.
- Editor: the system dropdown lists **Image**; an `image`-system field gets an `image/*` cell with a thumbnail; the audio cell is unchanged.
- No CSP change (`img-src 'self' data: blob:` already); no new module; release **v19**.
- `npm test` 214 pass; `npm run lint` clean.
- `wrangler dev` (local R2): `POST image/png` 201, `GET` 200 with `Content-Type`/private cache, `image/svg+xml` and `video/mp4` 415, audio still 201.
- Playwright on the Worker origin: build a deck with an image field, attach a PNG (`image ✓`), save, start the drill, and the card shows the image from a `blob:` URL above the prompt — **no console errors**. The slice-7 audio attach/upload/play pass still passes.
- Remaining: independent review, then Tope's merge.

## The card             (copied from the issue; never edited here — change the card, then recopy)

Parent: #38 (epic) · Spec: `specs/typed-card-fields.md` §5 (the locked brief) plus a per-card spec written on pickup
Ships with: follows slice 7 (#46, v18, audio media fields). The image half of the brief's "media fields (image/audio)", deferred from slice 7.

**Story:** As a deck author, I want to attach an image to a card as a media field — stored locally and optionally mirrored to R2 — so a deck can show a picture with the prompt or answer without bloating JSON with base64 data URIs, and without the cloud being required to use the app offline.

**Outcome:** A rendering-only `image` system joins the system registry; a field declares it (on a `context`-role field, say `role: context`, `system: image`) and its card value is an opaque media id, exactly as audio media fields work today. Clips live in the local IndexedDB blob store (the source of truth) and mirror to the `MEDIA` → `reflex-media` R2 bucket. The drill shows the card's image from a local blob URL (or the Worker when synced); the editor attaches and previews it. The Worker allowlist gains `image/*`.

**Acceptance criteria**
- [ ] `image` is added to the system registry (`js/normalizer.js`) as a **rendering-only** system (no grading, never a default pair target); a field can declare `system: "image"` and the editor can create one, choosing its role.
- [ ] `cardView` (`js/state.js`) exposes the image field's media id (e.g. `card.image`), resolved the same way as the audio `card.media`.
- [ ] The drill renders the card's image (`index.html` gains `#cardImage`) from the **local blob store** via an object URL, with no network; the next card replaces it and the previous object URL is revoked (no leak).
- [ ] With cloud sync on and the image not stored locally, the image is fetched from `/api/media/<id>` (with the auth header) into the local store and shown; 401/404 are handled quietly (image hidden).
- [ ] The Worker `ALLOWED_MEDIA_TYPES` accepts `image/*`; the size cap, key-hash namespace and read/write guards are otherwise unchanged, and no key or bytes are logged.
- [ ] The editor media cell accepts an image (`image/*`) for an `image`-system field and shows a thumbnail; attach and remove work as for audio; cards store the id, not a data URI.
- [ ] Optional and offline-safe: with cloud off or no network, a locally stored image shows and the app works; no media call is required.
- [ ] `npm test` and `npm run lint` pass; a `wrangler dev` smoke test (local R2) accepts an image upload and rejects a wrong type; a Playwright pass attaches an image and sees it on the drill card, with no console or CSP errors.
- [ ] The registry extension is recorded (brief/decisions); repo `AGENTS.md`, the spec and the hub record the design; the release is v19.

**Out of scope:** video; image resizing, thumbnailing or transcoding; more than one image per card (one for now); a public bucket or a CDN domain; audio v2.
**Constraints:** build-free, no framework; offline-first with the local blob store as the source of truth; CSP already allows `blob:` in `img-src` (no new CSP loosening); static asset requests stay free; R2 EU jurisdiction.
**Decisions already made (Tope, 2026-12-21):** media fields are local-first (IndexedDB) with an optional R2 mirror; the Worker R2 binding, not presigned S3; audio shipped audio-only and deferred images to this card.
**Open decisions (put to Tope):** the role for an image field (a new `image` role vs reuse `context`); where the image shows in the card (above the prompt / as a hint / on reveal); one image per card vs a map; any size-cap change.
**Context:** brief §5 (media fields) and §2 (locked registries); slice 7 spec `specs/46-r2-media-fields.md`; `js/media-store.js` already stores any Blob; `js/audio.js`/`js/state.js` show the audio media seam; the card markup is `index.html:93-101`.

**Verification**
- Command: `npm test`, `npm run lint`, `npx wrangler dev` (R2 local binding), and a Playwright pass.
- Test scope: a new rendering surface plus shared media code → unit/static tests plus the browser pass.
- Required tests: one per criterion.
- Proof in the merge commit: one line per criterion.

**Risk and rollback:** `image/*` widens the upload surface; the size cap and key-hash scoping still apply. No existing data is at risk. Cloud media is opt-in; local images are unaffected by a server rollback. Revert the merge commit to undo (the R2 bucket stays; objects under the namespace are inert).
**Dependencies:** Blocked by: none (slice 7 shipped) · Blocks: none · Needs the Cloudflare account only if the bucket or deploy changes (none expected; the bucket exists).

**Definition of Done:** see `wiki/products/product-board.md` (Definitions) in the ops hub.

**Audit log**
- 2026-12-21: OpenCode (deepseek-v4.1-flash) filed this follow-up from the brief's media fields and slice 7's audio-only scope; spec to be written on pickup.

## How it happens now

- **The system registry has no image entry.** `SYSTEMS` (`js/normalizer.js:47-59`) lists `plain … sentence, audio`; `audio: { tolerant: null }` is the only media system, and the locked role list (`Roles`, `:25-31`) is writing/phonetic/meaning/audio/context.
- **A card exposes one media id, for audio only.** `cardView` (`js/state.js:337-338`) finds a field by `system === "audio" || role === audio` and sets `card.media`; nothing maps an image field.
- **The local store and upload path are media-agnostic.** `js/media-store.js` stores any Blob; `App.resolveMedia` (`js/app.js`) returns bytes (local first, then `/api/media/<id>`), and `App.attachMedia` stores locally and mirrors to R2. The audio controller consumes bytes via `setMediaResolver` (`js/audio.js`).
- **The Worker allowlist is audio-only.** `ALLOWED_MEDIA_TYPES = [/^audio\//]` (`src/worker.js:18`); `MAX_MEDIA_BYTES` is 5 MB (`:15`); the endpoint, key-hash namespace and guards are otherwise generic.
- **The editor keys the media cell off the audio system.** `addGridRow` calls `#buildMediaCell` when `field.system === "audio"` (`js/app.js:1743`) and the file input is `accept = "audio/*"` (`:1651`).
- **The drill card is text-only markup.** `#card` holds `#cardBadge`, `#cardPrompt`, `#cardHint`, `#cardReveal` (`index.html:93-101`); the `card` event sets `el.prompt.textContent`/`el.hint.textContent` (`js/app.js:683-690`) and nothing renders an image. The CSP already allows `img-src 'self' data: blob:` (`_headers`).
- **Gating ignores context/media fields.** `deckCapabilities` reads only sentence fields and native-input writing fields (`js/routes.js:56-71`), so an extra `image` field cannot change which modes are offered.

## Design

### 0. Decisions (recommendation in bold)

| Question | Options | Recommendation |
|---|---|---|
| Role for an image field | a new `image` role · reuse `context` | **reuse `context`** with `system: "image"` — the smallest change to the locked role list; media is identified by `system`, as it already is for audio |
| Where the image shows | above the prompt · as a hint (behind the hint toggle) · on reveal | **above the prompt**, always visible — a picture is part of the prompt, not the answer; the hint toggle stays for text |
| Images per card | one · a map of ids | **one** per card for now (`card.image`); a map is a later change if wanted |
| Size cap | keep 5 MB · raise for images | **keep 5 MB**; card images are small and the cap already covers them |

Only the role choice changes the registry; the rest are rendering choices. Image is **rendering-only**: never a typed target, so it needs no grading rows in the brief's §4 matrix.

### 1. Registry (`js/normalizer.js`)

Add one entry to `SYSTEMS`:

```js
image: { tolerant: null }
```

`isNativeInput("image")` is false and `modesForSystem("image")` returns the single "Exact spelling" row, but an image field is never the `defaultPair.target`, so neither matters. No role is added (decision 0); the brief's role list stands. The brief (`specs/typed-card-fields.md` §2) and the spike-lock note get a line recording the added system.

### 2. Media model (`js/state.js`)

- In `cardView`, find the image field the same way as audio: `fields.find((f) => f.system === "image")`, and set `card.image` to its value (a media id), alongside the existing `card.media`.
- The value stays a bare id string, so `values` remain strings and export is unchanged. An image field is never the speech field and is skipped by the normaliser if empty.

### 3. Rendering the image (`index.html`, `js/app.js`, `css/app.css`)

- `index.html`: add `<img id="cardImage" class="card__image" alt="" hidden />` inside `#card`, before `#cardPrompt`.
- `bindEngine`'s `card` event (`js/app.js:620`): after the prompt/hint are set, if `card.image` is a valid media id, resolve a **display URL** and set `img.src`; otherwise hide it. Guard the async resolve with the card id so a fast advance does not show a stale image.
- New `App.resolveMediaUrl(id)`:
  1. If the local store has the blob, return `URL.createObjectURL(blob)`.
  2. Else, if cloud sync is on and online, `fetch('/api/media/<id>')` with the auth header, store the blob and return an object URL; otherwise return null.
- Track the current object URL on the app (`this._cardImageUrl`); **revoke** it before setting a new one and when leaving the drill, so no leaks.
- Failures (401/404/offline) are quiet: the image stays hidden and the drill is unaffected.

### 4. Worker (`src/worker.js`)

```js
const ALLOWED_MEDIA_TYPES = [/^audio\//, /^image\//];
```

Nothing else changes: the same `POST`/`GET`/`HEAD /api/media/<id>`, the same 5 MB cap, the same `SHA-256(syncKey)` namespace and 401/400/415/413 guards.

### 5. Editor (`js/app.js`)

- `addGridRow` calls the media cell for a field whose `system` is `audio` **or** `image`.
- `#buildMediaCell` sets the file input's `accept` from the field's system (`audio/*` or `image/*`) and, for an image field, shows a **thumbnail** (from `resolveMediaUrl`) in place of the `clip ✓` label. Attach/clear reuse `attachMedia`/`media.delete` unchanged.

### 6. CSP, service worker, backup, release

- CSP already allows `blob:` in `img-src` (added in slice 7), so **no `_headers` change**.
- `sw.js`: `/api/media/...` is same-origin and already cacheable; no `CORE` change (no new module).
- Backup/export: unchanged (ids in `values`).
- Release **v19** (`index.html`, `js/app.js`, `sw.js` `CACHE_NAME`, the pinning tests).

## Steps

1. Add `image` to `SYSTEMS`; record the registry line in the brief.
2. `cardView` gains `card.image`.
3. `index.html` `#cardImage` + CSS; `bindEngine` renders it.
4. `App.resolveMediaUrl` with object-URL lifecycle.
5. Worker allowlist gains `image/*`.
6. Editor cell handles an image field (accept + thumbnail).
7. Tests (below); `wrangler dev` (R2) smoke; Playwright attach-and-show pass.
8. Bump to v19; update `AGENTS.md`, the spec and the hub; review; merge; Tope deploys.

## Tests                (one per criterion)

- **Registry (unit):** `SYSTEMS.image` exists and is rendering-only; a deck with an `image` field normalises and offers the same modes as without it (`deckCapabilities` unchanged).
- **Card model (unit):** `cardView` exposes `card.image` for an `image`-system field and does not use it for speech or grading.
- **Rendering (static):** `index.html` has `#cardImage`; `_headers` already has `blob:` in `img-src`.
- **Display URL (unit):** `resolveMediaUrl` returns a local blob URL first, falls back to the Worker, and returns null offline; the previous URL is revoked.
- **Worker (unit):** `image/*` is accepted (201) and stored under the key-hash namespace; a wrong type is 415; the guard set is otherwise unchanged.
- **Editor (static/unit):** an `image`-system field gets an `accept="image/*"` cell; audio fields keep `audio/*`.
- **Offline (unit):** with cloud off, a locally stored image resolves with no fetch.
- **Release (static):** v19 pins match across `index.html`, `js/app.js`, `sw.js`, the pinning tests.
- **Browser (Playwright):** attach an image in the editor, close the builder, start a drill and see the image on the card; no console or CSP errors.
- **Behaviour preserved:** `npm test` and `npm run lint` pass.

## Constraints          (only those not in AGENTS.md)

- Build-free, no framework; the local IndexedDB store is the source of truth; the app shows locally stored images with cloud off and no network.
- The Worker runs only for `/api/*`; no key or bytes in logs; object URLs are always revoked.

## Open questions

1. **Role (Tope):** reuse `context` with `system: "image"` (recommended, no change to the locked role list) or add a new `image` role?
2. **Placement (Tope):** the image above the prompt, always visible (recommended); behind the hint toggle; or shown only on reveal?
3. **Count (Tope):** one image per card (recommended) or a map of image fields?
4. **Cap (Tope):** keep the 5 MB limit (recommended) or raise it for images?
