# #53: Saving an edited built-in deck forks one labelled copy

Status: merged 2026-12-21 · Last verified against: 0e35872 (main, v28)

Editing a **built-in** deck and saving forks a same-named custom copy, and every
further save forks another. A built-in deck cannot be modified (its content is
sealed in `data/*.json`), so Save has to fork it — but it must fork once, link
the copy to the built-in, and tag it (`"<name> (copy)"`).

## The card             (copied from the issue; never edited here — change the card, then recopy)

**Where:** `js/app.js` `btnGridSave` (the `#btnGridSave` handler), `js/state.js`
`createDeck`/`replaceDeck`/`exportData`/`mergeData`

### Problem

Editing a **built-in** deck and saving forks a new custom copy with the **same
name**, and every further save forks another. A built-in deck cannot be modified
(its content is sealed in `data/*.json`), so Save has to fork it — but it forks
every time and the copy keeps the same title, so the deck wall fills with
indistinguishable duplicates.

Repro (headless Chromium, 390x844, v28): Home → tap "Mandarin · HSK 1
vocabulary" → **Edit cards** → **Save deck**. Home then lists "Mandarin · HSK 1
vocabulary" twice; saving again lists it three times.
`localStorage["reflex_v3"].customDecks` ends up with
`my-mandarin-hsk-1-vocabulary` and `my-mandarin-hsk-1-vocabulary-2`.

Root cause: `btnGridSave` replaces in place only when `_editingDeckId` is
already a custom deck (`store.state.customDecks[id]`); for a built-in it calls
`createDeck` and never records that the built-in now has a copy. Surfaced while
testing #52, which put **Edit cards** on the deck surface (#50) where any deck,
built-in included, is one tap away.

### Decision (Tope, 2026-12-21)

**Fork once, mark it a copy.** The first Save of a built-in deck creates **one**
editable copy, linked to the built-in (`forkOf`) and visibly tagged
(`"<name> (copy)"`); later saves update that same copy instead of adding more.

### Acceptance criteria

- [ ] Saving an edit of a built-in deck creates exactly one copy, named `"<name> (copy)"`
- [ ] Saving the same built-in again updates that same copy (no second copy)
- [ ] Editing the copy directly (Edit cards on it) still replaces it, no duplicate
- [ ] The `forkOf` link survives export/backup and cloud-sync merge
- [ ] Regression tests: a browser spec asserting one `(copy)` deck after two saves of the built-in; a unit test for the link through export and merge
- [ ] No new dependencies

### Verification

`npm test` and `npm run test:browser`; a phone screenshot of the deck wall after
two saves.

## How it happens now (main 5176434, v27)

- `btnGridSave` (`js/app.js:2247`): `#deckFromEditor()` builds the deck; if
  `_editingDeckId` is in `store.state.customDecks` → `replaceDeck`; **else** →
  `createDeck` (a new custom deck) and `setDeck`. A built-in id is never in
  `customDecks`, so it takes the `createDeck` branch every time.
- `_editingDeckId` is set by `openTabularDeckBuilder(deckToEdit)` to
  `deckToEdit.id`; both entry points (`#btnEditCardsDeck` on the deck surface,
  `#btnEditCards` in Manage) pass `store.currentDeck`, which may be built-in.
- `createDeck` (`js/state.js:852`) derives `my-<slug>` from the name and stores
  `normalizeDeck(...)`, which drops any key `normalizeDeckMeta` does not keep.
- `exportData` (`js/state.js:911`) re-normalises each custom deck;
  `mergeData` (`js/state.js:932`) unions custom decks and, when remote is newer,
  `Object.assign(local, normalizeDeckMeta(remote), ...)`.

## Design

- **Link field.** A custom deck gains an optional `forkOf` (the built-in deck id).
  `normalizeDeckMeta` does not carry it, so `createDeck`/`replaceDeck` set it
  explicitly and `exportData`/`mergeData` preserve it.
- **Save path.** A new `#saveEditorDeck(deck)` returns the id it wrote:
  - `_editingDeckId` is a custom deck → `replaceDeck` (in place, as today);
  - `_editingDeckId` is a built-in → find a custom deck with `forkOf === id`;
    if found `replaceDeck` it, else `createDeck({ ...deck, forkOf: id })` with
    the name suffixed `" (copy)"` when the editor's name is unchanged;
  - otherwise → `createDeck` (new deck, as today).
  Then set the current deck to the written id.
- **Name tag.** Only the *first* fork is tagged: if the edited name differs from
  the built-in's (the user renamed it), the name is used as given.

## Steps

1. `js/state.js`: keep `forkOf` through `createDeck`, `replaceDeck`,
   `exportData` and `mergeData`.
2. `js/app.js`: add `#saveEditorDeck` and call it from the `#btnGridSave`
   handler.
3. Tests: `tests/builtin_fork.test.mjs` (state link through export/merge) and a
   browser spec in `tests/browser/authoring.spec.mjs`.

## Tests                (one per criterion)

- **One labelled copy.** Browser: edit the built-in, Save → exactly one
  `home-deck-card` containing `"(copy)"`, named `<name> (copy)`; Save the
  built-in again → still one copy and one custom deck in storage.
- **Copy edits in place.** Browser: open Edit cards on the copy and Save → no new
  copy.
- **The link survives.** Unit: `createDeck({ forkOf })` stores it, `exportData`
  carries it, `mergeData` keeps it.
- **Version.** Source: v28 across app, worker and tests.

## Storage boundary (record 0006)

Built-in decks are read-only starter content: the fork is written only to user
storage (`Store.state.customDecks` → `localStorage["reflex_v3"]`, backup export
and cloud sync). The built-in object (`Store.builtIn`) is read, never mutated,
and no app file is written at runtime. See
`docs/decisions/0006-built-in-decks-are-read-only-starters.md`.

## Constraints          (only those not in AGENTS.md)

- No new dependencies. One small reviewable change per layer.
- Reuse existing classes/tokens; no raw colours. Keep the 12px text floor.
- `#authorView` stays the only authoring surface.

## Open questions

None.

## Build (2026-12-21, branch `opencode/52-language-select`, v28)

`js/state.js`: `createDeck`/`replaceDeck` set and keep `forkOf`;
`exportData`/`mergeData` carry it. `js/app.js`: `#saveEditorDeck` forks a
built-in once (linked by `forkOf`, tagged `" (copy)"`) and replaces thereafter.
`tests/builtin_fork.test.mjs` (unit) and a browser spec in
`tests/browser/authoring.spec.mjs`. Same v28 release as #52 (unreleased).
