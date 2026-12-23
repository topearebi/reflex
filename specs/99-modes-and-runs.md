# #99: Modes and runs — Drill and Review, Zen/Sprint

Status: **approved (Tope, 2026-12-23); #108 built and merged** · Epic #99 (Roadmap) · Last verified against: repo `main` v48 (#108)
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

## How it happened before #108 (main `a7a455a`)

- `js/routes.js` — `MODES` holds **three** modes (`recall`/`cloze`/`audio`);
  `ROUTE_LABELS` maps the five routes to "Recall"/"Cloze"/"Audio Flashcards";
  `ROUTE_BLURBS` gives each route a blurb + a `scored`/`exposure` tag;
  `routesForDeck(deck)` returns the five routes with `available`/`reason` from
  `deckCapabilities`; `modeForRoute`/`optionForRoute` map a route back to its mode
  and option.
- `js/normalizer.js` — `Modes` (the **Answer-checking / strictness** set, built
  from the field's system by `modesForDeck`, #81); `effectiveMode(mode, deck)`
  clamps a stored strictness mode to the offered set.
- `js/state.js` — the per-deck stored prefs are `prefs.decks[id].mode` (the
  **strictness** mode: `"standard"` / `"relaxed"` / `"strict"`, `get mode`/
  `setMode`) and `prefs.decks[id].units`. **The practice route
  (`reflex`/`contextual-cloze`/`variable-cloze`/`sensory-flash`/
  `strict-production`) is NOT stored** — it lives only in memory on
  `RouteController.activeRoute`. Also stored: the run preference
  `runMode`/`sprintSize`; the day-scoped `seenToday` count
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
- `ROUTE_TAG_LABELS`: the internal tag stays `"exposure"`; the **rendered** copy
  for Review is **"Exposure — not scored"** (Drill: `"scored"` → "Scored").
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

### 3. Stored state, the strictness key and scoring — `js/state.js`

- **There is no stored practice mode to migrate.** The practice route lives only
  in memory (`RouteController.activeRoute`); the app never persists a
  `recall`/`cloze`/`audio` value. The collapse therefore changes **no stored
  data**, and epic #99's "migration" story resolves to a **guard**, not a data
  migration (card E, #112).
- **Do not repurpose the strictness key.** `prefs.decks[id].mode`
  (`"standard"`/`"relaxed"`/`"strict"`) is the **strictness** mode, owned by
  #100/#101; the collapse leaves it untouched. Any new per-deck **face/mode**
  preference (#104) uses a **new** key, never `mode`. Real alternate accepted
  answers live in the field's **`accepts`**, not here.
- Mastery (`Store.weight`), exposure (#26), the **token ledger** (#56),
  `seenToday` (#54, local-only) and `hasProgress` (#27) are unchanged and keep
  their keys; **Review** banks no scored result.
- `prefs.run` (Zen/Sprint + size) is unchanged.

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
| **#110 C. Runs: Zen/Sprint + size; only sprint completion is celebrated** | §2 — keep #54's run control and the `sprint-complete` summary; a Drill sprint is celebrated |
| **#111 D. Review: an auto sprint ends at its size and is not celebrated** | §2 — the Review run rule |
| **#112 E. Confirm no mode migration is needed; the strictness key is not repurposed** | §3 — no stored practice mode exists; the strictness key and progress state are unchanged; a regression on grading/ledger/card-skip |

Dependencies: **#109** blocked by #108; **#110** blocked by #108; **#111** blocked by #108 and #102; **#112** ships with #108.

## Tests            (one per criterion)

- **A.** Source: `MODES` has exactly `drill` and `review`; no `"Recall"`,
  `"Cloze"` or `"Audio Flashcards"` string remains under `js/` **or** in
  `index.html`/templates (the hero CTA reads `Drill`/`Review`). Browser: the
  practice surface shows two mode cards; the Review badge reads
  "Exposure — not scored".
- **B.** Unit: Drill renders a sentence card as a blank and a word-only card as
  direct recall **within the same deck**, both grading and advancing; a sentence
  card with no author-validated target falls back to direct recall. Browser: the
  mixed deck grades both card kinds.
- **C.** Unit: a 10-card Drill sprint stops at 10 and emits `sprint-complete`;
  Zen never does (no `sprint-complete` after `> max(2 × pool, 15)` cards).
  Browser: the summary opens only at Drill sprint completion.
- **D.** Browser: a Review sprint (auto **and** manual) stops at its size, opens
  **no** summary and returns to the practice surface; assert exposure rises and
  no scored result is written.
- **E.** Unit: assert the practice route is **not** persisted (no
  `recall`/`cloze`/`audio` value is stored); the strictness `prefs.decks[id].mode`
  value survives two reloads unchanged; mastery, exposure, the token ledger,
  `seenToday` and `hasProgress` are unchanged after the collapse; regression on
  grading, ledger and card-skip.

## Test matrices (each redesign spec must include these; here the modes/runs rows)

1. **Capability & `defaultPair` dry-run** — assigned to **#108/#109**: the six
   built-in decks mapped to a Drill render (word vs sentence) and to Review; the
   `mode × shape` matrix. (Full `front × answer × hint` matrix is #100's.)
2. **State & audio** — `mode × shape × speech on/off`; the audio rows are #103's.
3. **Kid lock × mode × pacing** — Drill-locked types; Review-locked is
   auto-paced. Owned by #106.
4. **Ledger & progress guard** — assert the collapse stores no mode value and
   that the token ledger, mastery, exposure, `seenToday` and `hasProgress` are
   unchanged (story E); mid-session face switches are #100's.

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
- **Migration:** the practice mode is **not persisted** (in-memory only), so the
  collapse needs **no** data migration; the guard (card E, #112) asserts progress
  is unchanged and the strictness key is not repurposed.

## Open questions

- None blocking. Any change to the per-card render rule is raised on #109.

## Build

- **#108 (A, modes) built 2026-12-23** on `opencode/108-modes-drill-review` — `MODES` collapses to two (`drill`, `review`), `ROUTE_LABELS`/`ROUTE_BLURBS`/`modeForRoute` follow, the practice surface shows the two cards (Review badge "Exposure — not scored"), and no user-facing "Recall"/"Cloze"/"Audio Flashcards" remains. Version v48. The sentence-card render and the Drill **blank** option are #109; the run control is #110.
- **#109 (B, sentence-as-blank) built and merged 2026-12-23** (v48 → **v49**): the card's shape decides Drill's render per card — a sentence card with an author-validated target blanks (legacy `{{c1::}}`, explicit target, or a token equal to the card's answer; the ledger picks among those only, and no validated target stays direct recall), a word card is direct recall; Drill gains the **Blank** option (`Deck's word` / `Least practised`), shown only on a deck that declares a `sentence` field. One independent review (agy/gemini-4-neon-high): CHANGES NEEDED → APPROVE. Spec `specs/109-sentence-blank.md`.
- **#110 (C, runs) built 2026-12-23**: the run axis (Zen/Sprint + size; only a Drill sprint is celebrated) was built by #54; this card confirms it and adds a small guard — `RecallEngine.next()` (`js/engine.js`) now fires `sprint-complete` **exactly once** per gated run (a `sprintDone` flag), so a later `next()` (a pool change after completion) cannot re-open the summary. Version v49 → **v50**. `tests/runs.test.mjs` (6) and `tests/browser/runs.spec.mjs` (5, with `tests/browser/fixtures/runs.json`) pin each criterion: the sprint limit and its single `sprint-complete`, Zen's endless bound (`> max(2 × pool, 15)`), the Zen/size persistence (including **All** = 0), the single summary call site, and the All/size-larger-than-pool run length. Spec `specs/110-runs.md`. The "one pass of the pool" wording and card distinctness is noted there as an open question (the engine deals pool-many cards, not a strict shuffle-bag).
- Remaining A–E cards: **#109** and **#110** are in Verify / Dogfood; **#111** is **merged** to `main` `c6e2981` (v56, 2026-12-23, in Verify / Dogfood — a gated Review sprint ends at its size, uncelebrated, and returns to the practice surface); **#112** (E, the no-migration guard) is **merged** to `main` `0e7c5f7` (v56, 2026-12-23, in Verify / Dogfood — tests only, no stored mode value, the strictness key untouched, progress preserved).
