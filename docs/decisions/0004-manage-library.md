# 0004 Manage/Library: keep Settings lean, heavy work behind a Manage surface

2026-12-21 · Decided by Tope · Card: #31 (build); #28, #26, #45, #22

Replaces: none · Replaced by: none

## Context

Settings is five tabs (`#settingsModal`, `index.html:227-416`): Decks, Local
Backup, GitHub Sync, Cloud Sync and Options. Only Options (Appearance + Session
preferences) is everyday; the rest is occasional, heavy work, and deck authoring
lives in a global tab rather than with the deck. Tope: manage/library is
"essential to usability". The deck-summary mastery figure (`#deckSummaryCard`) is
the loose end #26 left here.

## Decision

- **A Manage / Library surface.** A separate `#manageModal` sheet holds the four
  heavy sections (Decks, Backup, GitHub Sync, Cloud Sync) as sub-tabs, reached
  from Settings and from the deck. It is a move: ids keep their names, so the
  handlers and `renderSettings*` functions carry over.
- **Settings stays lean.** `#settingsModal` becomes a single **Preferences** panel
  (Appearance + Session preferences) with a **Manage library** button; the tab bar
  is removed.
- **Deck authoring moves onto the deck.** The #28 practice surface gains an
  **Edit cards** action for the current deck (opens the deck builder);
  **New deck** stays on Home and in Manage (creating a deck is not tied to one).
- **The deck-summary mastery figure** stays in Manage as the deck's header but
  **drops `% known`**; mastery is shown on the Home card and the #28 surface, one
  calculation.
- **No capability lost.** Every moved control keeps its id and handler; cloud,
  backup, sync and publish behaviour is unchanged.
- **Priority: P2** (raised from P3; Tope).

## Consequences

- Settings is a small, calm screen; the occasional work is one visible step away.
- Deck editing is reached from the deck, where the deck is already chosen.
- The Move is the risk: a dropped element id silently unbinds a capability, so the
  change is guarded by a source assertion that every moved control exists and is
  bound, plus a browser smoke over each Manage section.
- Software and version: bumped to v25; a visible change, so it waits for Tope's
  test before the merge.
