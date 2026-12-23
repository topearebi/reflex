# #118: Review — flip the card face (tap to toggle, Reveal becomes Cue)

Status: built · Epic #102 · Last verified against: repo `main` `ddeac58` (v54, built on branch `opencode/118-review-face-toggle`)
Decisions: `docs/decisions/0010-modes-drill-and-review.md` (Review absorbs the card; front then back; auto or manual). Tope, 2026-12-23: the return-to-front term is **Cue**; a re-reveal **speaks every time**; the Reveal button **toggles its label** rather than disappearing.
Related: #114 (manual player) · #100 (faces) · #103 (replay) · #111 (uncelebrated sprint) · #117 (accessibility) · spec `specs/102-review-player.md`.

## The card             (copied from issue #118; never edit here — change the card, then recopy)

Parent: #102 (epic) · Spec: `specs/118-review-face-toggle.md` (written when the card is picked up) · Relates to: #114, #100, #103, #111, #117

**Story:** As a learner in manual Review, I want to flip the card back to the front and return to the back with a tap, and a button that says what it will do, so that I can check the cue without leaving the card or moving through the deck.

**Outcome:** Manual Review's card is a **toggle**. Tapping the revealed back returns to the front; tapping the front reveals the back. The **Reveal** button no longer disappears when the back shows — it becomes **Cue** (the word for returning to the front). Auto Review is unchanged.

**Acceptance criteria**
- [ ] Given manual Review on the front, a tap on the card reveals the back (unchanged) and speaks it.
- [ ] Given manual Review on the revealed back, a tap on the card returns to the front (hides the answer block) and does not move the history cursor.
- [ ] The player's primary button reads **Reveal** on the front and **Cue** on the revealed back; it stays visible in both states and its label swaps with the face.
- [ ] Reveal/Cue toggling moves no history entry, writes no exposure and does not change the HUD count; exposure stays once per card per session on the first reveal.
- [ ] Every show of the back speaks the card (a re-reveal after Cue speaks again); Cue stops any speech in flight.
- [ ] Manual stays timer-free: neither Reveal nor Cue arms a timer.
- [ ] The tap-surface hint follows the face in manual ("Tap to reveal" on the front, "Tap to cue" on the back).
- [ ] In auto pace, tapping a revealed card still advances (tap-early) and no Cue control is shown; #108/#109/#110/#114 browser specs still pass.
- [ ] A player control click still reaches neither the tap surface nor the "Hold 2 seconds to unlock" toast.

**Out of scope:** auto pace and Pause/Play (#115); pacing settings (#116); the accessibility pass (#117); the multi-field reveal and face selection (#100); replay (#103); the kid lock (#106).

**Constraints:** no new dependencies; reuse `RouteController`/`RecallEngine`; Review stays unscored; no `prefs.decks[id].mode` use; bump the shared release number.

**Decisions already made:**
- The return-to-front term is **Cue** (Tope, 2026-12-23).
- A re-reveal **speaks every time** (Tope, 2026-12-23).
- The Reveal button **toggles its label** rather than disappearing (Tope, 2026-12-23).
- Tope's dogfood feedback on #114; carded as a new story under epic **#102** (it supersedes #114's control-per-state line "revealed manual = Next / Previous" → "Next / Previous / Cue").

**Context:** #114 is built on branch `opencode/114-review-manual-player` (v51, not merged). `RouteController.revealCard` (`js/routes.js`) sets `phase = "revealed"`; `handleTapSurface` is a no-op on a revealed card in manual. The app renders `#cardReveal` on the `card-revealed` event, and `renderReviewControls` (`js/app.js`) hides Reveal and Skip when revealed. Add a `hideCard()` inverse and a `card-hidden` event; the app re-renders the control label and the hint (`syncReviewHint`).

**Verification**
- Command: `npm test` and `npm run test:browser`
- Test scope: shared `js/routes.js`/`js/app.js` with a visible effect → the full browser suite.
- Required tests: one per criterion.
- Proof in the merge commit: one line per criterion naming the passing test.

**Risk and rollback:** low — a control/face change only. Revert the commit.

**Dependencies:** Blocked by: #114 · Blocks: none

**Definition of Done:** see `wiki/products/product-board.md` (Definitions) in the ops hub

**Audit log**
- 2026-12-23: OpenCode (deepseek-v4.1-flash) carded from Tope's dogfood feedback on #114; held (not built).

## How it happens now    (files and lines, checked in the code at `ddeac58`, v54)

`#114`–`#117` (epic #102) are merged. The manual Review player (#114) and the auto player (#115) sit on `RouteController` (`js/routes.js`), with the app's chrome in `renderReviewControls`/`syncReviewHint` (`js/app.js`). The number is v54 today; this card changes `js/routes.js`, `js/app.js` and `index.html`, so it bumps to **v55**.

- **The face.** `RouteController.phase` is `"answering"` (the front) or `"revealed"` (the back) (`js/routes.js:216`, `mountCard` sets `"answering"` at `:423`, `revealCard` sets `"revealed"` at `:695`). There is **no inverse**: nothing ever returns a revealed card to its front except a new deal (`mountCard`).
- **`revealCard`** (`js/routes.js:690-702`): clears the front timer, sets `phase = "revealed"`, calls `audio.playCurrent(card, "reveal")` (which stops any in-flight speech first), fires `card-revealed`, and — only when `isPlaying()` (auto playing) — arms the hop. In manual/auto-paused it returns after the event.
- **Tap surface** (`js/routes.js:577-599`): `handleTapSurface` debounces 200ms, then on `"answering"` reveals while `playing || pace === "manual"`; on `"revealed"` **only** `playing` advances (tap-early) — so in manual a revealed tap is a **no-op**.
- **The app's reveal handler** (`js/app.js:508-529`): on `card-revealed` it shows `#cardReveal` (`el.reveal.hidden = false`), instils the answer text, syncs the hint, writes exposure once (`markRevealed` → `sessionCardsSeen++` + `store.recordSeen`), and re-renders the controls. There is **no `card-hidden`** listener.
- **`renderReviewControls`** (`js/app.js:668-711`): the primary button is `el.btnReviewReveal`; `el.btnReviewReveal.hidden = revealed || playing` (`:693`), so **it hides on a revealed card** in every pace. `#btnReviewSkip` hides on `revealed`; Next/Previous follow the state table; `#117` added focus retention.
- **`syncReviewHint`** (`js/app.js:750-762`): manual reads `"Use Next or Previous"` when `revealed`, else `"Tap to reveal"`.
- **`reviewReveal()`** (`js/app.js:764-768`): returns early when `phase === "revealed"`, so the button can only reveal, never hide.
- **Markup** (`index.html:169-176`): `#btnReviewReveal` is a native `<button …>Reveal</button>` in `#reviewControls`, DOM order Reveal, Next, Previous, Skip, Pause, Play (the focus order #117 pinned).

**Gaps against the card.** Manual Review cannot return to the front without leaving the card (Next/Previous/Skip only), the primary button vanishes on the back, the hint points at the controls instead of a tap, and there is no `hideCard()`/`card-hidden` inverse. Auto is already correct (a revealed tap advances) and must not change.

## Steps

1. **`js/routes.js` — a `hideCard()` inverse.** Add `hideCard(mode = "tap")` beside `revealCard`: cancel any pending advance, clear the pacing timer, set `phase = "answering"`, stop speech in flight (`audio.stopAll()`), and dispatch a new **`card-hidden`** event with `{ card, mode }`. It moves no history entry, writes no exposure and leaves the HUD alone — it is a pure face change.
2. **`js/routes.js` — the tap toggles in manual.** In `handleTapSurface`, on `"revealed"`: if `playing` keep the tap-early advance (auto unchanged, #115); **else if `pace === "manual"` call `hideCard("tap")`**; else (auto paused) nothing, as before.
3. **`js/app.js` — listen for `card-hidden`.** Hide `#cardReveal` (`el.reveal.hidden = true`), resync the hint and re-render the controls. No engine `card` event fires, so the prompt, image and cursor stay put.
4. **`js/app.js` — the primary control toggles its label.** In `renderReviewControls`, keep the auto rule (`el.btnReviewReveal.hidden = auto && (revealed || playing)`, so no Cue shows in auto), and in **manual** leave it visible on both faces; set its text to **`"Cue"` on `revealed`** in manual only (`!auto && revealed ? "Cue" : "Reveal"`). `reviewReveal()` toggles: `revealed` → `hideCard("manual")` (guarded to manual), else `revealCard("manual")` (so the primary control is Reveal/Cue like the tap).
5. **`js/app.js` — the hint follows the face.** `syncReviewHint`: manual → `"Tap to cue"` on `revealed`, `"Tap to reveal"` on the front (was `"Use Next or Previous"`).
6. **`index.html`** — no markup change; the primary button keeps its id and native-button form (its text is set at render). **Bump the shared release number** to **v55** in `index.html` (`css/app.css?v=`, `js/app.js?v=`), `js/app.js` (`sw.js?v=`), `sw.js` (`CACHE_NAME = "reflex-v55"`) and the tests that pin it (`tests/authoring.test.mjs`, `tests/integration.test.mjs`, `tests/language_select.test.mjs`).
7. **Update the #114/#117 tests the change supersedes**, with a regression test each: the manual revealed hint (`"Use Next or Previous"` → `"Tap to cue"`), the manual revealed control set/Tab order (now leads with Reveal/Cue), the "Reveal hides when revealed" focus case (now the control stays; a control that still hides — Next at the history end — moves focus), and the revealed accessibility-tree snapshot (now names **Cue**, not Reveal).

## Tests                (one per criterion; unit in `tests/review_face_toggle.test.mjs`, browser in `tests/browser/review-face-toggle.spec.mjs`)

1. **Front tap reveals + speaks (AC1).** Unit: manual front `handleTapSurface()` → `phase === "revealed"` and exactly one `playCurrent(card, "reveal")`. Browser: manual Review, click/tap the stage on the front → `#cardReveal` shows.
2. **Back tap returns to front, no cursor move (AC2).** Unit: manual revealed `handleTapSurface()` → `phase === "answering"`, a `card-hidden` event fired, `engine.stepBack`/`stepForward` never called. Browser: tap the stage on the revealed back → `#cardReveal` hides and the prompt is unchanged.
3. **Primary button reads Reveal ↔ Cue and stays visible (AC3).** Unit: source guard that `renderReviewControls` sets `textContent = !auto && revealed ? "Cue" : "Reveal"` and keeps it visible in manual. Browser: on the front the button shows **Reveal**; after reveal it shows **Cue** and is visible; after Cue it shows **Reveal** again.
4. **No history move, no exposure, HUD steady (AC4).** Unit: calling `hideCard()` then `revealCard()` does not change `engine.history`/`historyCursor`, and a re-reveal's second `markRevealed(card)` is `false` (no second `sessionCardsSeen++`/`recordSeen`). Browser: reveal → Cue → reveal leaves the HUD `"N seen"` unchanged.
5. **Re-reveal speaks again; Cue stops speech (AC5).** Unit: reveal (play 1) → `hideCard()` (`stopAll` called) → reveal (play 2), two plays. Browser: the reveal→cue→reveal cycle keeps working (audio not asserted in-browser).
6. **Manual stays timer-free (AC6).** Unit: after `revealCard()` and after `hideCard()`, `_pacingTimer`/`_advanceTimer`/`_advanceCeiling` are all `null`, and a fake-timer advance past 4s fires nothing. (Extends the #114 guard to Cue.)
7. **Hint follows the face (AC7).** Unit: source guard for `"Tap to reveal"` / `"Tap to cue"`. Browser: the tap-surface text reads **Tap to reveal** on the front and **Tap to cue** on the back in manual.
8. **Auto unchanged; a revealed tap advances and shows no Cue (AC8).** Unit: auto playing, tap on `revealed` → `advanceCard("tap")`, `hideCard` never called; auto-paused, tap is inert; `renderReviewControls` still hides Reveal in auto (`auto && (revealed || playing)`) and never labels it Cue. Browser: auto tap-early still advances; the #108/#109/#110/#114/#115/#117 specs pass unchanged except the superseded manual-revealed cases above.
9. **Control clicks stay off the surface and the toast (AC9).** Unit: the existing `#reviewControls` `stopPropagation` + `#stage` toast-exclusion guards still match. Browser: Cue (like Reveal) triggers no "Hold 2 seconds" toast.

Plus the **superseded regression edits**: in `tests/review_player.test.mjs` the manual revealed hint expectation; in `tests/browser/review-player.spec.mjs` the revealed control set; in `tests/browser/review-accessibility.spec.mjs` the revealed Tab order, the focus-on-hide case and the revealed accessibility tree.

## Constraints          (only those not in AGENTS.md)

- No new dependencies; reuse `RouteController`/`RecallEngine`, the `sensory-flash` route and the existing control layer. Review stays unscored; `prefs.decks[id].mode` untouched.
- **Auto (#115) is not changed**: a revealed tap still advances (tap-early) while playing, and no Cue is shown in auto (playing or paused).
- `REVEAL_MAX_MS` and the pacing prefs (#116) are untouched.
- The primary control keeps its id and native-button form, so #117's focus retention and the live-region rule still hold; its label is its accessible name, and it sits outside `#card`.
- Any change under `js/`, `css/` or `index.html` bumps the shared release number (v54 → v55).

## Open questions

- None blocking.
