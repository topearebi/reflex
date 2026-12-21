# 0002 Kid mode is a lock layer over any mode, deck chosen first

2026-12-21 · Decided by Tope · Cards: #29 (build), #28, #20

Replaces: none · Replaced by: none

## Context

"Kid mode" was welded to Audio Flashcards: the Home tile `#btnKidMode` jumped
straight into `SENSORY_FLASH` without a deck choice, and every lock/​chrome
behaviour keyed on the route (`js/routes.js:239-248,559-574`,
`js/app.js:343-366`). There was no way to pick what a child practises, and the
lock could not wrap another mode. The deck-first brief wants the lock as a
reusable layer with the deck chosen first.

## Decision

- **The lock is a layer, not a route.** `RouteController.locked` with
  `enterLock()`/`exitLock()`; it survives a `switchRoute`, so it can wrap the next
  mode. Chrome suppression (topbar/stats `inert`, `locked-stage`) and the safety
  glyph key on the lock. The audio-first stage (tap surface, pacing bar, HUD) stays
  keyed to the audio route.
- **Deck chosen first, entry on the #28 surface.** A "Kid mode · locked" launch on
  the deck-detail surface starts the selected mode locked for the current deck
  (default Audio Flashcards). The Home "Kid mode" tile opens that surface instead
  of jumping into a mode.
- **Unlock returns to the surface.** The 2s hold leaves the lock and returns to the
  deck-detail surface for the same deck (the drill stops); it no longer forces
  Speed Sprint.
- **The lock wraps whatever mode is selected** on the surface; the lock code is
  route-agnostic, so future modes need no new lock.
- **Scoring follows the mode.** No lock-specific scoring rule; `#recordScored`
  still skips only the exposure route (#25), and #26's exposure record is
  unchanged.
- **#20 is re-run after this merges** (it verifies this lock on a phone).

## Consequences

- A parent picks the deck (and mode) before a locked session; a child can be handed
  a chrome-free device that exits only on the 2s hold.
- Any mode can be locked without touching the lock code; a locked typing mode still
  types (the input is only disabled by the audio stage, not the lock).
- The lock no longer changes the mode, so the old `switchRoute(REFLEX)` on unlock is
  gone; the app restores chrome and opens the surface.
- A bug in the hold is the only exit from a locked device, so the hold path is the
  high-touch part of any later change.
