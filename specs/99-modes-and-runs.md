# #99: Modes and runs — Drill and Review, Zen/Sprint

Status: **draft — for Tope's review** · Epic #99 (Roadmap) · Last verified against: n/a (design)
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

The card's **shape** selects Drill's route, not the mode: a word card is typed
from memory (`reflex`, or `strict-production` when the typed field needs
composing); a sentence card renders as a **fill-in-the-blank** whose blank is the
**author-validated target** (#56). Cloze is not a mode.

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
- No user-facing "Recall", "Cloze" or "Audio Flashcards" string remains.

### 2. Run axis — `js/state.js`, `js/app.js` (largely built by #54)

- Keep `prefs.run` (**Zen** | **Sprint**) and `sprintSize` (**10 / 20 / 50 / All**;
  default **Zen**, size **10**). The control stays on the `#28` surface.
- **Sprint** deals exactly N cards and ends with the summary sheet; **Zen** is
  endless and silent and never interrupts. Confirmed by `0010`; the every-N
  celebration is already removed.
- The hero CTA and mode blurbs read `Drill` / `Review`.
- A gated **Review** sprint ends at its size but is **not** celebrated (#102).

### 3. State, migration and scoring — `js/state.js`, `js/normalizer.js`

- **Mode migration:** a stored `prefs.decks[id].mode` of `recall` or `cloze`
  maps to **`drill`**, and `audio` maps to **`review`**, on read; `effectiveMode`
  / a small `migrateMode` clamps to the offered set. Unknown values fall back to
  `drill`.
- The strictness (`Modes`, "Tones required"…) is orthogonal and unchanged (#100).
- Mastery (`Store.weight`), exposure (#26) and the **token ledger** (#56) are
  unchanged and keyed the same; **Review** banks no scored result.
- `seenToday` (#54) is unchanged and stays local-only (not exported/synced).
- `hasProgress` is unchanged.

### 4. Chooser — `js/app.js` (implemented by #104)

- `renderModeCards` lists the **two** mode cards; Drill carries the sentence-cloze
  blank option only when the deck declares a `sentence` field, and each absent
  family keeps its one-line reason (#24/#104).

## Stories → cards (proposed — the epic's stories are prose today)

| Proposed card | Covers |
|---|---|
| **A. Modes: Drill and Review** (collapse the three modes) | §1 — `MODES`, `ROUTE_LABELS`, `ROUTE_BLURBS`, `modeForRoute`; no old mode names |
| **B. A sentence card is a fill-in-the-blank inside Drill** | §1 — route selection by card shape; the blank option under Drill |
| **C. Runs: Zen/Sprint + size, celebration only at sprint completion** | §2 — verify/keep #54's run control and the `sprint-complete` summary; remove leftovers |
| **D. Auto Review sprint ends at its size and is not celebrated** | §2 — the Review run rule (#102/#99) |
| **E. Migrate stored modes, exposure and the ledger across the collapse** | §3 — `recall`/`cloze`→`drill`, `audio`→`review`; regression on grading/ledger/card-skip |

Whether to split these into cards is the epic's open item; A–E is the proposed
breakdown.

## Tests            (one per criterion)

- **A.** Source: `MODES` has exactly `drill` and `review`; no `"Recall"`,
  `"Cloze"` or `"Audio Flashcards"` string remains under `js/`. Browser: the
  practice surface shows two mode cards.
- **B.** Unit: a sentence deck offers the cloze routes under Drill; a word deck
  does not. Browser: a sentence card renders a blank and grades the target.
- **C.** Unit: a 10-card sprint stops at 10 and emits `sprint-complete`; Zen never
  does. Browser: the summary opens only at sprint completion.
- **D.** Browser: an auto Review run stops at its size and opens **no** summary.
- **E.** Unit: `mode` `recall`/`cloze`/`audio` read back as `drill`/`drill`/
  `review`; mastery, exposure and the token ledger are unchanged after the
  collapse; regression on grading, ledger and card-skip.

## Test matrices (each redesign spec must include these; here the modes/runs rows)

1. **Capability & `defaultPair` dry-run** — the six built-in decks mapped to a
   Drill route (word vs sentence) and to Review; the `mode × shape` matrix. (Full
   `front × answer × hint` matrix is #100's.)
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

## Open questions

- Confirm the **story split** (A–E) or keep the epic's stories as prose.
- Review's pacing option (auto/manual) as the mode's one variant — its defaults
  (front time, back hold) are #102's.
- Does the **blank** option belong under Drill as a variant, or set by the deck's
  sentence fields alone (#56)?
- Sprint sizes and default (10 / 20 / 50 / All; default 10) — keep.
- Any copy for Review's "exposure — not scored" tag.

## Build

(pending review and the story cards)
