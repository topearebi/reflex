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
});

test("#110 Zen is endless: no sprint-complete after more than max(2 x pool, 15) cards", () => {
  const pool = 3;
  const store = storeWith(pool);
  const engine = new RecallEngine(store);
  let complete = 0;
  engine.addEventListener("sprint-complete", () => complete++);

  const bound = Math.max(2 * pool, 15);
  engine.beginRun(0);
  for (let i = 0; i < bound + 1; i++) {
    engine.next();
    assert.ok(engine.card, `Zen keeps dealing (deal ${i + 1})`);
  }
  assert.equal(engine.dealt, bound + 1, "Zen never stops on a limit");
  assert.equal(complete, 0, "Zen never emits sprint-complete");
});

test("#110 the run shape defaults to Zen, size 10, and persists as a preference", () => {
  // A localStorage shim so the second Store reads what the first saved.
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

    const reloaded = new Store();
    assert.equal(reloaded.runMode, "sprint", "the chosen run persists");
    assert.equal(reloaded.sprintSize, 20, "the chosen size persists");
  } finally {
    if (previous === undefined) delete globalThis.localStorage;
    else globalThis.localStorage = previous;
  }
});

test("#110 the summary opens only on sprint-complete — never every-N", () => {
  assert.ok(!app.includes("% 15"), "the every-15-correct modal must be gone");
  assert.match(app, /addEventListener\("sprint-complete"/, "the sprint end shows the summary");
  assert.match(app, /showMilestoneModal\(\)/, "sprint-complete opens the summary sheet");
});

test("#110 the app maps All to the pool once and caps a size larger than the pool", () => {
  // The engine itself has no pool cap; app.beginRun() applies it (#110/D):
  // a size of 0 (All) becomes the pool, and Math.min caps a larger size.
  assert.match(app, /Math\.min\(size, pool \|\| size\)/, "a size larger than the pool deals the pool once");
  assert.match(app, /:\s*pool\)\s*:\s*0;/, "All (size 0) deals the whole pool once; Zen passes 0");
});

test("#110 the practice surface carries the Zen/Sprint control and the four sizes", () => {
  assert.match(html, /id="runZen"[^>]*>Zen · endless</, "Zen control");
  assert.match(html, /id="runSprint"[^>]*>Sprint</, "Sprint control");
  assert.match(html, /id="sprintSize"/, "size select");
  for (const size of ["10", "20", "50", "0"]) {
    assert.match(html, new RegExp(`<option value="${size}"`), `size option ${size}`);
  }
});
