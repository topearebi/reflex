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
  // #reviewControlOrder must list Reveal, Next, Previous, Skip, Pause, Play.
  assert.match(
    app,
    /#reviewControlOrder\(\) \{[\s\S]*?el\.btnReviewReveal, el\.btnReviewNext, el\.btnReviewPrev,\s*el\.btnReviewSkip, el\.btnReviewPause, el\.btnReviewPlay/,
    "the fallback order is Reveal, Next, Previous, Skip, Pause, Play"
  );
  // The markup must carry the same order.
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
  assert.match(app, /const previousFocus = document\.activeElement;/, "the renderer captures the focused control");
  assert.match(app, /el\.reviewControls\.contains\(previousFocus\)/, "it only acts on a player control");
  assert.match(app, /#retainReviewFocus\(previousFocus\)/, "the general rule runs after the state change");

  // A still-usable control keeps focus; otherwise move.
  assert.match(
    app,
    /#retainReviewFocus\(previousFocus\) \{[\s\S]*?if \(this\.#reviewControlUsable\(previousFocus\)\) return;/,
    "a usable control is left focused"
  );
  // The Pause / Play toggle keeps focus on the visible member of the pair.
  assert.match(
    app,
    /previousFocus === el\.btnReviewPause \|\| previousFocus === el\.btnReviewPlay[\s\S]*?\[el\.btnReviewPause, el\.btnReviewPlay\]\.find\(\(b\) => this\.#reviewControlUsable\(b\)\)/,
    "the Pause/Play pair keeps focus"
  );
  // Otherwise the first usable control in DOM order takes focus.
  assert.match(
    app,
    /this\.#reviewControlOrder\(\)\.find\(\(b\) => this\.#reviewControlUsable\(b\)\)[\s\S]*?\.focus\(\{ preventScroll: true \}\)/,
    "focus falls to the first usable control"
  );
  // "Usable" means visible, not hidden by the layer, and not inert.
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
