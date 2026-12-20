# #30: Answer checking is a deck-level setting, inherited and overridable

Status: draft · Last verified against: 95daf52

## The card             (copied from the issue; never edited here — change the card, then recopy)

**Where:** `js/normalizer.js` (`modesForDeck`), deck schema, `#optDefaultStrictness`, `#tabularDeckPinyin`

## Problem
Answer-checking strictness is duplicated: it lives in Practice Setup, in Settings then Options ("Default strictness"), and in the deck builder ("Pinyin tones checking"), and the three can disagree.

## Proposed fix
Make strictness a property of the deck (the data change) and remove the duplicate global and deck-builder controls. This ticket owns the data and the removal of duplicates; the single visible control is owned by #28.

## Acceptance criteria
- [ ] Strictness is stored as a deck property (with the existing inference/default fallback)
- [ ] The duplicate controls in Settings and the deck builder are removed
- [ ] Practice Setup reads the deck property (the override UI lives in #28)
- [ ] No behaviour change to matching itself

## Notes
Owns data; #28 owns the visible control. Source: the deck-first design brief (2026-12-20).

## How it happens now

- **The deck already has a strictness field, twice.** `capabilities.strictness` (#23, `js/routes.js:71-74`) resolves a declared value, else `deck.defaultMode`, else `standard`. `deck.defaultMode` (`js/state.js:232`) is the older field, `"standard"` in every built-in deck.
- **The three controls today:**
  - Practice Setup `#modeSelect` (`index.html:161-164`, filled at `js/app.js:958-962` from `modesForDeck(deck)`) → `store.setMode` → `prefs.decks[id].mode` (`js/state.js:446-450`), the per-deck override.
  - Settings → Options `#optDefaultStrictness` (`index.html:388-392`) → `prefs.defaultStrictness` (`js/app.js:1111-1112`, `:1304-1305`).
  - Deck builder `#tabularDeckPinyin` ("Pinyin tones checking", `index.html:418-420`) → sets the deck's `romanization` to `"pinyin"` or `""` (`js/app.js:1321`, `:1328`, `:1415`, `:1503`), which changes the mode list because pinyin decks get the Relaxed option (`js/normalizer.js:20-32`).
- **The global control is inert.** `prefs.defaultStrictness` is only written (`js/app.js:1305`) and read back into its own select (`js/app.js:1112`); nothing in matching or mode resolution ever reads it (`rg defaultStrictness` finds no other use). So "Default strictness" changes nothing.
- **How the mode is actually resolved:** `store.mode` (`js/state.js:441-444`) = `effectiveMode(prefs.decks[id].mode || deck.defaultMode, deck)`, where `effectiveMode` (`js/normalizer.js:166-169`) clamps to a mode the deck offers. `prefs.defaultStrictness` is not in that chain.

## Steps

1. **One deck property.** Treat `capabilities.strictness` (#23) as the deck's answer-checking default; keep reading the legacy `defaultMode` as the fallback (`deckCapabilities` already does). No new field.
2. **Store resolves from the deck.** `store.mode` (`js/state.js:441-444`) keeps its shape: the per-deck override (`prefs.decks[id].mode`) wins, else the deck's `capabilities.strictness`, clamped by `effectiveMode`. The override remains the #28 control's job; #30 only guarantees the default comes from the deck.
3. **Remove the inert global control.** Delete `#optDefaultStrictness` (`index.html:388-392`), its element binding (`js/app.js:78`), its render (`js/app.js:1111-1112`) and its change handler (`js/app.js:1304-1305`), and drop `prefs.defaultStrictness` from the persisted prefs.
4. **Remove the deck-builder control.** Delete `#tabularDeckPinyin` (`index.html:418-420`) and its wiring (`js/app.js:83`, `:1321`, `:1328`, `:1415`, `:1503`). What replaces "make this deck pinyin" is open question 1; the minimal cut is to infer it (see below).
5. **Practice Setup keeps reading the deck.** `#modeSelect` stays and its default is the deck property; #28 restyles it into the deck-detail override. No change to the option list (`modesForDeck`).
6. **Matching untouched.** `normalizer.js` matching and `effectiveMode` are unchanged.

Visible change: two Settings/editor controls disappear. Per `AGENTS.md`, it waits for Tope before the merge.

## Tests                (one per criterion)

- **Strictness is a deck property with fallback.** Extend the capability tests: `deckCapabilities` resolves `strictness` from a declared value, from legacy `defaultMode`, else `standard`; and `store.mode` returns the deck's strictness when no override is set.
- **The duplicate controls are gone.** Source assertions in `tests/integration.test.mjs`: `index.html` no longer contains `optDefaultStrictness` or `tabularDeckPinyin`, and `js/app.js` no longer references them or `prefs.defaultStrictness`.
- **Practice Setup reads the deck property.** `store.setMode` overrides and `store.mode` falls back to the deck; a deck whose declared strictness is `strict` reports `strict` until overridden.
- **No matching change.** The existing `normalizer.test.mjs` and `decks.test.mjs` suites pass unchanged.

## Constraints          (only those not in AGENTS.md)

- No new dependencies. Matching semantics and `modesForDeck`'s option list are unchanged. The per-deck override key (`prefs.decks[id].mode`) is kept for #28.

## Open questions

1. **What replaces the deck-builder "Pinyin tones checking" control?** Removing it means a custom deck can no longer be marked pinyin, so it loses the Relaxed/tone mode. Options: (a) infer pinyin from the deck's language (a `zh` deck without a declaration is treated as pinyin), which keeps custom Chinese decks working; (b) keep a smaller control that declares the deck's script capability rather than strictness; (c) accept the loss. Proposed: (a). This is the one behaviour risk and needs your call.
2. **Retire `defaultMode`?** Proposed: keep reading it as the fallback and stop writing it; migrating built-in decks to `capabilities.strictness` is optional here.
3. **Does #30 keep the Practice Setup mode select?** The card says Practice Setup reads the deck property and #28 owns the override UI. Proposed: keep the select for now, defaulting to the deck property, and let #28 restyle it.
