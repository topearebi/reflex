import { test, expect } from "@playwright/test";
import { readFileSync } from "node:fs";

// #129 / #130 / #131: the other three built-in French starter decks — grammar
// patterns (Cloze), phrases (question → answer), and sounds & spelling (strict).
const grammar = JSON.parse(readFileSync(new URL("../../decks/fr-grammar/deck.json", import.meta.url)));
const phrases = JSON.parse(readFileSync(new URL("../../decks/fr-phrases/deck.json", import.meta.url)));
const sounds = JSON.parse(readFileSync(new URL("../../decks/fr-sounds/deck.json", import.meta.url)));

const ANSWER_BY_QUESTION = new Map(phrases.cards.map((c) => [c.values.question, c.values.answer]));
const ACCENTED_BY_PROMPT = new Map(sounds.cards.map((c) => [c.values.prompt, c.values.french]));
const GRAMMAR_BLANKS = new Set(grammar.cards.map((c) => c.values.blank));

async function openDeck(page, name) {
  await page.locator(".home-deck-entry", { hasText: name }).click();
  await expect(page.locator("#practiceModal")).toBeVisible();
}

test.describe("@data the built-in French starter decks", () => {
  test.beforeEach(async ({ page }) => {
    await page.goto("/");
    await expect(page.locator(".home-deck-entry").first()).toBeVisible({ timeout: 15000 });
  });

  test("@data #129 the grammar deck appears under French and runs as Cloze", async ({ page }) => {
    await expect(page.locator('.home-deck-chapter[aria-label="French"]')).toBeVisible();
    await openDeck(page, "French · Grammar patterns");
    // A sentence deck defaults its Drill route to Cloze.
    await page.locator("#btnStart").click();
    await expect(page.locator("#stage")).toBeVisible();
    await expect(page.locator(".cloze-sentence")).toBeVisible();
    await expect(page.locator(".cloze-input")).toHaveCount(1);
    // The sentence is shown around the blank, with no raw markup.
    const sentence = (await page.locator(".cloze-sentence").innerText()).trim();
    expect(sentence).not.toContain("{{");
    expect(sentence).not.toContain("}}");
    expect(sentence.replace(/\s+/g, " ").length).toBeGreaterThan(3);
  });

  test("@data #129 a grammar blank accepts the answer and advances", async ({ page }) => {
    await openDeck(page, "French · Grammar patterns");
    await page.locator("#btnStart").click();
    await expect(page.locator(".cloze-input")).toBeVisible();

    const before = (await page.locator(".cloze-sentence").innerText()).trim();
    // Reveal the answer by missing it once, then type it in.
    await page.locator(".cloze-input").fill("zzz-wrong");
    await page.locator(".cloze-input").press("Enter");
    const answer = (await page.locator("#cardAnswer").innerText()).trim();
    expect(GRAMMAR_BLANKS.has(answer), `"${answer}" is one of the deck's blanks`).toBe(true);
    await page.locator(".cloze-input").fill(answer);
    await expect
      .poll(async () => (await page.locator(".cloze-sentence").innerText()).trim(), { timeout: 5000 })
      .not.toBe(before);
  });

  test("@data #130 the phrase deck shows a question and reveals the answer", async ({ page }) => {
    await openDeck(page, "French · Phrases");
    const modes = page.locator("#routeList .mode-card");
    await expect(modes.nth(0)).toContainText("Drill");
    await expect(modes.nth(1)).toContainText("Review");
    await page.locator("#btnStart").click();
    await expect(page.locator("#stage")).toBeVisible();

    const prompt = (await page.locator("#cardPrompt").innerText()).trim();
    const answer = ANSWER_BY_QUESTION.get(prompt);
    expect(answer, `"${prompt}" is a known question`).toBeTruthy();
    await page.locator("#answerInput").fill(answer);
    await expect
      .poll(async () => (await page.locator("#cardPrompt").innerText()).trim(), { timeout: 5000 })
      .not.toBe(prompt);
  });

  test("@data #131 the sounds deck requires the accent (strict) and accepts it", async ({ page }) => {
    await openDeck(page, "French · Sounds & spelling");
    await page.locator("#btnStart").click();
    await expect(page.locator("#stage")).toBeVisible();

    const prompt = (await page.locator("#cardPrompt").innerText()).trim();
    const accented = ACCENTED_BY_PROMPT.get(prompt);
    expect(accented, `"${prompt}" is a known shown form`).toBeTruthy();

    // The unaccented spelling is rejected: the card does not advance.
    await page.locator("#answerInput").fill(prompt);
    await page.waitForTimeout(500);
    expect((await page.locator("#cardPrompt").innerText()).trim()).toBe(prompt);

    // The accented spelling is accepted: the card advances.
    await page.locator("#answerInput").fill(accented);
    await expect
      .poll(async () => (await page.locator("#cardPrompt").innerText()).trim(), { timeout: 5000 })
      .not.toBe(prompt);
  });
});
