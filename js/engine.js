/**
 * js/engine.js — the drill loop.
 *
 *   answering   Type; the card advances the instant the input matches.
 *               Enter (or Reveal) gives up: counts as a miss.
 *   correcting  After a miss the answer is shown and must be typed correctly
 *               to move on. Nothing else advances the card.
 *   advancing   Brief lock after a match so a stray Enter can't score a miss.
 *   empty       No units selected.
 */

import { evaluateInput, isMatch, Modes } from "./normalizer.js";
import { hasLegacyCloze, generateCloze } from "./cloze.js";
import { cardView } from "./state.js";

const ADVANCE_DELAY = 140;
const CORRECTION_DELAY = 220;

export class RecallEngine extends EventTarget {
  constructor(store) {
    super();
    this.store = store;
    this.card = null;
    this.phase = "empty";
    this._timer = null;
    // Run shape (#54): 0 deals endlessly (Zen); >0 stops after that many cards.
    this.dealLimit = 0;
    this.dealt = 0;
    // Active roles are field ids (format 2); null means "use the deck's defaultPair".
    this.activePromptRole = null;
    this.activeTargetRole = null;
    // The blank strategy in memory, never persisted (#109/#112): "word" targets
    // the deck's own word, "least" the least-drilled validated blank.
    this.blankStrategy = "word";

    // Review session history (#114): Previous/Next walk the cards dealt this
    // session. In-memory only and Review-only; `historyEnabled` is a flag the app
    // sets per route, while the list/cursor/revealedIds are cleared on a new run,
    // a deck change and leaving the route.
    this.historyEnabled = false;
    this.history = [];
    this.historyCursor = -1;
    this.revealedIds = new Set();

    const refresh = () => this.#onPoolChange();
    store.addEventListener("deck-changed", () => {
      // A new deck has its own fields; drop the previous deck's field ids.
      this.activePromptRole = null;
      this.activeTargetRole = null;
      // Clear the previous deck's history and first-reveal track *before* dealing,
      // so the new deck's first card is kept (#114).
      this.clearHistory();
      this.next();
    });
    store.addEventListener("units-changed", refresh);
    store.addEventListener("deck-updated", refresh);
  }

  #emit(type, detail = {}) {
    this.dispatchEvent(new CustomEvent(type, { detail: { card: this.card, phase: this.phase, ...detail } }));
  }

  /** The active prompt field id(s) and target field id, defaulting to the deck. */
  #activePair() {
    const deck = this.store?.currentDeck || {};
    const pair = deck.defaultPair || {};
    const promptIds = this.activePromptRole
      ? [this.activePromptRole]
      : (Array.isArray(pair.prompt) ? pair.prompt : [pair.prompt]).filter(Boolean);
    const targetId = this.activeTargetRole || pair.target || null;
    return { promptIds, targetId };
  }

  /**
   * Resolves a card's runtime view from its field values (format 2), applying the
   * active prompt/target field ids. A legacy card (no `values`) is passed through.
   * The stored card is never mutated: the runtime copy carries `_source`.
   */
  #applyRoles(sourceCard) {
    if (!sourceCard) return null;
    const deck = this.store?.currentDeck || {};
    const card = cardView(deck, sourceCard);
    if (!card) return null;
    card._source = sourceCard;

    const fields = Array.isArray(deck.fields) ? deck.fields : [];
    const values = sourceCard.values;
    const { promptIds, targetId } = this.#activePair();
    if (values && fields.length && (this.activePromptRole || this.activeTargetRole)) {
      const val = (id) => (values[id] != null ? String(values[id]).normalize("NFC").trim() : "");
      const prompt = promptIds.map(val).filter(Boolean).join(" ");
      const target = targetId ? val(targetId) : "";
      if (prompt) card.prompt = prompt;
      if (target) {
        const accepts = Array.isArray(sourceCard.accepts) ? sourceCard.accepts : [];
        card.answer = target;
        card.answers = [target, ...accepts].filter(Boolean);
        card.aliases = accepts;
      }
    }
    const targetField = fields.find((f) => f.id === targetId);
    card._system = targetField?.system;
    return card;
  }

  /**
   * Sets the active prompt and target field ids and re-renders the current card.
   */
  setRoles(promptRole = null, targetRole = null) {
    this.activePromptRole = promptRole || null;
    this.activeTargetRole = targetRole || null;
    if (this.card) {
      this.card = this.#applyRoles(this.card._source || this.card);
      this.#emit("card");
    }
  }

  /**
   * Instantly flips the active prompt and target fields and re-renders the card.
   */
  flipRoles() {
    const { promptIds, targetId } = this.#activePair();
    this.activePromptRole = targetId || null;
    this.activeTargetRole = promptIds[0] || null;
    if (this.card) {
      this.card = this.#applyRoles(this.card._source || this.card);
      this.#emit("card");
    }
  }

  /** True when a card has a non-empty value for every field the active pair needs. */
  #cardHasPair(card) {
    const deck = this.store?.currentDeck;
    const fields = Array.isArray(deck?.fields) ? deck.fields : [];
    if (!card?.values || !fields.length) return true;
    const { promptIds, targetId } = this.#activePair();
    const has = (id) => {
      const v = card.values[id];
      return v != null && String(v).trim() !== "";
    };
    return promptIds.every(has) && (!targetId || has(targetId));
  }

  /**
   * Prepares a session-derived card instance without mutating the source card definition.
   */
  #prepareCard(sourceCard) {
    if (!sourceCard) return null;
    const card = this.#applyRoles(sourceCard);

    // The card's shape decides Drill's render (#109): a sentence card with an
    // author-validated target becomes a fill-in-the-blank; a card with none stays
    // direct recall (no invented blank). The strategy picks the validated target
    // for the blank option ("Deck's word" or "Least practised").
    if (card && (card.isCloze || hasLegacyCloze(card.prompt))) {
      const cloze = generateCloze(card, {
        ledger: this.store.tokenLedger,
        validatedOnly: true,
        strategy: this.blankStrategy
      });
      if (cloze && cloze.target) {
        card.cloze = cloze;
        card.answers = [cloze.target, ...(card.answers || [])];
      }
    }
    return card;
  }

  /** Sets the blank strategy and re-prepares the current card (#109). */
  setBlankStrategy(strategy) {
    const next = strategy === "least" ? "least" : "word";
    if (next === this.blankStrategy) return;
    this.blankStrategy = next;
    if (this.card) {
      this.card = this.#prepareCard(this.card._source || this.card);
      this.#emit("card");
    }
  }

  /** Weighted random pick, never repeating the previous card, prioritizing due stumbles. */
  pick() {
    // 1. Dynamic stumble re-insertion check
    if (this.store.stumbleQueue && this.store.stumbleQueue.length > 0) {
      const attempts = this.store.session.attempts;
      const stumbleIndex = this.store.stumbleQueue.findIndex(
        (c) => c._dueAfter <= attempts && (!this.card || c.id !== this.card.id)
      );
      if (stumbleIndex !== -1) {
        const [stumbledCard] = this.store.stumbleQueue.splice(stumbleIndex, 1);
        return this.#prepareCard(stumbledCard);
      }
    }

    // 2. Regular roulette pick from selected pool, skipping cards the active
    // pair cannot render (a card missing a value the prompt/target needs).
    let pool = this.store.pool().filter((c) => this.#cardHasPair(c));
    if (pool.length === 0) return null;
    if (pool.length > 1 && this.card) pool = pool.filter((c) => c.id !== this.card.id);
    const now = Date.now();
    const weights = pool.map((c) => this.store.weight(c, now) * this.store.todayFreshness(c));
    let r = Math.random() * weights.reduce((a, b) => a + b, 0);
    for (let i = 0; i < pool.length; i++) {
      r -= weights[i];
      if (r <= 0) return this.#prepareCard(pool[i]);
    }
    return this.#prepareCard(pool[pool.length - 1]);
  }

  /** Starts a run: `limit` 0 = endless (Zen), >0 = a gated sprint (#54). */
  beginRun(limit = 0) {
    this.dealLimit = Number(limit) > 0 ? Number(limit) : 0;
    this.dealt = 0;
    this.sprintDone = false;
    // A new run starts a fresh Review history (#114); the flag is left alone.
    this.clearHistory();
  }

  /* ----------------- Review session history (#114) ----------------- */

  /** Turns the Review history on or off. The flag survives a run. */
  setHistory(enabled) {
    this.historyEnabled = Boolean(enabled);
  }

  /** Drops the Review history, cursor and first-reveal track. */
  clearHistory() {
    this.history = [];
    this.historyCursor = -1;
    this.revealedIds.clear();
  }

  /**
   * Records a card's first reveal this session (#114). Returns true the first
   * time, false on a revisit, so exposure is written once per card per session.
   */
  markRevealed(card) {
    const id = card?.id;
    if (id == null) return false;
    if (this.revealedIds.has(id)) return false;
    this.revealedIds.add(id);
    return true;
  }

  /** A history entry must still belong to the current pool (#114). */
  #inPool(source) {
    return Boolean(source) && (this.store?.pool?.() || []).some((c) => c.id === source.id);
  }

  /** One pass of the current pool is the most history kept (#114). */
  #historyCap() {
    return Math.max(1, (this.store?.pool?.() || []).length);
  }

  /**
   * Appends a dealt card at the cursor and drops any forward history, so a Skip
   * or a new deal truncates the branch the learner had walked (#114). Eviction
   * only happens at the end: index 0 drops and the cursor stays on the new deal.
   */
  #pushHistory(source) {
    if (!source) return;
    this.history = this.historyCursor >= 0 ? this.history.slice(0, this.historyCursor + 1) : [];
    this.history.push(source);
    const cap = this.#historyCap();
    while (this.history.length > cap) this.history.shift();
    this.historyCursor = this.history.length - 1;
  }

  /** Re-projects the entry at the cursor and re-emits `card`, so the app re-renders. */
  #stepTo(cursor) {
    this.historyCursor = cursor;
    clearTimeout(this._timer);
    this.card = this.#prepareCard(this.history[cursor]);
    this.phase = this.card ? "answering" : "empty";
    this.#emit("card");
  }

  /** True when a previous in-pool entry exists (Previous is available). */
  canStepBack() {
    if (!this.historyEnabled) return false;
    for (let i = this.historyCursor - 1; i >= 0; i--) if (this.#inPool(this.history[i])) return true;
    return false;
  }

  /** True when a forward in-pool entry exists (Next walks the history). */
  hasForward() {
    if (!this.historyEnabled) return false;
    for (let i = this.historyCursor + 1; i < this.history.length; i++) if (this.#inPool(this.history[i])) return true;
    return false;
  }

  /** Moves back one history entry; stops at the first (no wrap, #114). */
  stepBack() {
    if (!this.historyEnabled) return;
    for (let i = this.historyCursor - 1; i >= 0; i--) {
      if (this.#inPool(this.history[i])) {
        this.#stepTo(i);
        return;
      }
    }
  }

  /** Moves forward one history entry; at the end, deals a fresh card (#114). */
  stepForward() {
    if (!this.historyEnabled) {
      this.next();
      return;
    }
    for (let i = this.historyCursor + 1; i < this.history.length; i++) {
      if (this.#inPool(this.history[i])) {
        this.#stepTo(i);
        return;
      }
    }
    this.next();
  }

  next() {
    clearTimeout(this._timer);
    if (this.dealLimit > 0 && this.dealt >= this.dealLimit) {
      this.card = null;
      this.phase = "empty";
      // A gated run ends once (#110): a later next() (a pool change, say) must
      // not re-open the summary.
      if (!this.sprintDone) {
        this.sprintDone = true;
        this.#emit("sprint-complete");
      }
      return;
    }
    this.card = this.pick();
    if (this.card) {
      this.dealt++;
      // Record the deal in the Review history (a Skip or a new deal truncates any
      // forward branch), never in Drill (#114).
      if (this.historyEnabled) this.#pushHistory(this.card._source || this.card);
      this.store?.recordSeenToday(this.card._source || this.card);
    }
    this.phase = this.card ? "answering" : "empty";
    this.#emit("card");
  }

  /**
   * Enter submission for the Script direction (strict production, #54): grade on
   * the explicit commit instead of auto-advancing mid-composition.
   */
  submit(value) {
    if (!this.card) return;
    if (this.phase === "answering" && this.#matches(value)) {
      this.phase = "advancing";
      this.store.record(this.card, true);
      const canonical = (this.card.answers && this.card.answers[0]) || this.card.prompt || "";
      this.#emit("correct", { card: this.card, canonical, isSpeedMode: false });
      this._timer = setTimeout(() => this.next(), ADVANCE_DELAY);
    } else if (this.phase === "correcting" && this.#matches(value)) {
      this.phase = "advancing";
      this.#emit("corrected");
      this._timer = setTimeout(() => this.next(), CORRECTION_DELAY);
    } else if (this.phase === "answering") {
      this.phase = "correcting";
      this.store.record(this.card, false);
      this.#emit("miss", { card: this.card, attempt: value, answer: this.card.answers[0] });
    }
  }

  #onPoolChange() {
    const inPool = this.card && this.store.pool().some((c) => c.id === this.card.id);
    if (!inPool || this.phase === "empty") this.next();
    else this.#emit("pool");
  }

  #matches(value) {
    return evaluateInput(value, this.card.answers, this.card.aliases, {
      mode: this.store.mode,
      deck: this.store.currentDeck,
      system: this.card._system
    });
  }

  /** Called on every keystroke. */
  input(value) {
    if (!this.card) return;
    if (this.phase === "answering" && this.#matches(value)) {
      this.phase = "advancing";
      this.store.record(this.card, true);
      const isSpeedMode = this.store.mode !== Modes.STRICT;
      const canonical = (this.card.answers && this.card.answers[0]) || this.card.prompt || "";
      if (isSpeedMode) {
        this.dispatchEvent(new CustomEvent("visual-reinforcement", {
          detail: { card: this.card, canonical, duration: 220 }
        }));
      }
      this.#emit("correct", { card: this.card, canonical, isSpeedMode });
      this._timer = setTimeout(() => this.next(), ADVANCE_DELAY);
    } else if (this.phase === "correcting" && this.#matches(value)) {
      this.phase = "advancing";
      this.#emit("corrected");
      this._timer = setTimeout(() => this.next(), CORRECTION_DELAY);
    }
  }

  /** Enter key / Reveal button. */
  giveUp(attempt = "") {
    if (this.phase === "answering") {
      this.phase = "correcting";
      this.store.record(this.card, false);
      this.#emit("miss", { card: this.card, attempt, answer: this.card.answers[0] });
    } else if (this.phase === "correcting") {
      this.#emit("nudge");
    }
  }
}
