import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { Store } from "../js/state.js";
import { RecallEngine } from "../js/engine.js";
import { MODES, Routes, deckCapabilities, DeckContent } from "../js/routes.js";
import { generateCloze, hasLegacyCloze } from "../js/cloze.js";

// #109: inside Drill the card's shape decides the render. A sentence card with an
// author-validated target becomes a fill-in-the-blank; a word card (or a sentence
// card with no validated target) is direct recall. The blank is never a
// runtime-chosen token (#56).

const read = (p) => readFileSync(new URL("../" + p, import.meta.url), "utf8");

const SENTENCE_DECK = {
  id: "sent", name: "Sentences",
  fields: [
    { id: "sentence", label: "Sentence", role: "writing", system: "sentence", lang: "en", required: true },
    { id: "blank", label: "Answer", role: "writing", system: "plain", lang: "en", required: true }
  ],
  defaultPair: { prompt: ["sentence"], target: "blank" }, speechField: "sentence",
  cards: [
    { id: "s1", group: "G", unit: "U", values: { sentence: "The {{c1::quick}} brown fox jumps.", blank: "quick" } },
    // An answer the author gave that is not a token of the sentence: no blank.
    { id: "w1", group: "G", unit: "U", values: { sentence: "bonjour", blank: "hello" } }
  ]
};

const WORD_DECK = {
  id: "word", name: "Words",
  fields: [
    { id: "term", label: "Term", role: "writing", system: "plain", lang: "", required: true },
    { id: "meaning", label: "Meaning", role: "meaning", system: "plain", lang: "", required: true }
  ],
  defaultPair: { prompt: ["term"], target: "meaning" }, speechField: "term",
  cards: [{ id: "c1", group: "G", unit: "U", values: { term: "a", meaning: "1" } }]
};

function storeWith(deck) {
  const store = new Store();
  store.builtIn = { [deck.id]: deck };
  store.builtInOrder = [deck.id];
  store.state.prefs.currentDeckId = deck.id;
  store.state.prefs.decks = { [deck.id]: { mode: null, units: ["G::U"] } };
  return store;
}

/** Deterministic pick: Math.random() = 0 always takes the first weighted card. */
function withZeroRandom(fn) {
  const orig = Math.random;
  Math.random = () => 0;
  try { return fn(); } finally { Math.random = orig; }
}

test("#109 a sentence card with an author-validated target renders as a blank in Drill", () => {
  const store = storeWith(SENTENCE_DECK);
  const engine = new RecallEngine(store);
  withZeroRandom(() => engine.next());
  assert.equal(engine.card.id, "s1");
  assert.ok(engine.card.cloze, "the sentence card must carry a cloze structure");
  assert.equal(engine.card.cloze.target, "quick");
  assert.equal(engine.card.answers[0], "quick", "the blank target grades the card");
  assert.ok(engine.card.cloze.tokens.some((t) => t.isTarget && t.text === "quick"));
});

test("#109 a sentence card with no author-validated target is direct recall, not an invented blank", () => {
  const store = storeWith({
    ...SENTENCE_DECK,
    cards: [SENTENCE_DECK.cards[1]] // w1: answer "hello" is not a token of "bonjour"
  });
  const engine = new RecallEngine(store);
  engine.next();
  assert.equal(engine.card.id, "w1");
  assert.equal(engine.card.cloze, undefined, "no validated target → no blank");
  // It still grades and advances on its own answer.
  engine.input("hello");
  assert.equal(engine.phase, "advancing", "a direct-recall card in a sentence deck still grades");
});

test("#109 a word-only card in a sentence deck renders direct recall and still grades", () => {
  const store = storeWith(SENTENCE_DECK);
  const engine = new RecallEngine(store);
  const seen = [];
  withZeroRandom(() => {
    engine.next(); seen.push(engine.card);
    engine.next(); seen.push(engine.card);
  });
  const sentence = seen.find((c) => c.id === "s1");
  const word = seen.find((c) => c.id === "w1");
  assert.ok(sentence.cloze, "the sentence card renders as a blank");
  assert.equal(word.cloze, undefined, "the word-only card renders as direct recall");
  engine.input("hello");
  assert.equal(engine.phase, "advancing", "the word-only card advances on its answer");
});

test("#109 'Least practised' picks among the author-validated blanks only, never a runtime token", () => {
  const card = { prompt: "The {{c1::quick}} brown fox jumps over the lazy dog.", answer: "quick" };
  assert.ok(hasLegacyCloze(card.prompt));
  let candidates = null;
  const ledger = {
    getLeastDrilledToken(texts) {
      candidates = texts;
      return texts[texts.length - 1]; // the ledger's choice must be one of these
    }
  };
  const cloze = generateCloze(card, { ledger, validatedOnly: true, strategy: "least" });
  assert.deepEqual(candidates, ["quick"], "only the author-validated mark is offered to the ledger");
  assert.equal(cloze.target, "quick");
  assert.ok(cloze.tokens.some((t) => t.isTarget && t.text === "quick"));
});

test("#109 a sentence with no validated target returns no structure (validated-only mode)", () => {
  assert.equal(generateCloze({ prompt: "Le chat est sur la table.", answer: "chien" }, { validatedOnly: true }), null);
});

test("#109 Drill offers a Blank option (Deck's word / Least practised) mapping to the two blank routes", () => {
  const drill = MODES.find((m) => m.id === "drill");
  assert.equal(drill.optionLabel, "Blank");
  assert.deepEqual(drill.options.map((o) => o.label), ["Deck's word", "Least practised"]);
  assert.deepEqual(drill.options.map((o) => o.route), [Routes.CONTEXT_CLOZE, Routes.VARIABLE_CLOZE]);
  assert.equal(drill.options[0].id, "word", "Deck's word is the default strategy");
});

test("#109 the six built-in decks map to their Drill render (Test Matrix 1)", () => {
  const expected = {
    "bilingual-cloze": DeckContent.SENTENCES,
    "fr-top500": DeckContent.TERMS,
    "fr-verbs": DeckContent.TERMS,
    "yo-core": DeckContent.TERMS,
    "zh-hsk1": DeckContent.TERMS,
    "zh-radicals": DeckContent.TERMS
  };
  for (const [id, content] of Object.entries(expected)) {
    const deck = JSON.parse(read(`data/${id}.json`));
    assert.equal(deckCapabilities(deck).content, content, `${id} must map to ${content}`);
  }
  // Only the sentence deck offers the two cloze (blank) routes.
  const clozeDeck = JSON.parse(read("data/bilingual-cloze.json"));
  assert.equal(deckCapabilities(clozeDeck).content, DeckContent.SENTENCES);
});

test("#109 renderModeCards shows the Drill blank chips only on a sentence deck", () => {
  const app = read("js/app.js");
  assert.match(app, /deckCapabilities\(deck\)\.content === DeckContent\.SENTENCES/,
    "the blank chips must be gated on a sentence deck");
  assert.match(app, /const modeOptions = mode\.id === "drill" && !sentenceDeck \? \[\] : mode\.options/,
    "a word deck must fall back to the bare Drill card");
});
