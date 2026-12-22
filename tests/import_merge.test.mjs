// #89: importing a deck over an existing same-id deck reconciles the field
// schema (an incoming superset is adopted) and never silently drops a value.
import { test } from "node:test";
import assert from "node:assert/strict";
import { Store, cardView, normalizeDeck } from "../js/state.js";

const FIELDS2 = [
  { id: "word", label: "Word", role: "writing", system: "plain", lang: "en", required: true },
  { id: "say", label: "Say", role: "meaning", system: "plain", lang: "en", required: true }
];
const FIELDS5 = [
  ...FIELDS2,
  { id: "hint", label: "Hint", role: "context", system: "plain", lang: "", required: false },
  { id: "picture", label: "Picture", role: "context", system: "image", lang: "", required: false },
  { id: "sound", label: "Sound", role: "audio", system: "audio", lang: "", required: false }
];

const deck = (fields, cards, extra = {}) => ({
  format: 2,
  name: "Merge Test",
  lang: "en",
  fields,
  defaultPair: { prompt: ["word"], target: "say" },
  speechField: "say",
  cards,
  ...extra
});
const payload = (id, remote) => ({ schema: 3, customDecks: { [id]: remote } });
const card = (id, values, group = "G", unit = "U") => ({ id, group, unit, values });

function storeWith(id, remote, seed = {}) {
  const store = new Store();
  store.state.customDecks[id] = { ...normalizeDeck(deck(remote.fields, remote.cards), id), updated: remote.updated ?? 1000, ...seed };
  return store;
}

test("#89 an incoming deck that declares additional fields adopts them and keeps their values", () => {
  const id = "kids";
  const store = storeWith(id, { fields: FIELDS2, cards: [card("c1", { word: "a", say: "ant" })] });

  // The newer deck declares three more fields and adds a card that uses them,
  // with no `updated` (criterion 3: do not rely on the timestamp alone).
  store.mergeData(payload(id, deck(FIELDS5, [
    card("c1", { word: "a", say: "ant" }),
    card("c2", { word: "m", say: "map", hint: "as in map", picture: "kids/images/map.png", sound: "kids/sounds/m.m4a" }, "P")
  ])));

  const stored = store.state.customDecks[id];
  assert.deepEqual(stored.fields.map((f) => f.id), ["word", "say", "hint", "picture", "sound"]);
  const c2 = stored.cards.find((c) => c.id === "c2");
  assert.equal(c2.values.picture, "kids/images/map.png");
  assert.equal(c2.values.sound, "kids/sounds/m.m4a");
  // At load, the new fields are represented, not stripped.
  const view = cardView(store.getDeck(id), c2);
  assert.equal(view.image, "kids/images/map.png");
  assert.equal(view.media, "kids/sounds/m.m4a");
});

test("#89 a stored card keeps its own value and gains one it lacked from its incoming twin", () => {
  const id = "kids";
  const store = storeWith(id, { fields: FIELDS5, cards: [card("c1", { word: "local-a", say: "ant" })] });

  store.mergeData(payload(id, deck(FIELDS5, [
    card("c1", { word: "remote-a", say: "ant", picture: "kids/images/ant.png" })
  ])));

  const c1 = store.state.customDecks[id].cards.find((c) => c.id === "c1");
  assert.equal(c1.values.word, "local-a", "a stored value is not overwritten");
  assert.equal(c1.values.picture, "kids/images/ant.png", "a missing value is filled from the incoming twin");
});

test("#89 an incoming value for a field only the local schema declares is preserved, not dropped", () => {
  const id = "kids";
  const store = storeWith(id, { fields: FIELDS5, cards: [card("c1", { word: "cat", say: "cat" })] });

  // The incoming deck declares fewer fields, but its card still carries a value
  // for the local-only `sound` field.
  const result = store.mergeData(payload(id, deck(FIELDS2, [
    card("c1", { word: "cat", say: "cat", sound: "kids/sounds/c.m4a" })
  ])));

  const c1 = store.state.customDecks[id].cards.find((c) => c.id === "c1");
  assert.equal(c1.values.sound, "kids/sounds/c.m4a", "the value must survive against the merged schema");
  assert.deepEqual(result.unrepresented, [], "a represented value must not be reported");
});

test("#89 an older deck's differing fields do not clobber local definitions or metadata", () => {
  const id = "kids";
  const oldWordField = { ...FIELDS2[0], label: "Old Word" };
  const store = storeWith(id, {
    fields: FIELDS5,
    cards: [card("c1", { word: "cat", say: "cat", sound: "kids/sounds/c.m4a" })],
    updated: 5000
  });
  store.state.customDecks[id].name = "Local Deck";

  store.mergeData(payload(id, deck([oldWordField, FIELDS2[1]], [card("c1", { word: "cat", say: "cat" })], { name: "Old Deck", updated: 1000 })));

  const stored = store.state.customDecks[id];
  assert.deepEqual(stored.fields.map((f) => f.id), ["word", "say", "hint", "picture", "sound"]);
  assert.equal(stored.fields[0].label, "Word", "the local field definition wins over the older one");
  assert.equal(stored.name, "Local Deck", "the older deck does not rename the local deck");
  assert.equal(stored.updated, 5000, "the older timestamp does not overwrite the newer one");
  assert.equal(stored.cards.find((c) => c.id === "c1").values.sound, "kids/sounds/c.m4a");
});

test("#89 a newer deck's edited field definitions and order win", () => {
  const id = "kids";
  const store = storeWith(id, { fields: FIELDS2, cards: [card("c1", { word: "a", say: "ant" })], updated: 1000 });
  const edited = [
    { ...FIELDS2[1], label: "Translation" }, // `say` edited
    { ...FIELDS2[0], label: "Term" } // `word` edited, order reversed
  ];
  store.mergeData(payload(id, deck(edited, [card("c1", { word: "a", say: "ant" })], { updated: 2000 })));

  const stored = store.state.customDecks[id];
  assert.deepEqual(stored.fields.map((f) => f.id), ["say", "word"], "the newer field order wins");
  assert.equal(stored.fields[0].label, "Translation");
  assert.equal(stored.fields[1].label, "Term");
  assert.equal(stored.updated, 2000);
});

test("#89 a missing or older updated still reconciles when the fields differ", () => {
  const id = "kids";
  for (const updated of [undefined, 1000]) {
    const store = storeWith(id, { fields: FIELDS2, cards: [], updated: 5000 });
    store.mergeData(payload(id, deck(FIELDS5, [], updated === undefined ? {} : { updated })));
    assert.deepEqual(
      store.state.customDecks[id].fields.map((f) => f.id),
      ["word", "say", "hint", "picture", "sound"],
      `reconcile with updated=${String(updated)}`
    );
  }
});

test("#89 cards are unioned by id, without duplicates", () => {
  const id = "kids";
  const store = storeWith(id, { fields: FIELDS2, cards: [card("c1", { word: "a", say: "ant" })] });
  store.mergeData(payload(id, deck(FIELDS5, [
    card("c1", { word: "a", say: "ant" }),
    card("c2", { word: "m", say: "map" }, "P")
  ])));
  const stored = store.state.customDecks[id];
  assert.equal(stored.cards.filter((c) => c.id === "c1").length, 1);
  assert.equal(stored.cards.length, 2);
});

test("#89 a value no merged field can represent is reported", () => {
  const id = "kids";
  const store = storeWith(id, { fields: FIELDS2, cards: [card("c1", { word: "a", say: "ant" })] });
  const result = store.mergeData(payload(id, deck(FIELDS5, [
    card("c2", { word: "m", say: "map", bonus: "cannot be represented" }, "P")
  ])));
  assert.deepEqual(result.unrepresented, ["bonus"]);
});

test("#89 an unrepresented field on a tombstoned deck is not reported", () => {
  const id = "kids";
  const store = storeWith(id, { fields: FIELDS2, cards: [], updated: 1000 });
  const result = store.mergeData({
    schema: 3,
    customDecks: { [id]: deck(FIELDS2, [card("c1", { word: "a", say: "ant", bonus: "x" })], { updated: 500 }) },
    deletedDecks: { [id]: 1000 }
  });
  assert.equal(store.state.customDecks[id], undefined, "the tombstone removes the deck");
  assert.deepEqual(result.unrepresented, [], "a removed deck's fields are not reported");
});

test("#89 a re-import of an identical deck changes nothing (idempotent)", () => {
  const id = "kids";
  const store = storeWith(id, { fields: FIELDS5, cards: [card("c1", { word: "a", say: "ant" })], updated: 5000 });
  const before = JSON.stringify(store.state.customDecks[id]);
  store.mergeData(payload(id, deck(FIELDS5, [card("c1", { word: "a", say: "ant" })], { updated: 5000 })));
  assert.equal(JSON.stringify(store.state.customDecks[id]), before, "an identical re-import is a no-op");
});

test("#89 a hostile __proto__ deck key does not pollute Object.prototype", () => {
  const store = new Store();
  store.mergeData({
    schema: 3,
    customDecks: {
      ["__proto__"]: deck(FIELDS2, [card("x", { word: "a", say: "b" })])
    }
  });
  assert.equal({}.fields, undefined);
  assert.equal(Object.prototype.name, undefined);
});

test("#89 progress, exposure and other decks are untouched", () => {
  const id = "kids";
  const store = storeWith(id, { fields: FIELDS2, cards: [card("c1", { word: "a", say: "ant" })] });
  store.state.progress["kids::c1"] = { w: 1, n: 1, c: 1, t: 5 };
  store.state.seen["kids::c1"] = { n: 3, t: 5 };
  store.state.customDecks["other"] = deck(FIELDS2, [card("z1", { word: "x", say: "y" })]);

  store.mergeData({
    schema: 3,
    customDecks: { [id]: deck(FIELDS5, [card("c2", { word: "m", say: "map" }, "P")]) },
    progress: { "kids::c2": { w: 2, n: 2, c: 2, t: 9 } },
    seen: { "kids::c2": { n: 1, t: 9 } }
  });

  assert.deepEqual(store.state.progress["kids::c1"], { w: 1, n: 1, c: 1, t: 5 });
  assert.deepEqual(store.state.seen["kids::c1"], { n: 3, t: 5 });
  assert.ok(store.state.customDecks["other"], "another deck is unchanged");
  assert.equal(store.state.customDecks["other"].fields.length, 2);
});
