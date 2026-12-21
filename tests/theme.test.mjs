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
  assert.match(sw, /const CACHE_NAME = "reflex-v38"/);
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

test("ui-themes: app CSS has no literal radii or easing curves", () => {
  // Every corner radius (shorthand or longhand) must be token-derived. Unitless
  // 0, 50% circles and 999px pills are conventional shapes, not drift; a calc()
  // is allowed only when it derives from a --radius-* token.
  const declarations = [...css.matchAll(/border[\w-]*radius:\s*([^;}]+)/gi)].map((m) => m[1].trim());
  assert.ok(declarations.length > 0, "the stylesheet declares radii");
  const calc = /calc\((?:[^()]|\([^()]*\))*\)/g;
  for (const value of declarations) {
    const flat = value.replace(calc, (m) => {
      assert.match(m, /var\(--radius[\w-]*\)/, `radius calc "${m}" must derive from a --radius-* token`);
      return "TOKEN";
    });
    for (const part of flat.split(/[\s/]+/).filter(Boolean)) {
      assert.match(part, /^(?:TOKEN|var\(--radius[\w-]*\)|0|50%|999px)$/, `radius "${part}" (in "${value}") must be a --radius-* token`);
    }
  }
  // Easing must be the shared curve. `linear` and `steps()` are functional
  // timing (progress bars, typing loops), not decorative easing, so they stay.
  const bare = css.match(/(?<![\w-])(ease-in-out|ease-out|ease-in|ease)(?![\w-])/i);
  assert.equal(bare, null, `bare easing "${bare && bare[0]}" must be var(--motion-ease)`);
});
