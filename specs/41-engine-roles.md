# #41: Card model v2 slice 2 — engine roles from fields

Status: built · Last verified against: (pending merge)

Approved with the recommendations: legacy decks are normalised to `format: 2` at load (open Q1); the `isNativeTypingCompatible` fold is already done by #24 and system-derived gating stays in slice 4 (open Q2); the engine keeps `defaultPair.prompt` as an array internally, the selects show a single field (open Q3).

## As built

- `normalizeDeck` returns lean `{ id, group, unit, values, accepts }` cards; `projectRawCard` is deleted. `cardView(deck, card)` resolves the runtime view (prompt/answer/subtitle/script/phonetic/gloss/speech/lang/isCloze) for the engine, the editor and the unit preview.
- A deck with no `fields` gets the inferred legacy field set (`script`/`phonetic`/`gloss`/`subtitle`) and its cards are mapped to `values` by role; `getDeck` normalises custom decks and built-in `extraCards` the same way, so the engine sees one shape.
- The engine's `activePromptRole`/`activeTargetRole` are field ids (null = `defaultPair`); `#applyRoles` resolves from `values`+`fields`; matching passes the active target field's `system`; `pick()` skips cards the active pair cannot render.
- The role selects list the deck's field labels via `roleOptionsFor`; the editor and unit preview read `cardView`.
- Preserved for legacy decks after normalisation: CJK detection (`isNativeTypingCompatible` also scans `values`) and cloze detection (`deckHasCloze` also scans `values`).

## Findings (not fixed here)

- `js/github-sync.js` has no `publishDeck(deckId)` method, yet `js/app.js:1294` calls `this.sync.publishDeck(...)`: publishing a deck is dead code (pre-existing). `publishDeckToRepo` still emits the legacy card shape; both belong to slice 3.
- `Store.mergeData` (`js/state.js`, custom decks) stores a brand-new synced deck as `{ ...rmeta, updated }` without its `cards` (pre-existing). Slice 3/sync.

## The card             (copied from the issue by hand; never edit the copy here — change the card, then recopy)

Parent: #38 (epic) · Spec: `specs/typed-card-fields.md` (the locked brief) plus a per-card spec written on pickup
Ships with: follows slice 1 (#40, merged `719b2ec`); precedes the editor slice (slice 3) and mode gating (slice 4).

**Story:** As a learner, I want the engine to deal and grade a card by the deck's declared field ids, so any deck shape (two scripts, two phonetics, Latin + IPA) drills correctly, TTS speaks the deck's chosen speech field, and a card missing a value the active pair needs is skipped rather than shown blank.

**Outcome:** The fixed `prompt` / `answer` / `script` / `phonetic` / `gloss` / `subtitle` slots are gone from the runtime. The engine and app read a `format: 2` deck's `fields`, `defaultPair` and `speechField`. The transitional projection `projectRawCard` (added by slice 1) is removed.

**Acceptance criteria**
- [ ] The engine deals a card by reading `card.values` for the active prompt field id(s) and target field id; `defaultPair` supplies the initial pair. No engine or app code reads `card.prompt` / `card.answer` / `card.script` / `card.phonetic` / `card.gloss` / `card.subtitle` for a `format: 2` card.
- [ ] `projectRawCard` is deleted; `normalizeDeck` no longer emits a projected legacy view on a `format: 2` card.
- [ ] The role matrix (prompt / target selects) is populated from the deck's declared `fields` (label + id), replacing the fixed `script` / `phonetic` / `gloss` options; flipping roles still works and does not reset progress.
- [ ] `speechField` drives TTS: the spoken text is `values[speechField]` and its `lang`, on every route (the spoken side never becomes the romanisation or the translation when roles are flipped).
- [ ] A card whose `values` lack a non-empty value for any active prompt field or the target field is skipped when dealing (never a blank prompt). If the active pair empties the pool, the engine reports the empty state rather than dealing a blank card.
- [ ] Cloze still works through the engine: a `sentence` field drives the cloze routes and the paired field's system grades the blank (keeps #40's behaviour).
- [ ] Every behaviour asserted today in the engine / route / normalizer tests still passes, rewritten against field ids.
- [ ] A deck with no declared `fields` (a custom deck from the current editor, which slice 3 re-authors) still runs: it is normalised to `format: 2` with inferred fields and values at load, so the engine sees one shape. (Decision recorded in the spec.)

**Out of scope:** the editor and import/export in `format: 2` (slice 3); system-derived mode gating and input compatibility (slice 4); the Cloudflare host and media fields (slices 5–7).
**Constraints:** no new dependencies; build-free; matching stays synchronous (`PRODUCT.md:55`); card `id`s and progress keys unchanged; no new user-visible surface beyond the role selects changing to field labels.
**Decisions already made:** rework Reflex in place; no data migration; the role enum, system registry and grading matrix are locked by spike #39 (`specs/typed-card-fields.md` §2–§4).
**Context:** brief §2 (roles) and §3 (schema); current engine role projection in `js/engine.js:41-93`; projection to remove in `js/state.js:245-278`.

**Verification**
- Command: `npm test`
- Test scope: engine internals change but the visible result is the same drill → unit and regression tests, plus one Playwright pass of the role selects on a `format: 2` deck (the role options are now the deck's field labels).
- Required tests: one per criterion.
- Proof in the merge commit: one line per criterion.

**Risk and rollback:** touches the drill core (`js/engine.js`), deck normalisation (`js/state.js`) and the app's card render; no user data is at stake (unreleased). Revert the merge commit to undo. Visible change (role selects) waits for Tope before the merge.

**Dependencies:** Blocked by: none (#40 merged) · Blocks: slices 3–4

**Definition of Done:** see `wiki/products/product-board.md` (Definitions) in the ops hub.

**Audit log**
- 2026-12-20: OpenCode (deepseek-v4.1-flash) filed this slice from the locked brief; spec to be written on pickup.

## How it happens now

- **Cards are stored with a projected legacy view.** `normalizeDeck` (`js/state.js:326-340`) runs each raw card through `projectRawCard` (`:245-278`), which maps `values` onto `prompt`/`answer`/`answers`/`subtitle`/`script`/`phonetic`/`gloss`/`isCloze`, then `normalizeCard`. The stored card carries both `values` and the legacy slots.
- **The engine projects fixed roles, not field ids.** `#applyRoles` (`js/engine.js:41-93`) copies the fixed slots into `card._original` and maps `activePromptRole`/`activeTargetRole` (`"prompt"`, `"answer"`, `"script"`, `"phonetic"`, `"gloss"`) back onto the same-named slots via `getVal` (`:77-84`). `setRoles`/`flipRoles` (`:98-119`) take those role names.
- **TTS reads the fixed prompt.** `#applyRoles` sets `card.speech = orig.prompt` (`js/engine.js:59`); `audio.js:335-336` reads `card.speech` and `card.lang`.
- **Matching reads the deck, not the active field.** `#matches` (`js/engine.js:179-184`) and `routes.js:431-434` pass the whole deck; `targetSystemFor` (`js/normalizer.js:64-71`) always resolves `deck.defaultPair.target`, so a flipped target is graded by the wrong system.
- **The pool is not filtered by the active pair.** `store.pool()` (`js/state.js:585-588`) filters only by selected units; `engine.pick()` (`:139-164`) can deal a card with no value for the current prompt/target.
- **The role matrix is hardcoded.** `index.html:187-202` fixes the options to `script`/`phonetic`/`gloss`; `renderPractice` (`js/app.js:974-977`) sets the selects to `engine.activePromptRole`/`activeTargetRole`.
- **The app.js `isNativeTypingCompatible` fold is already done.** #24 (merged `95daf52`) replaced both call sites with `deckCapabilities(deck).script !== DeckScript.NATIVE` (`js/app.js:557`, `:850`), and `tests/integration.test.mjs:198` forbids `app.js` naming the legacy function. See open question 2.

## Steps

1. **Canonical card shape (`js/state.js`).** `normalizeDeck` returns `{...meta, cards}` where each card is `{ id, group, unit, values, accepts }` only. Delete `projectRawCard`. `missingRequired` and the required-value load warning stay.
2. **Legacy → format 2 at the boundary.** `normalizeDeckMeta` gains a synthesized field set for a deck that declares none: `script` (writing, `latin-diacritic`), `phonetic` (phonetic, `pinyin` when `raw.romanization === "pinyin"` else `latin-diacritic`), `gloss` (meaning, `plain`), `subtitle` (context, `plain`); `defaultPair { prompt: ["script"], target: "phonetic" }`; `speechField: "script"`. A legacy raw card is mapped to `values` by role (writing ← `script||prompt`, phonetic ← `phonetic||answers[0]`, meaning ← `gloss||subtitle`, context ← `subtitle||gloss`; prompt field ← `prompt`; `accepts` ← `answers[1..]` + `aliases`). So every deck the engine sees is format 2. This replaces the projection that slice 1 added and keeps the current editor working until slice 3.
3. **Custom decks and extra cards.** `getDeck` (`js/state.js:503-514`) normalises a custom deck (and a built-in deck's `extraCards`) through the same path so it carries `fields`/`values`. Card `id`s and progress keys are unchanged.
4. **Engine reads fields (`js/engine.js`).** `activePromptRole`/`activeTargetRole` hold field ids; defaults come from `deck.defaultPair`. `#applyRoles` resolves the runtime view from `values` + `fields`: `prompt = pair.prompt.map(id=>values[id]).filter(Boolean).join(" ")`, `target = values[pair.target]`, `answers = [target, ...card.accepts]`, `subtitle`/`script`/`phonetic`/`gloss` from the first field of each role (for the app and cloze), `isCloze` when a prompt field's system is `sentence`, `speech = values[deck.speechField]`, `lang` = the speech field's lang. A legacy card (no `values`) keeps the current fixed-slot branch.
5. **Matching uses the active target field's system.** `#matches` and `routes.js` pass `system: targetFieldSystem(deck, activeTargetRole)` to `evaluateInput` (which already honours `options.system`), instead of relying on `deck.defaultPair.target`.
6. **Paired-card skipping.** Add `cardHasPair(deck, card)` (all active prompt ids and the target id have a non-empty `values` entry; a legacy card always passes). `engine.pick()` filters the pool with it; an empty filtered pool yields the existing `phase = "empty"`.
7. **Role matrix from fields.** Add `roleOptionsFor(deck)` (exported from `js/state.js`): the deck's `fields` as `{ id, label }`, or the legacy `script`/`phonetic`/`gloss` list when no fields. `app.js` populates both selects from it in `renderPractice` and on deck change; defaults are the engine's active field ids.
8. **Tests.** Rewrite the engine/role cases in `tests/features_v3.test.mjs` against field ids; extend `tests/card_model.test.mjs` for the removed projection and the legacy conversion; add engine tests for the new criteria; keep `tests/decks.test.mjs`, `tests/normalizer.test.mjs`, `tests/routes.test.mjs` green.

## Tests                (one per criterion)

- **Engine deals from values:** build a format-2 deck, run `engine.next()`, assert `card.prompt`/`card.answer` come from `values` and the stored card has no legacy slots.
- **Projection removed:** `normalizeDeck` output card has `values` and no `prompt`/`script`; `projectRawCard` is no longer exported.
- **Role matrix from fields:** `roleOptionsFor(deck)` returns the deck's field labels/ids; a fieldless deck returns the legacy trio; `setRoles`/`flipRoles` swap the runtime sides without resetting progress.
- **speechField TTS:** a deck with `speechField: "form"` sets `card.speech` to the `form` value and `card.lang` to its lang, even when the target role is flipped.
- **Paired-card skipping:** a card missing the target value is never dealt; a pool where every card misses the pair yields `phase === "empty"`.
- **Cloze via sentence field:** a `sentence` prompt field drives the cloze routes and a pinyin paired field accepts tone numbers (route/engine test).
- **Behaviour preserved:** the engine, route and normalizer suites pass after the rewrite.
- **Legacy deck runs:** a deck with no `fields` (legacy raw cards) deals, matches and speaks through the synthesized fields.

## Constraints          (only those not in AGENTS.md)

- No new dependencies. Build-free. Matching synchronous. Card ids and progress keys unchanged. No new visible surface beyond the role selects now listing the deck's field labels.

## Open questions

1. **Legacy decks in slice 2.** The editor still writes legacy cards (slice 3 re-authors it). Proposed: normalise a fieldless deck to format 2 at load (step 2), so the engine has one shape. Alternative: keep a fixed-slot fallback in the engine and leave fieldless decks untouched. Recommendation: normalise at the boundary — one engine path, and the conversion is the inverse of the projection being removed.
2. **The `isNativeTypingCompatible` fold.** The two `js/app.js` call sites already route through `deckCapabilities` since #24 (merged), so the fold named in the card is already satisfied. What remains is making `deckCapabilities` derive the script kind from the declared field systems instead of the `deck.lang` regex — which is slice 4 ("Modes from systems"). Recommendation: record the fold as done and leave system-derived gating to slice 4, rather than build a second, half version here. Confirm.
3. **Combined prompts.** `defaultPair.prompt` is an array (brief §3) but the role selects are single-valued. Proposed: the engine keeps prompt as an array internally; the selects show a single field (the first) for now, and combined prompts arrive with the editor (slice 3). Confirm the array stays engine-side only.
