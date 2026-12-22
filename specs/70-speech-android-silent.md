# 70: Speech is silent on Android Chrome (cancel-then-speak and the AudioContext await)

Status: built · Reopened and re-fixed 2026-12-22 (see "Reopened" below). First fix a187166 (main, v41); this fix on branch `opencode/70-android-voice-match` (v42).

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

## Reopened 2026-12-22 — the real cause: the wrong voice, not the cancel timing

The v41 fix above was correct in its own scope but did not make Android speak;
the card's phone check failed during dogfood. Reproduced on Tope's **Pixel 10
Pro XL** (Android 17, Chrome 159, Google TTS) over `adb` + Chrome DevTools
(`connectOverCDP`), on the **live v41 build**:

| Deck | text | `lang` set | `voice` set | events |
|---|---|---|---|---|
| HSK 1 | 几 | `zh` | Assamese India `as_IN` | `start`+`end`, no error |
| French Top 500 | et | `fr` | Assamese India `as_IN` | `start`+`end`, no error |
| Yoruba | Ẹ kúùrọ̀lẹ́ | `yo` | Assamese India `as_IN` | `start`+`end`, no error |

The engine accepts the utterance and fires `start`/`end` with **no error**, yet
there is no sound: Android Chrome renders **nothing when `utterance.voice.lang`
and `utterance.lang` disagree**. Desktop Chrome and Firefox Android tolerate the
mismatch, so they play.

Cause: `_resolveSpeech` (`js/audio.js`) matched voice tags only as hyphenated
BCP-47 (`en-US`), but Android's Google TTS reports **underscore + `#script`**
tags — `as_IN`, `en_AU`, `zh_CN_#Hans`, `fr_CA`, `pt_PT`. So **every** lookup
missed, and the "no match" branch set the browser **default** voice (Assamese on
this device) while `lang` became the bare base. The real voices were present all
along (`zh_CN_#Hans`, `fr_CA`, `en_AU` — verified via `getVoices()`).

### Fix (branch `opencode/70-android-voice-match`, v41 → v42)

1. Add `normalizeVoiceTag(tag)`: lowercase, strip the `#script` suffix,
   `_` → `-`, trim trailing separators — so Android and desktop tags compare
   equal (`zh_CN_#Hans` → `zh-cn`).
2. `_resolveSpeech` matches on the normalised tag (exact → base → prefix) and
   **only ever sets a language-compatible voice**. With no match it keeps the
   spoken locale and leaves `utterance.voice` **unset**, letting `lang` drive
   the engine — the forced default voice is gone.
3. Unchanged: the spoken text (`card.speech` first), the spoken locale,
   `toSpokenLocale`, the rate, and the #70 cancel/context behaviour (still
   correct and required — the deferred `speak()` is not the defect).

### Tests

- `tests/audio.test.mjs`: `normalizeVoiceTag` folds the Android tags; a mocked
  device voice list (`as_IN` default + `en_AU`/`fr_CA`/`zh_CN_#Hans`) resolves
  `zh-Hans`/`en`/`fr` to the *matching* voice and a no-voice language (`yo`) to
  **no voice**; the two #65 tests that asserted the old "force the default
  voice" fallback are revised to the new rule.
- On-device: the same CDP probe on the fixed build shows the matching voice
  (`zh_CN_#Hans`) rather than the Assamese default.

## Open questions

- Yoruba has no installed voice on Tope's Pixel (`yo` absent from
  `getVoices()`); the fix stops forcing the wrong voice, and audibility there
  depends on installing a Yoruba TTS voice (fold into the voice-availability /
  install UX of the audio-engine epic).
- A fuller cross-platform voice engine (tag/region nuances, availability +
  install guidance, optional neural-voice tier) is a follow-on epic; this card
  stays the surgical fix.
- iOS gesture priming stays in #55.

