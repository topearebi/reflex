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
  controller.addEventListener("advance", (e) => advanced.push(e.detail.card.id));

  t.mock.timers.enable({ apis: ["setTimeout"] });
  controller.mountCard(cards[0]);
  controller.revealCard("manual");
  controller.hideCard("manual");
  t.mock.timers.tick(4500);
  assert.deepEqual(advanced, [], "no auto-advance after > 4s");
  assert.equal(controller._pacingTimer, null, "no auto-reveal timer");
  assert.equal(controller._advanceTimer, null);
  assert.equal(controller._advanceCeiling, null);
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

/* ---------------------------------------------------------------- app, src */

test("#118 the primary control toggles Reveal/Cue and stays visible in manual", () => {
  assert.match(
    app,
    /el\.btnReviewReveal\.textContent = revealed \? "Cue" : "Reveal"/,
    "the label swaps with the face"
  );
  assert.match(app, /el\.btnReviewReveal\.hidden = false/, "the manual control stays visible");
  assert.match(
    app,
    /if \(rc\.phase === "revealed"\) rc\.hideCard\("manual"\)/,
    "activating it on the back cues the front"
  );
});

test("#118 auto still hides the primary control (no Cue shows in auto)", () => {
  assert.match(
    app,
    /el\.btnReviewReveal\.hidden = revealed \|\| playing/,
    "auto hides it while playing and on a revealed card"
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
  assert.match(app, /e\.stopPropagation\(\)/, "a control click stops propagation");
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
