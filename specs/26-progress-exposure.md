# #26: Progress on the deck card — mastery, with exposure kept separate

Status: draft · Last verified against: a3f618a (main, v21)

Re-scoped 2026-12-21 (board review). The original premise — "there is no single
answer to how well do I know this deck?" — is stale: mastery already ships as one
figure on four sites (see Review). The residual work is the **exposure track**
(cards seen in unscored modes, never correct) and the **duplicate Settings mastery
figure**. Mastery and exposure stay separate; mastery stays one calculation
(Tope, 2026-12-21).

## The card             (copied from the issue; never edited here — change the card, then recopy)

**Where:** `js/state.js`, `js/app.js` (exposure tracking), the `#deckSummaryCard` in Settings

**Re-scoped 2026-12-21**: mastery already ships as one figure, so the original
premise is stale; the residual work is the exposure track and the duplicate
Settings figure.

## Problem

The card assumed there was "no single answer to how well do I know this deck?".
That is no longer true: mastery is one value (`store.unitMastery`) shown
identically on the home deck card (`js/app.js:556-563`), the practice surface
(`js/app.js:979-983`) and the Settings deck summary (`js/app.js:1241-1242`). What
remains missing is the **exposure track** — audio and locked launches that count a
card as *seen*, never correct (#25) — and the duplicate Settings figure.

## Proposed fix

Add exposure as a separate, deck-anchored count (cards seen in unscored modes),
never folded into mastery. Remove or unify the Settings deck-summary figure so
there is one mastery number (coordinating with #31, which moves that Settings
card). Mastery and exposure stay separate (Tope, 2026-12-21); mastery stays one
calculation, shown the same everywhere. The surfaces that display them are #27
(home) and #28 (practice surface).

## Acceptance criteria
- [ ] Exposure is tracked per deck (cards seen in audio/locked modes) and never changes the mastery figure
- [ ] There is a single mastery calculation; no second mastery figure is introduced
- [ ] The duplicate Settings deck-summary mastery figure is removed or unified (coordinating with #31)
- [ ] Mastery stays consistent across the home card and the practice surface (both already read `store.unitMastery`)

## Out of scope
The home deck-card layout (#27) and the practice-surface layout (#28) — both own
their display; this card owns the values.

## Notes
Depends on #25 (shipped v10, `9f71591`). Touches the practice surface (#28,
shipped v21) and the Settings card #31 moves; coordinate rather than duplicate.
Source: the deck-first design brief (2026-12-20); re-scoped against
`records/2026-12-21-reflex-board-review.md` (ops-hub).

## Verification
- Command: `npm test`.
- Test scope: unit tests for the exposure counter (proving it never feeds
  mastery); source assertions for the single mastery calculation and the
  removed/unified Settings figure.
- Proof in the merge commit: one line per criterion.

**Audit log**
- 2026-12-21: OpenCode (deepseek-v4.1-flash) re-scoped after the board review:
  mastery already ships as one figure; the residual is the exposure track plus
  the duplicate Settings figure. Recommended by Tope.

## Review (2026-12-21, spec agent)

Checked against `main` `a3f618a` (v21). The re-scope is sound, with three
corrections to make before building.

- **Mastery is already one figure — confirmed.** A single calculation
  (`Store.mastery`, `js/state.js:739-744`; `Store.unitMastery`, `:746-749`)
  feeds four display sites: the home deck card (`js/app.js:556-563`), the
  practice surface header (`:981-983`), the per-unit tiles (`:1131-1143`) and
  the Settings deck summary (`:1238-1243`). There is no second mastery
  calculation anywhere, so criterion 2 is already met and nothing should change
  here.
- **The exposure track is genuinely absent.** The only "seen" today is
  `sessionCardsSeen`, an in-memory counter on the app (`js/app.js:116`),
  reset when an Audio Flashcards session starts (`:271`), incremented per mount
  (`:646`) and shown in the sensory HUD (`:796-800`). It is never persisted and
  is not per deck. `Store.record()` (`js/state.js:751-784`) is the only
  persistence path and the audio route is excluded from it
  (`js/routes.js:609-612`), so no exposure record reaches storage. This is the
  real residual work.
- **Name collision.** `TokenExposureLedger` (`js/state.js:32-168`) already uses
  "exposure" for token-level reviews/errors. The new deck/card track must not
  reuse that word inside the store, or the two will be confused. Suggested name:
  `seen`.
- **The "duplicate Settings figure" is not a second calculation.** It is the
  same `unitMastery` value re-displayed in Settings → Decks
  (`#deckSummaryCard`, `index.html:252-258`; `#deckSummaryMetrics`,
  `js/app.js:1238-1243`). Calling it a "duplicate" is a UX judgement, not a
  correctness bug. Since #31 already restructures Settings and moves that card,
  the cleanest split is for #26 to own the exposure data only and for #31 to
  decide the Settings card's fate (see Open question 1); otherwise two cards
  edit the same markup.
- **Sync impact.** `exportData()`/`mergeData()` (`js/state.js:872-955`) carry
  `progress`; a new exposure map must be added to both with a merge rule, or the
  track is lost across cloud/GitHub sync. Schema stays 3 (additive).

Consequence: with the Settings change deferred to #31, #26 becomes a data-only
change (no user-visible change), so per `AGENTS.md` it does not wait for Tope
before the merge once reviewed.

## How it happens now

- **Mastery (one calculation).** `Store.weight()` (`js/state.js:732-737`) decays
  a per-card weight; `Store.mastery()` (`:739-744`) maps it to 0..1 (unseen = 0);
  `Store.unitMastery()` (`:746-749`) averages over cards. Only `Store.record()`
  (`:751-784`) writes `state.progress`, keyed `"<deckId>::<cardId>"` (`#pkey`,
  `:727-729`) to `{ w, n, c, t }`.
- **The scored/exposure split.** `RouteController.#recordScored()` skips the
  store entirely for Audio Flashcards (`js/routes.js:609-612`), so exposure
  modes bank no mastery, accuracy or streak (#25). The route registry already
  tags Audio Flashcards as `exposure` (`js/routes.js:32-46`).
- **The transient counter.** `sessionCardsSeen` (`js/app.js:116`) is reset per
  audio session (`:271`), bumped per mount in the `SENSORY_FLASH` branch
  (`:643-648`) and rendered as `"N seen · M cards"` (`js/app.js:796-800`).
- **Display sites for mastery.** Home card `"N% known"` (`js/app.js:556-563`);
  practice surface header (`:979-983`); unit tiles (`:1131-1143`); Settings deck
  summary (`:1238-1243`).
- **State and sync.** `emptyState()` (`js/state.js:170-180`) holds `progress` and
  `prefs`; `exportData()` (`:872-886`) and `mergeData()` (`:893-955`) move them
  (progress merge = latest `t` wins). `resetProgress()` (`:863-868`) clears
  `progress` only.
- **Version pins.** `?v=21` in `index.html:17` and `:522`, `sw.js:9`
  (`CACHE_NAME = "reflex-v21"`), `js/app.js:592`; pinned by
  `tests/integration.test.mjs` and `tests/theme.test.mjs`.

## Steps

1. **State shape.** Add a top-level `seen: {}` to `emptyState()`
   (`js/state.js:170-180`). Keys use the existing `#pkey` form (`"<deckId>::<cardId>"`);
   each value is `{ n: <mounts in an exposure route>, t: <last mount ms> }`.
   Additive only; a state without the key reads as empty.
2. **Store API** (`js/state.js`, by `Store.record`):
   - `recordSeen(card, deckId = this.currentDeckId)` — increments `n`, sets `t`,
     `save()`, and dispatches `stats-changed`. It must not touch
     `state.progress`, `this.session` or any mastery path.
   - `seen(card)` → `n` (0 when absent).
   - `exposureOf(cards)` → `{ seen: <cards with n > 0>, total: cards.length }`
     for deck/unit display later (#27/#28 read it; #26 does not render it).
3. **Writer.** In `renderCard`'s `SENSORY_FLASH` branch (`js/app.js:643-648`),
   call `this.store.recordSeen(card)` beside the existing
   `this.sessionCardsSeen++`. Leave `#recordScored` untouched: the audio route
   still banks nothing scored. (#29 will call `recordSeen` for its locked
   launches; that is the interface #26 provides, not work here.)
4. **Sync.** Add `seen` to `exportData()` (`js/state.js:872-886`) and merge it in
   `mergeData()` (`:941-945` pattern): union by key, the higher `n`/later `t`
   wins. Schema stays 3.
5. **Leave mastery alone.** Change nothing in `weight`/`mastery`/`unitMastery`;
   criterion 2 is satisfied by not adding a second calculation.
6. **Settings figure — per Open question 1.** Either drop the mastery from
   `#deckSummaryMetrics` (`js/app.js:1238-1243`, keep cards/units) or leave the
   whole `#deckSummaryCard` for #31. Do not do both; do not touch it if #31
   owns it.
7. **Reset — per Open question 3.** If agreed, clear `seen` in
   `resetProgress()` (`js/state.js:863-868`) as well as `progress`.
8. **Version bump** v21 → v22 if `js/app.js` or `js/state.js` changes:
   `index.html`, `js/app.js`, `sw.js` and the version-pin tests together.

## Tests                (one per criterion)

- **Exposure is tracked and never feeds mastery.** New `features_v3.test.mjs`
  (or `integration.test.mjs`) test over `Store`: after `recordSeen(card)` twice,
  `store.seen(card) === 2`, `store.mastery(card) === 0`,
  `store.unitMastery([card]) === 0`, and `Object.keys(store.state.progress)` is
  still empty for that card.
- **The audio route records exposure, not a score.** Source assertion in
  `tests/integration.test.mjs`: `recordSeen(` appears in the `SENSORY_FLASH`
  branch next to `sessionCardsSeen++` (`js/app.js:643-648`), and
  `#recordScored` still excludes `SENSORY_FLASH` (`js/routes.js:609-612`). Round
  trip: `recordSeen` then `exportData()`/`mergeData()` preserves the count and
  leaves `progress`/mastery unchanged.
- **One mastery calculation.** Source assertion: `js/state.js` defines `mastery(`
  and `unitMastery(` exactly once; every display site calls `store.unitMastery`
  (no inline mastery maths). Guards against a second figure.
- **Settings figure** (only if step 6 removes it): source assertion that
  `#deckSummaryMetrics` (`js/app.js`) no longer contains `% known`, or that
  `#deckSummaryCard` is gone — whichever Open question 1 decides.
- **Sync.** Test: `seen` survives an `exportData()` → `mergeData()` round trip and
  merges by the higher `n`/later `t`; a payload without `seen` leaves local
  counts intact.
- Existing `normalizer.test.mjs`, `decks.test.mjs`, `routes.test.mjs` and the
  version-pin tests pass unchanged except the `reflex-vN` pin.

## Constraints          (only those not in AGENTS.md)

- No new dependencies. No matching change; no change to `weight`/`mastery`.
- Do not reuse the `TokenExposureLedger` ("exposure" already means token-level
  reviews there, `js/state.js:32-168`); the deck track is `seen`.
- Do not fold exposure into `state.progress`; it is a parallel map with its own
  merge rule, so mastery can never absorb it.
- Data only: no UI. Home and practice-surface display is #27/#28.
- Keep the schema at 3 (additive); older payloads and saved states must keep
  loading.

## Open questions

1. **The Settings mastery figure (criterion 3) — remove now, or defer to #31?**
   Recommend **defer to #31**: it already moves `#deckSummaryCard` behind
   Manage/Library, and two cards editing the same markup will conflict. That
   also makes #26 a data-only change with no visible gate. If Tope prefers it
   settled here, remove just `% known` from `#deckSummaryMetrics` and keep the
   cards/units line.
2. **Exposure unit: viewings or distinct cards?** Recommend **count viewings per
   card** (`n`) and derive distinct-seen for display (`exposureOf`), because the
   audio loop re-deals cards and the HUD already means viewings. Confirm.
3. **Does Reset progress clear the exposure track?** Recommend **yes** — users
   read "reset progress" as clearing everything, and a separate exposure reset
   is not worth a control. Confirm.
4. **Does #26 ship data-only (no visible change)?** Recommend **yes**, so it does
   not wait for Tope before the merge; exposure becomes visible only when #27
   renders it. Confirm the merge gate.
