import { test, expect } from "@playwright/test";

// #54: three modes with options, and the Zen/Sprint run control on the #28
// practice surface.
test.describe("@ui modes and runs (#54)", () => {
  test.beforeEach(async ({ page }) => {
    await page.goto("/");
    await expect(page.locator(".home-deck-card").first()).toBeVisible();
  });

  test("@ui the practice surface offers three modes with options", async ({ page }) => {
    // A sentence deck offers all three modes (a word deck dims Cloze).
    await page.locator(".home-deck-card", { hasText: "Bilingual Cloze" }).click();
    await expect(page.locator("#practiceModal")).toBeVisible();

    const modes = page.locator("#routeList .mode-card");
    await expect(modes).toHaveCount(3);
    await expect(modes.nth(0)).toContainText("Recall");
    await expect(modes.nth(1)).toContainText("Cloze");
    await expect(modes.nth(2)).toContainText("Audio Flashcards");

    // Recall: Answer / Reverse; Cloze: Deck's word / Least practised.
    await expect(modes.nth(0).locator(".mode-opt")).toHaveCount(2);
    await expect(modes.nth(0)).toContainText("Answer");
    await expect(modes.nth(0)).toContainText("Reverse");
    await expect(modes.nth(1)).toContainText("Deck's word");
    await expect(modes.nth(1)).toContainText("Least practised");
    // Audio Flashcards has no variant control.
    await expect(modes.nth(2).locator(".mode-opt")).toHaveCount(0);
    // Exactly one route is selected across the three modes (Recall by default).
    await expect(page.locator('#routeList input[name="route"]:checked')).toHaveCount(1);
    await expect(page.locator('#routeList input[name="route"]:checked')).toHaveValue("reflex");
  });

  test("@ui the run control switches Zen and Sprint and keeps a size", async ({ page }) => {
    await page.locator(".home-deck-card").first().click();
    await expect(page.locator("#practiceModal")).toBeVisible();

    await expect(page.locator("#runZen")).toHaveAttribute("aria-pressed", "true");
    await expect(page.locator("#sprintSizeField")).toBeHidden();

    await page.locator("#runSprint").click();
    await expect(page.locator("#runSprint")).toHaveAttribute("aria-pressed", "true");
    await expect(page.locator("#sprintSizeField")).toBeVisible();
    await page.locator("#sprintSize").selectOption("20");
    await expect(page.locator("#sprintSize")).toHaveValue("20");

    // Remembered across a reopen.
    await page.locator("#practiceModal [data-close]").first().click();
    await expect(page.locator("#practiceModal")).toBeHidden();
    await page.locator(".home-deck-card").first().click();
    await expect(page.locator("#practiceModal")).toBeVisible();
    await expect(page.locator("#runSprint")).toHaveAttribute("aria-pressed", "true");
    await expect(page.locator("#sprintSize")).toHaveValue("20");
  });

  test("@ui the Reverse direction shows the reading and targets the script", async ({ page }) => {
    // The current (Mandarin) deck: Reverse shows the pinyin reading and the
    // typed target is the hanzi script.
    await page.locator(".home-deck-card").first().click();
    await expect(page.locator("#practiceModal")).toBeVisible();
    await page.locator("#routeList .mode-card", { hasText: "Recall" })
      .locator(".mode-opt", { hasText: "Reverse" })
      .click();
    await page.locator("#btnStart").click();
    await expect(page.locator("#stage")).toBeVisible();
    await expect(page.locator("#imeCommitIndicator")).toBeVisible();

    const prompt = (await page.locator("#cardPrompt").innerText()).trim();
    // Give up with a wrong answer to reveal the target: it must be the script.
    await page.locator("#answerInput").fill("zzz-not-it");
    await page.locator("#answerInput").press("Enter");
    const answer = (await page.locator("#cardAnswer").innerText()).trim();
    expect(answer.length).toBeGreaterThan(0);
    expect(answer).not.toBe(prompt);
    expect(/[\u3400-\u9fff]/.test(answer)).toBe(true);
  });
});
