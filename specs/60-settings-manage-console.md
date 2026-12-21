# #60: Settings and Manage: chapter headings, console readout, ToC tab rail

Status: built · Last verified against: branch `opencode/16-identity-surfaces`

## The card

**Where:** `index.html` (`#settingsModal`, `#manageModal`), `css/app.css`, `js/app.js` (`renderSettings`, `renderManage`, `renderSettingsDecks`, the tab handler)

Extend the #16 Console Index identity to Settings and Manage (#31), in-world:
- **Chapter-style section headings**: tracked uppercase + hairline, with an optional `--category-*` tab (Manage → Decks tints to the current deck's language).
- **`#deckSummaryCard` becomes a console readout**: a display deck name plus a monospace meter row (cards / units), origin badge kept.
- The Manage **tab bar becomes a ToC-style segmented rail** (active = `--accent`); four tabs still fit at 320px.
- Monospace numeric values.

Acceptance criteria, out of scope, notes and verification: see card #60. Parent epic **#58**; depends on **#16**.

## How it happens now

- `#settingsModal` (`index.html:323-371`): Preferences panel with `.section-title` heads ("Appearance", "Session Preferences") and a "Library" panel linking to Manage.
- `#manageModal` (`index.html:374-532`): a `.settings-nav` `.tablist` (four `.tab-button`s, `#tabDecks`…`#tabCloud`), four `.tab-panel` sections; the Decks panel holds a `#deckSummaryCard` (name/title + origin badge + `#deckSummaryMetrics`).
- Tab handler `switchManageTab` (`js/app.js:1426-1444`); deck summary filled by `renderSettingsDecks` (`js/app.js:1474-1494`); metrics by `renderSettingsBackup` (`js/app.js:1496-1511`).
- CSS: `.tablist`/`.tab-button` (`css/app.css:1735-1783`), `.deck-summary-card*` (1789-1815), `.metric-card*` (1824-1857), `.section-title` (475).

## Steps

1. `css/app.css`: the shared `.sheet .section-title` chapter rule already exists (#59). Add `.deck-summary-card.ci-console` styling, mono `.metric-card__value`, and restyle `.tab-button` active to the ToC rail (accent-soft + accent text + inset accent edge).
2. `index.html`: add a chapter head with a `#manageCategoryTab` category tab at the top of the Decks panel; convert `#deckSummaryCard` to the console readout (eyebrow + display name + `#deckSummaryMeters`), keeping every id.
3. `js/app.js`: add `deckSummaryMeters`/`manageCategoryTab` refs; fill the readout (Cards / Units) and set the category `--c` in `renderSettingsDecks`.
4. Bump the release version to the next number and add a CHANGELOG entry.

## Tests

| Criterion | Test |
|---|---|
| Chapter heads (tracked uppercase + hairline) in Settings/Manage | `tests/console_identity.test.mjs` (extended) asserts `.sheet .section-title` styling and the `#manageCategoryTab` tab |
| `#deckSummaryCard` console readout with meter row | asserts `#deckSummaryMeters` and `.ci-meters` in the summary; `renderSettingsDecks` fills it |
| ToC tab rail, active accent, all four fit at 320px | existing `tests/browser/manage.spec.mjs` (tab visibility) + a new rail assertion; `tests/manage_tabs.test.mjs` |
| ids/behaviour unchanged | id assertions (`#settingsModal`, `#manageModal`, `#tabDecks`…, `#panelDecks`…, `#deckSummaryName`, `#deckSummaryOrigin`, `#deckSummaryMetrics`, backup metrics) |
| Tokens only / sizes / reduced motion | `tests/theme.test.mjs`, `tests/visual.test.mjs` |
| Version bump | `tests/integration.test.mjs` |

## Constraints

Build-free (no deps); `ui-themes` tokens only; 12px floor; ≥44px targets; AA; keep every element id and behaviour; do not move any panel.

## Open questions

None.
