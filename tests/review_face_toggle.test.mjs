import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { Store } from "../js/state.js";
import { RecallEngine } from "../js/engine.js";
import { Routes, RouteController } from "../js/routes.js";

// #118: manual Review's card is a toggle — a tap on the revealed back cues the
// front, the primary button reads Reveal/Cue and stays visible, every reveal
// speaks (Cue stops speech in flight), no history/exposure moves, and auto is
// unchanged (a revealed tap still advances; no Cue shows).

const read = (p) => readFileSync(new URL("../" + p, import.meta.url), "utf8");
const app = read("js/app.js");
const routes = read("js/routes.js");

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

/** Minimal audio controller counting plays and stops. */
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

/* ------------------------------------------------------------- controller */

test("#118 a manual front tap reveals and speaks the card once", () => {
  const { store, cards } = storeWithCards(3);
  const audio = mockAudio();
  const controller = new RouteController({ store, audio, defaultRoute: Routes.SENSORY_FLASH });
  controller.pace = "manual";
  controller.mountCard(cards[0]);

  controller._lastTapTime = 0;
  controller.handleTapSurface();
  assert.equal(controller.phase, "revealed", "a front tap reveals");
  assert.deepEqual(audio.plays, ["c1"], "the reveal speaks the card once");
  controller.cancelTimers();
});

test("#118 a manual back tap cues the front and announces card-hidden", () => {
  const { store, cards } = storeWithCards(3);
  const audio = mockAudio();
  const controller = new RouteController({ store, audio, defaultRoute: Routes.SENSORY_FLASH });
  controller.pace = "manual";
  controller.mountCard(cards[0]);
  controller.revealCard("manual");
  assert.equal(controller.phase, "revealed");

  const hidden = [];
  controller.addEventListener("card-hidden", (e) => hidden.push(e.detail.card.id));
  controller._lastTapTime = 0;
  controller.handleTapSurface();
  assert.equal(controller.phase, "answering", "a back tap returns to the front");
  assert.deepEqual(hidden, ["c1"], "card-hidden is announced");
  controller.cancelTimers();
});

test("#118 hideCard is the inverse of revealCard and stops speech in flight", () => {
  const { store, cards } = storeWithCards(3);
  const audio = mockAudio();
  const controller = new RouteController({ store, audio, defaultRoute: Routes.SENSORY_FLASH });
  controller.pace = "manual";
  controller.mountCard(cards[0]);

  // Every reveal speaks, so a re-reveal after Cue speaks again.
  controller.revealCard("manual");
  controller.hideCard("manual");
  assert.ok(audio.stops >= 1, "Cue stops any speech in flight");
  assert.equal(controller.phase, "answering");
  controller.revealCard("manual");
  assert.deepEqual(audio.plays, ["c1", "c1"], "a re-reveal after Cue speaks again");
  controller.cancelTimers();
});

test("#118 reveal then Cue moves no history entry and writes exposure once", () => {
  const { store } = storeWithCards(3);
  const audio = mockAudio();
  const engine = new RecallEngine(store);
  const controller = new RouteController({ store, audio, defaultRoute: Routes.SENSORY_FLASH });
  engine.setHistory(true);
  engine.addEventListener("card", ({ detail: { card } }) => controller.mountCard(card));
  controller.pace = "manual";
  engine.next();
  const card = engine.card;
  const before = { len: engine.history.length, cursor: engine.historyCursor };

  let seen = 0;
  controller.addEventListener("card-revealed", () => {
    if (engine.markRevealed(card)) seen++;
  });

  controller.revealCard("manual"); // first reveal
  controller.hideCard("manual"); // Cue
  controller.revealCard("manual"); // re-reveal

  assert.equal(seen, 1, "exposure is written once per card per session");
  assert.equal(engine.history.length, before.len, "toggling moves no history entry");
  assert.equal(engine.historyCursor, before.cursor, "the cursor does not move");
  controller.cancelTimers();
});

test("#118 neither Reveal nor Cue arms a manual timer (fake timers past 4s)", (t) => {
  const { store, cards } = storeWithCards(3);
  const audio = mockAudio();
  const controller = new RouteController({ store, audio, defaultRoute: Routes.SENSORY_FLASH });
  controller.pace = "manual";
  const advanced = [];
  let reveals = 0;
  controller.addEventListener("advance", (e) => advanced.push(e.detail.card.id));
  controller.addEventListener("card-revealed", () => reveals++);

  t.mock.timers.enable({ apis: ["setTimeout"] });
  controller.mountCard(cards[0]);

  // Reveal arms no timer: the back holds well past the auto front and back holds.
  controller.revealCard("manual");
  assert.equal(controller._pacingTimer, null, "Reveal arms no front timer");
  assert.equal(controller._advanceTimer, null);
  assert.equal(controller._advanceCeiling, null);
  t.mock.timers.tick(4500);
  assert.equal(controller.phase, "revealed", "the revealed back holds");
  assert.equal(reveals, 1, "no auto second reveal");
  assert.deepEqual(advanced, [], "no auto-advance");

  // Cue arms no timer either: the front holds.
  controller.hideCard("manual");
  assert.equal(controller.phase, "answering");
  assert.equal(controller._pacingTimer, null, "Cue arms no front timer");
  assert.equal(controller._advanceTimer, null);
  assert.equal(controller._advanceCeiling, null);
  t.mock.timers.tick(4500);
  assert.equal(controller.phase, "answering", "the front holds");
  assert.equal(reveals, 1, "Cue arms no auto-reveal");
  assert.deepEqual(advanced, [], "no auto-advance");
});

/* -------------------------------------------------------------------- auto */

test("#118 auto is unchanged: a revealed tap advances and never cues", () => {
  const { store, cards } = storeWithCards(3);
  const audio = mockAudio();
  const controller = new RouteController({ store, audio, defaultRoute: Routes.SENSORY_FLASH });
  assert.equal(controller.pace, "auto");
  controller.mountCard(cards[0]);
  controller.revealCard("pacing-timeout");

  let advanced = 0;
  let hidden = 0;
  controller.addEventListener("advance", () => advanced++);
  controller.addEventListener("card-hidden", () => hidden++);
  controller._lastTapTime = 0;
  controller.handleTapSurface();
  assert.equal(advanced, 1, "a revealed tap in auto still advances (tap-early)");
  assert.equal(hidden, 0, "auto never cues");
  controller.cancelTimers();
});

test("#118 auto-paused: a revealed tap does nothing and never cues", () => {
  const { store, cards } = storeWithCards(3);
  const audio = mockAudio();
  const controller = new RouteController({ store, audio, defaultRoute: Routes.SENSORY_FLASH });
  controller.mountCard(cards[0]);
  controller.revealCard("pacing-timeout");
  controller.pause();
  assert.equal(controller.phase, "revealed");

  let advanced = 0;
  let hidden = 0;
  controller.addEventListener("advance", () => advanced++);
  controller.addEventListener("card-hidden", () => hidden++);
  controller._lastTapTime = 0;
  controller.handleTapSurface();
  assert.equal(controller.phase, "revealed", "the tap is inert while auto is paused");
  assert.equal(advanced, 0, "a paused tap never advances");
  assert.equal(hidden, 0, "a paused tap never cues");
  controller.cancelTimers();
});

test("#118 a back tap emits no advance and keeps a mid-history cursor", () => {
  const { store } = storeWithCards(3);
  const audio = mockAudio();
  const engine = new RecallEngine(store);
  const controller = new RouteController({ store, audio, defaultRoute: Routes.SENSORY_FLASH });
  engine.setHistory(true);
  engine.addEventListener("card", ({ detail: { card } }) => controller.mountCard(card));
  controller.pace = "manual";
  engine.next();
  engine.next();
  engine.stepBack(); // the cursor sits mid-history
  const cursor = engine.historyCursor;

  let advanced = 0;
  controller.addEventListener("advance", () => advanced++);
  controller.revealCard("manual");
  controller._lastTapTime = 0;
  controller.handleTapSurface();
  assert.equal(controller.phase, "answering", "the back tap cues the front");
  assert.equal(advanced, 0, "a back tap emits no advance");
  assert.equal(engine.historyCursor, cursor, "the history cursor is unchanged");
  controller.cancelTimers();
});

test("#118 hideCard is safe with nothing to hide; the tap debounce guards a double-tap", () => {
  const { store, cards } = storeWithCards(3);
  const audio = mockAudio();
  const controller = new RouteController({ store, audio, defaultRoute: Routes.SENSORY_FLASH });
  controller.pace = "manual";

  // No active card: hideCard does not throw.
  assert.doesNotThrow(() => controller.hideCard("manual"));

  controller.mountCard(cards[0]);
  assert.equal(controller.phase, "answering");
  controller.hideCard("manual"); // idempotent on a front card
  assert.equal(controller.phase, "answering");

  // The 200ms debounce guards a rapid second tap from immediately cueing back.
  let hidden = 0;
  controller.addEventListener("card-hidden", () => hidden++);
  controller.revealCard("manual");
  controller._lastTapTime = Date.now();
  controller.handleTapSurface(); // within 200ms -> ignored
  assert.equal(controller.phase, "revealed", "a rapid second tap is debounced");
  assert.equal(hidden, 0);
  controller._lastTapTime = 0;
  controller.handleTapSurface();
  assert.equal(controller.phase, "answering", "the tap after the debounce cues");
  assert.equal(hidden, 1);
});

/* ---------------------------------------------------------------- app, src */

test("#118 the primary control toggles Reveal/Cue in manual only", () => {
  assert.match(
    app,
    /el\.btnReviewReveal\.textContent = !auto && revealed \? "Cue" : "Reveal"/,
    "the label swaps with the face, manual only"
  );
  assert.match(
    app,
    /if \(rc\.phase === "revealed"\) \{[\s\S]{0,160}if \(rc\.pace === "manual"\) rc\.hideCard\("manual"\)/,
    "activating it on the back cues the front, manual only"
  );
});

test("#118 auto still hides the primary control (no Cue shows in auto)", () => {
  assert.match(
    app,
    /el\.btnReviewReveal\.hidden = auto && \(revealed \|\| playing\)/,
    "auto hides it while playing and on a revealed card; manual keeps it visible"
  );
});

test("#118 the app hides the reveal block and resyncs on card-hidden", () => {
  assert.match(
    app,
    /addEventListener\("card-hidden"[\s\S]{0,200}this\.el\.reveal\.hidden = true/,
    "the back hides again on Cue"
  );
  assert.match(routes, /hideCard\(mode = "tap"\)/, "the controller's inverse exists");
});

test("#118 the manual tap hint follows the face", () => {
  assert.match(app, /revealed \? "Tap to cue" : "Tap to reveal"/, "the hint flips with the face");
});

test("#118 a player control click still stays off the surface and the toast", () => {
  assert.match(
    app,
    /const playerAction = \(fn\) => \(e\) => \{\s*e\.stopPropagation\(\);/,
    "the player action stops a control click from propagating"
  );
  assert.match(app, /!e\.target\.closest\("#reviewControls"\)/, "the #stage toast excludes the controls");
  assert.match(
    app,
    /btnReviewReveal\?\.addEventListener\("click", playerAction\(\(\) => this\.reviewReveal\(\)\)\)/,
    "the primary control is wired through the player action"
  );
});

test("#118 the tap handler routes manual revealed to hideCard, auto to advance", () => {
  assert.match(routes, /if \(playing\) \{[\s\S]{0,160}this\.advanceCard\(true, "tap"\)/, "auto still advances on a tap");
  assert.match(routes, /else if \(this\.pace === "manual"\) \{[\s\S]{0,400}this\.hideCard\("tap"\)/, "manual cues on a tap");
});
