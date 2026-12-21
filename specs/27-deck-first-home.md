# #27: Deck-first Home — group decks by language or topic, show mastery and modes

Status: built 2026-12-21 (v24) · Last verified against: 35feb3b (main, v23)

Home is deck-first only in name: the library is a flat grid with no grouping, the
modes a deck can run are not legible, and the current deck is unmarked. This card
restructures Home only; the bolder identity is #16, which is blocked by this and
needs an approved mock.

## The card             (copied from the issue; never edited here — change the card, then recopy)

**Where:** `#homeHub`, `js/app.js` (`renderHomeHub`), `.home-deck-grid`

## Problem
Home is deck-first only in name. The library is a flat grid with no grouping by language or topic, and the modes a deck supports are not legible from it. The visitor arrives with "a language or topic I want to learn" but Home does not meet them there. Two smaller Home facts (folded from #21) are also missing: the current deck is not marked, and the hero says "Resume" for a deck with no attempts.

## Proposed fix
Restructure only; no new visual identity here (that is #16, blocked by this). Group the library by language or topic; each deck card shows mastery (the value owned by #26) and hints at the modes it supports (from #24). Mark the current deck and use Start versus Resume from the store's progress.

## Acceptance criteria
- [ ] Decks are grouped by language or topic
- [ ] Each card shows mastery (from #26) and the modes it supports
- [ ] The current deck is visibly and programmatically marked in the grid
- [ ] A never-drilled deck offers Start; a drilled one offers Resume; switching decks updates both without a reload
- [ ] Keyboard-first resume still works (Enter to start)
- [ ] First-run/empty, single-deck and many-deck states are handled

## Notes
Folds in #21. Structural only: #16 applies the bolder identity on top. Depends on #23, #24, #26. Source: the deck-first design brief (2026-12-20).

## Review (2026-12-21, spec agent)

Checked against `main` `35feb3b` (v23). The structure is small; the one live defect
the card exposes is the language source.

- **The language already exists, derived from the deck's speech field.** A built-in
  deck JSON has no top-level `lang`, but `normalizeDeckMeta` sets `meta.lang` from
  the speech field's `lang` (`js/state.js:409-410`): `zh-hsk1`/`zh-radicals` →
  `zh-Hans` → Chinese, `fr-top500`/`fr-verbs` → `fr` → French, `yo-core` → `yo` →
  Yoruba, `bilingual-cloze` → `en` → English. So `deck.lang` is populated and
  grouping has a source — **no data change is needed**. (An earlier draft of this
  spec read only the raw JSON, saw no `lang`, and wrongly claimed the cards showed
  "Mixed"; corrected 2026-12-21.)
- **The names already encode language and topic.** "Mandarin · HSK 1 vocabulary",
  "French · Top 500 words", "Yoruba · Core 50", "Bilingual Cloze Test Deck" — the
  `" · "` prefix is the language, the rest the topic. So the information exists;
  it just is not a field.
- **The grid is flat.** `renderHomeHub` loops `store.deckIds()` (`js/state.js:625-628`:
  built-ins then custom decks) into one `.home-deck-grid` (`js/app.js:556-588`),
  with `.home-deck-card` (`__name`, `__meta`, `__bar`). No group container, no
  current-deck mark.
- **The hero always resumes.** `#btnQuickResume` is set to `` `Resume ${routeLabel}` ``
  and unhidden (`js/app.js:547-550`); "Start" never appears. Progress is
  `state.progress`, keyed `"<deckId>::<cardId>"` (`js/state.js:727-728`), so "has
  this deck been drilled" is `Object.keys(progress).some(k => k.startsWith(deckId + "::"))`.
- **Modes are already derivable.** `routesForDeck(deck)` / `availableRoutes(deck)`
  (`js/routes.js:106-123`) with `ROUTE_LABELS`/`ROUTE_BLURBS` (`:26-39`) is exactly
  what #28 renders; a compact hint reuses it. (#26's `Store.exposureOf` is available
  too, but exposure is not part of this card's criteria.)
- **Marking updates without a reload.** `store.setDeck` dispatches `deck-changed`;
  the app re-renders Home (`js/app.js` `deck-changed` handler and `renderHomeHub`).
  So membership/progress changes already re-render; the work is to render the mark
  and the Start/Resume label on that pass.

## How it happens now

- **Home structure.** `#homeHub` (`index.html:53-83`) has a primary column (hero
  `#quickResumeHero`, intro, quick tiles `#btnKidMode`/`#btnNewDeckHome`) and a
  secondary column (`.home-hub__browse-header` with `#homeDecksTitle` and
  `#btnOpenPractice`, then `.home-deck-grid` `#homeDeckGrid`).
- **Render.** `renderHomeHub` (`js/app.js:533-590`): hero title/meta (`:539-546`),
  `#btnQuickResume` (`:547-550`), intro (`:553`), then one `.home-deck-card` per
  `deckIds()` (`:556-588`). A card click sets the deck and opens the #28 surface
  (`:580-585`); the hero keeps quick resume.
- **Language names.** `LANGS` (`js/app.js:21-27`, e.g. `zh` → Chinese, `fr` →
  French, `yo` → Yoruba) and `languageName` (`:32-37`), which returns `"Mixed"`
  for an empty code.
- **Deck meta.** `normalizeDeckMeta` (`js/state.js:389-408`) keeps `lang`,
  `answerLang`, `romanization`, `dir`; built-ins simply do not set `lang`.
- **Current deck.** `store.currentDeckId` (`js/state.js:652`); `store.setDeck`
  (`:660-666`) dispatches `deck-changed`.
- **Browser tests.** The #49 suite (`tests/browser/smoke.spec.mjs`, `npm run
  test:browser`) already smoke-checks Home's grid and the surface; it is the place
  to script the new Home wall (grouping, mark, Start/Resume).
- **Version pins.** v23 (`index.html:17,523`, `sw.js:9`, `js/app.js`, the two
  version-pin tests).

## Proposed design

1. **A language per deck — already derived.** Group on `deck.lang`, which
   `normalizeDeckMeta` fills from the deck's speech field (`js/state.js:409-410`);
   no JSON change. Custom decks carry the `lang` the editor sets. *(Open question 1.)*
2. **Grouped grid.** Replace the flat `.home-deck-grid` loop with group sections
   (`.home-deck-group` with a heading) under the browse header. Order groups by the
   `LANGS` order; decks with no language fall into a final "Other / mixed" group;
   within a group keep `deckIds()` order. *(Open question 2.)*
3. **A richer card.** Keep `.home-deck-card` and add: the mastery value (#26,
   unchanged), a compact **mode hint** built from `availableRoutes(deck)`
   (`ROUTE_LABELS` short), and a "Current" state. *(Open question 3.)*
4. **Mark the current deck.** `aria-current="true"` on the current deck's card plus
   a visible "Current" badge/class; refresh on `deck-changed` (already re-rendered).
5. **Start vs Resume.** A deck is *drilled* when `state.progress` has a
   `"<deckId>::"` key. The hero CTA is `Start {mode}` for a never-drilled deck and
   `Resume {mode}` otherwise; the current deck's card reflects the same. Switching
   decks updates the hero and the mark without a reload.
6. **States.** First-run/empty (no custom decks, fresh storage), single deck, and
   many decks each render sensibly; an empty group is not shown.
7. **Keyboard-first.** The existing Enter-to-start path stays (`js/app.js`
   `keydown` handler); group headings do not break tab order.
8. **Version bump** v23 → v24 (`index.html`, `js/app.js`, `sw.js`, the version-pin
   tests). Visible change: per `AGENTS.md` it **waits for Tope before the merge**.

## Tests                (one per criterion)

- **Grouped by language.** Unit/browser: the built-in decks render under their
  language headings (Chinese, French, Yoruba, English); a language with a single
  deck still gets a heading.
- **Mastery and modes on the card.** Unit: a card for a deck with progress shows the
  `unitMastery` percentage; the mode hint equals the short labels of
  `availableRoutes(deck)`.
- **Current deck marked.** Browser: the current deck's card has `aria-current="true"`
  and the visible mark; after switching decks the mark moves (no reload).
- **Start vs Resume.** Unit: never-drilled → `Start`; with progress → `Resume`;
  changing the deck flips the hero CTA.
- **Keyboard resume.** Browser: Enter with Home focused starts the current deck.
- **States.** Unit/browser: empty storage, a single deck, and many decks render
  without an empty group or a crash.
- **Browser suite (#49).** Extend `tests/browser/smoke.spec.mjs` with a Home-wall
  test (groups present, mark present, CTA label) so the walkthrough is scripted.
- Version-pin tests assert `reflex-v24`.

## Constraints          (only those not in AGENTS.md)

- No new dependencies. Structure only: no new palette/typography (that is #16,
  which awaits its own approved mock). Reuse `home-hub`/`home-deck-*`/`sheet`/`chip`
  classes and `ui-themes` tokens; no raw colours (`tests/theme.test.mjs`).
- Do not change the deck model beyond adding the `lang` field to the built-ins; do
  not touch matching, scoring or the drill.
- Keep the `.home-deck-card` click opening the #28 surface (a deck card is a way in,
  not a start). The hero keeps the quick-resume path.
- Touch targets ≥44–48px (`tests/visual.test.mjs`).

## Decisions (Tope, 2026-12-21)

The six open questions were answered with the recommended option. Record:
`docs/decisions/0003-deck-first-home.md`.

1. **Language source: the existing derived value.** Group on `deck.lang`, which
   `normalizeDeckMeta` fills from the speech field (`js/state.js:409-410`); no JSON
   change. (The earlier "declare `lang`" reading was corrected: the field is
   already populated and a declared value would be overridden.)
2. **Group by language**, ordered as `LANGS`, with an "Other / mixed" bucket last.
3. **Mode hint: compact text** of the available modes (`Speed Sprint · Audio +1`),
   the full list staying on the #28 surface.
4. **Drilled = any progress record** for the deck (exposure-only does not count).
5. **Current deck: `aria-current="true"` plus a "Current" badge.**
6. **Structure only** on the existing visual language; #16 layers identity later.

## Open questions

None.

## Open risk

Home is the first thing loaded, so a render error blanks the app (`#homeError` is
the only failure state). Keep the group/card construction defensive (a deck with no
cards or no language still renders), and cover it in the browser suite.
