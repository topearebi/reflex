import { test, expect } from "@playwright/test";
import { expectFocused } from "./helpers.mjs";

// #54: three modes with options, and the Zen/Sprint run control on the #28
// practice surface.
test.describe("@ui modes and runs (#54)", () => {
  test.beforeEach(async ({ page }) => {
    await page.goto("/");
    await expect(page.locator(".home-deck-entry").first()).toBeVisible({ timeout: 15000 });
  });

  test("@ui the practice surface offers three modes with options", async ({ page }) => {
    // A sentence deck offers all three modes (a word deck dims Cloze).
    await page.locator(".home-deck-entry", { hasText: "Bilingual Cloze" }).click();
    await expect(page.locator("#practiceModal")).toBeVisible();

    const modes = page.locator("#routeList .mode-card");
    await expect(modes).toHaveCount(3);
    await expect(modes.nth(0)).toContainText("Recall");
    await expect(modes.nth(1)).toContainText("Cloze");
    await expect(modes.nth(2)).toContainText("Audio Flashcards");

    // Recall has no variant control; Cloze is Deck's word / Least practised.
    await expect(modes.nth(0).locator(".mode-opt")).toHaveCount(0);
    await expect(modes.nth(1).locator(".mode-opt")).toHaveCount(2);
    await expect(modes.nth(1)).toContainText("Deck's word");
    await expect(modes.nth(1)).toContainText("Least practised");
    await expect(modes.nth(2).locator(".mode-opt")).toHaveCount(0);
    // Exactly one route is selected across the three modes (Recall by default).
    await expect(page.locator('#routeList input[name="route"]:checked')).toHaveCount(1);
    await expect(page.locator('#routeList input[name="route"]:checked')).toHaveValue("reflex");
  });

  test("@ui the run control switches Zen and Sprint and keeps a size", async ({ page }) => {
    await page.locator(".home-deck-entry").first().click();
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
    await page.locator(".home-deck-entry").first().click();
    await expect(page.locator("#practiceModal")).toBeVisible();
    await expect(page.locator("#runSprint")).toHaveAttribute("aria-pressed", "true");
    await expect(page.locator("#sprintSize")).toHaveValue("20");
  });

  test("@ui the Card sides matrix sets the face and Recall follows the field", async ({ page }) => {
    // The current (Mandarin) deck. Reverse = front pinyin, back hanzi; Recall
    // then takes the IME/Enter route because the typed field needs composing.
    await page.locator(".home-deck-entry").first().click();
    await expect(page.locator("#practiceModal")).toBeVisible();
    await page.locator("#roleFrontSelect").selectOption("pinyin");
    await page.locator("#roleBackSelect").selectOption("hanzi");
    await expect(page.locator('#routeList input[name="route"]:checked')).toHaveValue("strict-production");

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

// #63: the two modes without a variant control (Recall, Audio Flashcards) carry
// a bare, visually hidden radio, so the whole card must be the click target.
test.describe("@ui mode card selection (#63)", () => {
  const DECKS = ["Mandarin · HSK 1 vocabulary", "French · Top 500 words"];
  const VIEWPORTS = [
    { width: 390, height: 844 },
    { width: 1280, height: 720 }
  ];

  for (const viewport of VIEWPORTS) {
    test.describe(`@ui at ${viewport.width}x${viewport.height}`, () => {
      test.use({ viewport });

      for (const deck of DECKS) {
        test(`@ui clicking the Audio card selects Audio Flashcards on ${deck}`, async ({ page }) => {
          await page.goto("/");
          await page.locator(".home-deck-entry", { hasText: deck }).click();
          await expect(page.locator("#practiceModal")).toBeVisible();
          // Recall is the default for these word decks.
          await expect(page.locator('#routeList input[name="route"]:checked')).toHaveValue("reflex");

          await page.locator('.mode-card[data-mode="audio"]').click();
          await expect(page.locator('#routeList input[name="route"]:checked')).toHaveValue("sensory-flash");

          // Recall is the same no-variant case and must be re-selectable.
          await page.locator('.mode-card[data-mode="recall"]').click();
          await expect(page.locator('#routeList input[name="route"]:checked')).toHaveValue("reflex");
        });
      }
    });
  }

  test("@ui the checked mode radio stays focusable and arrow keys move it", async ({ page }) => {
    await page.goto("/");
    await page.locator(".home-deck-entry").first().click();
    await expect(page.locator("#practiceModal")).toBeVisible();

    const checked = page.locator('#routeList input[name="route"]:checked');
    await checked.focus();
    await expectFocused(checked);

    // A word deck offers Recall + Audio only; ArrowDown moves to Audio. An
    // element-scoped press focuses the radio itself, so the key reaches the
    // radio group even when the page has lost window focus (#69).
    await checked.press("ArrowDown");
    await expect(page.locator('#routeList input[name="route"]:checked')).toHaveValue("sensory-flash");
  });

  test("@ui starting with Audio selected opens the audio stage", async ({ page }) => {
    await page.goto("/");
    await page.locator(".home-deck-entry").first().click();
    await expect(page.locator("#practiceModal")).toBeVisible();

    await page.locator('.mode-card[data-mode="audio"]').click();
    await page.locator("#btnStart").click();
    await expect(page.locator("#stage")).toBeVisible();
    await expect(page.locator("body")).toHaveAttribute("data-route", "sensory-flash");
  });

  test("@ui the Cloze option chips still select their route", async ({ page }) => {
    await page.goto("/");
    await page.locator(".home-deck-entry", { hasText: "Bilingual Cloze" }).click();
    await expect(page.locator("#practiceModal")).toBeVisible();

    await page.locator('.mode-card[data-mode="cloze"] label.mode-opt', { hasText: "Least practised" }).click();
    await expect(page.locator('#routeList input[name="route"]:checked')).toHaveValue("variable-cloze");
  });
});
