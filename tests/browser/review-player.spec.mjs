import { test, expect } from "@playwright/test";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";

// #114: the Review manual player. Reveal / Next / Previous / Skip move a session
// history; exposure is written on the first reveal; Review stays typing-free; and
// the Auto/Manual control lives beside the run control, shown only on Review.
const HERE = dirname(fileURLToPath(import.meta.url));
const FIXTURE = join(HERE, "fixtures", "review-player.json");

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
    return Boolean(d["review-one"] && d["review-two"] && d["review-sentence"]);
  });
}

/** Import, open a deck, pick Review (manual by default) and start. */
async function openReview(page, name, { manual = true } = {}) {
  await importDecks(page);
  await page.locator(".home-deck-entry", { hasText: name }).click();
  await expect(page.locator("#practiceModal")).toBeVisible();
  await page.locator('.mode-card[data-mode="review"]').click();
  await expect(page.locator("#paceControl")).toBeVisible();
  if (manual) await page.locator("#paceManual").click();
  await page.locator("#btnStart").click();
  await expect(page.locator("#stage")).toBeVisible();
}

const prompt = (page) => page.locator("#cardPrompt").innerText().then((t) => t.trim());

test.describe("@ui @drill Review manual player (#114)", () => {
  test("@ui the Auto/Manual control shows only on Review and defaults to Auto", async ({ page }) => {
    await importDecks(page);
    await page.locator(".home-deck-entry", { hasText: "Review Two Cards" }).click();
    await expect(page.locator("#practiceModal")).toBeVisible();

    // Drill is the default: no pace control.
    await expect(page.locator("#paceControl")).toBeHidden();

    await page.locator('.mode-card[data-mode="review"]').click();
    await expect(page.locator("#paceControl")).toBeVisible();
    await expect(page.locator("#paceAuto")).toHaveAttribute("aria-pressed", "true");
    await expect(page.locator("#paceManual")).toHaveAttribute("aria-pressed", "false");

    await page.locator("#paceManual").click();
    await expect(page.locator("#paceManual")).toHaveAttribute("aria-pressed", "true");

    // Back to Drill hides it again.
    await page.locator('.mode-card[data-mode="drill"]').click();
    await expect(page.locator("#paceControl")).toBeHidden();
  });

  test("@ui manual Review reveals and moves with the controls only", async ({ page }) => {
    await openReview(page, "Review Two Cards");

    // Front: the player is showing, the answer is hidden, Previous is disabled.
    await expect(page.locator("#reviewControls")).toBeVisible();
    await expect(page.locator("#cardReveal")).toBeHidden();
    await expect(page.locator("#btnReviewPrev")).toHaveAttribute("aria-disabled", "true");
    await expect(page.locator("#btnReviewReveal")).toBeVisible();
    const first = await prompt(page);

    await page.locator("#btnReviewReveal").click();
    await expect(page.locator("#cardReveal")).toBeVisible();
    await expect(page.locator("#cardAnswer")).not.toBeEmpty();
    // Revealed: the primary control becomes Cue (#118); Next / Previous / Cue.
    await expect(page.locator("#btnReviewReveal")).toBeVisible();
    await expect(page.locator("#btnReviewReveal")).toHaveText("Cue");
    await expect(page.locator("#btnReviewSkip")).toBeHidden();
    await expect(page.locator("#btnReviewNext")).toBeVisible();

    await page.locator("#btnReviewNext").click();
    await expect(page.locator("#cardReveal")).toBeHidden();
    await expect.poll(() => prompt(page), { timeout: 5000 }).not.toBe(first);

    // Previous returns to the first card and shows its front again.
    await page.locator("#btnReviewPrev").click();
    await expect(page.locator("#cardReveal")).toBeHidden();
    await expect.poll(() => prompt(page), { timeout: 5000 }).toBe(first);
    await expect(page.locator("#btnReviewPrev")).toHaveAttribute("aria-disabled", "true");

    // Skip deals a fresh card without revealing.
    await page.locator("#btnReviewSkip").click();
    await expect(page.locator("#cardReveal")).toBeHidden();
    await expect.poll(() => prompt(page), { timeout: 5000 }).not.toBe(first);
  });

  test("@ui manual Review is timer-free: it never auto-reveals or auto-advances", async ({ page }) => {
    test.slow();
    await openReview(page, "Review Two Cards");
    const first = await prompt(page);

    await page.locator("#btnReviewReveal").click();
    await expect(page.locator("#cardReveal")).toBeVisible();

    // Wait well past the auto front hold (2s) and back hold (4s ceiling).
    await page.waitForTimeout(5000);
    await expect(page.locator("#cardReveal")).toBeVisible();
    expect(await prompt(page)).toBe(first);
  });

  test("@ui manual Review hides the pacing bar; auto keeps it", async ({ page }) => {
    await openReview(page, "Review Two Cards", { manual: true });
    await expect(page.locator("#pacingBar")).toBeHidden();

    // Auto (the default) keeps today's pacing bar. Since #115 the layer is up
    // with only the auto controls: Pause plays; Reveal/Skip wait (Skip shows on
    // the front). The manual buttons stay hidden while auto plays.
    await page.goto("/");
    await expect(page.locator(".home-deck-entry").first()).toBeVisible({ timeout: 15000 });
    await openReview(page, "Review Two Cards", { manual: false });
    await expect(page.locator("#pacingBar")).toBeVisible();
    await expect(page.locator("#reviewControls")).toBeVisible();
    await expect(page.locator("#btnReviewPause")).toBeVisible();
    await expect(page.locator("#btnReviewReveal")).toBeHidden();
    await expect(page.locator("#btnReviewPlay")).toBeHidden();
  });

  test("@ui a player button activates from the keyboard", async ({ page }) => {
    await openReview(page, "Review Two Cards");
    await page.locator("#btnReviewReveal").focus();
    await page.locator("#btnReviewReveal").press("Enter");
    await expect(page.locator("#cardReveal")).toBeVisible();
  });

  test("@ui a player button click never triggers the unlock toast", async ({ page }) => {
    await openReview(page, "Review Two Cards");
    await page.locator("#btnReviewReveal").click();
    await page.locator("#btnReviewNext").click();
    await expect(page.locator("#toast")).not.toContainText("Hold 2 seconds");
  });

  test("@ui a 1-card pool survives Previous-then-Skip", async ({ page }) => {
    await openReview(page, "Review One Card");
    await expect(page.locator("#cardPrompt")).not.toBeEmpty();
    await page.locator("#btnReviewReveal").click();
    await expect(page.locator("#btnReviewPrev")).toHaveAttribute("aria-disabled", "true"); // Previous stops at the first
    await page.locator("#btnReviewNext").click();
    await expect(page.locator("#btnReviewPrev")).toHaveAttribute("aria-disabled", "true");
    await page.locator("#btnReviewSkip").click();
    await expect(page.locator("#stage")).toBeVisible();
    await expect(page.locator("#cardPrompt")).not.toBeEmpty();
  });

  test("@ui a 2-card pool survives Previous-then-Skip", async ({ page }) => {
    await openReview(page, "Review Two Cards");
    const a = await prompt(page);
    await page.locator("#btnReviewSkip").click();
    await expect.poll(() => prompt(page), { timeout: 5000 }).not.toBe(a);
    await page.locator("#btnReviewPrev").click();
    await expect.poll(() => prompt(page), { timeout: 5000 }).toBe(a);
    await page.locator("#btnReviewSkip").click();
    await expect.poll(() => prompt(page), { timeout: 5000 }).not.toBe(a);
    await expect(page.locator("#stage")).toBeVisible();
    await expect(page.locator("#cardPrompt")).not.toBeEmpty();
  });

  test("@ui a sentence-deck Review front shows a gap, never a typing input", async ({ page }) => {
    await openReview(page, "Review Sentence");
    const text = await prompt(page);
    expect(text).toContain("fox");
    expect(text).not.toContain("{{c1::");
    expect(text).not.toContain("quick"); // the blank is removed, not filled
    await expect(page.locator("#cardPrompt .cloze-input")).toHaveCount(0);
    await expect(page.locator("#cardPrompt .cloze-token--gap")).toHaveCount(1);
    await expect(page.locator("body")).not.toHaveClass(/has-cloze/);
    // No typing is possible on Review.
    await expect(page.locator("#answerInput")).toBeDisabled();
  });
});
