// #92: a newer deck's card values win, so updated content syncs to a device
// that already holds the card; an older deck still only fills missing values.
import { test } from "node:test";
import assert from "node:assert/strict";
import { Store, cardView, normalizeDeck } from "../js/state.js";

const FIELDS = [
  { id: "word", label: "Word", role: "writing", system: "plain", lang: "en", required: true },
  { id: "say", label: "Say", role: "meaning", system: "plain", lang: "en", required: true },
  { id: "sound", label: "Sound", role: "audio", system: "audio", lang: "", required: false }
];
const deck = (updated, cards) => ({
  format: 2,
  name: "Content",
  lang: "en",
  updated,
  fields: FIELDS,
  defaultPair: { prompt: ["word"], target: "say" },
  speechField: "say",
  cards
});
const card = (id, values, group = "G", unit = "U") => ({ id, group, unit, values });
const payload = (remote) => ({ schema: 3, customDecks: { d: remote } });

function storeWith(updated, cards) {
  const store = new Store();
  store.state.customDecks.d = { ...normalizeDeck(deck(updated, cards), "d"), updated };
  return store;
}
const cardOf = (store, id) => store.state.customDecks.d.cards.find((c) => c.id === id);

test("#92 a newer incoming deck replaces a shared card's changed value", () => {
  const store = storeWith(1000, [card("c1", { word: "cow", say: "cow" })]);
  store.mergeData(payload(deck(2000, [card("c1", { word: "🐄", say: "cow" })])));
  const c1 = cardOf(store, "c1");
  assert.equal(c1.values.word, "🐄", "the newer value wins");
  assert.equal(cardView(store.getDeck("d"), c1).prompt, "🐄");
});

test("#92 an older incoming deck does not overwrite but still fills a missing value", () => {
  const store = storeWith(2000, [card("c1", { word: "cow", say: "cow" })]);
  store.mergeData(payload(deck(1000, [card("c1", { word: "🐄", say: "cow", sound: "kids/sounds/c.m4a" })])));
  assert.equal(cardOf(store, "c1").values.word, "cow", "the older value must not overwrite");
  assert.equal(cardOf(store, "c1").values.sound, "kids/sounds/c.m4a", "a missing value is still filled");
});

test("#92 cards only the device has are kept and new cards are added", () => {
  const store = storeWith(1000, [
    card("c1", { word: "cow", say: "cow" }),
    card("local-only", { word: "zzz", say: "zed" })
  ]);
  store.mergeData(payload(deck(2000, [
    card("c1", { word: "🐄", say: "cow" }),
    card("incoming-only", { word: "mmm", say: "moo" })
  ])));
  assert.equal(store.state.customDecks.d.cards.length, 3);
  assert.equal(cardOf(store, "c1").values.word, "🐄");
  assert.equal(cardOf(store, "local-only").values.word, "zzz");
  assert.equal(cardOf(store, "incoming-only").values.word, "mmm");
});

test("#92 a value the incoming card omits is kept", () => {
  const store = storeWith(1000, [card("c1", { word: "cow", say: "cow", sound: "kids/sounds/c.m4a" })]);
  store.mergeData(payload(deck(2000, [card("c1", { word: "🐄", say: "cow" })])));
  const c1 = cardOf(store, "c1");
  assert.equal(c1.values.word, "🐄");
  assert.equal(c1.values.sound, "kids/sounds/c.m4a", "a value the newer card omits is not dropped");
});

test("#92 an explicit import of a newer deck replaces a value too", () => {
  const store = storeWith(1000, [card("c1", { word: "cow", say: "cow" })]);
  store.mergeData(payload(deck(2000, [card("c1", { word: "🐄", say: "cow" })])), { explicit: true });
  assert.equal(cardOf(store, "c1").values.word, "🐄");
});

test("#92 an equal updated does not overwrite (fill-missing only)", () => {
  const store = storeWith(1000, [card("c1", { word: "cow", say: "cow" })]);
  store.mergeData(payload(deck(1000, [card("c1", { word: "🐄", say: "cow", sound: "kids/sounds/c.m4a" })])));
  const c1 = cardOf(store, "c1");
  assert.equal(c1.values.word, "cow", "not strictly newer, so no overwrite");
  assert.equal(c1.values.sound, "kids/sounds/c.m4a", "a missing value is still filled");
});

test("#92 progress, exposure and prefs are unchanged", () => {
  const store = storeWith(1000, [card("c1", { word: "cow", say: "cow" })]);
  store.state.progress["d::c1"] = { w: 1, n: 2, c: 1, t: 5 };
  store.state.seen["d::c1"] = { n: 3, t: 5 };
  store.state.prefs.decks.d = { mode: "recall", units: ["G::U"] };
  store.mergeData({
    schema: 3,
    customDecks: { d: deck(2000, [card("c1", { word: "🐄", say: "cow" })]) },
    progress: {},
    seen: {},
    prefs: {}
  });
  assert.deepEqual(store.state.progress["d::c1"], { w: 1, n: 2, c: 1, t: 5 });
  assert.deepEqual(store.state.seen["d::c1"], { n: 3, t: 5 });
  assert.deepEqual(store.state.prefs.decks.d, { mode: "recall", units: ["G::U"] });
});

test("#92 a newer card's empty value does not wipe a stored value", () => {
  const store = storeWith(1000, [card("c1", { word: "cow", say: "cow", sound: "kids/sounds/c.m4a" })]);
  store.mergeData(payload(deck(2000, [card("c1", { word: "🐄", say: "cow", sound: "" })])));
  const c1 = cardOf(store, "c1");
  assert.equal(c1.values.word, "🐄");
  assert.equal(c1.values.sound, "kids/sounds/c.m4a", "an empty incoming value must not wipe the stored one");
});
