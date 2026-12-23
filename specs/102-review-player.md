# #102: Review — exposure, auto/manual pacing, Reveal/Next/Previous

Status: **draft (open questions answered 2026-12-23; independent review pending)** · Epic #102 · Last verified against: repo `main` `3d5d46c` (v50)
Decisions: `docs/decisions/0010-modes-drill-and-review.md` (Review absorbs the card: front then back, auto or manual pacing, Reveal/Next/Previous; no typing, no grading; an auto Review sprint is not celebrated).
Related: #99 (modes and runs) · #100 (faces: front/answer/hint) · #103 (audio by slot; replay) · #106 (kid lock) · #111 (the uncelebrated Review sprint) · #25 (exposure) · #33/#34 (extends) · #55.

## The card             (copied from issue #102; never edit here — change the card, then recopy)

**Goal:** Exposure / encoding — the hands-free engine. Front then back; **auto** or **manual** pacing; Reveal / Next / Previous; replay. No typing, no grading.

**User stories**
- As a learner, I want Review to show the front and then the back, so that I can absorb cards.
- As a learner, I want Review to configure only the **front** (and optional hint) and reveal the **whole card**, so that faces behave the same as in Drill.
- As a learner, I want an auto pace that reveals after a set time and plays the audio, so that I can review hands-free.
- As a learner, I want to set how long the **front** shows and how long the **revealed back holds**, so that I can read it.
- As a learner, I want a manual pace where I reveal with a tap, so that I can take my own time.
- As a learner, I want Next and Previous controls in manual Review, so that I can move through cards and revisit.
- As a learner, I want Previous to stop at the first card, so that I don't wrap around and lose my place.
- As a learner, I want to advance early with a tap in auto mode, so that I can move faster when I want.
- As a learner, I want to pause auto mode, so that I can stop the flow.
- As a learner, I want to skip a card without revealing it, so that I can pass on it.
- As a learner, I want an auto Review **sprint to end at its size** (story in #99), so that it stops by itself.
- As a parent, I want hands-free auto Review with a tap-anywhere surface, so that I can hand the phone to a child — with the **kid lock** (#106) disabling tap-to-advance so a child can't rapid-skip.

**Premortem (guard against)**
- **R3 — Review crowds out Drill.** The fluency illusion pulls usage to the weaker method. → Drill is the default; Review is labelled "exposure"; an auto Review sprint is **not** celebrated (see #99).
- **R13 — the player becomes a state machine from hell.** Auto timers × pause × Previous × skip × tap-early × the pacing bar × the kid lock. → Model the states explicitly (front/revealed × playing/paused); forbid Previous while auto is running (pause first).
- **R15 — accessibility.** Player buttons need focus/ARIA; the card's `aria-live` must not read button labels. → Semantics + a screen-reader pass (#80).

**Notes:** replay is #103's; front selection is #100's; the **kid lock has moved to #106**.

## How it happens now    (files and lines, checked in the code at `3d5d46c`, v50)

Two collaborators own a Review session (`DESIGN_NOTES.md` §2.10): the app's **`RecallEngine`** deals every card (`js/engine.js`), and **`RouteController`** owns the stage (`js/routes.js`) — each engine `card` event hands the card to `routeController.mountCard(card)`, and the route's `advance` event asks the engine for the next card.

- **Mode entry.** `js/routes.js:78-86` — `MODES` lists Review with `routes: [SENSORY_FLASH]`, `tag: "exposure"`, and **`optionLabel: null`, `options: []`** (no variant control today). `ROUTE_BLURBS` (`:39-46`) gives it "Front then back: see and hear the card; not scored."
- **Staging.** `js/routes.js:438-444` — on `mountCard`, Review starts a fixed **2.0s** timer (`PACING_COUNTDOWN_MS = 2000`, `:177`); the card lands silently (no audio on mount). `handlePacingTimeout` (`:609-612`) fires `revealCard("pacing-timeout")`.
- **Reveal.** `js/routes.js:560-569` — `revealCard` sets `phase = "revealed"`, speaks once (`audio.playCurrent(card, "reveal")`) and calls `scheduleAdvance`.
- **Auto hop.** `js/routes.js:575-607` — `scheduleAdvance` advances when the utterance settles after `REVEAL_HOLD_MS = 700` (`:181`), or after `REVEAL_SILENT_HOLD_MS = 2000` (`:182`) when muted/unsupported; `REVEAL_MAX_MS = 4000` (`:183`) is the ceiling if speech never settles. There is **no pause** and **no way to change these durations**.
- **Tap surface.** `js/routes.js:539-557` — `handleTapSurface`: a tap while `answering` reveals now; a tap while `revealed` advances now (cancels the pending hop); taps are debounced **200ms**. Wired at `js/app.js:310-312` to `#sensoryTapSurface` (covers the whole stage, `index.html:150-155`).
- **Advance / exposure.** `js/routes.js:688-725` — `advanceCard` moves the queue and, for Review, banks **no** scored result (`#recordScored` skips `SENSORY_FLASH`, `:683-686`). `js/app.js:370-371` turns the route's `advance` into `engine.next()`. Exposure is written on each card event (`this.store.recordSeen(card)`, `js/app.js:1016-1022`).
- **Chrome.** `js/app.js:441-490` — `applyRouteChrome` shows `#pacingBar`/`#sensoryTapSurface`/`#sensoryHud`, hides the topbar and stats (inert), and disables the typing input; `updateSpeakButton` (`:497-503`) hides the speaker button on Review. Wake Lock is requested on entry (`js/routes.js:287-291`).
- **Run axis.** `js/app.js:630-639` — `beginRun()` **forces Review to Zen** (`sprint = runMode === "sprint" && route !== SENSORY_FLASH`), so a Review run is endless today; the gated/uncelebrated Review sprint is **#111**.
- **State.** `js/state.js:726-743` holds `prefs.run` (`runMode`/`sprintSize`). There is **no** stored pacing or reveal preference, and `prefs.decks[id].mode` is the **strictness** key (#100/#101) and must not be repurposed (#112).

**Gaps against the card.** Today Review is a single fixed loop (2.0s front → speak → 0.7s/2.0s hold → next). It has **no manual pacing, no Next/Previous, no skip, no pause, no Reveal button, and no configurable timings**, and it is **forced to Zen**. Faces (#100), audio-by-slot (#103) and the kid lock (#106) are separate epics and are referenced, not rebuilt here.

## Design

### 1. The player model — explicit states (guards R13)

Model Review as two axes, not a pile of timers:

| Axis | Values | Meaning |
|---|---|---|
| **Face** | `front` → `revealed` | `front` shows the cue; `revealed` shows the **whole card + audio** (#100/#103) |
| **Flow** | `playing` \| `paused` | whether the auto timers are armed |

- **Manual pace:** the card sits on `front` until the learner acts (tap / **Reveal**). After a reveal it stays until the learner moves (**Next** / **Previous**).
- **Auto pace:** `front` arms one timer (the **front hold**); on expiry → `revealed` + audio; `revealed` arms the **back hold**; on expiry → advance.
- **Pause** cancels both auto timers and freezes the current face; **Play** re-arms the timer for the face showing (does not re-fire an already-passed reveal).
- **Tap-early** (auto only): a tap on `front` reveals now; a tap on `revealed` advances now.
- **Previous is blocked while auto is playing** — pause first (R13). This keeps one obvious order of operations.
- **Skip** advances without revealing and does **not** count as exposure (Tope, 2026-12-23).

### 2. Controls

| Control | Shown | Does |
|---|---|---|
| **Reveal** | manual, on `front` | reveal the whole card + audio (same as the tap) |
| **Next** | manual, on `revealed` | advance |
| **Previous** | manual, on `revealed` | go back one card; **stops at the first** (no wrap) |
| **Skip** | both paces, on `front` | advance without revealing |
| **Pause / Play** | auto only | freeze / resume the flow (see §1) |
| **Replay** | — | owned by **#103**, not this card |

The whole-stage tap surface stays (it is the hands-free affordance); the buttons are the explicit, focusable equivalents and are hidden while a **kid lock** is active (#106).

### 3. Pacing configuration

- Two learner-set durations: the **front hold** (auto) and the **back hold** (auto). Defaults keep today's behaviour: front **2.0s** (`PACING_COUNTDOWN_MS`), back **0.7s** after speech / **2.0s** silent (`REVEAL_HOLD_MS` / `REVEAL_SILENT_HOLD_MS`). **Re-tune the defaults per the literature below** (proposed: keep the current values as a "Fast" preset and make a longer "Normal" the default).
- **Presets first, then a custom value** (guards the config-sprawl risk, #99 premortem 3): a small set of named paces is the primary control; a custom value is secondary.
- Stored as a **global learner default** (working name `prefs.review`, Tope 2026-12-23), under a **new** key, never `prefs.decks[id].mode` (#112). A per-session override is allowed; a per-deck value is not in scope.
- The auto/manual choice is Review's **variant** (like Drill's Blank): the `MODES` Review entry gains an `optionLabel` ("Pacing") and `options` (auto / manual), **in memory per session for now** (Tope 2026-12-23); a stored default is a later card if wanted.

### 3a. Pacing defaults and the learning literature

Tope (2026-12-23): "Pacing defaults are fine unless learning research contradicts this or there are generally accepted optimal exposure times in the literature." There is **no single accepted "optimal exposure time"** for this exact interaction, but the literature **does bear on the defaults** and mildly contradicts them:

- **Presentation rate has an inverted-U ("Goldilocks") shape.** With total study time equated, cued recall is best at **~4s per item** and falls off at **1s** and **16s** (Verkoeijen & Delaney, *J. Exp. Psychol.: LMC* 2011; also *Q. J. Exp. Psychol.* 2014, "a presentation rate in the order of 4 s results in optimal learning"). → the current **2.0s front** is on the short side; **~3–4s** is the better-supported default.
- **Delaying the reveal/feedback helps retention, and unpredictability helps more.** A **~3–4s** delay before feedback beats immediate feedback (face–name: *Memory & Cognition* 2011), the benefit is strongest for a **variable** (2/4/8s) rather than a constant delay (*Memory & Cognition* 2014), and even a **600ms** cue→target gap beats simultaneous presentation (Ph.D. diss., UC eScholarship 2023). → a front hold is right in principle; a **variable** front hold may beat a fixed one.
- **Longer answer exposure helps.** Showing the answer **7s vs 2s** increased learning (trivia, *Memory* 2017). → the current **back hold of 0.7s (speech) / 2.0s (silent)** is short for *absorbing* a card; a longer default (speech + a real beat) is better supported.
- **Self-pacing beats imposed fixed pacing** for retention, though learners can also go too fast (Tullis & Benjamin, *J. Mem. Lang.* 2011; *J. Exp. Psychol.: LMC* 2014; Sage et al., *JITE: Research* 2016). → offering **manual** pacing is well-supported; **auto** is a hands-free convenience, not a learning superior (supports R3: Drill stays the default).
- **Caveats.** These are lab studies with paired associates and total-time-equated designs, not a hands-free audio Review; the back hold is also governed by how long the spoken word runs. Treat the numbers as directional, not exact.

**Recommendation:** keep the current 2.0s / 0.7s / 2.0s as a **"Fast"** preset, and make the default a **"Normal"** of ~**3–4s front** and a **longer back hold** (≈**5–7s**, or speech + a beat), with a **"Slow"** above it. A **variable** front hold is a candidate refinement, not required.

### 4. Boundaries

- **Faces (#100):** Review configures the **front** (+ optional hint) and always reveals the **whole card**; the answer is not typed. Face selection is #100's.
- **Audio (#103):** the card lands silent; audio plays **at the reveal** (unchanged here). Replay is #103's.
- **Kid lock (#106):** auto-paced by default; the lock **disables tap-to-advance** (and the player buttons) so a child cannot rapid-skip; the 2s hold is the only exit.
- **Runs (#111):** a gated Review sprint deals N and stops **without** the summary; this card does not touch the run rule.
- **Exposure (#25):** every card seen is recorded (`recordSeen`); Review banks no scored result (`weight`/mastery unchanged).

## Stories → cards      (proposed split; confirm with Tope)

#102 is an epic; each story below is a card that must meet Ready on its own. Proposed (next free IDs are #114+):

| Card | Covers |
|---|---|
| **A. Review player shell (manual)** | §1 manual states + §2 Reveal / Next / Previous; Previous stops at the first; reveals the whole card |
| **B. Review auto pacing** | §1 auto states + Pause/Play, tap-early, Skip; the two timers behind the states |
| **C. Review pacing settings** | §3 presets + custom durations, stored under a new key; the auto/manual variant |
| **D. Review accessibility** | R15 — button focus/ARIA, and the card `aria-live` not reading control labels (with #80) |

Dependencies: **A** first; **B** after A; **C** after B; **D** with A/B. All depend on **#108** (the two-mode collapse, done) and touch **#100/#103/#106** at their boundaries.

## Tests                (one per criterion; criteria live on the split cards)

- **A (manual).** Unit: from `front`, Reveal → `revealed` with the whole card + one `playCurrent(card,"reveal")`; Next advances; Previous goes back and **stops at the first** (no wrap); no timer fires in manual. Browser: manual Review reveals and moves with the controls only.
- **B (auto).** Unit: `front` → `revealed` on the front-hold timer; `revealed` → advance on the back-hold timer; Pause cancels both and Play re-arms the showing face; a tap on `front` reveals now and on `revealed` advances now; Skip advances without revealing **and does not raise exposure**. Browser: auto Review runs hands-free and pauses/resumes.
- **C (pacing settings).** Unit: the stored front/back durations (a **global** key) are read back after a reload; the default matches the confirmed "Normal" preset (§3a); the key is **not** `prefs.decks[id].mode`. Browser: changing a preset changes the observed front hold.
- **D (accessibility).** Unit: the player buttons are focusable and labelled; the card live region does not include the controls. Browser: tab reaches Reveal/Next/Previous/Pause.

## Test matrices (the redesign spec rows for #102)

1. **State × control** — `face(front|revealed) × flow(playing|paused) × pace(auto|manual)` → which controls are enabled and what each does; Previous disabled while auto is playing.
2. **Pace × audio** — `pace × speech on/off` for the reveal (silent hold vs speech-then-hold); the audio rows are #103's.
3. **Kid lock × pace** — `(auto, locked)` allowed inputs and exit; `(manual, locked)` likewise; owned by #106.
4. **Ledger & progress** — a Review session raises exposure and leaves mastery/`weight` unchanged; no scored record is written.

## Constraints            (only those not in AGENTS.md)

- No new dependencies; reuse `RouteController`/`RecallEngine`, the existing tokens and the `sensory-flash` route. No raw colours; 12px floor.
- The engine stays client-side; the Worker is not involved.
- `prefs.decks[id].mode` (strictness) is untouched (#112); any new Review preference uses a **new** key.
- Review stays unscored (`weight`/mastery unchanged) and the auto Review sprint stays uncelebrated (#111).

## Resolved (2026-12-23)

- **Pacing preference:** a **global learner default** (new key, working name `prefs.review`), with a per-session override; never `prefs.decks[id].mode` (#112).
- **Skip:** a skipped card does **not** count as exposure.
- **Pacing defaults:** re-tune per §3a — keep 2.0s/0.7s/2.0s as a "Fast" preset, default to a longer "Normal" (~3–4s front, ≈5–7s back).
- **Auto vs manual:** **in memory per session** for now; a stored default is a later card if wanted.
- **Previous across a Sprint boundary:** **#111's** call, not this card's.

## Open questions

- None blocking. The default durations (§3a) are a recommendation for Tope to confirm when the stories are built.

## Implications

- **Exposure semantics.** Excluding a skip from exposure means "cards dealt" and "cards seen" can diverge; #25's exposure count must be written on **reveal**, not on the card event (today `recordSeen` fires on every card event, `js/app.js:1021`). This is the one behavioural change beyond the player.
- **A new preference key.** `prefs.review` is additive; it must not touch the strictness key `prefs.decks[id].mode` (#112) and should be covered by the #112 guard.
- **`beginRun` must stop forcing Review to Zen** (`js/app.js:632`) for a gated Review sprint to exist — but the run rule itself is **#111**, so #111 owns that change and this card must not pre-empt it.
- **Accessibility (#80).** New focusable controls must not sit inside the card's `aria-live` region, or the screen reader will read button labels as card content (R15).
- **Kid lock (#106).** The player must expose which controls the lock disables (auto-paced, no tap-to-advance, no buttons); the lock is a layer, not a route (#29).
- **No scored effect.** Review still writes no mastery/`weight`; the ledger and grading are untouched (#112 regression).

## Build

- Not started. This spec is the design for epic **#102**; the split above is a proposal pending Tope's confirmation, then the stories move to Ready and are built one at a time (spec each, per `AGENTS.md`).
