# #24: Only offer modes a deck can run, and say why the others are missing

Status: draft · Last verified against: b166e7a

## The card             (copied from the issue; never edited here — change the card, then recopy)

**Where:** `js/routes.js` (`routesForDeck`), `js/app.js` (`renderPractice`), Practice Setup `#routeSelect`

## Problem
`routesForDeck` (`js/routes.js:54`) offers Sentence Cloze, Grammar Gym and Audio Flashcards to every deck, and only ever hides one mode, Native Typing, which it hides silently. On a word deck the cloze routes change nothing (one token, blanked whole), so choosing a mode does not change the exercise and nothing explains why. On a French or Yorùbá deck Native Typing vanishes from the list with no reason, which reads as a bug.

## Proposed fix
Make `routesForDeck` capability-driven (from the deck capability descriptor): return only the modes the deck can run, plus a short reason for each unavailable family. This ticket owns the logic and lands it in the current Practice Setup `#routeSelect`; #28 evolves that same surface into the deck-detail view rather than adding a parallel one, so the gating stays in place.

## Acceptance criteria
- [ ] A terms deck offers Speed Sprint and Audio Flashcards, plus Native Typing only when the script is native or pinyin-checked
- [ ] A sentences deck additionally offers Sentence Cloze and Grammar Gym
- [ ] An unavailable family returns a reason, not just absence
- [ ] The practice surface shows only valid modes and no silent no-op
- [ ] No route can be selected that the deck cannot render; route tests updated

## Notes
Depends on #23. The reason string is consumed by #28, which evolves this surface. Source: the deck-first design brief (2026-12-20).

## How it happens now

- `routesForDeck(deck)` (`js/routes.js:87`) returns Speed Sprint, Sentence Cloze, Grammar Gym and Audio Flashcards for every deck, and adds Native Typing only when `deckCapabilities(deck).script === "native"` (#23). It never removes the cloze routes and carries no reason when a mode is absent.
- The Practice Setup chooser `#routeSelect` (`index.html:171`) is repopulated in `renderPractice` (`js/app.js:963-972`): it lists exactly what `routesForDeck` returns, and if the active route is not in that list it silently switches to Speed Sprint. The static `<option>` list in `index.html:172-176` is replaced on open.
- The chooser opens from Practice Setup (`#practiceModal`, `index.html:146`, opened by `#btnPractice`, `index.html:26`).
- `isNativeTypingCompatible` (the pre-#23 inference) is still called directly at `js/app.js:557` and `js/app.js:850`; #23 left these as a follow-up, and #24 removes the second source of truth.
- Tests that encode today's list: `tests/routes.test.mjs` E2/E3 (French = 4 routes, Chinese = 5), and #23's G1 (route list parity with `isNativeTypingCompatible`).

## Steps

1. **Gate by capability.** `routesForDeck(deck)` decides availability from `deckCapabilities(deck)`:

   | Route | Available when |
   |---|---|
   | Speed Sprint (`REFLEX`) | always |
   | Audio Flashcards (`SENSORY_FLASH`) | `audio: true` (always today; the flag exists so a deck could turn it off later) |
   | Sentence Cloze (`CONTEXT_CLOZE`), Grammar Gym (`VARIABLE_CLOZE`) | `content === "sentences"` |
   | Native Typing (`STRICT_PRODUCTION`) | `script === "native"` |

2. **Return shape.** Each entry grows to `{ value, label, available, reason? }`, with `reason` set on the unavailable ones (see open question 1 for the alternative). A family is unavailable as a whole: the two cloze routes share one reason, Native Typing has its own.
3. **Reasons (copy).** One sentence per unavailable family, plain text:
   - Cloze family, terms deck: `"This deck holds single words, so there is no sentence to blank."`
   - Native Typing, romanised deck: `"This deck is written in letters any keyboard can type, so native composition adds nothing."`
   The string is data for the surface; #28 renders it. #24 does not add a new panel.
4. **Practice surface.** `renderPractice` (`js/app.js:963-972`) lists only the `available` routes; keep the existing guard that falls back to Speed Sprint when the active route is no longer offered. No unavailable option is shown, so there is no silent no-op.
5. **One source of truth.** Replace `isNativeTypingCompatible(deck)` at `js/app.js:557` and `:850` with `deckCapabilities(deck).script === "native"`, so the route gating and the fallback agree.
6. **Update the tests** that encode the old list (E3) and add the new cases.

Visible change: the chooser shows fewer, correct modes and undeclared decks keep working. Per `AGENTS.md`, a visible app change waits for Tope before the merge.

## Tests                (one per criterion)

- **Terms deck offers Speed Sprint, Audio Flashcards, and Native Typing only when native.** Test: `{ lang: "fr", cards: [{prompt:"un",answer:"one"}] }` (terms, romanised) → `available` is exactly `[REFLEX, SENSORY_FLASH]`; `{ lang: "zh", romanization: "pinyin" }` (terms, native) → `[REFLEX, SENSORY_FLASH, STRICT_PRODUCTION]`.
- **Sentences deck additionally offers Sentence Cloze and Grammar Gym.** Test: a deck with a `{{c1::…}}` card (sentences, romanised) → `[REFLEX, CONTEXT_CLOZE, VARIABLE_CLOZE, SENSORY_FLASH]`.
- **An unavailable family returns a reason.** Test: for the terms and romanised decks, assert every `available: false` entry has a non-empty `reason`, and that the two cloze routes share the same reason.
- **Surface shows only valid modes, no silent no-op.** Test: a `renderPractice` check that only available routes are added to `#routeSelect` (jsdom-free: assert against the gating list; keep the browser walkthrough for the visual proof).
- **No unrenderable route can be selected.** Test: the existing fallback still switches to Speed Sprint when a deck change leaves the active route unavailable (extend E4).
- Existing E2 (labels) unchanged; E3 updated to the new availability.

## Constraints          (only those not in AGENTS.md)

- No new dependencies. Reason strings are plain text and live in `js/routes.js`. The route labels (`ROUTE_LABELS`) are unchanged.

## Open questions

1. **Return shape:** each entry carries `available`/`reason` (proposed: one source of truth, and an unavailable family still has a `label` and `value`), versus `routesForDeck` returning only available routes with reasons in a separate list. Proposed is the single list.
2. **Which callers must change:** only `js/app.js` and the route tests call `routesForDeck`; confirm nothing else (e.g. a future #28 view) relies on the old shape before changing it.
3. **Fallback messaging:** when a deck change hides the active route, #24 switches silently to Speed Sprint. Saying so on screen belongs to #28; confirm the silent switch is acceptable for now.
