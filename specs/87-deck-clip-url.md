# #87: A deck can carry its own clip files (same-origin URL in an audio field)

Status: built · Last verified against: (branch `opencode/87-deck-clip-url`)

## The card

Parent: #71 (epic) · Enables: #76 · From: the English kids deck work (ops-hub `work/reflex-kids-deck.md`)

**Story:** As a deck author, I want a deck to reference its own audio clip files, so a deck with recorded sounds (such as phonics) ships complete instead of every clip being attached by hand, per device.

**Outcome:** An `audio`-system field value may be a same-origin relative clip path (for example `sounds/sh.m4a`) as well as a media id (`m_…`). The audio controller fetches the clip and plays it through the existing Web Audio tier; speech stays the fallback. Media-id behaviour is unchanged.

**Acceptance criteria**
- [ ] Given a card whose audio-field value is a same-origin relative path (not an `m_` id), when its audio plays, then the clip is fetched and played through the Web Audio tier.
- [ ] Given a card whose audio-field value is a media id, then playback is unchanged (local IndexedDB first, R2 mirror when online).
- [ ] Given an audio-field value that carries a scheme or is an absolute or protocol-relative URL (`http:`, `https:`, `//`), then it is not fetched and playback falls back to speech.
- [ ] In Audio Flashcards a sound card plays its clip on reveal rather than speaking the fallback (browser test with `speechSynthesis` stubbed).
- [ ] Given a card with no audio value, playback is speech as today.
- [ ] No new dependencies; the release version is bumped.

**Out of scope:** authoring or attaching a clip URL in the editor UI; service-worker precaching of the clip files; shipping the kids deck itself; the media upload path and R2.

## How it happens now

`cardView` exposes an audio-system field's value as `card.media` (`js/state.js:345-346,368`). `AudioController.playCurrent` fetches audio when `card.media || card.audio || card.audioUrl` (`js/audio.js`), and `_defaultFetchAudio` calls the injected `mediaResolver` first — `js/app.js` `resolveMedia` returns `null` for a value that is not a media id (`isMediaId`) — then falls back to `card.audio`/`card.audioUrl`, which `normalizeCards` drops (`js/state.js:430-444`). So before this change a deck could not carry a clip: the value had to be a media id whose bytes live in IndexedDB.

## Steps

1. `js/audio.js`: import `isMediaId` from `js/media-store.js`; add an exported `isSameOriginClipPath(value)` — non-empty, not a media id, not protocol-relative (`//`), and with no URI scheme (`/^[a-zA-Z][a-zA-Z0-9+.-]*:/`), so `http:`, `https:`, `data:` and `blob:` are refused.
2. `js/audio.js` `_defaultFetchAudio`: after the media resolver, if there is still no buffer keep `card.audio || card.audioUrl` and, when that is empty and `isSameOriginClipPath(card.media)`, fetch `card.media`. A failed fetch still throws into `playCurrent`'s catch, so speech remains the fallback.
3. Bump the release number v42 → v43 (`index.html`, `js/app.js`, `sw.js` and the pin tests).

## Tests

| Criterion | Test |
|---|---|
| 1 | `tests/audio.test.mjs` "#87 a deck clip path is fetched and decoded; a media id is resolved, never fetched"; browser `tests/browser/clip-url.spec.mjs` "the clip is fetched and played; speech is not used" |
| 2 | same unit test, media-id branch (resolver called, `fetch` not) |
| 3 | `tests/audio.test.mjs` `isSameOriginClipPath` unit test (schemes, protocol-relative `//`, backslash authority, embedded tab/C0, non-strings) and "#87 an absolute, protocol-relative or data URL is never fetched"; browser "an external clip URL is not fetched" |
| 4 | browser `tests/browser/clip-url.spec.mjs` "the clip is fetched and played; speech is not used" — asserts a real `AudioBufferSourceNode.start()` (decoded and played) and `window.__spoken.length === 0` |
| 5 | `tests/audio.test.mjs` "#87 a card with no audio value speaks and never fetches" |
| fallback | `tests/audio.test.mjs` "#87 a missing or failed clip falls back to speech, never a stray fetch" (an unresolved media id is never fetched as a URL; a 404 clip path speaks) |

- Command: `npm test` (298 pass) and `npm run test:browser -- --workers=1` (63 pass).
- Fixture: `tests/browser/fixtures/clip-deck.json`, with the WAV served by an intercepted route. The spec sets `serviceWorkers: "block"` because the app's service worker passes the clip request through and `page.route` does not intercept service-worker requests.

## Constraints

Server-free and offline-capable. The only fetch is same-origin, already allowed by CSP (`_headers`: `media-src 'self'`, `connect-src 'self'`). `isSameOriginClipPath` refuses a non-string, a media id, a `//` prefix, any scheme, control characters or a backslash (`fetch()` strips tabs and treats `\` like `/` for special schemes), and confirms the value stays on the document origin via `new URL(v, base)`. The TTS resolver (#64/#71) is untouched. The Web Audio tier is reused unchanged.

## Open questions

- Authoring a clip URL in the editor UI is out of scope here; the first consumer authors the URL in a built-in deck (or hand-edited JSON). Revisit if the editor must show/keep a URL value gracefully.
- Service-worker precaching of clip files is out of scope; a first play needs the network (or the file in the deploy). #76 (pre-render built-ins as Tier 0 clips) is the natural home.
