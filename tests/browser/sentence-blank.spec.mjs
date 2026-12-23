import { test, expect } from "@playwright/test";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";

// #109: inside Drill the card's shape decides the render. A sentence card with an
// author-validated target becomes a fill-in-the-blank; a word card in the same
// deck stays direct recall. The Blank chips show only on a sentence deck.
const HERE = dirname(fileURLToPath(import.meta.url));
const MIXED = join(HERE, "fixtures", "sentence-mixed.json");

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

async function importMixed(page) {
  await page.setInputFiles("#importFile", MIXED);
  await page.waitForFunction(() => {
    const d = (JSON.parse(localStorage.getItem("reflex_v3") || "{}").customDecks || {})["sentence-mixed"];
    return !!d;
  });
}

test.describe("@ui @drill a sentence card is a fill-in-the-blank inside Drill (#109)", () => {
  test("@ui one mixed deck renders the sentence card as a blank and the word card as direct recall, grading both", async ({ page }) => {
    await importMixed(page);
    await page.locator(".home-deck-entry", { hasText: "Sentence Mixed Test" }).click();
    await expect(page.locator("#practiceModal")).toBeVisible();
    await page.locator("#btnStart").click();
    await expect(page.locator("#stage")).toBeVisible();

    // Walk the endless run answering both card kinds until both renders are seen.
    const seen = new Set();
    for (let i = 0; i < 24 && seen.size < 2; i++) {
      const blank = page.locator("#cardPrompt .cloze-input");
      if (await blank.count()) {
        seen.add("sentence");
        await blank.fill("quick");
      } else {
        seen.add("word");
        await page.locator("#answerInput").fill("hello");
      }
      await page.waitForTimeout(350);
    }
    expect([...seen].sort()).toEqual(["sentence", "word"]);
  });

  test("@ui the Drill blank option shows only on a sentence deck", async ({ page }) => {
    // The mixed deck declares a `sentence` field, so Drill carries the two chips.
    await importMixed(page);
    await page.locator(".home-deck-entry", { hasText: "Sentence Mixed Test" }).click();
    await expect(page.locator("#practiceModal")).toBeVisible();
    const drillOpts = page.locator('.mode-card[data-mode="drill"] .mode-opt');
    await expect(drillOpts).toHaveCount(2);
    await expect(drillOpts.nth(0)).toContainText("Deck's word");
    await expect(drillOpts.nth(1)).toContainText("Least practised");
    await expect(page.locator('#routeList input[name="route"]:checked')).toHaveValue("contextual-cloze");
    await page.locator("#practiceModal [data-close]").first().click();

    // A word-only deck offers no blank option.
    await page.goto("/");
    await page.locator(".home-deck-entry", { hasText: "Mandarin · HSK 1 vocabulary" }).click();
    await expect(page.locator("#practiceModal")).toBeVisible();
    await expect(page.locator('.mode-card[data-mode="drill"] .mode-opt')).toHaveCount(0);
    await expect(page.locator('#routeList input[name="route"]:checked')).toHaveValue("reflex");
  });
});
