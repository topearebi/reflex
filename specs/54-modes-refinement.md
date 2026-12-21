# #54: Refine the modes so each one is clear and distinct

Status: **design in progress — the mode definitions are open for Tope's approval**. Card #54, epic #33. Decisions: `docs/decisions/0007-runs-are-infinite.md`, `docs/decisions/0008-modes-two-axes.md`.

The modes are made distinct with **two axes**: a **mode** (the mechanic) and a **run** (Zen, endless and silent, or Sprint, a gated set of the user's chosen size). Before the build, the **mode set itself** is tightened: see "Mode definitions" below — two of the five names (Native Typing, Grammar Gym) are not distinct interactions today, and the recommendation is three modes with options.

## The card             (from the issue; never edited here — change the card, then recopy)

Modes must be clear and distinct; runs are infinite by default; a mode may be
gated; there is a zen/infinite mode; #36's celebration no longer marks a finite
set.

## Decisions (Tope, 2026-12-21)

1. **Option A** — mode (mechanic) × run (Zen / Sprint).
2. **Rename Speed Sprint → Recall.**
3. **The user chooses the sprint size.**
4. **A sprint is gated** (deals exactly N cards, ends with the summary); **Zen is
   endless and fully silent.**
5. **Daily freshness** — the engine stores the cards seen that day and deals a
   card less the more it has come up that day, so repeated short sprints across
   sessions spread over the whole pool instead of repeating.

## Mode definitions (draft — needs Tope's approval)

The five names are not five distinct interactions; two collapse (found 2026-12-21):

| Mode | Interaction | Today (main `346df60`) |
|---|---|---|
| **Recall** (Speed Sprint) | type the target from the prompt; auto-advance on match; 3s hesitation reveals | the core; works |
| **Native Typing** | intended: produce the deck's **script** from its reading/meaning | **duplicate/broken**: it shows `card.prompt` (the script for the Mandarin deck, `js/app.js:796`) and the engine still auto-advances on the target (the reading, `js/app.js:236` → `engine.input`), so it is **Recall with an IME Enter badge** |
| **Sentence Cloze** | fill one blank in a sentence | works |
| **Grammar Gym** | intended: grammar | **duplicate**: the same cloze interaction, only the blank rotates to the least-drilled token (a *targeting* choice, not a different skill) |
| **Audio Flashcards** | hear and see the card; hands-free, unscored | distinct |

There are really **three interactions**: **retrieve** (type), **complete** (cloze), **listen**
(audio).

### Option A — three modes with options *(recommended)*

- **Recall** — *retrieve*: type the answer. Option **direction**: **Answer**
  (type the reading/meaning) or **Script** (type the deck's own script — the face
  is the reading/meaning, the IME commits with Enter). "Native Typing" is the
  Script direction.
- **Cloze** — *complete*: fill one blank. Option **blank**: **the deck's word** or
  **the hardest token** (what Grammar Gym did).
- **Audio Flashcards** — *listen*: hands-free, unscored, Zen only.

"Native Typing" and "Grammar Gym" become the option labels inside Recall and
Cloze, so nothing is lost and the chooser shows three tight modes.

### Option B — keep five, fix the two

- **Native Typing** shows the **reading/meaning** and you type the **script**
  (fix the face; stop the auto-advance so Enter commits) — a real second skill
  (script production, not recognition).
- **Grammar Gym** must test **grammar**, not just a moving blank — e.g. word
  order, agreement, or several blanks — or be stated plainly as "Cloze,
  adaptively targeting the hardest token".
- Keeps five names; two remain close cousins of Recall/Cloze.

**Recommendation: A.** It is the tightest reading of "clear and distinct", keeps
every capability as an option, and keeps the chooser short on a phone. **Tope to
choose** before the build.

## How it happens now (main `346df60`, v28)

- `js/routes.js`: `ROUTE_LABELS[reflex] = "Speed Sprint"`, `ROUTE_BLURBS` gives
  each route a one line + a scored/exposure tag; `routesForDeck` gates by deck
  capability (#24).
- `js/engine.js` `pick()`: weighted roulette over the pool by `store.weight(card)`
  (mastery decay), never repeating the previous card, stumbles first. There is no
  session length; `next()` loops forever.
- `js/app.js`: every 15th correct (`sessionCardsCleared % 15`) opens
  `#milestoneModal` ("Sprint Cleared! 🎉", Cards / Pace / Max Streak, "Start Next
  Set"). The hero CTA reads `Start/Resume Speed Sprint`.
- Exposure (#26) is a separate per-card `seen` map and does not affect dealing.

## Design

### 1. Names — `js/routes.js`, `js/app.js`

- `ROUTE_LABELS[Routes.REFLEX] = "Recall"`; `SHORT_MODE_LABELS[reflex] = "Recall"`;
  blurb "Type the answer from memory; it advances the moment it matches." The
  other four names stay; blurbs stay mechanic-only (the run states the shape).
- Every user-facing "Speed Sprint" string goes.

### 2. Run control — the `#28` surface

- A **Zen | Sprint** segmented control beside the mode cards, plus a **size**
  select shown when Sprint is chosen: **10 / 20 / 50 / All** (All = one pass of
  the pool). Default: **Zen**; default size **10**.
- **Audio Flashcards** is **Zen only** (a run needs scored feedback to end).
- The chose run and size are remembered as preferences.
- Hero CTA: `Start Recall` (Zen) / `Start Recall · Sprint` (gated).

### 3. Gated sprint — `js/engine.js`, `js/app.js`

- The app sets a **deal limit** on the engine for a sprint; the engine counts
  cards **dealt** and, at N, emits `sprint-complete` and stops (no more deals).
- The app opens `#milestoneModal` as the **sprint summary** (reframed copy, e.g.
  "Sprint complete"), with the three stats and **New sprint / Done**.
- **Zen** sets no limit; the pool loops as today and **nothing interrupts** — the
  `% 15` modal is removed.
- A sprint counts cards dealt, not correct answers, so its length is fixed.

### 4. Daily freshness — `js/state.js`, `js/engine.js`

- A day-scoped count in state, keyed by deck and card with the local date:
  `seenToday["<deckId>::<cardId>"] = { d: "YYYY-MM-DD", n }`. Recorded on each
  **deal**; if `d` is not today, the count is treated as 0 (and pruned).
- `Store.todayFreshness(card)` returns `1 / (1 + n)` (n = times seen today), capped
  so a frequent card is never impossible. `engine.pick()` multiplies
  `store.weight(card)` by it, so a card seen more today is dealt less.
- **Local only**: not exported or synced (it is per-device and resets daily).
- This is separate from exposure (#26) and from mastery (`Store.weight`).

### 5. Scoring — unchanged

Scored modes bank progress; **Audio Flashcards stays exposure** (#25) and is not
part of a sprint.

## Tests                (one per criterion)

- **Names.** Source: `ROUTE_LABELS`/`SHORT_MODE_LABELS` are "Recall" and no
  `"Speed Sprint"` remains in `js/`.
- **Run control.** Browser: the `#28` surface shows Zen/Sprint and a size select;
  Audio Flashcards offers no Sprint.
- **Gated sprint.** Unit: the engine stops dealing after N (`sprint-complete`);
  Browser: a 10-card sprint ends with the summary sheet.
- **Zen silent.** Browser: an endless run never opens `#milestoneModal` at 15.
- **Daily freshness.** Unit: a card seen today is weighted below an unseen one,
  the weight falls as `n` rises, and a stale date resets to 0.
- **Scoring.** Unit: Audio Flashcards still banks no scored result.

## Constraints          (only those not in AGENTS.md)

- No new dependencies. Reuse existing classes/tokens; no raw colours; 12px floor.
- `#authorView` stays the only authoring surface (unchanged).

## Defaults to confirm (tunable)

- Sprint sizes **10 / 20 / 50 / All**, default **10**.
- Freshness **1 / (1 + n)**.
- `seenToday` **local only**.
- Summary sheet title **"Sprint complete"**.

## Build

(pending approval)
