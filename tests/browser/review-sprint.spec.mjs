import { test, expect } from "@playwright/test";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";

// #111: a gated Review sprint deals exactly N cards and stops, uncelebrated, and
// returns to the practice surface. Review banks exposure, never a scored result.
// Both paces are covered: auto (hands-free) and manual.
const HERE = dirname(fileURLToPath(import.meta.url));
const FIXTURE = join(HERE, "fixtures", "review-sprint.json");
const DECK = "Review Sprint Test";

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

async function importDeck(page) {
  await page.setInputFiles("#importFile", FIXTURE);
  await page.waitForFunction(() => {
    const d = JSON.parse(localStorage.getItem("reflex_v3") || "{}").customDecks || {};
    return Boolean(d["review-sprint"]);
  });
}

/** Import, open the deck, pick Review, choose Sprint (size 10) and a pace, start. */
async function startReviewSprint(page, { manual = false } = {}) {
  await importDeck(page);
  await page.locator(".home-deck-entry", { hasText: DECK }).click();
  await expect(page.locator("#practiceModal")).toBeVisible();
  await page.locator('.mode-card[data-mode="review"]').click();
  await expect(page.locator("#paceControl")).toBeVisible();
  if (manual) await page.locator("#paceManual").click();
  await page.locator("#runSprint").click();
  await page.locator("#sprintSize").selectOption("10");
  await page.locator("#btnStart").click();
  await expect(page.locator("#stage")).toBeVisible();
}

/** The persisted exposure and scored-progress maps. */
const readState = (page) =>
  page.evaluate(() => {
    const s = JSON.parse(localStorage.getItem("reflex_v3") || "{}");
    return { seen: Object.keys(s.seen || {}).length, progress: Object.keys(s.progress || {}).length };
  });

test.describe("@ui @drill Review sprint ends at its size, uncelebrated (#111)", () => {
  test("@ui a manual Review sprint to N stops with no summary and returns to the practice surface", async ({ page }) => {
    // The deck holds 4 cards; a size of 10 is clamped to the pool, so N = 4.
    await startReviewSprint(page, { manual: true });

    for (let i = 0; i < 4; i++) {
      // Still mid-sprint before the last advance: the run has not ended early.
      await expect(page.locator("#stage")).toBeVisible();
      await expect(page.locator("#practiceModal")).toBeHidden();
      await page.locator("#btnReviewReveal").click();
      await expect(page.locator("#cardReveal")).toBeVisible();
      await page.locator("#btnReviewNext").click();
    }

    // The fourth advance ended the sprint by itself: the stage is gone, the
    // deck-detail surface is back and no "Sprint complete" summary opened.
    await expect(page.locator("#practiceModal")).toBeVisible({ timeout: 5000 });
    await expect(page.locator("#stage")).toBeHidden();
    await expect(page.locator("#milestoneModal")).toBeHidden();

    const { seen, progress } = await readState(page);
    expect(seen).toBeGreaterThan(0); // exposure was written
    expect(progress).toBe(0); // no scored result
  });

  test("@ui an auto Review sprint to N stops with no summary and returns to the practice surface", async ({ page }) => {
    test.slow();
    await startReviewSprint(page, { manual: false });

    // Auto runs hands-free: it deals the pool once and then ends by itself.
    await expect(page.locator("#practiceModal")).toBeVisible({ timeout: 60000 });
    await expect(page.locator("#stage")).toBeHidden();
    await expect(page.locator("#milestoneModal")).toBeHidden();

    const { seen, progress } = await readState(page);
    expect(seen).toBeGreaterThan(0);
    expect(progress).toBe(0);
  });
});
