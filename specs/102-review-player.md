# #102: Review — exposure, auto/manual pacing, Reveal/Next/Previous

Status: **draft (open questions answered 2026-12-23; revised after independent review r1; re-review pending)** · Epic #102 · Last verified against: repo `main` `3d5d46c` (v50)
Decisions: `docs/decisions/0010-modes-drill-and-review.md` (Review absorbs the card: front then back, auto or manual pacing, Reveal/Next/Previous; no typing, no grading; an auto Review sprint is not celebrated).
Related: #99 (modes and runs) · #100 (faces: front/answer/hint) · #103 (audio by slot; replay) · #106 (kid lock) · #111 (the uncelebrated Review sprint) · #25 (exposure) · #33/#34 (extends) · #55.
Review: `records/reviews/2026-12-23-102-review-player-spec-design-answers-and-the-paci-claude-sonnet-5-5.md` (r1, CHANGES NEEDED — findings applied below).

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
- **Staging.** `js/routes.js:438-444` — on `mountCard`, Review sets `phase = "answering"` and starts a fixed **2.0s** timer (`PACING_COUNTDOWN_MS = 2000`, `:177`); the card lands silently (no audio on mount). `handlePacingTimeout` (`:609-612`) fires `revealCard("pacing-timeout")`. (This spec's `front` is the code's `answering` phase; `playing`/`paused` is a new axis the code does not have today.)
- **Reveal.** `js/routes.js:560-569` — `revealCard` sets `phase = "revealed"`, speaks once (`audio.playCurrent(card, "reveal")`) and calls `scheduleAdvance`.
- **Auto hop.** `js/routes.js:575-607` — `scheduleAdvance` advances when the utterance settles after `REVEAL_HOLD_MS = 700` (`:181`), or after `REVEAL_SILENT_HOLD_MS = 2000` (`:182`) when muted/unsupported; `REVEAL_MAX_MS = 4000` (`:183`) is a **ceiling on the whole wait** if speech never settles (`:587-590`). There is **no pause** and **no way to change these durations**.
- **Tap surface.** `js/routes.js:539-557` — `handleTapSurface`: a tap while `answering` reveals now; a tap while `revealed` advances now (cancels the pending hop); taps are debounced **200ms**. Wired at `js/app.js:310-312` to `#sensoryTapSurface` (`index.html:150-155`), which covers the whole stage (`css/app.css:1211-1214`, `z-index: 20`).
- **Advance / exposure.** `js/routes.js:688-725` — `advanceCard` moves the queue and, for Review, banks **no** scored result (`#recordScored` skips `SENSORY_FLASH`, `:683-686`). `js/app.js:370-371` turns the route's `advance` into `engine.next()`. Exposure is written on each card event (`this.store.recordSeen(card)`, `js/app.js:1021`) — for **every** route, not just Review.
- **No history.** `RecallEngine` (`js/engine.js`) has **no Previous / history**: it only picks forward (`pick()` `:169-195`, `next()` `:204-224`). There is no card-back mechanism to reuse.
- **Chrome.** `js/app.js:441-490` — `applyRouteChrome` shows `#pacingBar`/`#sensoryTapSurface`/`#sensoryHud`, hides the topbar and stats (inert), and disables the typing input; `updateSpeakButton` (`:497-503`) hides the speaker button on Review. Wake Lock is requested on entry (`js/routes.js:287-291`).
- **Run axis.** `js/app.js:630-639` — `beginRun()` **forces Review to Zen** (`sprint = runMode === "sprint" && route !== SENSORY_FLASH`), so a Review run is endless today; the gated/uncelebrated Review sprint is **#111**.
- **State.** `js/state.js:726-743` holds `prefs.run` (`runMode`/`sprintSize`). There is **no** stored pacing or reveal preference, and `prefs.decks[id].mode` is the **strictness** key (#100/#101) and must not be repurposed (#112).

**Gaps against the card.** Today Review is a single fixed loop (2.0s front → speak → 0.7s/2.0s hold → next). It has **no manual pacing, no Next/Previous, no skip, no pause, no Reveal button, and no configurable timings**, and it is **forced to Zen**. Faces (#100), audio-by-slot (#103) and the kid lock (#106) are separate epics and are referenced, not rebuilt here.

## Design

### 1. The player model — explicit states (guards R13)

Model Review as two axes, not a pile of timers:

| Axis | Values | Meaning |
|---|---|---|
| **Face** | `front` → `revealed` | `front` (the code's `answering`) shows the cue; `revealed` shows the **whole card + audio** (#100/#103) |
| **Flow** | `playing` \| `paused` | whether the auto timers are armed |

- **Manual pace:** the card sits on `front` until the learner acts (tap / **Reveal**). After a reveal it stays until the learner moves (**Next** / **Previous**).
- **Auto pace:** `front` arms one timer (the **front hold**); on expiry → `revealed` + audio; `revealed` arms the **back hold**; on expiry → advance.
- **Pause** cancels both auto timers, **stops any speech in flight**, and freezes the current face; **Play** re-arms the timer for the face showing (it does not re-fire a reveal already passed).
- **Tap-early** (auto only): a tap on `front` reveals now; a tap on `revealed` advances now.
- **Previous is blocked while auto is playing** — pause first (R13). In **manual** and in **auto-paused**, Previous is available.
- **Skip** advances without revealing and does **not** count as exposure (Tope, 2026-12-23).

### 1a. Previous semantics

`RecallEngine` has no history, so the player owns one:

- **Owner.** `RouteController` keeps a session **history stack** of the cards it has mounted (card id + the face last shown). Previous pops it; it does not deal a new card.
- **Face on return.** A revisited card shows its **front** (the cue), so the learner re-reveals deliberately. Audio does **not** replay on return (replay is #103's).
- **Exposure on return.** A revisit does **not** re-count exposure (see §4); only the first reveal of a card counts.
- **Stops at the first.** At the first card, Previous is disabled (no wrap).
- **Forward after a revisit.** Next moves forward through the history while a "future" exists; at the end of the history, Next resumes dealing from `engine.next()`. In a gated sprint, running out of cards is **#111's** stop rule.
- **Reset.** The history clears on a new run (`beginRun`), a deck change, or leaving the route.

### 2. Controls

| Control | Shown | Does |
|---|---|---|
| **Reveal** | manual, on `front` | reveal the whole card + audio (same as the tap) |
| **Next** | manual and auto-paused, on `revealed` | advance (forward through history, else deal) |
| **Previous** | manual and auto-paused, on `revealed` | go back one card; **stops at the first** (no wrap) |
| **Skip** | both paces, on `front` | advance without revealing; not exposure |
| **Pause / Play** | auto only | freeze / resume the flow (see §1) |
| **Replay** | — | owned by **#103**, not this card |

- The whole-stage tap surface stays (the hands-free affordance). The buttons live in their **own layer above it** (`z-index` above `20`) and **must not let a click bubble to `handleTapSurface`** (stop the event), or a button press would fire the tap action too; the 200ms debounce is not a substitute.
- **In manual, a tap on `revealed` does nothing** (tap only reveals); moving is the buttons' job. Tap-to-advance is an **auto-only** shortcut.
- The **pacing bar is hidden in manual** (nothing is counting down).
- Under a **kid lock** (#106) the lock forces **auto** (so a locked manual session cannot dead-end), disables tap-to-advance and the player buttons; the 2s hold is the only exit.

### 3. Pacing configuration

- The **front hold** is one duration (auto only). The **back hold** is defined **from the reveal**, one duration, with the spoken word allowed to extend it (the code's speech-settled vs silent distinction collapses into "at least as long as the speech"). The `REVEAL_MAX_MS` ceiling (`js/routes.js:587-590`) must be **raised above the configured back hold** (or removed) so a long hold is not cut short.
- **Presets first, then a custom value** (guards the config-sprawl risk, #99 premortem 3): a small set of named paces (e.g. Fast / Normal / Slow) is the primary control; a custom value is secondary. The global default is **edited directly** — there is **no per-session override**.
- Stored as a **global learner default** (working name `prefs.review`, Tope 2026-12-23), under a **new** key, never `prefs.decks[id].mode` (#112). Custom values are **clamped** (a sane min/max, e.g. 1–15s; NaN/0 rejected); an old save with no `prefs.review` loads the defaults.
- The auto/manual choice is Review's **variant** (like Drill's Blank): the `MODES` Review entry gains an `optionLabel` ("Pacing") and `options` (auto / manual), **in memory per session for now** (Tope 2026-12-23); a stored default is a later card if wanted.
- **Changing the default changes behaviour for existing users** (today's fixed 2.0s/0.7s/2.0s). Keep the default equal to today's values (see §3a) so the change is not silent.

### 3a. Pacing defaults and the learning literature

Tope (2026-12-23): "Pacing defaults are fine unless learning research contradicts this or there are generally accepted optimal exposure times in the literature." There is **no single accepted optimal exposure time** for this interaction, and — read fairly — the literature does **not clearly contradict** today's defaults. What it supports:

- **Presentation rate has an inverted-U ("Goldilocks") shape**, best at **~4s per item** and worse at **1s** and **16s** (Verkoeijen & Delaney, *J. Exp. Psychol.: LMC* 2011; *Q. J. Exp. Psychol.* 2014). **But this is the per-item total with total study time equated across conditions** — a time-allocation paradigm, not a fixed-card session. Mapped honestly, per-card total today is ~2.7s (2.0s front + 0.7s back), near the low end but **not** the 1s extreme; the 16s falloff is a study-time-allocation artefact that does not transfer to a fixed number of cards (more exposure per card is not penalised the same way).
- **Delaying the reveal/feedback can help retention** (face–name, *Memory & Cognition* 2011; variable delay helps most, *Memory & Cognition* 2014; a 600ms cue→target gap beats simultaneous, Ph.D. diss. 2023, **weak source**). **But these effects require a retrieval attempt** before the feedback; hands-free Review does nothing to make the learner try, so they apply only to the extent the learner covertly retrieves. They do **not** establish "a front hold is right in principle" on their own.
- **Longer answer exposure helped** (answer shown 7s vs 2s, *Memory* 2017) — again after a retrieval attempt, so the same caveat applies.
- **Self-pacing beats imposed fixed pacing** for retention, though learners can also go too fast (Tullis & Benjamin, *J. Mem. Lang.* 2011, moderate; Sage et al., *JITE: Research* 2016, **weak ed-tech venue**). → offering **manual** pacing is well-supported; **auto** is a hands-free convenience, not a learning superior (supports R3: Drill stays the default).
- **Caveats.** Adult lab samples with paired associates, not a hands-free audio Review (possibly used by children, per the kid lock); the back hold is also governed by how long the spoken word runs. The numbers are directional at best.

**Recommendation (conservative reading of Tope's condition).** Ship the **presets**, keep **today's values (2.0s front / 0.7s after-speech / 2.0s silent) as the default**, and mark the longer "Normal" (≈3–4s front, longer back) **provisional** — revisit it after trial data (a kid-lock user is not the adult lab sample). The evidence mildly favours a slightly longer front hold and a longer answer exposure; it does not justify changing the default now.

### 4. Boundaries

- **Faces (#100):** Review configures the **front** (+ optional hint) and always reveals the **whole card**; the answer is not typed. Face selection is #100's.
- **Audio (#103):** the card lands silent; audio plays **at the reveal** (unchanged here). Replay is #103's.
- **Kid lock (#106):** forces **auto**; the lock disables tap-to-advance (and the player buttons) so a child cannot rapid-skip; the 2s hold is the only exit.
- **Runs (#111):** a gated Review sprint deals N and stops **without** the summary; this card does not touch the run rule.
- **Exposure (#25):** a card counts once, on its **first reveal** in Review, and not at all on a skip or a revisit. Because `recordSeen` today fires on **every** card event for **all** routes (`js/app.js:1021`), this change must be **scoped to Review** — Drill's `recordSeen` is unchanged.

## Stories → cards      (proposed split; confirm with Tope)

#102 is an epic; each story below is a card that must meet Ready on its own. Proposed (next free IDs are #114+):

| Card | Covers |
|---|---|
| **A. Review player shell (manual + the pace selector)** | §1 manual states; §1a Previous semantics; §2 Reveal / Next / Previous / Skip and the button-layer rule; the **Review-only exposure-on-first-reveal** change (§4); the auto/manual selector (defaults to today's auto) |
| **B. Review auto pacing** | §1 auto states; Pause/Play (incl. stopping speech); tap-early; Skip in auto; the pacing bar |
| **C. Review pacing settings** | §3 presets + custom durations, the global key, clamping, the old-save default |
| **D. Review accessibility** | R15 — button focus/ARIA, and the card `aria-live` not reading control labels (with #80) |

Dependencies: **A** first (the selector and manual path); **B** after A; **C** after A; **D** with A/B. All depend on **#108** (the two-mode collapse, done).
**Not this epic:** the auto Review **sprint size/stop** is **#111**; the **kid lock** is **#106**; the **faces** are **#100**; **audio/replay** is **#103**.

## Tests                (one per criterion; criteria live on the split cards)

- **A (manual + Previous).** Unit: from `front`, Reveal → `revealed` with the whole card + one `playCurrent(card,"reveal")`; Next advances; Previous goes back and **stops at the first** (no wrap); a revisited card shows its **front** and does **not** replay audio or re-count exposure; history clears on deck change / new run. Unit: exposure is written on Review's **first reveal** and **not** on a skip or revisit, and **Drill's `recordSeen` is unchanged**. Browser: manual Review reveals and moves with the controls only.
- **B (auto).** Unit: `front` → `revealed` on the front-hold timer; `revealed` → advance on the back-hold timer; Pause cancels both and **stops speech**, Play re-arms the showing face; a tap on `front` reveals now and on `revealed` advances now; Skip advances without revealing **and does not raise exposure**. Unit: a **button click does not bubble to `handleTapSurface`** (no double action). Browser: auto Review runs hands-free and pauses/resumes; the pacing bar shows in auto and hides in manual.
- **C (pacing settings).** Unit: the stored front/back durations (a **global** key) are read back after a reload; the default equals today's values; the key is **not** `prefs.decks[id].mode`; a custom value is clamped and a NaN/0 is rejected; an old save with no `prefs.review` loads the defaults. Browser: changing a preset changes the observed front hold.
- **D (accessibility).** Unit: the player buttons are focusable and labelled; the card live region does not include the controls. Browser: tab reaches Reveal/Next/Previous/Pause; a locked manual session cannot dead-end (the lock forces auto).

## Test matrices (the redesign spec rows for #102)

1. **State × control** — `face(front|revealed) × flow(playing|paused) × pace(auto|manual)` → which controls are enabled and what each does; Previous disabled while auto is playing; a tap on `revealed` does nothing in manual.
2. **Pace × audio** — `pace × speech on/off` for the reveal (silent vs speech-extended hold); Pause stops speech; the audio rows are #103's.
3. **Kid lock × pace** — the lock forces auto; `(auto, locked)` allowed inputs and exit; a locked manual session cannot dead-end; owned by #106.
4. **Ledger & progress** — a Review session raises exposure on the **first reveal only** and leaves mastery/`weight` unchanged; no scored record is written; Drill's exposure is unchanged.

## Constraints            (only those not in AGENTS.md)

- No new dependencies; reuse `RouteController`/`RecallEngine`, the existing tokens and the `sensory-flash` route. No raw colours; 12px floor.
- The engine stays client-side; the Worker is not involved.
- `prefs.decks[id].mode` (strictness) is untouched (#112); any new Review preference uses a **new** key.
- Review stays unscored (`weight`/mastery unchanged) and the auto Review sprint stays uncelebrated (#111).
- `REVEAL_MAX_MS` must be raised above the configured back hold, or a long hold is silently cut short.

## Resolved (2026-12-23)

- **Pacing preference:** a **global learner default** (new key, working name `prefs.review`), edited directly (no per-session override); never `prefs.decks[id].mode` (#112).
- **Skip:** a skipped card does **not** count as exposure.
- **Pacing defaults:** keep **today's values** as the default; ship the longer "Normal" as a **provisional** preset (§3a).
- **Auto vs manual:** **in memory per session** for now; a stored default is a later card if wanted.
- **Previous across a Sprint boundary:** **#111's** call, not this card's.

## Open questions

- None blocking. The "Normal" preset's exact numbers (§3a) are provisional and can be settled when story **C** is built.

## Implications

- **Exposure semantics (Review-only).** Excluding a skip and counting a card once on first reveal means "cards dealt" and "cards seen" can diverge in Review; #25's count must move to the first reveal **for Review only**, or Drill changes too (today `recordSeen` fires on every card event, all routes, `js/app.js:1021`). A skipped card also stays "unseen" for dealing, so the engine's re-deal rule for skips must be stated (a small deck could otherwise skip-loop) — an open detail for story A/B.
- **A new preference key.** `prefs.review` is additive; it must not touch the strictness key `prefs.decks[id].mode` (#112) and should be covered by the #112 guard.
- **`beginRun` must stop forcing Review to Zen** (`js/app.js:632`) for a gated Review sprint to exist — but the run rule itself is **#111**, so #111 owns that change and this card must not pre-empt it.
- **Accessibility (#80).** New focusable controls must not sit inside the card's `aria-live` region, or the screen reader will read button labels as card content (R15).
- **Kid lock (#106).** The lock forces auto and disables the buttons and tap-to-advance; the lock is a layer, not a route (#29).
- **No scored effect.** Review still writes no mastery/`weight`; the ledger and grading are untouched (#112 regression).

## Build

- Not started. This spec is the design for epic **#102**; the split above is a proposal pending Tope's confirmation, then the stories move to Ready and are built one at a time (spec each, per `AGENTS.md`).
