# 69: Flaky tests: harden focus and wall-clock assertions

Status: built · Last verified against: deb9cc8 (main, 2026-12-21)

## The card             (copied from the issue by hand; never edit the copy here — change the card, then recopy)

**Story:** As a developer, I want the test suite to give the same result on a loaded machine as on an idle one, so a red run means a real regression rather than container load.

**Outcome:** The browser specs stop depending on page window focus, the two wall-clock performance assertions stop being brittle, and deck-readiness waits are consistent — so the intermittent failures noted in the #51 review no longer occur.

**Context:** Investigating flaky tests on this container reproduced `tests/browser/modes.spec.mjs:111` ("the checked mode radio stays focusable and arrow keys move it") failing 1/8 under 32× CPU load, in two ways: `expect(checked).toBeFocused()` → `Received: inactive` (the page lost focus) and `page.keyboard.press("ArrowDown")` never moving the radio. The hub review of #51 already records "the Playwright suite intermittently fails two or four specs under load". `tests/normalizer.test.mjs:126-143` asserts 1,000 `evaluateInput` calls in `<20 ms` (title says "<10 ms"), and `tests/lockdown.test.mjs:355-370` asserts 50 calls in `<50 ms` — both wall-clock bounds.

**Acceptance criteria**
- [ ] Focus is verified through `document.activeElement` rather than Playwright's `toBeFocused` (which reports `inactive` when the page loses window focus), in the specs that assert it.
- [ ] Keyboard interactions that must reach a focused control use `locator.press(...)` (or an element-scoped equivalent) instead of `page.keyboard.press(...)`.
- [ ] The deck-readiness wait for `.home-deck-entry` uses one explicit, generous timeout in every spec (no reliance on Playwright's 5 s default).
- [ ] The two wall-clock assertions (`normalizer.test.mjs`, `lockdown.test.mjs`) no longer fail a whole run on a slow machine.
- [ ] `npm test`, `npm run test:browser -- --workers=1` and `npm run lint` pass; a repeat run of the affected specs under CPU load also passes.
- [ ] Tests only: no app behaviour, asset, `CHANGELOG.md` or version change; no new dependency.

**Out of scope:** the one unreproduced cold-start readiness flake in `smoke.spec.mjs:170` (a boot transient); pinning `workers: 1` as a workaround; app-side code.

**Verification**
- Command: `npm test` and `npm run test:browser -- --workers=1`; plus the affected specs under load (`--repeat-each` with background CPU load).
- Test scope: build-only (no visible effect).

**Dependencies:** Blocked by: none · Relates to: #51 (whose review first recorded the container's suite flakiness).

**Audit log**
- 2026-12-21: OpenCode (deepseek-v4.1-flash) filed after reproducing the focus flake under load; approved by Tope to fix.

## How it happens now    (files and lines, checked in the code)

- **Focus assertions** rely on Playwright's `toBeFocused`, which reports `inactive` when the page loses window focus (reproduced under 32× CPU load):
  - `tests/browser/modes.spec.mjs:118` (after `checked.focus()` at `:117`)
  - `tests/browser/smoke.spec.mjs:186`, `:195` (chapter focus after a contents link)
  - `tests/browser/manage.spec.mjs:146`, `:155` (focus returns to the opener)
  - `tests/browser/authoring.spec.mjs:55`
- **Keyboard to a focused control** uses `page.keyboard.press`, which needs the page focused:
  - `tests/browser/modes.spec.mjs:121` (`ArrowDown` moves the radio group)
  - `tests/browser/smoke.spec.mjs:212` (`Enter` starts the drill after a click)
  - (`manage.spec.mjs:84` `Tab`, and the `Escape` presses, are page-level; the Escape assertions already read `document.activeElement` through `page.evaluate`.)
- **Deck readiness** waits for `.home-deck-entry` with the Playwright default (5 s) in `authoring.spec.mjs:8`, `console.spec.mjs:9,52,86`, `manage.spec.mjs:9,162` and `modes.spec.mjs:8`, but with an explicit 15 s in `smoke.spec.mjs:10,83,173,203` and `audio.spec.mjs:48` — inconsistent.
- **Wall-clock assertions**: `tests/normalizer.test.mjs:126-143` measures a single 1,000-call loop against `<20 ms` (title claims "<10 ms"); `tests/lockdown.test.mjs:355-370` measures a single 50-call loop against `<50 ms`. A single scheduler preemption fails the whole file.

## Steps

1. Add `tests/browser/helpers.mjs` exporting `expectFocused(locator)`, which polls
   `locator.evaluate((el) => el === el.ownerDocument.activeElement)` — it does not
   depend on the page/window being active.
2. Replace the six `toBeFocused()` calls with `expectFocused(...)`.
3. Scope the two targeted keyboard interactions to their element:
   `modes.spec.mjs` `checked.press("ArrowDown")`, `smoke.spec.mjs`
   `page.locator("body").press("Enter")`.
4. Give the `.home-deck-entry` readiness waits in `authoring`, `console`, `manage`
   and `modes` the same explicit `{ timeout: 15000 }` the other specs use.
5. Make the two benchmarks preemption-tolerant: run the measured loop a few times
   and assert the **fastest** run is under the bound (the minimum is the clean
   throughput measure); fix the normalizer title to match its bound. Keep every
   correctness assertion.

## Tests                (one per criterion)

This is a test-quality change: the criteria are met by the hardened assertions
themselves plus re-runs, not by new behaviour tests.

- Criterion 1-3: the edited `tests/browser/*.spec.mjs`; verified by
  `npm run test:browser -- --workers=1` and by a focused `--repeat-each` stress
  run of the affected specs under background CPU load (previously 1 failure / 8).
- Criterion 4: `tests/normalizer.test.mjs`, `tests/lockdown.test.mjs`; verified by
  `npm test` and by the same suite under background CPU load.
- Criterion 5-6: `npm test`, `npm run test:browser`, `npm run lint`; `git diff`
  shows only test files.

## Constraints          (only those not in AGENTS.md)

- Tests only: no change under `js/`, `css/`, `index.html`, `sw.js`, `data/`,
  `src/` — so no release-version bump and no `CHANGELOG.md` entry.
- No new dependency; the helper uses only `@playwright/test` and browser APIs.

## Open questions

- None. The cold-start readiness flake in `smoke.spec.mjs:170` is out of scope
  (not reproduced in 25 repeats under load).
