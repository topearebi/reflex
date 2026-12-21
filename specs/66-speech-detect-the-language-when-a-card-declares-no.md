# #66: Speech: detect the language when a card declares none

Status: built · Last verified against: cbf6e52 (main, v38, 2026-12-21)

## The card

<!-- card:start -->
Copied from the card by `new-spec`. Do not edit here: change the card and run it again.

Labels: story, area/audio

Parent: #64 (epic) · Spec: `specs/tts.md`

**Story:** As a learner using a deck that does not name its language, I want the app to work out the language and speak it correctly, so that a custom deck is not read as English.

**Outcome:** When neither the card nor the deck declares a language, the app detects it from the spoken text's script and picks the right voice; a declared language is never overridden.

**Acceptance criteria**
- [ ] When no language is declared, the spoken language is detected from the spoken text's script: CJK → `zh`, kana → `ja`, hangul → `ko`, Cyrillic → `ru`, Greek → `el`, Arabic → `ar`, Hebrew → `he`, Devanagari → `hi`, Thai → `th`, Latin → the deck's language if any, else the current default.
- [ ] A declared language always wins; detection runs only when none is declared.
- [ ] Detection changes the language only, never the spoken text.
- [ ] Unit tests: a CJK string with no language → `zh`; a Cyrillic string → `ru`; a `fr` card whose text is CJK stays `fr`.
- [ ] No new dependencies; release version bumped.

**Out of scope:** voice selection and tag mapping (#65); pace (#67); the speak button (#68).

**Constraints:** on-device `speechSynthesis` only; the detector is a small script-range check, not a dependency; a declared language is authoritative.

**Context:** `js/audio.js` `_playSpeechSynthesis` (`:373-420`); the fallback chain is `card.lang || this.speechLang || card.answerLang || "en"`. `isCJK` already exists in `js/cloze.js:48`.

**Verification**
- Command: `npm test` and `npm run test:browser`.
- Test scope: visible effect in one area (`area/audio`).
- Required tests: one per criterion.
- Proof in the merge commit: one line per criterion.

**Dependencies:** Blocked by: none · Build order (epic #64): #65 first, then #66/#67/#68
<!-- card:end -->

An empty section means nothing beyond the card and AGENTS.md.

## How it happens now

- `js/audio.js` `_playSpeechSynthesis(card)` picks the spoken language with
  `const declared = card.lang || this.speechLang || card.answerLang || "en"` and
  passes it through `toSpokenLocale` (#65). The chain ends at the literal
  `"en"`, so when nothing declares a language a card is always read as English,
  whatever its script.
- `card.lang` comes from the deck's speech field (`js/state.js` `cardView`);
  `this.speechLang` is set from the deck by `js/app.js:218`/`:1143`
  (`setSpeechLang(deck.lang)`); `card.answerLang` is the graded field's language
  (`js/state.js:405`/`:419`). A custom deck that declares none leaves all three
  empty.
- `js/cloze.js:48` already exports `isCJK` (Hanzi, Kana, Hangul in one range).
  It is used for cloze/tokenisation, and it cannot tell kana, hangul and Han
  apart, so it alone cannot drive the per-script mapping the card asks for.
- Existing tests: `tests/audio.test.mjs` mocks `speak`/`cancel` and, since #65, a
  voice list; `tests/browser/audio.spec.mjs` stubs `speechSynthesis` and reads
  back the utterance.

## Steps

1. Add `detectLanguage(text, fallback = "en")` to `js/cloze.js`, beside `isCJK`:
   a small set of Unicode script ranges, tested in a fixed order so kana → `ja`
   and hangul → `ko` are checked before Han → `zh` (a Japanese string mixes
   kana and Han). Order: kana, hangul, Han, Cyrillic, Greek, Arabic, Hebrew,
   Devanagari, Thai; anything else (Latin, digits, punctuation) returns
   `fallback`.
2. In `js/audio.js` `_playSpeechSynthesis`, drop the hard `"en"` from the chain
   and run detection only when nothing declares a language:
   `const declared = card.lang || this.speechLang || card.answerLang || "";`
   `const locale = toSpokenLocale(declared || detectLanguage(text, "en"));`
   The spoken text (`card.speech` first) is unchanged.
3. Bump the release version v37 → v38 (`index.html`, `js/app.js`, `sw.js` and the
   version-pin tests) and add a `CHANGELOG.md` entry.

## Tests

- Criterion 1: `tests/audio.test.mjs` — `detectLanguage` maps each script (Han →
  `zh`, kana → `ja`, hangul → `ko`, Cyrillic → `ru`, Greek → `el`, Arabic → `ar`,
  Hebrew → `he`, Devanagari → `hi`, Thai → `th`), Latin → the fallback, and kana
  beats Han in a mixed string.
- Criterion 2: `tests/audio.test.mjs` — a card with no language and Cyrillic
  text speaks `ru`; a `fr` card whose text is CJK stays `fr`; `setSpeechLang("de")`
  beats detection.
- Criterion 3: `tests/audio.test.mjs` — the recorded utterance text is unchanged
  (`"привет"`), so detection changes the language only.
- Criterion 4: the same unit tests cover the CJK → `zh`, Cyrillic → `ru` and
  `fr`-wins cases the card names.
- Criterion 5: the version-pin tests (`tests/manage_library.test.mjs`,
  `tests/language_select.test.mjs`, `tests/authoring.test.mjs`,
  `tests/theme.test.mjs`, `tests/integration.test.mjs`) assert v38; `js/audio.js`
  imports only `js/cloze.js`, no new dependency.
- End-to-end: `tests/browser/audio.spec.mjs` builds an `AudioController` in the
  page with the stubbed `speechSynthesis` and asserts a language-less Cyrillic
  card speaks with `lang === "ru"`.

## Constraints

- On-device `window.speechSynthesis` only; detection is a pure function and adds
  no dependency. `js/audio.js` gains one import (`js/cloze.js`), which pulls in
  `js/normalizer.js`; both are already loaded by `js/app.js`.
- A declared language is authoritative: detection runs only when `card.lang`,
  `this.speechLang` and `card.answerLang` are all empty.
- Detection changes the language only, never the spoken text.

## Open questions

- The fallback for a script-less (Latin) string with no declared language stays
  the current default `"en"`. The card's wording ("Latin → the deck's language if
  any, else the current default") is satisfied by the chain: if the deck declared
  a language, detection is not reached. No open question.
