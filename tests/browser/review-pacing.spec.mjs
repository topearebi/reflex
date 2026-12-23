import { test, expect } from "@playwright/test";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";

// #116: Review pacing settings. A preset (Classic default / Normal / Slow) or a
// custom value sets the front hold, the back hold after speech and the back hold
// when silent. Changing the preset must change the observed front hold and the
// pacing bar's animation-duration.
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

/** Open Settings and pick a pacing preset, then close the sheet. */
async function choosePreset(page, value) {
  await page.locator("#btnSettings").click();
  await expect(page.locator("#settingsModal")).toBeVisible();
  await page.locator("#reviewPacingPreset").selectOption(value);
  await page.locator("#settingsModal [data-close]").click();
  await expect(page.locator("#settingsModal")).toBeHidden();
}

/** Import, open a deck, pick Review (auto) and start. */
async function openAutoReview(page, name) {
  await page.locator(".home-deck-entry", { hasText: name }).click();
  await expect(page.locator("#practiceModal")).toBeVisible();
  await page.locator('.mode-card[data-mode="review"]').click();
  await expect(page.locator("#paceControl")).toBeVisible();
  await page.locator("#btnStart").click();
  await expect(page.locator("#stage")).toBeVisible();
}

const barDuration = (page) =>
  page.evaluate(() =>
    getComputedStyle(document.querySelector(".pacing-countdown-bar__fill")).animationDuration
  );

test.describe("@ui @drill Review pacing settings (#116)", () => {
  test("@ui Slow changes the observed front hold and the pacing bar's animation-duration", async ({ page }) => {
    test.slow();
    await importDecks(page);
    await choosePreset(page, "slow");
    await openAutoReview(page, "Review Two Cards");

    await expect(page.locator("#pacingBar")).toBeVisible();
    // The bar is bound to the configured front hold (Slow = 5.0s).
    expect(await barDuration(page)).toBe("5s");

    // Past Classic's 2s the card is still on its front; Slow's 5s then reveals.
    await page.waitForTimeout(3200);
    await expect(page.locator("#cardReveal")).toBeHidden();
    await expect(page.locator("#cardReveal")).toBeVisible({ timeout: 4000 });
  });

  test("@ui Classic (the default) keeps the pacing bar at 2s", async ({ page }) => {
    await importDecks(page);
    await openAutoReview(page, "Review Two Cards");
    await expect(page.locator("#pacingBar")).toBeVisible();
    expect(await barDuration(page)).toBe("2s");
  });

  test("@ui choosing Custom reveals the three duration inputs", async ({ page }) => {
    await page.locator("#btnSettings").click();
    await expect(page.locator("#settingsModal")).toBeVisible();
    await expect(page.locator("#reviewPacingCustom")).toBeHidden();

    await page.locator("#reviewPacingPreset").selectOption("custom");
    await expect(page.locator("#reviewPacingCustom")).toBeVisible();
    // Accessible names come from the wrapping labels, not just the ids.
    await expect(page.getByLabel("Front hold (seconds)")).toBeVisible();
    await expect(page.getByLabel("Back hold after speech (seconds)")).toBeVisible();
    await expect(page.getByLabel("Back hold when silent (seconds)")).toBeVisible();
    await expect(page.getByLabel("Preset")).toBeVisible();

    // The default Classic custom values (0.7s) are valid against the inputs.
    const valid = await page.evaluate(() => {
      const ids = ["reviewPacingFront", "reviewPacingAfterSpeech", "reviewPacingSilent"];
      return ids.map((id) => document.getElementById(id).validity.valid);
    });
    expect(valid).toEqual([true, true, true]);

    // An out-of-range value is clamped and written back.
    await page.locator("#reviewPacingFront").fill("99");
    await page.locator("#reviewPacingFront").blur();
    await expect(page.locator("#reviewPacingFront")).toHaveValue("15");
    const stored = await page.evaluate(() => JSON.parse(localStorage.getItem("reflex_v3") || "{}").prefs.review);
    expect(stored.custom.front).toBe(15);
  });

  test("@ui editing the other holds persists; an invalid value snaps back; custom is retained across presets", async ({ page }) => {
    await importDecks(page);
    await page.locator("#btnSettings").click();
    await expect(page.locator("#settingsModal")).toBeVisible();
    await page.locator("#reviewPacingPreset").selectOption("custom");

    await page.locator("#reviewPacingAfterSpeech").fill("3");
    await page.locator("#reviewPacingAfterSpeech").blur();
    await page.locator("#reviewPacingSilent").fill("0");
    await page.locator("#reviewPacingSilent").blur();
    // A slot <= 0 is rejected and snaps back to the Classic slot.
    await expect(page.locator("#reviewPacingSilent")).toHaveValue("2");

    const stored = await page.evaluate(() => JSON.parse(localStorage.getItem("reflex_v3") || "{}").prefs.review);
    expect(stored).toEqual({ preset: "custom", custom: { front: 2, afterSpeech: 3, silent: 2 } });

    // Custom values are retained while a preset is shown, and come back on Custom.
    await page.locator("#reviewPacingPreset").selectOption("classic");
    await expect(page.locator("#reviewPacingCustom")).toBeHidden();
    await page.locator("#reviewPacingPreset").selectOption("custom");
    await expect(page.locator("#reviewPacingAfterSpeech")).toHaveValue("3");
  });

  test("@ui a custom front hold persists a reload and drives the bar", async ({ page }) => {
    await importDecks(page);
    await page.locator("#btnSettings").click();
    await expect(page.locator("#settingsModal")).toBeVisible();
    await page.locator("#reviewPacingPreset").selectOption("custom");
    await page.locator("#reviewPacingFront").fill("6");
    await page.locator("#reviewPacingFront").blur();
    await page.locator("#settingsModal [data-close]").click();

    // Persisted globally under the new prefs.review key.
    const stored = await page.evaluate(() => JSON.parse(localStorage.getItem("reflex_v3") || "{}").prefs.review);
    expect(stored).toEqual({ preset: "custom", custom: { front: 6, afterSpeech: 0.7, silent: 2 } });

    await page.reload();
    await expect(page.locator(".home-deck-entry").first()).toBeVisible({ timeout: 15000 });
    await openAutoReview(page, "Review Two Cards");
    await expect(page.locator("#pacingBar")).toBeVisible();
    expect(await barDuration(page)).toBe("6s");
  });
});
