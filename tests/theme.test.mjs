import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const read = (path) => readFileSync(new URL("../" + path, import.meta.url), "utf8");
const index = read("index.html");
const css = read("css/app.css");
const app = read("js/app.js");
const sw = read("sw.js");
const themeConfig = JSON.parse(read("theme.config.json"));

test("ui-themes: Monograph is the app default in the head and theme config", () => {
  assert.equal(themeConfig.app, "reflex");
  assert.equal(themeConfig.defaultTheme, "monograph");
  assert.equal(themeConfig.motionProfile, "reflex");
  assert.match(index, /theme-init\.js/);
  assert.match(index, /data-app-default="monograph"/);
});

test("ui-themes: pre-paint runs before the token sheet and the app sheet", () => {
  const init = index.indexOf("vendor/ui-themes/js/theme-init.js");
  const tokens = index.indexOf("vendor/ui-themes/themes/all.css");
  const appCss = index.search(/css\/app\.css\?v=\d+/);
  assert.ok(init > -1 && tokens > init && appCss > tokens);
  assert.match(index, /data-motion-profile="reflex"/);
});

test("ui-themes: the app mounts the shared engine and appearance view", () => {
  assert.match(app, /theme-engine\.js/);
  assert.match(app, /mountAppearance\(this\.theme/);
  assert.match(app, /this\.theme\.init\(\)/);
});

test("ui-themes: the service worker precaches the runtime and tokens", () => {
  assert.match(sw, /const CACHE_NAME = "reflex-v31"/);
  for (const asset of [
    "js/theme-init.js",
    "themes/all.css",
    "themes/manifest.json",
    "js/resolve.js",
    "js/theme-engine.js",
    "js/appearance.js"
  ]) {
    assert.ok(sw.includes("vendor/ui-themes/" + asset), asset);
  }
  assert.match(sw, /precacheThemeTokens/);
});

test("ui-themes: app CSS consumes tokens, with no raw colour values", () => {
  assert.doesNotMatch(css, /#[0-9a-fA-F]{3}(?:[0-9a-fA-F]{3})?\b/);
  assert.doesNotMatch(css, /rgba?\(/);
});
