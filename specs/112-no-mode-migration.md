# #112: Confirm no mode data migration is needed; the strictness key is not repurposed

Status: **built** · Epic #99 · Last verified against: repo `main` `f6fa540` (v56)
Decisions: `docs/decisions/0010-modes-drill-and-review.md` (progress carries across the collapse; `0008` replaced).
Related: #99 (modes and runs, story E) · #108 (two modes) · `specs/99-modes-and-runs.md` §3.

## The card             (copied from issue #112; never edit here — change the card, then recopy)

**Story:** As an existing learner, I want my progress and settings preserved across the mode collapse, so that nothing is lost.

**Outcome:** The practice route is **not persisted**, so the collapse needs **no** data migration. This card is the guard: no `recall`/`cloze`/`audio` value is stored, the strictness key `prefs.decks[id].mode` is untouched and not repurposed, and progress state is unchanged.

**Acceptance criteria**
- [ ] Given the app's stored state, then the practice route is **in-memory only** — no `recall`/`cloze`/`audio` value is written to storage (asserted) — so no mode migration runs.
- [ ] Given a stored strictness mode `prefs.decks[id].mode` (`"standard"`/`"relaxed"`/`"strict"`), then it survives two reloads unchanged.
- [ ] Given stored local state with mastery (`weight`), exposure, the token ledger, `seenToday` and `hasProgress`, then all are unchanged after the collapse; the sync/import payload still excludes `seenToday` (local-only).
- [ ] Given an old payload loads under the two-mode model, then no card is skipped or mis-graded.
- [ ] Unit tests assert: no stored practice mode; the strictness value preserved across reloads; mastery, exposure, the ledger, `seenToday` and `hasProgress` preserved; a regression on grading, the ledger and card-skip.

**Out of scope:** the strictness model (#100/#101); the run axis (#110); the mode names and copy (#108).
**Constraints:** no new dependencies; do not change the ledger key format or the sync payload shape; the new face/mode preference (#104) uses a new key, never `mode`.
**Decisions already made:** Tope, 2026-12-23 — progress carries across the collapse (ADR `0010`); `0008` replaced.

**Verification**
- Command: `npm test` and `npm run test:browser`.
- Test scope: shared data path (`area/data`).
- Required tests: one per criterion; unit guards for the un-persisted route and the preserved keys + a regression on grading, ledger and card-skip.
- Proof in the merge commit: one line per criterion.

**Risk and rollback:** repurposing `prefs.decks[id].mode` for the face choice would clobber a user's strictness setting; the strictness-preserved criterion guards it. Roll back the commit.
**Dependencies:** Blocked by: none · Blocks: none · Ships with: #108

## How it happens now    (files and lines, checked in the worktree at `f6fa540`, v56)

- **The practice route is in-memory only.** `js/routes.js` — `RouteController.activeRoute` is set in the constructor (`:190`, `options.defaultRoute || Routes.REFLEX`) and changed by a route control (`:292`, `this.activeRoute = newRoute`). `js/routes.js` never touches `localStorage` and never calls `Store.save()`; the controller holds no store reference for persistence.
- **Only the strictness mode is stored per deck.** `js/state.js:713-728` — `#deckPrefs(id)` creates `{ mode: null, units: null }` and `setMode(mode)` writes `prefs.decks[id].mode`. `js/state.js:721` reads it through `effectiveMode(...)`; the value is a strictness value (`standard`/`relaxed`/`strict`, from `Modes`), not a route. `js/app.js:1626` wires the strictness control to `store.setMode`.
- **The run shape is stored separately.** `js/state.js:732-750` — `prefs.run` (`{ mode: "zen"|"sprint", size }`) and `prefs.review` (`js/state.js:760-769`, #116) are their own keys; neither is a practice mode.
- **Progress keeps its keys.** `js/state.js` — mastery `progress`/`weight` (`:844-856`), exposure `seen`/`recordSeen`/`exposureOf` (`:870-889`), the token ledger (`TokenExposureLedger`, `:33-99`, storage key `reflex_token_ledger`), daily freshness `seenToday`/`todaySeen`/`recordSeenToday` (`:774-789`), and `hasProgress` (`:1024-1027`). `exportData()` (`:1031-1046`) emits `progress`, `seen`, `prefs` — it does **not** include `seenToday`, which stays local-only.
- **No route value is stored anywhere.** `js/state.js` never references `activeRoute`; `exportData()` has no route key; `prefs.decks[id]` carries only `mode` (strictness) and `units`.

**Gap.** None. The route was already never persisted (the #99 review corrected the story: there is no data migration to run), and the strictness key keeps its meaning. This card adds the **guard** the epic asked for — regression tests that pin the absence of a stored practice mode and the survival of every progress/setting key — and changes no code.

## Steps

1. **Add the unit guard — `tests/no_mode_migration.test.mjs`.** One test per criterion: (C1) no stored practice route; (C2) the strictness value across two reloads; (C3) mastery, exposure, the ledger, `seenToday` and `hasProgress` preserved and `seenToday` absent from the sync payload; (C4) an old payload loads under the two-mode model with a card graded and none skipped; (C5) the grading/ledger/card-skip regression.
2. **Add the browser guard — `tests/browser/no-mode-migration.spec.mjs`.** Run a Drill and a Review session in a real browser, then scan every `localStorage` key and value and assert no practice-route or retired-mode value was stored and that `progress`/`seen` grew; set a strictness `mode`, run a session in each mode, and assert it survives two reloads.
3. **Change no `js/`.** The guard is green against the shipped behaviour, so no asset change and **no release-number bump** (stays **v56**).

## Tests                (one per criterion)

- **C1 — the practice route is not persisted.** Unit: a Store with a deck is driven through a Drill route (mount + a matching input) and a Review route (switch + reveal) on a `RouteController`; every `localStorage` key and value is scanned and asserted to contain no `route`/`activeRoute`/`practiceMode` key, no `Routes` id and no retired `recall`/`cloze`/`audio` value; `prefs.decks[id].mode` is `null` or a strictness value. Source: `js/routes.js` has no `localStorage` and no `.save(`; `js/state.js` never names `activeRoute`.
- **C2 — the strictness key survives two reloads.** Unit: for **each** of `standard`/`relaxed`/`strict`, `store.setMode`, then a fresh `Store` reads `prefs.decks[id].mode` unchanged; a session save (`recordSeen`) in between, then a second fresh `Store`, still reads it unchanged.
- **C3 — progress state preserved and `seenToday` stays local.** Unit: `record` (mastery + token ledger), `recordSeen` and `recordSeenToday` write the three stores; after a reload each full record is deep-equal to before (`hasProgress` still true); a merged payload carrying `seenToday` can neither clobber an existing local entry nor add a new one; `exportData()` has no `seenToday` key and still declares `schema: 3`.
- **C4 — an old payload loads under the two-mode model.** Unit: a pre-collapse `reflex_v3` blob (strictness `strict`, a progress record, exposure, no `prefs.review`, no `seenToday`) is cold-loaded by `new Store()`; `mode` is `strict`; the engine deals every card of the pool (none skipped); a Drill session advances the record (`attempts`/`correct` advance — an exact, non-tautological delta); a Review session on the same payload banks no scored attempt.
- **C5 — the grading/ledger/card-skip regression.** Unit: a correct typed answer advances and banks mastery + a ledger entry; a wrong typed answer banks nothing; giving up records a ledger error and a stumble without inflating the correct count; a normalised card missing the active target is never dealt.
- **Browser.** `tests/browser/no-mode-migration.spec.mjs` (`@data`): a **Drill** session (a correct typed answer, read from the deck) and a **Review** session each grow `progress`/`seen` while every `localStorage` key and value stays clear of any route id or retired mode; the strictness `mode` is not repurposed; and a `strict` value set on the practice surface survives a Drill session, a Review session, and two reloads.

## Constraints          (only those not in AGENTS.md)

- No new dependencies; tests only. Do not change the ledger key format or the sync payload shape.
- Any change under `js/`, `css/` or `index.html` would bump the shared release number; this card makes none, so it stays **v56**.

## Open questions

- None blocking. The face/mode preference (#104) must use a new key; that is #104's contract, guarded here by C2.

## Build

- **Built** on `opencode/112-no-mode-migration` (base `f6fa540`, v56, tests only — no release-number bump). Guard/regression tests for story E: `tests/no_mode_migration.test.mjs` (5, one per criterion) and `tests/browser/no-mode-migration.spec.mjs` (2, `@data`). No `js/` change.
- Tests: `npm test` **447** · `npm run lint` clean · `npm run test:browser -- --workers=1` **128** (+2).
- Independent review (agy/gemini-4-neon-high): CHANGES NEEDED (the first guard was too weak — tautological grading delta, single-storage inspection, no Drill in the browser, a vacuous `seenToday` assertion) → fixed across three rounds → **APPROVE** with no defects (`records/reviews/2026-12-23-card-112-no-mode-data-migration-the-strictness-key-gemini-4-neon-high{,-2,-3,-4}.md`).
- **Merged** `--no-ff` to `main` `0e7c5f7` (2026-12-23) and pushed (Workers Builds deploys); branch and worktree removed, card in **Verify / Dogfood**.
