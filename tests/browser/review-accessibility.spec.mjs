import { test, expect } from "@playwright/test";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";
import { expectFocused } from "./helpers.mjs";

// #117: the Review player's accessibility. The six controls are named and sit
// outside the card's live region; focus is retained across a state change by one
// general rule (hide or disable -> first usable control in DOM order, except the
// Pause/Play pair); Previous at the first entry uses aria-disabled and ignores
// activation. Each state is checked on its own (manual, auto-playing,
// auto-paused), never a single impossible pass.
const HERE = dirname(fileURLToPath(import.meta.url));
const FIXTURE = join(HERE, "fixtures", "review-player.json");

let errors;
test.beforeEach(async ({ page }) => {
  errors = [];
  page.on("pageerror", (e) => errors.push(`pageerror: ${e.message}`));
  page.on("console", (msg) => {
    if (msg.type() === "error") errors.push(`console.error: ${msg.text()}`);
  });
  await page.goto("/");
  await expect(page.locator(".home-deck-entry").first()).toBeVisible({ timeout: 15000 });
});

test.afterEach(async () => {
  expect(errors).toEqual([]);
});

async function importDecks(page) {
  await page.setInputFiles("#importFile", FIXTURE);
  await page.waitForFunction(() => {
    const d = JSON.parse(localStorage.getItem("reflex_v3") || "{}").customDecks || {};
    return Boolean(d["review-one"] && d["review-two"] && d["review-sentence"]);
  });
}

/**
 * Set the Review holds (seconds) through the real Settings surface (#116), using
 * the custom preset because the built-in presets cap at Slow (5s).
 */
async function setCustomHolds(page, { front, afterSpeech, silent }) {
  await page.locator("#btnSettings").click();
  await expect(page.locator("#settingsModal")).toBeVisible();
  await page.locator("#reviewPacingPreset").selectOption("custom");
  const values = { reviewPacingFront: front, reviewPacingAfterSpeech: afterSpeech, reviewPacingSilent: silent };
  for (const [id, value] of Object.entries(values)) {
    await page.locator(`#${id}`).fill(String(value));
    await page.locator(`#${id}`).blur();
  }
  await page.locator("#settingsModal [data-close]").click();
  await expect(page.locator("#settingsModal")).toBeHidden();
}

/** A 15s hold in every slot, so an auto-playing card never advances mid-test. */
const chooseSlowPacing = (page) => setCustomHolds(page, { front: 15, afterSpeech: 15, silent: 15 });

/** Import, open a deck, pick Review, choose the pace and Start. */
async function openReview(page, name, { manual = true, slow = false } = {}) {
  await importDecks(page);
  if (slow) await chooseSlowPacing(page);
  await page.locator(".home-deck-entry", { hasText: name }).click();
  await expect(page.locator("#practiceModal")).toBeVisible();
  await page.locator('.mode-card[data-mode="review"]').click();
  await expect(page.locator("#paceControl")).toBeVisible();
  if (manual) await page.locator("#paceManual").click();
  await page.locator("#btnStart").click();
  await expect(page.locator("#stage")).toBeVisible();
}

/** Start auto Review (slow) and Pause the running loop on the stage. */
async function openPausedAutoReview(page, name) {
  await openReview(page, name, { manual: false, slow: true });
  await expect(page.locator("#btnReviewPause")).toBeVisible();
  await page.locator("#btnReviewPause").click();
  await expect(page.locator("#btnReviewPlay")).toBeVisible();
}

const barDuration = (page) =>
  page.evaluate(() =>
    getComputedStyle(document.querySelector(".pacing-countdown-bar__fill")).animationDuration
  );

/**
 * Tab into the player from the safety-lock glyph (the focusable just before the
 * layer) and collect the ids of the player controls reached, in order. Hidden
 * controls are skipped by the browser, so this is the Tab order a screen-reader
 * user would walk — the first control is reached by Tab, not by `.focus()`.
 */
async function tabThroughControls(page) {
  await page.locator("#safetyLockGlyph").focus();
  const order = [];
  let entered = false;
  for (let i = 0; i < 12; i += 1) {
    await page.keyboard.press("Tab");
    const id = await page.evaluate(() => document.activeElement?.id || "");
    if (id.startsWith("btnReview")) {
      entered = true;
      order.push(id);
    } else if (entered || i > 5) {
      break;
    }
  }
  return order;
}

test.describe("@ui @drill Review player accessibility (#117)", () => {
  test("@ui the six controls are named and sit outside the card live region", async ({ page }) => {
    await openReview(page, "Review Two Cards");

    // The live region carries the card, never a control name (R15).
    const cardText = await page.locator("#card").innerText();
    for (const label of ["Reveal", "Cue", "Next", "Previous", "Skip", "Pause", "Play"]) {
      expect(cardText).not.toContain(label);
    }
    // The controls are outside it.
    expect(await page.locator("#card #reviewControls").count()).toBe(0);

    // Every control is a native <button> whose visible text is its name. The
    // primary control toggles its label with the face (#118).
    const front = await page.$$eval("#reviewControls button", (btns) =>
      Object.fromEntries(btns.map((b) => [b.id, b.textContent.trim()]))
    );
    expect(front).toEqual({
      btnReviewReveal: "Reveal",
      btnReviewNext: "Next",
      btnReviewPrev: "Previous",
      btnReviewSkip: "Skip",
      btnReviewPause: "Pause",
      btnReviewPlay: "Play"
    });

    await page.locator("#btnReviewReveal").click();
    await expect(page.locator("#cardReveal")).toBeVisible();
    await expect(page.locator("#btnReviewReveal")).toHaveText("Cue");
    // The revealed live region still carries the card, never the control name.
    expect(await page.locator("#card").innerText()).not.toContain("Cue");
    await expect(page.getByRole("group", { name: "Review controls" })).toHaveCount(1);
  });

  test("@ui Tab reaches the controls in the manual states", async ({ page }) => {
    await openReview(page, "Review Two Cards");
    // Manual, front: Reveal, Previous (aria-disabled, still reachable), Skip.
    expect(await tabThroughControls(page)).toEqual(["btnReviewReveal", "btnReviewPrev", "btnReviewSkip"]);

    await page.locator("#btnReviewReveal").click();
    await expect(page.locator("#cardReveal")).toBeVisible();
    // Manual, revealed: the primary control is now Cue and stays reachable
    // (#118), then Next and Previous.
    expect(await tabThroughControls(page)).toEqual(["btnReviewReveal", "btnReviewNext", "btnReviewPrev"]);
  });

  test("@ui Tab reaches the controls while auto plays", async ({ page }) => {
    await openReview(page, "Review Two Cards", { manual: false, slow: true });
    // Auto, playing, front: Skip and Pause only. The 15s hold guarantees the card
    // is still on its front while the test steps the controls.
    await expect(page.locator("#pacingBar")).toBeVisible();
    expect(await barDuration(page)).toBe("15s");
    expect(await tabThroughControls(page)).toEqual(["btnReviewSkip", "btnReviewPause"]);

    // Reach auto-playing revealed deterministically: pause, reveal, play.
    await page.locator("#btnReviewPause").click();
    await page.locator("#btnReviewReveal").click();
    await expect(page.locator("#cardReveal")).toBeVisible();
    await page.locator("#btnReviewPlay").click();
    await expect(page.locator("#btnReviewPause")).toBeVisible();
    // Auto-playing revealed is Pause only.
    expect(await tabThroughControls(page)).toEqual(["btnReviewPause"]);
  });

  test("@ui Tab reaches the controls when auto is paused", async ({ page }) => {
    await openPausedAutoReview(page, "Review Two Cards");
    // Auto, paused, front: Reveal, Previous, Skip, Play.
    expect(await tabThroughControls(page)).toEqual([
      "btnReviewReveal", "btnReviewPrev", "btnReviewSkip", "btnReviewPlay"
    ]);

    await page.locator("#btnReviewReveal").click();
    await expect(page.locator("#cardReveal")).toBeVisible();
    // Auto, paused, revealed: Next, Previous, Play.
    expect(await tabThroughControls(page)).toEqual(["btnReviewNext", "btnReviewPrev", "btnReviewPlay"]);
  });

  test("@ui activating Cue keeps focus; a control that hides moves it by the rule", async ({ page }) => {
    await openReview(page, "Review Two Cards");
    // The primary control stays usable across the toggle, so focus stays on it
    // (#118): Reveal -> Cue -> Reveal.
    await page.locator("#btnReviewReveal").focus();
    await page.locator("#btnReviewReveal").press("Enter");
    await expect(page.locator("#cardReveal")).toBeVisible();
    await expect(page.locator("#btnReviewReveal")).toHaveText("Cue");
    await expectFocused(page.locator("#btnReviewReveal"));
    await page.keyboard.press("Enter");
    await expect(page.locator("#cardReveal")).toBeHidden();
    await expect(page.locator("#btnReviewReveal")).toHaveText("Reveal");
    await expectFocused(page.locator("#btnReviewReveal"));

    // Next deals the second card; on its front there is no forward entry, so
    // Next hides and focus moves on to the first usable control, Reveal.
    await page.locator("#btnReviewReveal").click();
    await expect(page.locator("#cardReveal")).toBeVisible();
    await page.locator("#btnReviewNext").focus();
    await expectFocused(page.locator("#btnReviewNext"));
    await page.locator("#btnReviewNext").press("Enter");
    await expect(page.locator("#cardReveal")).toBeHidden();
    await expect(page.locator("#btnReviewNext")).toBeHidden();
    await expectFocused(page.locator("#btnReviewReveal"));
  });

  test("@ui activating a control that disables moves focus, and Skip keeps it", async ({ page }) => {
    await openReview(page, "Review Two Cards");
    // Reveal the first card, then step to the second. On its front Previous is
    // enabled (aria-disabled false): canStepBack() is true.
    await page.locator("#btnReviewReveal").click();
    await page.locator("#btnReviewNext").click();
    await expect(page.locator("#cardReveal")).toBeHidden();
    await expect(page.locator("#btnReviewPrev")).toHaveAttribute("aria-disabled", "false");

    // Previous is enabled and steps back to the first entry, where it disables;
    // focus then leaves it for the first usable control, Reveal.
    await page.locator("#btnReviewPrev").focus();
    await expectFocused(page.locator("#btnReviewPrev"));
    await page.locator("#btnReviewPrev").press("Enter");
    await expect(page.locator("#cardReveal")).toBeHidden();
    await expect(page.locator("#btnReviewPrev")).toHaveAttribute("aria-disabled", "true");
    await expectFocused(page.locator("#btnReviewReveal"));

    // A control that stays usable keeps focus through a real re-render: Skip
    // deals a fresh card (the prompt changes) and stays focused.
    const before = await page.locator("#cardPrompt").innerText();
    await page.locator("#btnReviewSkip").focus();
    await page.locator("#btnReviewSkip").press("Enter");
    await expect.poll(() => page.locator("#cardPrompt").innerText(), { timeout: 5000 }).not.toBe(before);
    await expectFocused(page.locator("#btnReviewSkip"));
  });

  test("@ui an auto-reveal that hides a focused Skip moves focus to Pause", async ({ page }) => {
    // A short front hold so the auto-reveal fires while Skip has focus.
    await setCustomHolds(page, { front: 2, afterSpeech: 15, silent: 15 });
    await openReview(page, "Review Two Cards", { manual: false });
    await expect(page.locator("#pacingBar")).toBeVisible();

    await page.locator("#btnReviewSkip").focus();
    await expectFocused(page.locator("#btnReviewSkip"));
    // The front hold reveals the card; Skip is hidden on a revealed card, so the
    // one rule moves focus to the only usable control, Pause.
    await expect(page.locator("#cardReveal")).toBeVisible({ timeout: 6000 });
    await expectFocused(page.locator("#btnReviewPause"));
  });

  test("@ui the Pause / Play toggle keeps focus", async ({ page }) => {
    await openReview(page, "Review Two Cards", { manual: false, slow: true });
    await expect(page.locator("#btnReviewPause")).toBeVisible();
    expect(await barDuration(page)).toBe("15s");
    await page.locator("#btnReviewPause").focus();
    await page.locator("#btnReviewPause").press("Enter");
    await expect(page.locator("#btnReviewPlay")).toBeVisible();
    await expectFocused(page.locator("#btnReviewPlay"));

    await page.locator("#btnReviewPlay").press("Enter");
    await expect(page.locator("#btnReviewPause")).toBeVisible();
    await expectFocused(page.locator("#btnReviewPause"));
  });

  test("@ui Previous at the first entry is aria-disabled, reachable and inert", async ({ page }) => {
    await openReview(page, "Review Two Cards");
    const first = await page.locator("#cardPrompt").innerText();

    const prev = page.locator("#btnReviewPrev");
    await expect(prev).toHaveAttribute("aria-disabled", "true");
    // Reachable: focus it directly and it holds focus.
    await prev.focus();
    await expectFocused(prev);
    // Activating it does nothing (no move, no reveal). Playwright's own
    // actionability treats aria-disabled as disabled, so drive it the way a
    // browser does: keyboard Enter, keyboard Space and a raw click event.
    await page.keyboard.press("Enter");
    await page.keyboard.press("Space");
    await page.evaluate(() => document.getElementById("btnReviewPrev").click());
    await page.waitForTimeout(300);
    expect(await page.locator("#cardPrompt").innerText()).toBe(first);
    await expect(page.locator("#cardReveal")).toBeHidden();
  });

  test("@ui the accessibility tree exposes the controls and keeps the live region clean", async ({ page }) => {
    // Manual, front.
    await openReview(page, "Review Two Cards");
    let controlsTree = await page.locator("#reviewControls").ariaSnapshot();
    expect(controlsTree).toContain('group "Review controls"');
    expect(controlsTree).toContain('button "Reveal"');
    expect(controlsTree).toContain('button "Skip"');
    // aria-disabled keeps Previous in the tree as a disabled button (not removed).
    expect(controlsTree).toMatch(/button "Previous" \[disabled\]/);
    expect(controlsTree).not.toContain('button "Next"'); // no forward entry yet
    expect(controlsTree).not.toContain('button "Pause"');
    expect(controlsTree).not.toContain('button "Play"');

    // Manual, revealed: Next and Previous, and a clean card live region.
    await page.locator("#btnReviewReveal").click();
    await expect(page.locator("#cardReveal")).toBeVisible();
    controlsTree = await page.locator("#reviewControls").ariaSnapshot();
    expect(controlsTree).toContain('button "Cue"'); // the primary control toggles (#118)
    expect(controlsTree).toContain('button "Next"');
    expect(controlsTree).toMatch(/button "Previous" \[disabled\]/); // still the first entry
    expect(controlsTree).not.toContain('button "Reveal"');
    expect(controlsTree).not.toContain('button "Skip"');
    const revealedCard = await page.locator("#card").ariaSnapshot();
    expect(revealedCard).toContain("Answer"); // the reveal block is exposed
    for (const name of ["Reveal", "Next", "Previous", "Skip", "Pause", "Play"]) {
      expect(revealedCard).not.toContain(`"${name}"`);
    }
  });

  test("@ui the accessibility tree exposes the auto controls in each auto state", async ({ page }) => {
    // Auto, playing, front: Pause and Skip.
    await openReview(page, "Review Two Cards", { manual: false, slow: true });
    await expect(page.locator("#pacingBar")).toBeVisible();
    expect(await barDuration(page)).toBe("15s");
    let tree = await page.locator("#reviewControls").ariaSnapshot();
    expect(tree).toContain('group "Review controls"');
    expect(tree).toContain('button "Pause"');
    expect(tree).toContain('button "Skip"');
    for (const name of ["Reveal", "Next", "Previous", "Play"]) expect(tree).not.toContain(`button "${name}"`);

    // Auto, paused, front: Reveal, Previous (disabled), Skip, Play.
    await page.locator("#btnReviewPause").click();
    await expect(page.locator("#btnReviewPlay")).toBeVisible();
    tree = await page.locator("#reviewControls").ariaSnapshot();
    expect(tree).toContain('button "Reveal"');
    expect(tree).toMatch(/button "Previous" \[disabled\]/);
    expect(tree).toContain('button "Skip"');
    expect(tree).toContain('button "Play"');
    for (const name of ["Next", "Pause"]) expect(tree).not.toContain(`button "${name}"`);

    // Auto, paused, revealed: Next, Previous (disabled), Play.
    await page.locator("#btnReviewReveal").click();
    await expect(page.locator("#cardReveal")).toBeVisible();
    tree = await page.locator("#reviewControls").ariaSnapshot();
    expect(tree).toContain('button "Next"');
    expect(tree).toMatch(/button "Previous" \[disabled\]/);
    expect(tree).toContain('button "Play"');
    for (const name of ["Reveal", "Skip", "Pause"]) expect(tree).not.toContain(`button "${name}"`);

    // Auto, playing, revealed: Pause only.
    await page.locator("#btnReviewPlay").click();
    await expect(page.locator("#btnReviewPause")).toBeVisible();
    tree = await page.locator("#reviewControls").ariaSnapshot();
    expect(tree).toContain('button "Pause"');
    for (const name of ["Reveal", "Next", "Previous", "Skip", "Play"]) expect(tree).not.toContain(`button "${name}"`);
  });
});
