# #28: Deck detail: one surface for what you can do with this deck, and why

Status: draft · Last verified against: 788a22a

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

## How it happens now

- **The surface.** `#practiceModal` (`index.html:147-229`), a `<dialog class="sheet">`, opened from the top-bar deck button `#btnPractice` (`index.html:26`) via `open(el.practice, () => this.renderPractice())` (`js/app.js:847`). It is a flat stack: Deck select, Answer checking, Practice mode, Card sides (role matrix), Units, Start.
- **Deck choice.** `#deckSelect` (`index.html:158`), filled in `renderPractice` (`js/app.js:968-970`) from `store.deckIds()`.
- **Answer checking (#30).** `#modeSelect` (`index.html:162-165`), filled from `modesForDeck(deck)` (`js/app.js:972-976`) — the levels the deck's target *system* offers (`js/normalizer.js:83-104`). The choice is the per-deck session override (`store.setMode`, `js/state.js:678-681`); `store.mode` resolves it (`js/state.js:673-676`). There is no deck-level strictness property (the locked brief: "no per-deck toggle").
- **Practice mode (#24).** `#routeSelect` (`index.html:172-178`), filled from `availableRoutes(deck)` (`js/app.js:977-986`). Gating and reasons live in `routesForDeck` (`js/routes.js:87-99`); each unavailable family carries a `reason` (`js/routes.js:75-77`), **which nothing renders today** — a `<select>` cannot. When the active route is no longer offered, `renderPractice` silently switches to Speed Sprint (`js/app.js:980-982`).
- **Card sides (#41).** `#roleFrontSelect`/`#roleBackSelect` (`index.html:188-204`), filled from `roleOptionsFor(deck)` (`js/app.js:988-998`); `#btnRoleSwapModal` swaps them; `#sessionShowHints` masks hints.
- **Units.** `#unitList` (`index.html:220`), built in `renderUnits` (`js/app.js:1010-1080`), with All/None chips; `#btnStart` (`index.html:226`) shows `Start · N cards` and calls `startQuickResume()` (`js/app.js:851`).
- **Entry from Home.** The home deck grid (`.home-deck-card`, `renderHomeHub`, `js/app.js:542-577`) currently *starts a drill* on click: it switches deck and calls `startQuickResume()` (`js/app.js:566-573`). It does **not** open this surface. Mastery is computed as `store.unitMastery(d.cards)` and shown as "N% known" (`js/app.js:557-560`).

## Steps

1. **Lead with the deck.** A header block inside `#practiceModal`: deck name, language, card count and mastery (the value from `store.unitMastery`, the same figure #26 owns), then the controls. No deck select as the first row — the deck is the subject of the screen (the deck is still switchable, see open question 2).
2. **Mode cards replace `#routeSelect`.** Render one card per entry of `routesForDeck(deck)` (`js/routes.js:87-99`):
   - **Available:** a selectable card — mode label (`ROUTE_LABELS`) + a one-line description + a tag. The card carries `role="radio"` in a `role="radiogroup"`, so arrow keys move and Enter/Space selects; the selected card is visibly and programmatically marked (`aria-checked`).
   - **Unavailable:** a dimmed, non-selectable card for the family, showing its `reason` from `js/routes.js:75-77`. This is the surface #24 deferred: "say why the others are missing".
   - The two cloze routes share one reason (`CLOZE_REASON`), so render them as one unavailable family, not two rows.
3. **Descriptions and tags.** A small data map beside `ROUTE_LABELS` (`js/routes.js`) — `ROUTE_BLURBS` and a scored/exposure flag — so the surface and tests share one source. Proposed copy:

   | Mode | One line | Tag |
   |---|---|---|
   | Speed Sprint | "Type the answer; the card advances the moment it matches." | Scored |
   | Sentence Cloze | "One blank in a sentence; type the missing word." | Scored |
   | Grammar Gym | "The blank moves around the sentence each pass." | Scored |
   | Audio Flashcards | "Hands-free: the word is spoken and the loop runs itself." | Exposure — not scored |
   | Native Typing | "Type the deck's own script with your IME." | Scored |

   The scored/exposure tag reflects #25: Audio Flashcards banks no scored result (`js/routes.js:590-593`).
4. **One strictness control.** Keep `#modeSelect` as the only strictness control on the app (the global Settings control was removed by #30). Label it plainly (e.g. "Answer checking") and show, for the current deck, the level in force and what the deck's default is. Because #30 removed a per-deck property, the "deck default" is the level the deck's target system starts at (`standard`); the session override is the per-deck pref. See open question 1.
5. **Card sides and Units stay.** They are session setup, not deck facts; keep both below the mode and strictness choice, unchanged in behaviour. The dialog stays a single scrollable sheet (`class="sheet"`), so there is still one chooser.
6. **Entry from the home deck card.** Make the home deck card open this surface for that deck (criterion 5) rather than jumping straight into a drill; the hero keeps its quick-resume path. Confirm the exact affordance in open question 3.
7. **Keyboard and a11y.** The whole surface is reachable and operable by keyboard: mode radiogroup, the strictness select, role matrix, unit chips, Start. Keep the existing focus behaviour and `aria` wiring.
8. **Release version.** Bump `?v=N` in `index.html`, `js/app.js`, `sw.js` `CACHE_NAME` and the version-pin tests together (any asset change).

Visible change: the Practice Setup dialog is redesigned. Per `AGENTS.md`, it waits for Tope before the merge.

## Tests                (one per criterion)

- **One surface, no parallel chooser.** Source assertion: the app has a single practice chooser (`#practiceModal`), and `#routeSelect` is gone or is the only mode control. Guard that no second modal/picker is introduced.
- **Mode cards carry a description and a tag.** Unit test over `ROUTE_BLURBS`/the tag map: every available route has a non-empty description and a `scored | exposure` tag, and the Audio Flashcards tag is `exposure`.
- **Only valid modes appear; absent families are explained.** Unit test: the rendered available set equals `availableRoutes(deck)`; each unavailable family renders its `reason` (reuse `routesForDeck`); the two cloze routes render as one family.
- **One strictness control, deck default shown.** Test: the surface reflects `store.mode` and lists `modesForDeck(deck)`; and a source assertion that `#optDefaultStrictness` (removed by #30) does not return — one strictness control app-wide.
- **Reached from the home deck card; keyboard navigable.** Source assertion that the `.home-deck-card` click opens the practice surface for that deck (not only `startQuickResume`); plus a hand browser walkthrough of the keyboard path (no browser suite exists in the repo).
- Existing `routes.test.mjs` availability tests are unchanged; the version-pin tests assert the new `reflex-vN`.

## Constraints          (only those not in AGENTS.md)

- No new dependencies. No new gating logic — #24 owns `routesForDeck`; #28 only renders it. No change to matching or `modesForDeck`'s option list.
- Keep it one surface: the current `#practiceModal` is evolved, not duplicated (the card and the deck-first brief both forbid a parallel chooser).
- Design system: reuse the existing `sheet`/`field`/`chip`/`primary-button`/`home-deck-card` classes and `ui-themes` tokens; no raw colour values (`tests/theme.test.mjs` asserts app CSS consumes tokens).
- Mobile-first and touch-friendly: keep ≥44–48px targets (`tests/visual.test.mjs`), keyboard-first on desktop.

## Open questions

1. **What is the "deck default" strictness, now that #30 removed a per-deck property?** Proposal: show the deck's target system's starting level (`standard`) as the deck default, with the session override (the per-deck pref) beside it. A stored per-deck default would contradict the locked brief (`specs/typed-card-fields.md` §4, "no per-deck toggle"). Confirm the wording and that no deck-level control returns.
2. **Does the deck stay switchable inside this surface?** Today `#deckSelect` switches decks in place. Proposal: keep a compact deck switcher in the header, since the surface is now "about" a deck. Confirm, or drop it in favour of "change deck" going back to Home.
3. **Entry point.** Should clicking a home deck card open this surface (replacing today's direct quick-resume), or keep quick-resume and add a separate "Set up" affordance? Criterion 5 says "reached from the home deck card"; proposal is that the card opens the detail surface and the hero button keeps quick resume.
4. **Where do the descriptions/tags live?** Proposal: `js/routes.js` beside `ROUTE_LABELS`, so the surface and tests share one source. Confirm.
5. **Mastery source.** #26 owns the mastery value; #26 says it must be consistent across Home and this surface (owned by #28). Confirm this surface reads the same `store.unitMastery` figure and that #26 does not need to land first.
