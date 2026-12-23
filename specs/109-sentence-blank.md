# #109: A sentence card is a fill-in-the-blank inside Drill

Status: **built on `opencode/109-sentence-blank`** (v48 → v49); independent review APPROVE; awaiting Tope's test and merge · Last verified against: repo branch `937110c` (base `main` c3fa40a, v48)
Epic #99, story B. Decisions: `docs/decisions/0010-modes-drill-and-review.md` (card shape, not mode); #56 (the blank is an author-validated target).

## The card             (from the issue; never edited here — change the card, then recopy)

**Story:** As a learner, I want a sentence card to become a fill-in-the-blank
inside Drill, so that I do not get a separate "Cloze" mode that behaves
identically.

**Outcome:** A card's shape selects Drill's render **per card**: a sentence card
with an author-validated target renders as a **fill-in-the-blank**; a word card
renders as **direct recall** — even inside the same deck. The blank is the
**author-validated** target, never a runtime-chosen token.

**Acceptance criteria**
- [ ] Given a deck that declares a `sentence` field, then Drill renders a **sentence card** as a fill-in-the-blank.
- [ ] Given a word-only card in that same deck, then it renders as direct recall (no blank) and still grades and advances.
- [ ] Given Drill on a sentence deck, then a **Blank** option shows the choices **Deck's word** (default) and **Least practised**; "Least practised" selects among the author-validated blanks, never a runtime-chosen token.
- [ ] Given a sentence card with no author-validated target, then it renders as direct recall (no invented blank) rather than crashing or being skipped.
- [ ] Given a word-only deck, then Drill offers no blank option.
- [ ] A browser spec renders a sentence card **and** a word-only card in one mixed-deck session, grades both, and shows the blank option only on a sentence deck.
- [ ] Given the six built-in decks, then each maps to the expected Drill render (word vs sentence) — completing Test Matrix 1.

**Out of scope:** renaming the modes or removing old strings (#108); the token-ledger weighting (#56); capability reasons (#104); the faces and hint (#100).
**Constraints:** no new dependencies; reuse `MODES`/`routesForDeck`, `#recallRoute`/`#syncRecallRoute` and the engine's grading/card-skip.
**Decisions already made:** Tope, 2026-12-23 — a sentence card is Drill's fill-in-the-blank; the blank is the author-validated target (ADR `0010`; #56).

## How it happens now    (files and lines, checked in the code at c3fa40a)

- `js/engine.js:132-144` `#prepareCard` — when `hasLegacyCloze(card.prompt) || card.isCloze`, it calls `generateCloze(card, { ledger })` and prepends the target to `card.answers`. It runs for **any** card the prompt field marks `sentence`, not only one with a validated target.
- `js/cloze.js:210-295` `generateCloze` — picks a target from (1) a legacy `{{c1::}}` mark, (2) `options.targetIndex`, (3) `options.target`, (4) the ledger over **every** targetable token, (5) a card-answer match, then (6) **falls back to the first targetable token** (an invented blank).
- `js/state.js:372` `cardView` — sets `isCloze` when the prompt field's system is `sentence` **or** the prompt has `{{c...::` markup.
- `js/app.js:1015-1049` — the render path shows a blank when `card.cloze` is present, else the prompt text; a word card (no `card.cloze`) already renders as direct recall.
- `js/app.js:642-651` `#drillRoute` — returns `strict-production` for a composing field else `reflex`; it does **not** consider a sentence deck, so #108 left the two cloze routes without a control (the interim gap).
- `js/routes.js:62-81` `MODES` — Drill carries `optionLabel: null`, `options: []`; the blank choices (`Deck's word` / `Least practised` → `contextual-cloze` / `variable-cloze`) were dropped by #108.
- `js/app.js:1493-1584` `renderModeCards` — renders a mode's option chips only when `mode.optionLabel` is set and `mode.options.length`.

## Steps

1. **`js/cloze.js` — validated-only target selection.** Add `options.validatedOnly`. When set, the target is chosen only among **author-validated** tokens: a legacy `{{c1::}}` mark, `options.target`/`options.targetIndex`, or a token equal to the card's answer (case-insensitive). The ledger path (`options.strategy === "least"`) picks the least-drilled token **among those valid candidates**. With no validated token, return `null` (the caller falls back to direct recall). The default (no `validatedOnly`) keeps today's behaviour, including the first-targetable-token fallback, so #54's cloze tests are unchanged.
   - Expose `validatedTargetToken(card, options)` (a thin helper) if the app needs it, but the engine can call `generateCloze` directly.
2. **`js/engine.js` — the card's shape decides the render.** In `#prepareCard`, generate the cloze with `{ ledger, validatedOnly: true, strategy: this.blankStrategy }`; set `card.cloze` only when a validated target exists, so a sentence card with none stays direct recall and is never skipped. Adding `blankStrategy` (default `"word"`) and `setBlankStrategy(strategy)` (re-prepares the current card) keeps the mechanic per-session and unpersisted (#112).
3. **`js/routes.js` — the blank option under Drill.** Give the `drill` mode `optionLabel: "Blank"` and `options: [{ Deck's word → contextual-cloze }, { Least practised → variable-cloze }]`. It is the mode's variant, rendered only where §4 allows.
4. **`js/app.js` — offer the blank option only on a sentence deck; pick the route.** In `renderModeCards`, compute `sentenceDeck = deckCapabilities(deck).content === SENTENCES`; show Drill's option chips only when `sentenceDeck` (else the bare mode radio). The chips set an in-memory `blankStrategy` (`"word"`/`"least"`) and `engine.setBlankStrategy(...)`; the **session route stays the field-driven Drill route** (`#drillRoute` = `reflex`/`strict-production`), so a word card in a mixed deck keeps its direct-recall chrome (the answer row is never suppressed by a cloze route). A chip's radio checks only while Drill is the active mode, and choosing a chip while another mode is active switches back to `#drillRoute()`.
5. **Spec + `CHANGELOG.md` + the version number** if an asset changes; the `#99` spec's Build section records that #109 is built.

## Tests                (one per criterion)

- **A (sentence → blank).** Unit: a `sentence`-field card with a validated target yields `card.cloze` with `isTarget` on the target token, and `card.answers[0]` equals it. (`engine` + `generateCloze`.)
- **B (word-only card in the same deck → direct recall, grades).** Unit: a mixed deck — the sentence card gets `card.cloze`, the word-only card has no `card.cloze`; the engine's `input()` still advances on the word card's answer.
- **C (Blank option, validated only).** Unit: `MODES[0].optionLabel === "Blank"` with `Deck's word`/`Least practised` → the two cloze routes; "Least practised" with a ledger over a card whose sentence has one validated mark and other targetable tokens returns the **mark**, not a random token.
- **D (no validated target → direct recall).** Unit: a `sentence`-field card whose answer is not a token gets no `card.cloze` and is not skipped.
- **E (word-only deck → no blank option).** Unit: the word deck is `TERMS` and the engine prepares no blank; the browser spec checks the Drill card carries no `.mode-opt` chips.
- **F (browser, mixed deck).** `tests/browser/` — a fixture deck with a sentence card and a word-only card: Drill renders the first as a `.cloze-sentence` with a blank input and the second as plain text; both grade and advance; the Blank chips appear on the sentence deck and not on a word deck.
- **G (six built-ins map).** Unit: `bilingual-cloze` → `SENTENCES`; the other five → `TERMS`; assert each deck's Drill render (word vs sentence) completes Test Matrix 1.

## Constraints          (only those not in AGENTS.md)

- No new dependencies; reuse `MODES`/`routesForDeck`, the engine's grading and card-skip. No raw colours; 12px floor (no visual change beyond the two chips, which #108 already styled).
- The practice route stays unpersisted (#112); `blankStrategy` lives in memory.
- No built-in deck is mutated by the blank choice (decision `0006`).

## Open questions

- The `{{c1::}}` speech defect on the built-in `bilingual-cloze` is **#107**, not this card.
- The Drills blank chips name the two cloze **routes** (`contextual-cloze`/`variable-cloze`) for the checked state, but the session route stays field-driven; if #100/#104 later need the route itself to move, that coupling is theirs.
