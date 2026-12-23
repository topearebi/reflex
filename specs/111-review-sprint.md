# #111: Review — a gated sprint ends at its size and is not celebrated

Status: **built** · Epic #99 · Last verified against: repo `main` `00c2399` (v55)
Decisions: `docs/decisions/0010-modes-drill-and-review.md` (auto Review sprint is not celebrated), `docs/decisions/0007-runs-are-infinite.md`.
Related: #99 (modes and runs, story D) · #102 (Review player) · #108 (two modes) · #110 (runs).

## The card             (copied from issue #111; never edit here — change the card, then recopy)

**Story:** As a learner, I want an auto Review sprint to end at its size, so that hands-free review stops by itself — and it should not be celebrated.

**Outcome:** A gated **Review** sprint (auto or manual) deals exactly N cards and stops, with **no** summary; the app returns to the practice surface. Review banks no scored result. A Drill sprint still ends with the summary.

**Acceptance criteria**
- [ ] Given a gated Review sprint (auto or manual), then it deals exactly N cards and stops.
- [ ] Given the Review sprint stops, then **no** summary/celebration opens and the app returns to the practice surface (the deck-detail view).
- [ ] Given Zen Review, then it is endless (no `sprint-complete` after more than `max(2 × pool size, 15)` cards) and silent.
- [ ] Given a Drill sprint, then the summary still opens (unchanged).
- [ ] Given a Review session, then it increments exposure (`exposureOf`) and writes no mastery/scored result (`weight` unchanged).
- [ ] A browser spec runs **both** an auto and a manual Review sprint to N and asserts no summary appears and the practice surface is shown.

**Out of scope:** Review's player controls and pacing timings (#102); the faces (#100).
**Constraints:** no new dependencies; reuse `beginRun`/`sprint-complete`.
**Decisions already made:** Tope, 2026-12-23 — an auto Review sprint is not celebrated (reflex #99/#102; `wiki/decisions.md`).

## How it happens now    (files and lines, checked in the worktree at `00c2399`, v55)

- **Review is forced to Zen.** `js/app.js:941-955` — `beginRun()` computes `const sprint = this.store.runMode === "sprint" && !isReview;` (`:944`), so a Review run always gets `limit = 0` (endless) even when the learner chose Sprint. The run axis is otherwise fully built (#110): `RecallEngine.beginRun(limit)` (`js/engine.js:210-216`) and `next()` (`:317-340`) deal a gated set and emit `sprint-complete` once.
- **The summary is unconditional.** `js/app.js:1432-1434` — the `sprint-complete` listener calls `this.showMilestoneModal()` for every route. `showMilestoneModal` (`:1255-1264`) fills and opens the `#milestoneModal` sheet ("Sprint complete"). Nothing routes a Review sprint back to the practice surface.
- **The practice surface.** The deck-detail / mode-chooser surface (#28) is the `#practiceModal` dialog, opened by `openPractice()` (`js/app.js:1747-1753`), which shows the deck name, the Zen/Sprint control, the Auto/Manual control and the mode cards. `showHomeHub()` (`:885-901`) hides the stage, sets `document.body.dataset.view = "home"` and clears the Review history/timers/counter. The safety-hold exit already uses the pair `this.showHomeHub(); this.openPractice();` (`:497-498`) to "return to the deck-detail surface for the same deck".
- **Review is unscored and exposure-only.** `js/app.js:520-526` writes exposure on the first reveal (`this.store.recordSeen(card)`, `markRevealed`); `js/routes.js` banks no scored result for `SENSORY_FLASH` (`#recordScored` skips it). `js/state.js` keeps exposure in its own `seen` map (`recordSeen`/`exposureOf`/`seen`, `:870-889`) so it can never feed mastery; `weight` (`:844-849`) is written only by `record()` (`:891`), which Review never calls.
- **Zen Review.** `runMode === "zen"` gives `limit = 0`; `next()` never reaches its limit, so no `sprint-complete` and no summary. Confirmed by the #110 Zen bound test.

**Gap.** The only thing missing is the run rule: Review must be gated like Drill when Sprint is chosen, and its completion must return to the practice surface instead of opening the summary. Everything else (`beginRun`/`sprint-complete`, exposure, history) is already in place.

## Steps

1. **Let a Review sprint be gated — `js/app.js` `beginRun()`.** Drop the `&& !isReview` term so the run shape follows `store.runMode` for every route:
   `const sprint = this.store.runMode === "sprint";`. Review then gets the same `limit` as Drill (`min(size, pool)` for a size, the pool for **All**). Zen Review is unchanged (`limit = 0`).
2. **Return a completed Review sprint to the practice surface — `js/app.js` `sprint-complete` listener.** Branch on the active route: a **Review** sprint calls `this.showHomeHub(); this.openPractice();` (the deck-detail surface for the same deck, exactly as the safety hold does) and returns; a **Drill** sprint keeps `this.showMilestoneModal()`. `showMilestoneModal` therefore still has exactly one call site, so #110's guard holds.
3. **Keep everything else.** A Drill sprint's summary is unchanged; Zen Review stays endless and silent; a Review session still banks exposure on first reveal and no mastery/`weight`; the Review player controls and pacing are untouched (#102).

## Tests                (one per criterion)

- **C1 — a gated Review sprint deals exactly N and stops.** Unit: `RecallEngine` with `setHistory(true)` and `beginRun(3)` on a 5-card pool deals three, then `next()` (the Review advance path) sets `card = null` and emits `sprint-complete` once; a fourth `stepForward()` deals nothing more. Browser: an auto and a manual Review sprint on a 12-card deck with size 10 each deal exactly 10 (counted by `#cardPrompt` re-renders) and reach the practice surface with 2 cards still in the pool.
- **C2 — no summary and the practice surface is shown.** Unit (source): the `sprint-complete` listener branches on `SENSORY_FLASH`, routes it to `showHomeHub(); openPractice()`, and `showMilestoneModal` still has exactly one call site (inside the Drill branch). Browser: `#milestoneModal` is hidden and `#practiceModal` is visible after both an auto and a manual Review sprint.
- **C3 — Zen Review is endless and silent.** Unit: `beginRun(0)` with `setHistory(true)` keeps dealing past `max(2 × pool, 15)` and never emits `sprint-complete`; the app's `beginRun` gates a sprint only when `store.runMode === "sprint"`. Browser (existing #110 spec, unchanged): a Zen run never opens the summary.
- **C4 — a Drill sprint still opens the summary.** Existing #110 unit (the single `showMilestoneModal` call site) and browser ("a 10-card Drill sprint ends with the Sprint complete summary") stay green; a new unit case pins the Review branch's early return so only Drill reaches the summary.
- **C5 — Review banks exposure, no mastery/`weight`.** Unit: after a Review sprint the engine's cards are not recorded (`store.state.progress` stays empty) while `recordSeen`/`exposureOf` count the reviewed cards; `weight` is unchanged, and the route skips `#recordScored` on `SENSORY_FLASH`. Browser: after a Review sprint `localStorage.reflex_v3.seen` has entries and `progress` is empty.
- **C6 — the browser spec runs both paces.** `tests/browser/review-sprint.spec.mjs` runs an **auto** and a **manual** Review sprint to N (a 12-card deck, size 10, so N < pool) and asserts the exact deal count, no summary and the practice surface.

## Constraints          (only those not in AGENTS.md)

- No new dependencies; reuse `beginRun`, `sprint-complete`, `showHomeHub`/`openPractice`.
- Do not touch the Review player controls or pacing timings (#102), the faces (#100), the kid lock (#106) or audio/replay (#103).
- Any change under `js/` bumps the shared release number: v55 → **v56**.

## Open questions

- None blocking. The card fixes the run rule; #102 keeps ownership of pacing and controls.

## Build

- **Built** on `opencode/111-review-sprint` (base `00c2399`, v55 → **v56**). `beginRun()` no longer forces Review to Zen (`const sprint = this.store.runMode === "sprint";`), so a Review sprint is gated like Drill; the `sprint-complete` listener returns a Review sprint to the practice surface (`showHomeHub(); openPractice()`) and only a Drill sprint opens the summary.
- Tests: `tests/review_sprint.test.mjs` (5, one per criterion) and `tests/browser/review-sprint.spec.mjs` (2: an auto and a manual Review sprint on a 12-card deck with size 10, asserting the exact deal count, no summary and the practice surface) with `tests/browser/fixtures/review-sprint.json`.
- Independent review (agy/gemini-4-neon-high): first pass CHANGES NEEDED (the browser spec did not pin the exact deal count; a pool > N case was missing) → fixed and re-reviewed to **APPROVE** (`records/reviews/2026-12-23-card-111-review-a-gated-sprint-ends-at-its-size-an-gemini-4-neon-high-2.md`).
- **Merged** `--no-ff` to `main` `c6e2981` (2026-12-23) on Tope's go, and pushed (Workers Builds deploys); branch and worktree removed, card in **Verify / Dogfood**.

