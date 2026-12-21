# #59: Practice surface: console deck header, category channel rows and wide unit blocks

Status: built · Last verified against: branch `opencode/16-identity-surfaces`

## The card

**Where:** `index.html` (`#practiceModal`), `css/app.css`, `js/app.js` (`renderPractice`, `renderModeCards`, `renderUnits`)

Extend the Home identity chosen for #16 (**D · Console Index**) to the deck-detail / mode-chooser surface (#28), in-world:
- A **console deck header**: tracked-uppercase eyebrow ("Current deck"), the deck title as a display heading in the deck's own script (`lang`), and a monospace **meter row** (mastery / cards / exposure).
- The mode cards become **channel rows** with a `--category-*` tick for the deck's language and monospace tag labels.
- The unit list becomes **wide numbered blocks** matching Home's chapters.

Acceptance criteria, out of scope, notes and verification: see card #59. Parent epic **#58**; depends on **#16**.

## How it happens now

- `index.html` lines 234-237: `.deck-detail-head` holds `#deckDetailName` (an `<h3>`) and `#deckDetailMeta` (a `<p>`); both are filled by `renderPractice` (`js/app.js:1206-1213`).
- Mode cards: `renderModeCards` (`js/app.js:1257-1342`) builds `.mode-card` blocks (radio + `.mode-card__head` + `.mode-card__tag` + `.mode-card__text` + optional `.mode-card__opts`). CSS at `css/app.css:157-227`.
- Units: `renderUnits` (`js/app.js:1344-1415`) builds `.unit-group` sections with `.unit-group__head` and a `.unit-grid` of `.unit` buttons. CSS at `css/app.css:542-585`.
- Element ids bound in `js/app.js:88-95`; the single strictness control is `#modeSelect` (line 1215); the role matrix is `#roleFrontSelect`/`#roleBackSelect` (role-matrix-group, line 269).
- Colour aliases live at `css/app.css:7-41` (`--accent-tint`, `--border`, `--dim`, …), all mapped to `ui-themes` tokens. `tests/theme.test.mjs` forbids raw hex/`rgb()`.

## Steps

1. Add the shared **Console Index identity layer** to `css/app.css` (additive, before the Reduced-motion block): `.ci-eyebrow`, `.ci-meters`/`.ci-meter` (monospace readout), `.ci-tab` (category swatch), a `.ci-console` header, and a scoped chapter-head rule for `.sheet .section-title`.
2. `js/app.js`: add `categoryForLang(lang)` (base language → `--category-1…6`, deterministic, matching Home's vocabulary) and `#buildMeters(container, items)`.
3. `renderPractice`: set the deck title's `lang`, fill a new `#deckMeters` readout (mastery %, cards, exposure from `store.exposureOf`), and set the console's `--c` category.
4. `renderModeCards`: give each `.mode-card` the deck's category tick and make its tag monospace (CSS + a `--c` style prop).
5. `renderUnits`: number each `.unit-group` (`.ci-chapter`) and restyle `.unit` tiles as wide rows.
6. `index.html`: add the eyebrow and `#deckMeters` to `.deck-detail-head`; keep `#deckDetailName`/`#deckDetailMeta`.
7. Bump the release version across `index.html`, `js/app.js`, `sw.js` and the pin tests; add a CHANGELOG entry.

## Tests

| Criterion | Test |
|---|---|
| Console header (eyebrow + script title + meter row) | `tests/console_identity.test.mjs` asserts `#deckMeters` exists, `renderPractice` fills it, and `.ci-meters`/`.ci-eyebrow` styles exist |
| Channel rows with `--category-*` tick + mono tags | source assertions that `.mode-card` gains a category tick and the tag uses `--font-mono` |
| Wide numbered unit blocks | source assertions for `.ci-chapter` numbering in `renderUnits` and the wide `.unit` layout |
| ids/behaviour unchanged | assertion that `#routeList`, `#unitList`, `#deckDetailName`, `#deckDetailMeta`, `#modeSelect` remain and `updateStartButton` is unchanged |
| Tokens only / sizes / reduced motion | existing `tests/theme.test.mjs`, `tests/visual.test.mjs`; the new CSS uses tokens only; `@media (prefers-reduced-motion)` static |
| Version bump | `tests/integration.test.mjs` pins the shared version |
| Rendered surface | `tests/browser/console.spec.mjs` opens `#practiceModal` at 390×844 and screenshots it |

## Constraints

Build-free (no deps); `ui-themes` tokens only; 12px floor; ≥44px targets; AA; motion CSS-only and static under `prefers-reduced-motion`; keep every element id and behaviour; do not touch `#stage` or Home.

## Open questions

None. Colour is fixed (ui-themes tokens, Monograph the palette); the identity is #16's D.
