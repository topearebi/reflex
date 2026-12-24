// #128: the built-in "French · First words" deck — core vocabulary with each
// noun's gender carried in the French value (le pain, la mer).
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { normalizeDeck, cardView } from "../js/state.js";
import { availableRoutes, Routes } from "../js/routes.js";

const raw = JSON.parse(readFileSync(new URL("../decks/fr-first-words/deck.json", import.meta.url)));
const deck = normalizeDeck(raw);
const manifest = JSON.parse(readFileSync(new URL("../data/manifest.json", import.meta.url)));

// Groups whose words are nouns and must show their article.
const GENDERED = new Set(["Family", "Food & drink", "Places", "Everyday objects"]);
const ARTICLE = /^(le |la |les |l['\u2019])/;
const EXPECTED_FIELDS = [
  { id: "english", role: "meaning", system: "plain", lang: "en", required: true },
  { id: "french", role: "writing", system: "latin-diacritic", lang: "fr", required: true },
  { id: "image", role: "context", system: "image", lang: "", required: false },
];

test("#128 the deck is registered in the manifest", () => {
  const entry = manifest.decks.find((d) => d.id === "fr-first-words");
  assert.ok(entry, "fr-first-words is listed in the manifest");
  assert.equal(entry.file, "./decks/fr-first-words/deck.json");
});

test("#128 the deck normalises with no dropped cards", () => {
  assert.equal(deck.format, 2);
  assert.equal(deck.cards.length, 138, "all 138 cards survive normalisation");
  assert.deepEqual(deck.defaultPair, { prompt: ["english"], target: "french" });
  assert.equal(deck.speechField, "french");
  assert.equal(deck.lang, "fr");
});

test("#128 declares exactly three fields, and the image field is empty for now", () => {
  assert.equal(deck.fields.length, 3);
  for (const f of EXPECTED_FIELDS) {
    const got = deck.fields.find((x) => x.id === f.id);
    assert.ok(got, `field ${f.id} is declared`);
    assert.equal(got.role, f.role, `${f.id}: role`);
    assert.equal(got.system, f.system, `${f.id}: system`);
    assert.equal(got.lang, f.lang, `${f.id}: lang`);
    assert.equal(got.required, f.required, `${f.id}: required`);
  }
  for (const c of deck.cards) {
    assert.equal(c.values.image, undefined, `${c.id}: the image field carries no value yet`);
  }
});

test("#128 every noun's value carries its article", () => {
  let n = 0;
  for (const c of deck.cards) {
    if (!GENDERED.has(c.group)) continue;
    n += 1;
    assert.match(c.values.french, ARTICLE, `${c.id}: "${c.values.french}" carries an article`);
  }
  assert.equal(n, 13 + 16 + 12 + 16, "all gendered-group cards are covered");
});

test("#128 every card has a unique English prompt and a French answer", () => {
  const seen = new Set();
  for (const c of deck.cards) {
    assert.ok(c.values.english && c.values.french, `${c.id}: both fields have a value`);
    assert.ok(!seen.has(c.values.english), `${c.id}: prompt "${c.values.english}" appears once`);
    seen.add(c.values.english);
  }
});

test("#128 the subtitle is the English prompt, never the French target field", () => {
  for (const c of deck.cards) {
    const view = cardView(deck, c);
    assert.equal(view.prompt, c.values.english, `${c.id}: the prompt is the English word`);
    assert.equal(view.answer, c.values.french, `${c.id}: the answer is the French word`);
    assert.equal(view.subtitle, c.values.english, `${c.id}: the subtitle is the English prompt`);
  }
});

test("#128 Drill and Review are both offered", () => {
  const routes = availableRoutes(deck).map((r) => r.value);
  assert.ok(routes.includes(Routes.REFLEX), "Drill is offered");
  assert.ok(routes.includes(Routes.SENSORY_FLASH), "Review is offered");
});
