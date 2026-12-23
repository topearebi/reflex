/**
 * js/routes.js — polymorphic route architecture for disparate pedagogical modes.
 *
 * Route 1: Reflex Sprint (Isolated Word/Character) - Prefix-free auto-advance, ghost input, 3s hesitation stumble.
 * Route 2: Contextual Cloze (Single Sentence Blank) - Fixed inline blank, phonetic/gloss match auto-advance.
 * Route 3: Variable Cloze (Dynamic Syntax Rotation) - Ledger-driven rotating blank, dynamic token alignment.
 * Route 4: Kid / Sensory Flash (Audio-First Touch Stage) - Fullscreen locked canvas, tap surface, pacing countdown, 2s hold safety exit.
 * Route 5: Strict Production (Native Script & IME) - Composition shielding, Enter submission, editable backspacing.
 */

import { evaluateInput, Modes, effectiveMode, isNativeInput } from "./normalizer.js";
import { generateCloze, renderCloze, hasLegacyCloze, isCJK } from "./cloze.js";

export const Routes = Object.freeze({
  REFLEX: "reflex",
  CONTEXT_CLOZE: "contextual-cloze",
  VARIABLE_CLOZE: "variable-cloze",
  SENSORY_FLASH: "sensory-flash",
  STRICT_PRODUCTION: "strict-production"
});

export const ROUTE_LABELS = Object.freeze({
  [Routes.REFLEX]: "Drill",
  [Routes.CONTEXT_CLOZE]: "Drill",
  [Routes.VARIABLE_CLOZE]: "Drill",
  [Routes.SENSORY_FLASH]: "Review",
  [Routes.STRICT_PRODUCTION]: "Drill"
});

/**
 * One-line description and scoring tag per route, for the practice surface
 * (#28). `tag` is "scored" when a correct answer banks progress, "exposure"
 * when the route only shows the cards (Review, #25). The four Drill routes
 * share one description: the card's shape, not the route, decides the render
 * (#108).
 */
const DRILL_BLURB = "Type the answer from memory; it advances the moment it matches.";
const REVIEW_BLURB = "Front then back: see and hear the card; not scored.";
export const ROUTE_BLURBS = Object.freeze({
  [Routes.REFLEX]: { text: DRILL_BLURB, tag: "scored" },
  [Routes.CONTEXT_CLOZE]: { text: DRILL_BLURB, tag: "scored" },
  [Routes.VARIABLE_CLOZE]: { text: DRILL_BLURB, tag: "scored" },
  [Routes.SENSORY_FLASH]: { text: REVIEW_BLURB, tag: "exposure" },
  [Routes.STRICT_PRODUCTION]: { text: DRILL_BLURB, tag: "scored" }
});

/** Display label for a route's scoring tag. */
export const ROUTE_TAG_LABELS = Object.freeze({
  scored: "Scored",
  exposure: "Exposure — not scored"
});

/**
 * The two modes the practice surface offers (#108). A mode's `routes` are the
 * routes it can take; Drill produces the answer and folds the four typed routes
 * (its route follows the field you type and, for a sentence deck, the card's
 * shape — the Card sides control picks the fields, and a field that needs
 * composing uses strict production / IME). Review absorbs the card and takes the
 * sensory-flash route. `optionLabel` is the heading for a variant control, or
 * null when there is none.
 */
export const MODES = Object.freeze([
  {
    id: "drill",
    label: "Drill",
    blurb: DRILL_BLURB,
    tag: "scored",
    // The blank is Drill's only variant, and only a sentence deck shows it
    // (#109): "Deck's word" blanks the deck's own target, "Least practised" the
    // least-drilled author-validated blank.
    optionLabel: "Blank",
    routes: [Routes.REFLEX, Routes.STRICT_PRODUCTION, Routes.CONTEXT_CLOZE, Routes.VARIABLE_CLOZE],
    options: [
      { id: "word", label: "Deck's word", route: Routes.CONTEXT_CLOZE },
      { id: "least", label: "Least practised", route: Routes.VARIABLE_CLOZE }
    ]
  },
  {
    id: "review",
    label: "Review",
    blurb: REVIEW_BLURB,
    tag: "exposure",
    optionLabel: null,
    routes: [Routes.SENSORY_FLASH],
    options: []
  }
]);

/** The mode whose routes include `route` (#108). */
export function modeForRoute(route) {
  return MODES.find((m) => m.routes.includes(route)) || MODES[0];
}

/** The option whose route is `route`, or null for a mode with none (#54). */
export function optionForRoute(route) {
  const mode = modeForRoute(route);
  return (mode.options || []).find((o) => o.route === route) || null;
}

export const DeckContent = Object.freeze({ TERMS: "terms", SENTENCES: "sentences" });
export const DeckScript = Object.freeze({ NATIVE: "native", ROMANISED: "romanised" });

/**
 * True when the deck's script side needs a composition buffer or a non-Latin
 * layout. The Script direction types the deck's own script (routes.js `mountCard` uses
 * `card.script`), so the writing field is the field to test; a deck with no
 * writing field falls back to the prompt/target fields (#43).
 */
function deckNeedsNativeInput(deck) {
  const fields = Array.isArray(deck?.fields) ? deck.fields : [];
  if (!fields.length) return false;
  const writing = fields.filter((f) => f.role === "writing");
  if (writing.length) return writing.some((f) => isNativeInput(f.system));
  const pair = deck.defaultPair || {};
  const ids = [...(Array.isArray(pair.prompt) ? pair.prompt : [pair.prompt]), pair.target].filter(Boolean);
  return fields.some((f) => ids.includes(f.id) && isNativeInput(f.system));
}

/**
 * A deck's capability: what it can run, read from its declared fields and their
 * systems (#43). No language inference.
 *
 * @param {object} deck - Deck configuration object
 * @returns {{ content: string, script: string, audio: boolean, strictness: string }}
 */
export function deckCapabilities(deck) {
  const content = deckHasCloze(deck) ? DeckContent.SENTENCES : DeckContent.TERMS;
  const script = deckNeedsNativeInput(deck) ? DeckScript.NATIVE : DeckScript.ROMANISED;
  return { content, script, audio: true, strictness: effectiveMode(deck?.defaultMode || Modes.STANDARD, deck) };
}

function deckHasCloze(deck) {
  // Format 2 (#43): a `sentence` field is the declared cloze capability. A deck
  // from before the field model may carry cloze markup in a card value.
  if (Array.isArray(deck?.fields) && deck.fields.some((f) => f.system === "sentence")) return true;
  return Array.isArray(deck?.cards) && deck.cards.some((c) => c && (
    c.isCloze ||
    hasLegacyCloze(c.prompt) ||
    (c.values && Object.values(c.values).some((v) => hasLegacyCloze(v)))
  ));
}

// Reasons for an unavailable family. Data for the practice surface; #28 renders
// them. One sentence per family; the two cloze routes share one.
const CLOZE_REASON = "This deck holds single words, so there is no sentence to blank.";
const NATIVE_REASON = "This deck is written in letters any keyboard can type, so native composition adds nothing.";
const AUDIO_REASON = "This deck has no audio available.";

/**
 * Every route with its availability for a deck, gated by the deck capability
 * (#24). An unavailable family carries a `reason`; the practice surface shows
 * only the available ones (see availableRoutes).
 *
 * @param {object} deck - Deck configuration object
 * @returns {Array<{ value: string, label: string, available: boolean, reason?: string }>}
 */
export function routesForDeck(deck) {
  const cap = deckCapabilities(deck);
  const cloze = cap.content === DeckContent.SENTENCES;
  const native = cap.script === DeckScript.NATIVE;
  const audio = cap.audio !== false;
  return [
    { value: Routes.REFLEX, label: ROUTE_LABELS[Routes.REFLEX], available: true },
    { value: Routes.CONTEXT_CLOZE, label: ROUTE_LABELS[Routes.CONTEXT_CLOZE], available: cloze, reason: cloze ? undefined : CLOZE_REASON },
    { value: Routes.VARIABLE_CLOZE, label: ROUTE_LABELS[Routes.VARIABLE_CLOZE], available: cloze, reason: cloze ? undefined : CLOZE_REASON },
    { value: Routes.SENSORY_FLASH, label: ROUTE_LABELS[Routes.SENSORY_FLASH], available: audio, reason: audio ? undefined : AUDIO_REASON },
    { value: Routes.STRICT_PRODUCTION, label: ROUTE_LABELS[Routes.STRICT_PRODUCTION], available: native, reason: native ? undefined : NATIVE_REASON }
  ];
}

/** The routes a deck can actually run (#24). */
export function availableRoutes(deck) {
  return routesForDeck(deck).filter((r) => r.available);
}

export const HESITATION_THRESHOLD_MS = 3000;
export const PACING_COUNTDOWN_MS = 2000;
export const SAFETY_HOLD_DURATION_MS = 2000;
// Audio-first loop: after the reinforcement audio settles, hold the answer a beat
// before the next card lands. Silence or mute keeps it readable for longer.
export const REVEAL_HOLD_MS = 700;
export const REVEAL_SILENT_HOLD_MS = 2000;
export const REVEAL_MAX_MS = 4000;

export class RouteController extends EventTarget {
  constructor(options = {}) {
    super();
    this.store = options.store || null;
    this.audio = options.audio || null;
    this.activeRoute = options.defaultRoute || Routes.REFLEX;
    // The kid lock is a layer over a route, not a route (#29). It suppresses
    // chrome and is exited only by the 2s safety hold; the mode underneath it
    // keeps its own scoring and controls.
    this.locked = false;

    // Review pace (#114): "auto" (today's timed loop) or "manual" (the learner
    // drives with Reveal / Next / Previous / Skip). Session-only; a fresh entry
    // to Review resets it and leaving the route clears it, so it is never left
    // undefined. The app's Auto/Manual control sets it directly.
    this.pace = "auto";

    // Review flow (#115): "playing" (the auto timers are armed) or "paused"
    // (Pause cancelled them). The second axis of the player model, beside the
    // face (`phase`); manual has no timers, so its flow is effectively paused.
    this.flow = "playing";

    // Review pacing (#116): the three durations in ms, defaulting to the
    // constants above; the app sets them from `prefs.review` via setPacing().
    this.pacing = {
      front: PACING_COUNTDOWN_MS,
      afterSpeech: REVEAL_HOLD_MS,
      silent: REVEAL_SILENT_HOLD_MS
    };

    this.activeCard = null;
    this.phase = "answering"; // "answering" | "revealed" | "advancing"
    this.isComposing = false;
    this.queue = [];
    this.currentIndex = 0;

    // Timers
    this._hesitationTimer = null;
    this._pacingTimer = null;
    this._advanceTimer = null;
    this._advanceCeiling = null;
    // Invalidates a pending speech-settle continuation when the advance is
    // cancelled or re-armed (#115), so a stale scheduleAdvance cannot clobber a
    // newer one after Pause then Play.
    this._advanceSeq = 0;
    this._safetyHoldTimer = null;
    this._safetyHoldStart = 0;
    this._lastTapTime = 0;
    this._wakeLock = null;

    // Elements injection / hooks
    this.elements = options.elements || {};
    this._listeners = [];

    if (options.queue) {
      this.setQueue(options.queue);
    }
  }

  /* ----------------- Queue Management ----------------- */

  setQueue(cards = []) {
    this.queue = [...cards];
    this.currentIndex = 0;
  }

  getQueue() {
    return [...this.queue];
  }

  /**
   * Splices failed card exactly 3 to 4 positions ahead in the active queue.
   */
  spliceStumble(card, positionsAhead = 3) {
    if (!card) return;
    const targetIdx = Math.min(this.queue.length, this.currentIndex + positionsAhead);
    const stumbleClone = {
      ...card,
      _stumbled: true,
      _stumbledAt: Date.now()
    };
    this.queue.splice(targetIdx, 0, stumbleClone);
    this.dispatchEvent(new CustomEvent("queue-spliced", { detail: { card: stumbleClone, targetIdx } }));
  }

  /* ----------------- Lifecycle & Route Switching ----------------- */

  /**
   * Cleanly unmounts active route listeners, cancels timers, stops audio,
   * configures virtual keyboard/touch surface, and mounts new route.
   */
  async switchRoute(newRoute) {
    const prevRoute = this.activeRoute;

    // 1. Teardown active route context
    this.cancelTimers();
    if (this.audio) {
      this.audio.stopAll();
    }

    // Blur active inputs to collapse virtual keyboard on mobile when leaving typing routes
    const activeEl = typeof document !== "undefined" ? document.activeElement : null;
    if (activeEl && typeof activeEl.blur === "function") {
      activeEl.blur();
    }

    this.isComposing = false;
    this.activeRoute = newRoute;

    // Review pace is session-only (#114): every entry to (or leaving) the review
    // route resets it to auto, so a reload or deck change never leaves it
    // undefined. The practice surface's Auto/Manual control sets it afterwards.
    this.pace = "auto";
    // A fresh Review entry always starts playing (#115); Pause sets this later.
    this.flow = "playing";

    // 2. Setup new route environment
    if (newRoute === Routes.REFLEX) {
      if (this.elements.ghostInput && typeof this.elements.ghostInput.focus === "function") {
        this.elements.ghostInput.focus({ preventScroll: true });
      }
    } else if (newRoute === Routes.SENSORY_FLASH) {
      // Ensure virtual keyboard does not flap open
      if (this.elements.ghostInput && typeof this.elements.ghostInput.blur === "function") {
        this.elements.ghostInput.blur();
      }
      if (this.elements.inlineInput && typeof this.elements.inlineInput.blur === "function") {
        this.elements.inlineInput.blur();
      }
    }

    // Wake Lock management
    if (newRoute === Routes.SENSORY_FLASH) {
      await this.requestWakeLock();
    } else if (prevRoute === Routes.SENSORY_FLASH) {
      await this.releaseWakeLock();
    }

    // Topbar suppression guardrail: the audio stage and any locked route (#29).
    if (typeof document !== "undefined") {
      const topbar = document.getElementById("topbar");
      if (topbar) {
        if (newRoute === Routes.SENSORY_FLASH || this.locked) {
          topbar.setAttribute("inert", "");
        } else {
          topbar.removeAttribute("inert");
        }
      }
    }

    this.dispatchEvent(new CustomEvent("route-changed", { detail: { prevRoute, route: newRoute } }));

    // A sensory card belongs to the audio stage; the app's engine re-deals the
    // cards there. Keeping it would replay a stale card on re-entry and arm a
    // hesitation timer against a card the app no longer shows.
    if (prevRoute === Routes.SENSORY_FLASH) {
      this.activeCard = null;
      this.phase = "empty";
    }

    // Re-mount current card in new route presentation if active
    if (this.activeCard) {
      this.mountCard(this.activeCard);
    }
  }

  async requestWakeLock() {
    const nav = typeof navigator !== "undefined" ? navigator : null;
    if (nav && "wakeLock" in nav && typeof nav.wakeLock?.request === "function") {
      try {
        this._wakeLockPromise = nav.wakeLock.request("screen");
        this._wakeLock = await this._wakeLockPromise;
        this._wakeLock.addEventListener?.("release", () => {
          this._wakeLock = null;
        });
      } catch {
        // Platform or battery-saver prevented wake lock
      }
    }
  }

  async releaseWakeLock() {
    if (this._wakeLockPromise) {
      try {
        await this._wakeLockPromise;
      } catch {}
      this._wakeLockPromise = null;
    }
    if (this._wakeLock) {
      try {
        await this._wakeLock.release();
      } catch {}
      this._wakeLock = null;
    }
  }

  cancelTimers() {
    if (this._hesitationTimer) {
      clearTimeout(this._hesitationTimer);
      this._hesitationTimer = null;
    }
    if (this._pacingTimer) {
      clearTimeout(this._pacingTimer);
      this._pacingTimer = null;
    }
    this.cancelAdvance();
    if (this._safetyHoldTimer) {
      clearTimeout(this._safetyHoldTimer);
      this._safetyHoldTimer = null;
    }
  }

  cancelAdvance() {
    // Any pending speech-settle continuation belongs to the cancelled arm (#115).
    this._advanceSeq++;
    if (this._advanceTimer) {
      clearTimeout(this._advanceTimer);
      this._advanceTimer = null;
    }
    if (this._advanceCeiling) {
      clearTimeout(this._advanceCeiling);
      this._advanceCeiling = null;
    }
  }

  /* ----------------- Card Mounting ----------------- */

  /**
   * Mounts a card with route-specific staging, pacing, and input hooks.
   */
  mountCard(sourceCard) {
    this.cancelTimers();
    if (!sourceCard) {
      this.activeCard = null;
      this.phase = "empty";
      return;
    }

    this.phase = "answering";
    this.isComposing = false;
    const card = { ...sourceCard };

    // Route-specific transformations
    if (this.activeRoute === Routes.CONTEXT_CLOZE) {
      card.cloze = generateCloze(card, {
        lang: card.lang,
        viewMode: isCJK(card.prompt) ? "native" : "segmented"
      });
      if (card.cloze?.target) {
        card.activeTarget = card.cloze.target;
        card.answers = [card.cloze.target, ...(card.answers || [])];
      }
    } else if (this.activeRoute === Routes.VARIABLE_CLOZE) {
      card.cloze = generateCloze(card, {
        ledger: this.store?.tokenLedger,
        lang: card.lang,
        viewMode: isCJK(card.prompt) ? "native" : "segmented"
      });
      if (card.cloze?.target) {
        card.activeTarget = card.cloze.target;
        card.answers = [card.cloze.target, ...(card.answers || [])];
      }
    } else if (this.activeRoute === Routes.STRICT_PRODUCTION) {
      card.activeTarget = card.script || (Array.isArray(card.answers) ? card.answers[0] : card.answer);
    } else {
      card.activeTarget = Array.isArray(card.answers) ? card.answers[0] : card.answer;
    }

    this.activeCard = card;

    // Preload lookahead queue including stumble-recycled cards
    if (this.audio && typeof this.audio.preloadQueue === "function" && Array.isArray(this.queue)) {
      this.audio.preloadQueue(this.queue, this.currentIndex);
    }

    // Route-specific timer & audio initialization
    if (this.activeRoute === Routes.REFLEX) {
      // 3.0s hesitation timer
      this._hesitationTimer = setTimeout(() => {
        this.handleHesitationTimeout();
      }, HESITATION_THRESHOLD_MS);

      if (this.elements.ghostInput && typeof this.elements.ghostInput.focus === "function") {
        this.elements.ghostInput.focus({ preventScroll: true });
      }
    } else if (this.activeRoute === Routes.SENSORY_FLASH) {
      // The card lands silently: the word is spoken at reveal (reinforcement),
      // once per card, not on arrival.
      // Manual Review is timer-free (#114), and so is auto when it is paused
      // (#115): no auto-reveal or auto-advance is armed. Auto playing arms the
      // configured front hold. (#116)
      if (!this.isPlaying()) {
        this._pacingTimer = null;
      } else {
        this._pacingTimer = setTimeout(() => {
          this.handlePacingTimeout();
        }, this.pacing.front);
      }
    } else if (this.activeRoute === Routes.STRICT_PRODUCTION) {
      if (this.elements.nativeInput && typeof this.elements.nativeInput.focus === "function") {
        this.elements.nativeInput.focus({ preventScroll: true });
      }
    }

    this.dispatchEvent(new CustomEvent("card-mounted", { detail: { card, route: this.activeRoute } }));
  }

  /* ----------------- Input & IME Event Handling ----------------- */

  handleCompositionStart(e) {
    this.isComposing = true;
    this.dispatchEvent(new CustomEvent("composition-start", { detail: e }));
  }

  handleCompositionUpdate(e) {
    this.isComposing = true;
    this.dispatchEvent(new CustomEvent("composition-update", { detail: e }));
  }

  handleCompositionEnd(e) {
    this.isComposing = false;
    this.dispatchEvent(new CustomEvent("composition-end", { detail: e }));
    // Note: In Route 5, compositionend does NOT auto-advance. Enter keydown is required.
  }

  /**
   * Called on raw input event.
   */
  handleInput(value) {
    if (!this.activeCard) return;

    // IME Composition Shielding: Never auto-advance while active IME composition is in flight
    if (this.isComposing) {
      return;
    }

    // Any input activity resets hesitation timer in Reflex mode
    if (this.activeRoute === Routes.REFLEX && this._hesitationTimer) {
      clearTimeout(this._hesitationTimer);
      this._hesitationTimer = setTimeout(() => this.handleHesitationTimeout(), HESITATION_THRESHOLD_MS);
    }

    // In Strict Production (Route 5), prefix-free auto-advance is disabled!
    if (this.activeRoute === Routes.STRICT_PRODUCTION) {
      return;
    }

    // In Routes 1, 2, and 3: prefix-free auto-advancement
    const target = this.activeCard.activeTarget || this.activeCard.answers;
    const aliases = this.activeCard.aliases || [];
    const isMatched = evaluateInput(value, target, aliases, {
      strict: false,
      deck: this.store?.currentDeck
    });

    if (isMatched) {
      this.advanceCard(true, value);
    }
  }

  /**
   * Called on keydown event.
   */
  handleKeyDown(e) {
    if (!this.activeCard) return;

    if (e.key === "Enter" && !this.isComposing) {
      if (this.activeRoute === Routes.STRICT_PRODUCTION) {
        // Route 5 explicit Enter submission: check confirmation
        const inputVal = e.target?.value ?? e.value ?? "";
        const target = this.activeCard.activeTarget || this.activeCard.script || this.activeCard.answers;
        const aliases = this.activeCard.aliases || [];
        const isMatched = evaluateInput(inputVal, target, aliases, {
          strict: true,
          deck: this.store?.currentDeck
        });

        if (isMatched) {
          this.advanceCard(true, inputVal);
        } else {
          // Typos in IME mode allow editable backspacing without immediate lock
          this.dispatchEvent(new CustomEvent("input-rejected", { detail: { value: inputVal, card: this.activeCard } }));
        }
      } else {
        // Enter in typing routes acts as give-up / reveal
        this.giveUp(e.target?.value || "");
      }
    }
  }

  /* ----------------- Touch Surface & Safety Lock (Route 4) ----------------- */

  handleTapSurface() {
    if (this.activeRoute !== Routes.SENSORY_FLASH || !this.activeCard) return;

    // Tap debounce protection: prevent rapid-fire skipping (under 200ms)
    const now = Date.now();
    if (now - this._lastTapTime < 200) {
      return;
    }
    this._lastTapTime = now;

    const playing = this.isPlaying();
    if (this.phase === "answering") {
      // A tap reveals now while the auto front hold runs (tap-early, #115) or in
      // manual (#114). While auto is paused it does nothing. Both are "tap".
      if (playing || this.pace === "manual") this.revealCard("tap");
    } else if (this.phase === "revealed") {
      if (playing) {
        // Tap during the reinforcement window moves on now; tap-early is
        // auto-playing only (#115).
        this.cancelAdvance();
        this.advanceCard(true, "tap");
      } else if (this.pace === "manual") {
        // The manual card is a toggle (#118): a tap on the revealed back cues
        // the front, without moving the history. While auto is paused it does
        // nothing — moving is the controls' job (#115).
        this.hideCard("tap");
      }
    }
  }

  /** True when Review's auto flow is running (its timers are armed, #115). */
  isPlaying() {
    return this.activeRoute === Routes.SENSORY_FLASH && this.pace === "auto" && this.flow === "playing";
  }

  /**
   * Pause the auto loop (#115): cancel both timers and stop any speech in
   * flight, freezing the face. A no-op off Review and in manual (which is
   * already timer-free).
   */
  pause() {
    if (this.activeRoute !== Routes.SENSORY_FLASH || this.pace !== "auto") return;
    this.flow = "paused";
    if (this._pacingTimer) {
      clearTimeout(this._pacingTimer);
      this._pacingTimer = null;
    }
    this.cancelAdvance();
    if (this.audio && typeof this.audio.stopAll === "function") this.audio.stopAll();
    this.dispatchEvent(new CustomEvent("flow-changed", { detail: { flow: this.flow } }));
  }

  /**
   * Resume the auto loop (#115): play re-arms the timer for the face showing.
   * On the front that is the front hold; on a revealed card it is the silent
   * back hold (no speech will settle, so the spoken hold does not apply).
   */
  play() {
    if (this.activeRoute !== Routes.SENSORY_FLASH || this.pace !== "auto" || this.flow === "playing") return;
    this.flow = "playing";
    this.#armForFace();
    this.dispatchEvent(new CustomEvent("flow-changed", { detail: { flow: this.flow } }));
  }

  /** Arms the auto timer for the face currently showing, if auto is playing. */
  #armForFace() {
    if (!this.isPlaying() || !this.activeCard) return;
    if (this.phase === "answering") {
      if (!this._pacingTimer) {
        this._pacingTimer = setTimeout(() => this.handlePacingTimeout(), this.pacing.front);
      }
    } else if (this.phase === "revealed") {
      // Silent hold: resume does not replay the reveal's speech, so nothing is
      // awaited before the back hold begins.
      this.scheduleAdvance(null);
    }
  }

  /**
   * Sets the Review pace (#114). Manual arms no timers; switching to manual
   * mid-card stops any armed auto pair, and switching back to auto re-arms the
   * front countdown for a card still on its front. A no-op off the Review route.
   */
  setPace(pace) {
    const next = pace === "manual" ? "manual" : "auto";
    const changed = next !== this.pace;
    this.pace = next;
    if (this.activeRoute !== Routes.SENSORY_FLASH) return;
    // Re-clicking the already-active control is a no-op, so it cannot re-arm a
    // hold under a live reveal (#115). A pause-then-Auto-click still resumes.
    if (!changed && (next === "manual" || this.flow === "playing")) return;
    if (this.pace === "manual") {
      // Manual is timer-free and effectively paused (#114/#115).
      this.flow = "paused";
      this.cancelTimers();
    } else {
      // Back to auto plays; re-arm whichever face is showing (#115).
      this.flow = "playing";
      this.#armForFace();
    }
  }

  /**
   * Sets the Review pacing durations (ms) from stored prefs (#116). Each value
   * falls back to its built-in constant when not a positive finite number, so a
   * bad value can never disarm the timer entirely. A change takes effect on the
   * next card or re-arm (Settings cannot be reached mid-Review).
   */
  setPacing(pacing = {}) {
    const p = pacing && typeof pacing === "object" ? pacing : {};
    const pos = (v, fallback) => (Number.isFinite(v) && v > 0 ? v : fallback);
    this.pacing = {
      front: pos(p.front, PACING_COUNTDOWN_MS),
      afterSpeech: pos(p.afterSpeech, REVEAL_HOLD_MS),
      silent: pos(p.silent, REVEAL_SILENT_HOLD_MS)
    };
  }

  /** Reveal + speak the card, then arm the automatic hop to the next one. */
  revealCard(mode = "pacing-timeout") {
    if (this._pacingTimer) {
      clearTimeout(this._pacingTimer);
      this._pacingTimer = null;
    }
    this.phase = "revealed";
    const speech = this.audio ? this.audio.playCurrent(this.activeCard, "reveal") : null;
    this.dispatchEvent(new CustomEvent("card-revealed", { detail: { card: this.activeCard, mode } }));
    // Manual Review waits for the learner after a reveal (#114), and auto-paused
    // waits for Play (#115): only auto-playing arms the hop.
    if (!this.isPlaying()) return;
    this.scheduleAdvance(speech);
  }

  /**
   * Returns the revealed card to its front (#118). The inverse of revealCard: it
   * stops any speech in flight (a re-reveal then speaks again) and announces
   * `card-hidden`, but moves no history entry, writes no exposure and leaves the
   * HUD alone — a pure face change in manual Review.
   */
  hideCard(mode = "tap") {
    this.cancelAdvance();
    if (this._pacingTimer) {
      clearTimeout(this._pacingTimer);
      this._pacingTimer = null;
    }
    this.phase = "answering";
    if (this.audio && typeof this.audio.stopAll === "function") this.audio.stopAll();
    this.dispatchEvent(new CustomEvent("card-hidden", { detail: { card: this.activeCard, mode } }));
  }

  /**
   * Hands-free loop: advance once the spoken word has finished, plus a short beat,
   * so a child can be left alone. Silence or mute holds the answer longer instead.
   */
  scheduleAdvance(speech) {
    this.cancelAdvance();
    const seq = this._advanceSeq;
    const arm = (holdMs) => {
      // The hop is gated on the flow, not only the face (#115): a card revealed
      // then paused must not advance when a stale timer fires.
      if (seq !== this._advanceSeq) return;
      if (this.phase !== "revealed" || !this.isPlaying()) return;
      this._advanceTimer = setTimeout(() => {
        this._advanceTimer = null;
        if (this.phase === "revealed" && this.isPlaying()) this.advanceCard(true, "auto");
      }, holdMs);
      this._advanceTimer.unref?.();
    };

    // Never strand the stage if the utterance never settles.
    this._advanceCeiling = setTimeout(() => {
      this._advanceCeiling = null;
      arm(0);
    }, REVEAL_MAX_MS);
    this._advanceCeiling.unref?.();

    Promise.resolve(speech).then(
      (res) => {
        if (seq !== this._advanceSeq || !this._advanceCeiling) return;
        clearTimeout(this._advanceCeiling);
        this._advanceCeiling = null;
        arm(res && res.status === "finished" ? this.pacing.afterSpeech : this.pacing.silent);
      },
      () => {
        if (seq !== this._advanceSeq || !this._advanceCeiling) return;
        clearTimeout(this._advanceCeiling);
        this._advanceCeiling = null;
        arm(this.pacing.silent);
      }
    );
  }

  handlePacingTimeout() {
    if (this.activeRoute !== Routes.SENSORY_FLASH || !this.activeCard) return;
    this.revealCard("pacing-timeout");
  }

  /** Enter the kid lock (#29): chrome-free, exits only on the safety hold. */
  enterLock() {
    if (this.locked) return;
    this.locked = true;
    this.dispatchEvent(new CustomEvent("lock-changed", { detail: { locked: true } }));
  }

  /** Leave the kid lock. Does not change the route; the caller decides where. */
  exitLock() {
    if (!this.locked) return;
    this.locked = false;
    this.dispatchEvent(new CustomEvent("lock-changed", { detail: { locked: false } }));
  }

  /**
   * Completes the 2s hold. The controller only announces it; the app restores
   * chrome and the surface (the lock is not a route, so there is no fixed
   * destination here, #29).
   */
  startSafetyHold() {
    this._safetyHoldStart = Date.now();
    this.cancelTimers();
    this._safetyHoldTimer = setTimeout(() => {
      this._safetyHoldTimer = null;
      this.dispatchEvent(new CustomEvent("safety-unlocked"));
    }, SAFETY_HOLD_DURATION_MS);
  }

  cancelSafetyHold() {
    if (this._safetyHoldTimer) {
      clearTimeout(this._safetyHoldTimer);
      this._safetyHoldTimer = null;
      this.dispatchEvent(new CustomEvent("safety-cancelled"));
    }
  }

  /* ----------------- Advancement & Stumble Recovery ----------------- */

  handleHesitationTimeout() {
    if (this.activeRoute !== Routes.REFLEX || !this.activeCard) return;
    this.giveUp("hesitation-timeout");
  }

  giveUp(reason = "") {
    if (!this.activeCard) return;
    const failedCard = this.activeCard;
    this.phase = "revealed";
    this.cancelTimers();

    // Retain stumbled card in audio controller memory
    if (this.audio && typeof this.audio.retainStumbled === "function") {
      this.audio.retainStumbled(failedCard);
    }

    // Splice failed card 3-4 slots ahead in active queue
    this.spliceStumble(failedCard, 3);

    // Record miss in store and token ledger
    this.#recordScored(failedCard, false);

    this.dispatchEvent(new CustomEvent("stumble", { detail: { card: failedCard, reason } }));
  }

  /**
   * Banks a scored result, unless the active route is unscored.
   *
   * Review (Sensory Flash) is an exposure mode: its cards must not
   * move mastery, accuracy or best streak (#25). Exposure bookkeeping is #26.
   */
  #recordScored(card, correct) {
    if (!this.store || this.activeRoute === Routes.SENSORY_FLASH) return;
    this.store.record(card, correct);
  }

  advanceCard(success = true, value = "") {
    if (!this.activeCard) return;
    if (this.phase === "advancing") return;
    this.cancelTimers();
    this.phase = "advancing";

    if (this.audio) {
      if (typeof this.audio.stopAll === "function") {
        this.audio.stopAll();
      }
      if (success && typeof this.audio.clearStumbled === "function") {
        this.audio.clearStumbled(this.activeCard);
      }
    }

    if (success) {
      this.#recordScored(this.activeCard, true);
    }

    const isSpeedMode = this.store?.mode !== Modes.STRICT && this.activeRoute !== Routes.STRICT_PRODUCTION;
    const canonical = (this.activeCard.answers && this.activeCard.answers[0]) || this.activeCard.prompt || "";
    if (success && isSpeedMode) {
      this.dispatchEvent(new CustomEvent("visual-reinforcement", {
        detail: { card: this.activeCard, canonical, duration: 220 }
      }));
    }

    this.dispatchEvent(new CustomEvent("advance", { detail: { card: this.activeCard, success, value, canonical } }));

    // Step to next card in queue
    this.currentIndex++;
    if (this.currentIndex < this.queue.length) {
      this.mountCard(this.queue[this.currentIndex]);
    } else {
      this.dispatchEvent(new CustomEvent("queue-complete"));
    }
  }
}

