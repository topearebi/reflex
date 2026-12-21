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
  assert.match(app, /card\.style\.setProperty\("--c", `var\(\$\{categoryForLang\(deck\?\.lang\)\}\)`\)/, "each channel row carries the deck's category");
  assert.match(app, /function categoryForLang\(lang\)/, "categoryForLang maps a language to a category token");
  assert.match(app, /return `--category-\$\{\(idx < 0 \? 5 : idx % 6\) \+ 1\}`/, "the category is a ui-themes token, never a raw colour");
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

test("#61: the deck authoring view wears the Console Index identity", () => {
  // Chapter-headed sections.
  assert.match(html, /<h3 class="section-title">\s*<span id="authorCategoryTab" class="ci-tab" aria-hidden="true"><\/span>Deck setup\s*<\/h3>/, "the setup section is a chapter head");
  assert.match(html, /<h3 class="section-title">Cards<\/h3>/, "the cards section is a chapter head");
  // The view is tinted to the deck's language.
  assert.match(app, /#setAuthorCategory\(lang\)/, "the view sets a category from the language");
  assert.match(app, /el\.tabularDeckLang\?\.addEventListener\("change", \(\) => this\.#setAuthorCategory/, "changing the language re-tints the view");
  assert.match(css, /\.author__bar \{ box-shadow: inset 0 -2px 0 var\(--c, var\(--accent\)\)/, "the authoring bar carries the category edge");
  // Monospace numerals.
  assert.match(css, /\.author \.grid-input--unit \{ font-family: var\(--font-mono\)/, "the unit column is monospace");
  assert.match(css, /\.author \.author-fields__count \{ font-family: var\(--font-mono\)/, "the field count is monospace");
  // Ids kept.
  for (const id of ["authorView", "tabularDeckName", "tabularDeckLang", "authorFields", "authorFieldsCount", "deckGridHead", "deckGridTbody", "btnGridSave", "btnAuthorBack"]) {
    assert.ok(html.includes(`id="${id}"`), `#${id} is kept`);
  }
});

test("#62: the celebration is a console readout and the toast stays quiet", () => {
  // Big monospace numerals in an instrument cluster.
  assert.match(css, /\.milestone-stat__value \{[\s\S]*?font-family: var\(--font-mono\)[\s\S]*?color: var\(--accent\)/, "milestone values are big monospace numbers in accent");
  assert.match(css, /\.milestone-stats \{[\s\S]*?gap: 1px[\s\S]*?border: 1px solid var\(--border\)/, "the readout is a hairline cluster");
  // The toast stays quiet: mono only, error still the status colour.
  assert.match(css, /\.toast \{\n  font-family: var\(--font-mono\)/, "the toast uses monospace");
  assert.match(css, /\.toast\.error \{\n  background: var\(--danger\)/, "the error toast keeps the status colour");
  // Copy and ids unchanged.
  assert.match(html, /<h2 id="milestoneTitle">Sprint complete<\/h2>/, "the celebration copy is unchanged");
  for (const id of ["milestoneModal", "milestoneCards", "milestonePace", "milestoneStreak", "btnNextSet", "toast"]) {
    assert.ok(html.includes(`id="${id}"`), `#${id} is kept`);
  }
});

test("#60: Settings and Manage wear the Console Index identity", () => {
  // Chapter heads carry a category tab on Manage → Decks (#60).
  assert.match(html, /id="manageCategoryTab" class="ci-tab"/, "Manage → Decks has a category tab");
  assert.match(app, /el\.manageCategoryTab\.style\.setProperty\("--c", `var\(\$\{categoryForLang\(deck\?\.lang\)\}\)`\)/, "the tab tints to the deck's language");
  // Section titles are chapter heads (tracked uppercase + hairline).
  assert.match(css, /\.sheet \.section-title,\n\.author \.section-title \{[\s\S]*?border-top: 1px solid var\(--border\)/, "section titles get a hairline");
  // The deck summary is a console readout.
  assert.match(html, /id="deckSummaryCard" class="deck-summary-card ci-console"/, "the deck summary is a console readout");
  assert.match(html, /id="deckSummaryMeters" class="ci-meters"/, "the readout carries a meter row");
  assert.match(app, /el\.deckSummaryMeters\.replaceChildren\(/, "renderSettingsDecks fills the readout");
  assert.match(app, /el\.deckSummaryMeters\.replaceChildren\([\s\S]*?#meter\("Cards"[\s\S]*?#meter\("Units"/, "the readout meters cards and units");
  // The tab rail is a ToC-style segment: accent-soft active ground with primary
  // ink (Home's `.is-on` pattern), never accent text on an accent tint.
  assert.match(css, /\.sheet \.tab-button\.is-active,[^}]*background: var\(--accent-soft\) !important;[^}]*color: var\(--text\) !important/, "the active tab uses the accent signal with primary ink");
  // Numeric values are monospace.
  assert.match(css, /\.metric-card__value \{ font-family: var\(--font-mono\)/, "metric values are monospace");
  // The tab bar keeps all four tabs and their 44px height (#51).
  for (const id of ["tabDecks", "tabBackup", "tabSync", "tabCloud", "panelDecks", "panelBackup", "panelSync", "panelCloud", "deckSummaryName", "deckSummaryOrigin", "deckSummaryMetrics", "backupDeckCount", "backupTotalCards", "backupPracticedCount"]) {
    assert.ok(html.includes(`id="${id}"`), `#${id} is kept`);
  }
});
