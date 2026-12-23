import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { Store } from "../js/state.js";
import { Routes, RouteController, PACING_COUNTDOWN_MS, REVEAL_HOLD_MS, REVEAL_SILENT_HOLD_MS } from "../js/routes.js";
import {
  REVIEW_PRESETS,
  REVIEW_MIN_SECONDS,
  REVIEW_MAX_SECONDS,
  normalizeReviewPref,
  reviewPacingMs
} from "../js/review-pacing.js";

// #116: Review's configurable pacing — the presets, the custom durations, the
// global `prefs.review` key, the uniform clamp and the fallbacks, and that the
// route uses them (front hold and back holds).

const read = (p) => readFileSync(new URL("../" + p, import.meta.url), "utf8");
const routesSrc = read("js/routes.js");
const html = read("index.html");
const appSrc = read("js/app.js");

/* ------------------------------------------------------- the pure rules */

test("#116 the presets are Classic 2.0/0.7/2.0 (default), Normal and Slow", () => {
  assert.deepEqual(REVIEW_PRESETS.classic, { front: 2.0, afterSpeech: 0.7, silent: 2.0 });
  assert.deepEqual(REVIEW_PRESETS.normal, { front: 3.5, afterSpeech: 1.5, silent: 3.5 });
  assert.deepEqual(REVIEW_PRESETS.slow, { front: 5.0, afterSpeech: 3.0, silent: 6.0 });
});

test("#116 an old save with no prefs.review, a non-object and an unknown preset all load Classic", () => {
  const classic = { preset: "classic", custom: { front: 2.0, afterSpeech: 0.7, silent: 2.0 } };
  assert.deepEqual(normalizeReviewPref(undefined), classic);
  assert.deepEqual(normalizeReviewPref(null), classic);
  assert.deepEqual(normalizeReviewPref("nope"), classic);
  assert.deepEqual(normalizeReviewPref({ preset: "nope" }), classic);
  assert.equal(normalizeReviewPref({ preset: "normal" }).preset, "normal");
  assert.equal(normalizeReviewPref({ preset: "custom" }).preset, "custom");
});

test("#116 every value clamps to 0.5-15s and a bad slot falls back to the Classic slot", () => {
  const tooBig = normalizeReviewPref({ preset: "custom", custom: { front: 99, afterSpeech: 0.1, silent: 20 } });
  assert.deepEqual(tooBig.custom, { front: REVIEW_MAX_SECONDS, afterSpeech: REVIEW_MIN_SECONDS, silent: REVIEW_MAX_SECONDS });

  for (const bad of [0, -3, NaN, Infinity, "2", null, undefined]) {
    const got = normalizeReviewPref({ preset: "custom", custom: { front: bad, afterSpeech: 1, silent: 1 } });
    assert.equal(got.custom.front, REVIEW_PRESETS.classic.front, `front ${String(bad)} falls back to Classic`);
  }
});

test("#116 reviewPacingMs reads a preset's table and a custom's normalised slots (in ms)", () => {
  assert.deepEqual(reviewPacingMs({ preset: "classic" }), { front: 2000, afterSpeech: 700, silent: 2000 });
  assert.deepEqual(reviewPacingMs({ preset: "slow" }), { front: 5000, afterSpeech: 3000, silent: 6000 });
  assert.deepEqual(
    reviewPacingMs({ preset: "custom", custom: { front: 4, afterSpeech: 2.5, silent: 9 } }),
    { front: 4000, afterSpeech: 2500, silent: 9000 }
  );
  // A custom slot that is bad falls back to the Classic slot.
  assert.deepEqual(
    reviewPacingMs({ preset: "custom", custom: { front: 0, afterSpeech: 2, silent: 3 } }),
    { front: 2000, afterSpeech: 2000, silent: 3000 }
  );
});

/* ------------------------------------------------------- the Store key */

test("#116 the store persists the shape under prefs.review, never the strictness key", () => {
  const store = new Store();
  store.state.prefs.decks = { d: { mode: "strict", units: ["U"] } };
  store.setReviewPref({ preset: "custom", custom: { front: 4, afterSpeech: 2, silent: 8 } });

  assert.deepEqual(store.state.prefs.review, { preset: "custom", custom: { front: 4, afterSpeech: 2, silent: 8 } });
  assert.equal(store.state.prefs.decks.d.mode, "strict", "the strictness key is untouched");
  assert.equal(store.reviewPref.preset, "custom");
});

test("#116 a store with no stored prefs.review reads Classic (old-save default)", () => {
  const store = new Store();
  // Simulate an old save: prefs present but with no `review` key.
  store.state.prefs = { currentDeckId: "", decks: {}, run: { mode: "zen", size: 10 } };
  assert.deepEqual(store.reviewPref, { preset: "classic", custom: { front: 2.0, afterSpeech: 0.7, silent: 2.0 } });
});

test("#116 setReviewPref announces review-pacing-changed", () => {
  const store = new Store();
  let fired = 0;
  store.addEventListener("review-pacing-changed", () => fired++);
  store.setReviewPref({ preset: "normal" });
  assert.equal(fired, 1);
});

/* ------------------------------------------------- the route uses the values */

function mockAudio() {
  return {
    playCurrent() {
      return Promise.resolve({ status: "finished" });
    },
    stopAll() {},
    preloadQueue() {},
    retainStumbled() {},
    clearStumbled() {}
  };
}

test("#116 setPacing adopts finite ms and ignores bad values", () => {
  const controller = new RouteController({ store: null, audio: mockAudio() });
  assert.deepEqual(controller.pacing, {
    front: PACING_COUNTDOWN_MS,
    afterSpeech: REVEAL_HOLD_MS,
    silent: REVEAL_SILENT_HOLD_MS
  });
  controller.setPacing({ front: 5000, afterSpeech: 0, silent: -1 });
  assert.equal(controller.pacing.front, 5000);
  assert.equal(controller.pacing.afterSpeech, REVEAL_HOLD_MS, "a non-positive value falls back");
  assert.equal(controller.pacing.silent, REVEAL_SILENT_HOLD_MS);
});

test("#116 the configured front hold arms the timer and reveals on expiry", (t) => {
  const controller = new RouteController({ store: null, audio: mockAudio(), defaultRoute: Routes.SENSORY_FLASH });
  controller.setPacing({ front: 5000, afterSpeech: 700, silent: 2000 });
  t.mock.timers.enable({ apis: ["setTimeout"] });
  controller.mountCard({ id: "c1", prompt: "a", answer: "b" });

  t.mock.timers.tick(4999);
  assert.equal(controller.phase, "answering", "short of the configured front hold, nothing reveals");
  t.mock.timers.tick(1);
  assert.equal(controller.phase, "revealed", "the configured front hold reveals the card");
  controller.cancelTimers();
});

/* ---------------------------------------------------- the settings surface */

test("#116 the Settings panel exposes the preset selector and the three custom inputs", () => {
  assert.match(html, /id="reviewPacingPreset"/);
  assert.match(html, /id="reviewPacingCustom"[^>]*hidden/);
  assert.match(html, /id="reviewPacingFront"/);
  assert.match(html, /id="reviewPacingAfterSpeech"/);
  assert.match(html, /id="reviewPacingSilent"/);
  // Each input is inside a labelled field, and the select too.
  assert.match(html, /Front hold \(seconds\)/);
  assert.match(html, /Back hold after speech \(seconds\)/);
  assert.match(html, /Back hold when silent \(seconds\)/);
  assert.match(html, /<span class="field__label">Preset<\/span>/);
});

test("#116 the app binds, applies and renders the pacing preference", () => {
  assert.match(appSrc, /bindReviewPacing\(\)/);
  assert.match(appSrc, /this\.applyReviewPacing\(\);/);
  assert.match(appSrc, /renderReviewPacing\(\)/);
  assert.match(appSrc, /this\.routeController\.setPacing\(ms\)/);
  assert.match(appSrc, /--pacing-duration/);
});

test("#116 the pacing bar's animation duration reads the configured value", () => {
  const css = read("css/app.css");
  assert.match(css, /animation: pacingDeplete var\(--pacing-duration, 2000ms\) linear forwards/);
  assert.doesNotMatch(css, /animation: pacingDeplete 2000ms/);
});

test("#116 REVEAL_MAX_MS is unchanged (the speech-settle ceiling is not re-scoped)", () => {
  assert.match(routesSrc, /REVEAL_MAX_MS = 4000/);
});

test("#116 the service worker precaches the new module (offline keeps working)", () => {
  const sw = read("sw.js");
  assert.match(sw, /"\.\/js\/review-pacing\.js"/);
});
