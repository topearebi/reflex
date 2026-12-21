# #28: Deck detail: one surface for what you can do with this deck, and why

Status: built · Last verified against: 788a22a

## The card             (copied from the issue; never edited here — change the card, then recopy)

**Where:** the Practice Setup surface (`#practiceModal`), evolved; `js/app.js`

## Problem
No single place explains a deck and its options. Practice Setup mixes deck choice, answer checking and mode, and nothing states what each mode does or how it will count.

## Proposed fix
Evolve Practice Setup into a deck-detail / mode chooser that leads with the deck, its mastery and a card per valid mode. Each mode card carries a one-line description and a scored/exposure tag, using the capability list and reasons from #24. Unavailable families are named with a reason. This surface owns the single visible strictness control (deck default plus session override); the data change behind it is #30. It is the same surface #24 lands its gating in, not a parallel screen.

## Acceptance criteria
- [ ] Practice Setup is evolved into the deck-detail surface; there is no second, parallel chooser
- [ ] Modes appear as cards with a one-line description and a scored/exposure tag
- [ ] Only valid modes appear; absent families are explained
- [ ] This is the one place the strictness control is visible, with the deck-default link
- [ ] Reached from the home deck card and fully keyboard navigable

## Notes
Depends on #23, #24 (the gating logic) and #30 (the strictness data). Build order inside the epic: #23, #24, #30, then this. Source: the deck-first design brief (2026-12-20).

## Decisions from Tope (2026-12-21)

- **No in-surface deck switcher.** `#deckSelect` goes; changing deck means going back to Home. This frees space in the menu.
- **Strictness is left alone.** Do **not** build a new two-level model. The per-system levels the card-model v2 field system already provides are the abstraction, so keep them; this surface just renders the levels the model offers (`modesForDeck`). No new default is introduced: the control reflects `store.mode`, which falls back to the deck's system level.
- **Home entry: a deck card opens this surface.** Keep `#btnQuickResume` and the hero quick-resume path as they are, but clicking a Home deck card opens this surface for that deck **now** (not deferred to #27). This is what makes #28 reachable from Home.
- **Topbar affordance: modes/setup, not a deck switcher.** Rework `#btnPractice` (`index.html:26-32`) so it reads as "modes & setup for the current deck", not a deck-switcher dropdown: keep the deck name as the label, show the **active mode** as the secondary line, and use a **sliders icon** in place of the chevron-down (confirmed by Tope, 2026-12-21).
- **Mode descriptions and tags live in `js/routes.js`**, beside `ROUTE_LABELS`, so the surface and the tests share one source.
- **Mastery and exposure stay separate** — no #26 rescope. Mastery is a single figure (cards seen, percentage correct across sessions), shown the same everywhere; the point is one mastery value, not two different mastery calculations.

## How it happens now

- **The surface.** `#practiceModal` (`index.html:147-229`), a `<dialog class="sheet">`, opened from the top-bar deck button `#btnPractice` (`index.html:26`) via `open(el.practice, () => this.renderPractice())` (`js/app.js:847`). It is a flat stack: Deck select, Answer checking, Practice mode, Card sides (role matrix), Units, Start.
- **Deck choice.** `#deckSelect` (`index.html:158`), filled in `renderPractice` (`js/app.js:968-970`) — to be removed (decision above).
- **Answer checking (#30).** `#modeSelect` (`index.html:162-165`), filled from `modesForDeck(deck)` (`js/app.js:972-976`) — the levels the deck's target *system* offers (`js/normalizer.js:83-104`; pinyin offers three, the rest two). The choice is the per-deck session override (`store.setMode`, `js/state.js:678-681`); `store.mode` resolves it (`js/state.js:673-676`). No deck-level strictness property exists (the locked brief: "no per-deck toggle").
- **Practice mode (#24).** `#routeSelect` (`index.html:172-178`), filled from `availableRoutes(deck)` (`js/app.js:977-986`). Gating and reasons live in `routesForDeck` (`js/routes.js:87-99`); each unavailable family carries a `reason` (`js/routes.js:75-77`), **which nothing renders today** — a `<select>` cannot. When the active route is no longer offered, `renderPractice` silently switches to Speed Sprint (`js/app.js:980-982`).
- **Card sides (#41).** `#roleFrontSelect`/`#roleBackSelect` (`index.html:188-204`), filled from `roleOptionsFor(deck)` (`js/app.js:988-998`); `#btnRoleSwapModal` swaps them; `#sessionShowHints` masks hints.
- **Units.** `#unitList` (`index.html:220`), built in `renderUnits` (`js/app.js:1010-1080`), with All/None chips; `#btnStart` (`index.html:226`) shows `Start · N cards` and calls `startQuickResume()` (`js/app.js:851`).
- **Entry from Home.** The home deck grid (`.home-deck-card`, `renderHomeHub`, `js/app.js:542-577`) currently *starts a drill* on click: it switches deck and calls `startQuickResume()` (`js/app.js:566-573`). It does **not** open this surface. The hero `#btnQuickResume` (`js/app.js:533-536`) offers "Resume {mode}". Mastery is computed as `store.unitMastery(d.cards)` and shown as "N% known" (`js/app.js:557-560`).

## Steps

1. **Lead with the deck.** A header block inside `#practiceModal`: deck name, language, card count and mastery (the single figure, `store.unitMastery`), then the controls. No deck select (decision above).
2. **Mode cards replace `#routeSelect`.** Render one card per entry of `routesForDeck(deck)` (`js/routes.js:87-99`):
   - **Available:** a native radio card (`<label>` wrapping `<input type="radio" name="route">`) inside a `role="radiogroup"`, so arrow keys move between cards. The card shows the mode label (`ROUTE_LABELS`) + a one-line description + a tag. Selecting fires `change` and switches the route without re-rendering, so keyboard focus is preserved.
   - **Unavailable:** a dimmed, non-selectable card for the family, showing its `reason` (`js/routes.js:75-77`) — the surface #24 deferred ("say why the others are missing"). The two cloze routes share one reason, so render them as one family.
3. **Descriptions and tags.** A small data map beside `ROUTE_LABELS` (`js/routes.js`) — `ROUTE_BLURBS` plus a scored/exposure flag — so the surface and tests share one source. Proposed copy:

   | Mode | One line | Tag |
   |---|---|---|
   | Speed Sprint | "Type the answer; the card advances the moment it matches." | Scored |
   | Sentence Cloze | "One blank in a sentence; type the missing word." | Scored |
   | Grammar Gym | "The blank moves around the sentence each pass." | Scored |
   | Audio Flashcards | "Hands-free: the word is spoken and the loop runs itself." | Exposure — not scored |
   | Native Typing | "Type the deck's own script with your IME." | Scored |

   The scored/exposure tag reflects #25: Audio Flashcards banks no scored result (`js/routes.js:590-593`), and exposure stays a separate track from mastery (#26).
4. **One strictness control.** Keep `#modeSelect` as the app's only strictness control (the global Settings control was removed by #30) and list the levels the deck's target system offers, unchanged (`modesForDeck`). The model is not changed.
5. **Card sides and Units stay.** They are session setup, not deck facts; keep both below the mode and strictness choice, behaviour unchanged. The dialog stays a single scrollable sheet (`class="sheet"`), so there is still one chooser.
6. **Entry.** Two ways in, both landing on this surface:
   - **Home deck card → this surface.** Change the `.home-deck-card` click (`js/app.js:566-573`) to switch deck and open the surface (`store.setDeck(id)`, then render and `showModal`) instead of `startQuickResume()`. Keep the existing guard that drops an unrunnable active route (`js/app.js:569-571`).
   - **Topbar affordance.** Rework `#btnPractice` (`index.html:26-32`, `renderDeckButton` `js/app.js:826-833`) so it signals modes/setup for the current deck rather than a deck-switcher dropdown — keep the deck name, replace the chevron-down with a modes/setup cue, and adjust the meta line (today "N of M units").
   The hero `#btnQuickResume` and the hero card's own click stay as the quick path.
   In-lesson, the same topbar button opens the surface over the running drill (`js/app.js:847`); the mode cards drive the same `routeController.switchRoute(value)` the old `#routeSelect` did (`js/app.js:872-874`), so switching mode mid-lesson still works and the drill re-mounts in the new mode (`js/routes.js:179-245`); the strictness control drives `store.setMode` unchanged (`js/app.js:870`). The only break is **deck switching**: removing `#deckSelect` (`js/app.js:861-868`) means the in-lesson button can no longer change deck in place — that moves to Home.
7. **Keyboard and a11y.** The whole surface is reachable and operable by keyboard: mode radiogroup, strictness control, role matrix, unit chips, Start.
8. **Release version.** Bump `?v=N` in `index.html`, `js/app.js`, `sw.js` `CACHE_NAME` and the version-pin tests together.

Visible change: the Practice Setup dialog is redesigned, a Home deck card opens it, and the topbar button's affordance changes. Per `AGENTS.md`, it waits for Tope before the merge.

## Tests                (one per criterion)

- **One surface, no parallel chooser.** Source assertion: a single practice chooser (`#practiceModal`), and `#routeSelect` is gone or is the only mode control; no second modal/picker is introduced.
- **Mode cards carry a description and a tag.** Unit test over `ROUTE_BLURBS`/the tag map: every available route has a non-empty description and a `scored | exposure` tag, and the Audio Flashcards tag is `exposure`.
- **Only valid modes appear; absent families are explained.** Unit test: the rendered available set equals `availableRoutes(deck)`; each unavailable family renders its `reason`; the two cloze routes render as one family.
- **One strictness control.** Test: the control reflects `store.mode` and lists `modesForDeck(deck)`; a source assertion that no other strictness control exists (guards against `#optDefaultStrictness` returning).
- **Reached from the home deck card; topbar affordance; keyboard navigable.** Source assertions: the `.home-deck-card` click opens the practice surface for that deck (not `startQuickResume`); `#btnPractice` no longer carries a chevron-down/dropdown cue and its label signals modes/setup; plus a hand browser walkthrough of the keyboard path (no browser suite exists).
- Existing `routes.test.mjs` availability tests are unchanged; the version-pin tests assert the new `reflex-vN`.

## Constraints          (only those not in AGENTS.md)

- No new dependencies. No new gating logic — #24 owns `routesForDeck`; #28 renders it. No change to matching or the strictness model.
- Keep it one surface: evolve `#practiceModal`, do not duplicate it.
- Design system: reuse the existing `sheet`/`field`/`chip`/`primary-button`/`home-deck-card` classes and `ui-themes` tokens; no raw colour values (`tests/theme.test.mjs`).
- Mobile-first and touch-friendly: ≥44–48px targets (`tests/visual.test.mjs`), keyboard-first on desktop.

## Open questions

None. The topbar copy/icon was confirmed by Tope (2026-12-21): deck name, active mode, sliders icon.
