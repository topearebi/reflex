# 0008 Modes: two axes, a chosen sprint size, and daily freshness

2026-12-21 · Decided by Tope · Card: #54 (build); #36

Replaces: none · Replaced by: none

## Context

#54 asked how to make the modes clear and distinct with infinite runs (#36) and
how the 15-clear "Sprint Cleared!" celebration resolves. Tope chose **Option A**
(mechanic × run-length) and added: rename Speed Sprint → **Recall**; let users
**choose the sprint size**; the engine **stores cards seen that day**, so that
across repeated short sprints over the whole pool a card seen more that day comes
up less; and **Zen is fully silent**.

## Decision

- **Two axes (Option A).** A **mode** is the mechanic — **three modes**:
  **Recall** (no variant: the **Card sides** control picks Front/Back and Recall
  follows the typed field), **Cloze** (option blank: the deck's word / the least
  practised), **Audio Flashcards**; a **run** is **Zen** (endless, default) or
  **Sprint** (gated). Speed Sprint → **Recall**; Native Typing is Recall driven by
  the Card sides control (the route follows the typed field, IME when it needs
  composing); Grammar Gym is the least-practised-token blank of Cloze (chosen
  2026-12-21: "A is the tightest and clearest").
- **Rename Speed Sprint → Recall.**
- **The user chooses the sprint size** (N cards; a small set of choices, e.g.
  10 / 20 / 50 / the whole pool), remembered as a preference.
- **A sprint is gated:** it deals exactly N cards and ends with the summary sheet
  (the existing `#milestoneModal`, reframed as the sprint summary). **Zen is
  endless and fully silent** — no dialog, no toast.
- **Daily freshness.** The engine records the cards **seen that day** and weights
  a deal down the more a card has come up today, so repeated short sprints across
  sessions spread over the pool instead of repeating the same cards.
- **Scoring is unchanged**; Audio Flashcards stays exposure (#25) and is Zen only.

## Consequences

- **#36 resolves here:** runs are infinite by default, the summary belongs to a
  gated sprint, and Zen never interrupts.
- A new **day-scoped count** is persisted and resets at the local date change.
- The `#28` mode chooser gains a **run control** and a **sprint-size choice**;
  the hero CTA becomes "Start Recall" / "Start Recall · Sprint".
- Concrete mechanics (sprint-size list, the freshness curve, where the count
  lives and whether it syncs) are in `specs/54-modes-refinement.md`.
- Software and version: bumped with the build.
