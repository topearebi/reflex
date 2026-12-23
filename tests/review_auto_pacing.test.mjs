import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { Store } from "../js/state.js";
import { RecallEngine } from "../js/engine.js";
import { Routes, RouteController, PACING_COUNTDOWN_MS, REVEAL_HOLD_MS, REVEAL_SILENT_HOLD_MS, REVEAL_MAX_MS } from "../js/routes.js";
import { AudioController } from "../js/audio.js";

// #115: Review's auto pace — the front/back holds, Pause/Play, tap-early, Skip in
// auto, and the flow-gated advance. The manual shell is #114.

const read = (p) => readFileSync(new URL("../" + p, import.meta.url), "utf8");
const app = read("js/app.js");
const routes = read("js/routes.js");
const html = read("index.html");

/** A store with one deck of `n` two-field cards, all in one unit and selected. */
function storeWithCards(n) {
  const store = new Store();
  const cards = Array.from({ length: n }, (_, i) => ({
    id: `c${i + 1}`,
    group: "G",
    unit: "U",
    values: { term: `term${i + 1}`, meaning: `meaning${i + 1}` }
  }));
  const deck = {
    id: "d",
    name: "D",
    fields: [
      { id: "term", label: "Term", role: "writing", system: "plain", lang: "", required: true },
      { id: "meaning", label: "Meaning", role: "meaning", system: "plain", lang: "", required: true }
    ],
    defaultPair: { prompt: ["term"], target: "meaning" },
    speechField: "term",
    cards
  };
  store.builtIn = { d: deck };
  store.builtInOrder = ["d"];
  store.state.prefs.currentDeckId = "d";
  store.state.prefs.decks = { d: { mode: null, units: ["G::U"] } };
  return { store, cards };
}

/** Minimal audio controller for the RouteController, counting stops and plays. */
function mockAudio() {
  return {
    plays: [],
    stops: 0,
    playCurrent(card) {
      this.plays.push(card.id);
      return Promise.resolve({ status: "finished" });
    },
    stopAll() {
      this.stops++;
    },
    preloadQueue() {},
    retainStumbled() {},
    clearStumbled() {}
  };
}

/**
 * Wires the engine's `card` event to the controller and the controller's
 * `advance` event back to the engine, exactly as the app does (#114/#115), so a
 * test can drive the real auto loop end to end.
 */
function wireEngine(store, audio) {
  const engine = new RecallEngine(store);
  const controller = new RouteController({ store, audio, defaultRoute: Routes.SENSORY_FLASH });
  engine.setHistory(true);
  engine.addEventListener("card", ({ detail: { card } }) => controller.mountCard(card));
  controller.addEventListener("advance", () => {
    if (controller.activeRoute === Routes.SENSORY_FLASH) engine.stepForward();
  });
  return { engine, controller };
}

/* ----------------------------------------------------------- auto loop */

test("#115 auto Review holds the front then reveals and advances", async (t) => {
  const { store, cards } = storeWithCards(3);
  const audio = mockAudio();
  const controller = new RouteController({ store, audio, defaultRoute: Routes.SENSORY_FLASH });
  const events = [];
  controller.addEventListener("card-revealed", () => events.push("revealed"));
  controller.addEventListener("advance", () => events.push("advance"));

  t.mock.timers.enable({ apis: ["setTimeout"] });
  controller.mountCard(cards[0]);
  assert.equal(controller.flow, "playing", "a fresh auto Review plays");
  assert.equal(controller.isPlaying(), true);
  assert.ok(controller._pacingTimer, "auto playing arms the front hold");

  t.mock.timers.tick(PACING_COUNTDOWN_MS);
  assert.equal(controller.phase, "revealed", "the front hold reveals the card");
  assert.deepEqual(audio.plays, [cards[0].id], "the reveal speaks the card once");

  // The speech promise resolves a task later; that arms the back hold.
  await Promise.resolve();
  assert.ok(controller._advanceTimer, "the resolved speech arms the back hold");
  t.mock.timers.tick(REVEAL_HOLD_MS);
  assert.ok(events.includes("advance"), "the back hold advances the card");
});

test("#115 Pause cancels both timers and stops speech; Play re-arms the front", async (t) => {
  const { store, cards } = storeWithCards(3);
  const audio = mockAudio();
  const controller = new RouteController({ store, audio, defaultRoute: Routes.SENSORY_FLASH });

  t.mock.timers.enable({ apis: ["setTimeout"] });
  controller.mountCard(cards[0]);
  controller.pause();
  assert.equal(controller.flow, "paused");
  assert.equal(controller.isPlaying(), false);
  assert.equal(controller._pacingTimer, null, "Pause cancels the front hold");
  assert.equal(controller._advanceTimer, null);
  assert.equal(controller._advanceCeiling, null);
  assert.equal(audio.stops, 1, "Pause stops speech in flight");

  // A paused card does not hop, even past the auto ceiling.
  t.mock.timers.tick(REVEAL_MAX_MS + 1000);
  assert.equal(controller.phase, "answering", "a paused card stays put");

  controller.play();
  assert.equal(controller.flow, "playing");
  assert.ok(controller._pacingTimer, "Play re-arms the front hold for the face showing");
  controller.cancelTimers();
});

test("#115 Play on a revealed card arms the silent back hold, not the spoken one", async (t) => {
  const { store, cards } = storeWithCards(3);
  const audio = mockAudio();
  const controller = new RouteController({ store, audio, defaultRoute: Routes.SENSORY_FLASH });

  t.mock.timers.enable({ apis: ["setTimeout"] });
  controller.mountCard(cards[0]);
  controller.revealCard("tap"); // playing -> arms a spoken hold (pending, unresolved)
  controller.pause(); // cancels it, freezing on the revealed face
  controller.play(); // resumes: the silent hold. The stale spoken continuation
                     // must not clobber it (_advanceSeq, #115).

  await Promise.resolve();
  t.mock.timers.tick(REVEAL_HOLD_MS);
  assert.equal(controller.phase, "revealed", "the silent hold is longer than the spoken hold");
  t.mock.timers.tick(REVEAL_SILENT_HOLD_MS - REVEAL_HOLD_MS);
  assert.equal(controller.phase, "advancing", "the silent hold then advances");
});

test("#115 tap-early reveals on the front and advances on the revealed card while playing", () => {
  const { store, cards } = storeWithCards(3);
  const audio = mockAudio();
  const controller = new RouteController({ store, audio, defaultRoute: Routes.SENSORY_FLASH });

  controller.mountCard(cards[0]);
  assert.equal(controller.isPlaying(), true);
  controller._lastTapTime = 0;
  controller.handleTapSurface();
  assert.equal(controller.phase, "revealed", "a front tap reveals while playing");
  controller._lastTapTime = 0;
  controller.handleTapSurface();
  assert.equal(controller.phase, "advancing", "a revealed tap advances while playing");
  controller.cancelTimers();
});

test("#115 a tap while paused does nothing", () => {
  const { store, cards } = storeWithCards(3);
  const audio = mockAudio();
  const controller = new RouteController({ store, audio, defaultRoute: Routes.SENSORY_FLASH });

  controller.mountCard(cards[0]);
  controller.pause();
  controller._lastTapTime = 0;
  controller.handleTapSurface();
  assert.equal(controller.phase, "answering", "a paused tap does not reveal");
  controller.cancelTimers();
});

test("#115 auto-paused: Reveal arms no timer and stepping keeps flow paused", () => {
  const { store, cards } = storeWithCards(3);
  const audio = mockAudio();
  const controller = new RouteController({ store, audio, defaultRoute: Routes.SENSORY_FLASH });

  controller.pace = "auto";
  controller.flow = "paused";
  controller.mountCard(cards[0]);
  assert.equal(controller._pacingTimer, null, "auto-paused arms no front timer");

  controller.revealCard("manual"); // a Reveal while paused
  assert.equal(controller.phase, "revealed");
  assert.equal(controller._advanceTimer, null, "a paused reveal arms no hop");
  assert.equal(controller._advanceCeiling, null);
  assert.equal(controller.flow, "paused", "stepping keeps flow paused");
});

test("#115 setPace('auto') resumes playing; setPace('manual') pauses", async () => {
  const { store, cards } = storeWithCards(3);
  const audio = mockAudio();
  const controller = new RouteController({ store, audio, defaultRoute: Routes.SENSORY_FLASH });
  await controller.switchRoute(Routes.SENSORY_FLASH);

  controller.mountCard(cards[0]);
  controller.setPace("manual");
  assert.equal(controller.flow, "paused", "manual is effectively paused");
  assert.equal(controller._pacingTimer, null);

  controller.setPace("auto");
  assert.equal(controller.flow, "playing");
  assert.ok(controller._pacingTimer, "auto re-arms the front hold");
  controller.cancelTimers();
});

test("#115 leaving Review resets the flow to playing", async () => {
  const controller = new RouteController({ defaultRoute: Routes.SENSORY_FLASH });
  controller.flow = "paused";
  await controller.switchRoute(Routes.REFLEX);
  assert.equal(controller.flow, "playing", "flow is never left stuck on paused");
});

test("#115 an auto-advance from a revisited card walks the history (stepForward, no fresh deal)", async (t) => {
  const { store } = storeWithCards(3);
  const audio = mockAudio();
  const { engine, controller } = wireEngine(store, audio);

  t.mock.timers.enable({ apis: ["setTimeout"] });
  engine.next(); // c
  engine.next(); // c2
  engine.stepBack(); // revisit the first card (its front, no audio)
  const revisited = engine.card.id;
  const dealt = engine.dealt;

  controller.revealCard("tap"); // playing -> arms the hop
  await Promise.resolve();
  t.mock.timers.tick(REVEAL_SILENT_HOLD_MS + 50);
  assert.ok(engine.card, "a card is still showing");
  assert.notEqual(engine.card.id, revisited, "it advanced off the revisited card");
  assert.equal(engine.dealt, dealt, "walking the history deals no fresh card");
});

test("#115 stepping with Next/Previous/Skip while auto is paused arms no timer", (t) => {
  const { store } = storeWithCards(3);
  const audio = mockAudio();
  const { engine, controller } = wireEngine(store, audio);

  t.mock.timers.enable({ apis: ["setTimeout"] });
  engine.next();
  engine.next();
  controller.pause();
  assert.equal(controller.flow, "paused");

  engine.stepBack(); // Previous
  assert.equal(controller._pacingTimer, null, "Previous mounts a front with no timer");
  assert.equal(controller.flow, "paused");
  engine.stepForward(); // Next
  assert.equal(controller._pacingTimer, null);
  assert.equal(controller.flow, "paused");
  engine.next(); // Skip
  assert.equal(controller._pacingTimer, null);
  assert.equal(controller.flow, "paused");
  t.mock.timers.tick(REVEAL_MAX_MS + 1000);
  assert.equal(controller.phase, "answering", "nothing hops while paused");
});

test("#115 pause/play are no-ops off Review and in manual", () => {
  const { store, cards } = storeWithCards(3);
  const audio = mockAudio();

  const drill = new RouteController({ store, audio, defaultRoute: Routes.REFLEX });
  drill.pause();
  assert.equal(drill.flow, "playing", "Pause is a no-op off Review");
  drill.play();
  assert.equal(drill.flow, "playing");

  const controller = new RouteController({ store, audio, defaultRoute: Routes.SENSORY_FLASH });
  controller.mountCard(cards[0]);
  controller.setPace("manual");
  const stops = audio.stops;
  controller.pause();
  assert.equal(controller.flow, "paused");
  controller.play();
  assert.equal(controller.flow, "paused", "Play is a no-op in manual");
  assert.equal(audio.stops, stops, "a no-op pause stops no speech");
});

test("#115 the kid launch (setPace auto) leaves the flow playing", () => {
  const { store, cards } = storeWithCards(3);
  const audio = mockAudio();
  const controller = new RouteController({ store, audio, defaultRoute: Routes.SENSORY_FLASH });
  controller.mountCard(cards[0]);
  controller.setPace("manual");
  assert.equal(controller.isPlaying(), false);

  controller.setPace("auto"); // what the kid launch does (#29/#114)
  assert.equal(controller.isPlaying(), true, "a locked kid launch plays");
  assert.ok(controller._pacingTimer, "and arms the front hold");
  controller.cancelTimers();
});

test("#115 a Skip never reveals, so it writes no exposure", () => {
  const { store } = storeWithCards(3);
  const engine = new RecallEngine(store);
  engine.setHistory(true);
  engine.next();
  const skipped = engine.card;
  engine.next(); // Skip: a fresh deal, no reveal
  assert.equal(engine.revealedIds.has(skipped.id), false, "a skipped card is not marked revealed");
  assert.equal(engine.markRevealed(engine.card), true, "a later reveal still counts");
});

/* ------------------------------------------------------- audio in flight */

test("#115 playCurrent can be aborted while it awaits the media fetch", async () => {
  let resolveFetch;
  const audio = new AudioController({
    fetchAudio: () => new Promise((r) => { resolveFetch = r; }),
    speechSynthesis: null,
    autoUnlock: false
  });
  const card = { id: "c1", media: "m1", prompt: "hi", answer: "there" };

  const pending = audio.playCurrent(card, "reveal");
  assert.equal(typeof audio.activeAbort, "function", "an abort is armed before the first await");
  audio.stopAll();
  resolveFetch(null);
  const res = await pending;
  assert.equal(res.status, "aborted", "a stopped in-flight play resolves as aborted");
  assert.equal(audio.activeAbort, null);
});

test("#115 Drill's speak/replay still works: a completed play leaves no abort (regression)", async () => {
  const audio = new AudioController({ fetchAudio: async () => null, speechSynthesis: null, autoUnlock: false });
  const card = { id: "c1", prompt: "hi" };
  const res = await audio.playCurrent(card, "reveal");
  assert.equal(res.status, "silence", "the silent tier still returns");
  assert.equal(audio.activeAbort, null, "the pending abort is cleared on the silent path");
});

test("#115 playCurrent aborts while the AudioContext resume is still pending", async () => {
  let resume;
  const ctx = {
    state: "suspended",
    destination: {},
    createBufferSource() { return { connect() {}, start() {}, stop() {}, disconnect() {} }; }
  };
  const audio = new AudioController({
    audioContext: ctx,
    speechSynthesis: null,
    autoUnlock: false,
    fetchAudio: async () => ({ duration: 1 })
  });
  audio.resumeContext = () => new Promise((r) => { resume = r; });

  const card = { id: "c1", media: "m1", prompt: "hi" };
  const pending = audio.playCurrent(card, "reveal");
  await Promise.resolve();
  await Promise.resolve(); // let the fetch settle and reach the resume await
  audio.stopAll();
  resume();
  const res = await pending;
  assert.equal(res.status, "aborted", "a Pause during the context resume stops the play");
});

test("#115 the Web Audio tier plays a buffered clip and aborts on stopAll", async () => {
  let started = false;
  const ctx = {
    state: "running",
    destination: {},
    createBufferSource() {
      return { buffer: null, connect() {}, start() { started = true; }, stop() {}, disconnect() {}, onended: null };
    }
  };
  const audio = new AudioController({
    audioContext: ctx,
    speechSynthesis: null,
    autoUnlock: false,
    fetchAudio: async () => ({ duration: 1 })
  });
  const card = { id: "c1", media: "m1", prompt: "hi" };
  const pending = audio.playCurrent(card, "reveal");
  await Promise.resolve();
  assert.equal(started, true, "a buffered clip starts through the Web Audio tier");
  audio.stopAll();
  const res = await pending;
  assert.equal(res.status, "aborted", "stopAll aborts a live clip");
});

test("#115 the speech tier resolves finished, and stopAll mid-speech aborts it (regression)", async () => {
  const Utterance = class {};
  let spoken = null;
  const synth = {
    speaking: false,
    pending: false,
    getVoices: () => [],
    speak(u) { spoken = u; this.speaking = true; },
    cancel() { this.speaking = false; }
  };
  const audio = new AudioController({
    fetchAudio: async () => null,
    speechSynthesis: synth,
    SpeechSynthesisUtterance: Utterance,
    autoUnlock: false
  });
  const card = { id: "c1", prompt: "hello" };

  const first = audio.playCurrent(card, "reveal");
  await new Promise((r) => setTimeout(r, 5)); // the deferred speak()
  assert.ok(spoken, "the utterance is spoken");
  spoken.onend();
  assert.equal((await first).status, "finished", "a settled utterance resolves finished");
  assert.equal(audio.activeAbort, null, "a finished utterance clears the abort");

  const second = audio.playCurrent(card, "reveal");
  await new Promise((r) => setTimeout(r, 5));
  audio.stopAll();
  assert.equal((await second).status, "aborted", "stopAll aborts speech in flight");
});

/* ------------------------------------------------------------- app wiring */

test("#115 the auto controls are native buttons bound in the app", () => {
  assert.match(html, /id="btnReviewPause"[^>]*>Pause</, "Pause is a native button with text");
  assert.match(html, /id="btnReviewPlay"[^>]*>Play</, "Play is a native button with text");
  assert.match(app, /btnReviewPause\?\.addEventListener[\s\S]{0,120}routeController\.pause\(\)/, "the app binds Pause to the controller");
  assert.match(app, /btnReviewPlay\?\.addEventListener[\s\S]{0,120}routeController\.play\(\)/, "the app binds Play to the controller");
});

test("#115 the pacing bar follows the auto flow only", () => {
  assert.match(app, /updatePacingBar\(\) \{[\s\S]{0,220}rc\.activeRoute === Routes\.SENSORY_FLASH && rc\.isPlaying\(\)/, "the bar shows only while auto plays");
  assert.match(app, /this\.el\.pacingBar\.hidden = !show/, "the bar is hidden otherwise (manual and paused)");
});

test("#115 the player hides Reveal/Next/Previous while auto plays and keeps Skip on the front", () => {
  assert.match(app, /el\.btnReviewPrev\.hidden = playing/, "Previous is blocked while auto plays (R13)");
  assert.match(app, /el\.btnReviewNext\.hidden = playing/, "Next is blocked while auto plays");
  assert.match(app, /el\.btnReviewReveal\.hidden = revealed \|\| playing/, "Reveal is the learner's job off the timer");
  assert.match(app, /el\.btnReviewSkip\.hidden = revealed/, "Skip is hidden on a revealed card");
});

test("#115 Pause/Play are gated on the flow, not only the face", () => {
  assert.match(routes, /isPlaying\(\) \{[\s\S]{0,160}pace === "auto" && this\.flow === "playing"/, "isPlaying combines pace and flow");
  assert.match(routes, /if \(this\.phase !== "revealed" \|\| !this\.isPlaying\(\)\) return;/, "the advance arm is gated on the flow");
  assert.match(routes, /if \(this\.phase === "revealed" && this\.isPlaying\(\)\) this\.advanceCard\(true, "auto"\)/, "the hop re-checks the flow when it fires");
  assert.match(routes, /this\.flow = "paused";[\s\S]{0,240}this\.cancelAdvance\(\);/, "Pause cancels the advance");
  assert.match(routes, /stopAll\(\)/, "Pause stops speech in flight");
});

test("#115 the kid lock keeps the player hidden", () => {
  assert.match(app, /el\.reviewControls\.hidden = !isReview \|\| rc\.locked/, "the lock suppresses the player buttons");
});
