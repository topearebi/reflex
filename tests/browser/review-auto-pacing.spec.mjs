import { test, expect } from "@playwright/test";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";

// #115: Review's auto pace. The front hold reveals and speaks; the back hold
// advances; Pause/Play stop and resume the loop; a tap reveals/advances early
// while playing; the pacing bar shows only while auto plays.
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

/** Import, open a deck, pick Review (auto by default) and start. */
async function openAutoReview(page, name) {
  await importDecks(page);
  await page.locator(".home-deck-entry", { hasText: name }).click();
  await expect(page.locator("#practiceModal")).toBeVisible();
  await page.locator('.mode-card[data-mode="review"]').click();
  await expect(page.locator("#paceControl")).toBeVisible();
  await page.locator("#btnStart").click();
  await expect(page.locator("#stage")).toBeVisible();
}

/**
 * Open Review and Pause before starting, so the front lands without a timer
 * (deterministic: no race with the 2s front hold). The Pause handler runs on the
 * surface even though the control is hidden there.
 */
async function openPausedAutoReview(page, name) {
  await importDecks(page);
  await page.locator(".home-deck-entry", { hasText: name }).click();
  await expect(page.locator("#practiceModal")).toBeVisible();
  await page.locator('.mode-card[data-mode="review"]').click();
  await expect(page.locator("#paceControl")).toBeVisible();
  await page.evaluate(() => document.getElementById("btnReviewPause").click());
  await page.locator("#btnStart").click();
  await expect(page.locator("#stage")).toBeVisible();
}

const prompt = (page) => page.locator("#cardPrompt").innerText().then((t) => t.trim());

/** Tap the stage away from the bottom controls. */
async function tapStage(page) {
  await page.locator("#sensoryTapSurface").click({ position: { x: 40, y: 40 } });
}

test.describe("@ui @drill Review auto pacing (#115)", () => {
  test("@ui auto Review runs hands-free: the front hold reveals and the back hold advances", async ({ page }) => {
    await openAutoReview(page, "Review Two Cards");
    const first = await prompt(page);
    await expect(page.locator("#pacingBar")).toBeVisible();

    // The front hold reveals the card + audio.
    await expect(page.locator("#cardReveal")).toBeVisible({ timeout: 6000 });
    // The back hold then advances to another card.
    await expect.poll(() => prompt(page), { timeout: 9000 }).not.toBe(first);
  });

  test("@ui Pause stops the loop and Play resumes it", async ({ page }) => {
    test.slow();
    await openAutoReview(page, "Review Two Cards");
    const first = await prompt(page);

    await page.locator("#btnReviewPause").click();
    await expect(page.locator("#pacingBar")).toBeHidden();
    await expect(page.locator("#btnReviewPlay")).toBeVisible();
    await expect(page.locator("#btnReviewPause")).toBeHidden();

    // Nothing hops while paused, even past the auto ceiling.
    await page.waitForTimeout(4500);
    expect(await prompt(page)).toBe(first);

    await page.locator("#btnReviewPlay").click();
    await expect(page.locator("#pacingBar")).toBeVisible();
    await expect.poll(() => prompt(page), { timeout: 9000 }).not.toBe(first);
  });

  test("@ui a tap reveals early while playing; a tap while paused does nothing", async ({ page }) => {
    await openAutoReview(page, "Review Two Cards");

    // Playing on the front: a tap reveals the card at once (ahead of the hold).
    await tapStage(page);
    await expect(page.locator("#cardReveal")).toBeVisible();

    // Pause, then a tap must be inert: no advance and no face change.
    await page.locator("#btnReviewPause").click();
    const stable = await prompt(page);
    const wasRevealed = await page.locator("#cardReveal").isVisible();
    await tapStage(page);
    await page.waitForTimeout(600);
    expect(await prompt(page)).toBe(stable);
    expect(await page.locator("#cardReveal").isVisible()).toBe(wasRevealed);
  });

  test("@ui while auto plays Reveal/Next/Previous are hidden and Skip stays on the front", async ({ page }) => {
    await openAutoReview(page, "Review Two Cards");
    await expect(page.locator("#btnReviewPause")).toBeVisible();
    await expect(page.locator("#btnReviewReveal")).toBeHidden();
    await expect(page.locator("#btnReviewNext")).toBeHidden();
    await expect(page.locator("#btnReviewPrev")).toBeHidden();
    await expect(page.locator("#btnReviewSkip")).toBeVisible();

    // Skip deals a fresh card without revealing it.
    const first = await prompt(page);
    await page.locator("#btnReviewSkip").click();
    await expect(page.locator("#cardReveal")).toBeHidden();
    await expect.poll(() => prompt(page), { timeout: 5000 }).not.toBe(first);
  });

  test("@ui auto-paused offers Reveal/Next/Previous/Skip + Play, and stepping arms no hop", async ({ page }) => {
    test.slow();
    await openPausedAutoReview(page, "Review Two Cards");

    // Paused on the front: the learner gets the full manual set and Play.
    await expect(page.locator("#pacingBar")).toBeHidden();
    await expect(page.locator("#btnReviewPlay")).toBeVisible();
    await expect(page.locator("#btnReviewPause")).toBeHidden();
    await expect(page.locator("#btnReviewReveal")).toBeVisible();
    await expect(page.locator("#btnReviewSkip")).toBeVisible();
    await expect(page.locator("#btnReviewPrev")).toBeVisible();

    // Reveal, then Next: Play stays, Pause stays hidden, Skip hides on revealed.
    await page.locator("#btnReviewReveal").click();
    await expect(page.locator("#cardReveal")).toBeVisible();
    await expect(page.locator("#btnReviewSkip")).toBeHidden();
    await expect(page.locator("#btnReviewPlay")).toBeVisible();
    await expect(page.locator("#btnReviewPause")).toBeHidden();
    await page.locator("#btnReviewNext").click();
    // Previous steps back through the history while still paused.
    await page.locator("#btnReviewPrev").click();

    // Nothing hops while paused, even past the auto ceiling.
    const stable = await prompt(page);
    await page.waitForTimeout(4500);
    expect(await prompt(page)).toBe(stable);
    await expect(page.locator("#btnReviewPlay")).toBeVisible();
  });

  test("@ui a tap on the front while paused does nothing", async ({ page }) => {
    await openPausedAutoReview(page, "Review Two Cards");
    await expect(page.locator("#cardReveal")).toBeHidden();
    await tapStage(page);
    await page.waitForTimeout(400);
    await expect(page.locator("#cardReveal")).toBeHidden();
  });
});
