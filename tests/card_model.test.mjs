// Unit tests for the format-2 card model (#40) and the runtime card view (#41).
import { test } from "node:test";
import assert from "node:assert/strict";
import { normalizeDeckMeta, normalizeDeck, cardView, normalizeCard, missingRequired, roleOptionsFor } from "../js/state.js";
import { evaluateInput, targetSystemFor } from "../js/normalizer.js";
import { deckCapabilities, DeckScript, DeckContent } from "../js/routes.js";

const deck = {
  format: 2,
  name: "T",
  fields: [
    { id: "hanzi", role: "writing", system: "han", lang: "zh-Hans", required: true },
    { id: "pinyin", role: "phonetic", system: "pinyin", lang: "zh-Latn-pinyin", required: true },
    { id: "english", role: "meaning", system: "plain", lang: "en", required: true },
  ],
  defaultPair: { prompt: ["hanzi"], target: "pinyin" },
  speechField: "hanzi",
  cards: [{ id: "c1", group: "G", unit: "U", values: { hanzi: "我", pinyin: "wo3", english: "I" }, accepts: ["ni3"] }],
};

test("#40 format 2: normalizeDeckMeta carries fields, defaultPair, speechField", () => {
  const meta = normalizeDeckMeta(deck);
  assert.equal(meta.fields.length, 3);
  assert.equal(meta.fields[0].role, "writing");
  assert.deepEqual(meta.defaultPair, { prompt: ["hanzi"], target: "pinyin" });
  assert.equal(meta.speechField, "hanzi");
  assert.equal(meta.lang, "zh-Hans");
  assert.equal(meta.answerLang, "zh-Latn-pinyin");
  assert.equal(targetSystemFor(meta), "pinyin");
});

test("#41 cardView: values resolve onto the runtime view (replaces projectRawCard)", () => {
  const meta = normalizeDeckMeta(deck);
  const view = cardView(meta, deck.cards[0]);
  assert.equal(view.prompt, "我");
  assert.equal(view.answer, "wo3");
  assert.equal(view.phonetic, "wo3");
  assert.equal(view.gloss, "I");
  assert.equal(view.script, "我");
  assert.equal(view.speech, "我", "speech comes from speechField");
  assert.equal(view.lang, "zh-Hans", "the utterance language is the speech field's");
  assert.deepEqual(view.aliases, ["ni3"], "card accepts become aliases");
});

test("#41 accepts are honoured for the card's graded target", () => {
  const meta = normalizeDeckMeta(deck);
  const view = cardView(meta, deck.cards[0]);
  const opts = { system: targetSystemFor(meta) };
  assert.ok(evaluateInput("wo3", view.answers, view.aliases, opts));
  assert.ok(evaluateInput("ni3", view.answers, view.aliases, opts), "an accepted alternate passes");
  assert.ok(!evaluateInput("xyz", view.answers, view.aliases, opts));
});

test("#41 a sentence field's blank is graded by the paired field's system", () => {
  const clozeDeck = {
    format: 2,
    name: "C",
    fields: [
      { id: "sentence", role: "writing", system: "sentence", lang: "zh-Hans", required: true },
      { id: "blank", role: "writing", system: "pinyin", lang: "zh-Latn-pinyin", required: true },
    ],
    defaultPair: { prompt: ["sentence"], target: "blank" },
    cards: [{ id: "z1", values: { sentence: "我 是 老师 。", blank: "lao3shi1" } }],
  };
  const meta = normalizeDeckMeta(clozeDeck);
  const view = cardView(meta, clozeDeck.cards[0]);
  assert.equal(view.isCloze, true, "a sentence field marks the card as cloze");
  assert.ok(
    evaluateInput("lǎoshī", view.answers, view.aliases, { system: targetSystemFor(meta) }),
    "tone marks match tone numbers through the paired pinyin system"
  );
});

test("#40 missing required values are reported, not dropped", () => {
  assert.deepEqual(missingRequired(deck.fields, { id: "bad", values: { hanzi: "我" } }).sort(), ["english", "pinyin"]);
  assert.deepEqual(missingRequired(deck.fields, deck.cards[0]), []);
});

test("#41 normalizeDeck returns lean format-2 cards: values and accepts, no legacy slots", () => {
  const d = normalizeDeck(deck, "t");
  assert.equal(d.format, 2);
  assert.equal(d.fields.length, 3);
  assert.equal(d.cards[0].values.pinyin, "wo3");
  assert.deepEqual(d.cards[0].accepts, ["ni3"]);
  assert.equal(d.cards[0].prompt, undefined, "the projected legacy view is gone");
  assert.equal(d.cards[0].script, undefined);
  assert.equal(d.cards[0].answers, undefined);
});

test("#41 a fieldless deck is normalised to format 2 with inferred fields and values", () => {
  const legacy = {
    name: "Legacy Spanish",
    lang: "es",
    cards: [{ id: "c1", group: "G", unit: "U", prompt: "hola", answers: ["hello"], subtitle: "a greeting" }],
  };
  const d = normalizeDeck(legacy, "legacy");
  assert.ok(d.fields.some((f) => f.id === "script" && f.role === "writing"));
  assert.ok(d.fields.some((f) => f.id === "phonetic" && f.role === "phonetic"));
  assert.deepEqual(d.defaultPair, { prompt: ["script"], target: "phonetic" });
  assert.equal(d.cards[0].values.script, "hola");
  assert.equal(d.cards[0].values.phonetic, "hello");
  assert.equal(d.cards[0].values.subtitle, "a greeting");
  const view = cardView(d, d.cards[0]);
  assert.equal(view.prompt, "hola");
  assert.equal(view.answer, "hello");
  assert.equal(targetSystemFor(d), "latin-diacritic", "a legacy deck keeps its tolerant grading");
});

test("#41 roleOptionsFor lists the deck's fields, or the legacy trio", () => {
  const opts = roleOptionsFor(normalizeDeckMeta(deck));
  assert.deepEqual(opts.map((o) => o.id), ["hanzi", "pinyin", "english"]);
  assert.equal(opts[0].label, "hanzi", "falls back to the id when no label");
  const legacyOpts = roleOptionsFor({});
  assert.deepEqual(legacyOpts.map((o) => o.id), ["script", "phonetic", "gloss"]);
});

test("#43 a fieldless deck infers cloze from markup; native input needs a declared system", () => {
  const d = normalizeDeck({
    name: "Legacy zh",
    lang: "",
    cards: [{ id: "a", group: "G", unit: "U", prompt: "这 {{c1::是}} 老师 。", answers: ["shi4"] }]
  }, "legacy-zh");
  assert.equal(deckCapabilities(d).content, DeckContent.SENTENCES, "cloze markup in values infers sentences");
  assert.equal(deckCapabilities(d).script, DeckScript.ROMANISED, "no declared native system, so no Native Typing");
});
