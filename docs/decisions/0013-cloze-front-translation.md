# 0013 A cloze front shows the sentence and its translation

2026-12-25 · Decided by Tope · Card: #133

Replaces: none · Replaced by: none

## Context

In a cloze drill today the learner sees only the target sentence with its blank and must guess the
missing word. ClozeMaster and similar tools show the **native-language translation of the whole
sentence** on the front, so the missing word is contextualised rather than blind-guessed. Tope
(2026-12-25): "for cloze sentences, the target language is shown with the cloze, and the native
language is translation of the sentence is shown in full to allow the user contextualise the
missing word." And: "the back of the cloze would actually show the full sentence without the cloze
which it already does. and keep the translation displayed as well."

## Decision

- A **cloze/sentence card's front is a cue set** (see `0012`): the **target sentence, masked** (one
  blank) **plus its native-language translation in full**.
- The **back shows the full sentence without the cloze** and **keeps the translation displayed**.
- The translation is a **paired field on the sentence card** (its own field, role `meaning` /
  `context`; the exact id is the format's), shown as part of the cloze cue — **not** the graded
  answer (the answer is the blank, author-validated, #56/#109).
- The translation is **not** governed by any hint toggle (there is none, `0012`) and is **exempt
  from the "must not contain the answer" suppression** — it is the cloze's context.
- On a **word** card (or a sentence card with no validated blank) this does not apply; it renders
  as direct recall.

## Consequences

- Sentence decks (**#96** English Reading, the built-in `bilingual-cloze`, and the French grammar
  deck #129) need a translation field authored per card.
- #100's story list gains a **cloze-front** story; the cue-set model carries it.
- `specs/100-card-faces.md`'s sentence/cloze mapping is updated to the two-field cue.
