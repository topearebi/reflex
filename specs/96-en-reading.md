# #96: English · Reading: a built-in Cloze deck for the sight words

Status: built · Last verified against: 26416ad

## The card

Relates to: #95, #94 · Research: ops-hub `work/reflex-kids-deck/content-sources.md`

**Story:** As an early reader, I want the sight words in short sentences with the word missing, so I practise reading the word in context instead of copy-typing it.

**Outcome:** A built-in `format: 2` deck (`decks/en-reading/deck.json`) with a `sentence` field (system `sentence`), a `blank` answer and a `hint`. Cloze is offered (a `sentence` field unlocks it). Sentences are authored, child-level, each containing one Dolch sight word blanked with the `{{c1::word}}` markup.

**Acceptance criteria**
- [ ] The deck loads from the manifest and appears on Home under English; the Cloze mode is offered (and Recall, which is trivial here).
- [ ] Each card's sentence contains exactly one `{{c1::…}}` blank and the `blank` value equals that word.
- [ ] Every target is a Dolch sight word; the hint is not the answer and does not contain it.
- [ ] The deck passes `normalizeDeck`/`cardView`; no card is dropped.
- [ ] Existing built-in decks are unaffected; release version bumped.

**Out of scope:** dictation (#97, needs #94); audio; the full 92-word set (author a curated set first).

(The copy above mirrors the issue; Tope checks the boxes on the card.)

## How it happens now

- Built-in decks are listed in `data/manifest.json`; each entry is fetched and `normalizeDeck`'d, and the deck id is the manifest entry id (`js/state.js:580-607`).
- Cloze is offered when a deck declares a `sentence` field (`js/routes.js` `deckHasCloze`); a `{{c1::word}}` token is the explicit blank (`js/cloze.js` `tokenizeSentence`, `generateCloze` step 1 — the legacy tag wins before any ledger/stop-word selection).
- `cardView` sets `subtitle = context || meaning` (`js/state.js:364`); the deck names the spoken field via `speechField`.
- Precedent: `data/bilingual-cloze.json` (fields `sentence`/`blank`/`hint`, `speechField: "sentence"`).
- **Finding (verified with `cardView`):** `speechField: "sentence"` speaks the raw `{{c1::}}` markup — `bilingual-cloze` card 1 → `speech = "The {{c1::quick}} brown fox…"`. So this deck sets **`speechField: "blank"`** (the clean answer word). The underlying defect (a sentence field's speech is not stripped of cloze markup) affects the existing built-in deck too; filed separately (see Open questions).

## Steps

1. Add `decks/en-reading/deck.json` — `format: 2`, fields `sentence` (writing, system `sentence`), `blank` (writing, `plain`), `hint` (context, `plain`); `defaultPair {prompt:["sentence"], target:"blank"}`; `speechField: "blank"`; 40 cards, one Dolch Pre-primer word each, blanked with `{{c1::word}}`. (The per-deck folder follows the layout decided 2026-12-22: the deck folder is the bundle, #88.)
2. Register it in `data/manifest.json` as `en-reading` (`./decks/en-reading/deck.json`).
3. Bump the release version 47 → 48 (`index.html`, `js/app.js`, `sw.js`, the tests that pin it).
4. Tests: a unit test that validates the deck, and a browser spec that runs Cloze.

## Result (each criterion, verified 2026-12-22)

- **Appears on Home under English; Cloze offered.** `tests/browser/reading.spec.mjs` asserts the entry inside `.home-deck-chapter[aria-label="English"]` and the three mode cards; `tests/routes.test.mjs` G1 asserts `[reflex, contextual-cloze, variable-cloze, sensory-flash]` for `en-reading`.
- **One `{{c1::}}` blank equal to the answer.** `tests/reading_deck.test.mjs` (tight regex, no leftover markup) over all 40 cards.
- **Every target a Dolch Pre-primer word; no hint contains its target.** Same test file (all 40 unique words; the 17 hints checked).
- **Passes `normalizeDeck`/`cardView`; no card dropped.** Same test file (40 cards; `cardView` + `generateCloze` per card).
- **Existing decks unaffected; version bumped.** `tests/routes.test.mjs` keeps every existing expectation; `v48` pinned across `index.html`, `js/app.js`, `sw.js` and five tests.
- Extra: the spoken text is the clean answer word (no markup), and a lowercase answer is accepted for the six capitalised targets.

## Tests

- `tests/reading_deck.test.mjs` — registration; 40 cards, none dropped; exactly one `{{c1::}}` blank per sentence equal to the answer and no leftover markup; all 40 Dolch Pre-primer words once; no hint contains its target; Cloze offered and every card yields a cloze target; speech is the clean answer; lowercase accepted.
- `tests/browser/reading.spec.mjs` — the entry sits in the English chapter; the practice surface offers Cloze; a card renders one blank input with no markup; a wrong answer reveals a sight word and typing it advances.
- `tests/routes.test.mjs` G1 — the new deck's offered routes.

`npm test` 337 pass · `npx playwright test --workers=1` 78 pass · `npm run lint` clean.

## Constraints

None beyond the repo `AGENTS.md`.

## Open questions

- **Cloze markup in speech.** A deck whose `speechField` is a `sentence` field speaks the raw `{{c1::}}` markup (confirmed on the built-in `bilingual-cloze`). This deck avoids it with `speechField: "blank"`, but the defect should be fixed (strip the markup before speaking) — propose a bug card.
- **Offline for `decks/`.** The new path is a first for a built-in deck (the rest are `data/*.json`). `sw.js` precaches the manifest's deck files at install and content is network-first, so the deck is cached on first use and after one install; no test pins the new path yet.
- Whether to extend the deck with the Dolch Primer set once the Pre-primer set is dogfooded.
