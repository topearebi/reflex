# #23: Decks declare what they can run; infer when the field is missing

Status: built · Last verified against: 0c43f67

## The card             (copied from the issue; never edited here — change the card, then recopy)

**Where:** `data/*.json`, `js/state.js` (`normalizeDeckMeta`), `js/normalizer.js`, `js/routes.js`

## Problem
A deck does not describe itself. The app guesses what a deck can do: script/native-ness from a language regex and a per-card scan (`isNativeTypingCompatible`, `js/routes.js:39`), and sentence/cloze ability by inspecting each card at runtime (`{{c1::}}`, space-delimited tokens, `isCloze`). Because decks are not self-describing, the mode chooser cannot be honest about what each deck can run. This is the root of the "nothing changed" complaint and of modes silently disappearing.

## Proposed fix
Give decks a declared capability descriptor and treat it as the source of truth:
- Content kind: terms (word/character prompts) or sentences (sentence/cloze prompts).
- Script: native (non-Latin or pinyin-checked) or romanised.
- Audio: available (universal, via speech).
- Default answer-checking strictness.

Normalise it in `normalizeDeckMeta` and expose it to `routesForDeck`. When a deck lacks the field (user decks, older imports), infer it with a fallback that reproduces today's behaviour exactly.

## Acceptance criteria
- [ ] Every built-in deck in `data/` declares its capability
- [ ] A deck with no declared capability infers the same result as today (unit test)
- [ ] `normalizeDeckMeta` carries the capability through for both built-in and custom decks
- [ ] No user-visible behaviour changes in this ticket (pure plumbing)

## Notes
Foundation for the mode gating and the deck-detail surface. Source: the deck-first design brief (2026-12-20).

## How it happens now

- **Deck meta** is built by `normalizeDeckMeta(raw)` (`js/state.js:225-233`): it returns `{ name, lang, answerLang, romanization, dir, defaultMode }` and nothing about capability. It runs for built-ins at `js/state.js:318` (`normalizeDeckMeta({ ...data, ...entry })`, where `data` includes `cards`) and for custom decks at `js/state.js:582` (`normalizeDeckMeta(meta)`, no cards).
- **Native-script eligibility** is inferred, not declared: `isNativeTypingCompatible(deck)` (`js/routes.js:39-46`) returns true when `romanization === "pinyin"`, or `lang` matches `/^(zh|ja|ko|ar|he|hi|th|ru|el|uk|fa|ur)/`, or any card has `script` or a CJK `answer`/`prompt`.
- **Mode list** comes from `modesForDeck(deck)` (`js/normalizer.js:20-32`): pinyin decks get standard/relaxed/strict, others standard/strict.
- **Route list** comes from `routesForDeck(deck)` (`js/routes.js:54-65`): it always offers Reflex, Sentence Cloze, Grammar Gym and Audio Flashcards, and adds Native Typing when `isNativeTypingCompatible`. Cloze routes are offered for every deck regardless of whether its cards are sentences.
- **Cloze detectability today** is per-card and runtime: `hasLegacyCloze(card.prompt) || card.isCloze` (`js/engine.js:129`; `js/app.js:1492` sets `isCloze` from a `{{` in the prompt when a deck is built in the editor).
- **Consumers of routes:** `js/app.js:964` fills the route chooser; `js/app.js:557` and `:850` fall back from Native Typing when a deck is not native-compatible. `modesForDeck` fills the mode chooser at `js/app.js:960`.
- **Declared today in `data/`:** none of the six manifest decks (`data/manifest.json`: zh-hsk1, zh-radicals, fr-top500, fr-verbs, bilingual-cloze, yo-core) carry a capability field. zh-hsk1 and zh-radicals are `romanization: "pinyin"` and `lang: "zh-CN"`; yo-core is `romanization: "yoruba-orthographic"`, `lang: "yo"`; bilingual-cloze prompts use `{{c1::…}}`.

## Steps

1. **Define the descriptor.** Add one deck field, `capabilities`, an object:
   ```
   "capabilities": {
     "content": "terms" | "sentences",
     "script": "native" | "romanised",
     "audio": true,
     "strictness": "standard" | "relaxed" | "strict"
   }
   ```
   `content` is about the prompt shape (terms = a word/character; sentences = a whole sentence or cloze), not about the mode. `audio` is always `true` today (speech is universal) but is stated so a deck can turn it off later.
2. **Carry a declared capability through.** `normalizeDeckMeta` (`js/state.js:225`) passes a declared `capabilities` object through unchanged (for built-in and custom decks alike) and stores nothing when none is declared. Nothing is cached, so the descriptor is always current.
3. **Infer when missing.** Add `deckCapabilities(deck)` (in `js/routes.js`, beside the existing inference) that returns the descriptor using `deck.capabilities` when present and otherwise infers, reproducing today exactly:
   - `script`: `"native"` when `isNativeTypingCompatible(deck)`, else `"romanised"`.
   - `content`: `"sentences"` when the deck already has cloze cards (`hasLegacyCloze(card.prompt) || card.isCloze`) or a sentences flag, else `"terms"`.
   - `audio`: `true`.
   - `strictness`: `deck.defaultMode || "standard"`.

   `deckCapabilities` is called at read time (`routesForDeck`, and later the choosers), so editing a deck's script or cards never leaves a stale descriptor.
4. **Expose to the choosers, unchanged.** `routesForDeck` reads `deckCapabilities(deck).script` in place of the direct `isNativeTypingCompatible(deck)` call, producing the same list as today. `modesForDeck` may read `.strictness` as its default but must keep today's list. Cloze routes stay offered for every deck (their content-kind gating is #24, not this ticket).
5. **Declare on built-ins.** Add the `capabilities` block to the six manifest decks: zh-hsk1, zh-radicals (`content: "terms"`, `script: "native"`, `strictness: "standard"`); fr-top500, fr-verbs, yo-core (`content: "terms"`, `script: "romanised"`, `strictness: "standard"`); bilingual-cloze (`content: "sentences"`, `script: "romanised"`, `strictness: "standard"`).
6. **No behaviour change.** Nothing in the UI reads `content` or `audio` yet; the capability is plumbing for #24/#26/#28.

## Tests                (one per criterion)

- **Every built-in deck declares its capability:** a test loads `data/manifest.json`, loads each deck file, and asserts each has a complete `capabilities` object with valid values.
- **No declared capability infers as today:** a test calls `routesForDeck(deck)` and `deckCapabilities(deck)` on the plain objects the existing tests use (e.g. `{ lang: "fr", name: "French Top 500" }`, `{ lang: "zh", romanization: "pinyin" }`, `{ cards: [{ script: "漢字" }] }`) and asserts the route list and script kind match the current `isNativeTypingCompatible` results.
- **Carried for built-in and custom decks:** a test builds a `Store`, creates a custom deck with no capability and one with a declared capability, and asserts `getDeck(id).capabilities` is present on both.
- **No user-visible change:** the existing `routes.test.mjs` E2/E3 expectations still pass unchanged (same labels, same route count per deck).

## Constraints          (only those not in AGENTS.md)

- No new dependencies. No change to the card schema in `data/` beyond the new deck-level field. Cloze parsing and matching logic are untouched.

## Open questions

1. **Field shape:** one nested `capabilities` object (proposed) versus flat fields (`contentKind`, `scriptKind`, …). Nested keeps one key and is easy to extend.
2. **Content inference for term decks that also hold cloze cards:** today no deck mixes them; the proposed rule is "sentences if any card is cloze". Confirm that is the intended rule before #24 relies on it.
3. **Test fixtures:** should the `data/test-*.json` fixtures also declare a capability, or stay undeclared to keep exercising the inference path? Proposed: leave them undeclared, so the inference stays covered.

## Follow-ups

- `js/app.js:557` and `js/app.js:850` still call `isNativeTypingCompatible(deck)` directly to fall back from Native Typing. They agree with the declared capability for every current deck, but #24 (mode gating) should route them through `deckCapabilities` so there is one source of truth.

