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

/** Import, open the deck's surface, and select Drill explicitly. */
async function openDeck(page, name) {
  await importDecks(page);
  await page.locator(".home-deck-entry", { hasText: name }).click();
  await expect(page.locator("#practiceModal")).toBeVisible();
  await page.locator('.mode-card[data-mode="drill"]').click();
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
    // The engine never deals the same card twice in a row, so a new prompt
    // always appears once the card advances.
    await expect
      .poll(async () => (await page.locator("#cardPrompt").innerText()).trim(), { timeout: 5000 })
      .not.toBe(prompt);
  }
}

/** Answer `n` cards; `waitLast` controls whether the last answer is awaited. */
async function answerRun(page, n, { waitLast = false } = {}) {
  for (let i = 0; i < n; i++) await answerCard(page, { wait: waitLast || i < n - 1 });
}

test.describe("@ui @drill runs: Zen and Sprint (#110)", () => {
  test("@ui the run control shows Zen by default and keeps Sprint + size across a reload", async ({ page }) => {
    await openDeck(page, "Runs Zen Test");

    // Defaults on the practice surface: Zen pressed, the size select hidden.
    await expect(page.locator("#runZen")).toHaveAttribute("aria-pressed", "true");
    await expect(page.locator("#sprintSizeField")).toBeHidden();
    await expect(page.locator("#sprintSize")).toHaveValue("10");

    await page.locator("#runSprint").click();
    await page.locator("#sprintSize").selectOption("20");
    await expect(page.locator("#sprintSizeField")).toBeVisible();

    // A full reload must read the persisted run preference back.
    await page.reload();
    await expect(page.locator(".home-deck-entry").first()).toBeVisible({ timeout: 15000 });
    await page.locator(".home-deck-entry", { hasText: "Runs Zen Test" }).click();
    await expect(page.locator("#practiceModal")).toBeVisible();
    await expect(page.locator("#runSprint")).toHaveAttribute("aria-pressed", "true");
    await expect(page.locator("#sprintSize")).toHaveValue("20");
  });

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
    test.slow();
    await openDeck(page, "Runs Zen Test");
    await startZen(page);

    // Cross both the default sprint size (10) and the milestone floor (15).
    const bound = Math.max(2 * 3, 15);
    await answerRun(page, bound + 1, { waitLast: true });

    await expect(page.locator("#milestoneModal")).toBeHidden();
    await expect(page.locator("#stage")).toBeVisible();
    await expect(page.locator("#cardPrompt")).not.toBeEmpty();
  });
});
