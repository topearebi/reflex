# 0006 Built-in decks are read-only starter content

2026-12-21 · Decided by Tope · Card: #53 (build); #52, #50, #40, #42

Replaces: none · Replaced by: none

## Context

Reflex ships six decks from `data/*.json` as example cards — a starter pack.
Users will build their own decks, import and export them, and sync them; that
data is stored separately from the app code. Found while fixing #53: editing a
built-in deck in the builder and saving it forked a same-titled copy on every
save, which read as the app duplicating its own content.

Tope: "Built in cards are example card. A starter pack. But ultimately, users
will build their own card, export cards etc and they will be stored separately
from the app code. It makes sense that editing a built in deck would duplicate
it, but that duplicate would go to the user's storage, not back into the app's
code. User's should not be able to write to the app at all."

## Decision

- **Built-in decks are read-only starter content.** The app never writes to
  `data/*.json` or to any app file at runtime.
- **Editing a built-in forks it into the user's storage** — a custom deck
  (`Store.state.customDecks`, persisted in `localStorage["reflex_v3"]`, carried
  by backup export and optional cloud sync). The built-in object is only read.
- **One copy, linked and tagged.** The fork keeps a `forkOf` link to its
  built-in and is named `"<name> (copy)"`; the first save creates it and later
  saves update that same copy. Editing the copy directly replaces it (#53).
- **User additions to a built-in are also user storage.** Cards imported onto a
  built-in deck live in `extraCards`, never in the built-in (unchanged).
- **The boundary:** app content is immutable at runtime; every user change lives
  only in the user's own storage and its backups.

## Consequences

- Users can edit and export their own decks freely; the shipped starters stay
  pristine and can be updated with the app without clobbering user data.
- A fork inherits the built-in's fields, so it groups under the same language on
  Home and runs the same modes.
- `forkOf` is additive and optional; a plain new deck has none, and the storage
  schema (`reflex_v3`, version 3) is unchanged.
- The deck builder is the only authoring surface; it never receives authority to
  change built-in content.
- Software and version: unchanged by this record (v28, branch
  `opencode/52-language-select`, unmerged).
