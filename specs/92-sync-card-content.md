# #92: A newer deck's card values win, so updated content syncs

Status: built · Last verified against: branch `opencode/92-sync-card-content` (v47)

## The card

Parent: none · Relates to: #89, #88, #90 · From: Tope's report (the English kids deck work, ops-hub `work/reflex-kids-deck.md`)

**Story:** As a user, when I update a deck's content and sync it to another device (or import the newer file), I want the updated cards to show, so a fixed or changed value is not stuck on the old copy.

**Outcome:** After cloud sync (or importing a newer file) a device that already holds the deck shows the newer deck's card values; a not-newer incoming deck still cannot overwrite the stored one.

**Acceptance criteria**
- [ ] Given a device holding deck id D whose card c has `word: "cow"`, when a **newer** same-id deck D whose card c has `word: "🐄"` is pulled via cloud sync, then the device shows `"🐄"` (the incoming card's values win for a card present in both).
- [ ] The same holds for an explicit Backup import of the newer file over the existing deck.
- [ ] Cards only the device has are kept (union by id) and new incoming cards are added.
- [ ] A **not-newer** (older) incoming deck does **not** overwrite the stored card's values (keeps today's fill-missing-only behaviour).
- [ ] Progress, exposure and per-deck prefs are unchanged.
- [ ] Unit tests for the `js/state.js` merge (newer replaces, older fills); a browser spec imports/syncs an updated deck onto a device that already has it and asserts the new value renders.
- [ ] No new dependency; release version bumped.

**Out of scope:** real-time or multi-writer conflict resolution; per-field edit history; the deck bundle (#88).

**Constraints:** keep the union-by-card-id behaviour (never delete a stored card on merge) and newest-wins by the deck's `updated`. Do not change the explicit-import tombstone behaviour (#91).

**Context:** `Store.mergeData` merges custom decks by card id and keeps the stored card, only **filling values it lacks** from the incoming twin (`js/state.js`, the fill loop: `if (!Object.hasOwn(cur.values, fid) || cur.values[fid] == null || cur.values[fid] === "") cur.values[fid] = v`). An **overwrite** is never applied, so a changed value never propagates. Reproduced (2026-12-22, current `main`): a stored card `{word:"cow"}` merged with an incoming newer card `{word:"🐄"}` stays `"cow"`, and so does an explicit re-import. This is why the kids deck's emoji `word` shows on the Chromebook (fresh import) but not on Android Chrome after cloud sync (Android already held the card with the old spelling). Related: #89 kept "do not lose a stored card's values"; #90 gets the new code to clients.

**Verification**
- Command: `npm test` and `npm run test:browser -- --workers=1`.
- Test scope: data, shared code (`area/data`), visible on the deck/card.
- Required tests: a unit test that a newer incoming deck replaces a shared card's changed value while an older one does not; a browser spec that imports or syncs an updated deck over an existing one and asserts the new value renders.
- Proof in the merge commit: one line per criterion.

**Risk and rollback:** overwriting a card could lose a local edit — guarded by only overwriting when the incoming deck is strictly newer (a local edit bumps the deck's `updated`); never delete a local-only card. Roll back the commit.

**Dependencies:** Blocked by: none · Relates to: #89, #88, #90 · Blocks: none

**Definition of Done:** see `wiki/products/product-board.md` (Definitions) in the ops hub

**Audit log**
- 2026-12-22: OpenCode (deepseek-v4.1-flash) filed from Tope's report (kids-deck emoji missing on Android Chrome after cloud sync), reproduced in node against current `main`.

## How it happens now

- The custom-deck merge builds `merged = normalizeCards(fields, local.cards)` (the stored cards) and, for each incoming card with a shared id, only **fills** a field the stored card lacks. A field both declare keeps the stored value.
- So a changed value (the kids deck's emoji `word`) never reaches a device that already holds the card. The deck's `updated` already decides schema/metadata adoption (`adoptIncoming`); the card content ignores it.

## Steps

1. `js/state.js` `mergeData`: in the card merge, when the incoming deck is strictly **newer** (`newer`, i.e. `remote.updated > local.updated`), let the incoming card's declared values **overwrite** the stored card's (a value the incoming card omits is kept, so nothing is dropped). When it is not newer, keep today's fill-missing-only behaviour. Cards are still unioned by id; a local-only card is never removed; progress/seen are untouched.
2. Bump v46 → v47 (`index.html`, `js/app.js`, `sw.js`, `CACHE_NAME`, and the pin tests).

## Tests

| Criterion | Test |
|---|---|
| 1 (newer replaces, sync) | `tests/deck_content_sync.test.mjs` "a newer incoming deck replaces a shared card's changed value"; browser `deck-content.spec.mjs` "an updated value renders over the existing card without a reload" (asserts `#cardPrompt` shows the emoji, no reload) |
| 2 (explicit import) | `tests/deck_content_sync.test.mjs` "an explicit import of a newer deck replaces a value too"; the browser spec imports the newer file via the Backup control |
| 3 (union kept) | `tests/deck_content_sync.test.mjs` "cards only the device has are kept and new cards are added" |
| 4 (older fills only) | `tests/deck_content_sync.test.mjs` "an older incoming deck does not overwrite but still fills a missing value" and "a newer card's empty value does not wipe a stored value" |
| 5 (progress unchanged) | `tests/deck_content_sync.test.mjs` "progress, exposure and prefs are unchanged" |
| 7 (no dependency, version) | `index.html`/`sw.js` pins bumped to v47; no `package.json` change |

- Command: `npm test` and `npm run test:browser -- --workers=1`.
- Fixtures: `tests/browser/fixtures/deck-content-old.json` (`word: "cow"`) and `deck-content-new.json` (`word: "🐄"`, newer `updated`), same deck id.

## Constraints

Local-first, no network. Only a strictly newer incoming deck overwrites card values; an older or equal one cannot. The `#89` schema reconciliation and the `#91` explicit-import tombstone handling are unchanged.

## Open questions

- Whether a value the newer deck deliberately removed should be cleared (out of scope; today the stored value is kept, and an explicit `""`/`null` never wipes a non-empty one). Multi-writer conflict resolution stays out of scope.
- Only a card's **values** are updated by a newer deck; a changed `group`/`unit` on a shared id does not move (out of scope here).
