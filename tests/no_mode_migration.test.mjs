// #112: the mode collapse needs no data migration. The practice route is
// in-memory only (`RouteController.activeRoute`); the per-deck `mode` key is the
// strictness setting and must not be repurposed; mastery, exposure, the token
// ledger, `seenToday` and `hasProgress` keep their keys and are unchanged. This
// file is the guard the epic asked for (specs/99-modes-and-runs.md §3, story E).
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { Store, normalizeDeck, unitKey } from "../js/state.js";
import { RecallEngine } from "../js/engine.js";
import { Routes, RouteController } from "../js/routes.js";
import { Modes } from "../js/normalizer.js";

const STORAGE_KEY = "reflex_v3";
const LEDGER_KEY = "reflex_token_ledger";
const ROUTE_IDS = new Set(Object.values(Routes));
const STRICTNESS = [Modes.STANDARD, Modes.RELAXED, Modes.STRICT];

/** Runs a body with a private in-memory localStorage so stores can be reloaded. */
function withMemoryStorage(fn) {
  const previous = globalThis.localStorage;
  const mem = new Map();
  globalThis.localStorage = {
    getItem: (k) => (mem.has(k) ? mem.get(k) : null),
    setItem: (k, v) => mem.set(k, String(v)),
    removeItem: (k) => mem.delete(k)
  };
  try {
    return fn(mem);
  } finally {
    if (previous === undefined) delete globalThis.localStorage;
    else globalThis.localStorage = previous;
  }
}

/** A word deck whose target is latin-diacritic, so "strict" is offered (#81). */
function wordDeck(n = 3) {
  return normalizeDeck(
    {
      format: 2,
      name: "D",
      fields: [
        { id: "cue", label: "Cue", role: "writing", system: "plain", required: true },
        { id: "fr", label: "Fr", role: "writing", system: "latin-diacritic", required: true }
      ],
      defaultPair: { prompt: ["cue"], target: "fr" },
      speechField: "cue",
      cards: Array.from({ length: n }, (_, i) => ({
        id: `c${i + 1}`,
        group: "G",
        unit: "U",
        values: { cue: `q${i + 1}`, fr: `a${i + 1}` }
      }))
    },
    "d"
  );
}

function storeWith(n = 3) {
  const store = new Store();
  const deck = wordDeck(n);
  store.builtIn = { d: deck };
  store.builtInOrder = ["d"];
  store.state.prefs.currentDeckId = "d";
  store.state.prefs.decks = { d: { mode: null, units: [unitKey(deck.cards[0])] } };
  return store;
}

/** Every key name and every string value anywhere in a parsed object. */
function collect(v, keys = [], values = []) {
  if (Array.isArray(v)) {
    for (const item of v) collect(item, keys, values);
  } else if (v && typeof v === "object") {
    for (const [k, val] of Object.entries(v)) {
      keys.push(k);
      collect(val, keys, values);
    }
  } else if (typeof v === "string") {
    values.push(v);
  }
  return { keys, values };
}

/* =========================================================================
   C1 — the practice route is in-memory only, never persisted
   ========================================================================= */

test("#112 C1 the practice route is in-memory only — no recall/cloze/audio value is stored", () => {
  withMemoryStorage(() => {
    const store = storeWith(3);
    store.setMode(Modes.RELAXED); // forces a save of the stored state

    // The route lives on the controller: constructing it with a Review route
    // and changing it in memory writes nothing to storage.
    const rc = new RouteController({
      defaultRoute: Routes.SENSORY_FLASH,
      store,
      queue: store.builtIn.d.cards
    });
    assert.equal(rc.activeRoute, Routes.SENSORY_FLASH, "the route lives on the controller");
    rc.activeRoute = Routes.VARIABLE_CLOZE; // an in-memory switch
    rc.cancelTimers();

    const parsed = JSON.parse(globalThis.localStorage.getItem(STORAGE_KEY));
    const { keys, values } = collect(parsed);

    for (const name of ["route", "activeRoute", "practiceMode", "practiceRoute"]) {
      assert.ok(!keys.includes(name), `no "${name}" key is persisted`);
    }
    for (const value of values) {
      assert.ok(!ROUTE_IDS.has(value), `no stored value is a practice route: ${value}`);
    }

    // The per-deck prefs keep only the strictness key and the unit selection.
    assert.deepEqual(Object.keys(parsed.prefs.decks.d).sort(), ["mode", "units"]);
    assert.equal(parsed.prefs.decks.d.mode, "relaxed", "the stored mode is a strictness value");
    assert.ok(STRICTNESS.includes(parsed.prefs.decks.d.mode));

    // Source guard: routes.js never persists, state.js never names the route.
    const routesSrc = readFileSync(new URL("../js/routes.js", import.meta.url), "utf8");
    const stateSrc = readFileSync(new URL("../js/state.js", import.meta.url), "utf8");
    assert.ok(!/localStorage/.test(routesSrc), "routes.js must not touch localStorage");
    assert.ok(!/\.save\s*\(/.test(routesSrc), "routes.js must not call Store.save()");
    assert.ok(!/activeRoute/.test(stateSrc), "state.js must never name the in-memory route");
  });
});

/* =========================================================================
   C2 — the strictness key survives two reloads unchanged
   ========================================================================= */

test("#112 C2 the stored strictness mode survives two reloads unchanged", () => {
  withMemoryStorage(() => {
    const store = storeWith(3);
    store.setMode(Modes.STRICT);

    assert.equal(
      JSON.parse(globalThis.localStorage.getItem(STORAGE_KEY)).prefs.decks.d.mode,
      "strict",
      "the strictness value is written under prefs.decks[id].mode"
    );

    const reload1 = new Store();
    assert.equal(reload1.state.prefs.decks.d.mode, "strict", "unchanged after reload 1");

    const reload2 = new Store();
    assert.equal(reload2.state.prefs.decks.d.mode, "strict", "unchanged after reload 2");
    assert.ok(STRICTNESS.includes(reload2.state.prefs.decks.d.mode), "still a strictness value");

    // The key still drives the effective strictness (it was not repurposed).
    reload2.builtIn = { d: wordDeck(3) };
    reload2.builtInOrder = ["d"];
    assert.equal(reload2.mode, Modes.STRICT, "the strictness key is still read as strictness");
  });
});

/* =========================================================================
   C3 — progress state preserved; seenToday stays local
   ========================================================================= */

test("#112 C3 mastery, exposure, the ledger and seenToday are preserved; seenToday stays local", () => {
  withMemoryStorage((mem) => {
    const store = storeWith(3);
    const card = { id: "c1", prompt: "q1", answer: "a1", answers: ["a1"] };

    store.record(card, true); // mastery + a token-ledger success
    store.recordSeen(card); // exposure
    store.recordSeenToday(card); // daily freshness (local-only)

    const before = JSON.parse(mem.get(STORAGE_KEY));
    const key = "d::c1";
    assert.equal(before.progress[key].w, 0.7, "mastery moved to 0.7");
    assert.equal(before.seen[key].n, 1, "exposure counted once");
    assert.equal(before.seenToday[key].n, 1, "seenToday counted once");
    assert.ok(mem.get(LEDGER_KEY)?.includes("a1"), "the token ledger logged the review");

    // Reload (the collapse): nothing is migrated away.
    const reloaded = new Store();
    const after = reloaded.state;
    assert.equal(after.progress[key].w, before.progress[key].w, "mastery preserved");
    assert.equal(after.seen[key].n, 1, "exposure preserved");
    assert.equal(after.seenToday[key].n, 1, "seenToday preserved locally");
    assert.equal(reloaded.hasProgress("d"), true, "hasProgress still true");
    assert.equal(reloaded.tokenLedger.getTokenStats("a1").reviews, 1, "the token ledger preserved");

    // The sync/import payload keeps schema 3 and still excludes seenToday.
    const payload = reloaded.exportData();
    assert.equal(payload.schema, 3, "the sync payload shape is unchanged");
    assert.ok(!("seenToday" in payload), "seenToday is excluded from the payload");
    assert.ok(!JSON.stringify(payload).includes("seenToday"), "seenToday never reaches the payload");
    assert.equal(payload.progress[key].w, before.progress[key].w, "the payload carries mastery");
    assert.equal(payload.seen[key].n, 1, "the payload carries exposure");
  });
});

/* =========================================================================
   C4 — an old payload loads under the two-mode model
   ========================================================================= */

test("#112 C4 an old payload loads under the two-mode model with nothing skipped or mis-graded", () => {
  withMemoryStorage(() => {
    const store = storeWith(3);
    const old = {
      app: "reflex",
      schema: 3,
      exported: "2026-12-01T00:00:00.000Z",
      customDecks: {},
      extraCards: {},
      deletedDecks: {},
      progress: { "d::c1": { w: 0.5, n: 2, c: 1, t: 1000 } },
      seen: { "d::c2": { n: 4, t: 1000 } },
      prefs: { currentDeckId: "d", decks: { d: { mode: "strict", units: ["G::U"] } }, run: { mode: "zen", size: 10 } }
    };

    store.mergeData(old, { adoptPrefs: true });
    assert.equal(store.state.prefs.decks.d.mode, "strict", "the old strictness key loads unchanged");
    assert.equal(store.mode, Modes.STRICT, "and is still the effective strictness");
    assert.equal(store.state.progress["d::c1"].w, 0.5, "old mastery loads");
    assert.equal(store.state.seen["d::c2"].n, 4, "old exposure loads");

    // The engine deals every card in the pool: none is skipped under two modes.
    const engine = new RecallEngine(store);
    engine.beginRun(0);
    const dealt = new Set();
    for (let i = 0; i < 60; i++) {
      engine.next();
      if (engine.card) dealt.add(engine.card._source?.id ?? engine.card.id);
    }
    assert.deepEqual([...dealt].sort(), ["c1", "c2", "c3"], "every card is dealt, none skipped");

    // A graded answer still advances and writes scored progress.
    const card = { id: "c1", prompt: "q1", answer: "a1", answers: ["a1"] };
    const rc = new RouteController({ defaultRoute: Routes.REFLEX, store, queue: [card] });
    rc.mountCard(card);
    rc.handleInput("a1");
    assert.equal(store.session.correct, 1, "the drilled card is graded");
    assert.ok(store.state.progress["d::c1"], "grading writes progress");
    rc.cancelTimers();
  });
});

/* =========================================================================
   C5 — the grading, ledger and card-skip regression
   ========================================================================= */

test("#112 C5 the grading, token-ledger and card-skip regressions stay green", () => {
  withMemoryStorage(() => {
    const store = storeWith(2);

    // A correct typed answer advances and banks mastery + a ledger success.
    const good = { id: "g", prompt: "q", answer: "wo3", answers: ["wo3"] };
    const rc = new RouteController({ defaultRoute: Routes.REFLEX, store, queue: [good] });
    rc.mountCard(good);
    rc.handleInput("wo3");
    assert.equal(store.session.correct, 1, "a match advances and banks a correct");
    assert.equal(store.state.progress["d::g"].w, 0.7, "mastery moved on a correct");
    assert.equal(store.tokenLedger.getTokenStats("wo3").reviews, 1, "the ledger logged the token");
    assert.equal(store.tokenLedger.getTokenStats("wo3").errors, 0, "a correct is not a ledger error");
    rc.cancelTimers();

    // A miss schedules a stumble and logs a ledger error.
    const bad = { id: "b", prompt: "q", answer: "bad", answers: ["bad"] };
    const rc2 = new RouteController({ defaultRoute: Routes.REFLEX, store, queue: [bad] });
    rc2.mountCard(bad);
    rc2.giveUp("test");
    assert.equal(store.tokenLedger.getTokenStats("bad").errors, 1, "a miss logs a ledger error");
    assert.ok(store.stumbleQueue.length >= 1, "a miss schedules a stumble");
    rc2.cancelTimers();

    // A card missing a value the active pair needs is never dealt.
    const skipDeck = wordDeck(1);
    skipDeck.cards.push({ id: "noTarget", group: "G", unit: "U", values: { cue: "x" } });
    const skipStore = new Store();
    skipStore.builtIn = { d: skipDeck };
    skipStore.builtInOrder = ["d"];
    skipStore.state.prefs.currentDeckId = "d";
    skipStore.state.prefs.decks = { d: { mode: null, units: [unitKey(skipDeck.cards[0])] } };
    const engine = new RecallEngine(skipStore);
    for (let i = 0; i < 30; i++) {
      assert.equal(engine.pick().id, "c1", "the card missing the target is skipped");
    }
  });
});
