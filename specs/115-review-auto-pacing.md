# #115: Review — auto pacing (Pause/Play, tap-early, the pacing bar)

Status: built · Last verified against: repo `main` `f2959cd` (v51, base) · Epic #102 · Version v51 → v52

Decisions: `docs/decisions/0010-modes-drill-and-review.md` (Review absorbs the card: front then back, auto or manual pacing, Reveal/Next/Previous; no typing, no grading; an auto Review sprint is not celebrated).
Related: #102 (epic) · #100 (faces) · #103 (audio/replay) · #106 (kid lock) · #108 (modes) · #109 (sentence blank) · #111 (Review sprint) · #114 (manual player) · #116 (pacing settings) · #117 (accessibility) · #25/#26 (exposure) · #112 (no mode migration).

## The card             (copied from issue #115; never edit here — change the card, then recopy)

**Story:** As a learner, I want an auto pace that reveals after a set time and plays the audio, and I want to pause it, so that I can review hands-free and stop when I want.

**Outcome:** Review's **auto** pace: the front hold reveals the card and plays the audio; the back hold advances; **Pause** stops the timers and any speech, **Play** resumes; a tap reveals or advances early **while playing**; the pacing bar shows only in auto.

**Acceptance criteria**
- [x] Given auto Review, the front hold moves the card to revealed + audio; the back hold advances it. An **auto-advance from a revisited card** uses `stepForward()` (walks the history), not a fresh deal.
- [x] Given Pause, both timers are cancelled and any speech in flight **stops — including a `playCurrent()` still awaiting its fetch/context** (`js/audio.js:391-409`); Play re-arms the timer for the face showing (on `revealed` it uses the **silent** hold).
- [x] The advance path is gated on `flow === "playing"`, not only `phase === "revealed"` (`js/routes.js:578,581`), so a paused card does not hop.
- [x] Given a tap while playing, it reveals on the front and advances on revealed; a tap while paused does nothing.
- [x] **R13:** while auto is `playing`, **Previous is blocked/hidden** (and so are Reveal/Next); when auto is `paused`, Reveal/Next/Previous/Skip are available, and **stepping with any of them keeps flow `paused` and arms no timer** (unit: nothing fires).
- [x] Given auto, Skip advances without revealing, does not raise exposure, and is **hidden on `revealed`**.
- [x] The pacing bar is shown in auto-playing and hidden in manual and while paused; the auto controls appear here.
- [x] A browser spec runs auto Review hands-free and pauses/resumes.

**Out of scope:** the manual shell and the selector (#114); pacing settings (#116); accessibility (#117).
**Constraints:** no new dependencies; reuse `RouteController`; **keep today's `REVEAL_MAX_MS` behaviour unchanged** (the code already caps the speech-settle wait and adds the hold after, `js/routes.js`); **the `playCurrent` abort touches shared `js/audio.js`** (Drill's speak button and miss-reveal use it), so add a Drill regression test that speak and replay still work; bump the shared release number.

## How it happens now    (files and lines, checked at `f2959cd`, v51)

#114 gave Review a **manual** pace and an `Auto/Manual` control (session-only, default auto), an engine-owned history (`RecallEngine` `stepBack`/`stepForward`) and exposure written on the first reveal. Auto was still the single fixed loop: `mountCard` armed the 2.0s `PACING_COUNTDOWN_MS`, `handlePacingTimeout` → `revealCard` spoke and called `scheduleAdvance`, which armed the `REVEAL_MAX_MS` ceiling and the `REVEAL_HOLD_MS`/`REVEAL_SILENT_HOLD_MS` back hold. There was **no pause, no Play, no tap-early gating, no separate face/flow axes**, and the pacing bar was shown for any auto Review (`js/app.js` `applyRouteChrome` set it hidden only for manual). A `RouteController.pace` string was the only pacing state.

## Steps (as built)

1. **The flow axis (`js/routes.js`).** `RouteController` gains a second, independent state beside the face (`phase`): `flow` is `"playing"` or `"paused"`. `isPlaying()` returns true only when the route is Review, the pace is auto and the flow is playing. `switchRoute` resets both `pace` and `flow` to auto/playing, so a fresh entry always plays and leaving never leaves it stuck.
2. **Pause / Play (`js/routes.js`, `js/app.js`).** `pause()` sets `flow = "paused"`, clears the front timer, calls `cancelAdvance()` and `audio.stopAll()`, then dispatches `flow-changed`. `play()` sets `flow = "playing"`, re-arms the timer for the face showing via `#armForFace()` (front → the front hold; revealed → `scheduleAdvance(null)`, the **silent** back hold) and dispatches `flow-changed`. The app binds `#btnReviewPause` / `#btnReviewPlay` and re-applies the chrome on `flow-changed`.
3. **Flow-gated advance (`js/routes.js`).** `mountCard` arms the front hold only while `isPlaying()`; `revealCard` calls `scheduleAdvance` only while `isPlaying()`; `scheduleAdvance`'s `arm()` and its firing callback both require `isPlaying()`. A new `_advanceSeq`, bumped by `cancelAdvance`, invalidates a pending speech-settle continuation, so a stale `scheduleAdvance` (a reveal whose speech was still in flight when Pause→Play happened) cannot clobber a newer one.
4. **Tap-early (`js/routes.js`).** `handleTapSurface` reveals on the front while playing (or in manual, as before) and advances on a revealed card **only while playing**; a tap while paused does nothing.
5. **Abortable `playCurrent` (`js/audio.js`).** `playCurrent` arms an abort **before its first `await`** (the media fetch / `AudioContext` resume) and re-checks `pendingAborted` after each await, returning `{ status: "aborted" }` without ever starting playback. The tiers replace it with their own live abort once playback begins, and the silent path clears it. This is what lets Pause stop a `playCurrent` still awaiting.
6. **Controls (`js/app.js`, `index.html`, `css/app.css`).** `renderReviewControls` shows the layer whenever Review is on stage (and not locked), placing each button per state: while auto plays, **Pause** only (plus **Skip** on the front); manual or auto-paused, **Reveal / Next / Previous / Skip** (+ **Play**). Reveal/Next/Previous are hidden while playing; Skip is hidden on a revealed card; Previous is disabled at the first entry. `updatePacingBar` shows the pacing bar only while auto plays (stage view, Review, `isPlaying()`), so manual and paused hide it. `syncReviewHint` gives the paused hint ("Paused — use Play to resume"). The kid lock (#29) still hides the whole layer. The tap-hint lift moved from `body.review-manual` to `body.review-controls-on`.
7. **Skip in auto** deals through `engine.next()` (unchanged, #114), so it never reveals and never counts exposure; on a front the next card mounts and re-arms the front hold.

## Tests                (one per criterion)

Unit (`tests/review_auto_pacing.test.mjs`, 28): the front hold reveals and speaks then the back hold advances (fake timers); Pause cancels both timers, stops speech and no stale tick hops; **Pause with a live back hold cancels it and nothing hops**, and **Pause before the speech promise resolves arms no stale hold**; Play re-arms the front hold, and on a revealed card arms the **silent** hold (the stale spoken continuation is discarded via `_advanceSeq`); **`play()` is idempotent and `setPace()` ignores a re-click of the active pace**; tap-early reveals on the front and advances on revealed while playing; a tap while paused does nothing; an auto-paused Reveal arms no timer and keeps flow paused; `setPace("auto")` resumes / `setPace("manual")` pauses; leaving Review resets the flow; the kid launch leaves the flow playing. End-to-end through the same wiring the app uses (`engine` `card` → `mountCard`, `advance` → `stepForward`): an **auto-advance from a revisited card walks the history (no fresh deal)** and **stepping with Next/Previous/Skip while paused mounts no timer**. `pause`/`play` are no-ops off Review and in manual. A **Skip never marks the card revealed** (no exposure). Audio: `playCurrent` aborts while awaiting the media **fetch** and while the **AudioContext resume** is pending, and **a second `playCurrent` aborts the first pending play**; the **Web Audio** tier starts and aborts on `stopAll`; the **speech** tier resolves `finished` and a `stopAll` mid-speech aborts (the Drill regression the constraint requires); a completed silent play leaves no abort. App source assertions for the Pause/Play buttons, the flow-gated bar, the per-state visibility and the app's own `advance` → `stepForward` wiring.

Browser (`tests/browser/review-auto-pacing.spec.mjs`, 6; reuses fixture `fixtures/review-player.json`): auto Review runs hands-free (front hold reveals, back hold advances); Pause stops the loop and Play resumes it (nothing hops while paused, even past the ceiling); a tap reveals early while playing and is inert while paused; while auto plays Reveal/Next/Previous are hidden and Skip stays on the front and deals a fresh card; **auto-paused offers Reveal/Next/Previous/Skip + Play, steps with Next and Previous, and arms no hop** (deterministic: the card is paused before Start); **a tap on the front while paused does nothing**. The #114 browser test "manual hides the pacing bar; auto keeps it" was updated for the new auto controls (Pause shown, Reveal/Play hidden).

Verification run: `npm test` 398 pass · `npm run lint` clean · `npm run test:browser` 99 pass.

**Shared-code note (Drill, `js/audio.js`).** The abortable `playCurrent` is also a Drill change: a `playCurrent` still awaiting its fetch/context is now cancelled by `advanceCard`'s `stopAll()` instead of starting to speak after the card moved on. The speech-tier and Web-Audio tests exercise the tiers directly; Drill's own callers (the speak button, the miss-reveal) are unchanged in code and keep working.

Independent review: `records/reviews/2026-12-23-115-review-auto-pacing-pause-play-tap-early-the-fl-claude-sonnet-5-5.md` (claude-sonnet-5-5, round 1 CHANGES NEEDED) and its re-review `…-2.md` (round 2). Both rounds' findings were applied — a real Drill speech/Web-Audio regression test, the revisited-card advance, paused-state stepping, the `resumeContext` abort, the unsolicited `setPace("manual")` speech stop, clearing `activeAbort` on the early return, Pause with a live back hold, `play()`/`setPace()` idempotence, and the manual tap's `mode` back to `"tap"`. **One item is declined:** a browser test that distinguishes a revisited-card `stepForward()` from a fresh deal cannot be deterministic — with a two-card pool both land on the other card, and with three cards a fresh deal may pick either remaining card. The app's Review advance wiring is guarded by a source assertion and driven end-to-end by the unit test instead.

## Constraints            (only those not in AGENTS.md)

No new dependencies; reuse `RouteController`/`RecallEngine`; Review stays unscored (`weight`/mastery unchanged); no `prefs.decks[id].mode` use; `REVEAL_MAX_MS` unchanged; version bumped v51 → v52 across `index.html`, `sw.js`, `js/app.js` and the pinning tests.

## Open questions

- None blocking. The stored pacing durations are **#116**; focus/ARIA is **#117**; the kid lock's own per-mode rules are **#106**.
