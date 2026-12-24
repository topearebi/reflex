// #130: the built-in "French · Phrases" deck — a French question on the front
// and a model answer on the back, for Review.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { normalizeDeck, cardView } from "../js/state.js";
import { availableRoutes, Routes } from "../js/routes.js";

const raw = JSON.parse(readFileSync(new URL("../decks/fr-phrases/deck.json", import.meta.url)));
const deck = normalizeDeck(raw);
const manifest = JSON.parse(readFileSync(new URL("../data/manifest.json", import.meta.url)));

test("#130 the deck is registered in the manifest", () => {
  const entry = manifest.decks.find((d) => d.id === "fr-phrases");
  assert.ok(entry, "fr-phrases is listed in the manifest");
  assert.equal(entry.file, "./decks/fr-phrases/deck.json");
});

test("#130 the deck normalises with no dropped cards", () => {
  assert.equal(deck.format, 2);
  assert.equal(deck.cards.length, 64, "all 64 cards survive normalisation");
  assert.deepEqual(deck.defaultPair, { prompt: ["question"], target: "answer" });
  assert.equal(deck.speechField, "answer");
});

test("#130 every card has a distinct question and answer", () => {
  const seen = new Set();
  for (const c of deck.cards) {
    assert.ok(c.values.question && c.values.answer, `${c.id}: both fields have a value`);
    assert.notEqual(c.values.question, c.values.answer, `${c.id}: the question is not the answer`);
    assert.ok(!seen.has(c.values.question), `${c.id}: question "${c.values.question}" appears once`);
    seen.add(c.values.question);
  }
});

test("#130 the front is the question and the answer is graded", () => {
  for (const c of deck.cards) {
    const view = cardView(deck, c);
    assert.equal(view.prompt, c.values.question, `${c.id}: the prompt is the question`);
    assert.equal(view.answer, c.values.answer, `${c.id}: the answer is the model answer`);
    assert.equal(view.subtitle, c.values.english, `${c.id}: the subtitle is the English translation`);
  }
});

test("#130 Drill and Review are both offered", () => {
  const routes = availableRoutes(deck).map((r) => r.value);
  assert.ok(routes.includes(Routes.REFLEX), "Drill is offered");
  assert.ok(routes.includes(Routes.SENSORY_FLASH), "Review is offered");
});
