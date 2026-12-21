# 0007 Runs are infinite

2026-12-21 · Decided by Tope · Card: #36 (decision); #54 (modes refinement)

Replaces: none · Replaced by: none

## Context

A card deals the deck pool in a loop with no end, but every 15th correct answer
opens the "Sprint Cleared!" modal (`#milestoneModal`) offering "Start Next Set",
which frames a run as a finite set that has been cleared. #36 asked whether to
keep, gate or remove that celebration.

Tope (2026-12-21): "The runs should be infinite. We need a ticket to refine the
modes so each one is clear and distinct. It may be that sprint is gated, but
there is a zen/infinite mode."

## Decision

- **Runs are infinite.** The default is a run with no set boundary and no
  "cleared" interruption.
- **A mode may be gated** (a finite round with a definite end) where that is the
  mode's whole point, but it is explicit and named, never the default.
- **There is a zen / infinite mode:** endless and interruption-free, no set
  boundary. (Name and shape are the modes refinement's to choose.)
- **The 15-clear "Sprint Cleared!" modal no longer marks a finite set.** Whether
  it is removed or reframed for a gated mode is resolved in the modes refinement,
  **#54** — together with making every mode clearly and distinctly named,
  described and scoped.

## Consequences

- #36 is answered (runs are infinite); the celebration's exact fate moves to #54.
- **#54 Refine the modes** owns the mode names/blurbs, the gated-vs-infinite
  split, the zen/infinite mode, and the closure of #36's celebration question. It
  likely needs options and copy, and maybe a mock of the mode chooser, before
  build.
- Scoring rules stand: exposure modes (Audio Flashcards) still bank no scored
  result (#25).
- Software and version: unchanged by this record.
