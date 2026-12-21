# #52: The deck builder's Language select keeps a deck's own tag

Status: merged 2026-12-21 · Last verified against: 0e35872 (main, v28)

Editing a built-in deck shows a blank Language select. `normalizeDeckMeta`
derives `deck.lang` from the speech field's own lang (`zh-Hans` for the built-in
Mandarin deck), but the select lists the base `LANGS` codes (`zh`, `en`, …), so
the value matches no option. The select is rebuilt on open as `LANGS` plus the
deck's own tag, labelled through `languageName` (e.g. "Chinese (zh-Hans)").

## The card             (copied from the issue; never edited here — change the card, then recopy)

**Where:** `#authorView` → `#tabularDeckLang` (`js/app.js`,
`openTabularDeckBuilder`); the value comes from `deck.lang` (`js/state.js`,
`normalizeDeckMeta`)

### Problem

Editing a built-in deck shows a **blank Language select**. `normalizeDeckMeta`
derives `deck.lang` from the speech field's own lang (`js/state.js:410`): for the
built-in Mandarin deck the `hanzi` field carries `lang: "zh-Hans"`, so
`deck.lang` is `"zh-Hans"`. `#tabularDeckLang` lists the `LANGS` codes (`zh`,
`en`, …), so `el.tabularDeckLang.value = deckToEdit.lang || ""` matches no
option and the control renders empty.

Reproduced on branch `opencode/50-authoring-view` (v26), and identical in v25
(the line is unchanged, and the old `#newDeckModal` behaved the same), so it is
pre-existing. It shows up immediately now because the builder is reached from
the deck surface.

Impact today is cosmetic plus a data smell: the deck's own fields keep their
langs, so `normalizeDeckMeta` re-derives `meta.lang` (`"zh-Hans"`) and Home still
groups the deck under Chinese. But a save through the builder writes `lang: ""`
into the deck meta, and the control misrepresents the deck.

### Proposed fix

Seed the select with the deck's own value when it is not one of `LANGS`, or match
on the base code (`zh-Hans` → `zh`). Tope to choose: normalise to the base code,
or keep the exact language tag and show it as its own option.

### Acceptance criteria

- [ ] Editing a built-in deck shows its language in `#tabularDeckLang` (not blank) on a phone and on desktop
- [ ] Saving without touching Language does not change the deck's derived language or its Home grouping
- [ ] Regression test: a browser spec asserting `#tabularDeckLang` has a non-empty value when editing a built-in deck

### Notes

Found while building #50 (the full-screen authoring view). Screenshot:
`/tmp/opencode/shots/50-edit-deck-phone.png` (the Language select is empty under
"Deck Name: Mandarin · HSK 1 vocabulary").

### Verification

`npm run test:browser` with the new spec; a phone screenshot.

## How it happens now

- `LANGS` (`js/app.js:21`) is the fixed list of base codes + display names; the
  empty `""` entry is "Other / mixed".
- `bindTabularDeckBuilder` (`js/app.js:2154`) fills `#tabularDeckLang` once, at
  startup, with `new Option(label, code)` per `LANGS` entry.
- `openTabularDeckBuilder` (`js/app.js:1781`) sets
  `el.tabularDeckLang.value = deckToEdit.lang || ""`. For a built-in deck
  `deck.lang` is `"zh-Hans"` (from `normalizeDeckMeta`, `js/state.js:410`, which
  overrides `meta.lang` with the speech field's lang), which is not a `LANGS`
  code, so no option matches and the select renders blank.
- On save, `#deckFromEditor` (`js/app.js:2281`) reads
  `el.tabularDeckLang?.value || ""` into the deck's `lang`; blank therefore writes
  `lang: ""`.
- `languageName` (`js/app.js:54`) maps a tag to a display name by its base code
  and falls back to the tag itself.

**Nuance (#40 format 2).** `normalizeDeckMeta` overrides `meta.lang` from the
speech field whenever the speech field carries a lang (`js/state.js:409-410`), so
for a deck with typed fields the select is **advisory**: the saved `lang` is
re-derived. The select must still tell the truth (a blank control misrepresents
the deck, and for a deck whose speech field has no lang, or a legacy deck, the
select is the value that is actually kept).

## Decision: keep the exact tag, add it as its own option

Two options were on the card:

- **A — normalise to the base code** (`zh-Hans` → `zh`): the select matches an
  existing `LANGS` entry, so one line changes. But a save silently rewrites the
  deck's language tag from `zh-Hans` to `zh`, which is a data change (and it
  already writes it for decks where the tag is the kept value).
- **B — keep the exact tag, add it as its own option** (this build): the select
  is rebuilt on open as `LANGS` plus the deck's tag when it is missing, labelled
  `languageName(tag) (tag)` → "Chinese (zh-Hans)". The control never lies, and a
  save without touching it keeps the exact tag.

**Chosen: B.** It is the same size of change (one helper + the two open paths),
it never rewrites a tag the user did not choose, and it degrades well for tags
the app has never heard of (`languageName` falls back to the tag). A is a bigger
promise than the card asks for and loses information. **Tope can veto** in favour
of A.

## Steps

1. Add `#renderDeckLangOptions(currentLang = "")` to `App`: build the options
   from `LANGS`, and when `currentLang` is non-empty and not a `LANGS` code,
   insert one option `new Option(label, currentLang)` (label
   `languageName(currentLang) (currentLang)`, or just the tag when
   `languageName` returns it unchanged) right after its base-code entry, or last
   when there is no base entry.
2. In `openTabularDeckBuilder`, call it with `deckToEdit.lang` (editing) or `""`
   (new deck) before setting `.value`, so the select always contains the value
   it is about to show.
3. In `bindTabularDeckBuilder`, replace the one-off fill with the helper so the
   initial render is the same list.

## Tests                (one per criterion)

- **Not blank on open.** Browser: open the current built-in deck, Edit cards,
  and assert `#tabularDeckLang` has value `zh-Hans` and a non-empty selected
  label, on desktop and at a phone viewport. Unit/source: the helper rebuilds the
  options and `openTabularDeckBuilder` passes the deck's own lang.
- **Save keeps the language.** Browser: with no Language change, save and assert
  the saved deck (custom copy) still groups under Chinese / its derived lang is
  unchanged. Source: the helper keeps the exact tag rather than a base code.
- **Choosing another language still works.** Browser: `selectOption("fr")`
  changes the value; the `LANGS` options remain.
- **Version.** Source: the release number is v28 across app, worker and tests.

## Constraints          (only those not in AGENTS.md)

- No new dependencies. One small reviewable change.
- Reuse existing classes/tokens; no raw colours. Keep the 12px text floor.
- `#authorView` stays the only authoring surface.

## Open questions

None.

## Build (2026-12-21, branch `opencode/52-language-select`, v28)

`js/app.js`: a new `#renderDeckLangOptions` helper, called from
`openTabularDeckBuilder` (both paths) and `bindTabularDeckBuilder`, rebuilds
`#tabularDeckLang` as `LANGS` plus the deck's own tag when it is missing, labelled
through `languageName`. A source test in `tests/authoring.test.mjs` and a browser
spec in `tests/browser/authoring.spec.mjs` cover it. Version v27 → v28 plus a
CHANGELOG entry.
