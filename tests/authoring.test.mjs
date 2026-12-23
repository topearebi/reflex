import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

// #50: deck authoring (New deck and Edit cards) is a full-screen view, not a
// dialog. Inside the old sheet the card grid was a shrinkable flex item with no
// min-height, so it collapsed to its borders (2px) on most screens.

const read = (p) => readFileSync(new URL("../" + p, import.meta.url), "utf8");
const html = read("index.html");
const app = read("js/app.js");
const css = read("css/app.css");
const sw = read("sw.js");

const BUILDER_IDS = [
  "tabularDeckName", "tabularDeckLang", "btnDeckFieldAdd", "deckFieldsList",
  "deckDefaultPrompt", "deckDefaultTarget", "deckDefaultSpeech",
  "btnGridAddCard", "btnGridSplitUnits", "btnGridPasteTSV", "gridPasteArea",
  "gridPasteText", "btnGridApplyPaste", "btnGridCancelPaste",
  "deckGridHead", "deckGridTbody", "btnGridCancel", "btnGridSave", "btnAuthorBack"
];

test("#50 the authoring surface is a full-screen view, not a dialog", () => {
  assert.match(
    html,
    /<section id="authorView" class="author" aria-labelledby="newDeckTitle" hidden>/,
    "the builder must be a full-screen section"
  );
  assert.ok(!html.includes('id="newDeckModal"'), "the old builder dialog must be gone");
  assert.ok(!html.includes("sheet--deck-builder"), "the builder must not be a sheet");
  assert.ok(!/id="authorView"[^>]*role="dialog"/.test(html), "the view must not claim to be a dialog");
  assert.match(html, /id="newDeckTitle"/, "the view must keep its title");
  assert.equal((html.match(/id="authorView"/g) || []).length, 1, "exactly one authoring surface");
});

test("#50 the view takes the whole frame and the app chrome steps aside", () => {
  assert.match(css, /body\[data-view="author"\] \.app \{[^}]*max-width: none/s, "the authoring view must not be width-capped");
  assert.match(css, /body\[data-view="author"\] \.topbar \{ display: none; \}/, "the topbar must step aside");
  assert.match(css, /\.author \{[^}]*flex: 1;[^}]*min-height: 0;/s, "the view must fill the app frame");
  assert.match(app, /document\.body\.dataset\.view = "author"/, "the view must set its own body view");
});

test("#50 the card grid cannot collapse", () => {
  const rule = css.match(/\.author \.deck-grid-container \{[^}]*\}/s);
  assert.ok(rule, "the authoring view must size the card grid");
  assert.match(rule[0], /flex: 1 1 auto/, "the grid must take the free height");
  assert.match(rule[0], /min-height: 240px/, "the grid needs a real minimum height");
  assert.match(rule[0], /max-height: none/, "the fixed 400px cap must be lifted");
});

test("#50 every builder control stays, with phone-sized touch targets", () => {
  for (const id of BUILDER_IDS) {
    assert.ok(html.includes(`id="${id}"`), `#${id} must stay in the authoring view`);
    assert.ok(app.includes(`$("${id}")`), `#${id} must stay bound in js/app.js`);
  }
  assert.match(
    css,
    /\.author \.deck-grid-table input,[\s\S]{0,160}min-height: 44px;/,
    "the grid's inputs need a 44px touch target"
  );
  assert.match(css, /\.author \.chip \{ min-height: 44px; \}/, "the ribbon chips need a 44px touch target");
});

test("#50 all four entry points open the same view", () => {
  for (const token of ["el.btnNewDeckHome", "el.btnNewDeckModal", "el.btnEditCards", "el.btnEditCardsDeck"]) {
    assert.ok(app.includes(token), `${token} must stay an entry point`);
  }
  assert.match(app, /this\.showAuthorView\(\)/, "the builder must open the full-screen view");
  // A dialog lives in the top layer, so it closes before the view shows.
  assert.match(
    app,
    /for \(const dlg of \[el\.practice, el\.manage, el\.settings\]\) \{\s*if \(dlg\?\.open\) dlg\.close\(\);/,
    "the dialogs must close before the view opens"
  );
  assert.match(app, /showAuthorView\(\) \{[\s\S]{0,700}el\.authorView\.hidden = false;/, "the view must be shown by unhiding it");
  assert.ok(!app.includes("el.newDeckModal"), "no code may still reach for the old dialog");
});

test("#50 leaving the view restores the surface and the focus", () => {
  assert.match(app, /el\.btnAuthorBack\?\.addEventListener\("click", \(\) => this\.closeAuthorView\(\)\)/);
  assert.match(app, /el\.btnGridCancel\?\.addEventListener\("click", \(\) => this\.closeAuthorView\(\)\)/);
  assert.match(app, /e\.key !== "Escape"[\s\S]{0,140}closeAuthorView\(\)/, "Escape must leave the view");
  assert.match(app, /closeAuthorView\(\) \{[\s\S]{0,1200}back\.focus\(/, "focus must return to the opener");
  assert.match(app, /_authorReturnView/, "the view must remember which surface it came from");
});

test("#50 the deck-setup block collapses so the cards own the screen", () => {
  assert.match(html, /<details id="authorFields" class="deck-fields author-fields">/, "the setup block must be collapsible");
  assert.ok(!/<details id="authorFields"[^>]*\sopen[>\s]/.test(html), "the setup block must start collapsed");
  assert.match(html, /<summary class="deck-fields__head author-fields__head">/, "the summary must carry both classes");
  assert.match(app, /renderAuthorFieldsCount\(\)/, "the summary must report the field count");
  assert.match(css, /\.author-fields__head::after/, "the summary must show a disclosure marker");
});

test("#50 the release version is v41 across the app, worker and tests", () => {
  assert.match(html, /css\/app\.css\?v=53/);
  assert.match(html, /js\/app\.js\?v=53/);
  assert.match(app, /sw\.js\?v=53/);
  assert.match(sw, /const CACHE_NAME = "reflex-v53"/);
});
