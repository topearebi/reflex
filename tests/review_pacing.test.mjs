import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { Store } from "../js/state.js";
import { Routes, RouteController, PACING_COUNTDOWN_MS, REVEAL_HOLD_MS, REVEAL_SILENT_HOLD_MS, REVEAL_MAX_MS } from "../js/routes.js";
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
  for (const preset of Object.values(REVIEW_PRESETS)) {
    for (const v of Object.values(preset)) {
      assert.ok(v >= REVIEW_MIN_SECONDS && v <= REVIEW_MAX_SECONDS, `preset ${v} is within 0.5–15s`);
    }
  }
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

  for (const slot of ["front", "afterSpeech", "silent"]) {
    for (const bad of [0, -3, NaN, Infinity, -Infinity, "2", null, undefined]) {
      const got = normalizeReviewPref({ preset: "custom", custom: { front: 1, afterSpeech: 1, silent: 1, [slot]: bad } });
      assert.equal(got.custom[slot], REVIEW_PRESETS.classic[slot], `${slot} ${String(bad)} falls back to Classic`);
    }
  }

  // A non-object custom (null, primitive) loads the Classic slots.
  for (const badCustom of [null, 42, "x", true]) {
    const got = normalizeReviewPref({ preset: "custom", custom: badCustom });
    assert.deepEqual(got.custom, { front: 2.0, afterSpeech: 0.7, silent: 2.0 });
  }
  // Exact boundaries are kept.
  assert.deepEqual(normalizeReviewPref({ preset: "custom", custom: { front: 0.5, afterSpeech: 15, silent: 0.5 } }).custom,
    { front: 0.5, afterSpeech: 15, silent: 0.5 });
});

test("#116 reviewPacingMs rounds to whole ms and clamps out-of-range values", () => {
  // 0.57 s must not become 569.999… ms; an out-of-range value is clamped.
  assert.deepEqual(
    reviewPacingMs({ preset: "custom", custom: { front: 0.57, afterSpeech: 0.1, silent: 99 } }),
    { front: 570, afterSpeech: 500, silent: 15000 }
  );
});

test("#116 reviewPacingMs reads a preset's table and a custom's normalised slots (in ms)", () => {
  assert.deepEqual(reviewPacingMs({ preset: "classic" }), { front: 2000, afterSpeech: 700, silent: 2000 });
  assert.deepEqual(reviewPacingMs({ preset: "normal" }), { front: 3500, afterSpeech: 1500, silent: 3500 });
  assert.deepEqual(reviewPacingMs({ preset: "slow" }), { front: 5000, afterSpeech: 3000, silent: 6000 });
  assert.deepEqual(reviewPacingMs(undefined), { front: 2000, afterSpeech: 700, silent: 2000 });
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

test("#116 an old localStorage save with no prefs.review loads Classic", () => {
  const prev = globalThis.localStorage;
  globalThis.localStorage = {
    store: {
      reflex_v3: JSON.stringify({ version: 3, prefs: { currentDeckId: "legacy", decks: {}, run: { mode: "zen", size: 10 } } })
    },
    getItem(k) {
      return Object.prototype.hasOwnProperty.call(this.store, k) ? this.store[k] : null;
    },
    setItem(k, v) {
      this.store[k] = String(v);
    },
    removeItem(k) {
      delete this.store[k];
    }
  };
  try {
    const store = new Store();
    // The seeded payload actually loaded (not a bare emptyState()).
    assert.equal(store.state.prefs.currentDeckId, "legacy");
    assert.equal(store.state.prefs.review, undefined, "the old save carries no prefs.review");
    assert.deepEqual(store.reviewPref, { preset: "classic", custom: { front: 2.0, afterSpeech: 0.7, silent: 2.0 } });
  } finally {
    if (prev === undefined) delete globalThis.localStorage;
    else globalThis.localStorage = prev;
  }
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

  for (const bad of [NaN, Infinity, "5000", undefined, null]) {
    controller.setPacing({ front: bad, afterSpeech: bad, silent: bad });
    assert.deepEqual(controller.pacing, {
      front: PACING_COUNTDOWN_MS,
      afterSpeech: REVEAL_HOLD_MS,
      silent: REVEAL_SILENT_HOLD_MS
    });
  }
  // A null/primitive argument must not throw.
  controller.setPacing(null);
  assert.equal(controller.pacing.front, PACING_COUNTDOWN_MS);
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

test("#116 scheduleAdvance uses the configured back holds (afterSpeech on a spoken finish, silent otherwise)", async (t) => {
  t.mock.timers.enable({ apis: ["setTimeout"] });
  // The spoken path, the aborted path, and a muted (null speech) reveal.
  for (const [status, holdKey] of [["finished", "afterSpeech"], ["cancelled", "silent"], [null, "silent"]]) {
    const audio = {
      playCurrent: () => (status === null ? null : Promise.resolve({ status })),
      stopAll() {},
      preloadQueue() {},
      retainStumbled() {},
      clearStumbled() {}
    };
    const controller = new RouteController({ store: null, audio, defaultRoute: Routes.SENSORY_FLASH });
    const events = [];
    controller.addEventListener("advance", () => events.push("advance"));
    const holds = { afterSpeech: 5000, silent: 9000 };
    controller.setPacing({ front: 2000, ...holds });

    controller.mountCard({ id: "c1", prompt: "a", answer: "b" });
    controller.revealCard("tap");
    await Promise.resolve();

    const hold = holds[holdKey];
    t.mock.timers.tick(hold - 1);
    assert.deepEqual(events, [], `speech ${String(status)}: no advance before ${hold}ms`);
    t.mock.timers.tick(1);
    assert.deepEqual(events, ["advance"], `speech ${String(status)}: advances at ${hold}ms`);
    controller.cancelTimers();
  }
});

test("#116 resume (pause then play) on a revealed card uses the configured silent hold", async (t) => {
  const controller = new RouteController({ store: null, audio: mockAudio(), defaultRoute: Routes.SENSORY_FLASH });
  const events = [];
  controller.addEventListener("advance", () => events.push("advance"));
  // silent is above the 4000ms ceiling, which must be cleared once the (null)
  // speech resolves, so the hold is the one that fires — not the ceiling.
  controller.setPacing({ front: 2000, afterSpeech: 700, silent: 9000 });

  t.mock.timers.enable({ apis: ["setTimeout"] });
  controller.mountCard({ id: "c1", prompt: "a", answer: "b" });
  controller.revealCard("tap"); // spoken finish arms the hold
  controller.pause(); // cancels it, freezing on the revealed face
  controller.play(); // resume: scheduleAdvance(null) -> the silent hold
  await Promise.resolve(); // let scheduleAdvance(null) arm its hold

  t.mock.timers.tick(8999);
  assert.deepEqual(events, [], "resume uses the configured silent hold, not the 700ms spoken one");
  t.mock.timers.tick(1);
  assert.deepEqual(events, ["advance"], "advances exactly at the configured 9000ms silent hold");
  controller.cancelTimers();
});

test("#116 pause then play on the front re-arms the configured front hold", (t) => {
  const controller = new RouteController({ store: null, audio: mockAudio(), defaultRoute: Routes.SENSORY_FLASH });
  controller.setPacing({ front: 6000, afterSpeech: 700, silent: 2000 });

  t.mock.timers.enable({ apis: ["setTimeout"] });
  controller.mountCard({ id: "c1", prompt: "a", answer: "b" });
  controller.pause();
  assert.equal(controller._pacingTimer, null, "pause cancels the front hold");
  controller.play();

  t.mock.timers.tick(5999);
  assert.equal(controller.phase, "answering", "resume re-arms the configured 6000ms front hold");
  t.mock.timers.tick(1);
  assert.equal(controller.phase, "revealed", "the configured front hold reveals on resume");
  controller.cancelTimers();
});

test("#116 a rejected speech promise arms the configured silent hold", async (t) => {
  const audio = {
    playCurrent: () => Promise.reject(new Error("no audio tier")),
    stopAll() {},
    preloadQueue() {},
    retainStumbled() {},
    clearStumbled() {}
  };
  const controller = new RouteController({ store: null, audio, defaultRoute: Routes.SENSORY_FLASH });
  const events = [];
  controller.addEventListener("advance", () => events.push("advance"));
  controller.setPacing({ front: 2000, afterSpeech: 700, silent: 9000 });

  t.mock.timers.enable({ apis: ["setTimeout"] });
  controller.mountCard({ id: "c1", prompt: "a", answer: "b" });
  controller.revealCard("tap");
  await Promise.resolve(); // let the rejection handler run

  t.mock.timers.tick(8999);
  assert.deepEqual(events, [], "no advance before the silent hold");
  t.mock.timers.tick(1);
  assert.deepEqual(events, ["advance"], "the rejection path uses the configured silent hold");
  controller.cancelTimers();
});

test("#116 a never-settling speech still advances at REVEAL_MAX_MS", (t) => {
  const audio = {
    playCurrent: () => new Promise(() => {}),
    stopAll() {},
    preloadQueue() {},
    retainStumbled() {},
    clearStumbled() {}
  };
  const controller = new RouteController({ store: null, audio, defaultRoute: Routes.SENSORY_FLASH });
  const events = [];
  controller.addEventListener("advance", () => events.push("advance"));
  // Holds above the ceiling: the ceiling must be what fires.
  controller.setPacing({ front: 2000, afterSpeech: 9000, silent: 9000 });

  t.mock.timers.enable({ apis: ["setTimeout"] });
  controller.mountCard({ id: "c1", prompt: "a", answer: "b" });
  controller.revealCard("tap");

  t.mock.timers.tick(REVEAL_MAX_MS - 1);
  assert.deepEqual(events, [], "no advance before the ceiling");
  t.mock.timers.tick(1);
  assert.deepEqual(events, ["advance"], "the ceiling advances when speech never settles");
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
