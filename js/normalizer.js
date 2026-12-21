/**
 * js/normalizer.js — answer matching, system-driven.
 *
 * A card's graded side belongs to a field whose `system` decides how it is
 * compared. Every card has one canonical answer; matching only forgives how it
 * is typed:
 *
 *   standard  the system's tolerant key (marks optional, punctuation/space
 *             ignored; pinyin: tones required).
 *   relaxed   pinyin only: tones optional too.
 *   strict    exactly as written, accents/tones included (case-insensitive).
 *
 * The engine never infers the language: the system is a property of the field
 * (see the deck's `fields` and `defaultPair`). A legacy deck that declares no
 * fields falls back to `romanization` (pinyin) or Latin diacritics.
 */

export const Modes = Object.freeze({
  STANDARD: "standard",
  RELAXED: "relaxed",
  STRICT: "strict"
});

/** Structural roles a field can play. Never used to pick grading rules. */
export const Roles = Object.freeze({
  WRITING: "writing",
  PHONETIC: "phonetic",
  MEANING: "meaning",
  AUDIO: "audio",
  CONTEXT: "context"
});

/** Optional combining marks a folding system may drop, by name. */
const MARK_SETS = {
  latin: /[\u0300-\u036f]/g,
  arabic: /[\u064b-\u065f\u0670]/g,
  hebrew: /[\u0591-\u05c7]/g
};

/**
 * The system registry. `tolerant` names the standard-mode key: "fold" drops the
 * listed marks and punctuation; "tonal" parses pinyin tones; null means no
 * tolerant key (exact only, e.g. audio). `input` is "native" when the learner
 * types the deck's own script with a composition buffer or non-Latin layout
 * (the Script direction), and "direct" otherwise (the default).
 */
export const SYSTEMS = Object.freeze({
  plain: { tolerant: "fold", marks: [] },
  "latin-diacritic": { tolerant: "fold", marks: ["latin"] },
  "arabic-vocalised": { tolerant: "fold", marks: ["arabic"], input: "native" },
  "hebrew-vocalised": { tolerant: "fold", marks: ["hebrew"], input: "native" },
  pinyin: { tolerant: "tonal" },
  han: { tolerant: "fold", marks: [], input: "native" },
  kana: { tolerant: "fold", marks: [], input: "native" },
  zhuyin: { tolerant: "fold", marks: [], input: "native" },
  ipa: { tolerant: "fold", marks: [] },
  sentence: { tolerant: null },
  audio: { tolerant: null },
  // #47: rendering-only media system for an image field; never a typed target.
  image: { tolerant: null }
});

/** True when a system is typed with a composition buffer or a non-Latin layout. */
export function isNativeInput(system) {
  return SYSTEMS[system]?.input === "native";
}

/**
 * The grading system for a deck (or a system name passed straight through).
 * Prefers the deck's declared target field; falls back to the legacy
 * `romanization` for a deck that declares no fields.
 */
export function targetSystemFor(deck) {
  if (typeof deck === "string") return SYSTEMS[deck] ? deck : "plain";
  if (deck && Array.isArray(deck.fields) && deck.defaultPair) {
    const field = deck.fields.find((f) => f.id === deck.defaultPair.target);
    if (field && field.system && SYSTEMS[field.system]) return field.system;
  }
  return deck?.romanization === "pinyin" ? "pinyin" : "latin-diacritic";
}

/** Modes offered for a system. */
export function modesForSystem(system) {
  const spec = SYSTEMS[system] || SYSTEMS.plain;
  if (spec.tolerant === "tonal") {
    return [
      { value: Modes.STANDARD, label: "Tones required" },
      { value: Modes.RELAXED, label: "Tones optional" },
      { value: Modes.STRICT, label: "Exact spelling" }
    ];
  }
  if (spec.tolerant === null) {
    return [{ value: Modes.STANDARD, label: "Exact spelling" }];
  }
  return [
    { value: Modes.STANDARD, label: "Accents optional" },
    { value: Modes.STRICT, label: "Accents required" }
  ];
}

/** Modes offered in the UI for a given deck. */
export function modesForDeck(deck) {
  return modesForSystem(targetSystemFor(deck));
}

// Tone-marked vowel -> [base letter, tone]
const TONE_MARKS = {
  ā: ["a", 1], á: ["a", 2], ǎ: ["a", 3], à: ["a", 4],
  ē: ["e", 1], é: ["e", 2], ě: ["e", 3], è: ["e", 4],
  ī: ["i", 1], í: ["i", 2], ǐ: ["i", 3], ì: ["i", 4],
  ō: ["o", 1], ó: ["o", 2], ǒ: ["o", 3], ò: ["o", 4],
  ū: ["u", 1], ú: ["u", 2], ǔ: ["u", 3], ù: ["u", 4],
  ǖ: ["v", 1], ǘ: ["v", 2], ǚ: ["v", 3], ǜ: ["v", 4],
  ü: ["v", 0],
  // Rare but valid: tone-marked m/n/ê (ḿ, ň ...). Treat as base letter.
  ḿ: ["m", 2], ń: ["n", 2], ň: ["n", 3], ǹ: ["n", 4]
};

const IGNORABLE = /[\s\p{P}\p{S}]/gu;
const RE_APOSTROPHES = /[\u2018\u2019\u02bc`´]/g;
const RE_OE = /œ/g;
const RE_AE = /æ/g;
const RE_SS = /ß/g;
const RE_SPACES = /\s+/g;
const RE_U_COLON = /u:/g;
const RE_LETTER = /\p{L}/u;
const RE_NON_ASCII = /[\u0080-\uffff]/;

function toNFC(str) {
  if (typeof str !== "string") str = String(str ?? "");
  return RE_NON_ASCII.test(str) ? str.normalize("NFC") : str;
}

function base(str) {
  return toNFC(str)
    .toLowerCase()
    .replace(RE_APOSTROPHES, "'")
    .trim();
}

const FOLD_CACHE = new Map();
const PINYIN_CACHE = new Map();
const ANSWER_KEY_CACHE = new Map();
const MAX_CACHE_SIZE = 2000;

/** Folding key for a system: ligatures, optional marks, punctuation, spaces. */
function foldKey(str, system) {
  const spec = SYSTEMS[system] || SYSTEMS.plain;
  const cacheKey = `${str}\x00${system}`;
  const cached = FOLD_CACHE.get(cacheKey);
  if (cached !== undefined) return cached;

  let res = base(str)
    .replace(RE_OE, "oe")
    .replace(RE_AE, "ae")
    .replace(RE_SS, "ss")
    .normalize("NFD");
  for (const name of spec.marks || []) res = res.replace(MARK_SETS[name], "");
  res = res.normalize("NFC").replace(IGNORABLE, "");

  if (FOLD_CACHE.size >= MAX_CACHE_SIZE) FOLD_CACHE.clear();
  FOLD_CACHE.set(cacheKey, res);
  return res;
}

/** Splits pinyin (numbers, marks or a mix) into letters + tone sequence. */
export function parsePinyin(str) {
  if (typeof str !== "string") str = String(str ?? "");
  const cached = PINYIN_CACHE.get(str);
  if (cached !== undefined) return cached;

  const s = base(str).replace(RE_U_COLON, "v");
  let letters = "";
  const tones = [];
  for (const ch of s) {
    const mark = TONE_MARKS[ch];
    if (mark) {
      letters += mark[0];
      if (mark[1]) tones.push(mark[1]);
    } else if (ch >= "1" && ch <= "5") {
      tones.push(Number(ch));
    } else if (RE_LETTER.test(ch)) {
      letters += ch;
    }
    // spaces, apostrophes, hyphens, tone 0 etc. are dropped
  }
  // Neutral tone is optional: "ba4ba5" == "ba4ba"
  const res = { letters, tones: tones.filter((t) => t !== 5) };
  if (PINYIN_CACHE.size >= MAX_CACHE_SIZE) PINYIN_CACHE.clear();
  PINYIN_CACHE.set(str, res);
  return res;
}

/** Pinyin comparison key: letters + tones when required, letters only otherwise. */
export function tonalKey(str, tonesRequired = true) {
  const { letters, tones } = parsePinyin(str);
  return tonesRequired ? `${letters}|${tones.join("")}` : letters;
}

function strictKey(str) {
  return base(str).replace(RE_SPACES, " ");
}

/**
 * Comparison key for a string under a mode, for a deck or a system name.
 * Two strings match when their keys are equal.
 */
export function answerKey(str, mode, deckOrSystem) {
  const system = targetSystemFor(deckOrSystem);
  const cacheKey = `${str}\x00${mode}\x00${system}`;
  const cached = ANSWER_KEY_CACHE.get(cacheKey);
  if (cached !== undefined) return cached;

  const spec = SYSTEMS[system] || SYSTEMS.plain;
  let res;
  if (mode === Modes.STRICT || spec.tolerant === null) {
    res = strictKey(str);
  } else if (spec.tolerant === "tonal") {
    res = tonalKey(str, mode !== Modes.RELAXED);
  } else {
    res = foldKey(str, system);
  }

  if (ANSWER_KEY_CACHE.size >= MAX_CACHE_SIZE) ANSWER_KEY_CACHE.clear();
  ANSWER_KEY_CACHE.set(cacheKey, res);
  return res;
}

/** True when `input` is an acceptable way of typing any of the card's answers. */
export function isMatch(input, answers, mode, deckOrSystem) {
  const key = answerKey(input, mode, deckOrSystem);
  if (!key || key === "|") return false;
  for (let i = 0; i < answers.length; i++) {
    if (answerKey(answers[i], mode, deckOrSystem) === key) return true;
  }
  return false;
}

/** The mode actually used for a deck (relaxed only exists for tonal systems). */
export function effectiveMode(mode, deck) {
  const allowed = modesForDeck(deck).map((m) => m.value);
  return allowed.includes(mode) ? mode : Modes.STANDARD;
}

function evaluateSingle(inputTrimmed, inputLower, candidate, strict, mode, system) {
  if (candidate == null) return false;
  const candTrimmed = toNFC(candidate).trim();
  if (!candTrimmed) return false;

  // Fast-path exact / case-insensitive check
  if (candTrimmed.toLowerCase() === inputLower) return true;

  return isMatch(inputTrimmed, [candTrimmed], strict ? Modes.STRICT : mode, system);
}

/**
 * Evaluates user input against a target and optional aliases, in one system.
 *
 * @param {string} input - Raw user input
 * @param {string|string[]} target - Primary target answer or array of answers
 * @param {string[]} [aliases=[]] - Optional array of alternate acceptable answers
 * @param {boolean|object} [options={}] - Boolean strictness flag or { strict, mode, deck, system }
 * @returns {boolean}
 */
export function evaluateInput(input, target, aliases = [], options = {}) {
  if (aliases && !Array.isArray(aliases) && typeof aliases === "object") {
    options = aliases;
    aliases = [];
  }
  const strict = typeof options === "boolean" ? options : Boolean(options?.strict || options?.mode === Modes.STRICT);
  const mode = typeof options === "string" ? options : (typeof options === "object" && options?.mode) ? options.mode : (strict ? Modes.STRICT : Modes.STANDARD);
  const system = (typeof options === "object" && options?.system) || targetSystemFor(typeof options === "object" ? options?.deck : undefined);

  if (input == null) return false;

  const inputTrimmed = toNFC(input).trim();
  if (!inputTrimmed) return false;
  const inputLower = inputTrimmed.toLowerCase();

  // Fast-path exact match check on target
  if (typeof target === "string" && toNFC(target).trim().toLowerCase() === inputLower) {
    return true;
  }

  // 1. Hierarchical evaluation: Evaluate primary target(s) first
  if (Array.isArray(target)) {
    for (let i = 0; i < target.length; i++) {
      if (evaluateSingle(inputTrimmed, inputLower, target[i], strict, mode, system)) return true;
    }
  } else if (target != null) {
    if (evaluateSingle(inputTrimmed, inputLower, target, strict, mode, system)) return true;
  }

  // 2. Iteratively evaluate registered aliases if primary target didn't match
  if (aliases != null) {
    if (Array.isArray(aliases)) {
      for (let i = 0; i < aliases.length; i++) {
        if (evaluateSingle(inputTrimmed, inputLower, aliases[i], strict, mode, system)) return true;
      }
    } else {
      if (evaluateSingle(inputTrimmed, inputLower, aliases, strict, mode, system)) return true;
    }
  }

  return false;
}
