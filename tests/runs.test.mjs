import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { Store } from "../js/state.js";
import { RecallEngine } from "../js/engine.js";

// #110: the run axis (Zen/Sprint + a chosen size) under the two-mode model.
// Zen is endless and silent; a gated Drill sprint deals exactly N and is the
// only run that is celebrated. Built by #54; this card confirms and guards it.

const read = (p) => readFileSync(new URL("../" + p, import.meta.url), "utf8");
const app = read("js/app.js");
const html = read("index.html");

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

test("#110 a gated Drill sprint deals exactly N cards, then completes once", () => {
  const store = storeWith(3);
  const engine = new RecallEngine(store);
  let complete = 0;
  engine.addEventListener("sprint-complete", () => complete++);

  engine.beginRun(2);
  engine.next();
  assert.ok(engine.card, "deal 1");
  engine.next();
  assert.ok(engine.card, "deal 2");
  engine.next();
  assert.equal(engine.card, null, "no third deal");
  assert.equal(complete, 1, "sprint-complete fires once");
  assert.equal(engine.dealt, 2);

  // Once complete, further deals must not emit again.
  engine.next();
  engine.next();
  assert.equal(complete, 1, "sprint-complete fires only once");
  assert.equal(engine.card, null);
});

test("#110 Zen is endless: no sprint-complete after more than max(2 x pool, 15) cards", () => {
  // pool 3 (the 15 floor governs) and pool 10 (2 x pool governs).
  for (const pool of [3, 10]) {
    const store = storeWith(pool);
    const engine = new RecallEngine(store);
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

test("#110 a second gated sprint on the same engine completes again", () => {
  const store = storeWith(3);
  const engine = new RecallEngine(store);
  let complete = 0;
  engine.addEventListener("sprint-complete", () => complete++);

  engine.beginRun(2);
  engine.next();
  engine.next();
  engine.next();
  assert.equal(complete, 1, "the first sprint completes once");

  // beginRun must reset the completion flag so a later sprint still celebrates.
  engine.beginRun(2);
  engine.next();
  engine.next();
  engine.next();
  assert.equal(complete, 2, "each gated run completes once");
});

test("#110 the run shape defaults to Zen, size 10, and persists (including All)", () => {
  // A localStorage shim so a second Store reads what the first saved.
  const previous = globalThis.localStorage;
  const mem = new Map();
  globalThis.localStorage = {
    getItem: (k) => (mem.has(k) ? mem.get(k) : null),
    setItem: (k, v) => mem.set(k, String(v)),
    removeItem: (k) => mem.delete(k)
  };
  try {
    const store = new Store();
    assert.equal(store.runMode, "zen", "runs are endless by default");
    assert.equal(store.sprintSize, 10, "the default sprint size is 10");

    store.setRun("sprint", 20);
    assert.equal(store.runMode, "sprint");
    assert.equal(store.sprintSize, 20);
    let reloaded = new Store();
    assert.equal(reloaded.runMode, "sprint", "the chosen run persists");
    assert.equal(reloaded.sprintSize, 20, "the chosen size persists");

    // All is size 0; it must persist as 0, not fall back to the default 10.
    store.setRun("sprint", 0);
    assert.equal(store.sprintSize, 0);
    reloaded = new Store();
    assert.equal(reloaded.sprintSize, 0, "All (0) persists");

    // Returning to Zen persists too.
    store.setRun("zen", 0);
    reloaded = new Store();
    assert.equal(reloaded.runMode, "zen", "Zen persists");
    assert.equal(reloaded.sprintSize, 0);
  } finally {
    if (previous === undefined) delete globalThis.localStorage;
    else globalThis.localStorage = previous;
  }
});

test("#110 the summary opens only on sprint-complete — never every-N", () => {
  assert.ok(!/%\s*15\b/.test(app), "the every-15-correct trigger must be gone");

  // showMilestoneModal has exactly two mentions: its declaration and one call.
  const mentions = app.match(/showMilestoneModal\s*\(/g) || [];
  assert.equal(mentions.length, 2, "one declaration and exactly one call site");

  // That one call sits inside the sprint-complete listener.
  const start = app.indexOf('addEventListener("sprint-complete"');
  assert.ok(start > -1, "the sprint-complete listener exists");
  const end = app.indexOf("});", start);
  assert.ok(end > -1, "the sprint-complete listener closes");
  const handler = app.slice(start, end);
  assert.match(handler, /showMilestoneModal\(\)/, "sprint-complete opens the summary");
});

test("#110 the practice surface carries the Zen/Sprint control and the four sizes", () => {
  assert.match(html, /id="runZen"[^>]*>Zen · endless</, "Zen control");
  assert.match(html, /id="runSprint"[^>]*>Sprint</, "Sprint control");

  // Scope the option checks to the sprint size select.
  const open = html.indexOf('id="sprintSize"');
  assert.ok(open > -1, "the sprint size select exists");
  const end = html.indexOf("</select>", open);
  assert.ok(end > -1, "the sprint size select closes");
  const block = html.slice(open, end);
  for (const size of ["10", "20", "50", "0"]) {
    assert.match(block, new RegExp(`<option value="${size}"`), `size option ${size}`);
  }
  assert.match(block, /value="0"[^>]*>All</, 'the "0" option is labelled All');
});
