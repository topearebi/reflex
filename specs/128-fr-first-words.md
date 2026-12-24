# 128: French · First words — a built-in vocabulary starter (gender in every value)

Status: built · Last verified against: <commit>

## The card

Parent: #127 (epic) · Spec: specs/128-fr-first-words.md

**Story:** As an adult beginner, I want the core French words — colours, numbers, days and months, greetings, family, food, places, adjectives and everyday objects — with each noun's gender shown in the value, so that I learn the word and its article together.

**Outcome:** A built-in `format: 2` deck (`decks/fr-first-words/deck.json`, registered in `data/manifest.json`) with fields `english` (meaning, `en`), `french` (writing, `latin-diacritic`, `fr`) and `image` (context, `image`, **declared but empty for now**). `defaultPair {prompt:["english"], target:"french"}`, `speechField: "french"`. Nouns carry their article in the French value (`le pain`, `la mer`). 138 cards in tickable units.

**Acceptance criteria**
- [ ] The deck loads from the manifest and appears on Home under French; Drill and Review are offered.
- [ ] Every noun's `french` value carries its article; the deck passes `normalizeDeck`/`cardView` with no card dropped.
- [ ] The deck declares exactly the three fields (including the empty `image` field) and `defaultPair`/`speechField` exactly as above.
- [ ] The subtitle is the English prompt, never a value from the French target field.
- [ ] Existing built-in decks are unaffected; the release version is bumped.

**Out of scope:** image assets (the field is declared, populated later · #94); audio clips (TTS only); `fr-top500`.

**Context:** `decks/en-reading/deck.json` (#96) models a built-in deck under `decks/<id>/`; `data/fr-top500.json` models the two-field `french`/`english` shape. Field-design rules (answer in a `writing` field, hint never the answer): ops-hub `work/reflex-kids-deck/content-sources.md` §5.

**Verification**
- Command: `npm test`
- Test scope: Visible effect in one area (the deck library) — unit tests plus that area's browser tests.
- Required tests: one per criterion.

## How it happens now

- Built-in decks are listed in `data/manifest.json`; each entry is fetched and `normalizeDeck`'d, and the deck id is the manifest entry id (`js/state.js`).
- `cardView` resolves `prompt`/`answer`/`subtitle`; `subtitle = context || meaning` (`js/state.js:371`). Here `meaning` is the prompt (`english`), so the subtitle can never be the French target — regardless of the hint feature.
- The `image` system (#47) is rendering-only (`js/state.js:354-355`); an empty image value renders nothing, so the field can be declared now and populated later.
- A word deck (no `sentence`, no native `writing` system) offers Drill (`reflex`) and Review (`sensory-flash`) only (`js/routes.js`).
- Precedent: `decks/en-reading/deck.json` (#96) is a built-in deck under `decks/<id>/`, the per-deck folder being the future bundle (#88).

## Steps

1. Add `decks/fr-first-words/deck.json`: `format: 2`, fields `english` (meaning, `plain`, `en`, required), `french` (writing, `latin-diacritic`, `fr`, required), `image` (context, `image`, not required); `defaultPair {prompt:["english"], target:"french"}`; `speechField: "french"`; 138 cards, 11 units across 9 groups.
2. Register it in `data/manifest.json` as `fr-first-words` (`./decks/fr-first-words/deck.json`).
3. Bump the release version 56 → 57 (`index.html`, `js/app.js`, `sw.js`, the tests that pin it).
4. Tests: `tests/fr_first_words.test.mjs` (unit) and `tests/browser/fr-first-words.spec.mjs` (browser). Add `fr-first-words` to the expected routes in `tests/routes.test.mjs` (G1) and `image` to the systems set in `tests/decks.test.mjs`.

**Design note (the `hint` field was dropped).** The first set needs no clues, and a `hint` (a `context` field) would displace the English prompt as the subtitle under `subtitle = context || meaning`; it can be added later with `#83`.

## Tests

- `tests/fr_first_words.test.mjs` — manifest registration; 138 cards, none dropped; the three fields with their roles/systems/flags and an empty `image` on every card; every noun carries an article; unique English prompts; `cardView` prompt/answer/subtitle; Drill and Review offered.
- `tests/browser/fr-first-words.spec.mjs` — the entry sits in the French chapter; the deck surface shows unit tiles and two modes; typing the French word advances a Drill card.
- `tests/routes.test.mjs` G1 — the new deck's offered routes; `tests/decks.test.mjs` — the deck is a complete format-2 deck.

## Constraints

None beyond the repo `AGENTS.md`. No new dependency.

## Open questions

- **Images.** The `image` field is declared empty. Populate it once a media front (#94) or repo image assets exist; the deck is per-folder (`decks/fr-first-words/`) so assets can sit beside it.
- **Reverse use.** The deck is reversible (front `english` is answer-capable); dogfood will say whether learners prefer English → French, French → English, or a mix.
