/**
 * js/audio.js — low-latency audio controller with Web Audio pre-decoding,
 * lookahead queue management, and automated fallback cascade.
 *
 * Tier 1: Low-latency Web Audio API (pre-decoded AudioBuffers).
 * Tier 2: Speech Synthesis API.
 * Tier 3: Silence.
 */

import { detectLanguage } from "./cloze.js";
import { isMediaId } from "./media-store.js";

/**
 * (#87) True for a same-origin clip path a deck may reference in an audio field,
 * e.g. `sounds/sh.m4a` or `./sounds/sh.m4a`. A media id (`m_…`) is handled by
 * the media resolver instead, and anything with a scheme or a protocol-relative
 * `//` prefix is refused (CSP already blocks external hosts, but keep it local).
 *
 * A value must be a string with no control characters or backslash — `fetch()`
 * strips tabs/newlines and, for special schemes, treats `\` like `/`, so
 * `\evil.example/x` and `ht\ttps://evil.example/x` would otherwise resolve
 * cross-origin. The final `new URL` check confirms the value stays on the
 * document's own origin.
 */
export function isSameOriginClipPath(value) {
  if (typeof value !== "string") return false;
  const v = value.trim();
  if (!v) return false;
  if (isMediaId(v)) return false;
  if (v.startsWith("//")) return false;
  if (/[\u0000-\u001f\u007f\\]/.test(v)) return false; // C0 controls, DEL, backslash
  if (/^[a-zA-Z][a-zA-Z0-9+.-]*:/.test(v)) return false; // http:, https:, data:, blob: …
  try {
    const base = "https://same-origin.invalid/";
    if (new URL(v, base).origin !== "https://same-origin.invalid") return false;
  } catch {
    return false;
  }
  return true;
}

export const AutoplaySettings = Object.freeze({
  MOUNT: "mount",
  REVEAL: "reveal",
  MUTE: "mute"
});

// (#67) The rate applied to every utterance while "Slow speech" is on. Normal
// speech is 1.0.
export const SLOW_SPEECH_RATE = 0.7;

// (#65) Script tags that speech engines do not label directly map to a spoken
// locale, so a `zh-Hans` deck matches an installed `zh-CN` voice. Every other
// tag passes through unchanged.
const SPOKEN_LOCALE_MAP = Object.freeze({
  "zh-hans": "zh-CN",
  "zh-hant": "zh-TW"
});

export function toSpokenLocale(tag) {
  const value = String(tag || "");
  return SPOKEN_LOCALE_MAP[value.toLowerCase()] || value;
}

/**
 * (#70) Normalises a speech voice language tag for cross-platform comparison:
 * lowercased, the `#script` suffix stripped, underscores to hyphens, and
 * trailing separators trimmed. Desktop BCP-47 (`zh-CN`, `en-US`) and Android
 * Google TTS (`zh_CN_#Hans`, `en_AU`, `pt_PT`) then compare equal, so a voice
 * for the card's language is actually found on Android.
 */
export function normalizeVoiceTag(tag) {
  return String(tag || "")
    .toLowerCase()
    .split("#")[0]
    .replace(/_/g, "-")
    .replace(/-+$/, "")
    .trim();
}

export class AudioController {
  /**
   * @param {object} [options={}]
   * @param {AudioContext} [options.audioContext] - Injected or mocked AudioContext
   * @param {SpeechSynthesis} [options.speechSynthesis] - Injected SpeechSynthesis
   * @param {Function} [options.fetchAudio] - Custom fetch/decoder function: (card) => Promise<AudioBuffer>
   * @param {EventTarget} [options.eventTarget] - Document or window target for interaction listeners
   * @param {boolean} [options.autoUnlock=true] - Whether to automatically attach gesture recovery listeners
   * @param {string} [options.autoplay="mount"] - Autoplay setting: "mount" | "reveal" | "mute"
   */
  constructor(options = {}) {
    this.options = options;
    this.ctx = options.audioContext || null;
    this.speechSynthesis =
      options.speechSynthesis ||
      (typeof window !== "undefined" && window.speechSynthesis ? window.speechSynthesis : null);
    this.fetchAudio = options.fetchAudio || this._defaultFetchAudio.bind(this);
    this.mediaResolver = options.mediaResolver || null; // (card) => Promise<ArrayBuffer|null>
    this.autoplaySetting = options.autoplay || options.autoplaySetting || AutoplaySettings.MOUNT;
    this.speechLang = options.speechLang || "";
    this.speechRate = 1;
    this.setSpeechRate(options.speechRate ?? 1); // (#67) validate an injected rate too

    this.bufferMap = new Map(); // cardId -> AudioBuffer
    this.lookaheadQueue = []; // array of card IDs currently buffered
    this.retainedStumbleIds = new Set(); // set of card IDs kept in memory due to stumbles
    this.activeCard = null;
    this.activeSource = null;
    this.activeAbort = null;
    this.isSpeaking = false;
    this._speakTimer = null; // (#70) the deferred speak()

    this._voiceCache = new Map(); // spoken locale -> { voice, lang }
    this._voicesListenerAttached = false;
    this.attachVoicesListener();

    if (options.autoUnlock !== false) {
      this.attachAutoplayRecovery(options.eventTarget);
    }
  }

  setAutoplaySetting(setting) {
    this.autoplaySetting = setting;
  }

  getAutoplaySetting() {
    return this.autoplaySetting;
  }

  /**
   * Sets the BCP-47 tag used for speech when a card carries no language of its own.
   * Empty clears it, falling back to the card's answerLang.
   */
  setSpeechLang(lang) {
    this.speechLang = lang || "";
  }

  /**
   * Sets the rate applied to every utterance (#67): slow speech passes
   * `SLOW_SPEECH_RATE`, normal speech passes 1. A non-positive or non-numeric
   * rate falls back to 1, so speech is never frozen.
   */
  setSpeechRate(rate) {
    const n = Number(rate);
    this.speechRate = Number.isFinite(n) && n > 0 ? n : 1;
  }

  getSpeechRate() {
    return this.speechRate;
  }

  /**
   * Sets the resolver for media fields (#46): `(card) => Promise<ArrayBuffer|null>`.
   * It runs before the legacy `card.audio` URL, so a clip stored locally (or
   * fetched from R2) plays through the Web Audio tier.
   */
  setMediaResolver(resolver) {
    this.mediaResolver = resolver || null;
  }

  /**
   * Plays already-fetched bytes once (an editor clip preview). Reuses the
   * controller's AudioContext, so previews share one context lifecycle.
   * Returns true when playback started.
   */
  async playBytes(arrayBuffer) {
    if (!arrayBuffer) return false;
    if (!this.ctx && typeof AudioContext !== "undefined") this.ctx = new AudioContext();
    if (!this.ctx) return false;
    if (this.ctx.state === "suspended") {
      try {
        await this.ctx.resume();
      } catch {}
    }
    const buffer = await this.ctx.decodeAudioData(arrayBuffer);
    const source = this.ctx.createBufferSource();
    source.buffer = buffer;
    source.connect(this.ctx.destination);
    source.start(0);
    return true;
  }

  /**
   * Explicitly marks a card as stumbled so its audio buffer is retained
   * in memory even when it drops out of the active lookahead queue.
   */
  retainStumbled(cardOrId) {
    const id = typeof cardOrId === "object" ? cardOrId?.id : cardOrId;
    if (id) {
      this.retainedStumbleIds.add(String(id));
    }
  }

  /**
   * Clears a card from stumble retention once it has been answered correctly.
   */
  clearStumbled(cardOrId) {
    const id = typeof cardOrId === "object" ? cardOrId?.id : cardOrId;
    if (id) {
      this.retainedStumbleIds.delete(String(id));
    }
  }

  isStumbledRetained(cardOrId) {
    const id = typeof cardOrId === "object" ? cardOrId?.id : cardOrId;
    return this.retainedStumbleIds.has(String(id));
  }

  evictBuffer(cardId) {
    this.retainedStumbleIds.delete(cardId);
    return this.bufferMap.delete(cardId);
  }

  /**
   * Attaches gesture listeners to recover from suspended autoplay state.
   */
  attachAutoplayRecovery(target) {
    const t =
      target ||
      (typeof document !== "undefined"
        ? document
        : typeof window !== "undefined"
          ? window
          : null);
    if (!t || typeof t.addEventListener !== "function") return;

    const resumeHandler = async () => {
      await this.resumeContext();
      if (this.ctx && this.ctx.state === "running") {
        for (const evt of ["click", "touchstart", "keydown", "pointerdown"]) {
          t.removeEventListener(evt, resumeHandler);
        }
      }
    };

    for (const evt of ["click", "touchstart", "keydown", "pointerdown"]) {
      t.addEventListener(evt, resumeHandler, { capture: true, passive: true });
    }
  }

  /**
   * Gracefully resumes the AudioContext if suspended by autoplay policies.
   */
  async resumeContext() {
    if (!this.ctx && typeof AudioContext !== "undefined") {
      this.ctx = new AudioContext();
    }
    if (this.ctx && this.ctx.state === "suspended") {
      try {
        // (#70) Bound the resume: a parked autoplay context can leave this
        // promise pending forever, which must never park playback.
        const timeout = new Promise((resolve) => {
          const t = setTimeout(resolve, 500);
          t.unref?.();
        });
        await Promise.race([this.ctx.resume().catch(() => {}), timeout]);
      } catch (err) {
        // Autoplay policy still preventing resume
      }
    }
    return this.ctx ? this.ctx.state : "unsupported";
  }

  /**
   * Updates lookahead queue holding exactly cards N+1, N+2, and N+3.
   * Evicts completed/unneeded buffers to prevent memory leaks.
   *
   * @param {Array} cards - Active card list
   * @param {number} [currentIndex=0] - Mounted card index N
   */
  async preloadQueue(cards = [], currentIndex = 0, options = {}) {
    if (!Array.isArray(cards)) return;
    this.activeCard = cards[currentIndex] || null;

    // Next 3 cards: N+1, N+2, N+3
    const lookaheadCards = cards.slice(currentIndex + 1, currentIndex + 4);
    const lookaheadIds = lookaheadCards.map((c) => c?.id).filter(Boolean);
    this.lookaheadQueue = lookaheadIds;

    // Automatically retain any cards flagged as stumbled in active queue or options
    for (const card of cards) {
      if (card?._stumbled && card.id) {
        this.retainedStumbleIds.add(String(card.id));
      }
    }
    if (Array.isArray(options?.stumbleQueue)) {
      for (const card of options.stumbleQueue) {
        if (card?.id) this.retainedStumbleIds.add(String(card.id));
      }
    }

    // Retain only currently active card, the 3 lookahead cards, and any stumble-recycled cards until cleared
    const neededIds = new Set([
      this.activeCard?.id,
      ...lookaheadIds,
      ...this.retainedStumbleIds
    ].filter(Boolean));

    for (const id of this.bufferMap.keys()) {
      if (!neededIds.has(id)) {
        this.bufferMap.delete(id);
      }
    }

    // Pre-decode lookahead cards and any retained stumble cards
    const cardsToPreload = [...lookaheadCards];
    for (const id of this.retainedStumbleIds) {
      if (!this.bufferMap.has(id)) {
        const sc = cards.find((c) => c?.id === id) || (options?.stumbleQueue || []).find((c) => c?.id === id);
        if (sc) cardsToPreload.push(sc);
      }
    }

    await Promise.all(
      cardsToPreload.map(async (card) => {
        if (!card || !card.id || this.bufferMap.has(card.id)) return;
        try {
          const buffer = await this.fetchAudio(card);
          if (buffer) {
            this.bufferMap.set(card.id, buffer);
          }
        } catch (err) {
          // Graceful fallback to speech synthesis or silence
        }
      })
    );
  }

  /**
   * Default audio fetcher and decoder using Web Audio API.
   */
  async _defaultFetchAudio(card) {
    let arrayBuffer = null;

    if (this.mediaResolver && card?.media) {
      try {
        arrayBuffer = await this.mediaResolver(card);
      } catch {
        arrayBuffer = null;
      }
    }

    if (!arrayBuffer) {
      // (#87) A deck may carry a same-origin clip path in the audio field; the
      // media resolver refuses a non-id, so fall through to fetching the path.
      let url = card?.audio || card?.audioUrl;
      if (!url && isSameOriginClipPath(card?.media)) url = card.media.trim();
      if (!url || typeof fetch === "undefined") return null;
      const res = await fetch(url);
      if (!res.ok) throw new Error(`Audio fetch failed: HTTP ${res.status}`);
      arrayBuffer = await res.arrayBuffer();
    }
    if (!arrayBuffer) return null;

    if (!this.ctx && typeof AudioContext !== "undefined") {
      this.ctx = new AudioContext();
    }
    if (!this.ctx) return null;
    return await this.ctx.decodeAudioData(arrayBuffer);
  }

  /**
   * Idempotent trigger to stop active playback and cancel speech synthesis.
   */
  stopAll() {
    if (typeof this.activeAbort === "function") {
      this.activeAbort();
      this.activeAbort = null;
    }
    if (this._speakTimer) {
      clearTimeout(this._speakTimer);
      this._speakTimer = null;
    }

    if (this.activeSource) {
      try {
        this.activeSource.stop();
      } catch {}
      try {
        this.activeSource.disconnect();
      } catch {}
      this.activeSource = null;
    }

    // (#70) Only cancel a live utterance: Chrome (notably Android) drops an
    // utterance queued in the same tick as cancel(), which silenced every card.
    const busy = this.isSpeaking || this.speechSynthesis?.speaking || this.speechSynthesis?.pending;
    if (this.speechSynthesis && busy) {
      try {
        this.speechSynthesis.cancel();
      } catch {}
    }
    this.isSpeaking = false;
  }

  /**
   * Plays audio for the mounted card or specified card.
   * Employs fallback cascade: Web Audio Buffer -> Speech Synthesis -> Silence.
   * Cleanly handles early advancement without throwing unhandled rejections.
   * Honors autoplay settings: "mount" | "reveal" | "mute".
   *
   * @param {object} [card=this.activeCard]
   * @param {string} [trigger="mount"] - "mount" | "reveal"
   * @returns {Promise<{ status: string, mode: string, lang?: string }>}
   */
  async playCurrent(card = this.activeCard, trigger = "mount") {
    this.stopAll();
    if (!card) return { status: "empty", mode: "none" };

    if (this.autoplaySetting === AutoplaySettings.MUTE) {
      return { status: "muted", mode: "none" };
    }
    if (this.autoplaySetting === AutoplaySettings.REVEAL && trigger === "mount") {
      return { status: "skipped", mode: "none" };
    }

    const cardId = card.id;
    let buffer = cardId ? this.bufferMap.get(cardId) : null;

    if (!buffer && (card.media || card.audio || card.audioUrl)) {
      try {
        buffer = await this.fetchAudio(card);
        if (buffer && cardId) this.bufferMap.set(cardId, buffer);
      } catch {}
    }

    // Tier 1: Web Audio Buffer. The AudioContext is created and resumed here
    // only, so the speech tier never waits on it: a parked autoplay resume must
    // not park a spoken card (#70).
    if (buffer) {
      if (!this.ctx && typeof AudioContext !== "undefined") {
        this.ctx = new AudioContext();
      }
      if (this.ctx && this.ctx.state === "suspended") {
        try {
          await this.resumeContext();
        } catch {}
      }
      if (this.ctx) {
        return new Promise((resolve) => {
          let aborted = false;
          try {
            const source = this.ctx.createBufferSource();
            source.buffer = buffer;
            source.connect(this.ctx.destination);
            this.activeSource = source;

            this.activeAbort = () => {
              aborted = true;
              resolve({ status: "aborted", mode: "webaudio" });
            };

            source.onended = () => {
              if (this.activeSource === source) {
                this.activeSource = null;
                this.activeAbort = null;
              }
              if (!aborted) resolve({ status: "finished", mode: "webaudio" });
            };

            source.start(0);
          } catch (err) {
            resolve(this._playSpeechSynthesis(card));
          }
        });
      }
    }

    // Tier 2: Speech Synthesis
    if (this.speechSynthesis && (card.answer || card.prompt || card.script)) {
      return this._playSpeechSynthesis(card);
    }

    // Tier 3: Silence
    return { status: "silence", mode: "fallback" };
  }

  /**
   * (#65) Re-resolves the voice choice when the browser reports its voice list.
   * `voiceschanged` clears the per-language cache so the next utterance picks
   * from the now-complete list.
   */
  attachVoicesListener() {
    if (this._voicesListenerAttached || !this.speechSynthesis) return;
    const synth = this.speechSynthesis;
    const clear = () => this._voiceCache.clear();
    try {
      if (typeof synth.addEventListener === "function") {
        synth.addEventListener("voiceschanged", clear);
      } else {
        const previous = synth.onvoiceschanged;
        synth.onvoiceschanged = (...args) => {
          clear();
          if (typeof previous === "function") previous.apply(synth, args);
        };
      }
      this._voicesListenerAttached = true;
    } catch {
      // A synth that rejects listeners still speaks with the browser default.
    }
  }

  /**
   * (#65) The available voices, or an empty list when unsupported. Older mocks
   * and browsers without `getVoices()` fall through to a silent voice choice.
   */
  _getVoices() {
    const synth = this.speechSynthesis;
    if (!synth || typeof synth.getVoices !== "function") return [];
    try {
      const voices = synth.getVoices();
      return Array.isArray(voices) ? voices : [];
    } catch {
      return [];
    }
  }

  /**
   * (#65, #70) Picks a voice and spoken language for a locale, caching per
   * language. Tags are normalised first (`normalizeVoiceTag`), so desktop
   * BCP-47 (`zh-CN`, `en-US`) and Android Google TTS (`zh_CN_#Hans`, `en_AU`)
   * compare equal; the match order is exact tag -> base language -> language
   * prefix. Only a language-compatible voice is chosen: with no match the
   * locale is kept and `voice` stays unset, so an unrelated default voice is
   * never forced onto the text (which silences Android Chrome).
   */
  _resolveSpeech(locale) {
    if (this._voiceCache.has(locale)) return this._voiceCache.get(locale);

    const voices = this._getVoices();
    const want = normalizeVoiceTag(locale);
    const base = want.split("-")[0];
    const tagOf = (v) => normalizeVoiceTag(v?.lang);

    const match =
      voices.find((v) => tagOf(v) === want) ||
      voices.find((v) => tagOf(v) === base) ||
      voices.find((v) => base && tagOf(v).startsWith(base + "-"));

    // (#70) Never set a voice whose language disagrees with the text: Android
    // Chrome renders nothing when `utterance.voice.lang` and `utterance.lang`
    // differ. With no language-compatible voice, leave `voice` unset and let
    // `lang` drive the engine (Google TTS then picks the right voice) — the
    // previous "force the default voice" fallback is what silenced every deck.
    const decision = { voice: match || null, lang: locale };

    this._voiceCache.set(locale, decision);
    return decision;
  }

  _playSpeechSynthesis(card) {
    return new Promise((resolve) => {
      let aborted = false;
      try {
        // Speak the side being drilled, never the translated answer: for a
        // "我 -> wo3" card, "wo3" is romanisation, not a word to pronounce.
        const text = card.speech || card.prompt || card.answer || card.script || "";
        // (#66) A declared language always wins; detection runs only when
        // neither the card nor the deck names one, and never changes the text.
        const declared = card.lang || this.speechLang || card.answerLang || "";
        const locale = toSpokenLocale(declared || detectLanguage(text, "en"));
        const { voice, lang } = this._resolveSpeech(locale);
        const UtteranceClass =
          typeof SpeechSynthesisUtterance !== "undefined"
            ? SpeechSynthesisUtterance
            : this.options.SpeechSynthesisUtterance;

        if (!UtteranceClass || !this.speechSynthesis || typeof this.speechSynthesis.speak !== "function") {
          return resolve({ status: "silence", mode: "fallback" });
        }

        const utterance = new UtteranceClass(text);
        utterance.lang = lang;
        if (voice) utterance.voice = voice;
        utterance.rate = this.speechRate;

        this.activeAbort = () => {
          aborted = true;
          if (this._speakTimer) {
            clearTimeout(this._speakTimer);
            this._speakTimer = null;
          }
          try {
            this.speechSynthesis.cancel();
          } catch {}
          this.isSpeaking = false;
          resolve({ status: "aborted", mode: "speech" });
        };

        utterance.onend = () => {
          this.isSpeaking = false;
          this.activeAbort = null;
          if (!aborted) resolve({ status: "finished", mode: "speech", lang });
        };

        utterance.onerror = () => {
          this.isSpeaking = false;
          this.activeAbort = null;
          resolve({ status: "silence", mode: "fallback" });
        };

        this.isSpeaking = true;
        // (#70) Queue the utterance on the next task: Chrome (notably Android)
        // drops an utterance issued in the same tick as cancel().
        if (this._speakTimer) clearTimeout(this._speakTimer);
        this._speakTimer = setTimeout(() => {
          this._speakTimer = null;
          if (aborted) return;
          try {
            this.speechSynthesis.speak(utterance);
          } catch {
            this.isSpeaking = false;
            this.activeAbort = null;
            resolve({ status: "silence", mode: "fallback" });
          }
        }, 0);
      } catch {
        resolve({ status: "silence", mode: "fallback" });
      }
    });
  }

  getLookaheadQueue() {
    return [...this.lookaheadQueue];
  }

  isBuffered(cardId) {
    return this.bufferMap.has(cardId);
  }

  getBufferSize() {
    return this.bufferMap.size;
  }
}

