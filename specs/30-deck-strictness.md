# #30: Remove the dead global strictness control

Status: re-scoped 2026-12-21 · Last verified against: 0fda24e

Re-scoped after the card-model v2 rework (epic #38): the deck-level strictness
data change this card once asked for is obsolete. Grading rules live on the
field's `system` and the level is chosen by the session (`specs/typed-card-fields.md`
§4, lines 96 and 115). The deck-builder pinyin control is already gone. What
remains is the inert global Settings control.

## The card             (copied from the issue; never edited here — change the card, then recopy)

**Where:** `index.html` (`#optDefaultStrictness`), `js/app.js`

**Re-scoped 2026-12-21** after card-model v2 (#38): the deck-level "strictness
property" data change is obsolete — grading rules live on the field's `system`
and the level is chosen by the session (`specs/typed-card-fields.md` §4). Only
the inert Settings "Default strictness" control remains.

## Problem
Answer-checking strictness was duplicated across Practice Setup, Settings and the
deck builder. Card-model v2 resolved the design, leaving the Settings control
inert: it writes `prefs.defaultStrictness`, which nothing reads.

## Proposed fix
Remove the dead global control and its pref. Do not add a deck-level strictness
property.

## Acceptance criteria
- [ ] The dead Settings control `#optDefaultStrictness` is removed; `js/app.js` no longer references it or `prefs.defaultStrictness`
- [ ] The deck-builder pinyin control `#tabularDeckPinyin` is gone (already removed)
- [ ] Practice Setup keeps reading the per-system level; no deck-level strictness property is added
- [ ] No behaviour change to matching itself
- [ ] Release version bumped v19 → v20

## Notes
#28 owns the visible control.

## Re-scope (2026-12-21)

Card-model v2 (slices 1–4, v12–v15; later media slices v16–v19) already
delivered the substance:

- **Strictness is a per-system level chosen by the session.** `targetSystemFor`
  (`js/normalizer.js:73-80`) reads the target field's `system`; `modesForSystem`
  (`:83-99`) offers the levels; Practice Setup `#modeSelect` (`index.html:161-162`,
  filled at `js/app.js:974`) selects one, persisted per deck by `store.mode`
  (`js/state.js:673-681`). Practice Setup is the session's level control; the
  originally requested deck-level strictness property is deliberately *not*
  wanted (the locked brief: "no per-deck toggle").
- **The deck-builder pinyin control is gone.** `#tabularDeckPinyin` was removed
  by the v14 slice-3 editor rework (#42); `grep -rn tabularDeckPinyin index.html js`
  finds nothing.
- **The inert global control remains.** Settings → Options "Default strictness"
  `#optDefaultStrictness` (`index.html:418-419`) writes `prefs.defaultStrictness`
  (`js/app.js:87`, `:1134-1135`, `:1518-1519`) which nothing reads. This is the
  only residual work, and the locked brief wants "no global default".

Criterion 4 (no matching change) holds throughout: this change touches no
matching code.

## Steps

1. **Delete the Settings control.** Remove the `#optDefaultStrictness` label and
   select from `index.html` (the "Default strictness" `field--spaced` block in the
   Options panel).
2. **Delete its wiring.** Remove the element binding (`js/app.js:87`), the render
   block (`js/app.js:1134-1135`) and the change handler (`js/app.js:1518-1519`).
3. **Drop the dead pref.** Nothing initialises or normalises `prefs.defaultStrictness`
   (`js/state.js` `emptyState()` has no such key), so removing the writer is
   enough; a stale key in an existing saved state is inert and is left alone.
4. **Leave the capability descriptor.** `deckCapabilities().strictness`
   (`js/routes.js:59`) is a documented descriptor output with a test
   (`tests/routes.test.mjs:608`); it is not UI dead code, so it stays.
5. **Bump the release version** v19 → v20 (`index.html`, `js/app.js`, `sw.js`,
   `tests/integration.test.mjs`, `tests/theme.test.mjs`): `index.html` and
   `js/app.js` change, so installed clients must be cache-busted.

Visible change: one Settings control disappears. Per `AGENTS.md`, it waits for
Tope before the merge.

## Tests                (one per criterion)

- **The dead control is gone.** Source assertions in `tests/integration.test.mjs`:
  `index.html` no longer contains `optDefaultStrictness` or "Default strictness",
  and `js/app.js` no longer references `optDefaultStrictness` or
  `prefs.defaultStrictness`.
- **Matching unchanged.** The existing `normalizer.test.mjs` and `decks.test.mjs`
  suites pass unchanged.
- **Version bumped.** The existing version-pin tests assert `reflex-v20`.

## Constraints          (only those not in AGENTS.md)

- No new dependencies. No matching change. Do not add a deck-level strictness
  property or any global strictness control.

## Open questions

1. **Should the residual live on #30 or #28?** #28 owns the single visible
   strictness control; this is a two-line dead-code removal. Decided for this
   build: keep it on #30 and close #30 when merged (Tope's call).
2. **Retire `defaultMode`?** Out of scope here; `store.mode` still reads it as
   the legacy fallback (`js/state.js:675`).
