// Checks every built-in card is answerable by typing its own target value, and
// that each deck is a complete format-2 deck (#40).
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { isMatch, answerKey, Modes } from "../js/normalizer.js";

const manifest = JSON.parse(readFileSync(new URL("../data/manifest.json", import.meta.url)));
const ROLES = new Set(["writing", "phonetic", "meaning", "audio", "context"]);
const SYSTEMS = new Set(["plain", "latin-diacritic", "arabic-vocalised", "hebrew-vocalised", "pinyin", "han", "kana", "zhuyin", "ipa", "sentence", "audio", "image"]);

for (const entry of manifest.decks) {
  const deck = JSON.parse(readFileSync(new URL(`../${entry.file}`, import.meta.url)));
  const target = deck.defaultPair?.target;
  const targetField = (deck.fields || []).find((f) => f.id === target);

  test(`${entry.id}: every card is answerable`, () => {
    assert.ok(targetField, `${entry.id} declares a target field`);
    const ids = new Set();
    for (const c of deck.cards) {
      assert.ok(c.id && !ids.has(c.id), `duplicate or missing id ${c.id}`);
      ids.add(c.id);
      const answer = c.values[target];
      assert.equal(typeof answer, "string", `${c.id} needs a target value`);
      for (const mode of [Modes.STANDARD, Modes.STRICT]) {
        assert.ok(answerKey(answer, mode, targetField.system).replace("|", ""), `${c.id} empty key`);
        assert.ok(isMatch(answer, [answer], mode, targetField.system), `${c.id} can't match itself (${mode})`);
      }
      if (targetField.system === "latin-diacritic") {
        const plain = answer.normalize("NFD").replace(/[\u0300-\u036f]/g, "");
        assert.ok(isMatch(plain, [answer], Modes.STANDARD, targetField.system), `${c.id}: unaccented "${plain}" rejected`);
      }
    }
  });

  test(`${entry.id}: is a complete format-2 deck (#40)`, () => {
    assert.equal(deck.format, 2, `${entry.id} must be format 2`);
    assert.ok(Array.isArray(deck.fields) && deck.fields.length, `${entry.id} declares fields`);
    for (const f of deck.fields) {
      assert.ok(ROLES.has(f.role), `${entry.id} bad role "${f.role}"`);
      assert.ok(SYSTEMS.has(f.system), `${entry.id} bad system "${f.system}"`);
    }
    assert.ok(deck.fields.some((f) => f.id === target), `${entry.id} target field exists`);
    assert.ok(deck.speechField && deck.fields.some((f) => f.id === deck.speechField), `${entry.id} speechField exists`);
    for (const c of deck.cards) {
      for (const f of deck.fields) {
        if (f.required) assert.ok(c.values[f.id] != null, `${c.id} missing required field ${f.id}`);
      }
    }
  });
}
