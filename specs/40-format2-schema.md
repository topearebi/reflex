# #40: Card model v2 slice 1 — schema and normaliser in format 2

Status: draft · Last verified against: dea4a9d

## The card             (copied from the issue; never edited here — change the card, then recopy)

Parent: #38 (epic) · Spec: `specs/typed-card-fields.md` (the locked brief) plus a per-card spec written on pickup
Ships with: this is the foundation for the other model slices; nothing else in the rework can land first.

**Story:** As a deck author, I want a deck to declare its own typed fields, so a deck can hold any number of faces and grading follows the field's system instead of the engine guessing the language.

**Outcome:** Decks load and are matched in `format: 2`. Fields carry identity/role/system, cards hold a value map, and matching asks the target field's `system` for its key (`strictKey` / `foldKey(marks)` / `tonalKey`). Every behaviour asserted today is preserved.

**Acceptance criteria**
- [ ] `normaliseDeck`/`normaliseCard` produce `format: 2` (deck `fields` + card `values`) from v2 data.
- [ ] The six built-in decks and the `data/test-*.json` decks are re-authored in `format: 2`.
- [ ] Matching is driven by the target field's `system`, using the brief (§4) keys: `strictKey`, `foldKey(marks)`, `tonalKey(tonesRequired)`.
- [ ] A field's `accepts: []` are accepted only when that field is the graded target (replaces `answers[]` + `aliases[]`).
- [ ] A `sentence` field's blank is graded by the paired field's system.
- [ ] A card missing a `required: true` field is reported as a load error, never silently dropped.
- [ ] The cross-system fallbacks in `evaluateSingle` (`js/normalizer.js:187-197`) are removed.
- [ ] Every behaviour in `tests/normalizer.test.mjs` (pinyin tones/marks, FR/YO diacritics, Arabic/Hebrew marks, strict dakuten, cloze) still passes, rewritten against systems.

**Out of scope:** engine role wiring (slice 2), editor and import UI (slice 3), mode gating (slice 4), the Cloudflare host and media fields (slices 5–7).
**Constraints:** no new dependencies; build-free; matching stays synchronous (`PRODUCT.md:55`); card `id`s stable (progress is keyed by them).
**Decisions already made:** rework Reflex in place; no data migration; the role enum, system registry and grading matrix are locked by spike #39 (`specs/typed-card-fields.md` §2–§4).
**Context:** brief §3 (schema), §4 (grading matrix); current matching in `js/normalizer.js`; card normalisation in `js/state.js`.

**Verification**
- Command: `npm test`
- Test scope: code with no visible effect → unit and regression tests, no browser walkthrough.
- Required tests: one per criterion; the grading matrix is the contract.
- Proof in the merge commit: one line per criterion.

**Risk and rollback:** the schema change touches every deck file and the matching core; no user data is at stake (unreleased). Revert the merge commit to undo. Worth a human read of the spec before building because it is the shape everything else copies.

**Dependencies:** Blocked by: none (spike #39 done) · Blocks: slices 2–4

**Definition of Done:** see `wiki/products/product-board.md` (Definitions) in the ops hub.

**Audit log**
- 2026-12-20: OpenCode (deepseek-v4.1-flash) filed this slice from the locked brief; spec to be written on pickup.

## How it happens now

- **Cards are fixed slots.** `normalizeCard` (`js/state.js:183-222`) returns `prompt`, `subtitle`, `answers[]`, `aliases[]`, `script`, `phonetic`, `gloss`, `lang`, `audio`, `isCloze`. `prompt` falls back through `script`/`phonetic`; `answers` falls back through `answer`/`phonetic` (`:185-194`).
- **Decks carry scoring hints, not fields.** `normalizeDeckMeta` (`js/state.js:225-243`) keeps `name`, `lang`, `answerLang`, `romanization`, `dir`, `defaultMode`, and the #23 `capabilities`. Nothing declares the deck's fields.
- **Matching keys off the deck, not a field.** `answerKey`/`isMatch`/`evaluateInput` (`js/normalizer.js:135-255`) pick pinyin vs Latin from `deck.romanization`, and `evaluateSingle` (`:171-200`) tries a Latin fallback and a digit-triggered pinyin fallback on *every* deck.
- **The engine projects roles from fixed slots.** `#applyRoles` (`js/engine.js:41-93`) maps `script|phonetic|gloss` back onto the same-named properties, and speaks `orig.prompt` (`:59`).
- **The app and editor read the fixed slots.** Deck editor writes `prompt`/`answer`/`subtitle`/`romanization` (`js/app.js:1502-1513`); TSV import maps positional columns (`js/importer.js:25-34`); sync merges cards with `normalizeCard` (`js/state.js:653`).

## Re-authoring table (built-ins → `format: 2`)

| Deck | Fields (id · role · system · lang) | defaultPair (prompt → target) | speechField |
|---|---|---|---|
| zh-hsk1, zh-radicals | `hanzi` writing·han·zh-Hans · `pinyin` phonetic·pinyin·zh-Latn-pinyin · `english` meaning·plain·en | `hanzi` → `pinyin` | `hanzi` |
| fr-top500 | `french` writing·latin-diacritic·fr · `english` meaning·plain·en | `french` → `english` | `french` |
| fr-verbs | `cue` context·latin-diacritic·fr · `form` writing·latin-diacritic·fr · `meaning` context·plain·en | `cue` → `form` | `form` |
| yo-core | `yoruba` writing·latin-diacritic·yo · `english` meaning·plain·en | `yoruba` → `english` | `yoruba` |
| bilingual-cloze | `sentence` writing·sentence·en · `blank` writing·plain·en · `hint` context·plain·en | `sentence` → `blank` | `sentence` |

Legacy `subtitle` maps to the deck's `meaning` field (zh) or `context` field (fr-verbs, yo-core, bilingual-cloze). Legacy `answer`/`answers` map to the target field's `values` + `accepts`; the `{{c1::…}}` prompt becomes the `sentence` field's value, unchanged. Card `id`, `group`, `unit` stay card-level.

## Steps

1. **Types (`format: 2`).** In `js/state.js`: a deck has `format: 2`, `fields: [{ id, label, role, system, lang, accepts, required }]`, `defaultPair: { prompt: [], target }`, `speechField`, and `cards: [{ id, group, unit, values: { <fieldId>: text } }]`. Constants for the role enum and system registry (brief §2) live beside `Modes`.
2. **Normalisers.** Add `normalizeDeck(raw)` returning the `format: 2` deck (`fields` + `defaultPair` + `speechField` + cards carrying `values`/`accepts`). `normalizeCard` stays the card normaliser for legacy input (editor/import, slice 3). `values` are NFC-normalised strings; a card with an empty `required` value is warned (criterion 6). Unknown `role`/`system` fall back to `context`/`plain`.
3. **System registry + keys (`js/normalizer.js`).** Add `SYSTEMS` (the §4 registry) and the three keys: `strictKey`, `foldKey(str, marks)`, `tonalKey(str, tonesRequired)`. Each system names its tolerant key and optional mark set (§4).
4. **Matching dispatch.** `answerKey(str, mode, system)` resolves the key from the **target system**, not `deck.romanization`. Remove the Latin and digit-pinyin fallbacks in `evaluateSingle` (`:187-197`). Keep the public signatures, adding a `system` argument; a resolver `targetSystemFor(deck)` reads `deck.fields` + `defaultPair.target` (with a legacy `romanization`/`lang` fallback for a stray v1-shaped deck).
5. **Transitional projection (removed in slice 2).** `projectCard(deck, card)` yields the legacy view (`prompt`, `answers`, `script`, `phonetic`, `gloss`, `subtitle`, `speech`) from `values` so the engine and app keep working unchanged until slice 2 rewires the roles. The engine still drills the `defaultPair`; the passing of a field `system` to the grader is slice 2's job.
6. **Call sites.** `#loadBuiltIns` (`js/state.js:318`), `createDeck` (`:582`), `addCards` (`:561-585`), `importLegacyDecks` (`:359`), `mergeData` (`:650-662`) and `exportData` (`:620`) go through `normaliseDeck`/`projectCard`. `progress` keys stay `deckId::cardId` (`#pkey`, `:495`).
7. **Re-author the decks.** The six built-ins and `data/test-*.json` per the table. Drop now-obsolete deck keys (`romanization`, `answerLang`, `defaultMode`, `capabilities`) from the built-ins; keep tolerant reads for stray legacy decks only.
8. **Tests.** Rewrite `tests/normalizer.test.mjs` to target systems directly (no `deck.romanization`); update `decks.test.mjs`, `datasets.test.mjs`, `features_v3.test.mjs` and `integration.test.mjs` where they read fixed slots.

## Tests                (one per criterion)

- **format 2 normalisation:** a unit test loads a v2 deck literal and asserts fields, `defaultPair`, and a card's `values`.
- **Built-ins re-authored:** extend `tests/decks.test.mjs` to load each manifest deck and assert `format === 2`, every `system` is in the registry, and each card has the `required` values.
- **System-driven matching:** assert each §4 row: `pinyin` (tones required/optional/exact), `latin-diacritic` (été/ete), `arabic-vocalised` (harakat optional), `kana` (dakuten significant), `plain`.
- **`accepts` scoped to the target:** a field's `accepts` match only when that field is graded.
- **`sentence` blank graded by the paired field:** a cloze prompt with a pinyin `blank` accepts tone numbers.
- **`required` load error:** a card missing a required value is reported, not dropped.
- **Fallbacks removed:** `ni3hao3` no longer matches a `plain` target, and diacritics are no longer optional on a `plain` target.
- **Behaviour preserved:** the cases in the current `tests/normalizer.test.mjs` pass against the equivalent systems.

## Constraints          (only those not in AGENTS.md)

- No new dependencies. Build-free. Matching synchronous. Card ids and progress keys unchanged. No visible UI change (mode gating and engine roles are later slices).

## Open questions

1. **Transitional projection.** Confirm it is acceptable for slice 1 to keep a legacy card view so the engine/app work unchanged, with slice 2 removing it. (Alternative: fold slice 2's engine rewiring into slice 1; larger, but no shim.)
2. **fr-verbs `cue` role** — `context` (a prompt cue) vs `writing`. Proposed: `context`.
3. **Retiring deck keys.** Confirm `romanization`, `answerLang`, `defaultMode` and #23's `capabilities` are dropped from the built-ins in this slice (kept only as tolerant reads for stray legacy decks).
