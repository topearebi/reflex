# #114: Review — the manual player (Reveal / Next / Previous / Skip)

Status: built · Last verified against: repo `main` `4d6ba51` (v50, base) · Epic #102 · Version v50 → v51

Decisions: `docs/decisions/0010-modes-drill-and-review.md` (Review absorbs the card: front then back, auto or manual pacing, Reveal/Next/Previous; no typing, no grading; an auto Review sprint is not celebrated).
Related: #102 (epic) · #100 (faces) · #103 (audio/replay) · #106 (kid lock) · #108 (modes) · #109 (sentence blank) · #111 (Review sprint) · #115/#116/#117 (auto, settings, a11y) · #25/#26 (exposure) · #112 (no mode migration).

## The card             (copied from issue #114; never edit here — change the card, then recopy)

**Story:** As a learner, I want to move through Review myself — reveal a card, go Next and Previous, and skip one — so that I can take my own time.

**Outcome:** Review has a **manual** pace. The card shows the front; **Reveal** shows the card (today's `#cardReveal` block, `card.answer || card.script`) and plays the audio; **Next** and **Previous** move through a session history (Previous stops at the first, no wrap); **Skip** deals a fresh card without revealing. Review's exposure is written **once per card per session, on first reveal**. An **Auto/Manual** control lands here as a small control **beside the run control** (Zen/Sprint) — **not** a `MODES` option — defaulting to today's auto. (Full acceptance criteria: issue #114.)

## How it happens now    (files and lines, checked at `4d6ba51`, v50)

Two collaborators own a Review session: the app's `RecallEngine` (`js/engine.js`) deals every card, and `RouteController` (`js/routes.js`) owns the stage. Today Review is a single fixed loop **only**: `mountCard` arms a fixed 2.0s pacing timer (`PACING_COUNTDOWN_MS`), `handlePacingTimeout` → `revealCard` reveals + speaks + `scheduleAdvance`; a tap reveals/advances; there is **no manual pace, no Next/Previous/Skip, no history**. Exposure was written on **mount** (`js/app.js` `card` handler: `sessionCardsSeen++` + `store.recordSeen(card)`), and the app rendered a live cloze `<input>` on a sentence deck **even on Review** (`card.cloze` attaches regardless of route, `js/engine.js` `#prepareCard`). `prefs.decks[id].mode` is the strictness key and must not be reused (#112).

## Steps (as built)

1. **Engine history (`js/engine.js`).** New in-memory, Review-only state: `historyEnabled` (a flag the app sets per route), `history` (source cards), `historyCursor`, `revealedIds` (first-reveal track). `setHistory(enabled)`; `clearHistory()`; `markRevealed(card)` (true once per card per session); `canStepBack()`/`hasForward()`; `stepBack()` (stops at the first, no wrap) and `stepForward()` (walks the history, deals at the end). `next()` appends the dealt card at the cursor and **drops any forward branch** (Skip truncates); the history is capped to one pass of the pool, eviction only at the end (index 0 drops, cursor stays on the new deal). `beginRun` clears the history (not the flag); the engine's own `deck-changed` listener clears the history and `revealedIds` **before** it deals, so the new deck's first card is kept. `next()`'s Drill behaviour and signature are unchanged.
2. **Manual pace (`js/routes.js`).** `RouteController.pace` is session-only (`"auto"` | `"manual"`); `switchRoute` resets it to auto, so it is never left undefined. In manual, `mountCard` arms **no** pacing timer and `revealCard` arms **no** advance (but still reveals + speaks once). A tap on the front still reveals; a tap on the revealed card **does nothing** in manual. Auto is unchanged.
3. **App wiring (`js/app.js`).** The route-change handler calls `engine.setHistory(route === SENSORY_FLASH)` and clears the history when leaving; `beginRun` re-arms it and resets `sessionCardsSeen`; the `advance` handler calls `engine.stepForward()` **only** on Review (so an auto-advance from a revisited card never truncates the forward history) — Drill advances through its own engine path, and an extra `next()` there would double-deal its cards. Exposure now fires in the `card-revealed` handler, guarded by `engine.markRevealed(card)` (once per card per session); the mount block only hands the card to the route. On Review the cloze `<input>` is never rendered and no input takes focus — a sentence front renders `renderClozeGap(card.cloze)` (the sentence with the blank as a static gap) and `has-cloze` is cleared. `showHomeHub` (the safety-hold exit) clears the history, timers and counter. `RouteController.setPace` cancels or re-arms the auto timers when the pace changes, and the app's `syncReviewHint` writes the tap hint per pace and face.
4. **Controls.** `#reviewControls` is a fixed layer **above** `#sensoryTapSurface` (`z-index: 30`); each button stops propagation and the `#stage` toast listener excludes `#reviewControls`, so a button click neither taps the surface nor shows "Hold 2 seconds to unlock". `renderReviewControls` shows them per state in manual (front: Reveal / Next only with a forward entry / Previous / Skip; revealed: Next / Previous) and hides them in auto (auto's controls are #115). The Auto/Manual control (`#paceControl`) sits beside the run control on the #28 surface, shown only on Review, and never adds a `MODES` option. Manual hides the pacing bar and the tap hint reads "Tap to reveal"; the kid launch forces auto.
5. **Gap renderer (`js/cloze.js`).** New exported `renderClozeGap(clozeStructure)` renders the tokens non-interactively, with the target as a `.cloze-token--gap` span.

## Tests                (one per criterion)

Unit (`tests/review_player.test.mjs`, 19 tests): history records deals and `stepBack`/`stepForward` walk it and re-emit `card`; Previous stops at the first; Skip truncates the forward branch; a 1-card and a 2-card pool survive Previous-then-Skip; the history is capped to the pool and skips an out-of-pool entry; exposure is once per card per session (and clears on a new run); a new run clears the history but a second run still records it; a deck change clears the history and keeps the new first card; Drill grows no history; manual arms no timers (**fake timers past 4s**) and Reveal speaks once and does not advance; auto arms the pacing timer; the route resets pace and `setPace` cancels/re-arms it; app source assertions for the route flag, the Review-only advance wiring, exposure-on-first-reveal, cloze suppression, the control layer/toast exclusion, "not a MODES option", teardown, and the kid-launch auto.

Browser (`tests/browser/review-player.spec.mjs`, 9 tests; fixture `tests/browser/fixtures/review-player.json`): the Auto/Manual control shows only on Review and defaults to auto; manual Review reveals and moves with the controls only (Previous returns to the front); manual is timer-free past 5s; manual hides the pacing bar while auto keeps it; a button activates from the keyboard; a button click never toasts; a 1-card and a 2-card pool survive Previous-then-Skip; a sentence-deck front shows a gap with no input and no `{{c1::}}`.

Verification run: `npm test` 370 pass · `npm run lint` clean · `npm run test:browser` 93 pass.

## Constraints            (only those not in AGENTS.md)

No new dependencies; reuse `RouteController`/`RecallEngine`; Review stays unscored (`weight`/mastery unchanged); no `prefs.decks[id].mode` use; version bumped v50 → v51 across `index.html`, `sw.js`, `js/app.js` and the pinning tests.

## Open questions

- None blocking. Auto's own controls (Pause/Play, tap-early) are **#115**; a stored pacing default is **#116**; focus/ARIA is **#117**.
