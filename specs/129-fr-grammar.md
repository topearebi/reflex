# 129: French · Grammar patterns — a built-in Cloze deck for the basic rules

Status: built · Last verified against: <commit>

## The card

Parent: #127 (epic) · Spec: specs/129-fr-grammar.md

**Story:** As an adult beginner, I want to drill the basic grammar rules as a sentence with one word missing, so that the patterns — articles and gender, pronouns, être/avoir, -er verbs, negation, questions — become automatic.

**Outcome:** A built-in `format: 2` deck (`decks/fr-grammar/deck.json`, registered in `data/manifest.json`) with fields `sentence` (writing, `sentence`, `fr`), `blank` (writing, `plain`, `fr`) and `hint` (context, `plain`, optional). Cloze is offered (a `sentence` field unlocks it). `defaultPair {prompt:["sentence"], target:"blank"}`, `speechField: "blank"` (a sentence field's speech keeps the raw `{{c1::}}` markup, so the spoken field is the clean blank). 70 cards in 7 rule-based units.

**Acceptance criteria**
- [ ] The deck loads from the manifest and appears on Home under French; Cloze is offered.
- [ ] Each `sentence` contains exactly one `{{c1::…}}` blank, `blank` equals that word, and no `{{ }}` markup is left over.
- [ ] Every blank is the rule's target token; no `hint` contains the blank.
- [ ] The deck passes `normalizeDeck`/`cardView` with no card dropped and every card yields a Cloze target.
- [ ] Existing built-in decks are unaffected; the release version is bumped.

**Out of scope:** audio; `fr-verbs` (the conjugation deck); the "weakest token" selection (#56).

**Context:** `decks/en-reading/deck.json` (#96) is the exact model — same fields, the `{{c1::}}` markup, `speechField: "blank"`.

**Verification**
- Command: `npm test`
- Test scope: Visible effect in one area (the deck library) — unit tests plus that area's browser tests.
- Required tests: one per criterion.

## How it happens now

- Cloze is offered when a deck declares a `sentence` field (`deckHasCloze` in `js/routes.js`); the explicit `{{c1::word}}` token is the blank (`js/cloze.js` `tokenizeSentence`), so a card's author picks the target.
- `cardView` sets `subtitle = context || meaning` (`js/state.js:371`); the deck names the spoken field via `speechField`.
- Precedent: `data/bilingual-cloze.json` and `decks/en-reading/deck.json` (#96) both use the `sentence`/`blank`/`hint` shape.

## Steps

1. Add `decks/fr-grammar/deck.json`: 70 cards in 7 units (Articles & gender, Subject pronouns, Être, Avoir, Verbes en -er, Négation, Questions), the `{{c1::}}` markup, one blank each.
2. Register it in `data/manifest.json` as `fr-grammar` (`./decks/fr-grammar/deck.json`).
3. Tests: `tests/fr_grammar.test.mjs` and the grammar part of `tests/browser/fr-starter-decks.spec.mjs`; add the `fr-grammar` row to `tests/routes.test.mjs` G1.

**Design notes.** Two rules shaped the content: (a) **no hint contains the blank** — the -er verb hints use the English infinitive ("to speak · je"), never the French stem, which would contain the conjugated form; (b) **no elided-article blanks** — a blank next to an apostrophe (`l'{{c1::…}}`, `J'{{c1::…}}`) breaks the Cloze tokenizer, so the article cards use `le`/`la`/`les`/`un`/`une`/`des` and the `J'`/`l'` forms are avoided. The conjugation units carry no `hint` (the sentence itself is the cue).

## Tests

- `tests/fr_grammar.test.mjs` — registration; 70 cards, none dropped; exactly one `{{c1::}}` blank per sentence equal to the answer with no leftover markup; no hint contains the blank; Cloze offered and every card yields the blank as its target; Review offered.
- `tests/browser/fr-starter-decks.spec.mjs` — the deck runs as Cloze and a blank accepts its answer.

## Constraints

None beyond the repo `AGENTS.md`. No new dependency.

## Open questions

- **Cloze markup in speech.** A deck whose `speechField` is a `sentence` field speaks the raw `{{c1::}}` markup (confirmed on the built-in `bilingual-cloze`). This deck avoids it with `speechField: "blank"`; the underlying defect is #96's open question and should be a bug card.
- **Elision.** `l'`/`J'` cloze blanks are not usable today (the tokenizer). If that is fixed, an elision unit can be added.
