# #67: Speech: a slow-speech option

Status: built · Last verified against: 4c5a495 (main, v38, 2026-12-21)

## The card

<!-- card:start -->
Copied from the card by `new-spec`. Do not edit here: change the card and run it again.

Labels: story, area/ui, area/audio

Parent: #64 (epic) · Spec: `specs/tts.md`

**Story:** As a learner, I want the spoken word slowed down when I need it, so that I can catch the sounds of an unfamiliar language.

**Outcome:** A single "Slow speech" Settings toggle slows every utterance, remembered across sessions; off keeps normal speed.

**Acceptance criteria**
- [ ] A Settings toggle "Slow speech" persists in `prefs` and applies a slower `rate` (e.g. 0.7) to every utterance; off uses the normal rate (1.0).
- [ ] The rate applies to both Audio Flashcards and the "Speak cards aloud" reveal path.
- [ ] The toggle reflects the stored value on load and survives a reload.
- [ ] A unit test asserts the rate on the utterance when slow is on and the normal rate when off; a browser test asserts the Settings control persists.
- [ ] No new dependencies; release version bumped.

**Out of scope:** voice selection and language mapping (#65); language detection (#66); the speak button (#68); a per-mode pace control.

**Constraints:** reuse the existing Settings preferences panel and stored prefs; no new dependencies.

**Context:** `js/audio.js` `_playSpeechSynthesis` (`:373-420`) sets no `rate` today. The audio preference lives in `prefs.audioEnabled` (`js/app.js:208-219`); the Settings checkbox is `#optAudio` (`index.html:379`).

**Verification**
- Command: `npm test` and `npm run test:browser`.
- Test scope: visible effect in one area (`area/audio`).
- Required tests: one per criterion.
- Proof in the merge commit: one line per criterion.

**Dependencies:** Blocked by: none · Build order (epic #64): after #65
<!-- card:end -->

An empty section means nothing beyond the card and AGENTS.md.

## How it happens now

- `js/audio.js` `_playSpeechSynthesis(card)` builds a `SpeechSynthesisUtterance`,
  sets `lang` (#65/#66) and, when found, `voice`, then speaks. It never sets
  `rate`, so every utterance plays at the browser default (1.0).
- Sound is one stored preference, `prefs.audioEnabled` (`js/app.js:208-220`),
  bound by `bindAudio()` to `#optAudio` (`index.html`) and applied by
  `applyAudioPref()` (`setAutoplaySetting` + `setSpeechLang`). `applyAudioPref`
  runs on load (`loadDecks`, `js/app.js:241`) and `renderSettings()` reflects the
  checkbox.
- Settings is preferences only since #31/#60: `#panelOptions` holds Appearance
  and Session Preferences (`#optDefaultHints`, `#optAudio`). `prefs` lives in the
  store state (`js/state.js`, `STORAGE_KEY = "reflex_v3"`) and `store.save()`
  persists it.
- Both the drill and the "Speak cards aloud" reveal path reach
  `_playSpeechSynthesis`, so one rate on the utterance covers both.

## Steps

1. `js/audio.js`: export `SLOW_SPEECH_RATE = 0.7`; add a `speechRate` field
   (from `options.speechRate`, default 1), `setSpeechRate(rate)` (a non-positive
   or non-numeric rate falls back to 1) and `getSpeechRate()`; set
   `utterance.rate = this.speechRate` in `_playSpeechSynthesis`.
2. `index.html`: add a `#optSlowSpeech` checkbox in Settings → Session
   Preferences, after `#optAudio`.
3. `js/app.js`: import `SLOW_SPEECH_RATE`; register `el.optSlowSpeech`;
   `bindAudio()` gains a change listener → `setSlowSpeech()`; `setSlowSpeech()`
   stores `prefs.slowSpeech` and saves; `applyAudioPref()` sets the rate
   (`slow ? SLOW_SPEECH_RATE : 1`) and reflects the checkbox; `renderSettings()`
   reflects it too.
4. Bump the release version v38 → v39 (`index.html`, `js/app.js`, `sw.js` and the
   version-pin tests) and add a `CHANGELOG.md` entry.

## Tests

- Criterion 1 (rate on/off) + 2 (both paths): `tests/audio.test.mjs` — a
  controller unit test: the default rate is 1 and `SLOW_SPEECH_RATE` is 0.7;
  after `setSpeechRate(SLOW_SPEECH_RATE)` a mount play and a reveal play both
  carry `0.7`; `setSpeechRate(1)` restores `1`; a `0`/invalid rate falls back to
  `1`.
- Criterion 3 (persists, reflects on load): `tests/browser/manage.spec.mjs` — the
  Settings toggle is off by default; checking it writes
  `prefs.slowSpeech === true` and it is still checked after a reload.
- Criterion 4: the unit test (rate) and the browser test (persistence) above.
- Criterion 5: the version-pin tests (`tests/manage_library.test.mjs`,
  `tests/language_select.test.mjs`, `tests/authoring.test.mjs`,
  `tests/theme.test.mjs`, `tests/integration.test.mjs`) assert v39; no new
  dependency.

## Constraints

- Reuse the existing Settings Preferences panel and stored `prefs`; the rate is a
  single controller property applied to every utterance (no per-mode control).
- `setSpeechRate` never lets a bad value freeze speech (falls back to 1).
- The change is one control in `index.html`, one property in `js/audio.js` and
  the existing preference plumbing in `js/app.js`.

## Open questions

- The slow rate is `0.7`, the card's example. It is one constant
  (`SLOW_SPEECH_RATE` in `js/audio.js`) that Tope can change.
