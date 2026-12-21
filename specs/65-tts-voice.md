# 65: Speech: choose a matching voice and map the language tag

Status: built · Last verified against: 1adf92b (main, v37, 2026-12-21)

## The card             (copied from the issue by hand; never edit the copy here — change the card, then recopy)

Parent: #64 (epic) · Spec: `specs/tts.md`

**Story:** As a learner, I want the app to speak in the right language with a good voice, so that Audio Flashcards and spoken answers sound correct instead of silent or wrongly accented.

**Outcome:** Speech sets a matching `voice` and a spoken-locale `lang`, so a Mandarin card is read by a Chinese voice and a deck that declares `zh-Hans` is not left silent.

**Acceptance criteria**
- [ ] The utterance language maps a script tag to a spoken locale (`zh-Hans` → `zh-CN`, `zh-Hant` → `zh-TW`); every other tag passes through unchanged.
- [ ] The controller reads `speechSynthesis.getVoices()` and re-resolves when `voiceschanged` fires, choosing exact tag → base language → language prefix → default, and sets `utterance.voice`.
- [ ] With no matching voice the card is still spoken, with the base language and the default voice (never silent; no error).
- [ ] The chosen voice is cached per language and re-resolved on `voiceschanged`.
- [ ] A unit test with a mocked voice list asserts the voice and lang chosen for `zh-Hans` (a `zh-CN` voice) and the no-match fallback; a browser spec with a stubbed `speechSynthesis` asserts `utterance.voice` and `utterance.lang`.
- [ ] No new dependencies; release version bumped.

**Out of scope:** language detection when none is declared (#66); pace (#67); the speak button (#68); the iOS unlock (#55).

**Constraints:** on-device `speechSynthesis` only; keep the existing text rule (`card.speech` first, never a romanisation or translation); no Worker.

**Context:** `js/audio.js` `_playSpeechSynthesis` (`:373-420`) sets only `utterance.lang` today and never calls `getVoices()`. `cardView` (`js/state.js:349-371`) sets `card.speech`/`card.lang` from the deck's speech field; the Mandarin decks' speech field is `zh-Hans` (`data/zh-hsk1.json`). The pre-#40 tag was `zh-CN`, so this fixes the silent-Mandarin report.

**Verification**
- Command: `npm test` and `npm run test:browser`.
- Test scope: visible effect in one area (`area/audio`).
- Required tests: one per criterion; the unit test with a mocked voice list is the primary.
- Proof in the merge commit: one line per criterion.

**Dependencies:** Blocked by: none · Relates to: #55 (iOS unlock), #46 (a media clip still plays when present)

**Audit log**
- 2026-12-21: OpenCode (deepseek-v4.1-flash) filed from Tope's accepted TTS recommendations.

## How it happens now    (files and lines, checked in the code)

- `js/audio.js` `_playSpeechSynthesis(card)` (`:373-420`) builds a
  `SpeechSynthesisUtterance`, sets `utterance.lang = card.lang || this.speechLang ||
  card.answerLang || "en"`, and calls `speak()`. It never calls
  `speechSynthesis.getVoices()`, never sets `utterance.voice`, and never listens
  for `voiceschanged`.
- The deck's speech field carries the tag. `js/state.js` `cardView` sets
  `card.lang` from `speechField.lang` (falling back to `deck.lang`); the built-in
  Mandarin deck declares `zh-Hans` (`data/zh-hsk1.json`, speech field `hanzi`).
  A browser with voices labelled `zh-CN` does not match `zh-Hans`, so it speaks
  with the wrong voice or stays silent (the pre-#40 tag was `zh-CN`).
- `playCurrent` (`:304-371`) reaches tier 2 speech when a card has no Web Audio
  buffer and carries `answer`/`prompt`/`script`. `js/routes.js` `revealCard`
  (`:567`) calls `playCurrent(card, "reveal")` in Audio Flashcards.
- Existing test `tests/audio.test.mjs` mocks `speak`/`cancel` only; it asserts
  the spoken text and `lang`. It has no `getVoices`, so the new resolver must
  tolerate a synth without it.

## Steps

1. Add a spoken-locale map: `zh-Hans` → `zh-CN`, `zh-Hant` → `zh-TW` (matched
   case-insensitively); every other tag is returned unchanged.
2. Add a voice resolver to `AudioController`:
   - `_getVoices()` wraps `speechSynthesis.getVoices()` (returns `[]` when the
     synth lacks it or throws).
   - `_resolveSpeech(locale)` returns `{ voice, lang }`, cached in a per-language
     `Map`: exact tag → a voice whose language is the base language → a voice
     whose language starts with `base + "-"` → the default voice (`voice.default`,
     else the first). With a match, `lang` stays the requested locale. With no
     match and at least one voice, `lang` is the base language and the default
     voice is used. With no voices at all, `lang` stays the locale and `voice`
     is left unset (the browser default still speaks).
   - `attachVoicesListener()` clears the cache on `voiceschanged` (via
     `addEventListener`, falling back to `onvoiceschanged`), so a late voice list
     re-resolves.
3. In `_playSpeechSynthesis`, map the declared tag to a spoken locale and apply
   `_resolveSpeech`: set `utterance.lang` and, when present, `utterance.voice`.
   Keep the text rule (`card.speech` first) untouched.
4. Bump the release version v36 → v37 (`index.html`, `js/app.js`, `sw.js` and the
   version-pin tests) and add a `CHANGELOG.md` entry.

## Tests                (one per criterion)

- Criterion 1 + 2 + 4: `tests/audio.test.mjs` — a mocked `speechSynthesis` with
  `getVoices()` and a fireable `voiceschanged`; a `zh-Hans` card with a `zh-CN`
  voice asserts `utterance.lang === "zh-CN"` and `utterance.voice === the zh-CN
  voice`; the choice is cached, and after adding the voice and firing
  `voiceschanged` it re-resolves to the `zh-CN` voice.
- Criterion 3: `tests/audio.test.mjs` — a voice list containing only an English
  default asserts the card still speaks (`status === "finished"`), with
  `utterance.lang === "zh"` (base language) and the English default voice.
- Criterion 5: `tests/browser/modes.spec.mjs` — an init script stubs
  `speechSynthesis`/`SpeechSynthesisUtterance`; starting Audio Flashcards on the
  Mandarin deck, revealing a card, asserts the recorded utterance carries the
  `zh-CN` voice and `lang === "zh-CN"`.
- Criterion 6: the version-pin tests (`tests/manage_library.test.mjs`,
  `tests/language_select.test.mjs`, `tests/authoring.test.mjs`,
  `tests/theme.test.mjs`, `tests/integration.test.mjs`) assert v37; no new
  dependency is added.

## Constraints          (only those not in AGENTS.md)

- On-device `window.speechSynthesis` only; the resolver must tolerate a synth
  with no `getVoices` (older mocks/tests) and a synthesizer that throws.
- The spoken text stays `card.speech` first, never a romanisation or translation.
- One small change in `js/audio.js`; no Worker, no new dependency.

## Open questions

- None. Voice choice is automatic (no picker), decided by Tope 2026-12-21
  (`specs/tts.md`).
