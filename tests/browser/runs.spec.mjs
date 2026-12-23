import { test, expect } from "@playwright/test";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";

// #110: the run axis under the two-mode model. Zen is endless and silent; a
// gated Drill sprint deals exactly N and is the only run that is celebrated.
// The fixture decks answer deterministically: prompt `qN` -> answer `aN`.
const HERE = dirname(fileURLToPath(import.meta.url));
const FIXTURE = join(HERE, "fixtures", "runs.json");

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
    return Boolean(d["runs-sprint"] && d["runs-zen"]);
  });
}

async function openDeck(page, name) {
  await importDecks(page);
  await page.locator(".home-deck-entry", { hasText: name }).click();
  await expect(page.locator("#practiceModal")).toBeVisible();
}

async function startSprint(page, size) {
  await page.locator("#runSprint").click();
  await page.locator("#sprintSize").selectOption(String(size));
  await page.locator("#btnStart").click();
  await expect(page.locator("#stage")).toBeVisible();
}

async function startZen(page) {
  await page.locator("#runZen").click();
  await page.locator("#btnStart").click();
  await expect(page.locator("#stage")).toBeVisible();
}

/** Answer one card: read prompt `qN`, type `aN`, then wait for the next card. */
async function answerCard(page, { wait = true } = {}) {
  const prompt = (await page.locator("#cardPrompt").innerText()).trim();
  await page.locator("#answerInput").fill(prompt.replace(/^q/, "a"));
  if (wait) {
    await expect
      .poll(async () => (await page.locator("#cardPrompt").innerText()).trim(), { timeout: 5000 })
      .not.toBe(prompt);
  }
}

/** Answer `n` cards; the last answer is not waited on (a sprint ends there). */
async function answerRun(page, n) {
  for (let i = 0; i < n; i++) await answerCard(page, { wait: i < n - 1 });
}

test.describe("@ui @drill runs: Zen and Sprint (#110)", () => {
  test("@ui a 10-card Drill sprint ends with the Sprint complete summary", async ({ page }) => {
    await openDeck(page, "Runs Sprint Test");
    await startSprint(page, 10);
    await answerRun(page, 10);

    await expect(page.locator("#milestoneModal")).toBeVisible();
    await expect(page.locator("#milestoneTitle")).toHaveText("Sprint complete");
    await expect(page.locator("#milestoneCards")).toHaveText("10");
  });

  test("@ui Sprint All deals the whole pool once and ends with the summary", async ({ page }) => {
    // The Zen deck holds three cards, so All deals exactly three.
    await openDeck(page, "Runs Zen Test");
    await startSprint(page, 0);
    await answerRun(page, 3);

    await expect(page.locator("#milestoneModal")).toBeVisible();
    await expect(page.locator("#milestoneCards")).toHaveText("3");
  });

  test("@ui a sprint size larger than the pool deals the pool once", async ({ page }) => {
    // Three cards, a size of 50: the run deals the pool once, then completes.
    await openDeck(page, "Runs Zen Test");
    await startSprint(page, 50);
    await answerRun(page, 3);

    await expect(page.locator("#milestoneModal")).toBeVisible();
    await expect(page.locator("#milestoneCards")).toHaveText("3");
  });

  test("@ui a Zen run is endless and never opens the summary", async ({ page }) => {
    await openDeck(page, "Runs Zen Test");
    await startZen(page);
    await answerRun(page, 6);

    await expect(page.locator("#milestoneModal")).toBeHidden();
    await expect(page.locator("#stage")).toBeVisible();
    await expect(page.locator("#cardPrompt")).not.toBeEmpty();
  });
});
