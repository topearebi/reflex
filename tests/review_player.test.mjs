import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { Store } from "../js/state.js";
import { RecallEngine } from "../js/engine.js";
import { Routes, RouteController, MODES } from "../js/routes.js";

// #114: the Review manual player — Reveal / Next / Previous / Skip, an engine
// session history, exposure written once on first reveal, no typing in Review,
// and an Auto/Manual pace control beside the run control (not a MODES option).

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

/** Minimal audio controller for the RouteController. */
function mockAudio() {
  return {
    history: [],
    playCurrent(card) {
      this.history.push(`play-${card.id}`);
      return Promise.resolve({ status: "finished" });
    },
    stopAll() {},
    preloadQueue() {},
    retainStumbled() {},
    clearStumbled() {}
  };
}

/* ------------------------------------------------------------------ engine */

test("#114 Review history: next() records deals, stepBack/stepForward walk them", () => {
  const { store } = storeWithCards(3);
  const engine = new RecallEngine(store);
  engine.setHistory(true);

  engine.next();
  assert.equal(engine.history.length, 1, "the first deal is recorded");
  assert.equal(engine.historyCursor, 0);
  const first = engine.card.id;

  engine.next();
  assert.equal(engine.history.length, 2, "the second deal appends");
  assert.equal(engine.historyCursor, 1);
  const second = engine.card.id;
  assert.notEqual(first, second, "consecutive deals never repeat");

  assert.equal(engine.canStepBack(), true);
  assert.equal(engine.hasForward(), false, "at the history end there is no forward entry");

  let emitted = 0;
  engine.addEventListener("card", () => emitted++);
  engine.stepBack();
  assert.equal(emitted, 1, "stepping re-emits `card` so the app re-renders");
  assert.equal(engine.card.id, first, "Previous goes back one entry");
  assert.equal(engine.canStepBack(), false, "Previous stops at the first (no wrap)");
  assert.equal(engine.hasForward(), true);

  engine.stepBack();
  assert.equal(engine.card.id, first, "Previous at the first is a no-op");

  engine.stepForward();
  assert.equal(engine.card.id, second, "Next walks the history forward");

  engine.stepForward();
  assert.equal(engine.history.length, 3, "Next at the end deals a fresh card");
  assert.notEqual(engine.card.id, second, "the fresh deal is not the cursor card");
  assert.equal(engine.hasForward(), false);
});

test("#114 Skip truncates the forward branch; a 1-card and a 2-card pool survive", () => {
  const { store } = storeWithCards(3);
  const engine = new RecallEngine(store);
  engine.setHistory(true);

  engine.next();
  engine.next();
  engine.next();
  const ids = engine.history.map((c) => c.id);
  assert.equal(ids.length, 3);
  engine.stepBack();
  engine.stepBack();
  assert.equal(engine.historyCursor, 0, "the cursor sits on the first entry");
  assert.equal(engine.hasForward(), true);

  // Skip = a fresh deal that cuts the branch the learner had walked.
  const before = engine.card.id;
  engine.next();
  assert.equal(engine.history.length, 2, "forward history is truncated to the cursor + the new deal");
  assert.equal(engine.historyCursor, 1);
  assert.notEqual(engine.card.id, before, "Skip deals a fresh card");

  const one = storeWithCards(1);
  const e1 = new RecallEngine(one.store);
  e1.setHistory(true);
  e1.next();
  e1.next();
  assert.ok(e1.card, "a 1-card pool still deals");
  assert.equal(e1.history.length, 1, "the history is capped to the pool");

  const two = storeWithCards(2);
  const e2 = new RecallEngine(two.store);
  e2.setHistory(true);
  e2.next();
  e2.next();
  e2.stepBack();
  e2.next(); // Previous then Skip
  assert.ok(e2.card, "a 2-card Previous-then-Skip cannot empty the pool");
  assert.equal(e2.history.length, 2);
});

test("#114 exposure is once per card per session; Drill grows no history", () => {
  const { store } = storeWithCards(3);
  const engine = new RecallEngine(store);
  engine.setHistory(true);
  engine.next();
  const card = engine.card;

  assert.equal(engine.markRevealed(card), true, "the first reveal counts");
  assert.equal(engine.markRevealed(card), false, "a revisit does not re-count");
  engine.clearHistory();
  assert.equal(engine.markRevealed(card), true, "a new run clears the first-reveal track");

  // Drill never records history, and next()'s Drill behaviour is unchanged.
  const drill = new RecallEngine(store);
  drill.setHistory(false);
  drill.next();
  drill.next();
  assert.equal(drill.history.length, 0, "Drill grows no history");
  assert.ok(drill.card, "Drill still deals");
});

test("#114 a new run clears the history but a second Review run still records it", () => {
  const { store } = storeWithCards(3);
  const engine = new RecallEngine(store);
  engine.setHistory(true);
  engine.next();
  engine.next();
  assert.equal(engine.history.length, 2);

  engine.beginRun(0);
  assert.equal(engine.history.length, 0, "beginRun clears the history");
  assert.equal(engine.historyEnabled, true, "but does not touch the route flag");
  engine.next();
  assert.equal(engine.history.length, 1, "a second Review run still records history");
});

test("#114 the history is capped to one pass of the pool", () => {
  const { store } = storeWithCards(3);
  const engine = new RecallEngine(store);
  engine.setHistory(true);
  for (let i = 0; i < 4; i++) engine.next();
  assert.equal(engine.history.length, 3, "eviction holds the history at the pool size");
  assert.equal(engine.historyCursor, 2, "the cursor stays on the newly dealt card");
});

test("#114 stepBack/stepForward skip an entry that has left the pool", () => {
  const { store } = storeWithCards(3);
  const engine = new RecallEngine(store);
  engine.setHistory(true);
  engine.next();
  engine.next();
  engine.next();
  const [c1, c2, c3] = engine.history.map((c) => c.id);

  // Splice a card that is no longer in the pool in front of the cursor's entry.
  engine.history.splice(2, 0, { id: "ghost", values: { term: "x", meaning: "y" } });
  engine.historyCursor = 3; // on c3

  engine.stepBack();
  assert.equal(engine.card.id, c2, "the out-of-pool entry is skipped");
  engine.stepForward();
  assert.equal(engine.card.id, c3, "forward skips it too");
  assert.ok([c1, c2, c3].includes(engine.card.id));
});

test("#114 a deck change clears the history and the first-reveal track before dealing", () => {
  const { store } = storeWithCards(3);
  const engine = new RecallEngine(store);
  engine.setHistory(true);
  engine.next();
  engine.next();
  const card = engine.card;
  engine.markRevealed(card);
  assert.equal(engine.history.length, 2);
  assert.equal(engine.revealedIds.size, 1);

  store.dispatchEvent(new Event("deck-changed"));
  assert.equal(engine.history.length, 1, "only the new deck's first card remains");
  assert.equal(engine.historyCursor, 0);
  assert.equal(engine.revealedIds.size, 0, "the first-reveal track clears");
  assert.ok(engine.card, "the new deck's first card is kept, not wiped");
});

/* ----------------------------------------------------------- route, manual */

test("#114 manual Review is timer-free; Reveal speaks once and does not auto-advance", async () => {
  const { store, cards } = storeWithCards(3);
  const audio = mockAudio();
  const controller = new RouteController({ store, audio, defaultRoute: Routes.SENSORY_FLASH });
  controller.pace = "manual";

  const advanced = [];
  controller.addEventListener("advance", (e) => advanced.push(e.detail.card.id));

  controller.mountCard(cards[0]);
  assert.equal(controller._pacingTimer, null, "manual arms no pacing timer");
  assert.equal(controller.phase, "answering");

  controller.revealCard("manual");
  assert.equal(controller.phase, "revealed");
  assert.deepEqual(audio.history, ["play-c1"], "Reveal speaks the card once");
  assert.equal(controller._advanceTimer, null, "manual arms no advance timer");
  assert.equal(controller._advanceCeiling, null);

  const before = Date.now();
  await new Promise((r) => setTimeout(r, 60));
  assert.deepEqual(advanced, [], "nothing auto-advances");
  assert.ok(Date.now() - before >= 50);

  // A tap on the revealed card does nothing in manual; moving is the buttons' job.
  controller._lastTapTime = 0;
  controller.handleTapSurface();
  assert.deepEqual(advanced, [], "a revealed tap does not advance in manual");

  // A tap on the front still reveals.
  controller.phase = "answering";
  controller._lastTapTime = 0;
  controller.handleTapSurface();
  assert.equal(controller.phase, "revealed", "a front tap reveals");
  controller.cancelTimers();
});

test("#114 manual arms no timers at all (fake timers past 4s)", (t) => {
  const { store, cards } = storeWithCards(3);
  const audio = mockAudio();
  const controller = new RouteController({ store, audio, defaultRoute: Routes.SENSORY_FLASH });
  controller.pace = "manual";
  const advanced = [];
  controller.addEventListener("advance", (e) => advanced.push(e.detail.card.id));
  controller.addEventListener("card-revealed", () => advanced.push("revealed"));

  t.mock.timers.enable({ apis: ["setTimeout"] });
  controller.mountCard(cards[0]);
  controller.revealCard("manual");
  t.mock.timers.tick(4500);
  assert.deepEqual(advanced.filter((x) => x !== "revealed"), [], "no auto-advance after > 4s");
  assert.equal(controller._pacingTimer, null, "no auto-reveal timer");
  assert.equal(controller._advanceTimer, null);
  assert.equal(controller._advanceCeiling, null);
});

test("#114 auto Review still arms the pacing timer and auto-advances", async () => {
  const { store, cards } = storeWithCards(3);
  const audio = mockAudio();
  const controller = new RouteController({ store, audio, defaultRoute: Routes.SENSORY_FLASH });
  assert.equal(controller.pace, "auto", "Review defaults to auto");

  controller.mountCard(cards[0]);
  assert.ok(controller._pacingTimer, "auto arms the pacing countdown");
  controller.handlePacingTimeout();
  assert.equal(controller.phase, "revealed");
  assert.ok(controller._advanceCeiling || controller._advanceTimer, "auto arms the hop");
  controller.cancelTimers();
});

test("#114 the route resets pace to auto on entry and leaving", async () => {
  const controller = new RouteController({ defaultRoute: Routes.REFLEX });
  await controller.switchRoute(Routes.SENSORY_FLASH);
  assert.equal(controller.pace, "auto", "entering Review resets pace to auto");
  controller.pace = "manual";
  await controller.switchRoute(Routes.REFLEX);
  assert.equal(controller.pace, "auto", "leaving Review leaves pace defined, not manual");
});

test("#114 setPace cancels a live auto timer and re-arms it", async () => {
  const { store, cards } = storeWithCards(3);
  const audio = mockAudio();
  const controller = new RouteController({ store, audio, defaultRoute: Routes.SENSORY_FLASH });
  await controller.switchRoute(Routes.SENSORY_FLASH);
  controller.mountCard(cards[0]);
  assert.ok(controller._pacingTimer, "auto arms the countdown");

  controller.setPace("manual");
  assert.equal(controller.pace, "manual");
  assert.equal(controller._pacingTimer, null, "manual stops the armed auto timer");

  controller.setPace("auto");
  assert.ok(controller._pacingTimer, "auto re-arms the front countdown");
  controller.cancelTimers();
});

/* ------------------------------------------------------------- app wiring */

test("#114 the app owns the engine history per route and walks it on advance only for Review", () => {
  assert.match(app, /this\.engine\.setHistory\(route === Routes\.SENSORY_FLASH\)/, "the route-change handler re-arms the history flag");
  assert.match(app, /this\.engine\.setHistory\(isReview\)/, "a run re-arms the history flag");
  assert.match(app, /if \(this\.routeController\.activeRoute === Routes\.SENSORY_FLASH\) this\.engine\.stepForward\(\)/, "Review advance walks the history");
  // Drill advances through its own engine path; an extra next() here would
  // double-deal its cards (review D1).
  assert.ok(!/else this\.engine\.next\(\)/.test(app), "the advance handler must not deal for Drill");
});

test("#114 exposure moves to the first reveal, beside the HUD counter", () => {
  const at = app.indexOf("sessionCardsSeen++");
  assert.ok(at > -1, "the HUD counter is still incremented");
  const window = app.slice(at, at + 220);
  assert.ok(/this\.store\.recordSeen\(card\)/.test(window), "exposure is persisted with the counter");
  assert.ok(/markRevealed\(card\)/.test(app), "the first reveal is guarded by markRevealed");
  // The mount block no longer counts exposure.
  const mount = app.match(/if \(isReview\) \{[\s\S]*?this\.routeController\.mountCard\(card\);[\s\S]*?\n\s*\}/);
  assert.ok(mount, "the Review mount block hands the card to the route");
  assert.ok(!/recordSeen|sessionCardsSeen/.test(mount[0]), "the mount block no longer counts exposure");
});

test("#114 Review suppresses the cloze input and shows a gap", () => {
  assert.match(app, /renderClozeGap\(card\.cloze\)/, "Review renders the sentence with a gap");
  assert.match(app, /if \(isReview\) \{\n\s*document\.body\.classList\.remove\("has-cloze"\)/, "Review clears has-cloze");
  assert.match(app, /el\.input\.disabled = el\.btnReveal\.disabled = isReview/, "Review keeps the input disabled");
  assert.match(app, /if \(!isReview && !card\.cloze/, "Review never focuses the input");
});

test("#114 the player controls do not reach the tap surface or the unlock toast", () => {
  assert.match(html, /id="reviewControls"/, "the controls have their own layer");
  assert.match(html, /id="btnReviewReveal"[^>]*>Reveal</, "Reveal is a native button with text");
  assert.match(html, /id="btnReviewNext"[^>]*>Next</, "Next is a native button with text");
  assert.match(html, /id="btnReviewPrev"[^>]*>Previous</, "Previous is a native button with text");
  assert.match(html, /id="btnReviewSkip"[^>]*>Skip</, "Skip is a native button with text");
  assert.match(app, /e\.stopPropagation\(\)/, "a control click stops propagation");
  assert.match(app, /!e\.target\.closest\("#reviewControls"\)/, "the #stage toast excludes the controls");
});

test("#114 the Auto/Manual control is not a MODES option and shows only on Review", () => {
  assert.equal(MODES.find((m) => m.id === "review").options.length, 0, "Review declares no options");
  assert.ok(!MODES.some((m) => /pace|auto|manual/i.test(m.id)), "pace is not a mode");
  assert.match(html, /id="paceControl"/, "the surface carries the pace control");
  assert.match(html, /id="paceAuto"[\s\S]*id="paceManual"/, "Auto and Manual are the two chips");
  assert.match(app, /renderPaceControl\(\)/);
  assert.match(app, /const isReview = this\.routeController\.activeRoute === Routes\.SENSORY_FLASH;\n\s*el\.paceControl\.hidden = !isReview/, "the pace control shows only on Review");
});

test("#114 leaving the stage clears the history, timers and exposure counter", () => {
  assert.match(app, /showHomeHub\(\) \{[\s\S]{0,400}this\.engine\.clearHistory\(\)/, "the safety hold path clears the history");
  assert.match(app, /showHomeHub\(\) \{[\s\S]{0,400}this\.sessionCardsSeen = 0/, "and the HUD counter");
  assert.match(routes, /if \(newRoute === Routes\.SENSORY_FLASH\)/, "the route reset is in switchRoute");
});

test("#114 manual Review hides the pacing bar; the kid launch forces auto", () => {
  // #115 moved the bar to the auto flow: manual (and auto-paused) hide it.
  assert.match(app, /rc\.activeRoute === Routes\.SENSORY_FLASH && rc\.isPlaying\(\)/, "the pacing bar follows the auto flow");
  assert.match(app, /el\.btnKidStart\?\.addEventListener[\s\S]{0,400}this\.routeController\.setPace\("auto"\)/, "the kid launch forces auto");
  assert.match(app, /syncReviewHint\(\)/, "the tap hint follows the pace");
  assert.match(app, /"Use Next or Previous"/, "the manual revealed hint points at the controls");
});
