# 0012 There is no hint: the front is a cue set

2026-12-25 · Decided by Tope · Card: #132

Replaces: none (supersedes the hint model in #100 and the #82/#83/#84 hint work) · Replaced by: none

## Context

The faces model (#100) had three faces: **front**, **answer** and **hint**, where the hint was a
derived subtitle — `context || meaning` — shown under the cue, with on/off toggles
(`prefs.defaultShowHints`, `#sessionShowHints`, `#btnHintToggle`). Tope (2026-12-25): "I think the
hint field may be a misnomer. instead of specifying specific behaviour for hints. lets streamline
the system. I can't think of any use cases that require hints that isn't already covered in
multiple fields, having multiple fronts. showing answers on the back etc."

Once the front can hold more than one field and the back shows every field, a separate "hint" adds
nothing: a clue is just a field chosen to be shown on the front. The only things the hint added
were a toggle and a leak-suppression rule — both belong to the cue set.

## Decision

- **There is no hint face.** The **front is a cue set** — one or more of the deck's fields shown
  before the attempt. The **back shows every field** of the card.
- The **`context` role stays** as a field role (supporting text); it is simply a field a learner
  may put on the front.
- **Retire** the hint toggles (`prefs.defaultShowHints`, `#sessionShowHints`, `#btnHintToggle`) and
  the `context || meaning` fallback.
- The **cue-set leak rule** replaces hint suppression: a cue field that equals the answer is
  **blocked**; a cross-field leak **warns**, evaluated over the pool (and on the masked sentence
  front for cloze).
- This **un-parks multi-field fronts** for #100: the front is a list, each field rendered by its
  system.

## Consequences

- #100's story list loses the hint-model stories; **#82/#83** (hint) were already absorbed and are
  superseded; **#84** (the hint toggle) becomes obsolete.
- The multi-field-front section of `specs/100-card-faces.md` becomes in scope.
- Where a clue was a hint, it is now a field on the front; the `context` field is how authors write
  supporting text.
