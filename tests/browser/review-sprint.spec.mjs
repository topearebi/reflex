import { test, expect } from "@playwright/test";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";

// #111: a gated Review sprint deals exactly N cards and stops, uncelebrated, and
// returns to the practice surface. Review banks exposure, never a scored result.
// Both paces are covered: auto (hands-free) and manual.
//
// The fixture deck holds 12 cards, so a Sprint size of 10 gives N = 10 with two
// cards left in the pool: stopping at 10 (not at the pool) is observable. The
// number of deals is counted by watching #cardPrompt re-render; the app only
// renders a new prompt on a deal, and consecutive deals never repeat.
const HERE = dirname(fileURLToPath(import.meta.url));
const FIXTURE = join(HERE, "fixtures", "review-sprint.json");
const DECK = "Review Sprint Test";
const N = 10; // Sprint size 10, pool 12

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

/** Counts distinct #cardPrompt renders (one per deal) from now on. */
async function countPromptRenders(page) {
  await page.evaluate(() => {
    const el = document.getElementById("cardPrompt");
    window.__renders = 0;
    let last = el.textContent;
    window.__rendersObserver = new MutationObserver(() => {
      const now = el.textContent;
      if (now !== last) {
        last = now;
        window.__renders++;
      }
    });
    window.__rendersObserver.observe(el, { childList: true, subtree: true, characterData: true });
  });
}

const promptRenders = (page) => page.evaluate(() => window.__renders);

/** Import, open the deck, pick Review, choose Sprint (size 10) and a pace, start. */
async function startReviewSprint(page, { manual = false } = {}) {
  await importDeck(page);
  await page.locator(".home-deck-entry", { hasText: DECK }).click();
  await expect(page.locator("#practiceModal")).toBeVisible();
  await page.locator('.mode-card[data-mode="review"]').click();
  await expect(page.locator("#paceControl")).toBeVisible();
  // Select the pace explicitly rather than relying on the default.
  await page.locator(manual ? "#paceManual" : "#paceAuto").click();
  await page.locator("#runSprint").click();
  await page.locator("#sprintSize").selectOption("10");
  await countPromptRenders(page);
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
  test("@ui a manual Review sprint deals exactly N, stops with no summary, and returns to the practice surface", async ({ page }) => {
    await startReviewSprint(page, { manual: true });

    for (let i = 0; i < N; i++) {
      // Mid-sprint before the last advance: the run has not ended early.
      await expect(page.locator("#stage")).toBeVisible();
      await expect(page.locator("#practiceModal")).toBeHidden();
      await page.locator("#btnReviewReveal").click();
      await expect(page.locator("#cardReveal")).toBeVisible();
      await page.locator("#btnReviewNext").click();
    }

    // The Nth advance ended the sprint by itself, with 2 cards still in the pool:
    // the stage is gone, the deck-detail surface is back and no summary opened.
    await expect(page.locator("#practiceModal")).toBeVisible({ timeout: 5000 });
    await expect(page.locator("#stage")).toBeHidden();
    await expect(page.locator("#milestoneModal")).toBeHidden();
    expect(await promptRenders(page)).toBe(N);

    const { seen, progress } = await readState(page);
    expect(seen).toBeGreaterThan(0); // exposure was written
    expect(progress).toBe(0); // no scored result
  });

  test("@ui an auto Review sprint deals exactly N, stops with no summary, and returns to the practice surface", async ({ page }) => {
    test.slow();
    await startReviewSprint(page, { manual: false });

    // Auto runs hands-free: it deals the N-card sprint (10 of the 12-card pool)
    // and then ends by itself.
    await expect(page.locator("#practiceModal")).toBeVisible({ timeout: 75000 });
    await expect(page.locator("#stage")).toBeHidden();
    await expect(page.locator("#milestoneModal")).toBeHidden();
    expect(await promptRenders(page)).toBe(N);

    const { seen, progress } = await readState(page);
    expect(seen).toBeGreaterThan(0);
    expect(progress).toBe(0);
  });
});
