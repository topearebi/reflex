# #29: Kid mode is a locked launch of any mode, deck chosen first

Status: built 2026-12-21 (v23) · Last verified against: c6a2d1c (main, v22)

Re-scoped reading: the card's "shared picker" is now the **#28 deck-detail
surface** (`#practiceModal`, shipped v21), and its "Depends on #24" note is stale
(#24 was subsumed by the card model v2, #38/#43). Today "kid" and "Audio
Flashcards" are the same code path; this card splits them: a **lock** that wraps
a **mode**, with the deck chosen first.

## The card             (copied from the issue; never edited here — change the card, then recopy)

**Where:** `js/routes.js` (the lock), `js/app.js` (chrome), the deck-detail surface (`#practiceModal`)

**Re-scoped 2026-12-21**: the "shared picker" is the #28 deck-detail surface, and the "Depends on #24" note is stale (#24 was subsumed by the card model v2, #38/#43).

## Problem
"Kid mode" is welded to Audio Flashcards and jumps straight into the locked stage without choosing a deck. A parent cannot pick what the child is learning, and the lock cannot be reused for other modes.

## Proposed fix
Treat kid as a lock layer that can wrap any mode, starting with Audio Flashcards. Entry is from the #28 deck-detail surface, and a deck is chosen first. Generalise the 2s-hold unlock so it is not audio-specific. Scoring follows the mode (audio stays unscored per #25; scored modes stay scored).

## Acceptance criteria
- [ ] A deck is chosen before a kid session starts
- [ ] The lock can wrap the audio mode now and is generic for future modes
- [ ] A locked launch suppresses chrome and exits only on the 2s hold
- [ ] Scoring follows the mode, not the lock (see #25; no separate scoring rule here)

## Out of scope
The practice surface itself (#28, shipped) — this card adds the locked launch to it and the lock layer behind it. Non-audio modes are launchable locked but get no special UI yet.

## Notes
The stale "#24" dependency is superseded by #43. Changes the lock behaviour that #20 verifies; #20 must be re-run after this. Source: the deck-first design brief (2026-12-20). Spec: `specs/29-kid-lock.md`.

## Verification
- Command: `npm test`.
- Test scope: unit tests for the lock (independent of the route, idempotent, the 2s hold announces without forcing a mode) and source assertions for the entry and chrome.
- Proof in the merge commit: one line per criterion.

**Decisions already made (Tope, 2026-12-21):**
- The lock is a route-agnostic layer (`RouteController.locked`), entered on the #28 surface with the deck chosen first.
- It wraps the selected mode (default Audio Flashcards); unlock returns to the surface for the same deck.
- Chrome is fully suppressed when locked; scoring follows the mode.
- #20 is re-run after this merges.
Record: `docs/decisions/0002-kid-lock.md`.

**Audit log**
- 2026-12-20: OpenCode filed from the deck-first brief.
- 2026-12-21: OpenCode (deepseek-v4.1-flash) re-scoped against the #28 surface and the format-2 model (the "#24 dependency" is superseded by #43).
- 2026-12-21: OpenCode (deepseek-v4.1-flash) applied Tope's decisions and built it: lock layer, surface entry, unlock to the surface, v23.

## Review (2026-12-21, spec agent)

Checked against `main` `c6a2d1c` (v22). The card's premise is right; the code welds
the lock to the audio route, and four things decide the shape of the fix.

- **The lock and the audio-first stage are one thing today.** Every lock/​chrome
  behaviour keys on `activeRoute === Routes.SENSORY_FLASH`: the topbar goes
  `inert` in `switchRoute` (`js/routes.js:239-248`); the tap surface, pacing bar
  and HUD show, the topbar and stats go `inert`, and the `locked-stage` class is
  set in `applyRouteChrome` (`js/app.js:343-366`); the safety glyph is bound to the
  hold at `js/app.js:234-266`; `startSafetyHold`/`cancelSafetyHold` live on the
  controller (`js/routes.js:559-574`). Nothing represents "locked" apart from the
  route.
- **The entry ignores the deck choice.** `#btnKidMode` (Home tile "Audio
  Flashcards / Kid mode · no typing", `index.html:67-70`) switches straight to
  `SENSORY_FLASH` and starts (`js/app.js:435-440`). Since #28 the deck-first path
  is Home deck card → deck-detail surface (`js/app.js:565-570`), so the deck
  choice now exists one level up; kid mode should hang off that surface rather
  than bypass it.
- **Unlock hard-codes the destination.** The 2s hold dispatches `safety-unlocked`
  then `switchRoute(Routes.REFLEX)` (`js/routes.js:562-565`) — it always lands on
  Speed Sprint, whatever the deck was.
- **Scoring already follows the mode.** `#recordScored` skips the store only for
  `SENSORY_FLASH` (`js/routes.js:606-612`), and #26 records exposure there. So
  criterion 4 needs no new rule: a locked launch must not change how a mode
  scores. Keep `#recordScored` route-based.
- **#20 is the reason this is high-touch.** #20 (phone verification of the audio
  loop) is in Verify and waits on #29 (`records/2026-12-21-reflex-board-review.md`);
  this card changes the lock it verifies, so #20 is re-run after, not before.

Recommended shape: a **`locked` state on the `RouteController`, orthogonal to the
route**; chrome suppression and the glyph key on `locked`; the audio stage
(tap surface, pacing, HUD) keeps keying on its route; the deck-detail surface
gains the locked launch; scoring is untouched.

## How it happens now

- **Entry.** `#btnKidMode` (`index.html:67-70`) → `switchRoute(SENSORY_FLASH)` +
  `startQuickResume()` (`js/app.js:435-440`). `startQuickResume` (`:508-516`)
  hides Home and calls `engine.next()`.
- **Route availability.** `routesForDeck` (`js/routes.js:106-118`): Audio
  Flashcards is `SENSORY_FLASH`, available when the deck has audio; the practice
  surface renders the available modes (`renderModeCards`, `js/app.js:1027-...`).
- **Switch.** `switchRoute` (`js/routes.js:198-264`) tears down, sets the route,
  manages the wake lock (`:231-236`) and the topbar `inert` (`:239-248`).
- **Lock.** `startSafetyHold` (`:559-566`) times out after
  `SAFETY_HOLD_DURATION_MS = 2000` (`:127`), dispatches `safety-unlocked` and
  switches to `REFLEX`; `cancelSafetyHold` (`:568-574`) fires `safety-cancelled`.
  The glyph hold and the "Hold 2 seconds to unlock" toast are in
  `js/app.js:234-266`.
- **Chrome.** `applyRouteChrome` (`js/app.js:343-366`) keys on
  `isSensory = route === SENSORY_FLASH`; the audio stage also owns
  `handleTapSurface`/`revealCard`/`scheduleAdvance`/`handlePacingTimeout`
  (`js/routes.js:484-557`).
- **Deck-detail surface (#28).** `#practiceModal` (`index.html:147-229`): deck
  header, mode cards, role matrix, units, `#btnStart` (`:226`) →
  `startQuickResume` (`js/app.js:858`); opened from a Home deck card (`:565-570`)
  and the topbar (`:854`).
- **Version pins.** v22 (`index.html:17,522`, `sw.js:9`, `js/app.js:592`, tests).

## Proposed design

1. **A `locked` state, separate from the route.** Add `this.locked = false` to
   `RouteController` with `enterLock()` / `exitLock()`; `locked` survives
   `switchRoute` so the lock can wrap the next mode. It is not a route.
2. **Chrome keys on the lock, the stage keys on the route.** In
   `applyRouteChrome` (`js/app.js:343-366`) and `switchRoute`'s topbar handling
   (`js/routes.js:239-248`), suppress chrome (topbar, Home, stats, `inert`) when
   `locked`, regardless of route; show `#safetyLockGlyph` when `locked`. Keep the
   tap surface, pacing bar and HUD keyed to the audio route (they are the audio
   presentation, not the lock).
3. **Generalise the unlock.** `startSafetyHold` on timeout only dispatches
   `safety-unlocked` (no fixed route). The app's handler then calls `exitLock()`
   and returns to the deck-detail surface for the same deck, instead of forcing
   `REFLEX` (`js/routes.js:559-566`; `js/app.js` `safety-unlocked`).
4. **Deck-first entry.** A locked launch lives on the #28 deck-detail surface: a
   "Kid mode" action that starts the **selected mode** locked for the current
   deck (default Audio Flashcards). The Home `#btnKidMode` tile stops jumping
   into audio without a deck and opens the surface instead (Decision 1).
5. **Scoring untouched.** Leave `#recordScored` (`js/routes.js:606-612`) as it
   is; the lock adds no scoring rule.
6. **Version bump** v22 → v23 (`index.html`, `js/app.js`, `sw.js`, the two
   version-pin tests).

## Tests                (one per criterion)

- **Deck chosen before a kid session.** Unit/source: the locked launch reads the
  current deck and refuses (or routes to the surface) when none is chosen; the
  Home tile no longer starts audio without a deck.
- **The lock is generic.** Unit: `locked` is independent of `activeRoute` —
  entering the lock on a non-audio route suppresses chrome and shows the glyph;
  a `switchRoute` keeps `locked`. Source assertion that no chrome/lock logic
  tests `=== Routes.SENSORY_FLASH`.
- **Chrome suppression and the 2s exit.** Unit: the completed hold dispatches
  `safety-unlocked` and leaves the mode unchanged; the app handler calls
  `exitLock` and restores chrome (a `switchRoute` and the `lock-changed` listener
  re-apply it). `cancelSafetyHold` does not unlock. A hand browser walkthrough of
  the hold (no browser suite exists).
- **Scoring follows the mode.** Existing `routes.test.mjs`/`lockdown.test.mjs`
  scoring assertions pass unchanged; a test that a locked `SENSORY_FLASH` session
  records exposure (#26) and no progress, while a locked scored mode records
  progress.
- Version-pin tests assert `reflex-v23`.

## Constraints          (only those not in AGENTS.md)

- No new dependencies. No change to matching, to `#recordScored`, or to the audio
  loop's timing.
- The lock is orthogonal to the route: do not add a second lock that keys on a
  specific mode.
- Reuse the existing `safety-lock-glyph`/`locked-stage`/`sheet` classes and
  `ui-themes` tokens; no raw colours (`tests/theme.test.mjs`).
- Touch targets ≥44–48px (`tests/visual.test.mjs`).

## Decisions (Tope, 2026-12-21)

The five open questions were answered with the recommended option. Record:
`docs/decisions/0002-kid-lock.md`.

1. **Entry: the #28 surface, deck chosen first.** A "Kid mode · locked" launch on
   the deck-detail surface; the Home tile opens that surface instead of jumping in.
2. **The lock wraps the selected mode** (default Audio Flashcards); the lock code
   is route-agnostic.
3. **Unlock returns to the #28 surface for the same deck**, stopping the drill,
   not Speed Sprint.
4. **Full chrome suppression whenever locked.**
5. **#20 is re-run after this merges.**

## Open questions

None.

## Open risk

The safety unlock is the only way out of a locked stage; a bug here can strand a
device. The #28 surface and the lock share `#practiceModal`/stage state, so the
change touches route teardown (`js/routes.js:198-264`) — test entering and leaving
the lock in both a fresh launch and mid-session.
