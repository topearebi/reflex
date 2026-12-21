# #54: Refine the modes so each one is clear and distinct

Status: **design decided (2026-12-21) — three modes with options; ready to build**. Card #54, epic #33. Decisions: `docs/decisions/0007-runs-are-infinite.md`, `docs/decisions/0008-modes-two-axes.md`.

The modes are made distinct with **two axes**: a **mode** (the mechanic) and a **run** (Zen, endless and silent, or Sprint, a gated set of the user's chosen size). The mode set is **three modes** — **Recall** (no variant; the Card sides control picks the face and Recall follows the typed field), **Cloze** (blank: the deck's word / the least practised) and **Audio Flashcards** (see "Mode set" below).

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

## Mode set: three modes with options (Option A — decided 2026-12-21)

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

### The three modes (decided)

- **Recall** — *retrieve*: type the answer. No variant control: the **Card sides**
  matrix (Front = show, Back = type) picks the fields, and Recall's route follows
  the field you type — a field that needs composing (han, kana, zhuyin, Arabic
  vocalised, Hebrew vocalised) uses IME + Enter, otherwise plain auto-advance. The
  in-drill swap reverses front/back. This is "Native Typing" done properly.
- **Cloze** — *complete*: fill one blank. Option **blank**: **the deck's word** or
  **the least practised** (what Grammar Gym did).
- **Audio Flashcards** — *listen*: hands-free, unscored, Zen only.

"Native Typing" becomes Recall driven by the Card sides control; "Grammar Gym"
becomes Cloze's least-practised blank. Every capability is kept; the chooser shows
three tight modes.

**Option B (keep five, fix the two) was not chosen** (Tope, 2026-12-21: "A is the
tightest and clearest"). It is kept only as the alternative considered: fix
Native Typing's face to the reading/meaning, and make Grammar Gym test grammar.

## How it happens now (main `04f7e52`, v28)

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

## Build (2026-12-21, branch `opencode/54-modes-refinement`, v29)

Built as decided. `js/routes.js`: `ROUTE_LABELS`/`ROUTE_BLURBS` renamed (Recall /
Cloze / Audio Flashcards) and a `MODES` table (three modes; Recall has no variant,
Cloze lists its blanks). `js/state.js`: `prefs.run` (Zen/Sprint + size) and a
day-scoped `seenToday` count (`todaySeen`/`recordSeenToday`/`todayFreshness`,
`dayKey`), reset at the day change and not exported. `js/engine.js`:
`beginRun(limit)` (a gated sprint stops after N and emits `sprint-complete`), the
daily-freshness weight in `pick()`, and `submit()` for the Enter commit.
`js/app.js`: the mode chooser renders the three modes, a Zen/Sprint run control
with a size select, and **the Card sides matrix is the face control** — Recall's
route follows the field you type (`#recallRoute`: IME/strict production when the
field needs composing, else reflex; the in-drill swap re-syncs it), Enter submits
for a composing field (no auto-advance mid-IME), and the summary sheet opens on
`sprint-complete`. `index.html`/`css/app.css`: the run control and mode options;
the sheet copy is "Sprint complete". Tests: `tests/modes.test.mjs` (6) and
`tests/browser/modes.spec.mjs` (3). Version v28 → v29 plus a CHANGELOG entry.
