# #61: Deck authoring: chapter-headed sections and monospace numerals

Status: built · Last verified against: branch `opencode/16-identity-surfaces`

## The card

**Where:** `index.html` (`#authorView`), `css/app.css`, `js/app.js` (`renderGridHead`, `renderGridRows`, `renderDeckFields`, the authoring view)

Extend the #16 Console Index identity to the full-screen deck authoring view (#50), in-world:
- **Chapter-headed sections**: "Deck setup" and "Cards", plus a hairline on the fields strip.
- **Monospace numerals**: the grid's Unit column and the field count.
- **Accent focus / category tint**: focused cells take the accent; the view and its section tab carry the deck's language colour (`--category-*`).

Acceptance criteria, out of scope, notes and verification: see card #61. Parent epic **#58**; depends on **#16**.

## How it happens now

- `#authorView` (`index.html:145-221`): `.author__bar` (back + title), `.author__body` (the name/language field-row, the `#authorFields` disclosure, the `.grid-actions-ribbon`, the paste area, the `.deck-grid-container`), `.author__foot` (Cancel/Save).
- Filled by `openTabularDeckBuilder` / `renderDeckFields` / `renderGridRows`; the Unit cell is `.grid-input--unit` (`js/app.js` `addGridRow`); the field count is `#authorFieldsCount` (`renderAuthorFieldsCount`).
- CSS `.author*`, `.author-fields*`, `.deck-grid-table*` (`css/app.css:1916-2027`).

## Steps

1. `index.html`: add chapter heads — a "Deck setup" head with `#authorCategoryTab` above the field-row, and a "Cards" head above the grid-actions ribbon.
2. `css/app.css`: add the `.author__bar` category edge, the fields-strip hairline, and monospace on `.grid-input--unit` / `.author-fields__count`; accent inset on a focused grid cell.
3. `js/app.js`: add `#setAuthorCategory(lang)` (sets `--c` on the view and the tab), call it in `openTabularDeckBuilder` and on a `#tabularDeckLang` change.
4. Bump the release version to the next number and add a CHANGELOG entry.

## Tests

| Criterion | Test |
|---|---|
| Chapter heads + category tab | `tests/console_identity.test.mjs` (extended) asserts the two `.section-title` heads and `#authorCategoryTab`; `#setAuthorCategory` + the lang listener |
| Monospace numerals | asserts `.author .grid-input--unit` and `.author-fields__count` use `--font-mono`; a browser computed-style check |
| Accent focus / category tint | asserts the `.author__bar` category edge |
| ids/behaviour unchanged | id assertions (`#authorView`, `#tabularDeckName`, `#tabularDeckLang`, `#authorFields`, `#deckGridHead`, `#deckGridTbody`, `#btnGridSave`, `#btnAuthorBack`); the authoring browser suite still green |
| Tokens only / sizes / reduced motion | `tests/theme.test.mjs`, `tests/visual.test.mjs` |
| Version bump | `tests/integration.test.mjs` |

## Constraints

Build-free (no deps); `ui-themes` tokens only; 12px floor; ≥44px targets; AA; keep every element id and behaviour; the grid keeps its free height.

## Open questions

None.
