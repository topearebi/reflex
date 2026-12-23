import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { Store } from "../js/state.js";
import { RecallEngine } from "../js/engine.js";

// #111: a gated Review sprint ends at its size and is not celebrated. Review is
// exposure, not a scored result, so it deals exactly N, stops with no summary and
// returns to the practice surface; Drill's celebrated sprint is unchanged.

const read = (p) => readFileSync(new URL("../" + p, import.meta.url), "utf8");
const app = read("js/app.js");
const routes = read("js/routes.js");

/** A word deck with `n` cards: prompt `qN`, answer `aN`. */
function wordDeck(n) {
  return {
    id: "d", name: "D",
    fields: [
      { id: "term", label: "Term", role: "writing", system: "plain", lang: "", required: true },
      { id: "meaning", label: "Meaning", role: "meaning", system: "plain", lang: "", required: true }
    ],
    defaultPair: { prompt: ["term"], target: "meaning" }, speechField: "term",
    cards: Array.from({ length: n }, (_, i) => ({
      id: `c${i + 1}`, group: "G", unit: "U", values: { term: `q${i + 1}`, meaning: `a${i + 1}` }
    }))
  };
}

function storeWith(n) {
  const store = new Store();
  const deck = wordDeck(n);
  store.builtIn = { d: deck };
  store.builtInOrder = ["d"];
  store.state.prefs.currentDeckId = "d";
  store.state.prefs.decks = { d: { mode: null, units: ["G::U"] } };
  return store;
}

/** The body of the engine's `sprint-complete` listener, extracted once. */
function sprintCompleteHandler() {
  const start = app.indexOf('addEventListener("sprint-complete"');
  assert.ok(start > -1, "the sprint-complete listener exists");
  // The listener closes at its own indentation (`    });`), not at the first
  // `});` inside it (a nested block could add one).
  const end = app.indexOf("\n    });", start);
  assert.ok(end > -1, "the sprint-complete listener closes");
  return app.slice(start, end);
}

/* C1: a gated Review sprint deals exactly N and stops. */

test("#111 a gated Review sprint deals exactly N cards then completes once", () => {
  const store = storeWith(5);
  const engine = new RecallEngine(store);
  engine.setHistory(true);
  let complete = 0;
  engine.addEventListener("sprint-complete", () => complete++);

  engine.beginRun(3);
  for (let i = 0; i < 3; i++) {
    engine.next();
    assert.ok(engine.card, `deal ${i + 1}`);
  }
  assert.equal(engine.dealt, 3, "exactly N cards dealt");

  // The Review advance path walks the history, then deals at the end; the fourth
  // advance must hit the limit, clear the card and complete once.
  engine.stepForward();
  assert.equal(engine.card, null, "no fourth deal");
  assert.equal(complete, 1, "sprint-complete fires once");

  engine.stepForward();
  engine.next();
  assert.equal(complete, 1, "a later advance cannot re-open the summary");
  assert.equal(engine.card, null);
});

/* C2: no summary; the listener routes Review back to the practice surface. */

test("#111 the sprint-complete listener sends Review to the practice surface, Drill to the summary", () => {
  const handler = sprintCompleteHandler();

  assert.match(handler, /this\.routeController\.activeRoute === Routes\.SENSORY_FLASH/,
    "the listener branches on the Review route");
  assert.match(handler, /this\.showHomeHub\(\)[\s\S]*this\.openPractice\(\)/,
    "a Review sprint returns to the deck-detail surface");
  assert.match(handler, /showMilestoneModal\(\)/, "a Drill sprint still opens the summary");

  // showMilestoneModal keeps exactly one call site (its declaration + this call),
  // so #110's guard and the Drill path are untouched.
  const mentions = app.match(/showMilestoneModal\s*\(/g) || [];
  assert.equal(mentions.length, 2, "one declaration and exactly one call site");
});

/* C3: Zen Review is endless and silent. */

test("#111 Zen Review is endless: no sprint-complete after more than max(2 x pool, 15)", () => {
  for (const pool of [3, 10]) {
    const store = storeWith(pool);
    const engine = new RecallEngine(store);
    engine.setHistory(true);
    let complete = 0;
    engine.addEventListener("sprint-complete", () => complete++);

    const bound = Math.max(2 * pool, 15);
    engine.beginRun(0);
    for (let i = 0; i < bound + 1; i++) {
      engine.next();
      assert.ok(engine.card, `pool ${pool}: Zen keeps dealing (deal ${i + 1})`);
    }
    assert.equal(engine.dealt, bound + 1, `pool ${pool}: Zen never stops on a limit`);
    assert.equal(complete, 0, `pool ${pool}: Zen never emits sprint-complete`);
  }
});

/* C4: a Drill sprint still opens the summary (the app no longer forces Review to Zen). */

test("#111 beginRun gates a sprint for every route; the Drill summary path is unchanged", () => {
  // The Review forcing is gone: the run shape now follows the stored run mode.
  assert.match(app, /const sprint = this\.store\.runMode === "sprint";/,
    "a sprint is gated regardless of route");
  assert.ok(!/runMode === "sprint" && !isReview/.test(app), "Review is no longer forced to Zen");
  // The Review branch returns before the summary call, so only a Drill sprint
  // reaches showMilestoneModal.
  const handler = sprintCompleteHandler();
  assert.match(handler, /SENSORY_FLASH[\s\S]*?return;[\s\S]*showMilestoneModal\(\)/,
    "the Review branch returns early; only Drill reaches the summary");
});

/* C5: Review banks exposure, writes no mastery/scored result. */

test("#111 a Review session increments exposure and writes no scored result", () => {
  const store = storeWith(3);
  const engine = new RecallEngine(store);
  engine.setHistory(true);
  const cards = store.currentDeck.cards;

  engine.beginRun(3);
  // Deal through the engine (the Review path), then apply what the app does on a
  // card's first reveal (#114). A dealt card may repeat, so count the distinct
  // first reveals rather than assuming one per deal.
  const revealed = new Set();
  for (let i = 0; i < 3; i++) {
    engine.next();
    if (engine.markRevealed(engine.card)) {
      store.recordSeen(engine.card);
      revealed.add(engine.card.id);
    }
  }
  assert.ok(revealed.size >= 1 && revealed.size <= 3, "exposure is written on first reveal");

  assert.equal(store.exposureOf(cards).seen, revealed.size, "exposureOf counts the reviewed cards");
  assert.equal(Object.keys(store.state.progress).length, 0, "no scored result is written");
  assert.equal(store.weight(cards[0]), 1, "weight (mastery) is unchanged");

  // Review's scored path is skipped at the route layer too.
  assert.match(routes, /#recordScored\(card, correct\) \{[\s\S]{0,120}?Routes\.SENSORY_FLASH\) return;/,
    "the route banks no scored result on Review");
});
