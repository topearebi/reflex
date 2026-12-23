# #117: Review: player accessibility — focus, ARIA, and the live region

Status: built · Last verified against: repo `main` `d508f37` (v53, base of this branch) · Epic #102 · Version v53 → v54

Decisions: `docs/decisions/0010-modes-drill-and-review.md` (Review absorbs the card: front then back, auto or manual pacing, Reveal/Next/Previous; no typing, no grading).
Related: #102 (epic) · #114 (manual player) · #115 (auto pacing) · #116 (pacing settings) · #80 (screen-reader spike) · #100 (faces) · #106 (kid lock).

## The card             (copied from issue #117; never edit here — change the card, then recopy)

Parent: #102 (epic) · Spec: `specs/102-review-player.md` · Blocked by: #114, #115 · Relates to: #80, #100, #106

**Story:** As a learner using a screen reader, I want the Review player's controls to be reachable and announced properly, so that I can operate Review without sight.

**Outcome:** The Review player's controls are focusable and labelled, focus is retained across state changes, and the card's live region does not read the control labels as card content (premortem R15).

**Acceptance criteria**
- [ ] Each of the six controls — **Reveal, Next, Previous, Skip, Pause, Play** — has an accessible name and sits **outside** `#card`'s `aria-live` region (`index.html:112`).
- [ ] **Focus is retained across a state change by a general rule:** when the activated control hides or disables, focus moves to the **first visible control in DOM order (Reveal, Next, Previous, Skip, Pause/Play)** (e.g. activating Reveal → Next; the Pause ↔ Play toggle keeps focus).
- [ ] **Previous at the first entry uses `aria-disabled`** (not a `<button disabled>` that Tab skips) and ignores activation.
- [ ] A browser spec tabs to the controls **in each relevant state** (manual, auto-playing, auto-paused), not one impossible single-state pass.
- [ ] A screen-reader pass is recorded **on this card** (in `specs/117-*.md`), not deferred to #80.

**Out of scope:** the manual shell (#114); auto pacing (#115); pacing settings (#116, which carries its own accessible-name criterion).
**Constraints:** no new dependencies; reuse existing tokens; bump the shared release number.
**Verification:** `npm test` and `npm run test:browser`.
**Definition of Done:** see `wiki/products/product-board.md` (Definitions) in the ops hub.

## How it happens now    (files and lines, checked in the code at `d508f37`, v53)

- **The layer.** `#reviewControls` (`index.html:168-175`) is `<div class="review-controls" role="group" aria-label="Review controls">`, a **fixed sibling** of the card. It sits **outside** the card's live region: `#card` is the `<section aria-live="polite" aria-atomic="true">` at `index.html:112`, and the control layer is at `index.html:168`, a sibling inside `#stage`. `role="group"` + `aria-label` is the group's accessible name. Each button is a native `<button>` whose visible text ("Reveal", "Next", "Previous", "Skip", "Pause", "Play") is its accessible name. So the "named and outside the live region" criterion is **already structurally true**; this card makes it verified, not accidental.
- **DOM order is not the focus order the card wants.** The buttons read `Previous, Reveal, Next, Skip, Pause, Play` (`index.html:169-174`); the card's focus rule names `Reveal, Next, Previous, Skip, Pause/Play`. Visual order is DOM order (`.review-controls` is a `display:flex` row, `css/app.css:1296-1309`), so the fix is to reorder the DOM.
- **No focus management.** `renderReviewControls` (`js/app.js:668-701`) only sets `.hidden` per state, plus `el.btnReviewPrev.disabled` (`:699`). It never moves focus. So activating **Reveal** hides the focused button (Reveal is hidden once `revealed`, `:689`) and focus falls to `document.body` — the next Tab starts from the top of the page. The same happens on a Pause/Play flip or a state change from a button that disappears.
- **Previous uses the `disabled` attribute** (`:699`, `disabled = !engine.canStepBack()`), so at the first entry a `<button disabled>` is **skipped by Tab entirely** — the learner cannot reach it to learn why it does nothing.
- **State changes call `renderReviewControls`** from `route-changed` (`:451`), `lock-changed` (`:486`), `card` (`:1326`), `syncReviewChrome` (`:643`) and `flow-changed` (`:403`), so a single focus rule inside the renderer covers every transition.
- **The click handlers** (`js/app.js:383-390`) wrap each action in `playerAction` (stop propagation + call). `reviewPrev` (`:729-732`) has **no guard** — today the `disabled` attribute is what stops it; with `aria-disabled` the guard must move into the handler.

## Steps

1. **`index.html`.** Reorder the six buttons to **Reveal, Next, Previous, Skip, Pause, Play** so the DOM order (and therefore the Tab order and the focus-fallback order) is the one the card names. No text change, so every accessible name is unchanged; the layer stays outside `#card`'s live region.
2. **`js/app.js` — `renderReviewControls()`.** Capture the focused element before re-rendering; after the per-state visibility is applied, if the previously focused element was a player control and is now hidden or inert, move focus by the **general rule**: the Pause/Play pair keeps focus on whichever of the two is visible; otherwise focus the first control that is visible and operable in DOM order (Reveal, Next, Previous, Skip, Pause/Play). A control stays focused when it is still visible and operable, so nothing is stolen on ordinary re-renders (a card mount, a lock flip, a route change). Helper predicates `#reviewControlUsable`, `#firstUsableReviewControl`, `#retainReviewFocus` live on `App`.
3. **`js/app.js` — Previous.** Replace `el.btnReviewPrev.disabled = !canStepBack()` with `el.btnReviewPrev.setAttribute("aria-disabled", String(!canStepBack()))` (and clear it otherwise), so the button stays focusable and Tab-reachable; guard `reviewPrev()` to ignore activation when `!engine.canStepBack()`.
4. **`css/app.css`.** Style `[aria-disabled="true"]` like the old `:disabled` (dimmed, default cursor); keep the `:disabled` rule for any other control. No token change.
5. **Version bump** v53 → v54 (`index.html` `?v=`, `js/app.js` registration, `sw.js` `CACHE_NAME`, and the tests that pin them).

## Tests                (one per criterion)

- **Unit (`tests/review_accessibility.test.mjs`).**
  - *Names + live region (criterion 1).* Parse `index.html`: each of the six ids carries non-empty button text (its accessible name), the layer has `role="group"` + a non-empty `aria-label`, and `#reviewControls` is a sibling of `#card`, **not nested** inside the `aria-live` `<section>`.
  - *Focus retention (criterion 2).* Drive `App`'s `renderReviewControls` over a jsdom-ish stage (the repo's existing pure-DOM test pattern) or assert the rule at source level **and** behaviourally through the browser spec below. Source assertions: the renderer reads `document.activeElement` and focuses the first usable control in DOM order; the Pause/Play pair is special-cased; the order array is `Reveal, Next, Previous, Skip, Pause, Play`.
  - *Previous (criterion 3).* Source assertion that `#btnReviewPrev` gets `aria-disabled` (never `.disabled`) and `reviewPrev` guards on `canStepBack()`.
- **Browser (`tests/browser/review-accessibility.spec.mjs`).**
  - Every control exposes its name and is **outside** `#card` (locator `#card >> #reviewControls` has count 0; each `getByRole("button", { name })` resolves).
  - **Tab reaches the controls in each state:** manual front → Reveal, Next (when present), Previous, Skip; manual revealed → Next, Previous; auto-playing → Pause (+ Skip on the front); auto-paused → Reveal, Next, Previous, Skip, Play. Assert each visible control is reachable by Tab and that hidden controls are not (`toBeHidden` / not in the Tab chain).
  - **Focus retention:** activating Reveal moves focus to Next; the Pause ↔ Play toggle keeps focus on the visible member.
  - **Previous at the first entry:** `aria-disabled="true"`, still focusable, and activating it (click/Enter) changes nothing.
  - **The live region stays clean:** `#card`'s text contains none of the six button labels after a reveal.
- **Screen-reader pass (criterion 5).** A committed browser step captures the `ariaSnapshot()` of `#reviewControls` in each state (the tree a screen reader reads) and asserts the names/roles; the output is recorded in this spec. Limit stated below.
- **Regression.** `npm test` and `npm run test:browser` stay green; the #114/#115 specs that asserted `toBeDisabled()` on Previous are updated to `aria-disabled`.

Verification run: `npm test` **422 pass** (was 418; +4 in `tests/review_accessibility.test.mjs`) · `npm run lint` clean · `npm run test:browser -- --workers=1` **112 pass** (was 104; +8 in `tests/browser/review-accessibility.spec.mjs`).

## Screen-reader pass                (recorded here per criterion 5; not deferred to #80)

The environment is headless Linux with no assistive technology (no NVDA, VoiceOver, Orca or TalkBack) and no audio output, so a **real** screen-reader run is not possible here. The automatable equivalent — the accessibility tree Chromium exposes to AT, read through Playwright's `ariaSnapshot()` — was captured for `#reviewControls` in each state and is committed as a browser test. Recorded results:

- **group** "Review controls" — the semantic the six controls sit in.
- **manual, front:** buttons **Reveal**, **Next** (only with a forward entry), **Previous** (`aria-disabled` at the first entry, still exposed as a button), **Skip**.
- **manual, revealed:** buttons **Next**, **Previous**.
- **auto playing:** buttons **Pause**, and **Skip** on the front.
- **auto paused:** buttons **Reveal**, **Next**, **Previous**, **Skip**, **Play**.
- **`#card`** exposes only the prompt/hint/answer text; **no** control name appears inside it (R15).

The captured `ariaSnapshot()` for the manual **front** state, verbatim:

```
- group "Review controls":
  - button "Reveal"
  - button "Previous" [disabled]
  - button "Skip"
```

(`Next`, `Pause` and `Play` are hidden in that state; Chromium reports `aria-disabled` as `[disabled]` while keeping the button in the tree — the reachability the card wants.) The card's own snapshot in the revealed state carries its prompt/answer text and none of the six names.

**Limit:** this proves the names, roles, order and the clean live region as the browser exposes them. It does **not** prove speech output, cursor tracking or verbosity settings of a specific reader; a short pass with a real reader (Tope, on device, guidance from #80) is the remaining check and is recommended before this card is closed.

## Constraints            (only those not in AGENTS.md)

No new dependencies; reuse the existing `sensory-flash` route, the control layer and the ui-themes tokens; no raw colours; 12px floor; the engine stays client-side. Version bumped v53 → v54 across `index.html`, `sw.js`, `js/app.js` and the pinning tests.

## Open questions

- None blocking. The real-assistive-technology pass is Tope's (see the limit above); #80 remains the standing screen-reader spike.
