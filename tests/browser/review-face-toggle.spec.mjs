import { test, expect } from "@playwright/test";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";

// #118: manual Review's card is a toggle — a tap (or the primary button) on the
// revealed back cues the front, the button reads Reveal/Cue and stays visible,
// the hint follows the face, no history/HUD move, and auto is unchanged.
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

/** Set the Review holds (seconds) through the real Settings surface (#116). */
async function setCustomHolds(page, { front, afterSpeech, silent }) {
  await page.locator("#btnSettings").click();
  await expect(page.locator("#settingsModal")).toBeVisible();
  await page.locator("#reviewPacingPreset").selectOption("custom");
  const values = { reviewPacingFront: front, reviewPacingAfterSpeech: afterSpeech, reviewPacingSilent: silent };
  for (const [id, value] of Object.entries(values)) {
    await page.locator(`#${id}`).fill(String(value));
    await page.locator(`#${id}`).blur();
  }
  await page.locator("#settingsModal [data-close]").click();
  await expect(page.locator("#settingsModal")).toBeHidden();
}

/** Import, open a deck, pick Review, choose the pace and Start. */
async function openReview(page, name, { manual = true, slow = false } = {}) {
  await importDecks(page);
  if (slow) await setCustomHolds(page, { front: 15, afterSpeech: 15, silent: 15 });
  await page.locator(".home-deck-entry", { hasText: name }).click();
  await expect(page.locator("#practiceModal")).toBeVisible();
  await page.locator('.mode-card[data-mode="review"]').click();
  await expect(page.locator("#paceControl")).toBeVisible();
  if (manual) await page.locator("#paceManual").click();
  await page.locator("#btnStart").click();
  await expect(page.locator("#stage")).toBeVisible();
}

const prompt = (page) => page.locator("#cardPrompt").innerText().then((t) => t.trim());
const hint = (page) => page.locator("#sensoryTapSurface .sensory-tap-surface__text").textContent();
const hud = (page) => page.locator("#sensoryHudText").textContent();

/** Tap the stage away from the bottom controls, clearing the 200ms tap debounce. */
async function tapStage(page) {
  await page.locator("#sensoryTapSurface").click({ position: { x: 40, y: 40 } });
  await page.waitForTimeout(260);
}

test.describe("@ui @drill Review face toggle (#118)", () => {
  test("@ui a manual tap toggles the face: front reveals, back cues (no cursor move)", async ({ page }) => {
    await openReview(page, "Review Two Cards");
    const first = await prompt(page);
    await expect(page.locator("#cardReveal")).toBeHidden();

    await tapStage(page);
    await expect(page.locator("#cardReveal")).toBeVisible();
    await expect(page.locator("#cardAnswer")).not.toBeEmpty();

    await tapStage(page);
    await expect(page.locator("#cardReveal")).toBeHidden();
    expect(await prompt(page)).toBe(first); // the history cursor did not move
  });

  test("@ui the primary button reads Reveal then Cue and stays visible", async ({ page }) => {
    await openReview(page, "Review Two Cards");
    await expect(page.locator("#btnReviewReveal")).toBeVisible();
    await expect(page.locator("#btnReviewReveal")).toHaveText("Reveal");

    await page.locator("#btnReviewReveal").click();
    await expect(page.locator("#cardReveal")).toBeVisible();
    await expect(page.locator("#btnReviewReveal")).toBeVisible();
    await expect(page.locator("#btnReviewReveal")).toHaveText("Cue");

    await page.locator("#btnReviewReveal").click();
    await expect(page.locator("#cardReveal")).toBeHidden();
    await expect(page.locator("#btnReviewReveal")).toHaveText("Reveal");
  });

  test("@ui toggling the face leaves the HUD count and exposure unchanged", async ({ page }) => {
    await openReview(page, "Review Two Cards");
    expect(await hud(page)).toContain("0 seen");

    await page.locator("#btnReviewReveal").click();
    await expect(page.locator("#cardReveal")).toBeVisible();
    expect(await hud(page)).toContain("1 seen");
    const seen = await hud(page);
    // Exposure is written once, on the first reveal.
    const seenCounts = () =>
      page.evaluate(() => {
        const s = JSON.parse(localStorage.getItem("reflex_v3") || "{}").seen || {};
        return Object.values(s).map((e) => e.n);
      });
    expect(await seenCounts()).toEqual([1]);

    await page.locator("#btnReviewReveal").click(); // Cue
    await expect(page.locator("#cardReveal")).toBeHidden();
    await page.locator("#btnReviewReveal").click(); // reveal again
    await expect(page.locator("#cardReveal")).toBeVisible();
    expect(await hud(page)).toBe(seen);
    expect(await seenCounts()).toEqual([1]);
  });

  test("@ui the tap hint follows the face", async ({ page }) => {
    await openReview(page, "Review Two Cards");
    await expect.poll(() => hint(page)).toBe("Tap to reveal");
    await tapStage(page);
    await expect.poll(() => hint(page)).toBe("Tap to cue");
    await tapStage(page);
    await expect.poll(() => hint(page)).toBe("Tap to reveal");
  });

  test("@ui manual stays timer-free across the toggle", async ({ page }) => {
    test.slow();
    await openReview(page, "Review Two Cards");
    const first = await prompt(page);

    // The revealed back holds well past the auto front and back holds.
    await tapStage(page);
    await expect(page.locator("#cardReveal")).toBeVisible();
    await page.waitForTimeout(5000);
    await expect(page.locator("#cardReveal")).toBeVisible();
    expect(await prompt(page)).toBe(first);

    // Cue arms no timer either: the front holds past the auto front hold.
    await tapStage(page); // Cue
    await expect(page.locator("#cardReveal")).toBeHidden();
    await page.waitForTimeout(5000);
    await expect(page.locator("#cardReveal")).toBeHidden();
    expect(await prompt(page)).toBe(first);
  });

  test("@ui a Cue click never triggers the unlock toast and does not reach the surface", async ({ page }) => {
    await openReview(page, "Review Two Cards");
    await page.locator("#btnReviewReveal").click();
    await expect(page.locator("#cardReveal")).toBeVisible();

    await page.locator("#btnReviewReveal").click(); // Cue
    // Hidden proves the click did not bubble to the tap surface and re-reveal.
    await expect(page.locator("#cardReveal")).toBeHidden();
    await expect(page.locator("#toast")).not.toContainText("Hold 2 seconds");
  });

  test("@ui auto is unchanged: a revealed tap advances and no Cue shows", async ({ page }) => {
    await openReview(page, "Review Two Cards", { manual: false, slow: true });
    // Auto playing front: no primary control, Pause shown.
    await expect(page.locator("#btnReviewReveal")).toBeHidden();
    await expect(page.locator("#btnReviewPause")).toBeVisible();
    const first = await prompt(page);

    await tapStage(page); // tap-early reveal
    await expect(page.locator("#cardReveal")).toBeVisible();
    await expect(page.locator("#btnReviewReveal")).toBeHidden(); // still no Cue

    await tapStage(page); // tap-early advance
    await expect.poll(() => prompt(page), { timeout: 5000 }).not.toBe(first);
  });

  test("@ui auto-paused: a revealed tap is inert and no Cue shows", async ({ page }) => {
    await openReview(page, "Review Two Cards", { manual: false, slow: true });
    await page.locator("#btnReviewPause").click();
    await expect(page.locator("#btnReviewPlay")).toBeVisible();
    await page.locator("#btnReviewReveal").click();
    await expect(page.locator("#cardReveal")).toBeVisible();
    // Auto never shows a Cue: the primary control is hidden on the revealed back.
    await expect(page.locator("#btnReviewReveal")).toBeHidden();

    await tapStage(page); // paused: a revealed tap does nothing
    await expect(page.locator("#cardReveal")).toBeVisible();
    await expect(page.locator("#btnReviewPlay")).toBeVisible();
  });

  test("@ui Cue and Reveal keep the history cursor across Next/Previous", async ({ page }) => {
    await openReview(page, "Review Two Cards");
    const first = await prompt(page);

    // Reveal card 1, step to card 2, then toggle card 2's face.
    await page.locator("#btnReviewReveal").click();
    await page.locator("#btnReviewNext").click();
    await expect(page.locator("#cardReveal")).toBeHidden();
    await expect.poll(() => prompt(page), { timeout: 5000 }).not.toBe(first);
    const second = await prompt(page);

    await page.locator("#btnReviewReveal").click();
    await expect(page.locator("#cardReveal")).toBeVisible();
    await page.locator("#btnReviewReveal").click(); // Cue
    await expect(page.locator("#cardReveal")).toBeHidden();
    expect(await prompt(page)).toBe(second); // the cursor stayed on card 2

    // Previous still walks back to card 1.
    await page.locator("#btnReviewPrev").click();
    await expect.poll(() => prompt(page), { timeout: 5000 }).toBe(first);
  });
});
