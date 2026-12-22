// #96: the built-in "English · Reading" deck — the Dolch Pre-primer sight words
// in short sentences, each word blanked with the explicit {{c1::word}} markup.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { normalizeDeck, cardView } from "../js/state.js";
import { availableRoutes, Routes } from "../js/routes.js";
import { generateCloze } from "../js/cloze.js";
import { isMatch } from "../js/normalizer.js";

const raw = JSON.parse(readFileSync(new URL("../decks/en-reading/deck.json", import.meta.url)));
const deck = normalizeDeck(raw);
const manifest = JSON.parse(readFileSync(new URL("../data/manifest.json", import.meta.url)));

// The public-domain Dolch Pre-primer list (40 words).
const DOLCH_PREPRIMER = new Set([
  "a", "and", "away", "big", "blue", "can", "come", "down", "find", "for",
  "funny", "go", "help", "here", "i", "in", "is", "it", "jump", "little",
  "look", "make", "me", "my", "not", "one", "play", "red", "run", "said",
  "see", "the", "three", "to", "two", "up", "we", "where", "yellow", "you"
]);

const BLANK = /\{\{c1::([^:}]+)\}\}/g;

test("#96 the deck is registered in the manifest", () => {
  const entry = manifest.decks.find((d) => d.id === "en-reading");
  assert.ok(entry, "en-reading is listed in the manifest");
  assert.equal(entry.file, "./decks/en-reading/deck.json");
});

test("#96 the deck normalises with no dropped cards", () => {
  assert.equal(deck.format, 2);
  assert.equal(deck.cards.length, 40);
  assert.deepEqual(deck.defaultPair, { prompt: ["sentence"], target: "blank" });
  assert.equal(deck.speechField, "blank");
});

test("#96 every sentence has exactly one {{c1::}} blank equal to its answer", () => {
  for (const card of deck.cards) {
    const sentence = card.values.sentence;
    const matches = [...sentence.matchAll(BLANK)];
    assert.equal(matches.length, 1, `${card.id}: exactly one {{c1::}} blank`);
    assert.equal(matches[0][1], card.values.blank, `${card.id}: the blank equals the answer`);
    const leftover = sentence.replace(BLANK, "");
    assert.ok(!leftover.includes("{{") && !leftover.includes("}}"), `${card.id}: no leftover cloze markup`);
  }
});

test("#96 every target is a Dolch Pre-primer word, once", () => {
  const seen = new Set();
  for (const card of deck.cards) {
    const word = card.values.blank.toLowerCase();
    assert.ok(DOLCH_PREPRIMER.has(word), `${card.id}: "${card.values.blank}" is a Dolch Pre-primer word`);
    assert.ok(!seen.has(word), `${card.id}: "${word}" appears once`);
    seen.add(word);
  }
  assert.equal(seen.size, 40, "all 40 words are covered");
});

test("#96 no hint contains its target", () => {
  for (const card of deck.cards) {
    const hint = card.values.hint || "";
    if (!hint) continue;
    assert.ok(
      !hint.toLowerCase().includes(card.values.blank.toLowerCase()),
      `${card.id}: the hint "${hint}" must not contain the answer`
    );
  }
});

test("#96 Cloze is offered and every card produces a cloze target", () => {
  const routes = availableRoutes(deck).map((r) => r.value);
  assert.ok(
    routes.includes(Routes.CONTEXT_CLOZE) || routes.includes(Routes.VARIABLE_CLOZE),
    "a cloze route is available"
  );
  for (const card of deck.cards) {
    const view = cardView(deck, card);
    const cloze = generateCloze(view, {});
    assert.equal(cloze.target, card.values.blank, `${card.id}: the cloze target is the answer`);
    assert.ok(cloze.tokens.some((t) => t.isTarget), `${card.id}: a token is blanked`);
  }
});

test("#96 the spoken text is the clean answer, never cloze markup", () => {
  // `speechField` is "blank", not "sentence": a sentence field's speech is not
  // stripped of the {{c1::}} markup, so the deck speaks the answer word instead.
  for (const card of deck.cards) {
    const view = cardView(deck, card);
    assert.equal(view.speech, card.values.blank, `${card.id}: speech is the answer word`);
    assert.ok(!view.speech.includes("{{") && !view.speech.includes("}}"), `${card.id}: speech has no cloze markup`);
  }
});

test("#96 a lowercase answer is accepted for a capitalised target", () => {
  // Six targets start a sentence (I, It, Look, The, We, Where); grading folds case.
  for (const card of deck.cards) {
    const view = cardView(deck, card);
    const lower = card.values.blank.toLowerCase();
    assert.ok(isMatch(lower, view.answers, "standard", "plain"), `${card.id}: lowercase "${lower}" is accepted`);
  }
});
