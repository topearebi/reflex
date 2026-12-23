# #116: Review pacing settings — presets and custom durations

Status: built · Last verified against: repo `main` `a4949fa` (v52, base of this branch)

Decisions: `docs/decisions/0010-modes-drill-and-review.md` (Review absorbs the card; auto or manual pacing).
Related: epic #102 · spec `specs/102-review-player.md` · #114 (manual player) · #115 (auto pacing) · #117 (accessibility) · #112 (the strictness key is untouched).

## The card             (copied from issue #116; never edit here — change the card, then recopy)

**Story:** As a learner, I want to set how long the front shows and how long the revealed back holds, so that I can read at my pace.

**Outcome:** Review's three durations — the **front hold**, the **back hold after speech** and the **back hold when silent** — are set by **presets first, then a custom value**, in **Settings → Session Preferences** (`#panelOptions`, `index.html:378-393`, beside audio/hints). The default is **Classic** (today's values), so existing users see no change. Stored as a **global** default under a new key.

**Acceptance criteria**
- [ ] Given Settings → Session Preferences, presets are **Classic 2.0 / 0.7 / 2.0** (default), **Normal 3.5 / 1.5 / 3.5**, **Slow 5.0 / 3.0 / 6.0** (Normal/Slow provisional); the custom inputs are revealed after choosing Custom.
- [ ] The stored shape is `{ preset, custom: { front, afterSpeech, silent } }` (values in **seconds**) under a **new** global key `prefs.review`.
- [ ] **Every value is clamped uniformly to 0.5–15s** (no preset bypass); a slot that is **non-finite or `<= 0` is rejected and falls back to the Classic value for that slot**; an **unknown preset id (valid ids: `classic`, `normal`, `slow`, `custom`) or a non-object `prefs.review` loads Classic**.
- [ ] An old save with no `prefs.review` loads **Classic** (`js/state.js:557` shallow-merges; the load tolerates `undefined`).
- [ ] The key is **not** `prefs.decks[id].mode`; the strictness key is untouched.
- [ ] **`REVEAL_MAX_MS` is unchanged** — the code already caps the speech-settle wait and adds the hold after (`js/routes.js:575-607`); no re-scope.
- [ ] The **pacing bar tracks the front hold** — `animation-duration` is bound to the configured value (`css/app.css:1286` hardcodes `2000ms` today).
- [ ] The preset selector and custom inputs have accessible names (they are outside #117's scope).
- [ ] A browser spec shows that changing a preset changes the observed front hold **and the pacing bar's animation-duration**.

**Out of scope:** the manual shell (#114); auto pacing (#115); the player-control accessibility pass (#117).
**Constraints:** no new dependencies; no raw colours; 12px floor; bump the shared release number.
**Verification:** `npm test` and `npm run test:browser`.

## How it happens now    (files and lines, checked in the code at `a4949fa`, v52)

- **Durations are constants.** `js/routes.js:177,181-183` — `PACING_COUNTDOWN_MS = 2000` (the auto front hold), `REVEAL_HOLD_MS = 700` (the back hold after speech), `REVEAL_SILENT_HOLD_MS = 2000` (the back hold when muted/unsupported) and `REVEAL_MAX_MS = 4000` (the speech-settle ceiling). `mountCard` (`:471-473`) and `#armForFace` (`:632`) arm the front hold from `PACING_COUNTDOWN_MS`; `scheduleAdvance` (`:706-719`) picks `REVEAL_HOLD_MS`/`REVEAL_SILENT_HOLD_MS` once the utterance settles.
- **The pacing bar** is hardcoded to 2s: `css/app.css:1286` `animation: pacingDeplete 2000ms linear forwards`. The app restarts it on each card (`js/app.js:421-429`, reflow) and freezes it on reveal (`js/app.js:458-462`).
- **State.** `js/state.js:170-182` `emptyState()` holds `prefs.{currentDeckId,decks,run}`; `#load` (`:557`) does `{ ...emptyState(), ...parsed }`, so an old save has `prefs.review === undefined`. There is no stored pacing preference. `prefs.decks[id].mode` is the **strictness** key (#112) and must not be reused.
- **Settings.** `index.html:378-408` `#panelOptions` holds the Session Preferences (hints, audio, slow speech); `js/app.js:1953-1964` `renderSettings` reflects the stored prefs and `bindSettings` (`:2385`) binds their changes. `open(settings, () => renderSettings())` (`js/app.js:1444`) runs the render on open.

## Steps

1. **`js/review-pacing.js` (new, pure).** `REVIEW_PRESETS` (classic/normal/slow), `REVIEW_PRESET_IDS`, `REVIEW_SLOTS`, `REVIEW_MIN_SECONDS = 0.5`, `REVIEW_MAX_SECONDS = 15`; `normalizeReviewPref(pref)` → `{ preset, custom }` (classic fallback for a non-object / unknown preset / bad slot, clamp 0.5–15); `reviewPacingMs(pref)` → the effective durations in ms (a preset reads its table, custom its normalised slots).
2. **`js/state.js`.** `emptyState().prefs.review` defaults to Classic; `get reviewPref()` returns `normalizeReviewPref(this.state.prefs.review)`; `setReviewPref(pref)` stores the normalised shape, saves and dispatches `review-pacing-changed`.
3. **`js/routes.js`.** `RouteController.pacing` defaults to the constants; `setPacing({front,afterSpeech,silent})` merges each with a positive-finite fallback. `mountCard`/`#armForFace` arm the front hold and `scheduleAdvance` picks the holds from `this.pacing`. `REVEAL_MAX_MS` is untouched.
4. **`index.html` + `js/app.js`.** A **Review pacing** panel in `#panelOptions`: a `#reviewPacingPreset` select and a hidden `#reviewPacingCustom` block with `#reviewPacingFront` / `#reviewPacingAfterSpeech` / `#reviewPacingSilent` number inputs. `bindReviewPacing`, `applyReviewPacing` (pushes ms to the controller and sets `--pacing-duration` on the bar) and `renderReviewPacing` (reflects the stored pref) wire it up; `loadDecks` calls `applyReviewPacing` after `applyAudioPref`.
5. **`css/app.css`.** The pacing-bar fill's `animation-duration` reads `var(--pacing-duration, 2000ms)`.
6. **Version bump** v52 → v53 (index.html, js/app.js, sw.js, the tests that pin them).

## Tests                (one per criterion)

- **Unit (`tests/review_pacing.test.mjs`).** Presets read the table; the default is Classic; `{ preset, custom }` round-trips; a slot that is `<= 0`/NaN falls back to the Classic slot; every value clamps to 0.5–15; an unknown preset and a non-object `prefs.review` load Classic; `reviewPacingMs` maps preset vs custom correctly.
- **Unit (`tests/review_pacing.test.mjs`, Store).** A store with a localStorage shim: an old save with no `prefs.review` yields Classic via `reviewPref`; `setReviewPref` persists the normalised shape under `prefs.review` (never `prefs.decks[id].mode`) and leaves the strictness key alone; it dispatches `review-pacing-changed`.
- **Unit (`tests/review_pacing.test.mjs`, RouteController).** `setPacing` accepts finite ms and ignores bad values; a bigger front value makes `mountCard` arm a timer of that duration (spawn timing via `_pacingTimer`).
- **Browser (`tests/browser/review-pacing.spec.mjs`).** Changing the preset to Slow changes the pacing bar's computed `animation-duration` and the card's front hold (the bar stays up for longer before the reveal), and choosing Custom reveals the three inputs.
- **Regression.** `npm test` and `npm run test:browser` stay green (the existing Review specs still pass with the Classic default).

## Constraints          (only those not in AGENTS.md)

- Web Audio / speech behaviour and `REVEAL_MAX_MS` are unchanged; the defaults are byte-for-byte today's, so a learner who never opens Settings sees no change.
- The preference is a **global learner default**, never synced and never `prefs.decks[id].mode`.

## Open questions

- None blocking. Normal/Slow remain provisional (spec #102 §3a); the numbers can be revisited after trial data.
