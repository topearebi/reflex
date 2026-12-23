# #102: Review — exposure, auto/manual pacing, Reveal/Next/Previous

Status: **draft (open questions answered 2026-12-23; independent review r4 APPROVED; revised after the story-card reviews, r5–r8)** · Epic #102 · Last verified against: repo `main` `9638cfe` (v50)
Decisions: `docs/decisions/0010-modes-drill-and-review.md` (Review absorbs the card: front then back, auto or manual pacing, Reveal/Next/Previous; no typing, no grading; an auto Review sprint is not celebrated).
Related: #99 (modes and runs) · #100 (faces: front/answer/hint) · #103 (audio by slot; replay) · #106 (kid lock) · #111 (the uncelebrated Review sprint) · #25/#26 (exposure) · #112 (no mode migration) · #33/#34 (extends) · #55.
Reviews: `records/reviews/2026-12-23-102-review-player-spec-design-answers-and-the-paci-claude-sonnet-5-5.md` …`-4.md` (spec r1–r4, r4 **APPROVE**), `…-story-cards-gemini-4-argon.md` (cards r1), `…-the-four-story-cards-114-117-aga-claude-sonnet-5-5.md` and `…-2.md` (cards r2–r3) — all CHANGES NEEDED; findings applied below.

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

## How it happens now    (files and lines, checked in the code at `9638cfe`, v50)

Two collaborators own a Review session (`DESIGN_NOTES.md` §2.10): the app's **`RecallEngine`** deals every card (`js/engine.js`), and **`RouteController`** owns the stage (`js/routes.js`) — each engine `card` event hands the card to `routeController.mountCard(card)`, and the route's `advance` event asks the engine for the next card.

- **Mode entry.** `js/routes.js:78-86` — `MODES` lists Review with `routes: [SENSORY_FLASH]`, `tag: "exposure"`, and **`optionLabel: null`, `options: []`** (no variant control today). `ROUTE_BLURBS` (`:39-46`) gives it "Front then back: see and hear the card; not scored."
- **Staging.** `js/routes.js:438-444` — on `mountCard`, Review sets `phase = "answering"` and starts a fixed **2.0s** timer (`PACING_COUNTDOWN_MS = 2000`, `:177`); the card lands silently (no audio on mount). `handlePacingTimeout` (`:609-612`) fires `revealCard("pacing-timeout")`. (This spec's `front` is the code's `answering` phase; `playing`/`paused` is a new axis the code does not have today.)
- **Reveal.** `js/routes.js:560-569` — `revealCard` sets `phase = "revealed"`, speaks once (`audio.playCurrent(card, "reveal")`) and calls `scheduleAdvance`.
- **Auto hop.** `js/routes.js:575-607` — `scheduleAdvance` arms the ceiling `REVEAL_MAX_MS = 4000` (`:183`) while it waits for the utterance; when speech settles it **clears the ceiling and arms the hold** (`REVEAL_HOLD_MS = 700`, `:181`, or `REVEAL_SILENT_HOLD_MS = 2000`, `:182` when muted/unsupported), and if the ceiling fires first it advances immediately (`arm(0)`, `:587-590`). So the ceiling **caps the speech-settle wait** and the hold is added **after** it. There is **no pause** and **no way to change these durations**.
- **Tap surface.** `js/routes.js:539-557` — `handleTapSurface`: a tap while `answering` reveals now; a tap while `revealed` advances now (cancels the pending hop); taps are debounced **200ms**. Bound to `#sensoryTapSurface` (`js/app.js:310-314`), a `position: fixed; inset: 0; z-index: 20` **sibling** overlay (`index.html:150-155`, `css/app.css:1211-1227`). A **separate** `#stage` click listener (`js/app.js:424-430`) toasts "Hold 2 seconds to unlock" for any click on `SENSORY_FLASH` outside `#sensoryTapSurface`/`#safetyLockGlyph`.
- **Advance / exposure.** `js/routes.js:688-725` — `advanceCard` moves the queue and, for Review, banks **no** scored result (`#recordScored` skips `SENSORY_FLASH`, `:683-686`). `js/app.js:370-371` turns the route's `advance` into `engine.next()`. Exposure is **already Review-only**: `js/app.js:1016-1023` guards `this.store.recordSeen(card)` **and** the HUD counter `this.sessionCardsSeen++` behind `if (this.routeController.activeRoute === Routes.SENSORY_FLASH)`; **Drill never calls `recordSeen`**. What fires on every deal for all routes is `recordSeenToday` (`js/engine.js:220`), which feeds daily freshness (#54), not exposure (#26). The HUD reads `"N seen · M cards"` from `sessionCardsSeen` (`js/app.js:1179-1183`); `tests/integration.test.mjs:217-236` pins `recordSeen(card)` within 220 chars of `sessionCardsSeen++` **on mount**.
- **Cloze leak.** `RecallEngine.#prepareCard` (`js/engine.js:143-153`) attaches `card.cloze` regardless of route, so on a sentence deck the app renders a live typing `<input class="cloze-input">` in `#cardPrompt` and focuses it (`js/app.js:1026-1050`), and `js/app.js:1005`/`:1067` re-enable and focus `#answerInput` — **even on `SENSORY_FLASH`**.
- **Rendering lives on the engine.** The app renders prompt/hint/image and resets controls only in the `engine` `"card"` handler (`js/app.js:991-1068`), **not** on `routeController`'s `"card-mounted"` (`:374-388`); raw `store.pool()` cards carry no runtime `prompt`/`answer`/`subtitle`/`speech`/`image` until projected in `RecallEngine` (`js/engine.js:67-92`). `App.setCardImage(card)` aborts whenever `this.engine?.card?.id !== cardId` (`js/app.js:1924-1934`).
- **No history.** `RecallEngine` (`js/engine.js`) has **no Previous / history**: `pick()` (`:169-195`) and `next()` (`:204-224`) take **no arguments** and only deal forward (excluding `this.card.id` when `pool.length > 1`).
- **Chrome.** `js/app.js:441-490` — `applyRouteChrome` makes `.topbar` (which holds `#btnPractice` and `#btnSettings`) **inert and hidden** on `SENSORY_FLASH` even when not locked, so the only exit is the 2s hold on `#safetyLockGlyph` (`safety-unlocked` → `showHomeHub()`). The pacing bar's fill hardcodes `animation: pacingDeplete 2000ms linear forwards` (`css/app.css:1286`).
- **Run axis.** `js/app.js:630-639` — `beginRun()` **forces Review to Zen** (`sprint = runMode === "sprint" && route !== SENSORY_FLASH`); the gated/uncelebrated Review sprint is **#111**.
- **State.** `js/state.js:726-743` holds `prefs.run`; `js/state.js:557` shallow-merges a saved state (`{ ...emptyState(), ...parsed }`), so an old save has `prefs.review === undefined`; `mergeData` (`js/state.js:1160`) does not sync top-level `prefs.*`. There is **no** stored pacing preference, and `prefs.decks[id].mode` is the **strictness** key and must not be repurposed (#112).

**Gaps against the card.** Today Review is a single fixed loop (2.0s front → speak → 0.7s/2.0s hold → next). It has **no manual pacing, no Next/Previous, no skip, no pause, no Reveal button, and no configurable timings**, it is **forced to Zen**, and it **leaks a typing input on sentence decks**. Faces (#100), audio-by-slot (#103) and the kid lock (#106) are separate epics and are referenced, not rebuilt here.

## Design

### 1. The player model — explicit states (guards R13)

Model Review as two axes, not a pile of timers:

| Axis | Values | Meaning |
|---|---|---|
| **Face** | `front` → `revealed` | `front` (the code's `answering`) shows the cue; `revealed` shows the whole card + audio (#100/#103) |
| **Flow** | `playing` \| `paused` | whether the auto timers are armed (manual has no timers, so flow is always effectively paused) |

- **Manual pace:** the card sits on `front` until the learner acts (tap / **Reveal**). After a reveal it stays until the learner moves (**Next** / **Previous**).
- **Auto pace:** `front` arms one timer (the **front hold**); on expiry → `revealed` + audio; `revealed` arms the **back hold**; on expiry → advance.
- **Pause** cancels both auto timers, **stops any speech in flight**, and freezes the current face; **Play** re-arms the timer for the face showing (it does not re-fire a reveal already passed). Play on `revealed` after a Pause uses the **silent** hold (no speech will settle).
- **Tap-early** (auto **while playing** only): a tap on `front` reveals now; a tap on `revealed` advances now. While **paused** a tap does nothing (use the buttons).
- **Previous is blocked while auto is playing** — pause first (R13). In **manual** and in **auto-paused**, Previous is available.
- **Skip** advances without revealing and does **not** count as exposure (Tope, 2026-12-23).

### 1a. Previous semantics — the history lives on `RecallEngine`

The app renders a card only on the engine's `"card"` event, and `setCardImage` keys off `engine.card.id` (see "How it happens now"). So the **history belongs to `RecallEngine`**, not `RouteController` — otherwise a revisited card would not be projected (Format-2 → `prompt`/`answer`/`subtitle`), would not re-render, and its image would not show.

- **Shape.** `RecallEngine` keeps a session **history list plus a cursor** (not a pop-stack) of projected cards; **`stepBack()` / `stepForward()`** move the cursor and re-emit `"card"` (so the app's existing renderer runs). **`next()`'s Drill behaviour and call signature are unchanged**; on **Review** it additionally appends the dealt card to history. The app calls **`engine.setHistory(route === SENSORY_FLASH)`** on a route change (`switchRoute`) **and after `engine.beginRun` on every run**; `engine.beginRun` clears the history but does **not** touch the flag, so a second Review run without a route change still records history, and **Drill never grows history**. A **new deal appends at the cursor and drops anything after it** (Skip, and a deal at the history end).
- **Cap and eviction.** The history is bounded to the current pool size (one pass). Eviction only happens when appending a new deal at the history end (`cursor === cap − 1`): index `0` is dropped and the cursor stays at `cap − 1`, pointing at the **newly dealt** card. It clears on a new run (`beginRun`), a deck change, or leaving the route. **The engine clears its history and `revealedIds` inside its own `deck-changed` listener, before it calls `next()`**, so the new deck's first card is not wiped. **`revealedIds` lives on the engine**, beside the history.
- **Face on return.** A revisited card always shows its **front** (`revealed: false`); returning does **not** auto-play audio. Pressing **Reveal** on it plays audio once, as on any first reveal.
- **Exposure on return.** A revisit does **not** re-count exposure; only a card's **first reveal in the session** counts (§4).
- **Skipped cards** enter the history (so Previous can reach them).
- **Stops at the first.** At the first entry, Previous is disabled (no wrap).
- **Forward.** `stepForward()` moves the cursor forward while a forward entry exists; at the end it deals from the pool. A card that has **left the pool** mid-session is skipped by `stepBack()`/`stepForward()` (the history is filtered to the current pool, applying `#cardHasPair` as `pick()` does). In a gated sprint, running out is **#111's** stop rule.
- **Advance wiring.** The app's `advance` handler (`js/app.js:370-371`) and the **Next** button call **`stepForward()`**, which deals only at the history end; an **auto-advance from a revisited card** also uses `stepForward()`, so it never truncates the forward history (today `advance` always calls `engine.next()`). The engine stores each entry's `_source` and projects it on a step (so role/blank changes cannot make it stale).

### 2. Controls

Controls are shown per **state**, not per pace:

| State | Controls |
|---|---|
| `front`, manual | **Reveal**, **Next** *(only with a forward entry)*, **Previous**, **Skip** |
| `revealed`, manual | **Next**, **Previous** |
| `front`, auto playing | *(tap-early)*, **Skip**, **Pause** |
| `revealed`, auto playing | *(tap-early)*, **Pause** |
| `front`, auto paused | **Reveal**, **Next** *(only with a forward entry)*, **Previous**, **Skip**, **Play** |
| `revealed`, auto paused | **Next**, **Previous**, **Play** |

| Control | Does |
|---|---|
| **Reveal** | reveal the whole card + audio (same as the tap) |
| **Next** | move the cursor forward through the history; at the history end, deal a new card |
| **Previous** | back one entry; **stops at the first** (no wrap) |
| **Skip** | **deal a new card now**, truncating any forward history; never reveals; not exposure |

- The whole-stage tap surface stays (the hands-free affordance). The buttons live in their **own layer above `#sensoryTapSurface`** (`z-index` above `20`). Because the surface is a **sibling overlay**, a button click does **not** bubble through it — but it **does** reach the `#stage` click listener (`js/app.js:424-430`), which would toast "Hold 2 seconds to unlock". So a player-button click must **neither** invoke `handleTapSurface` **nor** trigger that toast (stop propagation before `#stage`, or exclude the player layer from the stage handler).
- **In manual, a tap on `revealed` does nothing** (tap only reveals); moving is the buttons' job. Tap-to-advance is an **auto-playing-only** shortcut.
- **Skip and Next are distinct**: Next walks the session history forward; Skip **always deals a fresh card** and truncates the forward history. On `front`, Next is shown **only when a forward entry exists** (otherwise it would duplicate Skip); Skip is always shown.
- **Manual is timer-free:** `pace` is owned by `RouteController`; in manual `mountCard`/`revealCard` arm **no** timers (no auto-reveal, no auto-advance), and the **pacing bar and the auto controls are hidden**. The tap-surface hint text is set per pace ("Tap to reveal" in manual; "Tap to reveal / advance" in auto).
- Under a **kid lock** (#106) the lock forces **auto and flow `playing`** (so a locked manual session cannot dead-end), disables tap-to-advance and the player buttons; the 2s hold is the only exit. **Until #106 lands, the kid launch forces auto** so a locked manual session cannot dead-end.

### 3. Pacing configuration

**Pacing is not a `MODES` option.** Review has a single route (`Routes.SENSORY_FLASH`), and `renderModeCards` uses the option's `route` as the radio `value`/`checked` key (`js/app.js:1585,1590`; Drill's two Blank chips work only because they map to two routes). An auto/manual `MODES` option would give both chips the same value, break the radio, and flip `.mode-card[data-mode="review"]` from a `<label>` to a `<div>` (`js/app.js:1548`), breaking #108/#109's browser specs. Instead:

- **Auto/Manual is a control beside the run control** (Zen/Sprint) on the `#28` practice surface — a second small segmented control, not a mode option. It is **in memory per session** for now (Tope, 2026-12-23); a stored default is a later card. `MODES`'s Review entry stays `optionLabel: null, options: []`.
- **The preset selector and custom inputs live in Settings → Session Preferences** (`#panelOptions`, `index.html:378-393`, beside audio/hints) — the practice surface's topbar is **inert during Review** (`applyRouteChrome`), so settings cannot be reached mid-session anyway; the choice is made before entering Review.
- Three durations, matching today's behaviour: the **front hold** (auto), the **back hold after speech** and the **back hold when silent**. A preset sets all three.

| Preset | front hold | back hold (after speech) | back hold (silent) |
|---|---|---|---|
| **Classic (default)** | 2.0s | 0.7s | 2.0s |
| **Normal** (provisional) | 3.5s | 1.5s | 3.5s |
| **Slow** (provisional) | 5.0s | 3.0s | 6.0s |

- **Presets first, then a custom value** (guards the config-sprawl risk, #99 premortem 3). The global default is **edited directly** — there is **no per-session override**.
- Stored as a **global learner default** under a **new** key `prefs.review`, never `prefs.decks[id].mode` (#112). Shape: `{ preset, custom: { front, afterSpeech, silent } }`, values in **seconds**. Every value is **clamped uniformly to 0.5–15s** (no preset bypass). A slot that is **non-finite or `<= 0` is rejected and falls back to the Classic value for that slot**. An **unknown preset id**, a **non-object `prefs.review`**, or an old save with no `prefs.review` all load **Classic** (`js/state.js:557` shallow-merges).
- **The pacing bar must track the front hold**: bind `animation-duration` to the configured front hold (`css/app.css:1286` hardcodes `2000ms` today), so Normal/Slow/Custom do not empty the bar early.
- **`REVEAL_MAX_MS` needs no change.** The code already caps only the **speech-settle wait** (`scheduleAdvance` clears the ceiling when speech settles, then arms the hold) and advances immediately if it fires (`arm(0)`); the hold is added **after**. So #116 does **not** re-scope it. **Known limit:** if speech runs past `REVEAL_MAX_MS`, the ceiling fires `arm(0)` and the hold is skipped — accepted (only a stuck utterance).
- **Default is Classic**, so existing users see no change (the `REVEAL_MAX_MS` behaviour is unchanged).

### 3a. Pacing defaults and the learning literature

Tope (2026-12-23): "Pacing defaults are fine unless learning research contradicts this or there are generally accepted optimal exposure times in the literature." There is **no single accepted optimal exposure time** for this interaction, and — read fairly — the literature does **not clearly contradict** today's defaults:

- **Presentation rate has an inverted-U ("Goldilocks") shape**, best at **~4s per item** and worse at **1s** and **16s** (Verkoeijen & Delaney, *J. Exp. Psychol.: LMC* 2011; *Q. J. Exp. Psychol.* 2014). **But this is the per-item total with total study time equated across conditions** — a time-allocation paradigm, not a fixed-card session. Today's per-card total is **~4.0s on the silent path** (2.0s front + 2.0s back) — i.e. **already at the cited optimum** — and `2.0s + speech + 0.7s` on the speech path. The 16s falloff is a study-time-allocation artefact that does not transfer to a fixed number of cards.
- **Delaying the reveal/feedback can help retention** (face–name, *Memory & Cognition* 2011; variable delay helps most, *Memory & Cognition* 2014; a 600ms cue→target gap beats simultaneous, Ph.D. diss. 2023, **weak source**). **But these effects require a retrieval attempt** before the feedback; hands-free Review does nothing to make the learner try, so they apply only to the extent the learner covertly retrieves. They do **not** establish a longer front hold for Review.
- **Longer answer exposure helped** (answer shown 7s vs 2s, *Memory* 2017) — again after a retrieval attempt, so the same caveat applies.
- **Self-pacing beats imposed fixed pacing** for retention, though learners can also go too fast (Tullis & Benjamin, *J. Mem. Lang.* 2011, moderate; Sage et al., *JITE: Research* 2016, **weak ed-tech venue**). → offering **manual** pacing is well-supported; **auto** is a hands-free convenience, not a learning superior (supports R3: Drill stays the default).
- **Caveats.** Adult lab samples with paired associates, not a hands-free audio Review (possibly used by children, per the kid lock). The numbers are directional at best.

**Recommendation (conservative reading of Tope's condition).** Ship the **presets**, keep **Classic** (today's values) as the default, and mark **Normal** and **Slow** provisional — revisit after trial data. **Normal** (7s total on the silent path) and **Slow** (11s) sit **deliberately away** from the cited ~4s optimum: they are for learners who want more time, not a claim of better learning. The evidence does not justify changing the default now.

### 4. Boundaries

- **Faces (#100):** Review configures the **front** (+ optional hint) and reveals the card. **Until #100 lands, "reveal" means today's behaviour** — unhide `#cardReveal` with `card.answer || card.script` (`js/app.js:409-411`); rendering *all* Format-2 fields is #100's, not this epic's.
- **No typing in Review.** The cloze `<input>` and any input focus must be **suppressed on `SENSORY_FLASH`** (`js/engine.js:143-153` attaches `card.cloze` regardless of route; `js/app.js:1005,1026-1050,1067` render/focus inputs) — Review is "no typing, no grading". On a sentence deck the Review front shows the **sentence with the blank as a gap** (the target removed via the cloze helper — neither raw `{{c1::}}` markup nor the filled answer), and `has-cloze` is **not** set on Review. This is a shared-code guard the cards own.
- **Audio (#103):** the card lands silent; audio plays **at the reveal** (unchanged here). Replay is #103's. **Pause must also abort a `playCurrent()` that is still awaiting** (`js/audio.js:391-409` leaves `activeAbort` null during the await); `scheduleAdvance` must check `flow === "playing"`, not only `phase === "revealed"`.
- **Kid lock (#106):** forces **auto and `playing`**; the lock disables tap-to-advance (and the player buttons); the 2s hold is the only exit. Engaging it mid-session — on a `front` card or while paused — must set flow to `playing` and arm the timers.
- **Runs (#111):** a gated Review sprint deals N and stops **without** the summary; this card does not touch the run rule.
- **Exposure (#25/#26):** `recordSeen` is **already Review-only** (`js/app.js:1016-1023`); Drill is untouched. This epic changes only **when** it is written — on the route's **reveal** signal, once per card per session (a session `revealedIds` set that **clears with the history**: a new run, a deck change, leaving the route). The HUD counter `sessionCardsSeen` (`js/app.js:1179-1183`) and the source-assertion test `tests/integration.test.mjs:217-236` must move with it (a skipped card must not inflate `"N seen"`), and must **reset together with `revealedIds`** (the counter currently resets only on a route change into Review).
- **Skip re-deal rule:** a skipped card is **not** marked seen, so it is re-eligible — but never as the immediate next card: `pick()` already excludes `this.card.id` — the cursor card after `stepBack()` — guarded by `pool.length > 1` (`js/engine.js:174,186`), so **no new parameter is needed** and a 1-card pool still deals. (A skip still calls `recordSeenToday` via `next()`, lowering daily freshness — accepted.)
- **Teardown.** Leaving Review via the safety hold calls `showHomeHub()` (`js/app.js:390-401, 579-590`) without `switchRoute`, so "leaving the route" must **also** clear the history, `revealedIds` and the timers there. A deck change (`store.setDeck`) must not wipe the new deck's first card: the engine clears its history and `revealedIds` **inside its own `deck-changed` listener, before `next()`** (`js/engine.js:37-42`).

## Stories → cards      (confirmed by Tope 2026-12-23)

#102 is an epic; each story below is a card that must meet Ready on its own.

| Card | Covers |
|---|---|
| **#114. Review player shell (manual + the pace control)** | §1 manual states; §1a engine-owned history + Previous semantics; §2 control-per-state table, the button-layer rule (no tap/toast), Skip vs Next; the **Review-only exposure-on-first-reveal** move (§4) incl. the HUD and the test; **suppress cloze input/focus in Review**; the Auto/Manual control (defaults to today's auto) |
| **#115. Review auto pacing** | §1 auto states; Pause/Play (incl. aborting an in-flight `playCurrent` and `flow`-gated advance); tap-early; Skip in auto; the pacing bar |
| **#116. Review pacing settings** | §3 presets (Classic default) + custom durations in **Settings → Session Preferences**; the global key, the uniform clamp/fallback rule, the old-save default; binding the pacing bar to the front hold |
| **#117. Review accessibility** | R15 — focus/ARIA, the card `aria-live` not reading control labels, focus retention across state changes (with #80) |

Dependencies: **#114** first; **#115** blocked by #114; **#116** blocked by #115; **#117** blocked by #114 and #115. All depend on **#108** (done).
**Not this epic:** the auto Review **sprint size/stop** is **#111**; the **kid lock** is **#106**; the **faces** are **#100**; **audio/replay** is **#103**.

## Tests                (one per criterion; criteria live on the cards)

- **#114 (manual + Previous).** Unit: from `front`, Reveal → `revealed` with the whole card + one `playCurrent(card,"reveal")`; Next/Previous move the engine cursor and re-emit `"card"` (so the prompt/answer/image re-render); Previous **stops at the first** (no wrap); a revisited card shows its **front**, does **not** auto-play audio, does **not** re-count exposure, and its **image still renders** (`engine.card` is the revisited card); **Skip always deals a fresh card and truncates the forward history, while Next walks it**; the history is capped (eviction only at the end; cursor stays on the new card) and clears on a new run, a deck change and leaving the stage; a **skipped** card enters the history and is never the immediate next card. Unit: exposure is written on Review's **first reveal** and **not** on a skip/revisit/second deal, and **Drill's `recordSeen` is unchanged**; the HUD counter matches; `tests/integration.test.mjs` moves with it. Unit: a **button click does not invoke `handleTapSurface` and does not toast**; in manual a tap on `revealed` does nothing; the cloze input and input focus are **absent on `SENSORY_FLASH`**, a sentence-deck front shows the sentence with the blank as a **gap** and no `has-cloze`; **manual arms no timers** (no auto-reveal/advance after 4s); `next()`'s Drill behaviour is unchanged and **Drill grows no history**. Browser: manual Review reveals and moves with the controls only; a 1-card and a 2-card pool survive `Previous`-then-`Skip`.
- **#115 (auto).** Unit: `front` → `revealed` on the front-hold timer; `revealed` → advance on the back-hold timer; Pause cancels both and **stops speech (including an in-flight `playCurrent`)**, Play re-arms the showing face (**on `revealed`, the silent hold**); a tap on `front` reveals now and on `revealed` advances now **while playing**, and does nothing **while paused**; **Previous/Reveal/Next are blocked while playing and available when paused, and stepping while paused keeps flow `paused` and arms no timer**; Skip in auto advances without revealing, does not raise exposure, and is **hidden on `revealed`**. Browser: auto Review runs hands-free and pauses/resumes; the pacing bar shows in auto-playing and hides in manual/paused.
- **#116 (pacing settings).** Unit: the stored durations (a **global** key) read back after a reload; **Classic values survive load**; the default is **Classic**; the key is **not** `prefs.decks[id].mode`; every value is **clamped uniformly to 0.5–15s**, a `<= 0`/NaN slot falls back to the Classic slot, and an **unknown preset id or a non-object `prefs.review` loads Classic**; an old save with no `prefs.review` loads Classic. Browser: changing a preset changes the observed front hold **and the pacing bar's animation-duration**.
- **#117 (accessibility).** Unit: each control has an accessible name and sits **outside** `#card`'s live region; focus is retained across a state change (e.g. activating Reveal moves focus to Next; Previous at the first entry uses `aria-disabled`, not a skipped `<button disabled>`). Browser: tab reaches the controls **in each relevant state** (manual, auto-playing, auto-paused) across all six controls; a screen-reader pass is recorded **on #117**.

## Test matrices (the redesign spec rows for #102)

1. **State × control** — the six rows of §2: `face(front|revealed) × flow(playing|paused) × pace(auto|manual)` → which controls are enabled and what each does; Previous blocked while auto is playing; a tap on `revealed` does nothing in manual and nothing while paused.
2. **Pace × audio** — `pace × speech on/off` for the reveal; Pause aborts in-flight speech; the audio rows are #103's.
3. **Kid lock × pace** — the lock forces auto and `playing`; `(auto, locked)` allowed inputs and exit; a locked manual session cannot dead-end; owned by #106.
4. **Ledger & progress** — a Review session raises exposure on the **first reveal only** and leaves mastery/`weight` unchanged; no scored record; **Drill's exposure is unchanged**.

## Constraints            (only those not in AGENTS.md)

- No new dependencies; reuse `RouteController`/`RecallEngine`, the existing tokens and the `sensory-flash` route. No raw colours; 12px floor.
- The engine stays client-side; the Worker is not involved.
- `prefs.decks[id].mode` (strictness) is untouched (#112); any new Review preference uses a **new** key.
- Review stays unscored (`weight`/mastery unchanged) and the auto Review sprint stays uncelebrated (#111).
- `REVEAL_MAX_MS` is **unchanged** (the code already caps the speech-settle wait and adds the hold after).
- Any change under `js/`, `css/` or `index.html` bumps the shared release number (#112 reminder in AGENTS.md).

## Resolved (2026-12-23)

- **Pacing preference:** a **global learner default** (`prefs.review`), edited in Settings → Session Preferences (no per-session override); never `prefs.decks[id].mode` (#112).
- **Auto/Manual:** a control **beside the run control**, not a `MODES` option; **in memory per session** for now.
- **Skip:** does **not** count as exposure; never the immediate next card.
- **Pacing defaults:** keep **Classic** (today's values) as the default; ship **Normal** and **Slow** as provisional presets (§3a).
- **Previous across a Sprint boundary:** **#111's** call, not this card's.

## Open questions

- None blocking. The **Normal**/**Slow** numbers (§3) are provisional and can be settled when #116 is built.

## Implications

- **Exposure (Review-only, already).** `recordSeen` is already gated to Review (`js/app.js:1016-1023`); this epic only moves **when** it fires (first reveal). The HUD counter and `tests/integration.test.mjs:217-236` move with it.
- **A new preference key.** `prefs.review` is additive; it must not touch `prefs.decks[id].mode` (#112) and should be covered by the #112 guard; `mergeData` does not sync top-level `prefs.*` (a sync caveat).
- **`beginRun` must stop forcing Review to Zen** (`js/app.js:632`) for a gated Review sprint to exist — **#111** owns that change; this epic must not pre-empt it.
- **Accessibility (#80).** New focusable controls must not sit inside the card's `aria-live` region (R15), and focus must be retained when a control hides/disables.
- **Kid lock (#106).** Forces auto and `playing`; engaging mid-session must arm the timers; the lock is a layer, not a route (#29).
- **No scored effect.** Review still writes no mastery/`weight`; the ledger and grading are untouched (#112 regression).

## Build

- **#114 (manual player) built:** `specs/114-review-manual-player.md`, branch `opencode/114-review-manual-player` (base `4d6ba51`, v50 → **v51**). Manual pace, the engine-owned history, first-reveal exposure, cloze suppression and the Auto/Manual control. `npm test` 370 · lint clean · `npm run test:browser` 93. Independent review APPROVE (claude-sonnet-5-5; first pass CHANGES NEEDED — a Drill `advance` double-deal and missing behavioural tests — fixed and re-approved). A visible change to the live app: it waits for Tope before the merge.
- **#115–#117 merged** to `main` (v52 → v54): auto pacing, pacing settings, and the accessibility pass.
- **#118 (face toggle) built:** `specs/118-review-face-toggle.md`, branch `opencode/118-review-face-toggle` (base `ddeac58`, v54 → **v55**). Manual Review's card is a toggle: `RouteController.hideCard()` + a `card-hidden` event, a manual tap on the revealed back cues the front, and the primary control reads Reveal/Cue and stays visible (auto unchanged). `npm test` 437 · lint clean · full `npm run test:browser` 122 green. Independent review pending. A visible change to the live app: it waits for Tope before the merge.
- Not started beyond #118. This spec is the design for epic **#102**; the four stories (#114–#117) are built and the dogfood follow-up #118 is built on its branch.
