# Reflex roadmap

The order to pull Ready cards. Epics are on the board (native `#nn` IDs). Last confirmed 2026-12-22 (board review, `records/2026-12-22-reflex-board-review.md` in the ops hub); the order below is the review's recommendation for Tope to confirm.

## Now

The **drill/practice fixes** batch (Tope's 2026-12-22 reports plus the card-side review), then the speech engine:

- **#84** Drill: the hint toggle has no on/off state and does not persist
- **#85** Drill: reverse (swap) must only swap front and back, not change the drill
- **#81** Answer checking follows the chosen Back field's system
- **#82** Card hint: never show the answer as the hint
- **#83** Card sides: choose the hint field (after #82)
- **#77** Kid mode: make the child's launch the hands-free one

Then the speech engine, one step at a time: **#72** voice registry → **#73** → **#74** [epic #71].

## Next

- **#73** missing-voice availability + install guidance, **#74** Settings Speech surface, **#78** on-card missing-voice notice, **#79** speaking state + speak affordance, **#55** engine reliability, **#80** screen-reader spike, **#75** neural-voice spike [epic #71].
- **#56** Cloze: drill the weakest token [epic #33].

## Later

- **#22** Refresh the remaining stale sections of DESIGN_NOTES [epic #35].
- **#48** Custom-domain cutover: serve reflex.topearebi.com from the Worker — Backlog P3, not a priority (Tope, 2026-12-21) [epic #86].

## Answered decisions

- **#36 Decide the 15-clear "Sprint Cleared!" celebration** — answered 2026-12-21: **runs are infinite**; the celebration no longer marks a finite set, and its fate folds into #54. Record `docs/decisions/0007-runs-are-infinite.md`. (Recommend closing the card.)

## Verify / dogfood

- **#26** Progress on the deck card (exposure) and **#69** Flaky tests — shipped, awaiting Tope's close.

## Shipped / superseded

- **#23, #24** Decks declare what they can run — shipped, subsumed by #38.
- **#30** Remove the dead global strictness control — shipped v20 (re-scoped).
- **#37** Board-conventions starter kit — delivered.
- **#39** Spike: lock the card-model role/system vocabularies — answered.
- **#64** Speech (v37–v42) — closed by Tope 2026-12-22; #71 is its follow-on.

## Epics

- **#32** Home: deck-first structure and a bolder identity — children Done
- **#33** Modes, launches and strictness: honest and capability-driven
- **#34** Audio and progress: exposure versus mastery — children Done (bar #26)
- **#35** Library and docs: leaner settings, current documentation
- **#38** Card model v2: typed fields and system-driven grading — slices Done
- **#58** Console Index identity across the app — children Done
- **#64** Speech: high-quality text-to-speech — Done (closed)
- **#71** Audio and voice engine: correct speech on every OS, device and deck
- **#86** Platform and quality: hosting, the custom domain and the test suite
