# #89: Import: merging a newer deck keeps the old field schema and silently drops values

Status: built · Last verified against: branch `opencode/89-import-merge-schema` (v45)

## The card

Parent: none · Relates to: #88 · From: the English kids deck work (ops-hub `work/reflex-kids-deck.md`)

**Story:** As a deck author, when I re-import a deck whose fields changed, I want the deck to adopt the new fields and keep its values, so an import never silently loses my media.

**Outcome:** Importing a deck over an existing same-id deck reconciles the field schema and preserves values (or warns) — it never silently drops a field.

**Acceptance criteria**
- [ ] Given a stored deck and an incoming same-id deck that declares **additional fields**, when imported, then the deck adopts the incoming field set and existing cards keep their values for those fields.
- [ ] Given an incoming value for a field the stored deck lacks, when imported, then it is preserved, not dropped; anything that cannot be represented is reported to the user.
- [ ] Given an incoming deck with a missing or older `updated`, when its fields differ, then the schema still reconciles (do not rely on the timestamp alone).
- [ ] Progress, exposure and other decks are unchanged.
- [ ] Unit tests for the `js/state.js` merge; a browser spec imports an old deck then a newer one and asserts the new fields and values survive.
- [ ] No new dependency; release version bumped.

**Out of scope:** the bulk/backup merge policy for progress; the deck bundle (#88).

**Constraints:** keep the union-by-card-id behaviour for cards; do not lose a stored card's values; prefer adopting the incoming schema when it is a superset.

**Context:** `Store.mergeData` refreshes a deck's metadata only when `remote.updated > local.updated` (`js/state.js:1015-1031`); `normalizeCards`/`cardValuesFor` keep only the deck's declared field ids (`js/state.js:290-320,430-444`), so values for undeclared fields vanish at load. Reproduced (2026-12-22): an old deck `[word,say]` plus the new deck (fields word,say,hint,picture,sound, no `updated`) → stored fields stayed `[word,say]`, 245 cards, the phonics card's `sound`/`picture` present in storage but stripped at load (no image shown, audio fell back to speech). This is how the kids deck broke on a device that had imported the earlier version.

**Verification**
- Command: `npm test` and `npm run test:browser -- --workers=1`.
- Test scope: shared code, data + visible effect (`area/data`, `area/ui`).
- Required tests: one per criterion; a browser spec importing an old deck then a superset deck.
- Proof in the merge commit: one line per criterion.

**Risk and rollback:** adopting a schema could re-normalise stored cards; a regression test must show existing values and progress survive. Roll back the commit.

**Dependencies:** Blocked by: none · Relates to: #88, #46, #47 · Blocks: none

**Definition of Done:** see `wiki/products/product-board.md` (Definitions) in the ops hub

**Audit log**
- 2026-12-22: OpenCode (deepseek-v4.1-flash) filed from the kids deck work (import dropped the media fields).

## How it happens now

- `mergeData` (custom-deck loop) unions cards by id and adopts `normalizeDeckMeta(remote)` **only when `remote.updated > local.updated`**, so a deck with no (or older) `updated` keeps the stored `fields`, `defaultPair` and `speechField`.
- `normalizeCards` → `cardValuesFor` keeps only ids in the deck's `fields` (`known.size && !known.has(id) → skip`), so a card value for a field the stored deck does not declare is dropped, silently.
- At load `cardView` reads only the deck's fields, so even a value that survived in storage is invisible.

## Steps

1. `js/state.js`: add `reconcileFields(primary, secondary)` — the union, `primary` definitions first, nothing in `secondary` lost — and `collectUnrepresented(rawCards, fields, map, deckId)`, which records per deck the raw values whose field id the merged schema cannot hold (`Set`, arrays rejected).
2. `js/state.js` `mergeData`: replace the custom-deck loop. Skip dangerous keys (`__proto__`/`constructor`/`prototype`) and look up the local deck with `Object.hasOwn`. For an existing deck, decide which schema wins: an **older or timestamp-less** deck appends (local field definitions and metadata survive), while a **newer or true superset** adopts the incoming definitions/metadata. Reconcile the field sets **first**, then normalise **both** the stored and the incoming cards against the merged schema (so a value for a local-only field is not dropped), merge the incoming cards by id, and **fill any value a stored card lacks** from its incoming twin. Return `{ unrepresented: [fieldId…] }` for decks that survive the tombstone sweep (and `console.warn`).
3. `js/app.js`: the Backup import reports the returned `unrepresented` list in its toast instead of always "Backup restored and merged."
4. Bump v44 → v45 (`index.html`, `js/app.js`, `sw.js`, `CACHE_NAME`, and the pin tests).

## Tests

| Criterion | Test |
|---|---|
| 1 (adopt superset; keep values) | `tests/import_merge.test.mjs` "#89 an incoming deck that declares additional fields adopts them and keeps their values"; browser `import-merge.spec.mjs` "the new fields and values survive an import over an older deck" |
| 2 (preserve + report) | `tests/import_merge.test.mjs` "a stored card gains a value for a newly declared field" and "unrepresented values are reported"; browser "a value the merged schema cannot represent is reported" |
| 3 (ignore `updated`) | `tests/import_merge.test.mjs` "a missing or older updated still reconciles when the fields differ" (both a missing and an explicit older `updated`) |
| 4 (progress/exposure/other decks) | `tests/import_merge.test.mjs` "progress, exposure and other decks are untouched" |
| local-only field value | `tests/import_merge.test.mjs` "an incoming value for a field only the local schema declares is preserved, not dropped" |
| older deck must not clobber | `tests/import_merge.test.mjs` "an older deck's differing fields do not clobber local definitions or metadata" |
| union-by-id / idempotent | `tests/import_merge.test.mjs` "cards are unioned by id" and "a re-import of an identical deck changes nothing" |
| hostile key | `tests/import_merge.test.mjs` "a hostile __proto__ deck key does not pollute Object.prototype" |
| 6 (no dependency, version) | `index.html`/`sw.js` pins bumped to v45; no `package.json` change |

- Command: `npm test` and `npm run test:browser -- --workers=1`.
- Browser fixtures: `tests/browser/fixtures/import-merge-old.json`, `import-merge-new.json`, `import-merge-dropped.json` (a same-id deck with extra fields, a superset with no `updated`, and a deck carrying an undeclared field).

## Constraints

Local-first, no network. `mergeData`'s other consumers (`js/github-sync.js`, `js/cloud-sync.js`) ignore the new return value, so they are unchanged. The union keeps every stored card and its values; only values no field can represent are reported (not discarded from the incoming payload — they simply cannot be stored). When the incoming deck is **older or carries no `updated`**, its differing field definitions do not overwrite the local ones: only genuinely new field ids are appended and deck metadata changes only for a newer deck or a true superset, so a stale sync cannot revert newer local edits. Accepted: because the union brings a field back, a field the user deliberately removed locally returns on a later import (the card does not ask for field deletion).

## Open questions

- The bulk/backup merge policy for progress, and the deck bundle (#88), stay out of scope.
