import { test, expect } from "@playwright/test";
import { readFileSync } from "node:fs";

// #96: the built-in "English · Reading" deck — Dolch Pre-primer sight words in
// short sentences, each word blanked with the {{c1::word}} markup, run as Cloze.
const deck = JSON.parse(readFileSync(new URL("../../decks/en-reading/deck.json", import.meta.url)));
const WORDS = new Set(deck.cards.map((c) => c.values.blank.toLowerCase()));

const openReading = async (page) => {
  await page.locator(".home-deck-entry", { hasText: "English · Reading" }).click();
  await expect(page.locator("#practiceModal")).toBeVisible();
};

const startCloze = async (page) => {
  await page.locator('.mode-card[data-mode="cloze"] label.mode-opt', { hasText: "Deck's word" }).click();
  await expect(page.locator('#routeList input[name="route"]:checked')).toHaveValue("contextual-cloze");
  await page.locator("#btnStart").click();
  await expect(page.locator("#stage")).toBeVisible();
};

test.describe("@data #96 the English · Reading deck", () => {
  test.beforeEach(async ({ page }) => {
    await page.goto("/");
    await expect(page.locator(".home-deck-entry").first()).toBeVisible({ timeout: 15000 });
  });

  test("@data the deck appears on Home under the English chapter", async ({ page }) => {
    const english = page.locator('.home-deck-chapter[aria-label="English"]');
    await expect(english).toBeVisible();
    await expect(english.locator(".home-deck-entry", { hasText: "English · Reading" })).toBeVisible();
  });

  test("@data the practice surface offers Cloze", async ({ page }) => {
    await openReading(page);
    const modes = page.locator("#routeList .mode-card");
    await expect(modes).toHaveCount(3);
    await expect(modes.nth(0)).toContainText("Recall");
    await expect(modes.nth(1)).toContainText("Cloze");
    await expect(modes.nth(2)).toContainText("Audio Flashcards");
  });

  test("@data a card renders the sentence with exactly one blank input", async ({ page }) => {
    await openReading(page);
    await startCloze(page);
    await expect(page.locator(".cloze-sentence")).toBeVisible();
    await expect(page.locator(".cloze-input")).toHaveCount(1);
    // The surrounding words are shown, so the sentence is not just the answer,
    // and no raw cloze markup leaks into the rendered sentence.
    const sentence = (await page.locator(".cloze-sentence").innerText()).trim();
    expect(sentence.replace(/\s+/g, " ").length).toBeGreaterThan(2);
    expect(sentence).not.toContain("{{");
    expect(sentence).not.toContain("}}");
  });

  test("@data a wrong answer reveals a sight word, and typing it advances", async ({ page }) => {
    await openReading(page);
    await startCloze(page);

    const firstSentence = (await page.locator(".cloze-sentence").innerText()).trim();
    await page.locator(".cloze-input").fill("zzz-not-a-word");
    await page.locator(".cloze-input").press("Enter");

    const answer = (await page.locator("#cardAnswer").innerText()).trim();
    expect(answer.length).toBeGreaterThan(0);
    expect(WORDS.has(answer.toLowerCase()), `"${answer}" is a sight word`).toBe(true);

    // Typing the revealed answer corrects the card and advances to the next.
    await page.locator(".cloze-input").fill(answer);
    await expect
      .poll(async () => (await page.locator(".cloze-sentence").innerText()).trim(), { timeout: 5000 })
      .not.toBe(firstSentence);
  });
});
