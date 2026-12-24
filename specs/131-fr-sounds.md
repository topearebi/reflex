# 131: French · Sounds & spelling — a built-in accents deck (latin-diacritic)

Status: built · Last verified against: <commit>

## The card

Parent: #127 (epic) · Spec: specs/131-fr-sounds.md

**Story:** As an adult beginner, I want to practise the accented spelling of common French words, so the accents become reflexive when I write.

**Outcome:** A built-in `format: 2` deck (`decks/fr-sounds/deck.json`, registered in `data/manifest.json`) with fields `prompt` (writing, `plain`, `fr`) — the word shown without its diacritic — `french` (writing, `latin-diacritic`, `fr`) — the correctly accented word, the graded answer — and `hint` (context, `plain`, optional). `defaultMode: "strict"` makes the accent required. `defaultPair {prompt:["prompt"], target:"french"}`, `speechField: "french"`. 46 cards in 5 units: accent aigu, accent grave, circumflex, cédille, tréma.

**Acceptance criteria**
- [ ] The deck loads from the manifest and appears on Home under French; Drill is offered.
- [ ] Each card's `french` value carries its diacritic and differs from its `prompt`; the unaccented `prompt` never equals the graded answer.
- [ ] The deck defaults to **strict**, so typing the answer without its accent is rejected and with the correct accent is accepted (via `latin-diacritic`).
- [ ] The deck passes `normalizeDeck`/`cardView` with no card dropped; no `hint` contains the `french` value.
- [ ] Existing built-in decks are unaffected; the release version is bumped.

**Out of scope:** phoneme/pronunciation clips (TTS cannot say a phoneme and no licensed French clip set exists — see `content-sources.md` §3); `fr-top500`.

**Context:** `data/test-fr-elision.json` exercises the French `latin-diacritic` system.

**Verification**
- Command: `npm test`
- Test scope: Visible effect in one area (the deck library) — unit tests plus that area's browser tests.
- Required tests: one per criterion.

## How it happens now

- The `latin-diacritic` system is a **fold** system: in **standard** mode accents are *optional* (`modesForSystem` → "Accents optional"), which would defeat an accents drill. The deck therefore sets `defaultMode: "strict"` (`normalizeDeckMeta`, `js/state.js:415`), where the key is the exact spelling (`strictKey`, `js/normalizer.js:216`) and the accent is required. The learner can still switch back to Accents optional.
- The unaccented `prompt` and the accented `french` differ, so no front-leak block applies; `cardView` sets `subtitle = context || meaning`, here the `hint` (the English meaning).

## Steps

1. Add `decks/fr-sounds/deck.json`: 46 cards in 5 diacritic units, `prompt` (unaccented) → `french` (accented), with `defaultMode: "strict"`.
2. Register it in `data/manifest.json` as `fr-sounds` (`./decks/fr-sounds/deck.json`).
3. Tests: `tests/fr_sounds.test.mjs` and the sounds part of `tests/browser/fr-starter-decks.spec.mjs`; add the `fr-sounds` row to `tests/routes.test.mjs` G1.

## Tests

- `tests/fr_sounds.test.mjs` — registration; 46 cards, none dropped; `defaultMode: "strict"`; every answer carries a diacritic and differs from the shown form; under `Modes.STRICT` the unaccented form is rejected and the accented form accepted; subtitle = the meaning; Drill and Review offered.
- `tests/browser/fr-starter-decks.spec.mjs` — the unaccented spelling does not advance and the accented one does.

## Constraints

None beyond the repo `AGENTS.md`. No new dependency.

## Open questions

- **Set size.** 46 cards today; the tréma unit is short (6). Extend with more tréma and elision-adjacent words if the deck proves useful.
