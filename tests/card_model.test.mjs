// Unit tests for the format-2 card model (#40).
import { test } from "node:test";
import assert from "node:assert/strict";
import { normalizeDeckMeta, normalizeDeck, projectRawCard, normalizeCard, missingRequired } from "../js/state.js";
import { evaluateInput, targetSystemFor } from "../js/normalizer.js";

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

test("#40 projectRawCard: values project onto the legacy runtime view", () => {
  const meta = normalizeDeckMeta(deck);
  const raw = projectRawCard(deck.cards[0], meta);
  assert.equal(raw.prompt, "我");
  assert.equal(raw.answer, "wo3");
  assert.equal(raw.phonetic, "wo3");
  assert.equal(raw.gloss, "I");
  assert.equal(raw.script, "我");
  const norm = normalizeCard(raw, "c1");
  assert.equal(norm.answers[0], "wo3");
  assert.ok(norm.aliases.includes("ni3"), "card accepts become aliases");
});

test("#40 accepts are honoured for the card's graded target", () => {
  const meta = normalizeDeckMeta(deck);
  const raw = projectRawCard(deck.cards[0], meta);
  const opts = { system: targetSystemFor(meta) };
  assert.ok(evaluateInput("wo3", raw.answers, raw.aliases, opts));
  assert.ok(evaluateInput("ni3", raw.answers, raw.aliases, opts), "an accepted alternate passes");
  assert.ok(!evaluateInput("xyz", raw.answers, raw.aliases, opts));
});

test("#40 a sentence field's blank is graded by the paired field's system", () => {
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
  const raw = projectRawCard(clozeDeck.cards[0], meta);
  assert.equal(raw.isCloze, true, "a sentence field marks the card as cloze");
  assert.ok(
    evaluateInput("lǎoshī", raw.answers, raw.aliases, { system: targetSystemFor(meta) }),
    "tone marks match tone numbers through the paired pinyin system"
  );
});

test("#40 missing required values are reported, not dropped", () => {
  assert.deepEqual(missingRequired(deck.fields, { id: "bad", values: { hanzi: "我" } }).sort(), ["english", "pinyin"]);
  assert.deepEqual(missingRequired(deck.fields, deck.cards[0]), []);
});

test("#40 normalizeDeck returns a format 2 deck whose cards carry values and accepts", () => {
  const d = normalizeDeck(deck, "t");
  assert.equal(d.format, 2);
  assert.equal(d.fields.length, 3);
  assert.equal(d.cards[0].values.pinyin, "wo3");
  assert.deepEqual(d.cards[0].accepts, ["ni3"]);
  assert.equal(d.cards[0].prompt, "我", "the projected legacy view is still present for consumers");
});

test("#40 a card's accepts apply only to the graded target field, not to other fields", () => {
  const withStrayAccept = normalizeDeckMeta({
    ...deck,
    fields: deck.fields.map((f) => (f.id === "english" ? { ...f, accepts: ["stray"] } : f)),
  });
  const raw = projectRawCard(deck.cards[0], withStrayAccept);
  assert.ok(!(raw.aliases || []).includes("stray"), "a non-target field's accepts are ignored");
  assert.deepEqual(raw.aliases, ["ni3"], "only the target field's card accepts are used");
});
