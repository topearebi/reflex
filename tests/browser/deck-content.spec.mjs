import { test, expect } from "@playwright/test";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";

// #92: a newer deck's card values win, so an updated value (an emoji `word`)
// reaches a device that already holds the card. The spec renders the card in
// the DOM (no page reload) so a stale-UI regression is caught.
const HERE = dirname(fileURLToPath(import.meta.url));
const OLD = join(HERE, "fixtures", "deck-content-old.json");
const NEW = join(HERE, "fixtures", "deck-content-new.json");

async function startDeck(page) {
  await page.locator(".home-deck-entry", { hasText: "Content Test" }).click();
  await expect(page.locator("#practiceModal")).toBeVisible();
  await page.locator("#btnStart").click();
  await expect(page.locator("#stage")).toBeVisible();
}

test.describe("@data #92 a newer deck's card values win over an existing deck", () => {
  test("@data an updated value renders over the existing card without a reload", async ({ page }) => {
    await page.goto("/");
    await page.waitForFunction(() => !!document.querySelector("#importFile"));

    // The device already holds the deck with the old value.
    await page.setInputFiles("#importFile", OLD);
    await expect(page.locator(".home-deck-entry", { hasText: "Content Test" })).toBeVisible();
    await startDeck(page);
    await expect(page.locator("#cardPrompt")).toHaveText("cow");
    await page.locator("#btnHome").click();

    // Import the newer file over it: the card the device already has must update.
    await page.setInputFiles("#importFile", NEW);
    await expect(page.locator(".home-deck-entry", { hasText: "Content Test" })).toBeVisible();
    await startDeck(page);
    await expect(page.locator("#cardPrompt")).toHaveText("🐄");
    // The card's new image field renders too.
    await expect(page.locator("#cardImage")).toHaveAttribute("src", /kids\/images\/cow\.png/);
  });
});
