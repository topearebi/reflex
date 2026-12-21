# #31: Manage/Library — keep Settings lean, move heavy work behind Manage

Status: approved 2026-12-21 · Last verified against: e307286 (main, v24)

Settings is five tabs of mostly occasional, heavy work (decks, backup, GitHub
sync, cloud sync, publishing) with the everyday preferences buried in the last
one. This card moves the heavy work behind a **Manage / Library** surface reached
from Settings and from the deck, keeps Settings for appearance and session
preferences, and settles the fate of the Settings deck-summary figure. It also
re-homes deck authoring onto the deck (the #28 surface).

## The card             (copied from the issue; never edited here — change the card, then recopy)

**Where:** `#settingsModal` (five tabs: Decks, Local Backup, GitHub Sync, Cloud Sync, Options)

**Re-scoped 2026-12-21**: the Settings surface gained a fifth tab (Cloud Sync, v17) after the card was written.

## Problem
Settings is a junk drawer. Heavy, occasional work (import, deck editing, local backup, GitHub sync, cloud sync, static publishing) sits shoulder to shoulder with everyday preferences, and deck authoring lives in a global Settings tab rather than with the deck. The card's premise named four tabs; there are now five — Decks, Local Backup, GitHub Sync, Cloud Sync, Options (`index.html:236-240`).

## Proposed fix
Keep Settings lean: appearance and global preferences only. Move import, deck editing, local backup, GitHub sync, **cloud sync** and publishing behind a Manage/Library area reached from the deck or from Settings, framed as occasional. Deck authoring is reached from the deck, not a global Settings tab. This card also decides the fate of the Settings deck-summary mastery figure (`#deckSummaryCard`, moved from #26).

## Acceptance criteria
- [ ] Everyday preferences stay in Settings; heavy actions move to Manage/Library
- [ ] The Cloud Sync tab (added v17, #45) is included in what moves behind Manage/Library
- [ ] Deck authoring is reachable from the deck, not a global Settings tab — noting a Home deck card already opens the practice surface (#28, `js/app.js:565-570`), so "from the deck" means that surface
- [ ] The deck-summary mastery figure (`#deckSummaryCard`/`#deckSummaryMetrics`) is removed or unified (moved here from #26)
- [ ] No capability is lost; sync, backup, cloud-sync and publish behaviour is unchanged
- [ ] Keyboard and screen-reader navigation still passes

## Out of scope
The practice surface itself (#28, shipped). This card moves where things live and decides the deck-summary figure's fate; it does not change what mastery computes — mastery stays one calculation, shown everywhere (#26, #28).

## Notes
Lowest priority of the brief; can follow the core flow work. Coordinates with #22 (the Settings description) and #26 (which now owns only the exposure track). Source: the deck-first design brief (2026-12-20); re-scoped against `records/2026-12-21-reflex-board-review.md` (ops-hub).

## Verification
- Command: `npm test`; plus a hand check of the moved surfaces (no browser suite exists).

## Review (2026-12-21, spec agent)

Checked against `main` `e307286` (v24). Tope: "essential to usability". The
surfaces are already built and tested; this is a move, so the risk is a dropped
binding, not new logic.

- **Settings is five tabs, four of them heavy.** `#settingsModal`
  (`index.html:227-416`): `Decks` (`panelDecks`, `:247-277`, incl. the deck select,
  `#deckSummaryCard`, import/export/edit and the quick importer), `Local Backup`
  (`panelBackup`, `:280-319`, metrics, backup/restore, `#btnResetProgress`),
  `GitHub Sync` (`panelSync`, `:322-355`, the token/repo/path sync and
  `#btnPublishDeck`), `Cloud Sync` (`panelCloud`, `:358-383`) and `Options`
  (`panelOptions`, `:386-413`: Appearance + Session Preferences). Only `Options`
  is everyday.
- **All the logic is in `bindSettings`** (`js/app.js:1520-...`) and the
  `switchSettingsTab`/`renderSettings*` family (`:1302-1400`). Moving markup means
  moving the element ids; the handlers read `this.el.*`, so as long as the ids
  move intact the behaviour follows. The one binding risk is the publish button,
  which reads the current deck (the GitHub panel is reached today with a deck
  selected in `panelDecks`).
- **Deck authoring is global today.** `#btnNewDeckModal` and `#btnEditCards`
  (`index.html:262-264`) live in `panelDecks`; both call
  `openTabularDeckBuilder` (`js/app.js:1737`). Home also has `#btnNewDeckHome`
  (`js/app.js:479-480`). The #28 surface has **no** authoring action — only
  `#btnDeleteDeck` (`index.html:216`) and the footer Start/Kid buttons.
- **The deck-summary figure is the #26 loose end.** `#deckSummaryCard`
  (`index.html:253-259`) shows `#deckSummaryMetrics` = cards · units · `% known`
  (`js/app.js:1360-1365`), the same `unitMastery` as the Home card and the #28
  header. This card decides whether it stays.
- **Tests.** The #49 browser suite covers Home and the #28 surface; there is no
  Settings coverage yet, so the move needs new browser specs for the Manage entry
  and the moved panels.

## How it happens now

- **Open Settings.** `#btnSettings` → `open(el.settings, () => renderSettings())`
  (`js/app.js:968`). Tabs switch via `switchSettingsTab` (`:1302-1321`), which
  toggles `aria-selected`/`hidden` on five panels and calls the two renderers.
- **Render.** `renderSettings` (`:1323-1344`) fills: decks (`renderSettingsDecks`,
  `:1346-1366`), backup metrics (`renderSettingsBackup`, `:1368-1383`), cloud
  (`renderCloud`, `:1386-1400`), and the GitHub + preferences fields.
- **Handlers (`bindSettings`, `:1520-...`):** deck select change → `store.setDeck`;
  new/edit deck → `openTabularDeckBuilder`; export deck; import TSV; full/partial
  backup download; restore file; reset progress; GitHub config + test/sync;
  publish; cloud enable/sync/disable/connect.
- **Deck builder.** `#newDeckModal` (`index.html:419-...`), `openTabularDeckBuilder(deck)`
  (`js/app.js:1737`).
- **Version pins.** v24 (`index.html:17,523`, `sw.js:9`, `js/app.js`, tests).

## Proposed design

1. **A Manage / Library surface.** A new dialog `#manageModal` (`.sheet`, same
   idiom as Settings) reached from Settings (a "Manage library" button) and from
   the #28 deck surface ("Manage this deck"). It holds the four heavy sections as
   sub-tabs (Decision 3).
2. **Settings becomes lean.** `#settingsModal` keeps only Appearance and Session
   Preferences and gains a "Manage library" button; the tab bar goes. *(Decision 5.)*
3. **What moves into Manage** (ids intact, so the handlers carry over):
   - **Decks:** `#settingsDeckSelect`, `#deckSummaryCard`, new/export/edit, the
     quick importer.
   - **Backup:** the metrics, backup/restore, `#btnResetProgress`.
   - **GitHub Sync & publishing:** the token/repo/path sync and `#btnPublishDeck`.
   - **Cloud Sync:** the enable/connect/sync controls.
4. **Deck authoring from the deck.** Add an "Edit cards" action to the #28 surface
   (`#practiceModal`, near `#btnDeleteDeck`) that opens
   `openTabularDeckBuilder(currentDeck)`. Keep "New deck" reachable (Home and
   Manage); creation is not tied to an existing deck. *(Decision 2.)*
5. **The deck-summary figure.** Keep `#deckSummaryCard` in Manage as the deck's
   management header but **drop `% known`** (mastery stays on Home and the #28
   surface). *(Decision 4.)*
6. **No capability lost.** Every button keeps its id and handler; only the
   container moves. Cloud, backup, sync and publish behaviour is untouched.
7. **Keyboard and screen readers.** The Manage dialog is a `.sheet` like Settings:
   a labelled region, focusable controls, Escape to close; if it uses sub-tabs,
   the same `role="tablist"` pattern as today.
8. **Version bump** v24 → v25 (`index.html`, `js/app.js`, `sw.js`, version-pin
   tests). Visible change: per `AGENTS.md` it **waits for Tope before the merge**.

## Tests                (one per criterion)

- **Preferences stay; heavy work moves.** Browser: Settings shows only Appearance
  + Session preferences and a Manage entry; the deck/backup/sync/cloud controls are
  not in Settings. Source assertion: the moved ids live in `#manageModal`.
- **Cloud Sync moved.** Source assertion: `panelCloud`'s controls are inside
  `#manageModal`; the cloud browser test still drives enable/connect.
- **Authoring from the deck.** Browser: the #28 surface has an edit action that
  opens the deck builder for the current deck; source assertion that
  `#btnNewDeckModal`/`#btnEditCards` are no longer inside `#settingsModal`.
- **Deck-summary figure.** Source assertion on the chosen outcome (figure absent,
  or present in Manage and identical to Home's).
- **No capability lost.** Unit/source: every moved id still exists and is bound
  (`bindSettings`); a browser smoke drives backup download, deck select and the
  GitHub/cloud panels' presence.
- **Keyboard/SR.** Browser: tab order reaches every Manage control; Escape closes;
  the sub-tab pattern (if used) keeps `aria-selected`/`hidden` in sync.
- Version-pin tests assert `reflex-v25`.

## Constraints          (only those not in AGENTS.md)

- No new dependencies. Move and rehome only: no change to backup, sync, cloud,
  publish or masterable computation. Do not delete a control without a criterion
  covering its new home.
- Reuse `sheet`/`panel`/`field`/`chip`/`secondary-button` classes and `ui-themes`
  tokens; no raw colours (`tests/theme.test.mjs`). Touch targets ≥44–48px.
- Keep the deck builder (`#newDeckModal`) as the one authoring surface; do not
  build a second editor.

## Decisions (Tope, 2026-12-21)

The six open questions were answered with the recommended option. Record:
`docs/decisions/0004-manage-library.md`.

1. **Manage shape: a separate `#manageModal` sheet** reached from Settings and the
   deck.
2. **Deck authoring: an "Edit cards" action on the #28 surface** for the current
   deck; "New deck" stays on Home and Manage.
3. **Manage structure: four sub-tabs** (Decks, Backup, GitHub, Cloud), as today.
4. **The deck-summary card stays in Manage but drops `% known`.**
5. **Settings becomes a single Preferences panel** with a "Manage library" button;
   the tab bar is removed.
6. **Priority raised P3 → P2.**

## Open questions

None.

## Open risk

The move is broad: a dropped element id silently unbinds a capability. Guard with
a source assertion that every moved control exists and is bound, and a browser
smoke over each Manage section.

## Build (2026-12-21, branch `opencode/31-manage-library`, v25, unmerged)

Implemented as decided: a `#manageModal` sheet with four sub-tabs (Decks, Backup,
GitHub Sync, Cloud Sync) reached from Settings (`#btnOpenManage`) and from the
deck surface (`#btnManageDeck`), holding the moved panels with their ids intact;
`#settingsModal` reduced to the Preferences panel plus the Library entry; an
"Edit cards" action (`#btnEditCardsDeck`) on the `#practiceModal` surface that
opens `openTabularDeckBuilder(currentDeck)`; `#deckSummaryCard` kept in Manage
with `% known` dropped. The el map, `bindSettings` and the renderers carried
over; `switchSettingsTab` became `switchManageTab` (four tabs),
`renderSettings()` now renders preferences only, and a new `renderManage()`
renders the heavy sections. The toast host chain gained `el.manage` so toasts
still show above the open sheet. Version v24 → v25.

- Unit: `npm test` 236 pass (was 227; `tests/manage_library.test.mjs` adds 9).
- Browser: `npm run test:browser` 17 pass (was 9; `tests/browser/manage.spec.mjs`
  adds 8 for the Manage entry from Settings and from the deck, the four moved
  panels, the sub-tab ARIA sync + Escape, focus return on close, a deck switch
  and backup download, and both Edit cards entry points).
- Screenshots: `/tmp/opencode/shots/31-manage-{decks,backup,github,cloud}-phone.png`,
  `31-manage-desktop.png`, `31-settings-phone.png`, `31-surface-editcards-phone.png`.
- Visible change: left on the branch for Tope's test, not merged.
