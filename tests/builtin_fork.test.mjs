import { test } from "node:test";
import assert from "node:assert/strict";
import { Store } from "../js/state.js";

// #53: a user copy of a built-in deck is linked by `forkOf`, so saving the
// built-in again updates that one copy instead of forking another. The built-in
// itself cannot be changed (its content is sealed in `data/*.json`).

const FIELDS = [
  { id: "term", label: "Term", role: "writing", system: "plain", lang: "", required: true },
  { id: "meaning", label: "Meaning", role: "meaning", system: "plain", lang: "", required: true }
];

const deckMeta = (name, forkOf) => ({
  format: 2,
  name,
  ...(forkOf ? { forkOf } : {}),
  fields: FIELDS,
  defaultPair: { prompt: ["term"], target: "meaning" },
  speechField: "term",
  cards: [{ id: "c1", values: { term: "hi", meaning: "hello" } }]
});

test("#53 a forked deck keeps its built-in link through export and merge", () => {
  const store = new Store();
  const id = store.createDeck(deckMeta("Mandarin · HSK 1 vocabulary (copy)", "zh-hsk1"));
  assert.equal(store.state.customDecks[id].forkOf, "zh-hsk1", "the copy must link to its built-in");

  const backup = store.exportData();
  assert.equal(backup.customDecks[id].forkOf, "zh-hsk1", "the link must survive export");

  const other = new Store();
  other.mergeData(backup);
  assert.equal(other.state.customDecks[id].forkOf, "zh-hsk1", "the link must survive merge");
});

test("#53 replacing a copy keeps the link", () => {
  const store = new Store();
  const id = store.createDeck(deckMeta("Copy", "zh-hsk1"));
  store.replaceDeck(id, deckMeta("Renamed copy"));
  assert.equal(store.state.customDecks[id].forkOf, "zh-hsk1", "replace must not drop the link");
});

test("#53 a plain new deck has no fork link", () => {
  const store = new Store();
  const id = store.createDeck(deckMeta("My deck"));
  assert.equal(store.state.customDecks[id].forkOf, undefined, "a fresh deck is not a copy");
  assert.equal(store.exportData().customDecks[id].forkOf, undefined);
});

test("#53 a merge adds the link to a local copy that has none", () => {
  const remote = new Store();
  const id = remote.createDeck(deckMeta("Copy", "zh-hsk1"));
  const backup = remote.exportData();

  const local = new Store();
  local.createDeck(deckMeta("Copy")); // same id, no link (e.g. from an older build)
  assert.ok(local.state.customDecks[id], "the local copy shares the id");
  assert.equal(local.state.customDecks[id].forkOf, undefined);

  local.mergeData(backup);
  assert.equal(local.state.customDecks[id].forkOf, "zh-hsk1", "merge must add the missing link");
});
