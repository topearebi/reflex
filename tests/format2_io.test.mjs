// Slice 3 (#42): format-2 editor storage, TSV header import, export/backup/sync.
import { test } from "node:test";
import assert from "node:assert/strict";
import { Store, normalizeDeck, deckForExport } from "../js/state.js";
import { parseDeckTSV, parseTSV } from "../js/importer.js";
import { GitHubSync } from "../js/github-sync.js";

const TWO_FIELD_DECK = {
  name: "Two",
  fields: [
    { id: "term", label: "Term", role: "writing", system: "plain", lang: "" },
    { id: "meaning", label: "Meaning", role: "meaning", system: "plain", lang: "" }
  ],
  defaultPair: { prompt: ["term"], target: "meaning" },
  speechField: "term",
  cards: [{ id: "c1", group: "G", unit: "U", values: { term: "hola", meaning: "hello" }, accepts: ["hi"] }]
};

/* ---------- TSV: header → fields ---------- */

test("#42 a TSV header maps columns to field id/role/system", () => {
  const tsv = [
    "*hanzi:writing:han\t^pinyin:phonetic:pinyin\tenglish:meaning:plain",
    "我\two3\tI",
    "你\tni3\tyou"
  ].join("\n");
  const p = parseDeckTSV(tsv);
  assert.equal(p.hasHeader, true);
  assert.deepEqual(p.fields.map((f) => f.id), ["hanzi", "pinyin", "english"]);
  assert.equal(p.fields[0].role, "writing");
  assert.equal(p.fields[1].system, "pinyin");
  assert.deepEqual(p.defaultPair, { prompt: ["hanzi"], target: "pinyin" });
  assert.equal(p.speechField, "hanzi");
  assert.equal(p.cards.length, 2);
  assert.deepEqual(p.cards[0].values, { hanzi: "我", pinyin: "wo3", english: "I" });
});

test("#42 a sentence header keeps the cloze system and an accepts column is honoured", () => {
  const tsv = [
    "*sentence:writing:sentence\t^blank:writing:pinyin\taccepts",
    "我 是 {{c1::老师}} 。\tlao3shi1\tlaoshi|lǎoshī"
  ].join("\n");
  const p = parseDeckTSV(tsv);
  assert.equal(p.fields[0].system, "sentence");
  assert.equal(p.fields[1].system, "pinyin");
  assert.deepEqual(p.cards[0].accepts, ["laoshi", "lǎoshī"]);
  assert.equal(p.cards[0].values.blank, "lao3shi1");
});

test("#42 a headerless paste keeps the positional fallback and the default field set", () => {
  const p = parseDeckTSV("hola\thello");
  assert.equal(p.hasHeader, false);
  assert.deepEqual(p.fields.map((f) => f.id), ["term", "meaning", "hint"]);
  assert.deepEqual(p.defaultPair, { prompt: ["term"], target: "meaning" });
  assert.deepEqual(p.cards[0].values, { term: "hola", meaning: "hello" });
});

test("#42 parseTSV maps a paste onto an existing deck's fields", () => {
  const deck = normalizeDeck(TWO_FIELD_DECK);
  const positional = parseTSV("hola\thello", deck);
  assert.deepEqual(positional.cards[0].values, { term: "hola", meaning: "hello" });
  const headed = parseTSV("*term\t^meaning\nbonjour\thello", deck);
  assert.deepEqual(headed.cards[0].values, { term: "bonjour", meaning: "hello" });
  const unknown = parseTSV("nope:writing:plain\nx", deck);
  assert.ok(unknown.errors.some((e) => /unknown field/.test(e)), "an unknown header id is reported");
});

/* ---------- Editor storage is format 2 ---------- */

test("#42 createDeck stores a format-2 deck, not the legacy slots", () => {
  const store = new Store();
  const id = store.createDeck(TWO_FIELD_DECK);
  const stored = store.state.customDecks[id];
  assert.equal(stored.format, 2);
  assert.deepEqual(stored.defaultPair, { prompt: ["term"], target: "meaning" });
  assert.equal(stored.speechField, "term");
  assert.deepEqual(stored.cards[0].values, { term: "hola", meaning: "hello" });
  assert.deepEqual(stored.cards[0].accepts, ["hi"]);
  assert.equal(stored.cards[0].prompt, undefined, "no legacy prompt slot is stored");
});

test("#42 createDeck still accepts a legacy card list (old callers, old backups)", () => {
  const store = new Store();
  const id = store.createDeck({ name: "Legacy", lang: "es" }, [{ id: "c1", group: "G", unit: "U", prompt: "hola", answers: ["hello"] }]);
  const stored = store.state.customDecks[id];
  assert.equal(stored.format, 2);
  assert.equal(stored.cards[0].values.script, "hola");
  assert.equal(stored.cards[0].values.phonetic, "hello");
});

test("#42 replaceDeck overwrites a custom deck from the editor", () => {
  const store = new Store();
  const id = store.createDeck(TWO_FIELD_DECK);
  const ok = store.replaceDeck(id, {
    ...TWO_FIELD_DECK,
    name: "Renamed",
    cards: [{ id: "c1", group: "G", unit: "U", values: { term: "adiós", meaning: "bye" } }]
  });
  assert.equal(ok, true);
  assert.equal(store.state.customDecks[id].name, "Renamed");
  assert.equal(store.state.customDecks[id].cards[0].values.term, "adiós");
});

test("#42 accepts survive an editor round trip (create → getDeck → replaceDeck)", () => {
  const store = new Store();
  const id = store.createDeck(TWO_FIELD_DECK);
  const deck = store.getDeck(id);
  assert.deepEqual(deck.cards[0].accepts, ["hi"]);
  // What the editor's #deckFromEditor hands back is the deck it read, with the
  // row values; accepts ride along on the rows.
  store.replaceDeck(id, deck);
  assert.deepEqual(store.getDeck(id).cards[0].accepts, ["hi"]);
  assert.deepEqual(store.state.customDecks[id].cards[0].accepts, ["hi"]);
});

/* ---------- Export, backup, sync ---------- */

test("#42 deckForExport emits a clean format-2 deck with no runtime keys", () => {
  const store = new Store();
  const id = store.createDeck(TWO_FIELD_DECK);
  const exp = deckForExport(store.getDeck(id));
  assert.equal(exp.format, 2);
  assert.equal(exp.builtIn, undefined);
  assert.equal(exp.romanization, undefined);
  assert.equal(exp.answerLang, undefined);
  assert.deepEqual(exp.defaultPair, { prompt: ["term"], target: "meaning" });
  assert.equal(exp.cards[0].values.term, "hola");
});

test("#42 exportData carries format 2 and mergeData restores a new custom deck with its cards", () => {
  const store = new Store();
  const id = store.createDeck(TWO_FIELD_DECK);
  const backup = store.exportData();
  assert.equal(backup.customDecks[id].format, 2);
  assert.equal(backup.customDecks[id].cards[0].values.term, "hola");

  const restored = new Store();
  restored.mergeData(backup);
  assert.equal(restored.state.customDecks[id].cards.length, 1, "mergeData keeps a new deck's cards");
  assert.equal(restored.state.customDecks[id].cards[0].values.term, "hola");
});

test("#42 mergeData unions extra cards onto a built-in deck in format 2", () => {
  const store = new Store();
  const builtIn = { ...normalizeDeck(TWO_FIELD_DECK, "z"), builtIn: true, cards: [] };
  store.builtIn = { z: builtIn };
  store.builtInOrder = ["z"];
  store.mergeData({
    schema: 3,
    extraCards: { z: [{ id: "x1", group: "G", unit: "U", values: { term: "a", meaning: "b" } }] }
  });
  assert.equal(store.state.extraCards.z.length, 1);
  assert.deepEqual(store.state.extraCards.z[0].values, { term: "a", meaning: "b" });
});

test("#42 publishDeckToRepo sends a clean format-2 deck body", async () => {
  const store = new Store();
  const id = store.createDeck(TWO_FIELD_DECK);
  const deck = store.getDeck(id);

  const calls = [];
  const savedNavigator = Object.getOwnPropertyDescriptor(globalThis, "navigator");
  const savedFetch = globalThis.fetch;
  Object.defineProperty(globalThis, "navigator", { value: { onLine: true }, configurable: true, writable: true });
  globalThis.fetch = async (url, opts = {}) => {
    calls.push({ url, method: opts.method || "GET", body: opts.body });
    if (url.endsWith("manifest.json") && (opts.method || "GET") === "GET") {
      return { ok: true, status: 200, json: async () => ({ sha: "m1", content: btoa(JSON.stringify({ decks: [] })) }) };
    }
    return { ok: true, status: 200, json: async () => ({ sha: "d1" }) };
  };
  try {
    const sync = new GitHubSync(store);
    await sync.publishDeckToRepo(deck, "token", "owner/repo");
  } finally {
    globalThis.fetch = savedFetch;
    if (savedNavigator) Object.defineProperty(globalThis, "navigator", savedNavigator);
    else delete globalThis.navigator;
  }

  const put = calls.find((c) => c.method === "PUT" && c.url.includes(`data/${id}.json`));
  assert.ok(put, "the deck file is PUT");
  const body = JSON.parse(atob(JSON.parse(put.body).content));
  assert.equal(body.format, 2);
  assert.equal(body.cards[0].values.term, "hola");
  assert.equal(body.romanization, undefined);
});
