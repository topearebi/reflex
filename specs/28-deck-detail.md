# #28: Deck detail: one surface for what you can do with this deck, and why

Status: draft (revised 2026-12-21) · Last verified against: 788a22a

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
- **No quick resume.** The home deck card opens this surface; stats persist per deck across sessions, so a separate resume path is not needed. The home hero's `#btnQuickResume` is dropped.
- **Mode descriptions and tags live in `js/routes.js`**, beside `ROUTE_LABELS`, so the surface and the tests share one source.
- **One mastery statistic per deck** — cards seen and percentage correct, across sessions. One figure, one calculation, shown the same everywhere. (This simplifies #26's two-track mastery/exposure model; see open question 4.)
- **Strictness is two levels** (see below): exact, or all acceptable forms.

## Strictness: two levels

Strictness is *how the answer may be entered*, and it collapses to two levels:

1. **Exact** — the answer exactly as written, in the language's own script (accents, tone marks, dakuten as stored).
2. **All forms** — accept every acceptable form of the answer: romanisation, plain Latin letters, tone numbers or tone marks, accents optional.

Today the grading model offers a per-system list that is already two levels for most systems (`standard` + `strict`, `js/normalizer.js:83-99`) but **three for pinyin** (`standard` tones required / `relaxed` tones optional / `strict`, `js/normalizer.js:85-90`). Presenting exactly two levels therefore needs the model to offer two — a matching change, not just a control change. See open question 1.

The control (the existing `#modeSelect`, the app's only strictness control since #30) shows the two levels for the current deck and, per the card, links to the deck's default. Because #30 removed a stored per-deck property, "deck default" can only mean the level the deck's target system starts at; confirm the default in open question 3.

## How it happens now

- **The surface.** `#practiceModal` (`index.html:147-229`), a `<dialog class="sheet">`, opened from the top-bar deck button `#btnPractice` (`index.html:26`) via `open(el.practice, () => this.renderPractice())` (`js/app.js:847`). It is a flat stack: Deck select, Answer checking, Practice mode, Card sides (role matrix), Units, Start.
- **Deck choice.** `#deckSelect` (`index.html:158`), filled in `renderPractice` (`js/app.js:968-970`) — to be removed (decision above).
- **Answer checking (#30).** `#modeSelect` (`index.html:162-165`), filled from `modesForDeck(deck)` (`js/app.js:972-976`) — the levels the deck's target *system* offers (`js/normalizer.js:83-104`). The choice is the per-deck session override (`store.setMode`, `js/state.js:678-681`); `store.mode` resolves it (`js/state.js:673-676`). No deck-level strictness property exists (the locked brief: "no per-deck toggle").
- **Practice mode (#24).** `#routeSelect` (`index.html:172-178`), filled from `availableRoutes(deck)` (`js/app.js:977-986`). Gating and reasons live in `routesForDeck` (`js/routes.js:87-99`); each unavailable family carries a `reason` (`js/routes.js:75-77`), **which nothing renders today** — a `<select>` cannot. When the active route is no longer offered, `renderPractice` silently switches to Speed Sprint (`js/app.js:980-982`).
- **Card sides (#41).** `#roleFrontSelect`/`#roleBackSelect` (`index.html:188-204`), filled from `roleOptionsFor(deck)` (`js/app.js:988-998`); `#btnRoleSwapModal` swaps them; `#sessionShowHints` masks hints.
- **Units.** `#unitList` (`index.html:220`), built in `renderUnits` (`js/app.js:1010-1080`), with All/None chips; `#btnStart` (`index.html:226`) shows `Start · N cards` and calls `startQuickResume()` (`js/app.js:851`).
- **Entry from Home.** The home deck grid (`.home-deck-card`, `renderHomeHub`, `js/app.js:542-577`) currently *starts a drill* on click: it switches deck and calls `startQuickResume()` (`js/app.js:566-573`). It does **not** open this surface. The hero `#btnQuickResume` (`js/app.js:533-536`) offers "Resume {mode}". Mastery is computed as `store.unitMastery(d.cards)` and shown as "N% known" (`js/app.js:557-560`).

## Steps

1. **Lead with the deck.** A header block inside `#practiceModal`: deck name, language, card count and mastery (the single figure, `store.unitMastery`), then the controls. No deck select (decision above).
2. **Mode cards replace `#routeSelect`.** Render one card per entry of `routesForDeck(deck)` (`js/routes.js:87-99`):
   - **Available:** a selectable card — mode label (`ROUTE_LABELS`) + a one-line description + a tag. The card carries `role="radio"` in a `role="radiogroup"`, so arrow keys move and Enter/Space selects; the selected card is marked (`aria-checked`).
   - **Unavailable:** a dimmed, non-selectable card for the family, showing its `reason` (`js/routes.js:75-77`) — the surface #24 deferred ("say why the others are missing"). The two cloze routes share one reason, so render them as one family.
3. **Descriptions and tags.** A small data map beside `ROUTE_LABELS` (`js/routes.js`) — `ROUTE_BLURBS` plus a scored/exposure flag — so the surface and tests share one source. Proposed copy:

   | Mode | One line | Tag |
   |---|---|---|
   | Speed Sprint | "Type the answer; the card advances the moment it matches." | Scored |
   | Sentence Cloze | "One blank in a sentence; type the missing word." | Scored |
   | Grammar Gym | "The blank moves around the sentence each pass." | Scored |
   | Audio Flashcards | "Hands-free: the word is spoken and the loop runs itself." | Exposure — not scored |
   | Native Typing | "Type the deck's own script with your IME." | Scored |

   The scored/exposure tag reflects #25: Audio Flashcards banks no scored result (`js/routes.js:590-593`).
4. **One strictness control, two levels.** Keep `#modeSelect` as the app's only strictness control and show the two levels (**Exact** / **All forms**). The model behind it must offer two levels (open question 1).
5. **Card sides and Units stay.** They are session setup, not deck facts; keep both below the mode and strictness choice, behaviour unchanged. The dialog stays a single scrollable sheet (`class="sheet"`), so there is still one chooser.
6. **Entry and quick resume.** The home deck card opens this surface for that deck (criterion 5) instead of jumping into a drill; drop the hero's quick-resume button (decision above). `#btnStart` still launches from this surface.
7. **Keyboard and a11y.** The whole surface is reachable and operable by keyboard: mode radiogroup, strictness control, role matrix, unit chips, Start.
8. **Release version.** Bump `?v=N` in `index.html`, `js/app.js`, `sw.js` `CACHE_NAME` and the version-pin tests together.

Visible change: the Practice Setup dialog is redesigned and the home hero loses its resume button. Per `AGENTS.md`, it waits for Tope before the merge.

## Tests                (one per criterion)

- **One surface, no parallel chooser.** Source assertion: a single practice chooser (`#practiceModal`), and `#routeSelect` is gone or is the only mode control; no second modal/picker is introduced.
- **Mode cards carry a description and a tag.** Unit test over `ROUTE_BLURBS`/the tag map: every available route has a non-empty description and a `scored | exposure` tag, and the Audio Flashcards tag is `exposure`.
- **Only valid modes appear; absent families are explained.** Unit test: the rendered available set equals `availableRoutes(deck)`; each unavailable family renders its `reason`; the two cloze routes render as one family.
- **One strictness control, two levels, default shown.** Test: the control reflects `store.mode`, lists exactly two levels, and a source assertion that no other strictness control exists (guards against `#optDefaultStrictness` returning).
- **Reached from the home deck card; keyboard navigable.** Source assertion that the `.home-deck-card` click opens the practice surface for that deck (not `startQuickResume`), and that the hero no longer offers quick resume; plus a hand browser walkthrough of the keyboard path (no browser suite exists).
- Existing `routes.test.mjs` availability tests are unchanged; the version-pin tests assert the new `reflex-vN`.

## Constraints          (only those not in AGENTS.md)

- No new dependencies. No new gating logic — #24 owns `routesForDeck`; #28 renders it.
- Keep it one surface: evolve `#practiceModal`, do not duplicate it.
- Design system: reuse the existing `sheet`/`field`/`chip`/`primary-button`/`home-deck-card` classes and `ui-themes` tokens; no raw colour values (`tests/theme.test.mjs`).
- Mobile-first and touch-friendly: ≥44–48px targets (`tests/visual.test.mjs`), keyboard-first on desktop.

## Open questions

1. **Where does the two-level strictness model land?** Presenting two levels needs `js/normalizer.js` to offer two (pinyin has three today), and it changes the locked grading matrix (`specs/typed-card-fields.md` §4). Proposal: a small prerequisite card ("answer checking: two levels, exact / all forms") before #28; #28 then renders whatever the model offers. Confirm, or fold it into #28.
2. **What does "All forms" accept?** Two readings: (a) only variant spellings of the target field (accents/tones optional, tone numbers or marks); or (b) also a *different* field's form — e.g. a Hanzi target also accepts its pinyin. (b) is the larger change. Confirm which.
3. **Which level is a deck's default?** Exact, or All forms? The card wants a "deck-default link"; #30 left no stored per-deck property, so this is the level the control starts at.
4. **#26 interaction.** "One mastery statistic" supersedes #26's two-track mastery/exposure model. Does #26 need re-scoping (and does #25's "audio is not scored" still stand as a scoring rule, separate from the display)?
5. **#27 interaction.** Dropping quick resume and changing the home card's click overlaps #27's Home restructure. Proposal: #28 makes the minimal entry change (card opens the surface, resume button removed) and #27 owns the full Home layout. Confirm.
