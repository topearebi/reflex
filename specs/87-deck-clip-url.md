# #87: A deck can carry its own media files (same-origin URL in an audio or image field)

Status: built · Last verified against: (branch `opencode/87-deck-clip-url`)

## The card

Parent: #71 (epic) · Enables: #76 · From: the English kids deck work (ops-hub `work/reflex-kids-deck.md`)

**Story:** As a deck author, I want a deck to reference its own audio and image files, so a deck with recorded sounds and pictures (such as phonics) ships complete instead of every clip and image being attached by hand, per device.

**Outcome:** An `audio`- or `image`-system field value may be a same-origin relative path (for example `sounds/sh.m4a`, `images/cat.png`) as well as a media id (`m_…`). Audio is fetched and played through the existing Web Audio tier; an image is shown directly. Speech stays the audio fallback, and media-id behaviour is unchanged.

**Acceptance criteria**
- [ ] Given a card whose audio-field value is a same-origin relative path (not an `m_` id), when its audio plays, then the clip is fetched and played through the Web Audio tier.
- [ ] Given a card whose image-field value is a same-origin relative path, then the image is shown on the card.
- [ ] Given an `audio`- or `image`-field value that carries a scheme or is an absolute or protocol-relative URL (`http:`, `https:`, `//`), then it is not fetched or shown (audio falls back to speech; the image stays hidden).
- [ ] Given a card whose `audio`- or `image`-field value is a media id, then playback and display are unchanged (local IndexedDB first, R2 mirror when online).
- [ ] In Audio Flashcards a sound card plays its clip on reveal rather than speaking the fallback (browser test with `speechSynthesis` stubbed).
- [ ] Given a card with no audio value, playback is speech as today.
- [ ] No new dependencies; the release version is bumped.

**Out of scope:** attaching a clip or image URL through the editor UI (decks that use this are authored in the repo or by hand; the editor previews a path but does not set one); service-worker precaching of the files; shipping the kids deck itself; the media upload path and R2.

## How it happens now

`cardView` exposes an audio-system field's value as `card.media` and an image-system field's as `card.image` (`js/state.js:345-348,368-369`). `AudioController.playCurrent` fetches audio when `card.media || card.audio || card.audioUrl` (`js/audio.js`), and `_defaultFetchAudio` calls the injected `mediaResolver` first — `js/app.js` `resolveMedia` returns `null` for a value that is not a media id (`isMediaId`) — then falls back to `card.audio`/`card.audioUrl`, which `normalizeCards` drops (`js/state.js:430-444`). `App.setCardImage` returns early unless the image value is a media id (`js/app.js:1873`). So before this change a deck could not carry a clip or an image: the value had to be a media id whose bytes live in IndexedDB.

## Steps

1. `js/media-store.js`: add an exported `isSameOriginMediaPath(value)` — non-empty string, not a media id, not protocol-relative (`//`), no URI scheme (`/^[a-zA-Z][a-zA-Z0-9+.-]*:/`), no control characters or backslash (so `http:`, `https:`, `data:`, `blob:` and the `\evil.example`/embedded-tab cross-origin tricks are refused), and same-origin confirmed via `new URL(v, base)`.
2. `js/audio.js` `_defaultFetchAudio`: after the media resolver, when there is no `card.audio`/`audioUrl` and `isSameOriginMediaPath(card.media)`, fetch `card.media`. A failed fetch still throws into `playCurrent`'s catch, so speech remains the fallback.
3. `js/app.js` `setCardImage`: a non-media-id image value that is a same-origin path sets `img.src` directly; an external value leaves the image hidden. `#buildMediaCell` previews a same-origin image path directly.
4. Bump the release number v42 → v43 (`index.html`, `js/app.js`, `sw.js` and the pin tests).

## Tests

| Criterion | Test |
|---|---|
| 1 (audio path) | `tests/audio.test.mjs` "#87 a deck clip path is fetched and decoded; a media id is resolved, never fetched"; browser `tests/browser/clip-url.spec.mjs` "the clip is fetched and played; speech is not used" |
| 2 (image path) | browser `tests/browser/media-image.spec.mjs` "a same-origin image path is shown on the card" |
| 3 (refuse external) | `tests/audio.test.mjs` `isSameOriginMediaPath` unit test + "#87 an absolute, protocol-relative or data URL is never fetched"; browser `clip-url.spec.mjs` "an external clip URL is not fetched" and `media-image.spec.mjs` "an external image URL is not shown" |
| 4 (media id unchanged) | `tests/audio.test.mjs` media-id branch (resolver called, `fetch` not) |
| 5 (Audio Flashcards) | browser `tests/browser/clip-url.spec.mjs` "the clip is fetched and played; speech is not used" — asserts a real `AudioBufferSourceNode.start()` (decoded and played) and `window.__spoken.length === 0` |
| 6 (no audio value → speech) | `tests/audio.test.mjs` "#87 a card with no audio value speaks and never fetches" |
| fallback | `tests/audio.test.mjs` "#87 a missing or failed clip falls back to speech, never a stray fetch" |

- Command: `npm test` and `npm run test:browser -- --workers=1`.
- Fixtures: `tests/browser/fixtures/*.json` with the clip/image served by an intercepted route. The specs set `serviceWorkers: "block"` because the app's service worker passes the request through and `page.route` does not intercept service-worker requests.

## Constraints

Server-free and offline-capable (a first play/show of a bundled file needs the network or the file in the deploy, as before). The only fetch is same-origin, already allowed by CSP (`_headers`: `media-src 'self'`, `img-src 'self' data: blob:`, `connect-src 'self'`). The TTS resolver (#64/#71) is untouched. The Web Audio tier and the media-id blob path are reused unchanged.

## Open questions

- Setting a media path through the editor UI is out of scope; the first consumer authors the path in a built-in deck (or hand-edited JSON). The editor now *previews* a same-origin image path (`#buildMediaCell`), but still cannot set one.
- Service-worker precaching of the files is out of scope; a first play or show needs the network (or the file in the deploy). #76 (pre-render built-ins as Tier 0 clips) is the natural home.
