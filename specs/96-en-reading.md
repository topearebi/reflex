# #96: English · Reading: a built-in Cloze deck for the sight words

Status: built · Last verified against: (filled in at merge)

## The card

Relates to: #95, #94 · Research: ops-hub `work/reflex-kids-deck/content-sources.md`

**Story:** As an early reader, I want the sight words in short sentences with the word missing, so I practise reading the word in context instead of copy-typing it.

**Outcome:** A built-in `format: 2` deck (`data/en-reading.json`) with a `sentence` field (system `sentence`), a `blank` answer and a `hint`. Cloze is offered (a `sentence` field unlocks it). Sentences are authored, child-level, each containing one Dolch sight word blanked with the `{{c1::word}}` markup.

**Acceptance criteria**
- [ ] The deck loads from the manifest and appears on Home under English; the Cloze mode is offered (and Recall, which is trivial here).
- [ ] Each card's sentence contains exactly one `{{c1::…}}` blank and the `blank` value equals that word.
- [ ] Every target is a Dolch sight word; the hint is not the answer and does not contain it.
- [ ] The deck passes `normalizeDeck`/`cardView`; no card is dropped.
- [ ] Existing built-in decks are unaffected; release version bumped.

**Out of scope:** dictation (#97, needs #94); audio; the full 92-word set (author a curated set first).

## How it happens now

- Built-in decks are listed in `data/manifest.json`; each entry is fetched and `normalizeDeck`'d, and the deck id is the manifest entry id (`js/state.js:580-607`).
- Cloze is offered when a deck declares a `sentence` field (`js/routes.js` `deckHasCloze`); a `{{c1::word}}` token is the explicit blank (`js/cloze.js` `tokenizeSentence`, `generateCloze` step 1 — the legacy tag wins before any ledger/stop-word selection).
- `cardView` sets `subtitle = context || meaning` (`js/state.js:364`); the deck names the spoken field via `speechField`.
- Precedent: `data/bilingual-cloze.json` (fields `sentence`/`blank`/`hint`, `speechField: "sentence"`).
- **Finding (verified with `cardView`):** `speechField: "sentence"` speaks the raw `{{c1::}}` markup — `bilingual-cloze` card 1 → `speech = "The {{c1::quick}} brown fox…"`. So this deck sets **`speechField: "blank"`** (the clean answer word). The underlying defect (a sentence field's speech is not stripped of cloze markup) affects the existing built-in deck too; filed separately (see Open questions).

## Steps

1. Add `decks/en-reading/deck.json` — `format: 2`, fields `sentence` (writing, system `sentence`), `blank` (writing, `plain`), `hint` (context, `plain`); `defaultPair {prompt:["sentence"], target:"blank"}`; `speechField: "blank"`; 40 cards, one Dolch Pre-primer word each, blanked with `{{c1::word}}`.
2. Register it in `data/manifest.json` as `en-reading` (`./decks/en-reading/deck.json`).
3. Bump the release version 47 → 48 (`index.html`, `js/app.js`, `sw.js`, the tests that pin it).
4. Tests: a unit test that validates the deck, and a browser spec that runs Cloze.

## Tests

One per criterion:

- `tests/reading_deck.test.mjs`:
  - the deck file parses and `normalizeDeck` yields 40 cards, none dropped, `defaultPair` and `speechField` intact;
  - every card's `sentence` has exactly one `{{c1::…}}` token and its text equals the card's `blank` value;
  - every target is in the Dolch Pre-primer set (the 40 words);
  - no card's `hint` contains its target (case-insensitive);
  - `availableRoutes` offers a Cloze route and `cardView` produces a cloze target for each card.
- `tests/browser/reading.spec.mjs`: the deck appears on Home under English; opening it offers Cloze; a card renders the sentence with a blank input and advances on a correct answer.

## Constraints

None beyond the repo `AGENTS.md`.

## Open questions

- **Cloze markup in speech.** A deck whose `speechField` is a `sentence` field speaks the raw `{{c1::}}` markup (confirmed on the built-in `bilingual-cloze`). This deck avoids it with `speechField: "blank"`, but the defect should be fixed (strip the markup before speaking) — propose a bug card.
- Whether to extend the deck with the Dolch Primer set once the Pre-primer set is dogfooded.
