import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

// #51: the Manage sheet's four sub-tabs must all be visible on a narrow phone.
// The bar used to scroll horizontally, leaving a tab off-screen.

const read = (p) => readFileSync(new URL("../" + p, import.meta.url), "utf8");
const html = read("index.html");
const app = read("js/app.js");
const css = read("css/app.css");

test("#51 every tab button keeps a 44px touch target and may shrink", () => {
  const rule = css.match(/\.tab-button \{[^}]*\}/s);
  assert.ok(rule, "the tab-button rule must exist");
  assert.match(rule[0], /min-height: var\(--tap\)/, "the tabs need a 44px touch height");
  assert.match(rule[0], /min-width: 0/, "the buttons must be allowed to shrink");
});

test("#51 a narrow viewport wraps the labels instead of scrolling a tab away", () => {
  const media = css.match(/@media \(max-width: 430px\) \{[\s\S]{0,400}?\n\}/);
  assert.ok(media, "there must be a narrow-width rule for the tab bar");
  assert.match(media[0], /\.tab-button \{[\s\S]*white-space: normal/, "labels must wrap at narrow widths");
  assert.match(media[0], /line-height: 1\.15/, "wrapped labels need a tight line height");
  // #17 removed sub-12px text; the labels must not creep back under it.
  const size = media[0].match(/font-size: ([\d.]+)rem/);
  assert.ok(size && Number(size[1]) >= 0.75, "the narrow label must stay at or above 12px");
});

test("#51 the four tabs and their wiring stay", () => {
  for (const id of ["tabDecks", "tabBackup", "tabSync", "tabCloud"]) {
    assert.ok(html.includes(`id="${id}"`), `#${id} must stay`);
    assert.ok(app.includes(`this.switchManageTab("${id}")`), `#${id} must stay wired`);
  }
  assert.match(html, /<div class="tablist" role="tablist">/, "the tablist pattern must stay");
  assert.match(app, /switchManageTab\(tabId\)/, "the switch must stay");
});
