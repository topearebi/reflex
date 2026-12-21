# #68: Speech: a speak button on the card

Status: built · Last verified against: aa1bff5 (main, v39, 2026-12-21)

## The card

<!-- card:start -->
Copied from the card by `new-spec`. Do not edit here: change the card and run it again.

Labels: story, area/ui, area/audio

Parent: #64 (epic) · Spec: `specs/tts.md`

**Story:** As a learner, I want a speaker button on the card so I can hear what is on it on demand, without leaving the drill.

**Outcome:** A speaker button on the drill card speaks the card's own side, using the same text, voice and language as the mode, without disturbing typing.

**Acceptance criteria**
- [ ] A speaker button on `#card` speaks the current card's own side (`card.speech`) on click, using the same text, voice and language as the mode.
- [ ] It is shown only when speech is enabled (`prefs.audioEnabled`) and `speechSynthesis` exists; it is hidden in Audio Flashcards.
- [ ] The button has a ≥44px target, is keyboard focusable, and activating it returns focus to `#answerInput` so typing is not disturbed.
- [ ] Pressing it again restarts the utterance (it stops any in-flight speech first).
- [ ] A browser spec asserts clicking it calls `speak` with the card's text and that `#answerInput` regains focus.
- [ ] No new dependencies; release version bumped.

**Out of scope:** the auto-speak behaviour of the modes (unchanged); voice selection and language mapping (#65); pace (#67).

**Constraints:** reuse the existing icon-button styling and tokens; keep the `#card` live region (`aria-live`) clean — the button sits outside the announced prompt; no new dependencies.

**Context:** the stage markup is `index.html:104-137` (`#card`, `#cardPrompt`, `#cardAnswer`, `#answerInput`, `#btnReveal`); the icon-button style is `#btnHintToggle` (`index.html:34`, `css/app.css` `.icon-button`). Speech is `js/audio.js` `playCurrent` (`:304`) / `_playSpeechSynthesis` (`:373`).

**Verification**
- Command: `npm test` and `npm run test:browser`.
- Test scope: visible effect in one area (`area/ui`) → that area's browser tests.
- Required tests: one per criterion.
- Proof in the merge commit: one line per criterion.

**Dependencies:** Blocked by: none · Build order (epic #64): after #65
<!-- card:end -->

An empty section means nothing beyond the card and AGENTS.md.

## How it happens now

- The stage (`index.html` `#stage`) holds `#card` (the
  `aria-live="polite" aria-atomic="true"` region), `.answer-row` (`#answerInput`,
  `#btnReveal`), the pacing bar and the help line. `#card` holds `#cardBadge`,
  `#cardImage`, `#cardPrompt`, `#cardHint` and `#cardReveal`.
- Speech is the `AudioController` (`js/audio.js`): `playCurrent(card)` calls
  `stopAll()` (cancelling any in-flight speech) then speaks `card.speech` (first)
  with the mode's voice, language and rate. The routes call it; there is no
  on-demand control on the card.
- Speech is one stored preference (`prefs.audioEnabled`); `applyAudioPref`
  (`js/app.js`) maps it to the controller's autoplay setting and reflects it in
  Settings. `applyRouteChrome(route)` sets per-route chrome and knows
  `Routes.SENSORY_FLASH` (Audio Flashcards).
- The current card is `this.engine.card`.

## Steps

1. `index.html`: wrap `#card` in `<div class="card-region">` and add `#btnSpeak`
   (an `.icon-button` with a speaker SVG and an `aria-label`) as a sibling of
   `#card`, so it sits outside the live region.
2. `css/app.css`: `.card-region { position: relative }` and
   `.card-region__speak { position: absolute; top: 10px; left: 14px; z-index: 5 }`
   (mirroring `#cardBadge`); the global `[hidden] { display: none !important }`
   handles hiding.
3. `js/app.js`: register `el.btnSpeak`; in `bindStage()` a click handler calls
   `audio.playCurrent(this.engine.card)` (which stops in-flight speech first) and
   refocuses `#answerInput`; add `updateSpeakButton()` — shown when speech is
   enabled, `window.speechSynthesis` is truthy, and the route is not
   `SENSORY_FLASH` — and call it from `applyRouteChrome` and `applyAudioPref`.
4. Bump the release version v39 → v40 (`index.html`, `js/app.js`, `sw.js` and the
   version-pin tests) and add a `CHANGELOG.md` entry.

## Tests

- Criteria 1, 3, 4: `tests/browser/speak.spec.mjs` — start Recall on the Mandarin
  deck and click `#btnSpeak`: the stubbed synth receives the card's own text (the
  hanzi prompt) with `lang === "zh-CN"`; focus returns to `#answerInput`; a
  second click cancels in-flight speech (restart); the button is ≥44px; it is
  keyboard focusable and Enter speaks then returns focus to the input.
- Criterion 2: the same file — the button is hidden in Audio Flashcards, hidden
  after speech is turned off in Settings, and hidden when `speechSynthesis` is
  unavailable (a second describe stubs it away).
- Criterion 5: the version-pin tests (`tests/manage_library.test.mjs`,
  `tests/language_select.test.mjs`, `tests/authoring.test.mjs`,
  `tests/theme.test.mjs`, `tests/integration.test.mjs`) assert v40; no new
  dependency.

## Constraints

- The button reuses `.icon-button` (≥48px) and ui-themes tokens only; it sits
  outside `#card` so the `aria-live` announcement is unchanged.
- Speech uses the existing controller (same text, voice, language and rate); no
  new dependency.

## Open questions

- None. Placement (card top-left, mirroring the badge) and the hide rules follow
  the card.
