/**
 * js/review-pacing.js — Review's configurable pacing (#116).
 *
 * Review runs three durations: the front hold (auto reveal), the back hold
 * after speech and the back hold when silent. A learner picks a preset
 * (Classic, Normal, Slow) or a custom value, stored globally under
 * `prefs.review` — never `prefs.decks[id].mode`, which is the strictness key
 * (#112). Everything here is pure so it can be unit-tested without a browser.
 */

/** Preset durations, in seconds. Classic is today's built-in behaviour. */
export const REVIEW_PRESETS = Object.freeze({
  classic: Object.freeze({ front: 2.0, afterSpeech: 0.7, silent: 2.0 }),
  normal: Object.freeze({ front: 3.5, afterSpeech: 1.5, silent: 3.5 }),
  slow: Object.freeze({ front: 5.0, afterSpeech: 3.0, silent: 6.0 })
});

/** The preset ids `prefs.review.preset` may hold (#116). */
export const REVIEW_PRESET_IDS = Object.freeze(["classic", "normal", "slow", "custom"]);

/** The three durations, in order, as `prefs.review.custom` keys. */
export const REVIEW_SLOTS = Object.freeze(["front", "afterSpeech", "silent"]);

/** Every duration is clamped uniformly to this range, presets included (#116). */
export const REVIEW_MIN_SECONDS = 0.5;
export const REVIEW_MAX_SECONDS = 15;

/** The preset loaded when nothing usable is stored (#116). */
export const REVIEW_DEFAULT_PRESET = "classic";

const CLASSIC = REVIEW_PRESETS[REVIEW_DEFAULT_PRESET];

function clampSeconds(value) {
  return Math.min(REVIEW_MAX_SECONDS, Math.max(REVIEW_MIN_SECONDS, value));
}

/**
 * Normalises a stored `prefs.review` into `{ preset, custom }`.
 *
 * - An unknown preset id, a non-object, or an old save with no `prefs.review`
 *   loads Classic (#116).
 * - Each custom slot that is non-finite or `<= 0` falls back to the Classic
 *   value for that slot; every other value is clamped to 0.5–15s.
 */
export function normalizeReviewPref(pref) {
  if (!pref || typeof pref !== "object") {
    return { preset: REVIEW_DEFAULT_PRESET, custom: { ...CLASSIC } };
  }
  const preset = REVIEW_PRESET_IDS.includes(pref.preset) ? pref.preset : REVIEW_DEFAULT_PRESET;
  const source = pref.custom && typeof pref.custom === "object" ? pref.custom : {};
  const custom = {};
  for (const slot of REVIEW_SLOTS) {
    const v = source[slot];
    custom[slot] = Number.isFinite(v) && v > 0 ? clampSeconds(v) : CLASSIC[slot];
  }
  return { preset, custom };
}

/**
 * The effective durations in **milliseconds** for a stored `prefs.review`.
 * A preset uses its table values; Custom uses the normalised custom slots.
 */
export function reviewPacingMs(pref) {
  const { preset, custom } = normalizeReviewPref(pref);
  const seconds = preset === "custom" ? custom : REVIEW_PRESETS[preset];
  // Clamp uniformly (no preset bypass) and round to whole ms.
  return {
    front: Math.round(clampSeconds(seconds.front) * 1000),
    afterSpeech: Math.round(clampSeconds(seconds.afterSpeech) * 1000),
    silent: Math.round(clampSeconds(seconds.silent) * 1000)
  };
}
