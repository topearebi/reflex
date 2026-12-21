import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

// The Console Index identity (#58) extended to the practice surface (#59).
const read = (path) => readFileSync(new URL("../" + path, import.meta.url), "utf8");
const html = read("index.html");
const css = read("css/app.css");
const app = read("js/app.js");

test("#59: the practice surface opens with a console deck header", () => {
  // The deck-detail head is a console block: eyebrow, script title, meter readout.
  assert.match(html, /class="deck-detail-head ci-console"/, "the deck-detail head is a console block");
  assert.match(html, /class="ci-eyebrow">Current deck</, "the console carries a Current deck eyebrow");
  assert.match(html, /id="deckMeters" class="ci-meters"/, "the console carries a meter readout");
  // The deck title is set in the deck's own script.
  assert.match(app, /setAttr\(el\.deckDetailName, "lang", deck\?\.lang/, "the title carries the deck's lang");
  assert.match(app, /#renderDeckMeters\(deck\)/, "renderPractice fills the meter readout");
  // Meter labels: mastery, cards, exposure.
  assert.match(app, /this\.#meter\("Mastery"/, "the first meter is mastery");
  assert.match(app, /this\.#meter\("Cards"/, "the second meter is cards");
  assert.match(app, /this\.#meter\("Exposure"/, "the third meter is exposure");
  assert.match(app, /store\.exposureOf\(cards\)/, "exposure comes from the #26 track");
});

test("#59: the meter readout is a monospace instrument cluster", () => {
  assert.match(css, /\.ci-meters \{/, "the meter row is styled");
  assert.match(css, /\.ci-meter__v \{[^}]*font-family: var\(--font-mono\)/, "meter values are monospace");
});

test("#59: mode cards are channel rows with a category tick", () => {
  assert.match(css, /\.sheet \.mode-card::before \{[\s\S]*?background: var\(--c, var\(--accent\)\)/, "a mode card gets a category tick");
  assert.match(css, /\.sheet \.mode-card__tag \{ font-family: var\(--font-mono\)/, "mode tags are monospace");
  assert.match(app, /card\.style\.setProperty\("--c", categoryForLang\(deck\?\.lang\)\)/, "each channel row carries the deck's category");
  assert.match(app, /function categoryForLang\(lang\)/, "categoryForLang maps a language to a category token");
  assert.match(app, /return `var\(--category-\$\{n\}\)`/, "the category is a ui-themes token, never a raw colour");
});

test("#59: units render as wide numbered rows under chapter heads", () => {
  assert.match(app, /head\.className = "unit-group__head ci-chapter"/, "each unit group has a chapter head");
  assert.match(app, /num\.textContent = String\(\+\+groupIndex\)\.padStart\(2, "0"\)/, "chapter heads are numbered");
  assert.match(app, /unitNum\.className = "unit__num"/, "each unit row is numbered");
  assert.match(app, /tile\.append\(unitNum, name, count, preview, bar\)/, "the number is part of the unit row");
  assert.match(css, /\.sheet \.unit-grid \{ grid-template-columns: 1fr/, "the unit grid is a single wide column");
});

test("#59: element ids and behaviour are unchanged", () => {
  for (const id of ["deckDetailName", "deckDetailMeta", "routeList", "routeAbsent", "unitList", "modeSelect", "roleFrontSelect", "roleBackSelect", "btnStart", "btnKidStart"]) {
    assert.ok(html.includes(`id="${id}"`), `#${id} is kept`);
  }
  // The unit tile still toggles and still reports its pressed state.
  assert.match(app, /tile\.setAttribute\("aria-pressed", String\(on\)\)/, "unit tiles keep aria-pressed");
  assert.match(app, /store\.toggleUnits\(\[key\], now\)/, "unit tiles still toggle their unit");
  assert.match(app, /updateStartButton\(\)/, "the Start button is still updated");
  // The single strictness control still lists the deck's modes.
  assert.match(app, /modesForDeck\(deck\)/, "the strictness control is unchanged");
  // The drill is untouched.
  assert.ok(!css.includes(".sheet .stage"), "no practice-surface rule reaches the drill stage");
});
