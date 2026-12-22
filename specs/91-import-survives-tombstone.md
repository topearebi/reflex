# #91: An explicit import must survive a delete tombstone

Status: built · Last verified against: branch `opencode/91-import-survives-tombstone` (v46)

## The card

Parent: none · Relates to: #89, #88 · From: the #89 / #90 session (ops-hub `records/2026-12-22-reflex-89-90-import-sw.md`)

**Story:** As a user, when I explicitly import a deck file, I want that import to win, so a prior delete of the same deck id cannot silently swallow the deck I just chose to import.

**Outcome:** An explicit Backup import of a deck id that has a local delete tombstone adds the deck and keeps it; a sync pull still obeys newest-wins and never resurrects a deck a peer deleted.

**Acceptance criteria**
- [ ] Given a stored delete tombstone (`deletedDecks[id]`) and a backup whose `customDecks` contains that id, when the backup is imported through Manage → Backup → import, then the deck is present afterwards (not removed by the tombstone), with its fields and media.
- [ ] The tombstone is cleared (or the imported deck's `updated` advanced past it) only for ids present in the imported `customDecks`; other tombstones are untouched.
- [ ] A sync pull (`js/github-sync.js`, `js/cloud-sync.js`) keeps the current newest-wins deletion: a payload that does **not** contain the deck, with a tombstone newer than the deck's `updated`, still removes it (no resurrection).
- [ ] The kids-deck case works: `english-first.json` carrying a build-time `updated` earlier than the delete tombstone, imported after a delete, appears with `word,say,hint,picture,sound` and plays its phonics media.
- [ ] Unit tests for the `js/state.js` merge (explicit import vs sync); a browser spec imports a deck after a delete and asserts it survives.
- [ ] No new dependency; release version bumped.

**Out of scope:** the deck bundle (#88); the general sync deletion policy; a UI for undelete; the #89 field-schema reconciliation (already carded).

**Constraints:** keep the union-by-card-id behaviour and the tombstone sweep for sync. An explicit import is authoritative for the ids it names; nothing else changes.

**Context:** `Store.deleteDeck` writes a tombstone (`s.deletedDecks[id] = Date.now()`, `js/state.js:944`), and `mergeData` sweeps any local deck whose `updated` is not newer than its tombstone (`js/state.js:1032-1034`). The Backup import handler calls `this.store.mergeData(await readJSONFile(file))` with no way to say "this is an explicit import" (`js/app.js:1995-2007`). So a deck file carrying a build-time `updated` is older than a later delete and is removed on import, silently. **Reproduced by the implementer (2026-12-22):** a deck with `updated: 1000` and a tombstone `deletedDecks[id] = 2000` is removed by the sweep; the same deck with no `updated` survives (import stamps `Date.now()`).

**Verification**
- Command: `npm test` and `npm run test:browser -- --workers=1`.
- Test scope: data, shared code (`area/data`).
- Required tests: a unit test for the explicit-import path and one for the unchanged sync path; a browser spec that imports after a delete.
- Proof in the merge commit: one line per criterion.

**Risk and rollback:** the risk is resurrecting a deck a peer deleted during sync — guarded by scoping the tombstone clear to the explicit import only. Roll back the commit.

**Dependencies:** Blocked by: none · Relates to: #89, #88 · Blocks: none

**Definition of Done:** see `wiki/products/product-board.md` (Definitions) in the ops hub

**Audit log**
- 2026-12-22: OpenCode (deepseek-v4.1-flash) filed from the #89/#90 session, after verifying that a baked `updated` is removed by a newer delete tombstone and that the deck-file fix depends on re-import-over-existing to work.

## How it happens now

- `deleteDeck` sets `this.state.deletedDecks[id] = Date.now()`.
- `mergeData` merges `data.deletedDecks` into `s.deletedDecks` (max), then after the custom-deck merge runs the sweep: `if (s.customDecks[id] && (s.customDecks[id].updated || 0) <= t) delete s.customDecks[id]`.
- A file import and a sync pull both call `mergeData` with no distinguishing signal, so a deck older than its tombstone is removed in both. An explicit import should win; a sync must not.

## Steps

1. `js/state.js` `mergeData`: add an `explicit = false` option. When set, after the custom-deck merge and before the sweep, iterate `data.customDecks` and, for each entry that was **actually merged** (a plain-object deck that is now in `s.customDecks`, dangerous keys skipped), clear its tombstone **and set the deck's `updated` just past the cleared tombstone** (`max(updated, tombstone + 1)`). The `updated` bump is what makes the import durable: without it the same tombstone returning on a later sync pull would delete the deck again (a genuinely newer peer delete still wins). An entry that was not merged keeps its tombstone. Sync callers leave `explicit` off.
2. `js/app.js`: the Backup import handler passes `{ explicit: true }` (keeping the #89 `unrepresented` report).
3. Bump v45 → v46 (`index.html`, `js/app.js`, `sw.js`, `CACHE_NAME`, and the pin tests).

## Tests

| Criterion | Test |
|---|---|
| 1 (explicit import survives) | `tests/tombstone_import.test.mjs` "an explicit import survives a newer delete tombstone" and "stays through a later sync pulling the same tombstone"; browser `tombstone-import.spec.mjs` "a deck imported after a delete appears, with its fields and media" |
| 2 (only named ids) | `tests/tombstone_import.test.mjs` "an explicit import clears only the ids it names" and "an entry that is not merged does not lose its tombstone" and "a malformed customDecks payload does not wipe tombstones" |
| 3 (sync unchanged) | `tests/tombstone_import.test.mjs` "a sync pull still removes a deck the tombstone deleted" (a stored deck, a payload without it, a newer tombstone) and "a genuinely newer peer delete still removes the imported deck" |
| 4 (kids-deck shape) | `tests/tombstone_import.test.mjs` "an explicit import keeps the deck's fields and media"; browser `tombstone-import.spec.mjs` at-load `cardView` image/media for a `word,say,hint,picture,sound` deck (playback covered by the #87 clip spec) |
| 6 (no dependency, version) | `index.html`/`sw.js` pins bumped to v46; no `package.json` change |

- Command: `npm test` and `npm run test:browser -- --workers=1`.
- Fixture: `tests/browser/fixtures/tombstone-deck.json` (a deck with an early `updated`), imported with a matching tombstone seeded in `localStorage`.

## Constraints

Local-first, no network. The `explicit` flag is on the file-import path only; `js/github-sync.js` and `js/cloud-sync.js` are unchanged and keep newest-wins. The legacy (pre-schema-3) import path is out of scope.

## Open questions

- The general "import vs sync" authority policy, and the #88 bundle import, stay out of scope.
