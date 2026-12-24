import { test, expect } from "@playwright/test";
import { readFileSync } from "node:fs";

// #128: the built-in "French · First words" deck — core vocabulary shown as an
// English prompt with the French word (article included) as the typed answer.
const deck = JSON.parse(readFileSync(new URL("../../decks/fr-first-words/deck.json", import.meta.url)));
const FR_BY_EN = new Map(deck.cards.map((c) => [c.values.english, c.values.french]));

async function openDeck(page) {
  await page.locator(".home-deck-entry", { hasText: "French · First words" }).click();
  await expect(page.locator("#practiceModal")).toBeVisible();
}

test.describe("@data #128 the French · First words deck", () => {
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

  // A page or console error fails every test in this file.
  test.afterEach(async () => {
    expect(errors).toEqual([]);
  });

  test("@data the deck appears on Home under the French chapter", async ({ page }) => {
    const fr = page.locator('.home-deck-chapter[aria-label="French"]');
    await expect(fr).toBeVisible();
    await expect(fr.locator(".home-deck-entry", { hasText: "French · First words" })).toBeVisible();
  });

  test("@data the deck surface shows tickable units and offers Drill and Review", async ({ page }) => {
    await openDeck(page);
    await expect(page.locator(".unit").first()).toBeVisible();
    const modes = page.locator("#routeList .mode-card");
    await expect(modes).toHaveCount(2);
    await expect(modes.nth(0)).toContainText("Drill");
    await expect(modes.nth(1)).toContainText("Review");
  });

  test("@data typing the French word advances a Drill card", async ({ page }) => {
    await openDeck(page);
    await page.locator("#btnStart").click();
    await expect(page.locator("#stage")).toBeVisible();

    const prompt = (await page.locator("#cardPrompt").innerText()).trim();
    const answer = FR_BY_EN.get(prompt);
    expect(answer, `"${prompt}" is a known English prompt`).toBeTruthy();

    // The match advances on its own, with no Enter.
    await page.locator("#answerInput").fill(answer);
    await expect
      .poll(async () => (await page.locator("#cardPrompt").innerText()).trim(), { timeout: 5000 })
      .not.toBe(prompt);
  });
});
