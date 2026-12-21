import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const read = (path) => readFileSync(new URL("../" + path, import.meta.url), "utf8");
const index = read("index.html");
const app = read("js/app.js");
const css = read("css/app.css");

/* =========================================================================
   #16 Console Index — the Home identity (Impulse console + Index library)
   ========================================================================= */

test("#16 the console markup: eyebrow, display title, demo, CTA, kbd hint, meters", () => {
  assert.match(index, /id="quickResumeHero" class="console"/, "the hero is the console");
  assert.match(index, /class="console__eyebrow">Current deck</, "the eyebrow reads Current deck");
  assert.match(index, /id="heroTitle" class="console__title"/, "the deck title is the console display type");
  assert.match(index, /class="console__demo"/, "the console carries the zero-Enter demo");
  assert.match(index, /class="console__demo-prompt" lang="zh-Hans">我</, "the demo prompt is the Mandarin glyph");
  assert.match(index, /class="console__demo-typed">wo3</, "the demo types the pinyin answer");
  assert.match(index, /class="console__demo-flash">Advance</, "the demo shows the ADVANCE cue");
  assert.match(index, /id="btnQuickResume"/, "the Start/Resume CTA id is unchanged");
  assert.match(index, /id="heroKbdHint"/, "the ↵ to start hint id is unchanged");
  assert.match(index, /id="meterMastery"/, "the mastery meter is present");
  assert.match(index, /id="meterCards"/, "the cards meter is present");
  assert.match(index, /id="meterStreak"/, "the streak meter is present");
});

test("#16 the demo caption and the meter row are decorative/duplicated, not announced twice", () => {
  assert.match(index, /it advances on its own\. No Enter\./, "the caption explains zero-Enter");
  // The demo and the meters duplicate values announced elsewhere: aria-hidden.
  assert.match(index, /class="console__demo" aria-hidden="true"/, "the demo is aria-hidden");
  assert.match(index, /class="console__meters" aria-hidden="true"/, "the meter row is aria-hidden");
});

test("#16 the table-of-contents nav is present and filled by JS", () => {
  assert.match(index, /id="homeContents" class="home-contents"/, "index.html carries the contents nav");
  assert.match(index, /id="homeContentsList" class="home-contents__list"/, "the contents list is present");
  assert.match(app, /renderContentsItem\(/, "app.js renders the contents items");
  assert.match(app, /link\.href = `#home-chapter-\$\{index \+ 1\}`/, "each item links to its chapter anchor");
  assert.match(app, /id = `home-chapter-\$\{index \+ 1\}`/, "each chapter has a matching anchor id");
});

test("#16 the library renders numbered language chapters with index entries", () => {
  assert.match(app, /renderDeckChapter\(/, "app.js renders chapters");
  assert.match(app, /home-deck-chapter__num/, "a chapter carries its number");
  assert.match(app, /home-deck-chapter__ghost/, "a chapter carries its script watermark");
  assert.match(app, /renderDeckEntry\(/, "app.js renders entries");
  assert.match(app, /home-deck-entry__dots/, "an entry carries the dotted leader");
  assert.match(app, /home-deck-entry__mastery/, "an entry carries the mono mastery figure");
  assert.match(app, /deckModeHint\(deck\)/, "an entry carries the compact mode hint");
});

test("#16 #27 outcomes preserved: grouping order, current mark, Start/Resume, keyboard resume", () => {
  // Grouped by language in LANGS order, with the mixed bucket last.
  assert.match(app, /const ordered = LANGS\.slice\(1\)\.map/, "groups follow the LANGS order");
  assert.match(app, /lang === MIXED_GROUP \|\| !ordered\.includes\(lang\)/, "the mixed bucket goes last");
  // Current deck marked programmatically and visibly.
  assert.match(app, /entry\.setAttribute\("aria-current", "true"\)/, "the current entry sets aria-current");
  assert.match(app, /cur\.textContent = "Current"/, "the current entry shows the Current mark");
  // Start vs Resume from progress, unchanged.
  assert.match(app, /store\.hasProgress\(deck\.id\) \? "Resume" : "Start"/, "Start/Resume comes from hasProgress");
  // Keyboard resume and live re-render stay wired.
  assert.match(app, /document\.addEventListener\("keydown"/, "the Enter-to-start handler stays");
  assert.match(app, /this\.renderHomeHub\(\)/, "Home re-renders on deck-changed");
});

test("#16 a stable --category-* token is assigned per language, from tokens only", () => {
  assert.match(app, /function categoryForLang\(lang\)/, "a category mapper exists");
  assert.match(app, /--category-\$\{\(idx < 0 \? 5 : idx % 6\) \+ 1\}/, "categories cycle the six role tokens");
  assert.match(app, /nativeLanguageName\(/, "native names are mapped for the chapter/rail");
  // No app-local palette: category colours come from the token names, not values.
  assert.doesNotMatch(app, /#[0-9a-fA-F]{3,6}\b/, "app.js must not carry raw colours");
});

test("#16 the flat deck wall is gone; #stage is untouched", () => {
  assert.ok(!index.includes("home-deck-card"), "index.html must not keep the flat card class");
  assert.ok(!app.includes("home-deck-card"), "app.js must not keep the flat card class");
  assert.ok(!app.includes("renderDeckGroups"), "the old flat grouping helper is gone");
  // The drill surface is unchanged.
  assert.match(index, /<main id="stage"/, "#stage stays in the markup");
});

test("#16 motion is CSS-only, confined to the console, and static under reduced motion", () => {
  assert.match(css, /@keyframes homeDemoType/, "the typing loop is CSS keyframes");
  assert.match(css, /@keyframes homeDemoFlash/, "the ADVANCE flash is CSS keyframes");
  assert.match(css, /\.console__demo-typed/, "the demo animation is scoped to the console");
  // The reduced-motion block holds the final frame.
  const reduced = css.slice(css.indexOf("@media (prefers-reduced-motion: reduce)"));
  assert.match(reduced, /\.console__demo-typed \{ width: 3ch; animation: none; \}/, "typing stops under reduced motion");
  assert.match(reduced, /\.console__demo-flash \{ opacity: 1; animation: none; \}/, "the cue is static under reduced motion");
  // No raw motion values leaked outside a token: the duration is a literal by design.
  assert.doesNotMatch(css, /animation: homeDemoType [^;]*var\(--motion/, "the loop is not token-scaled into a strobe");
});
