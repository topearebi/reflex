# 130: French · Phrases — a built-in question-and-answer deck (for Review)

Status: built · Last verified against: <commit>

## The card

Parent: #127 (epic) · Spec: specs/130-fr-phrases.md

**Story:** As an adult beginner, I want question-and-answer pairs, so that in Review I see a French question, try to answer, then see the model answer.

**Outcome:** A built-in `format: 2` deck (`decks/fr-phrases/deck.json`, registered in `data/manifest.json`) with fields `question` (writing, `latin-diacritic`, `fr`), `answer` (writing, `latin-diacritic`, `fr`) and `english` (meaning, `en`). `defaultPair {prompt:["question"], target:"answer"}`, `speechField: "answer"` (the model answer is spoken on reveal). 64 cards in 8 scenario units: greetings, politeness, directions, café/restaurant, shopping, time and money, small talk, help.

**Acceptance criteria**
- [ ] The deck loads from the manifest and appears on Home under French; Review is offered.
- [ ] Each card has a `question` and a distinct `answer`; the front field is `question` and the answer field is `answer`.
- [ ] When a card is revealed, the model answer is shown and (with speech on) the `answer` is spoken.
- [ ] The deck passes `normalizeDeck`/`cardView` with no card dropped.
- [ ] Existing built-in decks are unaffected; the release version is bumped.

**Out of scope:** audio clips (TTS only); reversing the deck (an answer is a poor cue); picture prompts (#94).

**Context:** The two-field pair (`fr-top500`'s `french`/`english`) plus a second French field; the Review faces model at `specs/100-card-faces.md`.

**Verification**
- Command: `npm test`
- Test scope: Visible effect in one area (the deck library and Review) — unit tests plus that area's browser tests.
- Required tests: one per criterion.

## How it happens now

- `cardView` resolves `prompt` from `defaultPair.prompt` (`question`), `answer` from the target (`answer`), and `subtitle = context || meaning` (`js/state.js:371`) — here `meaning` is the English translation, so the subtitle is the question's translation, never the French answer.
- `speechField: "answer"` makes `card.speech` the model answer, spoken on reveal.
- Reversibility is a user control, not a deck flag: because the front (`question`, a `writing` field) is answer-capable, **Reverse** is available. The card notes the deck should not be reversed, but the app cannot forbid it today (the Faces model, #100, owns a per-card Reverse control).

## Steps

1. Add `decks/fr-phrases/deck.json`: 64 cards in 8 units, `question`/`answer`/`english`.
2. Register it in `data/manifest.json` as `fr-phrases` (`./decks/fr-phrases/deck.json`).
3. Tests: `tests/fr_phrases.test.mjs` and the phrase part of `tests/browser/fr-starter-decks.spec.mjs`; add the `fr-phrases` row to `tests/routes.test.mjs` G1.

## Tests

- `tests/fr_phrases.test.mjs` — registration; 64 cards, none dropped; distinct question/answer; prompt = question, answer = answer, subtitle = the English translation; Drill and Review offered.
- `tests/browser/fr-starter-decks.spec.mjs` — the question is shown and typing the answer advances a Drill card.

## Constraints

None beyond the repo `AGENTS.md`. No new dependency.

## Open questions

- **Reverse.** An answer is a poor cue. Confirm the field order and `speechField` against the Review surface, and whether a future Faces model (#100) should allow a deck to mark a pair non-reversible.
