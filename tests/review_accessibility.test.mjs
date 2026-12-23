import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

// #117: the Review player's accessibility — the six controls are named and sit
// outside the card's live region, focus is retained across a state change by one
// general rule, and Previous at the first entry uses `aria-disabled` (reachable)
// and ignores activation. The live behaviour is driven by the browser spec
// (tests/browser/review-accessibility.spec.mjs); these are the structural guards.

const read = (p) => readFileSync(new URL("../" + p, import.meta.url), "utf8");
const app = read("js/app.js");
const html = read("index.html");
const css = read("css/app.css");

/** The #card live region's markup, between its opening and closing tags. */
function cardRegion() {
  const start = html.indexOf('<section id="card"');
  assert.ok(start !== -1, "#card exists");
  const end = html.indexOf("</section>", start);
  assert.ok(end !== -1, "#card closes");
  return html.slice(start, end);
}

/* --------------------------------------------- names + the live region (AC1) */

test("#117 the six player controls are named and outside the card live region", () => {
  const card = cardRegion();
  assert.match(card, /aria-live="polite"/, "#card is the live region");
  assert.doesNotMatch(card, /id="reviewControls"/, "the controls are not inside the live region");
  assert.doesNotMatch(card, /id="btnReview/, "no player button is inside the live region");

  assert.match(html, /id="reviewControls"[^>]*role="group"/, "the layer is a labelled group");
  assert.match(html, /id="reviewControls"[^>]*aria-label="Review controls"/, "the group has a name");

  // A native <button> with text has that text as its accessible name.
  assert.match(html, /id="btnReviewReveal"[^>]*>Reveal</, "Reveal is named");
  assert.match(html, /id="btnReviewNext"[^>]*>Next</, "Next is named");
  assert.match(html, /id="btnReviewPrev"[^>]*>Previous</, "Previous is named");
  assert.match(html, /id="btnReviewSkip"[^>]*>Skip</, "Skip is named");
  assert.match(html, /id="btnReviewPause"[^>]*>Pause</, "Pause is named");
  assert.match(html, /id="btnReviewPlay"[^>]*>Play</, "Play is named");
});

test("#117 the DOM order is the focus order the card names", () => {
  // The order is read from the DOM, so markup and focus order cannot drift.
  assert.match(
    app,
    /#reviewControlOrder\(\) \{[\s\S]*?querySelectorAll\("button"\)/,
    "the fallback order is read from the DOM"
  );
  const reveal = html.indexOf('id="btnReviewReveal"');
  const next = html.indexOf('id="btnReviewNext"');
  const prev = html.indexOf('id="btnReviewPrev"');
  const skip = html.indexOf('id="btnReviewSkip"');
  const pause = html.indexOf('id="btnReviewPause"');
  const play = html.indexOf('id="btnReviewPlay"');
  assert.ok(reveal < next && next < prev && prev < skip && skip < pause && pause < play, "DOM order matches");
});

/* ----------------------------------------------------- focus retention (AC2) */

test("#117 focus is retained across a state change by one general rule", () => {
  // The transitions themselves are covered end to end by
  // tests/browser/review-accessibility.spec.mjs; these are the structural guards
  // that the one rule exists and is applied.
  assert.match(app, /#retainReviewFocus\(previousFocus\)/, "the renderer runs the general rule after the state change");
  assert.match(app, /if \(this\.#reviewControlUsable\(previousFocus\)\) return;/, "a usable control keeps focus");
  assert.match(
    app,
    /previousFocus === el\.btnReviewPause \|\| previousFocus === el\.btnReviewPlay/,
    "the Pause/Play pair is special-cased"
  );
  assert.match(app, /\[el\.btnReviewPause, el\.btnReviewPlay\]\.find\(\(b\) => this\.#reviewControlUsable\(b\)\)/, "the pair keeps focus");
  assert.match(
    app,
    /this\.#reviewControlOrder\(\)\.find\(\(b\) => this\.#reviewControlUsable\(b\)\)/,
    "otherwise focus falls to the first usable control"
  );
  // "Usable" means visible, the layer is shown, and it is not inert.
  assert.match(
    app,
    /#reviewControlUsable\(btn\) \{[\s\S]*?btn\.hidden[\s\S]*?this\.el\.reviewControls\?\.hidden[\s\S]*?aria-disabled"\) !== "true"/,
    "usable means visible and not aria-disabled"
  );
});

/* -------------------------------------------------- Previous at the first (AC3) */

test("#117 Previous at the first entry uses aria-disabled and ignores activation", () => {
  assert.match(
    app,
    /el\.btnReviewPrev\.setAttribute\("aria-disabled", String\(!this\.engine\?\.canStepBack\?\.\(\)\)\)/,
    "Previous carries aria-disabled from canStepBack"
  );
  assert.ok(
    !/el\.btnReviewPrev\.disabled/.test(app),
    "Previous never uses the disabled attribute (it would be skipped by Tab)"
  );
  assert.match(
    app,
    /reviewPrev\(\) \{[\s\S]*?if \(!this\.engine\?\.canStepBack\?\.\(\)\) return;[\s\S]*?this\.engine\.stepBack\(\)/,
    "activating a disabled Previous does nothing"
  );
  assert.match(css, /\.review-control\[aria-disabled="true"\]/, "aria-disabled is styled like disabled");
});
