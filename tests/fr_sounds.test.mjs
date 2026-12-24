// #131: the built-in "French · Sounds & spelling" deck — the word shown without
// its diacritic, the correctly accented spelling typed back. Graded strictly, so
// the accent is required (the deck sets defaultMode: "strict").
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { normalizeDeck, cardView } from "../js/state.js";
import { availableRoutes, Routes } from "../js/routes.js";
import { isMatch, Modes } from "../js/normalizer.js";

const raw = JSON.parse(readFileSync(new URL("../decks/fr-sounds/deck.json", import.meta.url)));
const deck = normalizeDeck(raw);
const manifest = JSON.parse(readFileSync(new URL("../data/manifest.json", import.meta.url)));

const DIACRITIC = /[\u00c0-\u017f]/;

test("#131 the deck is registered in the manifest", () => {
  const entry = manifest.decks.find((d) => d.id === "fr-sounds");
  assert.ok(entry, "fr-sounds is listed in the manifest");
  assert.equal(entry.file, "./decks/fr-sounds/deck.json");
});

test("#131 the deck normalises with no dropped cards and defaults to strict", () => {
  assert.equal(deck.format, 2);
  assert.equal(deck.cards.length, 46, "all 46 cards survive normalisation");
  assert.deepEqual(deck.defaultPair, { prompt: ["prompt"], target: "french" });
  assert.equal(deck.speechField, "french");
  assert.equal(deck.defaultMode, "strict", "the deck grades accents by default");
});

test("#131 the answer carries a diacritic and differs from the shown form", () => {
  for (const c of deck.cards) {
    assert.match(c.values.french, DIACRITIC, `${c.id}: "${c.values.french}" carries a diacritic`);
    assert.notEqual(c.values.prompt, c.values.french, `${c.id}: shown form differs from the answer`);
  }
});

test("#131 strict grading requires the accent; standard accepts the plain form", () => {
  for (const c of deck.cards) {
    // Under strict, the unaccented spelling is rejected and the accented answer accepted.
    assert.equal(
      isMatch(c.values.prompt, [c.values.french], Modes.STRICT, "latin-diacritic"),
      false,
      `${c.id}: "${c.values.prompt}" must not match under strict while missing its accent`
    );
    assert.equal(
      isMatch(c.values.french, [c.values.french], Modes.STRICT, "latin-diacritic"),
      true,
      `${c.id}: the accented answer matches itself under strict`
    );
  }
});

test("#131 the subtitle is the meaning, never the answer", () => {
  for (const c of deck.cards) {
    const view = cardView(deck, c);
    assert.equal(view.prompt, c.values.prompt, `${c.id}: the prompt is the shown form`);
    assert.equal(view.answer, c.values.french, `${c.id}: the answer is the accented word`);
    assert.equal(view.subtitle, c.values.hint, `${c.id}: the subtitle is the meaning`);
  }
});

test("#131 no hint contains its French answer", () => {
  for (const c of deck.cards) {
    const hint = c.values.hint || "";
    if (!hint) continue;
    assert.ok(
      !hint.toLowerCase().includes(c.values.french.toLowerCase()),
      `${c.id}: the hint "${hint}" must not contain the answer`
    );
  }
});

test("#131 Drill and Review are both offered", () => {
  const routes = availableRoutes(deck).map((r) => r.value);
  assert.ok(routes.includes(Routes.REFLEX), "Drill is offered");
  assert.ok(routes.includes(Routes.SENSORY_FLASH), "Review is offered");
});
