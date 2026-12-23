/**
 * js/state.js — decks, progress and preferences.
 *
 * Three things are kept apart so none can clobber another:
 *   content   Built-in decks come from data/*.json every launch (never copied
 *             into storage). Your own decks, and cards you add to built-in
 *             decks, live in `customDecks` / `extraCards`.
 *   progress  Per card, keyed "deckId::cardId": weight, attempts, correct, last seen.
 *   prefs     Current deck, plus per-deck checking mode and selected units.
 */

import { Modes, Roles, SYSTEMS, effectiveMode } from "./normalizer.js";
import { STOP_WORDS } from "./cloze.js";
import { normalizeReviewPref } from "./review-pacing.js";

const STORAGE_KEY = "reflex_v3";
const LEGACY_STORAGE_KEY = "speedrecall_v3";
const LEGACY_KEY = "speedrecall_state_v2";
const LEDGER_LOG_KEY = "reflex_token_ledger";
const LEGACY_LEDGER_KEYS = ["speedrecall_token_ledger", "speedrecall_ledger_log_v1"];
const MANIFEST_URL = "./data/manifest.json";

const DAY = 86400000;
const HALF_LIFE_DAYS = 7; // learned weights drift back to neutral over time
const MIN_WEIGHT = 0.2;
const MAX_WEIGHT = 6;

export const unitKey = (card) => `${card.group || "General"}::${card.unit || "General"}`;

/**
 * Append-only log and in-memory ledger tracking token-level reviews and errors.
 */
export class TokenExposureLedger {
  constructor(storageKey = LEDGER_LOG_KEY) {
    this.storageKey = storageKey;
    this.tokens = new Map();
    this.load();
  }

  #normalizeToken(token) {
    return String(token ?? "").trim().toLowerCase();
  }

  load() {
    this.tokens.clear();
    try {
      if (typeof localStorage === "undefined") return;
      let raw = localStorage.getItem(this.storageKey);
      if (!raw) {
        for (const legacyKey of LEGACY_LEDGER_KEYS) {
          const legacyRaw = localStorage.getItem(legacyKey);
          if (legacyRaw) {
            raw = legacyRaw;
            try {
              localStorage.setItem(this.storageKey, legacyRaw);
            } catch {
              /* ignore */
            }
            break;
          }
        }
      }
      if (!raw) return;
      const lines = raw.split("\n");
      for (const line of lines) {
        if (!line.trim()) continue;
        const entry = JSON.parse(line);
        this.#applyEntry(entry, false);
      }
    } catch (err) {
      console.warn("Could not load token exposure ledger", err);
    }
  }

  #applyEntry({ token, success, t }, append = false) {
    const key = this.#normalizeToken(token);
    if (!key) return;
    const prev = this.tokens.get(key) || { text: token, reviews: 0, errors: 0, lastSeen: 0 };
    this.tokens.set(key, {
      text: prev.text || token,
      reviews: prev.reviews + 1,
      errors: prev.errors + (success ? 0 : 1),
      lastSeen: t || Date.now()
    });
    if (append && typeof localStorage !== "undefined") {
      try {
        const raw = localStorage.getItem(this.storageKey) || "";
        const line = JSON.stringify({ token: key, success, t: t || Date.now() });
        localStorage.setItem(this.storageKey, raw ? `${raw}\n${line}` : line);
      } catch (err) {
        console.warn("Could not append to token ledger log", err);
      }
    }
  }

  recordExposure(token, success = true) {
    this.#applyEntry({ token, success, t: Date.now() }, true);
  }

  getTokenStats(token) {
    const key = this.#normalizeToken(token);
    const s = this.tokens.get(key);
    return s ? { ...s } : { text: token, reviews: 0, errors: 0, lastSeen: 0 };
  }

  getLeastDrilledToken(tokens = [], options = {}) {
    if (!tokens || tokens.length === 0) return null;
    const saturationLimit = typeof options === "number" ? options : (options?.saturationLimit ?? 5);
    const customStopWords = options?.stopWords || STOP_WORDS;

    // Filter out predefined stop words unless all candidate tokens are stop words
    const candidateNonStop = tokens.filter((t) => {
      const norm = this.#normalizeToken(t);
      return !customStopWords.has(norm);
    });
    const pool = candidateNonStop.length > 0 ? candidateNonStop : tokens;

    // 1. Prioritize unsaturated tokens (reviews < saturationLimit)
    const unsaturated = pool.filter((t) => {
      const stats = this.getTokenStats(t);
      return stats.reviews < saturationLimit;
    });

    if (unsaturated.length > 0) {
      let leastToken = unsaturated[0];
      let minReviews = Infinity;
      let maxErrors = -1;

      for (const t of unsaturated) {
        const stats = this.getTokenStats(t);
        if (stats.reviews < minReviews) {
          minReviews = stats.reviews;
          maxErrors = stats.errors;
          leastToken = t;
        } else if (stats.reviews === minReviews && stats.errors > maxErrors) {
          maxErrors = stats.errors;
          leastToken = t;
        }
      }
      return leastToken;
    }

    // 2. Fallback on Full Saturation:
    // If all tokens have reached the saturation limit in the ledger, the engine falls back
    // to selecting the token with the oldest last-reviewed timestamp, ensuring a cloze blank is always generated.
    let oldestToken = pool[0];
    let oldestTimestamp = Infinity;

    for (const t of pool) {
      const stats = this.getTokenStats(t);
      const seen = stats.lastSeen || 0;
      if (seen < oldestTimestamp) {
        oldestTimestamp = seen;
        oldestToken = t;
      }
    }

    return oldestToken || pool[0];
  }

  clear() {
    this.tokens.clear();
    try {
      if (typeof localStorage !== "undefined") {
        localStorage.removeItem(this.storageKey);
      }
    } catch {}
  }
}

function emptyState() {
  return {
    version: 3,
    customDecks: {},
    extraCards: {},
    deletedDecks: {},
    progress: {},
    seen: {},
    seenToday: {},
    prefs: {
      currentDeckId: "",
      decks: {},
      run: { mode: "zen", size: 10 },
      // Review pacing (#116): a global learner default, never prefs.decks[id].mode.
      review: { preset: "classic", custom: { front: 2, afterSpeech: 0.7, silent: 2 } }
    },
    sync: { lastSynced: null }
  };
}

/** Local calendar day as `YYYY-MM-DD`, for the daily-freshness count (#54). */
export function dayKey(now = Date.now()) {
  const d = new Date(now);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}

/** Accepts `answer: "x"` or `answers: ["x", ...]`; returns a clean card. */
export function normalizeCard(raw, fallbackId) {
  if (!raw || typeof raw !== "object") return null;
  const rawAnswers = Array.isArray(raw.answers)
    ? raw.answers
    : (raw.answer !== undefined ? [raw.answer] : (raw.phonetic !== undefined ? [raw.phonetic] : []));
  const answers = rawAnswers
    .map((a) => String(a ?? "").normalize("NFC").trim())
    .filter(Boolean);
  const aliases = (Array.isArray(raw.aliases) ? raw.aliases : (raw.alias ? [raw.alias] : []))
    .map((a) => String(a ?? "").normalize("NFC").trim())
    .filter(Boolean);
  const prompt = String(raw.prompt ?? raw.script ?? raw.phonetic ?? "").normalize("NFC").trim();
  if (!prompt || answers.length === 0) return null;
  const id = String(raw.id || fallbackId).normalize("NFC");
  const group = String(raw.group || "General").normalize("NFC").trim();
  const unit = String(raw.unit || "General").normalize("NFC").trim();
  const subtitle = String(raw.subtitle ?? raw.gloss ?? "").normalize("NFC").trim();
  const script = raw.script !== undefined && raw.script !== null ? String(raw.script).normalize("NFC").trim() : null;
  const phonetic = String(raw.phonetic ?? answers[0] ?? "").normalize("NFC").trim();
  const gloss = String(raw.gloss ?? subtitle ?? "").normalize("NFC").trim();
  const lang = String(raw.lang || "").normalize("NFC").trim();
  const audio = raw.audio !== undefined ? raw.audio : null;
  const isCloze = Boolean(raw.isCloze);

  return {
    id,
    group,
    unit,
    prompt,
    subtitle,
    answers,
    aliases,
    script,
    phonetic,
    gloss,
    lang,
    audio,
    isCloze
  };
}


/** Normalises a deck's declared fields (format 2). Unknown roles/systems fall back. */
function normaliseFields(raw) {
  if (!Array.isArray(raw)) return [];
  const roleValues = Object.values(Roles);
  return raw.map((f) => ({
    id: String(f.id || "").trim(),
    label: String(f.label || f.id || "").trim(),
    role: roleValues.includes(f.role) ? f.role : Roles.CONTEXT,
    system: SYSTEMS[f.system] ? f.system : "plain",
    lang: String(f.lang || "").trim(),
    accepts: Array.isArray(f.accepts) ? f.accepts.map((a) => String(a)) : [],
    required: Boolean(f.required)
  })).filter((f) => f.id);
}

/**
 * The inferred field set for a deck that declares none (a custom deck from the
 * current editor, until slice 3 re-authors it in format 2). The ids are the old
 * fixed role names so a legacy deck's target keeps its grading system.
 */
function legacyFields(raw = {}) {
  const targetSystem = raw.romanization === "pinyin" ? "pinyin" : "latin-diacritic";
  const answerLang = String(raw.answerLang || "");
  return [
    { id: "script", label: "Target language", role: Roles.WRITING, system: "plain", lang: String(raw.lang || ""), accepts: [], required: false },
    { id: "phonetic", label: "Phonetic", role: Roles.PHONETIC, system: targetSystem, lang: answerLang, accepts: [], required: false },
    { id: "gloss", label: "Meaning", role: Roles.MEANING, system: "plain", lang: answerLang, accepts: [], required: false },
    { id: "subtitle", label: "Hint", role: Roles.CONTEXT, system: "plain", lang: "", accepts: [], required: false }
  ];
}

/** Maps a legacy card's fixed slots onto `values` for a deck's declared fields. */
function legacyValues(fields, raw = {}) {
  const answers = Array.isArray(raw.answers)
    ? raw.answers
    : (raw.answer !== undefined ? [raw.answer] : (raw.phonetic !== undefined ? [raw.phonetic] : []));
  const str = (v) => (v == null ? "" : String(v).normalize("NFC").trim());
  const firstAnswer = str(answers[0]);
  const prompt = str(raw.prompt ?? raw.script ?? raw.phonetic);
  const byRole = {
    [Roles.WRITING]: str(raw.script ?? raw.prompt ?? raw.phonetic),
    [Roles.PHONETIC]: str(raw.phonetic ?? firstAnswer),
    [Roles.MEANING]: str(raw.gloss ?? raw.subtitle),
    [Roles.CONTEXT]: str(raw.subtitle ?? raw.gloss)
  };
  const values = {};
  for (const f of fields) {
    const v = byRole[f.role] || "";
    if (v) values[f.id] = v;
  }
  // The deck's prompt field must carry the prompt even if its role is unusual.
  const promptField = fields.find((f) => f.id === (Array.isArray(raw.defaultPair?.prompt) ? raw.defaultPair.prompt[0] : raw.defaultPair?.prompt));
  if (prompt && promptField && !values[promptField.id]) values[promptField.id] = prompt;
  return values;
}

/** A card's `values`: kept as declared (mapped onto the deck's fields), or read from a legacy card's fixed slots. */
function cardValuesFor(deck, raw = {}) {
  const fields = deck.fields || [];
  const known = new Set(fields.map((f) => f.id));
  if (raw && raw.values && typeof raw.values === "object") {
    const values = {};
    for (const [id, v] of Object.entries(raw.values)) {
      if (v == null) continue;
      if (known.size && !known.has(id)) continue; // only the deck's own fields
      const s = String(v).normalize("NFC").trim();
      if (s) values[id] = s;
    }
    return values;
  }
  return legacyValues(fields, raw);
}

/** Extra accepted answers on a card: `accepts` plus legacy `answers[1..]`/`aliases`. */
function cardAcceptsFor(raw = {}) {
  const answers = Array.isArray(raw.answers) ? raw.answers : [];
  const accepts = Array.isArray(raw.accepts) ? raw.accepts : [];
  const aliases = Array.isArray(raw.aliases) ? raw.aliases : (raw.alias !== undefined ? [raw.alias] : []);
  const out = [];
  for (const a of [...accepts, ...answers.slice(1), ...aliases]) {
    const s = String(a ?? "").normalize("NFC").trim();
    if (s && !out.includes(s)) out.push(s);
  }
  return out;
}

/**
 * The runtime view of a card, resolved from `values` + `fields` (format 2) or
 * passed through unchanged for a legacy card. The engine, the editor and the
 * app read prompt/answer/subtitle/script/phonetic/gloss from this, never from
 * the stored card. Replaces the projection slice 1 stored on the card.
 */
export function cardView(deck, card) {
  if (!card) return null;
  const fields = Array.isArray(deck?.fields) ? deck.fields : [];
  const values = card.values;
  if (!values || !fields.length) return { ...card };

  const val = (id) => (values[id] != null ? String(values[id]).normalize("NFC").trim() : "");
  const byId = (id) => fields.find((f) => f.id === id);
  const byRole = (role, excludeId) => fields.find((f) => f.role === role && f.id !== excludeId) || fields.find((f) => f.role === role);
  const pair = deck.defaultPair || {};
  const promptIds = (Array.isArray(pair.prompt) ? pair.prompt : [pair.prompt]).filter(Boolean);
  const targetId = pair.target;
  const prompt = promptIds.map(val).filter(Boolean).join(" ");
  const answer = val(targetId);
  const accepts = Array.isArray(card.accepts) ? card.accepts : [];
  const writing = byRole(Roles.WRITING, targetId);
  const phonetic = fields.find((f) => f.role === Roles.PHONETIC);
  const meaning = fields.find((f) => f.role === Roles.MEANING);
  const context = fields.find((f) => f.role === Roles.CONTEXT);
  const promptField = byId(promptIds[0]);
  const mediaField = fields.find((f) => f.system === "audio") || fields.find((f) => f.role === Roles.AUDIO);
  const media = mediaField ? val(mediaField.id) : "";
  const imageField = fields.find((f) => f.system === "image");
  const image = imageField ? val(imageField.id) : "";
  const speechId = deck.speechField || writing?.id || fields[0]?.id;
  const speechField = byId(speechId);
  // A media field is an audio clip, not text: never read its id out loud.
  const speechIsMedia = speechField?.system === "audio";
  const speech = speechIsMedia
    ? (writing ? val(writing.id) : "") || prompt
    : speechField
      ? val(speechField.id) || prompt
      : prompt;
  return {
    ...card,
    prompt: prompt || answer,
    answer,
    answers: [answer, ...accepts].filter(Boolean),
    aliases: accepts,
    subtitle: (context ? val(context.id) : "") || (meaning ? val(meaning.id) : ""),
    script: writing ? val(writing.id) || null : null,
    phonetic: phonetic ? val(phonetic.id) : answer,
    gloss: meaning ? val(meaning.id) : "",
    media,
    image,
    speech,
    lang: (speechIsMedia ? writing?.lang || "" : speechField?.lang || "") || deck.lang || "",
    isCloze: Boolean(card.isCloze) || promptField?.system === "sentence" || /\{\{c\d*::/.test(prompt)
  };
}

/** The prompt/target role options for the role matrix: the deck's own fields. */
export function roleOptionsFor(deck) {
  const fields = Array.isArray(deck?.fields) ? deck.fields : [];
  if (fields.length) return fields.map((f) => ({ id: f.id, label: f.label || f.id }));
  return [
    { id: "script", label: "Target language" },
    { id: "phonetic", label: "Phonetic" },
    { id: "gloss", label: "Meaning" }
  ];
}

/** Required field ids a card has no value for (format 2). */
export function missingRequired(fields, card) {
  if (!Array.isArray(fields) || !card) return [];
  const values = card.values || {};
  return fields
    .filter((f) => f.required && (values[f.id] == null || String(values[f.id]).trim() === ""))
    .map((f) => f.id);
}

export function normalizeDeckMeta(raw = {}) {
  // Format 2 (#40): the deck declares its fields; a deck that declares none
  // (a custom deck until slice 3) gets the inferred legacy field set, so every
  // deck the engine sees carries `fields`/`defaultPair`/`speechField`.
  const declared = normaliseFields(raw.fields);
  const fields = declared.length ? declared : legacyFields(raw);
  const meta = {
    name: String(raw.name || "Untitled deck").trim(),
    lang: raw.lang || "",
    answerLang: raw.answerLang || "",
    romanization: raw.romanization || "",
    dir: raw.dir || "",
    defaultMode: raw.defaultMode || Modes.STANDARD,
    fields
  };
  const target = raw.defaultPair?.target || (declared.length ? declared[0].id : "phonetic");
  const rawPrompt = raw.defaultPair?.prompt;
  const prompt = (Array.isArray(rawPrompt) ? rawPrompt : [rawPrompt]).filter(Boolean);
  meta.defaultPair = { prompt: prompt.length ? prompt : [declared.length ? declared[0].id : "script"], target };
  meta.speechField = raw.speechField || fields.find((f) => f.role === Roles.WRITING)?.id || fields[0].id;
  const speech = fields.find((f) => f.id === meta.speechField);
  if (speech?.lang) meta.lang = speech.lang;
  const targetField = fields.find((f) => f.id === meta.defaultPair.target);
  if (targetField?.lang) meta.answerLang = targetField.lang;
  // Everything the app writes is format 2 (#40); a stray format 1 is re-authored.
  meta.format = raw.format != null ? Number(raw.format) : 2;
  return meta;
}

/**
 * Normalises raw cards to lean format-2 cards against a field set: each card is
 * `{ id, group, unit, values, accepts }`. A legacy raw card is mapped by role;
 * a `values` card keeps only the ids the field set knows.
 */
export function normalizeCards(fields, rawCards = [], fallbackId = "") {
  return (rawCards || []).map((c, i) => {
    const id = String(c?.id || `${fallbackId}-${i}`).normalize("NFC");
    const values = cardValuesFor({ fields }, c);
    const missing = missingRequired(fields, { values });
    if (missing.length) console.warn(`Card ${id} is missing required field(s): ${missing.join(", ")}`);
    return {
      id,
      group: String(c?.group || "General").normalize("NFC").trim(),
      unit: String(c?.unit || "General").normalize("NFC").trim(),
      values,
      accepts: cardAcceptsFor(c)
    };
  }).filter((c) => Object.keys(c.values).length > 0);
}

/**
 * Normalises a whole deck to format 2: the deck meta plus cards that carry only
 * `{ id, group, unit, values, accepts }`. A legacy raw card is mapped onto the
 * deck's fields; the projected legacy view slice 1 stored is gone (#41).
 */
export function normalizeDeck(raw = {}, fallbackId = "") {
  const meta = normalizeDeckMeta(raw);
  return { ...meta, cards: normalizeCards(meta.fields, raw.cards, fallbackId || raw.id || "") };
}

/**
 * The union of two format-2 field lists, `primary` first: the primary
 * definition wins for a shared id and nothing in `secondary` is lost (#89).
 * Which list is primary decides whose order and shared definitions survive.
 */
function reconcileFields(primary = [], secondary = []) {
  const out = [];
  const seen = new Set();
  for (const f of [...(primary || []), ...(secondary || [])]) {
    if (!f || !f.id || seen.has(f.id)) continue;
    seen.add(f.id);
    out.push(f);
  }
  return out;
}

/** Records, per deck, the raw card values whose field id the merged schema cannot hold (#89). */
function collectUnrepresented(rawCards, fields, into, deckId) {
  const known = new Set((fields || []).map((f) => f.id));
  const set = into.get(deckId) || new Set();
  for (const card of rawCards || []) {
    const values = card && card.values;
    if (!values || typeof values !== "object" || Array.isArray(values)) continue;
    for (const [id, v] of Object.entries(values)) {
      if (v == null || String(v).trim() === "") continue;
      if (!known.has(id)) set.add(id);
    }
  }
  if (set.size) into.set(deckId, set);
}

/** A clean `format: 2` deck for export: no runtime keys (id, builtIn, romanization…). */
export function deckForExport(deck) {
  if (!deck) return null;
  return {
    format: 2,
    name: deck.name || "Untitled deck",
    lang: deck.lang || "",
    fields: (deck.fields || []).map((f) => ({
      id: f.id,
      label: f.label || f.id,
      role: f.role,
      system: f.system,
      lang: f.lang || "",
      required: Boolean(f.required)
    })),
    defaultPair: { prompt: [...(deck.defaultPair?.prompt || [])], target: deck.defaultPair?.target },
    speechField: deck.speechField,
    cards: (deck.cards || []).map((c) => ({
      id: c.id,
      group: c.group || "General",
      unit: c.unit || "General",
      values: { ...(c.values || {}) },
      accepts: [...(c.accepts || [])]
    }))
  };
}

export class Store extends EventTarget {
  constructor() {
    super();
    this.state = this.#load();
    this.builtIn = {}; // id -> deck (from data files)
    this.builtInOrder = [];
    this.session = { correct: 0, attempts: 0, streak: 0 };
    this.tokenLedger = new TokenExposureLedger();
    this.stumbleQueue = [];
    this._deckCache = new Map();
  }


  /* ---------- lifecycle ---------- */

  async init() {
    this.state = this.#load();
    await this.#loadBuiltIns();
    this.#migrateLegacy();
    const ids = this.deckIds();
    if (!this.decksExists(this.state.prefs.currentDeckId)) {
      this.state.prefs.currentDeckId = this.defaultDeckId || ids[0] || "";
    }
    this.save();
  }

  #load() {
    try {
      if (typeof localStorage === "undefined") return emptyState();
      let raw = localStorage.getItem(STORAGE_KEY);
      if (!raw) {
        const legacyRaw = localStorage.getItem(LEGACY_STORAGE_KEY);
        if (legacyRaw) {
          raw = legacyRaw;
          try {
            localStorage.setItem(STORAGE_KEY, legacyRaw);
          } catch {
            /* ignore */
          }
        }
      }
      if (raw) {
        const parsed = JSON.parse(raw);
        if (parsed?.version === 3) return { ...emptyState(), ...parsed };
      }
    } catch (err) {
      console.warn("Could not read saved state", err);
    }
    return emptyState();
  }

  save() {
    this._deckCache.clear();
    try {
      if (typeof localStorage === "undefined") return;
      localStorage.setItem(STORAGE_KEY, JSON.stringify(this.state));
    } catch (err) {
      console.error("Could not save state", err);
      this.dispatchEvent(new CustomEvent("save-failed"));
    }
  }


  async #loadBuiltIns() {
    // Build into locals and assign atomically: init() can run again (e.g. when a
    // new service worker claims the page), and appending would duplicate decks.
    const builtIn = {};
    const order = [];
    try {
      const res = await fetch(MANIFEST_URL, { cache: "no-cache" });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const manifest = await res.json();
      this.defaultDeckId = manifest.defaultDeckId;
      const results = await Promise.all(
        manifest.decks.map(async (entry) => {
          try {
            const r = await fetch(entry.file, { cache: "no-cache" });
            if (!r.ok) throw new Error(`HTTP ${r.status}`);
            const data = await r.json();
            const deck = normalizeDeck({ ...data, ...entry }, entry.id);
            return [entry.id, { ...deck, builtIn: true }];
          } catch (err) {
            console.warn(`Could not load deck ${entry.file}`, err);
            return null;
          }
        })
      );
      for (const r of results) {
        if (!r) continue;
        builtIn[r[0]] = r[1];
        order.push(r[0]);
      }
    } catch (err) {
      console.warn("Could not load built-in decks", err);
    }
    if (order.length) {
      this.builtIn = builtIn;
      this.builtInOrder = order;
    }
  }

  /** One-off import of the old v2 storage format. */
  #migrateLegacy() {
    let raw;
    try {
      raw = localStorage.getItem(LEGACY_KEY);
    } catch {
      return;
    }
    if (!raw) return;
    try {
      const old = JSON.parse(raw);
      this.importLegacyDecks(old.decks || {});
      if (old.currentDeckId) this.state.prefs.currentDeckId = old.currentDeckId;
      localStorage.removeItem(LEGACY_KEY);
    } catch (err) {
      console.warn("Legacy migration skipped", err);
    }
  }

  /** Old format: { deckId: { name, defaultMode, cards: [{..., weight}] } } */
  importLegacyDecks(decks) {
    const now = Date.now();
    for (const [deckId, deck] of Object.entries(decks)) {
      if (!deck || !Array.isArray(deck.cards)) continue;
      if (this.builtIn[deckId]) {
        const known = new Set(this.builtIn[deckId].cards.map((c) => c.id));
        const extras = [];
        for (const c of deck.cards) {
          if (known.has(c.id)) {
            if (typeof c.weight === "number" && c.weight !== 1) {
              this.state.progress[`${deckId}::${c.id}`] = { w: c.weight, n: 1, c: 0, t: now };
            }
          } else {
            extras.push(c);
          }
        }
        if (extras.length) this.addCards(deckId, extras, { silent: true });
      } else {
        this.state.customDecks[deckId] = {
          ...normalizeDeck({ ...deck, defaultMode: Modes.STANDARD }, deckId),
          updated: now
        };
      }
    }
  }

  /* ---------- decks ---------- */

  deckIds() {
    // De-dupe: a custom deck id could collide with a built-in after a merge.
    return [...new Set([...this.builtInOrder, ...Object.keys(this.state.customDecks)])];
  }

  decksExists(id) {
    return Boolean(id && (this.builtIn[id] || this.state.customDecks[id]));
  }

  getDeck(id = this.currentDeckId) {
    if (this._deckCache.has(id)) return this._deckCache.get(id);
    let deck = null;
    if (this.builtIn[id]) {
      const extra = this.state.extraCards[id] || [];
      const base = this.builtIn[id];
      // A built-in deck is already format 2; extra cards (editor/import) are
      // legacy and get mapped onto the same fields by normalizeDeck.
      deck = { ...normalizeDeck({ ...base, cards: [...base.cards, ...extra] }, id), id, builtIn: true };
    } else if (this.state.customDecks[id]) {
      // A custom deck from the current editor is legacy-shaped; normalise it to
      // format 2 at read time so the engine sees one shape (#41).
      deck = { ...normalizeDeck(this.state.customDecks[id], id), id, builtIn: false };
    }
    if (deck) this._deckCache.set(id, deck);
    return deck;
  }

  get currentDeckId() {
    return this.state.prefs.currentDeckId;
  }

  get currentDeck() {
    return this.getDeck(this.currentDeckId);
  }

  setDeck(id) {
    if (!this.decksExists(id) || id === this.currentDeckId) return;
    this.state.prefs.currentDeckId = id;
    this.resetSession();
    this.save();
    this.dispatchEvent(new CustomEvent("deck-changed"));
  }

  #deckPrefs(id = this.currentDeckId) {
    const p = this.state.prefs.decks;
    if (!p[id]) p[id] = { mode: null, units: null };
    return p[id];
  }

  get mode() {
    const deck = this.currentDeck;
    return effectiveMode(this.#deckPrefs().mode || deck?.defaultMode, deck);
  }

  setMode(mode) {
    this.#deckPrefs().mode = mode;
    this.save();
    this.dispatchEvent(new CustomEvent("mode-changed"));
  }

  /* ---------- run shape (#54) ---------- */

  /** "zen" (endless, default) or "sprint" (a gated set). */
  get runMode() {
    return this.state.prefs.run?.mode === "sprint" ? "sprint" : "zen";
  }

  /** The gated sprint length in cards (default 10); 0 means "the whole pool". */
  get sprintSize() {
    const n = this.state.prefs.run?.size;
    return Number.isFinite(n) && n >= 0 ? n : 10;
  }

  setRun(mode, size) {
    const run = this.state.prefs.run || {};
    run.mode = mode === "sprint" ? "sprint" : "zen";
    if (Number.isFinite(size)) run.size = Math.max(0, Math.trunc(size));
    this.state.prefs.run = run;
    this.save();
    this.dispatchEvent(new CustomEvent("run-changed"));
  }

  /* ---------- Review pacing (#116) ---------- */

  /**
   * The normalised Review pacing preference `{ preset, custom }`, tolerating an
   * old save with no `prefs.review` (which loads Classic). A non-object or an
   * unknown preset also falls back to Classic; the pure rules live in
   * `review-pacing.js`.
   */
  get reviewPref() {
    return normalizeReviewPref(this.state.prefs.review);
  }

  /** Stores a Review pacing preference (normalised) and announces the change. */
  setReviewPref(pref) {
    this.state.prefs.review = normalizeReviewPref(pref);
    this.save();
    this.dispatchEvent(new CustomEvent("review-pacing-changed"));
  }

  /* ---------- daily freshness (#54) ---------- */

  /** Times this card has been dealt today (0 when it has not, or the date turned). */
  todaySeen(card, deckId = this.currentDeckId, now = Date.now()) {
    if (!card?.id) return 0;
    const e = this.state.seenToday?.[`${deckId}::${card.id}`];
    return e && e.d === dayKey(now) ? e.n : 0;
  }

  /** Records one deal of `card` today; resets the count when the day changes. */
  recordSeenToday(card, deckId = this.currentDeckId, now = Date.now()) {
    if (!card?.id) return;
    const today = (this.state.seenToday ||= {});
    const key = `${deckId}::${card.id}`;
    const day = dayKey(now);
    const prev = today[key];
    today[key] = prev && prev.d === day ? { d: day, n: prev.n + 1 } : { d: day, n: 1 };
    this.save();
  }

  /** A deal weight in (0, 1]: 1 unseen today, 1/(1+n) after n deals today. */
  todayFreshness(card, deckId = this.currentDeckId, now = Date.now()) {
    return 1 / (1 + this.todaySeen(card, deckId, now));
  }

  /** { group: { unit: cards[] } } in file order. */
  hierarchy(deck = this.currentDeck) {
    const out = {};
    for (const card of deck?.cards || []) {
      const g = card.group || "General";
      const u = card.unit || "General";
      ((out[g] ||= {})[u] ||= []).push(card);
    }
    return out;
  }

  allUnitKeys(deck = this.currentDeck) {
    return [...new Set((deck?.cards || []).map(unitKey))];
  }

  /** Selected units for the current deck. Defaults to the first unit for a fresh deck. */
  get selectedUnits() {
    const prefs = this.#deckPrefs();
    const all = this.allUnitKeys();
    if (!Array.isArray(prefs.units)) return new Set(all.slice(0, 1));
    const valid = new Set(all);
    return new Set(prefs.units.filter((k) => valid.has(k)));
  }

  setUnits(keys) {
    this.#deckPrefs().units = [...keys];
    this.save();
    this.dispatchEvent(new CustomEvent("units-changed"));
  }

  toggleUnits(keys, on) {
    const sel = this.selectedUnits;
    for (const k of keys) on ? sel.add(k) : sel.delete(k);
    this.setUnits(sel);
  }

  pool() {
    const sel = this.selectedUnits;
    return (this.currentDeck?.cards || []).filter((c) => sel.has(unitKey(c)));
  }

  /* ---------- progress ---------- */

  #pkey(card, deckId = this.currentDeckId) {
    return `${deckId}::${card.id}`;
  }

  /** Weight with time decay toward 1.0 (neutral). */
  weight(card, now = Date.now()) {
    const p = this.state.progress[this.#pkey(card)];
    if (!p) return 1;
    const days = Math.max(0, (now - p.t) / DAY);
    return 1 + (p.w - 1) * Math.pow(0.5, days / HALF_LIFE_DAYS);
  }

  /** 0..1 — how well a card is known. Unseen = 0. */
  mastery(card) {
    if (!this.state.progress[this.#pkey(card)]) return 0;
    const w = this.weight(card);
    return Math.max(0, Math.min(1, (1 - w) / (1 - MIN_WEIGHT)));
  }

  unitMastery(cards) {
    if (!cards.length) return 0;
    return cards.reduce((s, c) => s + this.mastery(c), 0) / cards.length;
  }

  /* ---------- exposure (unscored modes) ---------- */

  /**
   * Records that a card was seen in an unscored (exposure) route, keyed like
   * progress but in its own `seen` map so it can never feed mastery (#26).
   * Distinct from `TokenExposureLedger`, which tracks tokens, not cards.
   */
  recordSeen(card, deckId = this.currentDeckId) {
    const seen = (this.state.seen ||= {});
    const key = this.#pkey(card, deckId);
    const prev = seen[key] || { n: 0, t: 0 };
    seen[key] = { n: prev.n + 1, t: Date.now() };
    this.save();
    this.dispatchEvent(new CustomEvent("stats-changed"));
  }

  /** Viewings of this card in unscored modes (0 when never seen). */
  seen(card, deckId = this.currentDeckId) {
    return this.state.seen?.[this.#pkey(card, deckId)]?.n || 0;
  }

  /** How many of `cards` have been seen at least once, for later display (#27/#28). */
  exposureOf(cards, deckId = this.currentDeckId) {
    let seen = 0;
    for (const c of cards) if (this.seen(c, deckId) > 0) seen++;
    return { seen, total: cards.length };
  }

  record(card, correct) {
    const key = this.#pkey(card);
    const w = this.weight(card);
    const prev = this.state.progress[key] || { n: 0, c: 0 };
    this.state.progress[key] = {
      w: correct ? Math.max(MIN_WEIGHT, w * 0.7) : Math.min(MAX_WEIGHT, w + 1.5),
      n: prev.n + 1,
      c: prev.c + (correct ? 1 : 0),
      t: Date.now()
    };
    const s = this.session;
    s.attempts++;
    if (correct) {
      s.correct++;
      s.streak++;
    } else {
      s.streak = 0;
      // Stumble re-insertion: clone card metadata so deck definitions are never mutated
      this.stumbleQueue.push({
        ...card,
        _stumbleId: `stumble-${Date.now()}-${Math.random()}`,
        _dueAfter: s.attempts + 3
      });
    }

    // Token exposure ledgering: record exposure for the tested token
    const token = card.target || (Array.isArray(card.answers) ? card.answers[0] : card.answer);
    if (token) {
      this.tokenLedger.recordExposure(token, correct);
    }

    this.save();
    this.dispatchEvent(new CustomEvent("stats-changed"));
  }

  resetSession() {
    this.session = { correct: 0, attempts: 0, streak: 0 };
    this.stumbleQueue = [];
    this.dispatchEvent(new CustomEvent("stats-changed"));
  }


  /* ---------- editing content ---------- */

  addCards(deckId, cards, { silent = false } = {}) {
    const raw = this.builtIn[deckId] || this.state.customDecks[deckId];
    if (!raw) return;
    const fields = normalizeDeck(raw, deckId).fields;
    const normalized = normalizeCards(fields, cards, `card-${Date.now()}`);
    if (this.builtIn[deckId]) {
      (this.state.extraCards[deckId] ||= []).push(...normalized);
    } else {
      const d = this.state.customDecks[deckId];
      d.cards = [...(d.cards || []), ...normalized];
      d.updated = Date.now();
    }
    // Make new units visible straight away
    const prefs = this.state.prefs.decks[deckId];
    if (prefs && Array.isArray(prefs.units)) {
      prefs.units = [...new Set([...prefs.units, ...normalized.map(unitKey)])];
    }
    if (!silent) {
      this.save();
      this.dispatchEvent(new CustomEvent("deck-updated"));
    }
  }

  /**
   * Creates a custom deck in `format: 2`. Accepts a full deck (`{ name, fields,
   * defaultPair, speechField, cards }`) or `(meta, cards)`; a legacy card list is
   * normalised onto the deck's fields.
   */
  createDeck(meta = {}, cards) {
    const rawCards = Array.isArray(cards) ? cards : (Array.isArray(meta.cards) ? meta.cards : []);
    const base = String(meta.name || "deck").toLowerCase().replace(/[^\p{L}\p{N}]+/gu, "-").replace(/^-|-$/g, "");
    let id = `my-${base || "deck"}`;
    let n = 2;
    while (this.decksExists(id)) id = `my-${base}-${n++}`;
    const deck = normalizeDeck({ ...meta, cards: rawCards }, id);
    const stored = { ...deck, updated: Date.now() };
    // A user copy of a built-in deck keeps a link to it (#53), so a later save
    // updates this copy instead of forking again.
    if (meta.forkOf) stored.forkOf = String(meta.forkOf);
    this.state.customDecks[id] = stored;
    delete this.state.deletedDecks[id];
    this.state.prefs.decks[id] = { mode: null, units: [...new Set(deck.cards.map(unitKey))] };
    this.save();
    this.setDeck(id);
    return id;
  }

  /** Overwrites a custom deck's meta and cards from the editor (format 2). */
  replaceDeck(id, meta = {}, cards) {
    if (!this.state.customDecks[id]) return false;
    const rawCards = Array.isArray(cards) ? cards : (Array.isArray(meta.cards) ? meta.cards : this.state.customDecks[id].cards);
    const deck = normalizeDeck({ ...meta, cards: rawCards }, id);
    const prev = this.state.customDecks[id];
    const stored = { ...deck, updated: Date.now() };
    const forkOf = meta.forkOf || prev.forkOf; // keep the built-in link (#53)
    if (forkOf) stored.forkOf = String(forkOf);
    this.state.customDecks[id] = stored;
    this.save();
    this.dispatchEvent(new CustomEvent("deck-updated"));
    return true;
  }

  deleteDeck(id) {
    if (!this.state.customDecks[id]) return;
    delete this.state.customDecks[id];
    delete this.state.prefs.decks[id];
    this.state.deletedDecks[id] = Date.now();
    for (const k of Object.keys(this.state.progress)) {
      if (k.startsWith(`${id}::`)) delete this.state.progress[k];
    }
    if (this.currentDeckId === id) this.state.prefs.currentDeckId = this.defaultDeckId || this.deckIds()[0];
    this.save();
    this.resetSession();
    this.dispatchEvent(new CustomEvent("deck-changed"));
  }

  resetProgress() {
    this.state.progress = {};
    this.state.seen = {};
    this.state.seenToday = {};
    this.save();
    this.resetSession();
    this.dispatchEvent(new CustomEvent("deck-updated"));
  }

  /**
   * True when the deck has any scored progress record (#27). Exposure-only
   * sessions (#26) do not count, so a deck seen only in audio still offers Start.
   */
  hasProgress(deckId = this.currentDeckId) {
    const prefix = `${deckId}::`;
    return Object.keys(this.state.progress || {}).some((k) => k.startsWith(prefix));
  }

  /* ---------- backup / sync payload ---------- */

  exportData() {
    const { deletedDecks, progress, prefs, seen } = this.state;
    // Custom decks and extra cards are exported in format 2, whatever shape they
    // are stored in (#42).
    const customDecks = {};
    for (const [id, d] of Object.entries(this.state.customDecks)) {
      customDecks[id] = { ...normalizeDeck(d, id), updated: d.updated || Date.now() };
      if (d.forkOf) customDecks[id].forkOf = d.forkOf;
    }
    const extraCards = {};
    for (const [deckId, cards] of Object.entries(this.state.extraCards)) {
      const fields = (this.builtIn[deckId] || this.state.customDecks[deckId])?.fields || [];
      extraCards[deckId] = normalizeCards(fields, cards, `card-${Date.now()}`);
    }
    return { app: "reflex", schema: 3, exported: new Date().toISOString(), customDecks, extraCards, deletedDecks, progress, seen: seen || {}, prefs };
  }

  /**
   * Merges a backup/sync payload into local state. Never deletes local cards;
   * for progress, the most recently practised record wins.
   * Also accepts the old v1/v2 `{ decks: {...} }` format.
   */
  mergeData(data, { adoptPrefs = false, explicit = false } = {}) {
    if (!data || typeof data !== "object") throw new Error("Not a Reflex backup.");
    if (data.schema !== 3) {
      const legacy = data.decks && typeof data.decks === "object" ? data.decks : data;
      const looksLegacy = Object.values(legacy).some((d) => d && Array.isArray(d.cards));
      if (!looksLegacy) throw new Error("Not a Reflex backup.");
      this.importLegacyDecks(legacy);
      this.save();
      this.dispatchEvent(new CustomEvent("deck-changed"));
      return;
    }

    const s = this.state;

    // Deletions (tombstones) first. NOTE: the legacy (schema !== 3) branch above
    // returns early, so `explicit` does not apply there.
    for (const [id, t] of Object.entries(data.deletedDecks || {})) {
      s.deletedDecks[id] = Math.max(s.deletedDecks[id] || 0, t);
    }

    // Custom decks: union by card id, and reconcile the field schema too (#89).
    // An incoming deck that declares additional fields adopts them, and a value
    // is never silently dropped; anything the merged schema cannot represent is
    // reported back to the caller.
    const unrepresented = new Map(); // deckId -> Set(fieldId)
    for (const [id, remote] of Object.entries(data.customDecks || {})) {
      if (!remote || !Array.isArray(remote.cards)) continue;
      // Never resolve an untrusted key against the prototype chain.
      if (!id || id === "__proto__" || id === "constructor" || id === "prototype") continue;
      const local = Object.hasOwn(s.customDecks, id) ? s.customDecks[id] : undefined;
      const incomingMeta = normalizeDeckMeta(remote);
      if (!local) {
        s.customDecks[id] = {
          ...incomingMeta,
          cards: normalizeCards(incomingMeta.fields, remote.cards, id),
          updated: remote.updated || Date.now()
        };
        if (remote.forkOf) s.customDecks[id].forkOf = remote.forkOf;
        collectUnrepresented(remote.cards, incomingMeta.fields, unrepresented, id);
        continue;
      }
      // Reconcile the schemas first, then normalise the incoming cards against
      // the merged schema, so a value for a local-only field is not dropped.
      const localFields = local.fields || [];
      const localIds = new Set(localFields.map((f) => f.id));
      const incomingIds = new Set(incomingMeta.fields.map((f) => f.id));
      const newer = (remote.updated || 0) > (local.updated || 0);
      const older = Boolean(remote.updated && local.updated && remote.updated < local.updated);
      const hasNewFields = incomingMeta.fields.some((f) => f?.id && !localIds.has(f.id));
      const isSuperset = hasNewFields && [...localIds].every((fid) => incomingIds.has(fid));
      // The incoming definitions and metadata win when this deck is newer, or
      // when it is an equal/newer superset (a first import whose newer version
      // adds fields). An older or timestamp-less non-superset only appends, so
      // local edits survive — do not rely on `updated` alone.
      const adoptIncoming = newer || (!older && isSuperset);
      const fields = adoptIncoming
        ? reconcileFields(incomingMeta.fields, localFields)
        : reconcileFields(localFields, incomingMeta.fields);
      const incomingCards = normalizeCards(fields, remote.cards, id);
      const merged = normalizeCards(fields, local.cards, id);
      const byId = new Map(merged.map((c) => [c.id, c]));
      for (const inc of incomingCards) {
        const cur = byId.get(inc.id);
        if (!cur) {
          merged.push(inc);
          byId.set(inc.id, inc);
          continue;
        }
        // A newer incoming deck is authoritative for card content, so a changed
        // value (a fixed typo, a new emoji) syncs (#92); an older or equal deck
        // only fills a value the stored card lacks. A value the incoming card
        // omits is always kept, so nothing is dropped.
        for (const [fid, v] of Object.entries(inc.values || {})) {
          if (fid === "__proto__" || fid === "constructor" || fid === "prototype") continue;
          if (v == null || v === "") continue; // an empty incoming value never wipes a stored one
          if (newer || !Object.hasOwn(cur.values, fid) || cur.values[fid] == null || cur.values[fid] === "") {
            cur.values[fid] = v;
          }
        }
      }
      collectUnrepresented(remote.cards, fields, unrepresented, id);
      const updated = newer ? remote.updated : (local.updated || remote.updated || Date.now());
      Object.assign(local, adoptIncoming ? incomingMeta : {}, { fields, cards: merged, updated });
      if (remote.forkOf) local.forkOf = remote.forkOf;
    }
    // An explicit import is authoritative for the decks it names (#91): for each
    // deck that was actually merged, clear its tombstone and set `updated` just
    // past it, so the same tombstone returning on a later sync pull cannot delete
    // the imported deck again (a genuinely newer peer delete still wins). A sync
    // (the default) is untouched.
    if (explicit) {
      for (const [id, remote] of Object.entries(data.customDecks || {})) {
        if (!id || id === "__proto__" || id === "constructor" || id === "prototype") continue;
        if (!remote || typeof remote !== "object" || Array.isArray(remote)) continue;
        const deck = Object.hasOwn(s.customDecks, id) ? s.customDecks[id] : undefined;
        const cleared = s.deletedDecks[id] || 0;
        if (!deck || !cleared) continue;
        delete s.deletedDecks[id];
        deck.updated = Math.max(deck.updated || 0, cleared + 1);
      }
    }
    for (const [id, t] of Object.entries(s.deletedDecks)) {
      if (s.customDecks[id] && (s.customDecks[id].updated || 0) <= t) delete s.customDecks[id];
    }

    // Extra cards on built-in decks: union by id
    for (const [deckId, cards] of Object.entries(data.extraCards || {})) {
      const local = (s.extraCards[deckId] ||= []);
      const ids = new Set(local.map((c) => c.id));
      const fields = (this.builtIn[deckId] || s.customDecks[deckId])?.fields || [];
      for (const c of normalizeCards(fields, cards, `card-${Date.now()}`)) {
        if (!ids.has(c.id)) local.push(c);
      }
    }

    // Progress: latest wins
    for (const [k, p] of Object.entries(data.progress || {})) {
      if (!p || typeof p.w !== "number") continue;
      if (!s.progress[k] || (p.t || 0) > (s.progress[k].t || 0)) s.progress[k] = p;
    }

    // Exposure (#26): union by key; the higher count (later time) wins. A payload
    // without `seen` leaves local counts intact.
    s.seen ||= {};
    for (const [k, e] of Object.entries(data.seen || {})) {
      if (!e || typeof e.n !== "number") continue;
      const cur = s.seen[k];
      if (!cur || e.n > (cur.n || 0) || (e.n === (cur.n || 0) && (e.t || 0) > (cur.t || 0))) {
        s.seen[k] = { n: e.n, t: e.t || 0 };
      }
    }

    // Per-deck prefs: fill gaps (or adopt fully on first sync of a new device)
    for (const [id, p] of Object.entries(data.prefs?.decks || {})) {
      if (adoptPrefs || !s.prefs.decks[id]) s.prefs.decks[id] = p;
    }

    if (!this.decksExists(s.prefs.currentDeckId)) s.prefs.currentDeckId = this.defaultDeckId || this.deckIds()[0];
    this.save();
    this.dispatchEvent(new CustomEvent("deck-changed"));
    // Report what the merged schema could not represent, so an import can warn
    // instead of silently dropping a value (#89). Only decks that survived the
    // tombstone sweep count.
    const unrepresentedIds = new Set();
    for (const [deckId, set] of unrepresented) {
      if (Object.hasOwn(s.customDecks, deckId)) for (const fieldId of set) unrepresentedIds.add(fieldId);
    }
    const unrepresentedList = [...unrepresentedIds];
    if (unrepresentedList.length) {
      console.warn(`mergeData: fields not represented in the merged schema: ${unrepresentedList.join(", ")}`);
    }
    return { unrepresented: unrepresentedList };
  }
}
