# #110: Runs — Zen/Sprint with a chosen size; only sprint completion is celebrated

Status: **built** · Last verified against: repo `main` (v49, #109) · Epic #99, story C.
Decisions: `docs/decisions/0010-modes-drill-and-review.md` (the run axis is kept; only sprint completion is celebrated), `docs/decisions/0007-runs-are-infinite.md` (runs are infinite by default; a gated sprint is the only finite run).
Related: #54 (built the run axis), #108 (the two modes), #111 (the uncelebrated Review sprint — out of scope here).

## The card             (copied from the issue; never edited here — change the card, then recopy)

**Story:** As a learner, I want to choose Zen (endless, silent) or Sprint (a gated set of my chosen size), so that I control the session length — and only a finished Drill sprint is celebrated.

**Outcome:** The run axis stays beside the modes: **Zen** (endless, silent) and **Sprint** (gated, a chosen size), with a celebration **only** at the completion of a **Drill** sprint — never in Zen and never every N clears. (An uncelebrated Review sprint is #111.) Largely built by #54; this card confirms it under Drill.

**Acceptance criteria**
- [ ] Given the practice surface, then a **Zen | Sprint** control and a size select (**10 / 20 / 50 / All**) are shown; defaults Zen, size 10.
- [ ] Given a **Drill** Sprint, then the engine deals exactly N cards and ends with the summary sheet ("Sprint complete").
- [ ] Given a Drill run, then the summary opens **only** on `sprint-complete` — never in Zen and never every-N. (The uncelebrated Review sprint is #111.)
- [ ] Given **All**, then the whole pool is dealt once; a size larger than the pool deals the pool once.
- [ ] Given Zen, then the run is endless (no `sprint-complete` after more than `max(2 × pool size, 15)` cards) and silent.
- [ ] The chosen run and size persist as preferences.
- [ ] A browser spec shows a 10-card Drill sprint ending with the summary, and a Zen run that never opens it.

**Out of scope:** the Review sprint rule (#111); the mode names, hero CTA and badge copy (#108); Review's pacing and timings (#102).
**Constraints:** no new dependencies; keep `prefs.run`/`sprintSize` and the `sprint-complete` event.
**Decisions already made:** Tope, 2026-12-23 — runs kept; only sprint completion is celebrated (ADR `0010`); `0007` runs are infinite.

**Context:** `js/state.js` `runMode`/`sprintSize`; `js/engine.js` `beginRun`/`sprint-complete`; `js/app.js` `renderRunControl`/`beginRun`/`showMilestoneModal`. Spec §2.

## How it happens now    (files and lines, checked in the code at 41ac194)

- `js/state.js:723-743` — `get runMode` reads `prefs.run?.mode` (`"sprint"` else `"zen"`), `get sprintSize` reads `prefs.run?.size` (default 10, `0` = All), `setRun(mode, size)` writes both and dispatches `run-changed`. Persisted through `save()`.
- `js/engine.js:197-218` — `beginRun(limit)` stores `dealLimit` (0 = endless Zen) and resets `dealt`; `next()` emits `sprint-complete` (and stops, `card = null`) once `dealt >= dealLimit`, so a gated run deals exactly N.
- `js/app.js:628-639` — `beginRun()` computes the deal limit: `sprint = runMode === "sprint" && route !== SENSORY_FLASH`; `size > 0 ? Math.min(size, pool || size) : pool`; so **All** (size 0) deals the whole pool once and a size larger than the pool deals the pool once; Zen passes 0.
- `js/app.js:676-684` — `renderRunControl()` reflects `runMode`/`sprintSize` on `#runZen`/`#runSprint`/`#sprintSize`/`#sprintSizeField` (the size select hides in Zen). Bound at `js/app.js:1301-1312`.
- `js/app.js:1100-1104` — the `sprint-complete` listener calls `showMilestoneModal()`; `js/app.js:939-948` fills `#milestoneCards`/`#milestonePace`/`#milestoneStreak` and opens `#milestoneModal` ("Sprint complete"). The old **every-15** `% 15` trigger is already gone (#54).
- `index.html:271-283` — the `#runControl` group (Zen · endless / Sprint) and the `#sprintSize` select (10 / 20 / 50 / All); `index.html:576-601` the `#milestoneModal` sheet.

## Steps

This card **confirms** the run axis built by #54 under the two-mode model; the behaviour is already correct, so the change is a **guard**, not a rewrite:

1. Add the missing tests (unit + browser) that pin each acceptance criterion; no production code change was needed.
2. Write this spec and note the confirmation in the #99 spec's Build section.

## Tests                (one per criterion)

- **A (control + defaults).** Unit: `Store.runMode === "zen"` and `Store.sprintSize === 10` by default; `MODES`/`index.html` carry the Zen/Sprint control and the 10/20/50/All select. Browser: the run control shows Zen pressed and the size select hidden, then Sprint reveals it (existing `tests/browser/modes.spec.mjs`).
- **B (Drill sprint deals N, summary).** Unit: `engine.beginRun(N)` deals exactly N then emits `sprint-complete` once. Browser: a 10-card Drill sprint on a 12-card deck ends with `#milestoneModal` showing "Sprint complete" and `#milestoneCards` = 10.
- **C (only on sprint-complete).** Unit: the app has no `% 15` trigger and the summary is opened by the `sprint-complete` listener. Browser: a Zen run never opens `#milestoneModal`.
- **D (All and size > pool).** Browser: Sprint **All** on a 3-card deck deals the pool once (3 answers → summary); Sprint **50** on the same 3-card deck also deals the pool once (3 answers → summary).
- **E (Zen endless, silent).** Unit: a Zen engine (`beginRun(0)`) never emits `sprint-complete` after `> max(2 × pool, 15)` deals and keeps dealing. Browser: the Zen run stays on the stage with no summary.
- **F (persistence).** Unit: `setRun("sprint", 20)` persists; a reloaded `Store` reads it back. Browser: the run control keeps Sprint + size across a reopen (existing `tests/browser/modes.spec.mjs`).
- **G (browser sprint/Zen).** Covered by B/C/D above.

## Constraints          (only those not in AGENTS.md)

- No new dependencies; `prefs.run`/`sprintSize` and the `sprint-complete` event are unchanged.
- No production asset change → no version bump; tests only.
- The Review sprint rule (its size, no summary) is **#111**, not this card.

## Open questions

- None.
