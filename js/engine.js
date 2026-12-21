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

    const refresh = () => this.#onPoolChange();
    store.addEventListener("deck-changed", () => {
      // A new deck has its own fields; drop the previous deck's field ids.
      this.activePromptRole = null;
      this.activeTargetRole = null;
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

    // Dynamically generate cloze structure if prompt contains legacy or sentence markup
    if (card && (hasLegacyCloze(card.prompt) || card.isCloze)) {
      card.cloze = generateCloze(card, { ledger: this.store.tokenLedger });
      if (card.cloze?.target) {
        card.answers = [card.cloze.target, ...(card.answers || [])];
      }
    }
    return card;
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
  }

  next() {
    clearTimeout(this._timer);
    if (this.dealLimit > 0 && this.dealt >= this.dealLimit) {
      this.card = null;
      this.phase = "empty";
      this.#emit("sprint-complete");
      return;
    }
    this.card = this.pick();
    if (this.card) {
      this.dealt++;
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
