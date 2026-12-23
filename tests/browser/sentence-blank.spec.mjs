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

async function openMixed(page) {
  await importMixed(page);
  await page.locator(".home-deck-entry", { hasText: "Sentence Mixed Test" }).click();
  await expect(page.locator("#practiceModal")).toBeVisible();
}

test.describe("@ui @drill a sentence card is a fill-in-the-blank inside Drill (#109)", () => {
  test("@ui one mixed deck renders the sentence card as a blank and the word card as direct recall, grading both", async ({ page }) => {
    await openMixed(page);
    await page.locator("#btnStart").click();
    await expect(page.locator("#stage")).toBeVisible();

    // Walk the endless run answering both card kinds until both renders are seen.
    // Each answer must advance the card (the prompt changes to the other one).
    const seen = new Set();
    for (let i = 0; i < 24 && seen.size < 2; i++) {
      const before = (await page.locator("#cardPrompt").innerText()).trim();
      const blank = page.locator("#cardPrompt .cloze-input");
      if (await blank.count()) {
        seen.add("sentence");
        expect(before).toContain("fox"); // the rendered sentence, with the blank inline
        await blank.fill("quick");
      } else {
        seen.add("word");
        expect(before).toBe("bonjour"); // a word card is direct recall, no blank
        await page.locator("#answerInput").fill("hello");
      }
      // Grading advances the card: the prompt becomes the other card.
      await expect.poll(async () => (await page.locator("#cardPrompt").innerText()).trim(), { timeout: 4000 }).not.toBe(before);
    }
    expect([...seen].sort()).toEqual(["sentence", "word"]);
  });

  test("@ui the Drill blank option shows only on a sentence deck", async ({ page }) => {
    // The mixed deck declares a `sentence` field, so Drill carries the two chips.
    await openMixed(page);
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

  test("@ui choosing a Drill blank chip returns to Drill after Review, with one radio checked", async ({ page }) => {
    await openMixed(page);
    // From Review, "Deck's word" must return to Drill with the chip alone checked.
    await page.locator('.mode-card[data-mode="review"]').click();
    await expect(page.locator('#routeList input[name="route"]:checked')).toHaveCount(1);
    await expect(page.locator('#routeList input[name="route"]:checked')).toHaveValue("sensory-flash");
    await page.locator('.mode-card[data-mode="drill"] .mode-opt').nth(0).click();
    await expect(page.locator('#routeList input[name="route"]:checked')).toHaveCount(1);
    await expect(page.locator('#routeList input[name="route"]:checked')).toHaveValue("contextual-cloze");

    // Back to Review, then "Least practised" returns to Drill on the other route.
    await page.locator('.mode-card[data-mode="review"]').click();
    await expect(page.locator('#routeList input[name="route"]:checked')).toHaveValue("sensory-flash");
    await page.locator('.mode-card[data-mode="drill"] .mode-opt').nth(1).click();
    await expect(page.locator('#routeList input[name="route"]:checked')).toHaveCount(1);
    await expect(page.locator('#routeList input[name="route"]:checked')).toHaveValue("variable-cloze");
    await expect(page.locator("#practiceModal [data-close]").first()).toBeVisible();
  });
});
