# #43: Card model v2 slice 4 — modes from systems

Status: built · Last verified against: (pending merge)

Approved as recommended: gate Native Typing on the `writing`-role field's system; audio universal via speech synthesis; drop the `capabilities` descriptor; the five non-Latin systems are `native`.

## As built

- `js/normalizer.js`: `SYSTEMS` gained `input: "native"` on `han`/`kana`/`zhuyin`/`arabic-vocalised`/`hebrew-vocalised`, and `isNativeInput(system)`.
- `js/routes.js`: `isNativeTypingCompatible` deleted; `deckCapabilities` derives `content` (`deckHasCloze`), `script` (`deckNeedsNativeInput`), `audio: true` and `strictness` from `fields`; `routesForDeck` unchanged in shape. `deckNeedsNativeInput` tests the `writing`-role fields, falling back to the prompt/target fields when a deck has no writing field.
- `js/state.js`: `normalizeDeckMeta` no longer carries a declared `capabilities` descriptor.
- Built-in parity confirmed in Playwright: zh-hsk1/zh-radicals -> Sprint, Audio, Native Typing; fr-top500/fr-verbs/yo-core -> Sprint, Audio; bilingual-cloze -> Sprint, Sentence Cloze, Grammar Gym, Audio. No console errors.
- Behaviour change (intended by the brief): a **fieldless** deck (pre-slice-3 data) no longer infers a native script from its language/values, so it does not offer Native Typing. New decks and all built-ins declare their systems. The cloze-markup value scan stays, so an old cloze deck still offers the cloze modes.

## Findings

- `applyLanguage` in `js/app.js` still reads `deck.romanization === "pinyin"` for the input language; it is a legacy-only fallback now that `normalizeDeckMeta` fills `answerLang` from the target field.
- `AUDIO_REASON` in `js/routes.js` is unreachable while audio is universal; kept for a future per-deck audio-off.

## The card             (copied from the issue by hand; never edit the copy here — change the card, then recopy)

Parent: #38 (epic) · Spec: `specs/typed-card-fields.md` (the locked brief) plus a per-card spec written on pickup
Ships with: follows slice 3 (#42, merged `1a6b2cb`, v14); the last model slice before the Cloudflare platform phase.

**Story:** As a learner, I want the modes offered for a deck to follow the deck's declared fields and systems, so the chooser is honest without the engine guessing from a language code, and a deck with a native script, a sentence field or a Latin script gets exactly the modes it can run.

**Outcome:** Mode gating and input compatibility come from the deck's `fields` and their `system`s. `isNativeTypingCompatible` and its language regexes are removed; the #23 `capabilities` descriptor is no longer read. The offered routes match today's behaviour for every built-in deck.

**Acceptance criteria**
- [ ] Each system in the registry carries an input capability (`direct` on a Latin keyboard vs `native` needing a composition/layout); `pinyin`, `plain`, `latin-diacritic`, `ipa`, `sentence`, `audio` are direct; `han`, `kana`, `zhuyin`, `arabic-vocalised`, `hebrew-vocalised` are native.
- [ ] `isNativeTypingCompatible` and every language regex are deleted; no code reads `deck.lang` or `deck.romanization` to decide a route or input.
- [ ] `deckCapabilities(deck)` derives `content` (a `sentence` field → sentences), `script` (native when a `writing`-role field's system is native, else the prompt/target system), `audio` and `strictness` from `fields`; the declared `capabilities` descriptor is dropped.
- [ ] `routesForDeck(deck)` offers Speed Sprint always, the two cloze modes when a `sentence` field exists, Audio Flashcards when audio is available, and Native Typing when a native-input field exists; unavailable families keep a reason.
- [ ] The six built-in decks keep exactly the modes they offer today (zh-hsk1/zh-radicals: Sprint, Audio, Native Typing; fr-top500/fr-verbs/yo-core: Sprint, Audio; bilingual-cloze: Sprint, the two cloze modes, Audio).
- [ ] The `deckCapabilities(...).script` fallback in `js/app.js` (leaving Native Typing for a non-native deck) still works through the derived capability.
- [ ] Tests that encoded the language inference (`routes.test.mjs` E2/E3/E5, G1/G2/G3) are rewritten against field/system decks; `npm test` and `npm run lint` pass.

**Out of scope:** the Cloudflare host and media fields (slices 5–7); the deck-detail surface (#28) that renders the reasons; the progress/exposure model (#26); a new per-deck audio-off control beyond what the fields imply.
**Constraints:** no new dependencies; build-free; no new user-visible surface beyond the mode list; card `id`s and progress keys unchanged; matching unchanged.
**Decisions already made:** rework Reflex in place; the role enum and system registry are locked by spike #39 (`specs/typed-card-fields.md` §2); #23 and #24 are subsumed by the typed-field model.
**Context:** brief §2 (roles) and §7 (#24 reframed); current gating in `js/routes.js:39-112`; registry in `js/normalizer.js:45-57`.

**Verification**
- Command: `npm test`
- Test scope: the mode list changes for a deck whose systems differ → unit/route tests plus a Playwright pass of the Practice chooser on a native deck, a sentences deck and a Latin deck.
- Required tests: one per criterion.
- Proof in the merge commit: one line per criterion.

**Risk and rollback:** the offered modes could change for a deck the model reads differently; no user data is at stake (unreleased). Revert the merge commit to undo. Visible change to the live app, so it waits for Tope before the merge.

**Dependencies:** Blocked by: none (#42 merged) · Blocks: nothing

**Definition of Done:** see `wiki/products/product-board.md` (Definitions) in the ops hub.

**Audit log**
- 2026-12-20: OpenCode (deepseek-v4.1-flash) filed this slice from the locked brief; spec to be written on pickup.

## How it happens now

- **Input compatibility is a language guess.** `isNativeTypingCompatible(deck)` (`js/routes.js:39-46`) returns true when `deck.romanization === "pinyin"`, or `deck.lang` matches `/^(zh|ja|ko|ar|he|hi|th|ru|el|uk|fa|ur)/`, or any card has a `script` or a CJK `answer`/`prompt`. This is the last place the engine reads `deck.lang` to decide structure.
- **Capability is declared or inferred.** `deckCapabilities(deck)` (`js/routes.js:62-75`) prefers a declared `capabilities` descriptor (#23), else infers `content` from cloze markup, `script` from `isNativeTypingCompatible`, `audio` (default true) and `strictness` from `deck.defaultMode`.
- **Routes come from the capability.** `routesForDeck(deck)` (`js/routes.js:95-107`) offers Speed Sprint always, the two cloze modes when `content === sentences`, Audio Flashcards when `audio`, and Native Typing when `script === native`; each unavailable family carries a reason.
- **The systems already drive grading.** `SYSTEMS` (`js/normalizer.js:45-57`) names each system's tolerant key and marks; `targetSystemFor`/`modesForDeck` resolve the target field's system. The registry has no input property today.
- **Built-ins dropped their declarations.** Slice 1 removed `capabilities` from the six built-in decks, so `deckCapabilities` infers them live from `lang`/`romanization`; every built-in still gets the right modes by that inference.

## Design

### 1. Input capability on the registry (`js/normalizer.js`)

Add `input: "native"` to `han`, `kana`, `zhuyin`, `arabic-vocalised`, `hebrew-vocalised`; every other system is `direct` (the default when omitted). Export `isNativeInput(system)`.

`native` means the learner types the deck's own script with an OS composition buffer or a non-Latin layout, so prefix-free auto-advance must be off (the Native Typing route). `direct` means a Latin keyboard types it (plain, `latin-diacritic`, `pinyin`, `ipa`, `sentence`, `audio`).

### 2. Capability from fields (`js/routes.js`)

```js
export function deckCapabilities(deck) {
  const fields = Array.isArray(deck?.fields) ? deck.fields : [];
  const content = fields.some((f) => f.system === "sentence") ? DeckContent.SENTENCES : DeckContent.TERMS;
  const script = deckNeedsNativeInput(deck) ? DeckScript.NATIVE : DeckScript.ROMANISED;
  return { content, script, audio: true, strictness: effectiveMode(deck?.defaultMode || Modes.STANDARD, deck) };
}
```

`deckNeedsNativeInput(deck)` is true when a `writing`-role field has a native-input system; if the deck has no `writing` field, it falls back to the prompt/target fields' systems. Native Typing types the deck's script side (`routes.js` `mountCard` uses `card.script`), so the writing field is the field to test — this keeps zh-hsk1 (writing `hanzi`/`han`) offering Native Typing even though its drill target is pinyin.

The declared `capabilities` descriptor is no longer read. `deckHasCloze` keeps the `sentence`-field test plus a values scan for old decks whose cloze markup predates the field model.

### 3. Routes from the capability (`js/routes.js`)

`routesForDeck` is unchanged in shape: Speed Sprint always; Sentence Cloze and Grammar Gym when `content === sentences`; Audio Flashcards when `audio`; Native Typing when `script === native`. The reason strings stay (the Native and cloze reasons are reworded to speak of the deck's fields). `isNativeTypingCompatible` is deleted; `deckCapabilities` and `deckHasCloze` are the only callers of the old inference.

### 4. The app

`js/app.js` already leaves Native Typing through `deckCapabilities(...).script` (`:559`, `:852`); no change. No code reads `deck.lang`/`deck.romanization` for a route after this slice (`applyLanguage` still reads `deck.lang` for fonts/RTL, which the brief allows).

## Steps

1. **Registry (`js/normalizer.js`).** Add `input` to the native systems and `isNativeInput`; leave the rest direct.
2. **Gating (`js/routes.js`).** Delete `isNativeTypingCompatible`; derive `deckCapabilities` from fields; keep `routesForDeck`'s shape and reasons.
3. **Tests (`tests/routes.test.mjs`, others).** Replace E2 (drop it), E3/E5/G1/G2/G3 with field/system decks; assert the built-in mode lists; keep the route-controller tests.
4. **Docs.** `specs/typed-card-fields.md` §7 already says #24 is reframed; note the slice in `CHANGELOG.md` and the hub.

## Tests                (one per criterion)

- **Registry input:** `isNativeInput` true for han/kana/zhuyin/arabic-vocalised/hebrew-vocalised, false for plain/latin-diacritic/pinyin/ipa/sentence/audio.
- **No language inference:** `grep`-style assertion that `js/routes.js` no longer names `isNativeTypingCompatible` or reads `deck.lang`; `app.js` still does not name the legacy function.
- **Capability from fields:** a fields deck yields content/script/audio/strictness from its systems; a declared `capabilities` object is ignored.
- **Routes from systems:** a native-writing deck offers Native Typing; a Latin-writing deck does not; a `sentence`-field deck offers the cloze modes; every unavailable family carries a reason.
- **Built-in parity:** load each `data/*.json` and assert its available route list matches the expected set (zh decks: Sprint+Audio+Native; Latin decks: Sprint+Audio; bilingual-cloze: Sprint+2 cloze+Audio).
- **App fallback:** `deckCapabilities(deck).script` drives the leave-Native-Typing path (unit test mirroring `app.js`).

## Constraints          (only those not in AGENTS.md)

- No new dependencies. Build-free. Matching unchanged. No new visible surface beyond the mode list. `data/test-*.json` fixtures stay legacy (dataset tests).

## Open questions

1. **Native Typing gate.** Gate on the `writing`-role field's system (recommended: preserves zh-hsk1's Native Typing, since the route types the script side) versus the literal target field's system (would drop Native Typing for zh-hsk1, whose target is pinyin). Recommendation: the writing field.
2. **Audio.** Make audio universal via speech synthesis (recommended) versus keep a per-deck audio-off. #23's `capabilities.audio` is dropped either way; the global mute preference stays.
3. **`capabilities` descriptor.** Drop it entirely (recommended; #23 is subsumed) versus keep a tolerant read for stray decks.
4. **Native-input set.** `han`/`kana`/`zhuyin`/`arabic-vocalised`/`hebrew-vocalised` (recommended). `pinyin` is Latin-typed, so it is direct; confirm no deck needs Native Typing for a pinyin-only target.
