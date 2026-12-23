// #112: the mode collapse needs no data migration. The practice route is
// in-memory only (`RouteController.activeRoute`); the per-deck `mode` key is the
// strictness setting and must not be repurposed; mastery, exposure, the token
// ledger, `seenToday` and `hasProgress` keep their keys and are unchanged. This
// file is the guard the epic asked for (specs/99-modes-and-runs.md §3, story E).
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { Store, normalizeDeck, cardView, unitKey } from "../js/state.js";
import { RecallEngine } from "../js/engine.js";
import { Routes, RouteController } from "../js/routes.js";
import { Modes } from "../js/normalizer.js";

const STORAGE_KEY = "reflex_v3";
const LEDGER_KEY = "reflex_token_ledger";
const ROUTE_IDS = new Set(Object.values(Routes));
// The retired mode ids the criterion names; none may be persisted either.
const RETIRED_MODES = new Set(["recall", "cloze", "audio"]);
const STRICTNESS = [Modes.STANDARD, Modes.RELAXED, Modes.STRICT];

/** Runs a body with a private in-memory localStorage so stores can be reloaded. */
async function withMemoryStorage(fn) {
  const previous = globalThis.localStorage;
  const mem = new Map();
  globalThis.localStorage = {
    getItem: (k) => (mem.has(k) ? mem.get(k) : null),
    setItem: (k, v) => mem.set(k, String(v)),
    removeItem: (k) => mem.delete(k)
  };
  try {
    return await fn(mem);
  } finally {
    if (previous === undefined) delete globalThis.localStorage;
    else globalThis.localStorage = previous;
  }
}

/** A pinyin deck, so all three strictness values are offered (#81). */
function rawDeck(cards, id = "d") {
  return normalizeDeck(
    {
      format: 2,
      name: "D",
      fields: [
        { id: "cue", label: "Cue", role: "writing", system: "plain", required: true },
        { id: "py", label: "Py", role: "writing", system: "pinyin", required: true }
      ],
      defaultPair: { prompt: ["cue"], target: "py" },
      speechField: "cue",
      cards
    },
    id
  );
}

function wordDeck(n = 3) {
  return rawDeck(
    Array.from({ length: n }, (_, i) => ({
      id: `c${i + 1}`,
      group: "G",
      unit: "U",
      values: { cue: `q${i + 1}`, py: `a${i + 1}` }
    }))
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

test("#112 C1 the practice route is in-memory only — no recall/cloze/audio value is stored", async () => {
  await withMemoryStorage(async (mem) => {
    const store = storeWith(3);
    const card = { id: "c1", prompt: "q1", answer: "a1", answers: ["a1"] };

    // A Drill session through the controller's public API.
    const rc = new RouteController({ defaultRoute: Routes.REFLEX, store, queue: [card] });
    rc.mountCard(card);
    rc.handleInput("a1"); // a match advances and banks a result
    rc.cancelTimers();

    // A Review session: switching onto the route and revealing writes nothing.
    await rc.switchRoute(Routes.SENSORY_FLASH);
    rc.mountCard(card);
    rc.handlePacingTimeout();
    rc.cancelTimers();

    // The route lives on the controller (in memory).
    assert.equal(rc.activeRoute, Routes.SENSORY_FLASH, "the route lives on the controller");

    // Scan every localStorage key and value: no route and no retired mode.
    const keys = [];
    const values = [];
    for (const [k, v] of mem.entries()) {
      keys.push(k);
      let parsed;
      try {
        parsed = JSON.parse(v);
      } catch {
        // The token ledger is JSONL (one JSON object per line).
        for (const line of v.split("\n")) {
          try {
            collect(JSON.parse(line), keys, values);
          } catch {
            values.push(line);
          }
        }
        continue;
      }
      collect(parsed, keys, values);
    }
    for (const name of ["route", "activeRoute", "practiceMode", "practiceRoute"]) {
      assert.ok(!keys.includes(name), `no "${name}" key is persisted`);
    }
    for (const value of values) {
      assert.ok(!ROUTE_IDS.has(value), `no stored value is a practice route: ${value}`);
      assert.ok(!RETIRED_MODES.has(value), `no stored value is a retired mode: ${value}`);
    }

    // The per-deck prefs keep only a strictness `mode` and the unit selection —
    // never a route. (#104 may add its own new key; the guard does not pin the
    // exact key set, only that `mode` is not repurposed.)
    const prefs = JSON.parse(mem.get(STORAGE_KEY)).prefs.decks.d;
    assert.ok(!("route" in prefs) && !("mode" in prefs && ROUTE_IDS.has(prefs.mode)), "mode is not a route");
    assert.ok(prefs.mode == null || STRICTNESS.includes(prefs.mode), "mode is a strictness value");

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

test("#112 C2 each stored strictness value survives two reloads, including a later save", async () => {
  await withMemoryStorage(() => {
    for (const mode of STRICTNESS) {
      const store = storeWith(3);
      store.setMode(mode);
      assert.equal(
        JSON.parse(globalThis.localStorage.getItem(STORAGE_KEY)).prefs.decks.d.mode,
        mode,
        `the ${mode} value is written under prefs.decks[id].mode`
      );

      const reload1 = new Store();
      assert.equal(reload1.state.prefs.decks.d.mode, mode, `${mode}: unchanged after reload 1`);

      // A later session save must not clobber the strictness key.
      reload1.builtIn = { d: wordDeck(3) };
      reload1.builtInOrder = ["d"];
      reload1.recordSeen({ id: "c1" });
      assert.equal(reload1.mode, mode, `${mode}: still the effective strictness`);

      const reload2 = new Store();
      assert.equal(reload2.state.prefs.decks.d.mode, mode, `${mode}: unchanged after reload 2`);
      assert.ok(STRICTNESS.includes(reload2.state.prefs.decks.d.mode), "still a strictness value");
    }
  });
});

/* =========================================================================
   C3 — progress state preserved; seenToday stays local
   ========================================================================= */

test("#112 C3 mastery, exposure, the ledger and seenToday are preserved; seenToday stays local", async () => {
  await withMemoryStorage((mem) => {
    const store = storeWith(3);
    const card = { id: "c1", prompt: "q1", answer: "a1", answers: ["a1"] };

    store.record(card, true); // mastery + a token-ledger success
    store.recordSeen(card); // exposure
    store.recordSeenToday(card); // daily freshness (local-only)

    const before = JSON.parse(mem.get(STORAGE_KEY));
    const key = "d::c1";
    assert.equal(before.progress[key].w, 0.7, "mastery moved to 0.7");
    assert.ok(mem.get(LEDGER_KEY)?.includes("a1"), "the token ledger logged the review");

    // Reload (the collapse): nothing is migrated away, and every record is exact.
    const reloaded = new Store();
    reloaded.builtIn = { d: wordDeck(3) };
    reloaded.builtInOrder = ["d"];
    assert.deepEqual(reloaded.state.progress[key], before.progress[key], "mastery record preserved");
    assert.deepEqual(reloaded.state.seen[key], before.seen[key], "exposure record preserved");
    assert.deepEqual(reloaded.state.seenToday[key], before.seenToday[key], "seenToday record preserved");
    assert.equal(reloaded.hasProgress("d"), true, "hasProgress still true");
    assert.equal(reloaded.tokenLedger.getTokenStats("a1").reviews, 1, "the token ledger preserved");

    // An incoming payload never brings seenToday in, and never clobbers the local one.
    reloaded.mergeData({
      schema: 3,
      seenToday: { "d::c1": { d: "1999-01-01", n: 99 }, "d::c2": { d: "1999-01-01", n: 5 } }
    });
    assert.deepEqual(reloaded.state.seenToday[key], before.seenToday[key], "an import cannot clobber local seenToday");
    assert.equal(reloaded.state.seenToday["d::c2"], undefined, "an import cannot add a seenToday key either");

    // The sync/import payload keeps schema 3 and still excludes seenToday.
    const payload = reloaded.exportData();
    assert.equal(payload.schema, 3, "the sync payload shape is unchanged");
    assert.ok(!("seenToday" in payload), "seenToday is excluded from the payload");
    assert.ok(!JSON.stringify(payload).includes("seenToday"), "seenToday never reaches the payload");
    assert.deepEqual(payload.progress[key], before.progress[key], "the payload carries mastery");
    assert.deepEqual(payload.seen[key], before.seen[key], "the payload carries exposure");
  });
});

/* =========================================================================
   C4 — an old payload loads under the two-mode model
   ========================================================================= */

test("#112 C4 an old payload loads under the two-mode model with nothing skipped or mis-graded", async () => {
  await withMemoryStorage((mem) => {
    const old = {
      app: "reflex",
      version: 3,
      schema: 3,
      exported: "2026-12-01T00:00:00.000Z",
      customDecks: {},
      extraCards: {},
      deletedDecks: {},
      progress: { "d::c1": { w: 0.5, n: 2, c: 1, t: 1000 } },
      seen: { "d::c2": { n: 4, t: 1000 } },
      prefs: { currentDeckId: "d", decks: { d: { mode: "strict", units: ["G::U"] } }, run: { mode: "zen", size: 10 } }
    };
    // A pre-collapse blob with no `prefs.review` and no `seenToday`.
    mem.set(STORAGE_KEY, JSON.stringify(old));

    // Cold-load it directly (no mergeData).
    const store = new Store();
    store.builtIn = { d: wordDeck(3) };
    store.builtInOrder = ["d"];
    assert.equal(store.state.prefs.decks.d.mode, "strict", "the old strictness key loads unchanged");
    assert.deepEqual(store.state.progress["d::c1"], { w: 0.5, n: 2, c: 1, t: 1000 }, "old mastery loads");
    assert.deepEqual(store.state.seen["d::c2"], { n: 4, t: 1000 }, "old exposure loads");

    // The engine deals every card in the pool: none is skipped under two modes.
    const engine = new RecallEngine(store);
    engine.beginRun(0);
    // Deterministic: the pool itself holds every card.
    assert.deepEqual(store.pool().map((c) => c.id).sort(), ["c1", "c2", "c3"], "the pool holds every card");
    const dealt = new Set();
    for (let i = 0; i < 60; i++) {
      engine.next();
      if (engine.card) dealt.add(engine.card._source?.id ?? engine.card.id);
    }
    assert.deepEqual([...dealt].sort(), ["c1", "c2", "c3"], "every card is dealt, none skipped");

    // Drill grading writes real progress: the record's attempts/correct advance.
    const deck = store.getDeck("d");
    const view = cardView(deck, deck.cards.find((c) => c.id === "c1"));
    const rc = new RouteController({ defaultRoute: Routes.REFLEX, store, queue: [view] });
    rc.mountCard(view);
    // A toneless answer is rejected under the cold-loaded strictness: no progress.
    rc.handleInput(view.answer.replace(/\d+/g, ""));
    assert.equal(store.state.progress["d::c1"].n, 2, "a toneless answer is rejected under the loaded strictness");
    rc.handleInput(view.answer);
    assert.equal(store.session.correct, 1, "the drilled card is graded");
    assert.deepEqual(
      { n: store.state.progress["d::c1"].n, c: store.state.progress["d::c1"].c },
      { n: 3, c: 2 },
      "a correct advances attempts and correct — not a tautology"
    );
    rc.cancelTimers();

    // The second mode (Review) loads the same old payload without mis-grading:
    // it banks no scored result.
    const review = new RouteController({ defaultRoute: Routes.SENSORY_FLASH, store, queue: [view] });
    const attemptsBefore = store.session.attempts;
    review.mountCard(view);
    review.handlePacingTimeout();
    assert.equal(store.session.attempts, attemptsBefore, "Review banks no scored attempt");
    review.cancelTimers();
  });
});

/* =========================================================================
   C5 — the grading, ledger and card-skip regression
   ========================================================================= */

test("#112 C5 the grading, token-ledger and card-skip regressions stay green", async () => {
  await withMemoryStorage(() => {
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

    // A wrong typed answer must not advance or bank anything.
    const bad = { id: "b", prompt: "q", answer: "bad", answers: ["bad"] };
    const rc2 = new RouteController({ defaultRoute: Routes.REFLEX, store, queue: [bad] });
    rc2.mountCard(bad);
    rc2.handleInput("wrong");
    assert.equal(store.session.correct, 1, "a wrong answer does not bank a correct");
    assert.equal(store.state.progress["d::b"], undefined, "a wrong answer writes no progress");

    // Giving up records a scored miss: a ledger error and a scheduled stumble.
    rc2.giveUp("test");
    assert.equal(store.tokenLedger.getTokenStats("bad").errors, 1, "a miss logs a ledger error");
    assert.ok(store.stumbleQueue.length >= 1, "a miss schedules a stumble");
    assert.equal(store.session.correct, 1, "the miss did not inflate the correct count");
    assert.deepEqual(
      { n: store.state.progress["d::b"].n, c: store.state.progress["d::b"].c },
      { n: 1, c: 0 },
      "a miss records an attempt with no correct credit"
    );
    rc2.cancelTimers();

    // A card missing a value the active pair needs is never dealt, even when it
    // is normalised alongside the others.
    const skipDeck = rawDeck([
      { id: "c1", group: "G", unit: "U", values: { cue: "q1", py: "a1" } },
      { id: "noTarget", group: "G", unit: "U", values: { cue: "x" } }
    ]);
    assert.equal(skipDeck.cards.length, 2, "both cards normalised");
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
