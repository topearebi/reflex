# #51: The Manage sub-tabs fit a narrow phone

Status: built 2026-12-21 · Last verified against: 596c700 (main, v26)

The Manage sheet's four sub-tabs (Decks, Backup, GitHub Sync, Cloud Sync) do not
fit a phone: the tab bar scrolls horizontally and a tab sits off-screen with no
visible affordance. The bar becomes a wrapping two-row row of buttons at narrow
widths, so all four are always visible, and the buttons gain a 44px touch
height.

## The card             (copied from the issue; never edited here — change the card, then recopy)

**Where:** `#manageModal` tab bar (`.tablist`, `css/app.css:1713`)

### Problem

At phone widths the four sub-tabs (Decks, Backup, GitHub Sync, Cloud Sync) do
not fit, and the bar scrolls horizontally (`.tablist { overflow-x: auto }`), so a
tab sits off-screen with no visible affordance.

Measured in headless Chromium on branch `opencode/31-manage-library` (v25):

| viewport | tab bar width | content width | result |
|---|---|---|---|
| 320x568 | 280 | 367 | `Cloud Sync` mostly off-screen (only 18px inside the bar) |
| 360x640 | 320 | 367 | `Cloud Sync` off-screen (right edge 383) |
| 390x844 | 350 | 367 | overflows by 17px; scrolled, `Decks` is clipped |
| 844x390 (landscape) | 560 | 560 | fits |

The old Settings had five tabs and the same overflow, so the styling is
pre-existing; #31 moved it onto the new surface and it is now the surface's
primary navigation, with `Decks` (the first tab) the one that disappears when
the bar is scrolled.

### Proposed fix

Make the four fit at 320px: shorter labels, smaller horizontal padding below
~400px, or a 2x2 grid. Keep the `role="tablist"` pattern, `aria-selected`/`hidden`
sync, and the >=44px touch height.

### Acceptance criteria

- [ ] At 320px and 360px all four tabs are visible without scrolling
- [ ] `aria-selected` and the panel `hidden` state still track
- [ ] Regression test: a browser spec asserting the tablist `scrollWidth <= clientWidth` at 360x640

### Notes

Found while testing #31. Same theme as the deck-builder card: a sheet with a
wide horizontal control on a narrow phone.

### Verification

`npm run test:browser` with the new spec; phone screenshots.

## How it happens now

- `.tablist` (`css/app.css:1713`) is a flex row with `gap: 6px`, `padding: 4px`
  and `overflow-x: auto`, inside `.settings-nav { padding: 12px 18px 0 }`.
- `.tab-button` (`:1723`) is `flex: 1` with `padding: 8px 12px`, `font-size:
  0.88rem` and `white-space: nowrap`, so each button is as wide as its label plus
  24px and the four total ~367px.
- The tabs are wired in `js/app.js` `bindSettings` → `switchManageTab`, which
  toggles `aria-selected`/`is-active` and the panel `hidden`.

## Steps

1. Give `.tab-button` a `min-height: var(--tap)` (44px) touch target.
2. At `max-width: 430px`, let the labels wrap and shrink the padding/font so the
   four fit one bar: `gap: 4px`, `padding: 6px 4px`, `font-size: 0.78rem`,
   `white-space: normal`, `line-height: 1.15`.
3. Keep everything else: the tablist pattern, the aria sync, the active style.

## Tests                (one per criterion)

- **All four fit.** Browser: at 360x640 and 320x568 the tablist
  `scrollWidth <= clientWidth` and each tab button's box is inside the bar.
- **The aria sync still tracks.** Browser: clicking a tab moves
  `aria-selected` and the panel `hidden` (already covered by #31's spec; the new
  spec re-asserts the fit after a switch).
- **Touch height.** Source: `.tab-button` carries `min-height: var(--tap)`.

## Constraints          (only those not in AGENTS.md)

- No new dependencies. Reuse the existing classes and tokens; no raw colours.
- Keep the four labels and the `role="tablist"` pattern.

## Open questions

None.

## Build (2026-12-21, branch `opencode/51-manage-tabs`, v27)

`css/app.css`: `.tab-button` gains `min-height: var(--tap)`, and a
`@media (max-width: 430px)` rule lets the labels wrap with a smaller gap and
padding so all four sit on one bar at 320px. `tests/manage_tabs.test.mjs` (source)
and a browser spec assert the fit. Version v26 → v27 plus a CHANGELOG entry.
