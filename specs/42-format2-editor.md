# #42: Card model v2 slice 3 — editor and import/export in format 2

Status: built · Last verified against: (pending merge)

Approved as recommended: full field editor; TSV header `id[:role[:system[:lang]]]` with `*`/`^` prompt/target markers and an optional `accepts` column; per-field `lang` defaulting from the deck language; publishing unit-tested on the payload only.

## As built

- `Store.createDeck` accepts a full `format: 2` deck or the old `(meta, cards)` form and stores `format: 2`; `Store.replaceDeck` overwrites a custom deck from the editor. `normalizeDeckMeta` stamps `format: 2` on everything.
- `normalizeCards(fields, cards)` maps raw/legacy cards onto a field set; `exportData` emits `format: 2` custom decks and extra cards; `mergeData` keeps a new custom deck's cards (the #41 fix) and unions extra cards in `format: 2`.
- `js/importer.js`: `parseDeckTSV` (header → fields/defaultPair/speechField/cards/accepts) for the builder, `parseTSV(text, deck)` for adding to an existing deck (unknown header ids are reported).
- The builder (`js/app.js` + `index.html` + `css/app.css`) has a Fields strip (id, role, system, lang per field; add/remove) with prompt/target/spoken selects, and a grid whose columns are the fields plus Unit. It reads and writes `format: 2`; the slice-2 `cardView` mapping in the editor is gone. Per-field `lang` is editable; `label` defaults to the id.
- `deckForExport(deck)` emits a clean `format: 2` file (no `id`/`builtIn`/`romanization`/`answerLang`/`defaultMode`), used by "Export deck" and `publishDeckToRepo`. `GitHubSync.publishDeck(deckId)` wraps it (the #41 fix).
- The backup envelope `schema` stays `3`.

## Findings

- The field `label` has no separate editor input; it defaults to the field id (a column header shows the id). Adding a label field is a small follow-up if authors want display names distinct from ids.
- `applyLanguage` still falls back to `deck.romanization === "pinyin"` for the input language; `normalizeDeckMeta` now fills `answerLang` from the target field, so the branch is legacy-only.

## The card             (copied from the issue by hand; never edit the copy here — change the card, then recopy)

Parent: #38 (epic) · Spec: `specs/typed-card-fields.md` (the locked brief) plus a per-card spec written on pickup
Ships with: follows slice 2 (#41, merged `faf3c47`, v13); precedes mode gating (slice 4).

**Story:** As a deck author, I want to create, import and export decks in `format: 2`, so a deck I make carries typed fields and grading rules that survive a round trip instead of falling back to the fixed slots.

**Outcome:** The tabular editor and the TSV import write `format: 2` decks (deck `fields` + card `values`); a TSV header maps columns to a field's id/role/system; the deck export, the full backup and the sync payload carry `format: 2` and restore losslessly. The two dead/broken import-export paths found on #41 are fixed.

**Acceptance criteria**
- [ ] The editor stores a custom deck as `format: 2` (`fields`, `defaultPair`, `speechField`, cards with `values`/`accepts`), never the legacy `prompt`/`answer`/`script` slots.
- [ ] The editor grid's columns are the deck's `fields` (by label), plus Unit; a new deck starts from a default field set the author can edit.
- [ ] Opening a `format: 2` deck (built-in or custom) in the editor shows its fields and saves back without losing any value, field or `accepts`.
- [ ] TSV import maps a header row to fields: each header names a field's `id`, `role` and `system`; a headerless paste keeps today's positional fallback and is stored as `format: 2`.
- [ ] A header that declares a `sentence` field produces the cloze deck shape (`system: "sentence"`, `{{c1::…}}` values), and a `pinyin` field keeps tone checking.
- [ ] "Export deck" and "Download full backup" emit `format: 2`; restoring that file is lossless (no card, field or `accepts` dropped).
- [ ] The sync payload (`exportData`) carries `format: 2` and `mergeData` merges it without dropping a new custom deck's cards (fixes the #41 finding).
- [ ] `publishDeck` exists and publishes the current deck as `format: 2` (fixes the #41 finding that `js/app.js` calls a method that does not exist).
- [ ] Every behaviour asserted today in the importer/editor/backup tests still passes, rewritten against `format: 2`.

**Out of scope:** mode gating and input compatibility (slice 4); the Cloudflare host and media fields (slices 5–7); a full visual redesign of the deck builder; migrating `data/test-*.json` fixtures (they stay legacy for the dataset tests).
**Constraints:** no new dependencies; build-free; no new user-visible surface beyond the editor's field columns and the TSV header; card `id`s and progress keys unchanged.
**Decisions already made:** rework Reflex in place; no data migration; the role enum and system registry are locked by spike #39 (`specs/typed-card-fields.md` §2–§3); the editor's stored shape becomes `format: 2` (slice 2 already normalises a fieldless deck to it at read).
**Context:** brief §3 (schema) and §8 (slice 3); current editor and TSV in `js/app.js:1317-1529`; `js/importer.js`; export/backup/sync in `js/state.js:750-885` and `js/github-sync.js:171-230`.

**Verification**
- Command: `npm test`
- Test scope: a visible change in the deck builder and import → unit/importer tests plus a Playwright walkthrough (paste a header TSV, save, reopen, export).
- Required tests: one per criterion.
- Proof in the merge commit: one line per criterion.

**Risk and rollback:** changes how a custom deck is stored and exported; a bad write could lose a user's custom deck. No real users (unreleased), and revert the merge commit to undo. Visible change to the live app, so it waits for Tope before the merge.

**Dependencies:** Blocked by: none (#41 merged) · Blocks: nothing

**Definition of Done:** see `wiki/products/product-board.md` (Definitions) in the ops hub.

**Audit log**
- 2026-12-20: OpenCode (deepseek-v4.1-flash) filed this slice from the locked brief; spec to be written on pickup.

## How it happens now

- **The editor writes the legacy slots.** The deck builder (`js/app.js:1317-1529`) is a fixed grid: Prompt / Answer / Hint / Unit (`index.html:439-452`). Save builds `{ id, group, unit, prompt, answer, answers:[answer], subtitle, isCloze }` (`js/app.js:1484-1502`) and stores it via `createDeck`/`state.customDecks[id].cards` (`js/app.js:1512-1522`). The only field metadata it captures is `lang` and a `romanization: "pinyin"` flag.
- **TSV import is positional.** `parseTSV` (`js/importer.js:14-39`) splits on tabs and assigns columns by count (2/3/4/5), then `normalizeCard`. The builder's "Paste TSV" (`js/app.js:1452-1473`) repeats the same positional logic for the grid. There is no header row.
- **Custom decks are read as format 2 but stored legacy.** `getDeck` normalises a custom deck to format 2 at read (slice 2, `js/state.js`), so the legacy store only survives via the slice-2 bridge.
- **Export is the normalised deck object.** "Export deck" downloads `store.currentDeck` (`js/app.js:1180-1185`), which carries runtime keys (`id`, `builtIn`, `romanization`, `answerLang`, `defaultMode`) alongside `fields`/`values`. "Download full backup" downloads `exportData()` (`js/state.js:807`), which carries `customDecks`/`extraCards` in whatever shape they are stored.
- **Two import-export paths are broken (found on #41).** `js/app.js:1294` calls `this.sync.publishDeck(deckId)`, but `GitHubSync` has no `publishDeck` (only `publishDeckToRepo`, `js/github-sync.js:171`, which emits the legacy card shape). `Store.mergeData` stores a brand-new synced custom deck as `{ ...rmeta, updated }` without its `cards` (`js/state.js:842`).
- **The editor reads cards through `cardView`.** Since slice 2, `openTabularDeckBuilder` maps `deckToEdit.cards` through `cardView` (`js/app.js:1329`) to show prompt/answer/subtitle; the grid is not field-aware.

## Design

### 1. Custom decks are stored in `format: 2`

`state.customDecks[id]` and `state.extraCards[deckId]` hold format-2 decks/cards:
```json
{ "format": 2, "name": "…", "lang": "…",
  "fields": [ { "id": "term", "label": "Term", "role": "writing", "system": "plain", "lang": "…", "required": true }, … ],
  "defaultPair": { "prompt": ["term"], "target": "meaning" },
  "speechField": "term",
  "cards": [ { "id": "c1", "group": "General", "unit": "Unit 1", "values": { "term": "hola", "meaning": "hello" }, "accepts": [] } ],
  "updated": 1734… }
```
`getDeck`'s slice-2 normalisation stays (idempotent for format 2); the legacy bridge remains only for old backups. `normalizeCard` is kept for legacy ingestion (`importLegacyDecks`, old `{ decks: {} }` payloads).

### 2. Store API

- `createDeck(deck)` takes a full format-2 deck (or the existing `(meta, cards)` form, upgraded). Writes format 2.
- `replaceDeck(id, deck)` (new) overwrites a custom deck's meta and cards from the editor, so editing does not reach into `state.customDecks` by hand (`js/app.js:1512-1516` today).
- `addCards(deckId, cards)` accepts format-2 value-cards; for a custom deck it appends to `values`; for a built-in deck it appends to `extraCards` in the same shape.
- `exportData`/`mergeData` carry `format: 2`; `mergeData`'s new-custom-deck branch stores `{ ...rmeta, cards, updated }` (fix).

### 3. TSV with a field header

`parseTSV(text)` (or a new `parseDeckTSV`) returns `{ fields, defaultPair, speechField, cards, accepts?, errors }` when the first non-comment line is a header:

- Header cell: `id` or `id:role:system` or `id:role:system:lang`. `id` is the field id (also its label). A `*` prefix marks the prompt field; a `^` prefix marks the target field. Roles/systems come from the locked enum/registry (unknown → `context`/`plain`).
- `defaultPair`/`speechField` derive from the markers, else by role: prompt = first `writing`, target = first `phonetic` else first `meaning`, speech = first `writing` (the rule that reproduces the built-ins except where a deck overrides it, e.g. `fr-verbs`).
- An optional column whose header is `accepts` holds `|`-separated alternate answers → `card.accepts`.
- A headerless paste keeps the positional fallback and is mapped to a default field set (`term` writing/plain, `meaning` meaning/plain, `hint` context/plain), stored as format 2.

Header detection: the first non-comment line is a header when every cell matches `^\*?\^?[^:\t]+(:[a-z-]+(:[a-z-]+(:[^:\t]+)?)?)?$` **and** at least one cell carries `:` or a `*`/`^` marker. (A plain `hola<TAB>hello` stays data.)

### 4. The editor

- The builder shows a compact **Fields** strip above the grid: one row per field with `label`, `role`, `system`, `lang`, and controls to add/remove and to mark the prompt/target/speech fields. A new deck starts with `term` (writing, plain) + `meaning` (meaning, plain).
- The grid columns are the deck's fields (by label) plus Unit; each cell is a field value. An optional `accepts` column is shown when the deck has accepts.
- Save assembles a format-2 deck from the fields + rows and calls `createDeck`/`replaceDeck`. Opening a deck reads `deck.fields` + `deck.cards` (values) directly; the `cardView` mapping added in slice 2 for the editor is removed.
- "Paste TSV" in the builder uses the header parser and fills the field strip + grid.

### 5. Export, backup, sync

- "Export deck" emits a clean format-2 file: `{ format, name, lang, fields, defaultPair, speechField, cards }` (no `id`, `builtIn`, `romanization`, `answerLang`, `defaultMode`).
- "Download full backup" (`exportData`) carries the format-2 custom decks/extraCards; `schema` stays `3`.
- `mergeData` merges format-2 decks (union cards by id; newer `updated` wins meta) and fixes the dropped-cards bug.
- `GitHubSync.publishDeck(deckId)` is added (wraps `getDeck` + `publishDeckToRepo`); `publishDeckToRepo` emits the same clean format-2 JSON as "Export deck". Publishing needs a token, so it is unit-tested on the payload, not end to end.

## Steps

1. **Store (js/state.js).** Store custom decks/extra cards as format 2; add `replaceDeck`; upgrade `createDeck`/`addCards`; fix `mergeData`'s new-deck branch; keep `normalizeCard` only for legacy ingestion.
2. **TSV (js/importer.js).** Add `parseDeckTSV` (header → fields/defaultPair/speechField/cards/accepts) and keep `parseTSV` for the headerless fallback (now returning a default field set + value-cards).
3. **Editor (js/app.js + index.html).** Add the Fields strip, make the grid columns field-driven, read/write format 2, wire "Paste TSV" to `parseDeckTSV`.
4. **Export/backup/sync (js/app.js, js/state.js, js/github-sync.js).** Clean format-2 export; backup carries format 2; add `publishDeck`; make `publishDeckToRepo` emit format 2.
5. **Tests.** Importer header tests; editor build/parse round-trip tests; export/backup round-trip; `mergeData` fix; `publishDeckToRepo` payload; a Playwright walkthrough.

## Tests                (one per criterion)

- **Editor stores format 2:** build a deck from a field set + rows and assert `fields`/`defaultPair`/`speechField` and a card's `values`/`accepts`.
- **Grid columns are fields:** the column builder returns the deck's field labels + Unit; a new deck has the default pair.
- **Round-trip:** a built-in and a custom format-2 deck open in the editor and save back with no value/field/accepts lost.
- **TSV header mapping:** `term:writing:plain<TAB>*meaning:meaning:plain` yields the right fields, `defaultPair`, and values; a `sentence` header sets `system: "sentence"`; a `pinyin` header keeps tone checking.
- **Headerless fallback:** `hola<TAB>hello` is data, mapped to the default field set.
- **Export/backup:** `exportDeck`/`exportData` emit format 2; re-importing the backup is lossless.
- **mergeData fix:** a backup with a new custom deck keeps its cards after merge.
- **publishDeck payload:** `publishDeckToRepo` sends a clean format-2 JSON body.
- **Behaviour preserved:** the importer/editor/backup tests pass, rewritten.

## Constraints          (only those not in AGENTS.md)

- No new dependencies. Build-free. Card ids and progress keys unchanged. The backup envelope `schema` stays `3` (only the deck shape changes). Media fields stay out.

## Open questions

1. **Editor UI extent.** Full field editor (add/remove fields, set role/system/lang, mark prompt/target/speech) versus a minimal fixed two-field grid the author cannot reshape. Recommendation: the full field editor — the brief's "editor in format 2" needs it, and the TSV header would otherwise define fields the UI cannot edit.
2. **TSV header syntax.** `id[:role[:system[:lang]]]` with `*`/`^` prompt/target markers, and an optional `accepts` column. Recommendation: as above; confirm the markers and the `accepts` column.
3. **`lang` in the editor.** Per-field `lang` (fonts/RTL) is in the model; expose it per field, or keep one deck-level language? Recommendation: per-field, defaulting from the deck language.
4. **Publishing.** No GitHub token in tests, so `publishDeck`/`publishDeckToRepo` are unit-tested on the payload only; a real publish stays a manual check. Confirm that is acceptable.
