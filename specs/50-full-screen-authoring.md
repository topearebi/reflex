# #50: Deck authoring is a full-screen view

Status: built 2026-12-21 · Last verified against: 2567a2d (main, v25)

Deck authoring (the "New deck" and "Edit cards" builder) was a `<dialog>` sheet.
Inside it the card grid collapsed to its 1px borders, so the part of the builder
that manages cards was invisible on most screens. Tope's decision (2026-12-21):
make authoring a **full-screen view**, for both entry points, so a card's many
details get the whole screen and controls keep phone-sized touch targets.

## The card             (copied from the issue; never edited here — change the card, then recopy)

**Where:** `#newDeckModal` (the Tabular Deck Builder), reached from "New deck"
(`#btnNewDeckHome`, `#btnNewDeckModal`) and "Edit cards" (`#btnEditCards`,
`#btnEditCardsDeck`). `.deck-grid-container` (`index.html`, `css/app.css:1895`).

### Decided (Tope, 2026-12-21)

**A full-screen authoring view for both entry points**, not a sheet. A card
carries many details, so the builder needs the whole screen to render them;
small touch areas would be painful on a phone.

### Problem

The builder was a `<dialog class="sheet">`. Its body is a flex column, and
`.deck-grid-container` is a flex item with `overflow: auto` and `max-height:
400px` but no `min-height`, so its automatic minimum size is `0`: when the
content above it overflows the body, the grid is the item that shrinks and it
collapses to its borders. Measured in headless Chromium: **2px** at 360x640,
390x844, 430x932 and 1280x720 (173px at 768x1024). The grid is not scrollable
because there is nothing to scroll (the table inside is 6546px tall).

### Acceptance criteria

- [ ] The builder is a full-screen view, not a `<dialog>` sheet, opened from all four entry points
- [ ] At 360x640 the card grid shows several rows and scrolls both ways (no collapse); the setup and Save stay reachable
- [ ] Every builder control keeps a >=44px touch target on a phone
- [ ] Leaving the view returns to where the user came from, and the deck-changed render still fires
- [ ] No capability lost: fields, defaults, TSV paste, media cells and save behave as before
- [ ] Regression test: a browser spec asserting the grid height is > 120px at 360x640, plus the entry points

## How it happens now

- **Entry points** (`js/app.js`): `#btnNewDeckHome` (Home, `:480`),
  `#btnNewDeckModal` and `#btnEditCards` (Manage, `bindSettings`),
  `#btnEditCardsDeck` (the #28 deck surface, `bindSheets`). All four call
  `openTabularDeckBuilder(deckToEdit)`.
- **The surface** (`index.html:419-490` in v25): `<dialog id="newDeckModal"
  class="sheet sheet--deck-builder">` with a header, a `.sheet__body` holding
  the setup (name, language, fields, defaults, ribbon, paste area) and
  `.deck-grid-container` (a `<table>` of the deck's fields), and a footer with
  Cancel/Save.
- **The grid CSS** (`css/app.css:1895`): `max-height: 400px; overflow: auto`,
  inside `.sheet__body { overflow-y: auto; display: flex; flex-direction: column }`.
- **Bindings** (`bindTabularDeckBuilder`, `:2074-2178`): fields, defaults,
  add-card, split, paste, save. Cancel relied on the dialog's `data-close`
  handling in `bindSheets`, so it had no binding of its own.
- **Layout vocabulary:** `.app` is a fixed 100dvh flex column capped at 640px
  (`css/app.css:85`); the drill stage is one full-screen child of it.

## Proposed design

1. **A full-screen view** `#authorView` (a `<section>`, not a dialog) inside
   `.app`, with the same idiom as the drill stage: a bar (back control + title),
   a scrolling body, and a footer with the primary action. `body[data-view=
   "author"]` drops the topbar and the width cap.
2. **The card grid takes the free height** and can never collapse: `flex: 1 1
   auto; min-height: 240px; max-height: none`.
3. **The setup block collapses** (`<details id="authorFields">`, closed by
   default, the summary carrying the field count) so the cards own a phone
   screen; the field editor is one tap away.
4. **Phone-sized touch targets** in the view: grid inputs, field-row controls,
   chips and mini buttons get >=44px.
5. **One surface at a time.** A dialog lives in the top layer and would cover the
   view, so `openTabularDeckBuilder` closes any open dialog first (Practice,
   Manage, Settings). Leaving the view restores the surface it came from and
   returns focus to the opener; Back, Cancel and Escape all leave.
6. **No capability lost.** Every builder id stays; `#newDeckModal` (the dialog)
   is gone, the inner ids are unchanged.
7. **Version** v25 → v26.

## Tests                (one per criterion)

- **Full-screen, not a dialog.** Source: `#authorView` is a `<section>`, no
  `#newDeckModal`, no `sheet--deck-builder`, `body[data-view="author"]` rules.
  Browser: the view's height >= the viewport, the topbar is hidden, `homeHub`
  hidden.
- **The grid cannot collapse.** Source: the `.author .deck-grid-container` rule
  carries `flex: 1 1 auto`, `min-height: 240px`, `max-height: none`. Browser: at
  360x640 the grid is >= 200px and on screen; at 1280x720 it is > 120px.
- **Touch targets.** Source: the 44px rules for grid inputs, field rows, chips
  and mini buttons.
- **Entry points.** Browser: Home "New deck", Manage "New deck", Manage "Edit
  cards" and the deck surface's "Edit cards" all open the view (and the dialog
  it came from closes).
- **Leaving.** Browser: Escape, Back, Cancel and Save all leave; focus returns
  to the opener; Save writes the deck and Home lists it.
- **Setup collapses.** Source + browser: closed by default, expands on tap, the
  count tracks add/remove.
- Version-pin tests assert `reflex-v26`.

## Constraints          (only those not in AGENTS.md)

- No new dependencies; a container change, not a new editor. Reuse the existing
  classes and ui-themes tokens; no raw colours.
- Keep every builder control and its id; the field editor, TSV paste and media
  cells are untouched.
- `#authorView` stays the only authoring surface.

## Open questions

None. (Tope decided the container on 2026-12-21; the collapse of the setup block
and the 44px targets follow from "use the whole screen" and "small touch areas
would be painful on a phone".)

## Build (2026-12-21, branch `opencode/50-authoring-view`, v26)

Implemented as designed. `index.html`: `#newDeckModal` (dialog) replaced by
`#authorView` (a `<section>` inside `.app`) with `#btnAuthorBack`, a collapsed
`<details id="authorFields">` carrying the field count, the unchanged grid, and
a footer with Cancel/Save. `js/app.js`: `el.newDeckModal` → `el.authorView`, new
`showAuthorView()`/`closeAuthorView()`/`renderAuthorFieldsCount()`,
`openTabularDeckBuilder` closes any open dialog first, Back/Cancel/Escape leave,
and the save handler leaves the view. `css/app.css`: the `body[data-view=
"author"]` rules, the `.author*` layout, the grid's real height and the 44px
touch targets. Version v25 → v26 plus a CHANGELOG entry.

- Unit: `npm test` 244 pass (was 236; `tests/authoring.test.mjs` adds 8).
- Browser: `npm run test:browser` 24 pass (was 17; `tests/browser/authoring.spec.mjs`
  adds 7, including leaving the view back to the drill stage).
- Screenshots: `/tmp/opencode/shots/50-{new,edit-deck,fields,paste}-*.png`.

Left on the branch for Tope's test (visible change). The old dialog id
`#newDeckModal` is gone, so `specs/31-manage-library.md`'s references to it are
historical.

Review (openrouter/google/gemini-3.8-flash, APPROVE) raised one coverage gap and
one low note:

- **Coverage: returning to the drill stage.** Fixed: a browser spec now opens the
  view from the stage and asserts Escape returns to it.
- **Low: the document-level Escape listener.** Declined as-is: it closes only
  while the view is open, calls `preventDefault()`, and mirrors standard dialog
  Escape behaviour. A `defaultPrevented` guard becomes worth adding only if a
  nested modal or autocomplete picker lands inside the view.
