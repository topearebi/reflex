import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { normalizeDeck } from "../js/state.js";

// #52: editing a built-in deck showed a blank Language select. normalizeDeckMeta
// derives deck.lang from the speech field's lang ("zh-Hans"), which is not one of
// the base LANGS codes, so the value matched no option. The select is rebuilt on
// open as LANGS plus the deck's own tag, labelled through languageName.

const read = (p) => readFileSync(new URL("../" + p, import.meta.url), "utf8");
const app = read("js/app.js");

test("#52 a built-in deck derives a language tag the base LANGS list does not carry", () => {
  const raw = JSON.parse(read("data/zh-hsk1.json"));
  const deck = normalizeDeck(raw, "zh-hsk1");
  assert.equal(deck.lang, "zh-Hans", "the Mandarin deck's language comes from its speech field");
  // The bug: the select listed the base codes, so "zh-Hans" matched nothing.
  assert.ok(!app.includes('["zh-Hans"'), "the exact tag is not a base LANGS entry");
});

test("#52 the Language select is rebuilt with the deck's own tag", () => {
  assert.match(app, /#renderDeckLangOptions\(currentLang = ""\)/, "the select must be rebuilt on open");
  assert.match(app, /LANGS\.map\(\(\[v, l\]\) => new Option\(l, v\)\)/, "the base list must still be there");
  assert.match(app, /!LANGS\.some\(\(\[code\]\) => code === lang\)/, "an off-list tag must be kept");
  assert.match(app, /languageName\(lang\)/, "the extra option must be labelled through languageName");
  assert.match(app, /new Option\(label, lang\)/, "the deck's exact tag must be the option value");
});

test("#52 editing seeds the select with the deck's own lang", () => {
  assert.match(
    app,
    /this\.#renderDeckLangOptions\(deckToEdit\.lang\);[\s\S]{0,120}el\.tabularDeckLang\.value = deckToEdit\.lang/,
    "editing must add the option before selecting it"
  );
  assert.match(app, /this\.#renderDeckLangOptions\(""\)/, "a new deck resets the list");
  assert.ok(
    !app.includes("tabularDeckLang.replaceChildren(...LANGS.map"),
    "the one-off base-only fill must be gone"
  );
});

test("#52 the release version is v40 across the app, worker and tests", () => {
  const html = read("index.html");
  const sw = read("sw.js");
  assert.match(html, /css\/app\.css\?v=40/);
  assert.match(html, /js\/app\.js\?v=40/);
  assert.match(app, /sw\.js\?v=40/);
  assert.match(sw, /const CACHE_NAME = "reflex-v40"/);
});
