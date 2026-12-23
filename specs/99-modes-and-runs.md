# #99: Modes and runs — Drill and Review, Zen/Sprint

Status: **draft — awaiting Tope's approval** · Epic #99 (Roadmap) · Last verified against: n/a (design)
Story split confirmed 2026-12-23: **#108** (A, modes), **#109** (B, sentence-as-blank), **#110** (C, runs), **#111** (D, Review sprint), **#112** (E, migration).
Decisions: `docs/decisions/0010-modes-drill-and-review.md` (replaces `0008`), `docs/decisions/0007-runs-are-infinite.md`.

The **mode set** and the **run axis** of the redesign. This spec fixes the
vocabulary, the mode → route mapping and the migration. The card faces (#100),
Drill's internals (#101), Review's player (#102), audio by slot (#103), the
chooser's honesty (#104) and the kid lock (#106) are their own epics and are
referenced here, not repeated.

## The card            (from #99; cached, never edited here — change the card, then recopy)

**Goal.** Two modes, named by what the learner does — **Drill** (produce the
answer) and **Review** (absorb it). A card's shape (word or sentence) decides how
the mechanic renders; it is not a mode. The **run** axis sits beside the modes:
**Zen** (endless, silent) and **Sprint** (gated, sized), with a celebration only
at sprint completion.

**User stories (modes).** two modes worth choosing by what you do; a sentence
card becomes a fill-in-the-blank inside Drill (no "Cloze" mode); the mechanic is
deck-agnostic (which faces are available still depends on the deck's fields);
modes named by what you do.

**User stories (runs).** choose Zen or Sprint; choose the sprint size; a sprint
ends with a celebration; no celebration in Zen and no every-N celebration; an
auto Review sprint ends at its size.

**User story (migration).** progress, exposure and the token ledger are
preserved across the collapse.

## Decisions

- **`0010` (2026-12-23):** two modes (Drill, Review); the card's shape decides
  the render, not the mode; the run axis is kept; only sprint completion is
  celebrated; Speed Sprint → Drill, Cloze → Drill's sentence render, Audio
  Flashcards → Review; daily freshness is kept; scoring unchanged.
- **Auto Review sprint is not celebrated** (Tope, 2026-12-23): Review is unscored
  exposure.
- **`0007` (2026-12-21):** runs are infinite by default; a gated sprint is the
  only finite run.

## The model

| | **Drill** | **Review** |
|---|---|---|
| What the learner does | produce the answer | absorb the card |
| Cue | the **front** field (one field, #100) | the **front** field (one field, #100) |
| Answer | hidden; typed; must be a **canonical writing field** (#100) | none — the whole card is **revealed** |
| Advance | a match advances (zero-Enter); a miss reveals the whole card + audio; **no Previous** (#101) | **auto** (timed) or **manual** (Reveal / Next / Previous); replay (#102) |
| Scored | yes | **no** — exposure (#25) |
| Routes (today's names) | `reflex`, `strict-production`, and — for a sentence deck — `contextual-cloze`, `variable-cloze` | `sensory-flash` (reframed) |
| Runs | Zen or Sprint | Zen or Sprint (auto Review ends at its size) |

The card's **shape** selects Drill's render, **per card**, not the mode: within
one Drill session a word card is typed from memory (`reflex`, or
`strict-production` when the typed field needs composing) and a sentence card
renders as a **fill-in-the-blank**. A single deck may mix the two; a word-only
card in a sentence deck renders as direct recall rather than being skipped. The
blank is the **author-validated target** (#56). Cloze is not a mode.

## How it happens now (main `a7a455a`, v48)

- `js/routes.js` — `MODES` holds **three** modes (`recall`/`cloze`/`audio`);
  `ROUTE_LABELS` maps the five routes to "Recall"/"Cloze"/"Audio Flashcards";
  `ROUTE_BLURBS` gives each route a blurb + a `scored`/`exposure` tag;
  `routesForDeck(deck)` returns the five routes with `available`/`reason` from
  `deckCapabilities`; `modeForRoute`/`optionForRoute` map a route back to its mode
  and option.
- `js/normalizer.js` — `Modes` (the **Answer-checking / strictness** set, built
  from the field's system by `modesForDeck`, #81); `effectiveMode(mode, deck)`
  clamps a stored strictness mode to the offered set.
- `js/state.js` — per-deck `prefs.decks[id].mode` (`get mode`/`setMode`); the run
  preference `runMode`/`sprintSize`; the day-scoped `seenToday` count
  (`todaySeen`/`recordSeenToday`/`todayFreshness`, #54); exposure `recordSeen` /
  `exposureOf` (#26); `hasProgress` (#27).
- `js/engine.js` — `beginRun(limit)` (0 = endless Zen, >0 = a gated sprint);
  `dealt`; `pick()` weights by `store.weight(c) × store.todayFreshness(c)`;
  emits `sprint-complete` when `dealt` reaches the limit.
- `js/app.js` — `renderModeCards` builds the mode cards from `MODES`;
  `renderRunControl` shows the Zen/Sprint control + size select; `beginRun()`
  computes the deal limit; the summary is opened by the `sprint-complete` event
  (`showMilestoneModal`, `:1094-1095`) — the old **every-15** `% 15` trigger is
  already gone (#54); `#recallRoute`/`#syncRecallRoute` pick Recall's route from
  the field being typed.

## Design

### 1. Mode set and names — `js/routes.js`

- `MODES` becomes **two**:
  - `{ id: "drill", label: "Drill", tag: "scored", routes: [REFLEX, STRICT_PRODUCTION, CONTEXT_CLOZE, VARIABLE_CLOZE] }`
  - `{ id: "review", label: "Review", tag: "exposure", routes: [SENSORY_FLASH] }`
- `ROUTE_LABELS`: `reflex`, `strict-production`, `contextual-cloze`,
  `variable-cloze` → **"Drill"**; `sensory-flash` → **"Review"**.
- `ROUTE_BLURBS`: Drill — "Type the answer from memory; it advances the moment it
  matches."; Review — "Front then back: see and hear the card; not scored."
- `modeForRoute` folds the four Drill routes to the `drill` mode; Review keeps a
  **pacing** option (auto / manual) as its variant (#102), replacing "Cloze"'s
  blank chips — the **blank** choice moves under Drill (#56).
- No user-facing "Recall", "Cloze" or "Audio Flashcards" string remains — in `js/` **and** in `index.html`/templates (the hero CTA and the mode copy read `Drill`/`Review`).

### 2. Run axis — `js/state.js`, `js/app.js` (largely built by #54)

- Keep `prefs.run` (**Zen** | **Sprint**) and `sprintSize` (**10 / 20 / 50 / All**;
  default **Zen**, size **10**). The control stays on the `#28` surface.
- **Sprint** deals exactly N cards and ends with the summary sheet; **Zen** is
  endless and silent and never interrupts. Confirmed by `0010`; the every-N
  celebration is already removed.
- The hero CTA and mode blurbs read `Drill` / `Review`.
- **All** = one pass of the pool; a size larger than the pool deals the pool once.
- A gated **Review** sprint (auto **or** manual) deals exactly N cards and stops **without** any summary, returning to the practice surface; Review banks no scored result (exposure, #102).

### 3. State, migration and scoring — `js/state.js`, `js/normalizer.js`

- **Mode migration:** the stored **practice** mode `prefs.decks[id].mode` of
  `recall` or `cloze` reads as **`drill`**, and `audio` reads as **`review`**,
  through a dedicated helper (`migratePracticeMode` in `js/state.js`); unknown or
  absent values fall back to `drill`. It is read on load (the old value is
  normalised in place; nothing else is written back).
- **This is not the strictness mode.** `js/normalizer.js` `Modes` /
  `effectiveMode` (the Answer-checking clamp, "Tones required"…) is **owned by
  #100/#101** and must be left untouched by this migration; a stored strictness
  setting is preserved exactly. Real alternate accepted answers live in the
  field's **`accepts`**, not here.
- Mastery (`Store.weight`), exposure (#26) and the **token ledger** (#56) are
  unchanged and keyed the same; **Review** banks no scored result.
- `seenToday` (#54) is unchanged and stays local-only (not exported/synced).
- `hasProgress` is unchanged.

### 4. Chooser — `js/app.js`

- `renderModeCards` lists the **two** mode cards and, for Drill, the blank option
  (only when the deck declares a `sentence` field). **Ownership:** #108/#109
  update `renderModeCards` for the two-mode collapse and the Drill blank; **#104**
  owns capability honesty — which families a deck offers and the one-line reason
  for what is missing (#24).

## Stories → cards (confirmed 2026-12-23)

| Card | Covers |
|---|---|
| **#108 A. Modes: Drill and Review** | §1 — `MODES`, `ROUTE_LABELS`, `ROUTE_BLURBS`, `modeForRoute`; old names gone (js + HTML) |
| **#109 B. A sentence card is a fill-in-the-blank inside Drill** | §1 — per-card render; the blank option under Drill |
| **#110 C. Runs: Zen/Sprint + size; only sprint completion is celebrated** | §2 — keep #54's run control and the `sprint-complete` summary; scope the celebration to scored (Drill) sprints |
| **#111 D. Review: an auto sprint ends at its size and is not celebrated** | §2 — the Review run rule |
| **#112 E. Migrate stored modes, exposure and the ledger** | §3 — the practice-mode map; regression on grading/ledger/card-skip |

Dependencies: **#109** blocked by #108; **#111** blocked by #108 and #102; **#112** ships with #108.

## Tests            (one per criterion)

- **A.** Source: `MODES` has exactly `drill` and `review`; no `"Recall"`,
  `"Cloze"` or `"Audio Flashcards"` string remains under `js/`. Browser: the
  practice surface shows two mode cards.
- **B.** Unit: Drill renders a sentence card as a blank and a word card as
  direct recall **within the same deck**. Browser: a sentence card renders a
  blank and grades the target; a word-only card in a sentence deck still grades.
- **C.** Unit: a 10-card sprint stops at 10 and emits `sprint-complete`; Zen never
  does. Browser: the summary opens only at sprint completion.
- **D.** Browser: an auto Review run stops at its size and opens **no** summary.
- **E.** Unit: `mode` `recall`/`cloze`/`audio` read back as `drill`/`drill`/
  `review`; mastery, exposure and the token ledger are unchanged after the
  collapse; regression on grading, ledger and card-skip.

## Test matrices (each redesign spec must include these; here the modes/runs rows)

1. **Capability & `defaultPair` dry-run** — assigned to **#108/#109**: the six
   built-in decks mapped to a Drill render (word vs sentence) and to Review; the
   `mode × shape` matrix. (Full `front × answer × hint` matrix is #100's.)
2. **State & audio** — `mode × shape × speech on/off`; the audio rows are #103's.
3. **Kid lock × mode × pacing** — Drill-locked types; Review-locked is
   auto-paced. Owned by #106.
4. **Ledger & progress migration** — the before/after mapping for the old
   `recall`/`cloze`/`audio` records and the token ledger across the collapse
   (story E); mid-session face switches are #100's.

## Constraints            (only those not in AGENTS.md)

- No new dependencies. Reuse existing classes, tokens and the `MODES`/route
  machinery; no raw colours; 12px floor.
- The engine stays client-side (a real-time, offline-first loop); the Worker is
  not involved.
- No built-in deck is mutated by a mode/face preference (decision `0006`).

## Resolved (2026-12-23)

- **Story split:** confirmed as **#108–#112** (above).
- **The blank option:** stays under Drill and is limited to the **author-validated**
  target (#56); "Least practised" picks among the author-validated blanks, never a
  runtime-chosen token.
- **Review's pacing** (auto/manual) and its timings are **#102's**; this spec only
  fixes the run rule (a Review sprint is uncelebrated).
- **Sprint sizes:** 10 / 20 / 50 / All; default Zen, size 10.
- **Review's tag copy:** "Exposure — not scored".

## Open questions

- None blocking. Any change to the per-card render rule is raised on #109.

## Build

(pending review and the story cards)
