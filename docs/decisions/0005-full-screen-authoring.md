# 0005 Deck authoring is a full-screen view

2026-12-21 · Decided by Tope · Card: #50 (build); #31, #42, #46, #47

Replaces: none · Replaced by: none

## Context

Deck authoring (the "New deck" and "Edit cards" builder) lived in a `<dialog>`
sheet (`#newDeckModal`). Inside it the card grid, `.deck-grid-container`, is a
flex item with `overflow: auto` and no `min-height`, so it absorbed the body's
overflow and collapsed to its borders: measured **2px** at 360x640, 390x844,
430x932 and 1280x720 (173px at 768x1024). The grid was not scrollable because
there was nothing to scroll. Tope found it while testing #31 on a phone ("the
card manager does not display properly in the modal, it is cut off and not
scrollable"), and the modal gave the builder neither height nor width for the
many details a card carries.

## Decision

- **A full-screen authoring view** for both entry points ("New deck" and "Edit
  cards"), the same way the drill stage is one full-screen surface. Tope: "A full
  screen authoring view for both is best... small touch areas would be painful on
  a phone".
- **The card grid takes the free height** and can never collapse
  (`flex: 1 1 auto; min-height: 240px; max-height: none`).
- **The deck setup collapses** behind a disclosure, so the cards own a phone
  screen; the field editor is one tap away.
- **Phone-sized touch targets** (>=44px) throughout the view.
- **No capability lost:** every builder control keeps its id; the field editor,
  TSV paste, media cells and save behave as before. One authoring surface only.

## Consequences

- Authoring uses the whole screen: the card grid is visible with several rows at
  360x640 and grows with the viewport.
- The view is not a dialog, so it sits under the app's top layer: any dialog it
  was opened from (Practice, Manage, Settings) closes first, and leaving the view
  restores the surface and the focus it came from.
- The old `#newDeckModal` id is gone; `#newDeckTitle` and the inner ids stay.
- Software and version: bumped to v26; a visible change, so it waits for Tope's
  test before the merge.
