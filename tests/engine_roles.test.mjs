// Engine role wiring: field ids, defaultPair, speechField and paired-card
// skipping (#41).
import { test } from "node:test";
import assert from "node:assert/strict";
import { Store, unitKey, normalizeDeck } from "../js/state.js";
import { RecallEngine } from "../js/engine.js";

function storeWithDeck(raw, id = "z") {
  const store = new Store();
  const deck = { ...normalizeDeck(raw, id), builtIn: true };
  store.builtIn = { [id]: deck };
  store.builtInOrder = [id];
  store.state.prefs.currentDeckId = id;
  store.setUnits([...new Set(deck.cards.map(unitKey))]);
  return store;
}

const mandarin = {
  format: 2,
  name: "Mandarin",
  fields: [
    { id: "hanzi", label: "Hanzi", role: "writing", system: "han", lang: "zh-Hans", required: true },
    { id: "pinyin", label: "Pinyin", role: "phonetic", system: "pinyin", lang: "zh-Latn-pinyin", required: true },
    { id: "english", label: "English", role: "meaning", system: "plain", lang: "en", required: true }
  ],
  defaultPair: { prompt: ["hanzi"], target: "pinyin" },
  speechField: "hanzi",
  cards: [
    { id: "c1", group: "G", unit: "U", values: { hanzi: "我", pinyin: "wo3", english: "I" } },
    { id: "c2", group: "G", unit: "U", values: { hanzi: "你", pinyin: "ni3", english: "you" } }
  ]
};

test("#41 the engine deals a card from values by the defaultPair field ids", () => {
  const engine = new RecallEngine(storeWithDeck(mandarin));
  engine.next();
  assert.ok(engine.card);
  const expected = engine.card._source.values;
  assert.equal(engine.card.prompt, expected.hanzi);
  assert.equal(engine.card.answer, expected.pinyin);
  assert.deepEqual(engine.card.answers, [expected.pinyin]);
});

test("#41 speechField drives TTS, not the active prompt role", () => {
  const verbs = {
    format: 2,
    name: "French verbs",
    fields: [
      { id: "cue", label: "Prompt", role: "writing", system: "latin-diacritic", lang: "fr", required: true },
      { id: "form", label: "Form", role: "writing", system: "latin-diacritic", lang: "fr", required: true },
      { id: "meaning", label: "Meaning", role: "meaning", system: "plain", lang: "en", required: false }
    ],
    defaultPair: { prompt: ["cue"], target: "form" },
    speechField: "form",
    cards: [{ id: "f1", group: "G", unit: "U", values: { cue: "être", form: "suis", meaning: "am" } }]
  };
  const engine = new RecallEngine(storeWithDeck(verbs));
  engine.next();
  assert.equal(engine.card.speech, "suis", "the spoken text is the speech field");
  assert.equal(engine.card.lang, "fr", "the utterance language is the speech field's");
  // Flipping roles must not change what is spoken.
  engine.flipRoles();
  assert.equal(engine.card.speech, "suis", "speech is unchanged after a role flip");
});

test("#41 flipping roles swaps the active field ids and re-grades by the new system", () => {
  const engine = new RecallEngine(storeWithDeck(mandarin));
  engine.next();
  engine.setRoles("english", "hanzi");
  assert.equal(engine.card.prompt, engine.card._source.values.english);
  assert.equal(engine.card.answers[0], engine.card._source.values.hanzi);
  // The target is now the han field: an exact hanzi answer matches.
  engine.input(engine.card._source.values.hanzi);
  assert.equal(engine.phase, "advancing", "the han target matches exactly");
});

test("#41 a card missing a value the active pair needs is never dealt", () => {
  const deck = {
    ...mandarin,
    cards: [
      { id: "ok", group: "G", unit: "U", values: { hanzi: "我", pinyin: "wo3", english: "I" } },
      { id: "noPinyin", group: "G", unit: "U", values: { hanzi: "好", english: "good" } }
    ]
  };
  const engine = new RecallEngine(storeWithDeck(deck));
  for (let i = 0; i < 30; i++) {
    const picked = engine.pick();
    assert.equal(picked.id, "ok", "the card missing the pinyin target is skipped");
  }
});

test("#41 an active pair that empties the pool reports the empty state", () => {
  const deck = {
    ...mandarin,
    cards: [{ id: "noPinyin", group: "G", unit: "U", values: { hanzi: "好", english: "good" } }]
  };
  const engine = new RecallEngine(storeWithDeck(deck));
  engine.next();
  assert.equal(engine.card, null);
  assert.equal(engine.phase, "empty");
});

test("#41 flipping roles on a cloze card re-renders without losing the pair", () => {
  const cloze = {
    format: 2,
    name: "Cloze",
    fields: [
      { id: "sentence", label: "Sentence", role: "writing", system: "sentence", lang: "zh-Hans", required: true },
      { id: "blank", label: "Blank", role: "writing", system: "pinyin", lang: "zh-Latn-pinyin", required: true }
    ],
    defaultPair: { prompt: ["sentence"], target: "blank" },
    speechField: "sentence",
    cards: [{ id: "z1", group: "G", unit: "U", values: { sentence: "我 是 {{c1::老师}} 。", blank: "lao3shi1" } }]
  };
  const engine = new RecallEngine(storeWithDeck(cloze));
  engine.next();
  assert.ok(engine.card.isCloze, "a sentence field marks the card as cloze");
  engine.flipRoles();
  assert.equal(engine.activePromptRole, "blank");
  assert.equal(engine.activeTargetRole, "sentence");
  assert.ok(engine.card.answers.length > 0, "the flipped pair still has a target");
  assert.equal(engine.phase, "answering");
});
