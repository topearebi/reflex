import { test, expect } from "@playwright/test";

// #112: the mode collapse needs no data migration. In a real browser, a Review
// session leaves exposure in `reflex_v3` and never a practice route, and the
// per-deck strictness key survives reloads. Data-only guard for epic #99 (story E).

const STORAGE_KEY = "reflex_v3";
const ROUTE_IDS = ["reflex", "contextual-cloze", "variable-cloze", "sensory-flash", "strict-production"];

async function readState(page) {
  return page.evaluate((key) => JSON.parse(localStorage.getItem(key) || "{}"), STORAGE_KEY);
}

test.describe("@data #112 no mode data migration; the strictness key is not repurposed", () => {
  test("@data a Review session leaves exposure and no practice route in storage", async ({ page }) => {
    await page.goto("/");
    await expect(page.locator(".home-deck-entry").first()).toBeVisible({ timeout: 15000 });

    await page.locator(".home-deck-entry").first().click();
    await expect(page.locator("#practiceModal")).toBeVisible();
    await page.locator('.mode-card[data-mode="review"]').click();
    await page.locator("#btnStart").click();
    await expect(page.locator("#stage")).toBeVisible();
    await expect(page.locator("body")).toHaveAttribute("data-route", "sensory-flash");

    // Review banks exposure on the first reveal; wait until it lands.
    await page.waitForFunction(
      (key) => Object.keys(JSON.parse(localStorage.getItem(key) || "{}").seen || {}).length > 0,
      STORAGE_KEY,
      { timeout: 15000 }
    );

    const state = await readState(page);
    expect(Object.keys(state.seen).length).toBeGreaterThan(0);

    // No practice route is anywhere in the stored state.
    const text = JSON.stringify(state);
    for (const route of ROUTE_IDS) {
      expect(text).not.toContain(`"${route}"`);
    }
    const deckId = state.prefs?.currentDeckId;
    expect(deckId).toBeTruthy();
    const deckPrefs = state.prefs.decks[deckId];
    // Only the strictness key and the unit selection are stored per deck.
    expect(Object.keys(deckPrefs).every((k) => k === "mode" || k === "units")).toBe(true);
    if (deckPrefs.mode != null) {
      expect(["standard", "relaxed", "strict"]).toContain(deckPrefs.mode);
    }
  });

  test("@data the stored strictness key survives two reloads", async ({ page }) => {
    await page.goto("/");
    await expect(page.locator(".home-deck-entry").first()).toBeVisible({ timeout: 15000 });

    // Write a strictness value under the current deck, as the app's store does.
    const deckId = await page.evaluate((key) => {
      const state = JSON.parse(localStorage.getItem(key) || "{}");
      const id = state.prefs?.currentDeckId;
      state.prefs = state.prefs || { decks: {} };
      state.prefs.decks = state.prefs.decks || {};
      state.prefs.decks[id] = { mode: "strict", units: state.prefs.decks[id]?.units ?? null };
      localStorage.setItem(key, JSON.stringify(state));
      return id;
    }, STORAGE_KEY);
    expect(deckId).toBeTruthy();

    for (const round of [1, 2]) {
      await page.reload();
      await expect(page.locator(".home-deck-entry").first()).toBeVisible({ timeout: 15000 });
      const state = await readState(page);
      expect(state.prefs.decks[deckId].mode, `reload ${round}`).toBe("strict");
    }
  });
});
