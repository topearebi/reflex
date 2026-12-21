# #63: The Audio Flashcards card cannot be selected

Status: built 2026-12-21 · Last verified against: `opencode/63-audio-mode-select` (v36)

The practice setup surface offers three mode cards (Recall, Cloze, Audio
Flashcards). Two of them — Recall and Audio Flashcards — have no variant
control, so #54 (`fd36c6e`, v29) renders their radio as a bare, visually hidden
child of a `<div>` card with no `<label>` and no click handler. Clicking the card
does nothing, so **Audio Flashcards cannot be selected**; Cloze still works
because its radios sit inside `<label class="mode-opt">` chips. Before #54 the
card was a `<label>` (v21, #28), so the whole card selected the mode.

## The card             (copied from the issue; never edited here — change the card, then recopy)

**Where:** `#routeList` / `.mode-card` (`js/app.js`, `renderModeCards`), `css/app.css` (`.mode-card__radio`)
**Spec:** `specs/63-audio-mode-select.md`

### Reproduction
1. Home → open a deck, e.g. **Mandarin · HSK 1 vocabulary** or **French · Top 500 words**.
2. On the practice setup surface, click the **Audio Flashcards** card (anywhere on it).
3. Expected: Audio Flashcards becomes the selected mode (its radio checks; Start launches the audio stage).
   Actual: nothing happens; the selection stays on Recall, so the audio mode cannot be chosen.

Environment: any browser; `main` `63db663` (v35); reproduced headless (Playwright, 390x844) on the local repo and the live Worker.
Evidence: after clicking the Audio card, `#routeList input[name="route"]:checked` is still `reflex`; the Cloze option chips still select their route.

### Cause (verified)
#54 (`fd36c6e`, v29) rewrote `renderModeCards` and changed the mode card from a `<label>` (v21, #28) to a `<div>`. For a mode **with no variant control** (Recall, Audio Flashcards) the radio is appended bare (`js/app.js:1525`, `card.append(input)`) with no `<label>`, and `.mode-card__radio` is visually hidden (`css/app.css:180-190`, clipped to 1px). A `<div>` is not a label and `.mode-card` has no click handler (only a `change` listener on `#routeList`, `js/app.js:1223`), so clicking the card cannot check its radio. Modes with option chips (Cloze) still work because their radios sit inside `<label class="mode-opt">` (`js/app.js:1497-1512`).

Impact: Audio Flashcards is unreachable from the practice setup for every deck (audio is always available). Recall looks fine only because it is the default; it also cannot be re-selected once Cloze is chosen.

### Acceptance criteria
- [ ] The failing test comes first: a browser spec that clicks the Audio Flashcards card and asserts the selected route becomes `sensory-flash`, failing before the fix.
- [ ] Clicking anywhere on the Audio Flashcards card selects it, at a phone viewport and on desktop, for Mandarin · HSK 1 vocabulary and French · Top 500 words.
- [ ] Clicking the Recall card selects Recall after another mode was chosen (the same no-option case).
- [ ] The Cloze option chips still select their routes; arrow keys still move between the three modes and the checked radio stays focusable (never `display:none`).
- [ ] Starting with Audio selected opens the audio stage (`body.dataset.route === "sensory-flash"`).
- [ ] No new dependencies; release version bumped v35 → v36.

### Out of scope
Audio playback and its reliability (TTS timing, iOS unlock) — #55. The TTS language tag (`zh-Hans` vs `zh-CN`) is a separate, non-blocking observation.

### Verification
- Command: `npm run test:browser` (and `npm test`).
- Test scope: visible effect in one area (`area/ui`) → that area's browser tests.
- Proof in the merge commit: one line per criterion.

**Audit log**
- 2026-12-21: OpenCode (deepseek-v4.1-flash) filed from Tope's report; cause verified by reproduction (headless Playwright) and by the v21 → v29 markup change.

## How it happens now

- `renderModeCards` (`js/app.js:1445`) builds three `.mode-card` elements from `MODES`.
- Each card is a **`<div>`**: `const card = document.createElement("div")` (`js/app.js:1467`), `card.className = "mode-card…"` and `card.dataset.mode = mode.id` (`:1468-1469`).
- **Mode with a variant control (Cloze):** each option is a `<label class="mode-opt">` wrapping a radio (`js/app.js:1497-1512`), so clicking the chip checks the radio. Works.
- **Mode without a variant control (Recall, Audio Flashcards):** `card.append(input)` with the radio as a bare child (`js/app.js:1514-1526`; the append is `:1525`), then `card.append(body)` (`:1527`). No label, no click handler.
- The radio is visually hidden but focusable: `.mode-card__radio { position: absolute; width: 1px; height: 1px; clip: rect(0 0 0 0); … }` (`css/app.css:180-190`). Its comment reads "the label is the visible card", but for these two modes there is no label.
- The only listener is `#routeList`'s `change` (`js/app.js:1223-1227`), which calls `switchRoute(e.target.value)`; it fires only when the radio actually changes.
- v21 (#28, `6b2230f`) made the card a `<label>` (`const card = document.createElement("label")`), so the whole card selected the mode. That is the regression #54 introduced.

## Decision: render the no-option card as a `<label>`

Three ways to give the no-option card a click target:

- **A (chosen) — make the card a `<label>` when it carries a bare radio.** The radio is its child, so the whole card checks it natively; keyboard and screen-reader semantics are unchanged, and it restores the exact v21 element and the CSS comment's intent.
- B — keep the `<div>` and wrap the radio + body in an inner `<label class="mode-card__hit">`.
- C — add a click handler on `.mode-card` that calls `input.click()`.

**Chosen: A.** It is the smallest change and restores the v21 element. The Cloze card keeps its `<div>`: a `<label>` must not contain the `<label class="mode-opt">` chips (nested labels are invalid).

## Steps

1. In `renderModeCards`, choose the card element by whether the mode renders a bare radio: `const card = document.createElement(anyAvailable && !mode.optionLabel ? "label" : "div")`. Keep `card.className`, `card.dataset.mode` and `card.style` unchanged, so `[data-mode]` selectors and the CSS are untouched.
2. Leave the Cloze option-chip branch (`js/app.js:1492-1513`) and the `change` listener as they are.
3. Bump the release version v35 → v36 across `index.html`, `js/app.js`, `sw.js` and the version-pin tests; add a `CHANGELOG.md` entry.

## Tests                (one per criterion)

- **Reproduces the bug (failing first).** Browser: open a deck, click `.mode-card[data-mode="audio"]`, assert `#routeList input[name="route"]:checked` has value `sensory-flash`. Fails on v35.
- **Selects on phone and desktop, both decks.** Browser: the same click for "Mandarin · HSK 1 vocabulary" and "French · Top 500 words", at 390x844 and 1280x720.
- **Recall re-selectable.** Browser: select Cloze, then click `.mode-card[data-mode="recall"]`, assert the checked route is `reflex`.
- **Cloze chips and keyboard unchanged.** Browser: the Cloze chips still select their routes; `Tab`/arrow keys move the radiogroup and the checked radio stays focusable.
- **Launch.** Browser: with Audio selected, `#btnStart` opens the stage and `body.dataset.route === "sensory-flash"`.
- **Version.** Source: the release number is v36 across app, worker and tests.

## Constraints          (only those not in AGENTS.md)

- No new dependencies. One small reviewable change.
- Reuse existing classes/tokens; no raw colours; keep the 12px text floor and ≥44px targets.
- Do not change `MODES`, `routesForDeck` or any route value; the fix is presentation only.

## Open questions

None.

## Build (2026-12-21, branch `opencode/63-audio-mode-select`, v36)

`renderModeCards` (`js/app.js`) now creates the card element as
`document.createElement(anyAvailable && !mode.optionLabel ? "label" : "div")`, so
the two no-variant modes (Recall, Audio Flashcards) are a `<label>` again and the
whole card selects them, while the Cloze card keeps its `<div>` and its
`<label class="mode-opt">` chips. Nothing else changed: `MODES`, the route
values, the `change` listener and the CSS are untouched. Version v35 → v36 across
`index.html`, `js/app.js`, `sw.js` and the version-pin tests, plus a
`CHANGELOG.md` entry.

Tests: `tests/browser/modes.spec.mjs` gains a `#63` block — clicking the Audio
card on Mandarin · HSK 1 vocabulary and French · Top 500 words at 390x844 and
1280x720, Recall re-selected after another mode, the radio stays focusable and
arrow keys still move the group, and starting with Audio selected opens the stage
(`body[data-route="sensory-flash"]`); a Cloze-chip test guards the unchanged path.
The failing-first run failed 5 of the 7 new tests on v35; after the fix
`npm test` is 278 pass, `npm run test:browser` is 53 pass (single worker) and
`npm run lint` is clean.

Left on the branch for Tope's test: this is a visible change to a live app that
deploys on push, so it is not merged.

Review: openrouter/google/gemini-3.8-flash **APPROVE**
(`records/reviews/2026-12-21-reflex-63-the-audio-flashcards-mode-card-cannot-be-google-gemini-3-8-flash.md`).
Its one untested scenario — a mode that is both no-variant and unavailable —
was declined: no such state exists (Recall and Audio Flashcards are always
available), so the `<div>` fallback for `anyAvailable && !mode.optionLabel` is
defensive only.
