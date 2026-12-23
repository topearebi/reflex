import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { Store } from "../js/state.js";
import { RecallEngine } from "../js/engine.js";
import { Routes, ROUTE_LABELS, MODES, modeForRoute, routesForDeck, ROUTE_BLURBS } from "../js/routes.js";

// #108: two modes (Drill, Review) collapsed from the three; Zen/Sprint runs with
// a chosen sprint size, and a day-scoped freshness count that deals a card less
// as it repeats (kept by #54, exercised below).

const read = (p) => readFileSync(new URL("../" + p, import.meta.url), "utf8");
const app = read("js/app.js");
const html = read("index.html");

test("#108 the practice surface offers two modes: Drill and Review", () => {
  assert.deepEqual(MODES.map((m) => m.label), ["Drill", "Review"]);
  assert.deepEqual(MODES.map((m) => m.id), ["drill", "review"]);
  // All four typed routes read "Drill"; the audio exposure route reads "Review".
  assert.equal(ROUTE_LABELS[Routes.REFLEX], "Drill");
  assert.equal(ROUTE_LABELS[Routes.STRICT_PRODUCTION], "Drill");
  assert.equal(ROUTE_LABELS[Routes.CONTEXT_CLOZE], "Drill");
  assert.equal(ROUTE_LABELS[Routes.VARIABLE_CLOZE], "Drill");
  assert.equal(ROUTE_LABELS[Routes.SENSORY_FLASH], "Review");
  // Drill folds the four typed routes; Review is the single exposure route.
  assert.deepEqual(MODES[0].routes, [Routes.REFLEX, Routes.STRICT_PRODUCTION, Routes.CONTEXT_CLOZE, Routes.VARIABLE_CLOZE]);
  assert.deepEqual(MODES[1].routes, [Routes.SENSORY_FLASH]);
  assert.equal(MODES[0].tag, "scored", "Drill banks progress");
  assert.equal(MODES[1].tag, "exposure", "Review is exposure");
});

test("#108 modeForRoute folds the four Drill routes to drill and audio to review", () => {
  for (const route of [Routes.REFLEX, Routes.STRICT_PRODUCTION, Routes.CONTEXT_CLOZE, Routes.VARIABLE_CLOZE]) {
    assert.equal(modeForRoute(route).id, "drill", `${route} must fold to Drill`);
  }
  assert.equal(modeForRoute(Routes.SENSORY_FLASH).id, "review");
});

test("#108 no user-facing 'Recall', 'Cloze' or 'Audio Flashcards' remains", () => {
  // No quoted user-facing string carries the retired names, in the JS or the
  // HTML (internal identifiers such as RecallEngine or generateCloze are not
  // user-facing and are left alone).
  for (const token of ["Recall", "Cloze", "Audio Flashcards"]) {
    const quoted = new RegExp(`["'\`]${token}["'\`]`);
    assert.ok(!quoted.test(app), `js/app.js must not show "${token}"`);
    assert.ok(!html.includes(token), `index.html must not show "${token}"`);
    assert.ok(!ROUTE_BLURBS[Routes.SENSORY_FLASH].text.includes(token));
  }
  // The rendered tag copy and the two mode blurbs are the new vocabulary.
  assert.equal(MODES[1].tag, "exposure");
});

test("#108 the six built-in decks run under both modes (mode x shape dry-run)", () => {
  // Test Matrix 1: every built-in deck offers Drill (always) and Review (audio),
  // and every available route folds to one of the two modes. Completes on #109.
  const ids = ["zh-hsk1", "zh-radicals", "fr-top500", "fr-verbs", "bilingual-cloze", "yo-core"];
  for (const id of ids) {
    const deck = JSON.parse(read(`data/${id}.json`));
    const routes = routesForDeck(deck);
    const byValue = new Map(routes.map((r) => [r.value, r]));
    assert.equal(byValue.get(Routes.REFLEX)?.available, true, `${id} must offer Drill`);
    assert.equal(byValue.get(Routes.SENSORY_FLASH)?.available, true, `${id} must offer Review`);
    for (const r of routes.filter((x) => x.available)) {
      assert.ok(["drill", "review"].includes(modeForRoute(r.value).id), `${id}: ${r.value} must fold to a mode`);
    }
  }
});

test("#54 no user-facing 'Speed Sprint' / 'Native Typing' / 'Grammar Gym' remains", () => {
  for (const token of ["Speed Sprint", "Native Typing", "Grammar Gym", "Sentence Cloze"]) {
    assert.ok(!app.includes(token), `app.js must not show "${token}"`);
    assert.ok(!html.includes(token), `index.html must not show "${token}"`);
  }
});

test("#54 Zen never interrupts; a gated sprint shows the summary (#36)", () => {
  assert.ok(!app.includes("% 15"), "the every-15-correct modal must be gone");
  assert.match(app, /addEventListener\("sprint-complete"/, "the sprint end must show the summary");
  assert.match(html, /Zen · endless/);
  assert.match(html, /id="sprintSize"/, "the sprint size control must exist");
});

test("#54 the run shape is remembered", () => {
  const store = new Store();
  assert.equal(store.runMode, "zen", "runs are endless by default");
  assert.equal(store.sprintSize, 10);
  store.setRun("sprint", 20);
  assert.equal(store.runMode, "sprint");
  assert.equal(store.sprintSize, 20);
  store.setRun("zen", 20);
  assert.equal(store.runMode, "zen");
});

test("#54 daily freshness falls as a card repeats today and resets on a new day", () => {
  const store = new Store();
  const card = { id: "c1" };
  const today = new Date(2026, 11, 21, 12, 0, 0).getTime();
  const tomorrow = new Date(2026, 11, 22, 12, 0, 0).getTime();
  assert.equal(store.todayFreshness(card, "d1", today), 1, "unseen today is full weight");
  store.recordSeenToday(card, "d1", today);
  store.recordSeenToday(card, "d1", today);
  assert.equal(store.todaySeen(card, "d1", today), 2);
  assert.equal(store.todayFreshness(card, "d1", today), 1 / 3, "weight falls as it repeats");
  assert.equal(store.todayFreshness(card, "d1", tomorrow), 1, "a new day resets it");
});

test("#54 a gated sprint deals exactly N cards, then completes once", () => {
  const store = new Store();
  const deck = {
    id: "d", name: "D",
    fields: [
      { id: "term", label: "Term", role: "writing", system: "plain", lang: "", required: true },
      { id: "meaning", label: "Meaning", role: "meaning", system: "plain", lang: "", required: true }
    ],
    defaultPair: { prompt: ["term"], target: "meaning" }, speechField: "term",
    cards: [
      { id: "c1", group: "G", unit: "U", values: { term: "a", meaning: "1" } },
      { id: "c2", group: "G", unit: "U", values: { term: "b", meaning: "2" } },
      { id: "c3", group: "G", unit: "U", values: { term: "c", meaning: "3" } }
    ]
  };
  store.builtIn = { d: deck };
  store.builtInOrder = ["d"];
  store.state.prefs.currentDeckId = "d";
  store.state.prefs.decks = { d: { mode: null, units: ["G::U"] } };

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
