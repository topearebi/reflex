// #91: an explicit Backup import wins over a prior delete tombstone; a sync
// pull keeps newest-wins and never resurrects a deck a peer deleted.
import { test } from "node:test";
import assert from "node:assert/strict";
import { Store, cardView } from "../js/state.js";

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

const deck = (fields, cards, updated = 1000) => ({
  format: 2,
  name: "Tomb Test",
  lang: "en",
  updated,
  fields,
  defaultPair: { prompt: ["word"], target: "say" },
  speechField: "say",
  cards
});
const card = (id, values) => ({ id, group: "G", unit: "U", values });
const payload = (customDecks, deletedDecks = {}) => ({ schema: 3, customDecks, deletedDecks });

test("#91 an explicit import survives a newer delete tombstone", () => {
  const store = new Store();
  store.state.deletedDecks.kids = 2000;
  store.mergeData(payload({ kids: deck(FIELDS2, [card("c1", { word: "a", say: "ant" })], 1000) }), { explicit: true });
  assert.ok(store.state.customDecks.kids, "the imported deck must not be swept");
  assert.equal(store.state.deletedDecks.kids, undefined, "the id's tombstone is cleared");
});

test("#91 a sync pull still removes a deck the tombstone deleted", () => {
  const store = new Store();
  store.state.customDecks.kids = deck(FIELDS2, [card("c1", { word: "a", say: "ant" })], 1000); // a live stored deck
  // A sync payload that omits the deck but carries a newer tombstone removes it.
  store.mergeData({ schema: 3, customDecks: {}, deletedDecks: { kids: 2000 } });
  assert.equal(store.state.customDecks.kids, undefined, "newest-wins still deletes on a sync");
  assert.equal(store.state.deletedDecks.kids, 2000, "the tombstone is recorded");
});

test("#91 an explicit import stays through a later sync pulling the same tombstone", () => {
  const store = new Store();
  store.state.deletedDecks.kids = 2000;
  store.mergeData(payload({ kids: deck(FIELDS2, [card("c1", { word: "a", say: "ant" })], 1000) }), { explicit: true });
  assert.ok(store.state.customDecks.kids);
  // The prior delete's tombstone comes back on the next pull; the imported deck
  // must survive it (the reason clearing the tombstone alone is not enough).
  store.mergeData({ schema: 3, customDecks: {}, deletedDecks: { kids: 2000 } });
  assert.ok(store.state.customDecks.kids, "the import must survive the old tombstone returning");
});

test("#91 a genuinely newer peer delete still removes the imported deck", () => {
  const store = new Store();
  store.state.deletedDecks.kids = 2000;
  store.mergeData(payload({ kids: deck(FIELDS2, [card("c1", { word: "a", say: "ant" })], 1000) }), { explicit: true });
  const later = (store.state.customDecks.kids.updated || 0) + 5000;
  store.mergeData({ schema: 3, customDecks: {}, deletedDecks: { kids: later } });
  assert.equal(store.state.customDecks.kids, undefined, "a newer delete still wins");
});

test("#91 an entry that is not merged does not lose its tombstone", () => {
  const store = new Store();
  store.state.deletedDecks.kids = 2000;
  // No `cards` array: the merge loop skips it, so its tombstone must stay.
  store.mergeData({ schema: 3, customDecks: { kids: { name: "no cards" } } }, { explicit: true });
  assert.equal(store.state.deletedDecks.kids, 2000);
  assert.equal(store.state.customDecks.kids, undefined);
});

test("#91 a malformed customDecks payload does not wipe tombstones", () => {
  const store = new Store();
  store.state.deletedDecks.kids = 2000;
  store.mergeData({ schema: 3, customDecks: "abc" }, { explicit: true });
  assert.equal(store.state.deletedDecks.kids, 2000);
});

test("#91 an explicit import clears only the ids it names", () => {
  const store = new Store();
  store.state.deletedDecks.a = 2000;
  store.state.deletedDecks.b = 2000;
  store.mergeData(payload({ a: deck(FIELDS2, [card("c1", { word: "a", say: "ant" })], 1000) }), { explicit: true });
  assert.ok(store.state.customDecks.a);
  assert.equal(store.state.deletedDecks.a, undefined);
  assert.equal(store.state.deletedDecks.b, 2000, "an unrelated tombstone is untouched");
});

test("#91 an explicit import of a payload that also carries the tombstone keeps the deck", () => {
  const store = new Store();
  store.mergeData(
    payload({ kids: deck(FIELDS2, [card("c1", { word: "a", say: "ant" })], 1000) }, { kids: 3000 }),
    { explicit: true }
  );
  assert.ok(store.state.customDecks.kids, "the deck the import names wins over its own tombstone");
});

test("#91 an explicit import keeps the deck's fields and media", () => {
  const store = new Store();
  store.state.deletedDecks.kids = 9000;
  store.mergeData(
    payload({ kids: deck(FIELDS5, [
      card("c2", { word: "m", say: "map", picture: "kids/images/map.png", sound: "kids/sounds/m.m4a" })
    ], 1000) }),
    { explicit: true }
  );
  const stored = store.state.customDecks.kids;
  assert.deepEqual(stored.fields.map((f) => f.id), ["word", "say", "hint", "picture", "sound"]);
  const view = cardView(store.getDeck("kids"), stored.cards.find((c) => c.id === "c2"));
  assert.equal(view.image, "kids/images/map.png");
  assert.equal(view.media, "kids/sounds/m.m4a");
});

test("#91 an explicit import with no tombstone is unchanged", () => {
  const store = new Store();
  store.mergeData(payload({ kids: deck(FIELDS2, [card("c1", { word: "a", say: "ant" })], 1000) }), { explicit: true });
  assert.ok(store.state.customDecks.kids);
});
