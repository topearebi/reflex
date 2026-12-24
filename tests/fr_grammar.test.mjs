// #129: the built-in "French · Grammar patterns" deck — the basic rules as a
// sentence with one word blanked ({{c1::word}}), run as Cloze.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { normalizeDeck, cardView } from "../js/state.js";
import { availableRoutes, Routes } from "../js/routes.js";
import { generateCloze } from "../js/cloze.js";

const raw = JSON.parse(readFileSync(new URL("../decks/fr-grammar/deck.json", import.meta.url)));
const deck = normalizeDeck(raw);
const manifest = JSON.parse(readFileSync(new URL("../data/manifest.json", import.meta.url)));

const BLANK = /\{\{c1::([^:}]+)\}\}/g;

test("#129 the deck is registered in the manifest", () => {
  const entry = manifest.decks.find((d) => d.id === "fr-grammar");
  assert.ok(entry, "fr-grammar is listed in the manifest");
  assert.equal(entry.file, "./decks/fr-grammar/deck.json");
});

test("#129 the deck normalises with no dropped cards", () => {
  assert.equal(deck.format, 2);
  assert.equal(deck.cards.length, 70, "all 70 cards survive normalisation");
  assert.deepEqual(deck.defaultPair, { prompt: ["sentence"], target: "blank" });
  assert.equal(deck.speechField, "blank");
});

test("#129 every sentence has exactly one {{c1::}} blank equal to its answer", () => {
  for (const card of deck.cards) {
    const matches = [...card.values.sentence.matchAll(BLANK)];
    assert.equal(matches.length, 1, `${card.id}: exactly one {{c1::}} blank`);
    assert.equal(matches[0][1], card.values.blank, `${card.id}: the blank equals the answer`);
    const leftover = card.values.sentence.replace(BLANK, "");
    assert.ok(!leftover.includes("{{") && !leftover.includes("}}"), `${card.id}: no leftover markup`);
  }
});

test("#129 no hint contains its blank", () => {
  for (const card of deck.cards) {
    const hint = card.values.hint || "";
    if (!hint) continue;
    assert.ok(
      !hint.toLowerCase().includes(card.values.blank.toLowerCase()),
      `${card.id}: the hint "${hint}" must not contain the answer`
    );
  }
});

test("#129 Cloze is offered and every card yields the blank as its target", () => {
  const routes = availableRoutes(deck).map((r) => r.value);
  assert.ok(
    routes.includes(Routes.CONTEXT_CLOZE) || routes.includes(Routes.VARIABLE_CLOZE),
    "a cloze route is available"
  );
  for (const card of deck.cards) {
    const view = cardView(deck, card);
    const cloze = generateCloze(view, {});
    assert.equal(cloze.target, card.values.blank, `${card.id}: the cloze target is the answer`);
  }
});

test("#129 Review is offered", () => {
  const routes = availableRoutes(deck).map((r) => r.value);
  assert.ok(routes.includes(Routes.SENSORY_FLASH), "Review is offered");
});
