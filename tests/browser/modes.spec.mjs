import { test, expect } from "@playwright/test";
import { expectFocused } from "./helpers.mjs";

// #108: the practice surface offers two modes, Drill and Review, collapsed from
// the old three. The Zen/Sprint run control (#54/#110) and the Card sides
// controls are exercised here too.
const BUILT_IN = [
  "Mandarin · HSK 1 vocabulary",
  "Mandarin · Kangxi radicals",
  "French · Top 500 words",
  "French · Core verb conjugations",
  "Bilingual Cloze Test Deck",
  "Yoruba · Core 50"
];

let errors;
test.beforeEach(async ({ page }) => {
  // Listeners are attached before the first navigation so a load-time error is
  // caught (AC 7).
  errors = [];
  page.on("pageerror", (e) => errors.push(`pageerror: ${e.message}`));
  page.on("console", (msg) => {
    if (msg.type() === "error") errors.push(`console.error: ${msg.text()}`);
  });
  await page.goto("/");
  await expect(page.locator(".home-deck-entry").first()).toBeVisible({ timeout: 15000 });
});

// Every test in this file is checked for page/console errors (AC 7).
test.afterEach(async () => {
  expect(errors).toEqual([]);
});

async function goHome(page) {
  // The topbar chrome fades on the stage, so reload to return to Home cleanly.
  await page.goto("/");
  await expect(page.locator(".home-deck-entry").first()).toBeVisible({ timeout: 15000 });
}

test.describe("@ui modes: Drill and Review (#108)", () => {
  test("@ui the practice surface offers two modes: Drill and Review", async ({ page }) => {
    // A sentence deck is the harder case; a word deck shows the same two cards.
    await page.locator(".home-deck-entry", { hasText: "Bilingual Cloze" }).click();
    await expect(page.locator("#practiceModal")).toBeVisible();

    const modes = page.locator("#routeList .mode-card");
    await expect(modes).toHaveCount(2);
    await expect(modes.nth(0)).toContainText("Drill");
    await expect(modes.nth(1)).toContainText("Review");
    // Drill is scored; Review is exposure, and its badge renders the copy.
    await expect(modes.nth(0).locator(".mode-card__tag")).toHaveText("Scored");
    await expect(modes.nth(1).locator(".mode-card__tag")).toHaveText("Exposure — not scored");
    // Drill on a sentence deck carries the Blank chips (#109); Review has none.
    await expect(modes.nth(0).locator(".mode-opt")).toHaveCount(2);
    await expect(modes.nth(0)).toContainText("Deck's word");
    await expect(modes.nth(0)).toContainText("Least practised");
    await expect(modes.nth(1).locator(".mode-opt")).toHaveCount(0);
    // Exactly one route is selected across the two modes (Drill's default blank).
    await expect(page.locator('#routeList input[name="route"]:checked')).toHaveCount(1);
    await expect(page.locator('#routeList input[name="route"]:checked')).toHaveValue("contextual-cloze");
    // The retired names are gone from the surface copy.
    await expect(page.locator("#routeList")).not.toContainText("Recall");
    await expect(page.locator("#routeList")).not.toContainText("Cloze");
    await expect(page.locator("#routeList")).not.toContainText("Audio Flashcards");

    // A sentence deck can select Review too (the whole card is the target).
    await page.locator('.mode-card[data-mode="review"]').click();
    await expect(page.locator('#routeList input[name="route"]:checked')).toHaveValue("sensory-flash");

    expect(errors).toEqual([]);
  });

  test("@ui the hero CTA names the current mode (Drill, then Review)", async ({ page }) => {
    // The Home hero CTA reads "Start/Resume Drill" for the current mode.
    await expect(page.locator("#btnQuickResume")).toHaveText(/^(Start|Resume) Drill$/);

    // Choosing Review on the surface updates the Home hero's label live.
    await page.locator(".home-deck-entry").first().click();
    await expect(page.locator("#practiceModal")).toBeVisible();
    await page.locator('.mode-card[data-mode="review"]').click();
    await page.locator("#practiceModal [data-close]").first().click();
    await expect(page.locator("#practiceModal")).toBeHidden();
    await expect(page.locator("#btnQuickResume")).toHaveText(/^(Start|Resume) Review$/);
  });

  test("@ui the Home mode hint names each mode once (Drill · Review)", async ({ page }) => {
    // A sentence deck offers all four typed routes plus audio; the hint must
    // collapse them to one "Drill" and one "Review", not repeat Drill.
    const hint = page.locator(".home-deck-entry", { hasText: "Bilingual Cloze" }).locator(".home-deck-entry__modes, .home-deck-modes").first();
    const text = (await hint.innerText()).trim();
    expect(text).toBe("Drill · Review");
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

  test("@ui the Card sides matrix sets the face and Drill follows the field", async ({ page }) => {
    // The current (Mandarin) deck. Reverse = front pinyin, back hanzi; Drill then
    // takes the IME/Enter route because the typed field needs composing.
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

  test("@ui all six built-in decks run Drill and Review with no error", async ({ page }) => {
    test.slow(); // 12 navigations (6 decks x 2 modes)
    // Test Matrix 1 dry-run: every built-in deck starts both modes without a
    // page or console error.
    for (const deck of BUILT_IN) {
      // Drill: choose the Drill card explicitly and assert a Drill route with a
      // rendered card (the default route was not always guaranteed here).
      await page.locator(".home-deck-entry", { hasText: deck }).click();
      await expect(page.locator("#practiceModal")).toBeVisible();
      await page.locator('.mode-card[data-mode="drill"]').click();
      await page.locator("#btnStart").click();
      await expect(page.locator("#stage")).toBeVisible();
      await expect(page.locator("body")).toHaveAttribute("data-route", /^(reflex|strict-production)$/);
      await expect(page.locator("#cardPrompt")).not.toBeEmpty();
      await goHome(page);

      // Review.
      await page.locator(".home-deck-entry", { hasText: deck }).click();
      await expect(page.locator("#practiceModal")).toBeVisible();
      await page.locator('.mode-card[data-mode="review"]').click();
      await page.locator("#btnStart").click();
      await expect(page.locator("#stage")).toBeVisible();
      await expect(page.locator("body")).toHaveAttribute("data-route", "sensory-flash");
      await expect(page.locator("#cardPrompt")).not.toBeEmpty();
      await goHome(page);
    }
    expect(errors).toEqual([]);
  });
});

// #63: a mode with no variant control carries a bare, visually hidden radio, so
// the whole card must be the click target. Both Drill and Review are that case.
test.describe("@ui mode card selection (#108/#63)", () => {
  const DECKS = ["Mandarin · HSK 1 vocabulary", "French · Top 500 words"];
  const VIEWPORTS = [
    { width: 390, height: 844 },
    { width: 1280, height: 720 }
  ];

  for (const viewport of VIEWPORTS) {
    test.describe(`@ui at ${viewport.width}x${viewport.height}`, () => {
      test.use({ viewport });

      for (const deck of DECKS) {
        test(`@ui clicking the Review card selects Review on ${deck}`, async ({ page }) => {
          await page.locator(".home-deck-entry", { hasText: deck }).click();
          await expect(page.locator("#practiceModal")).toBeVisible();
          // Drill is the default for these word decks.
          await expect(page.locator('#routeList input[name="route"]:checked')).toHaveValue("reflex");

          await page.locator('.mode-card[data-mode="review"]').click();
          await expect(page.locator('#routeList input[name="route"]:checked')).toHaveValue("sensory-flash");

          // Drill is the same no-variant case and must be re-selectable.
          await page.locator('.mode-card[data-mode="drill"]').click();
          await expect(page.locator('#routeList input[name="route"]:checked')).toHaveValue("reflex");
        });
      }
    });
  }

  test("@ui the checked mode radio stays focusable and arrow keys move it", async ({ page }) => {
    await page.locator(".home-deck-entry").first().click();
    await expect(page.locator("#practiceModal")).toBeVisible();

    const checked = page.locator('#routeList input[name="route"]:checked');
    await checked.focus();
    await expectFocused(checked);

    // A word deck offers Drill + Review; ArrowDown moves to Review. An
    // element-scoped press focuses the radio itself, so the key reaches the
    // radio group even when the page has lost window focus (#69).
    await checked.press("ArrowDown");
    await expect(page.locator('#routeList input[name="route"]:checked')).toHaveValue("sensory-flash");
  });

  test("@ui starting with Review selected opens the audio stage", async ({ page }) => {
    await page.locator(".home-deck-entry").first().click();
    await expect(page.locator("#practiceModal")).toBeVisible();

    await page.locator('.mode-card[data-mode="review"]').click();
    await page.locator("#btnStart").click();
    await expect(page.locator("#stage")).toBeVisible();
    await expect(page.locator("body")).toHaveAttribute("data-route", "sensory-flash");
  });
});
