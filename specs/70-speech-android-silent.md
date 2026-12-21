# 70: Speech is silent on Android Chrome (cancel-then-speak and the AudioContext await)

Status: built · Last verified against: a187166 (main, v41, 2026-12-21)

## The card             (copied from the issue by hand; never edit the copy here — change the card, then recopy)

**Story:** As a learner on Android Chrome, I want a card to be spoken when I ask for it, so the speech feature is not silently dead on my phone.

**Outcome:** `playCurrent` reaches `speechSynthesis.speak()` on every browser: a suspended/pending `AudioContext` can never block speech, and an utterance is not queued in the same tick as a `cancel()`, which Chrome/Android drops.

**Context (verified in code and reproduced):** Tope, Android Chrome: audio is silent on every deck, and the card's speaker button (`#btnSpeak`, a user gesture) is silent too. Two code causes:
1. `playCurrent` (`js/audio.js`) calls `stopAll()` first, which always runs `speechSynthesis.cancel()`, and then calls `speechSynthesis.speak()` a moment later. Chrome (notably Android) drops an utterance queued in the same tick as a `cancel()`, so every card is silenced — including the button.
2. `playCurrent` does `await this.ctx.resume()` **before** the speech tier. If that promise never settles the call hangs and `speak()` is never reached. Reproduced in a harness with a suspended context whose `resume()` stays pending: result `TIMEOUT-no-speak`, 0 speak calls. Speech does not need the AudioContext.

Headless check confirms the code path is otherwise correct (the app calls `speak()` with the right text/`lang` when the context is running and there is no cancel race); the live `reflex.topearebi.workers.dev` serves v40 consistently.

**Acceptance criteria**
- [ ] With no Web Audio buffer, `playCurrent` does not wait on the `AudioContext` before speaking; a suspended or never-resolving context still reaches `speak()`.
- [ ] An utterance is never queued in the same tick as a `cancel()`: `stopAll()` cancels only when something is actually being spoken or pending, and the `speak()` call is deferred by a task after any cancel.
- [ ] Regression tests: a unit test where `ctx.resume()` never resolves still calls `speak()`; a unit test that an idle synth is not cancelled and that a needed cancel is followed by the utterance.
- [ ] No new dependency; the spoken text (`card.speech` first), voice, language and rate are unchanged.
- [ ] `npm test`, `npm run test:browser -- --workers=1` and `npm run lint` pass.

**Out of scope:** iOS/gesture speech priming and background-tab throttling (both #55); the voice-choice fallback (#65); voice/rate.

**Verification**
- Command: `npm test` and `npm run test:browser`; a phone check on Android Chrome (Audio Flashcards and the card speaker button sound).
- Test scope: visible effect in one area (`area/audio`).

**Dependencies:** Blocked by: none · Relates to: #55 (iOS audio unlock / throttling), #68 (the speaker button), #65 (voice selection).

**Audit log**
- 2026-12-21: OpenCode (deepseek-v4.1-flash) filed from Tope's Android Chrome report; reproduced the suspended-context hang in a harness.

## How it happens now    (files and lines, checked in the code)

- `playCurrent` (`js/audio.js:343-410`) opens with `this.stopAll()` (`:344`).
  `stopAll` (`:301-332`) always calls `speechSynthesis.cancel()` (`:326-330`) when a
  synthesizer exists, then `playCurrent` reaches `_playSpeechSynthesis` (`:405`)
  and calls `speak()` — a `cancel()` immediately before `speak()`, which
  Chrome/Android drops.
- `playCurrent` creates and resumes the `AudioContext` (`:354-361`) **before**
  choosing a tier. A `resume()` that never settles parks the whole call, so
  `_playSpeechSynthesis` is never reached. Reproduced: a suspended context whose
  `resume()` returns a pending promise gives `TIMEOUT-no-speak` and zero speak
  calls.
- `_playSpeechSynthesis` (`:483-536`) calls `this.speechSynthesis.speak(utterance)`
  synchronously (`:531`).
- `resumeContext` (`:158-170`) awaits `ctx.resume()` with no bound.
- Both callers are affected: `js/routes.js` `revealCard` (`playCurrent(card,
  "reveal")`) and `js/app.js` `#btnSpeak` (`playCurrent(card)`).

## Steps

1. In `playCurrent`, move the `AudioContext` create/resume into the Web Audio
   (Tier 1) branch, after the buffer is known, so the speech tier never waits on
   the context. A buffer-less card cannot hang.
2. Bound `resumeContext` with a short `Promise.race` timeout (timer `unref`'d), so
   a never-settling `resume()` cannot park playback.
3. `stopAll` cancels only when speech is actually live (`this.isSpeaking ||
   synth.speaking || synth.pending`); an idle synthesizer is left alone.
4. `_playSpeechSynthesis` queues `speak()` on the next task (`setTimeout(..., 0)`),
   clearing the timer on abort, so no utterance is issued in the same tick as a
   `cancel()`.
5. Bump the release v40 → v41 (`index.html`, `js/app.js`, `sw.js`, the version-pin
   tests) and add a `CHANGELOG.md` entry.

## Tests                (one per criterion)

- Criterion 1: `tests/audio.test.mjs` — a controller with a `resume()` that never
  resolves (and no buffer) still reaches `speak()`, guarded by a
  `Promise.race` so a pre-fix hang cannot stall the suite.
- Criterion 2: `tests/audio.test.mjs` — an idle synth records no `cancel()` before
  the utterance; a busy synth records `cancel` then the deferred `speak` (order
  asserted).
- Criterion 3-4: the tests above plus `npm run test:browser` (the stubbed
  `speechSynthesis` in `tests/browser/audio.spec.mjs` and
  `tests/browser/speak.spec.mjs` still see the utterance).

## Constraints          (only those not in AGENTS.md)

- One change in `js/audio.js`; no new dependency.
- The spoken text (`card.speech` first), the chosen voice, language and rate are
  unchanged.

## Open questions

- None. iOS gesture priming stays in #55; the Android fix here does not need a
  gesture prime (the button already is one).
