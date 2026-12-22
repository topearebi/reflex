# Reflex roadmap

The order to pull Ready cards. Epics are on the board (native `#nn` IDs). Last confirmed 2026-12-21 (v28, `main` `e589149`); see the ops hub `work/reflex-deck-first.md`.

## Now

- Nothing sits in **Ready (Next Up)**. Next build candidate: **#54 Refine the modes so each one is clear and distinct** [epic #33] — Tope asked for it (2026-12-21); it likely needs options and copy, and maybe a mock of the mode chooser, before it meets Ready.

## Next

- **#16 Bolder homepage redesign, drill screen unchanged** [epic #32] — needs an approved mock first (the identity was designed with Impeccable); it cannot be built from code alone.
- **#22 Refresh the remaining stale sections of DESIGN_NOTES** [epic #35].

## Later

- **#48 Custom-domain cutover: serve reflex.topearebi.com from the Worker** — Backlog P3, not a priority (Tope, 2026-12-21).

## Answered decisions

- **#36 Decide the 15-clear "Sprint Cleared!" celebration** — answered 2026-12-21: **runs are infinite**; the celebration no longer marks a finite set, and its fate folds into #54. Record `docs/decisions/0007-runs-are-infinite.md`.

## Verify / dogfood

- **#20** Verify the Audio Flashcards hands-free loop on a real phone [epic #34].
- **#25, #26, #27, #28, #29, #31, #40–#47, #49–#53** — shipped; see the board and hub `work/reflex-deck-first.md`.

## Shipped / superseded

- **#23, #24** Decks declare what they can run — shipped, subsumed by #38.
- **#30** Remove the dead global strictness control — shipped v20 (re-scoped).
- **#37** Board-conventions starter kit — delivered.
- **#39** Spike: lock the card-model role/system vocabularies — answered.

## Epics

- **#32** Home: deck-first structure and a bolder identity
- **#33** Modes, launches and strictness: honest and capability-driven
- **#34** Audio and progress: exposure versus mastery
- **#35** Library and docs: leaner settings, current documentation
- **#38** Card model v2: typed fields and system-driven grading
- **#71** Audio and voice engine: correct speech on every OS, device and deck (planning; stories #72–#76, folds in #55)
