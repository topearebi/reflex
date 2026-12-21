import { test, expect } from "@playwright/test";
import { expectFocused } from "./helpers.mjs";

// #50: deck authoring is a full-screen view, so a card's many details get the
// whole screen and the card grid never collapses. Tags: @ui for the surface.
test.describe("@ui full-screen deck authoring (#50)", () => {
  test.beforeEach(async ({ page }) => {
    await page.goto("/");
    await expect(page.locator(".home-deck-entry").first()).toBeVisible({ timeout: 15000 });
  });

  test("@ui New deck opens a full-screen view with a usable card grid", async ({ page }) => {
    await page.locator("#btnNewDeckHome").click();
    await expect(page.locator("#authorView")).toBeVisible();

    // It fills the frame and the app chrome is out of the way.
    const box = await page.locator("#authorView").boundingBox();
    const vp = page.viewportSize();
    expect(Math.round(box.height)).toBeGreaterThanOrEqual(vp.height - 1);
    await expect(page.locator(".topbar")).toBeHidden();
    expect(await page.evaluate(() => document.body.dataset.view)).toBe("author");
    await expect(page.locator("#homeHub")).toBeHidden();

    // The card grid is the point of the view: real height, and it scrolls.
    const grid = await page.locator(".deck-grid-container").boundingBox();
    expect(grid.height).toBeGreaterThan(120);
    await expect(page.locator("#deckGridTbody tr").first()).toBeVisible();

    // Setup collapses so the cards own the screen.
    expect(await page.locator("#authorFields").evaluate((el) => el.open)).toBe(false);
    await expect(page.locator("#authorFieldsCount")).toHaveText("3 fields");
  });

  test("@ui the card grid keeps its height on a phone viewport", async ({ page }) => {
    await page.setViewportSize({ width: 360, height: 640 });
    await page.locator("#btnNewDeckHome").click();
    await expect(page.locator("#authorView")).toBeVisible();

    const grid = await page.locator(".deck-grid-container").boundingBox();
    expect(grid.height).toBeGreaterThanOrEqual(200);
    // On screen without scrolling the setup away.
    expect(await page.evaluate(() => {
      const g = document.querySelector(".deck-grid-container").getBoundingClientRect();
      const b = document.querySelector(".author__body").getBoundingClientRect();
      return g.top < b.bottom && g.bottom > b.top;
    })).toBe(true);
  });

  test("@ui Escape, Back, Cancel and Save all leave the view", async ({ page }) => {
    // Escape, with focus back on the opener.
    await page.locator("#btnNewDeckHome").click();
    await expect(page.locator("#authorView")).toBeVisible();
    await page.keyboard.press("Escape");
    await expect(page.locator("#authorView")).toBeHidden();
    await expect(page.locator("#homeHub")).toBeVisible();
    await expectFocused(page.locator("#btnNewDeckHome"));

    // Back
    await page.locator("#btnNewDeckHome").click();
    await page.locator("#btnAuthorBack").click();
    await expect(page.locator("#authorView")).toBeHidden();

    // Cancel
    await page.locator("#btnNewDeckHome").click();
    await page.locator("#btnGridCancel").click();
    await expect(page.locator("#authorView")).toBeHidden();

    // Save writes the deck and returns to Home with it listed.
    await page.locator("#btnNewDeckHome").click();
    await page.locator("#tabularDeckName").fill("Probe deck");
    await page.locator("#deckGridTbody tr").first().locator("input").first().fill("hello");
    await page.locator("#btnGridSave").click();
    await expect(page.locator("#authorView")).toBeHidden();
    await expect(page.locator("#homeHub")).toBeVisible();
    await expect(page.locator("#homeDeckGrid")).toContainText("Probe deck");
  });

  test("@ui the deck surface's Edit cards opens the view for the current deck", async ({ page }) => {
    await page.locator(".home-deck-entry").first().click();
    await expect(page.locator("#practiceModal")).toBeVisible();
    const deckName = await page.locator("#deckDetailName").innerText();

    await page.locator("#btnEditCardsDeck").click();
    await expect(page.locator("#authorView")).toBeVisible();
    await expect(page.locator("#practiceModal")).toBeHidden();
    await expect(page.locator("#newDeckTitle")).toHaveText(`Edit Deck · ${deckName}`);
    await expect(page.locator("#tabularDeckName")).toHaveValue(deckName);
  });

  test("@ui Manage's New deck and Edit cards open the view too", async ({ page }) => {
    await page.locator("#btnSettings").click();
    await page.locator("#btnOpenManage").click();
    await expect(page.locator("#manageModal")).toBeVisible();

    await page.locator("#btnEditCards").click();
    await expect(page.locator("#authorView")).toBeVisible();
    await expect(page.locator("#manageModal")).toBeHidden();
    await expect(page.locator("#newDeckTitle")).toContainText("Edit Deck ·");
    await page.keyboard.press("Escape");
    await expect(page.locator("#homeHub")).toBeVisible();

    await page.locator("#btnSettings").click();
    await page.locator("#btnOpenManage").click();
    await page.locator("#btnNewDeckModal").click();
    await expect(page.locator("#authorView")).toBeVisible();
    await expect(page.locator("#newDeckTitle")).toHaveText("Tabular Deck Builder");
  });

  test("@ui leaving the view returns to the drill stage when it came from there", async ({ page }) => {
    await page.locator("#btnQuickResume").click();
    await expect(page.locator("#stage")).toBeVisible();

    await page.locator("#btnPractice").click();
    await page.locator("#btnEditCardsDeck").click();
    await expect(page.locator("#authorView")).toBeVisible();
    await expect(page.locator("#stage")).toBeHidden();

    await page.keyboard.press("Escape");
    await expect(page.locator("#authorView")).toBeHidden();
    await expect(page.locator("#stage")).toBeVisible();
    expect(await page.evaluate(() => document.body.dataset.view)).toBe("stage");
  });

  test("@ui editing a built-in deck shows its language, not a blank select (#52)", async ({ page }) => {
    // The built-in Mandarin deck derives lang "zh-Hans", which the base list lacks.
    await page.locator(".home-deck-entry").first().click();
    await expect(page.locator("#practiceModal")).toBeVisible();
    await page.locator("#btnEditCardsDeck").click();
    await expect(page.locator("#authorView")).toBeVisible();

    const select = page.locator("#tabularDeckLang");
    await expect(select).not.toHaveValue("");
    const value = await select.inputValue();
    expect(value).toContain("zh");
    await expect(select.locator("option:checked")).toHaveText(/Chinese/);
    // The chosen value really is an option in the list.
    await expect(select.locator(`option[value="${value}"]`)).toHaveCount(1);

    // Choosing another language still works.
    await select.selectOption("fr");
    await expect(select).toHaveValue("fr");
    await expect(select.locator("option:checked")).toHaveText("French");
  });

  test("@ui the same language shows at a phone viewport (#52)", async ({ page }) => {
    await page.setViewportSize({ width: 360, height: 640 });
    await page.locator(".home-deck-entry").first().click();
    await page.locator("#btnEditCardsDeck").click();
    await expect(page.locator("#authorView")).toBeVisible();
    const select = page.locator("#tabularDeckLang");
    await expect(select).not.toHaveValue("");
    await expect(select.locator("option:checked")).toHaveText(/Chinese/);
  });

  test("@ui saving a built-in deck forks one labelled copy, not duplicates (#53)", async ({ page }) => {
    // The built-in Mandarin deck is current and first on the wall.
    await page.locator(".home-deck-entry").first().click();
    await expect(page.locator("#practiceModal")).toBeVisible();
    await page.locator("#btnEditCardsDeck").click();
    await expect(page.locator("#authorView")).toBeVisible();
    await page.locator("#btnGridSave").click();
    await expect(page.locator("#homeHub")).toBeVisible();

    // Exactly one copy, visibly tagged with "(copy)".
    await expect(page.locator("#homeDeckGrid")).toContainText("Mandarin · HSK 1 vocabulary (copy)");
    await expect(page.locator("#homeDeckGrid .home-deck-entry", { hasText: "(copy)" })).toHaveCount(1);

    // Editing the built-in again updates that same copy, not a second one.
    await page.locator('[aria-label^="Open Mandarin · HSK 1 vocabulary —"]').click();
    await expect(page.locator("#practiceModal")).toBeVisible();
    await page.locator("#btnEditCardsDeck").click();
    await expect(page.locator("#authorView")).toBeVisible();
    await page.locator("#btnGridSave").click();
    await expect(page.locator("#homeHub")).toBeVisible();
    await expect(page.locator("#homeDeckGrid .home-deck-entry", { hasText: "(copy)" })).toHaveCount(1);

    // Editing the copy directly replaces it, still one custom deck.
    await page.locator("#homeDeckGrid .home-deck-entry", { hasText: "(copy)" }).click();
    await expect(page.locator("#practiceModal")).toBeVisible();
    await page.locator("#btnEditCardsDeck").click();
    await expect(page.locator("#authorView")).toBeVisible();
    await page.locator("#btnGridSave").click();
    await expect(page.locator("#homeHub")).toBeVisible();

    const customKeys = await page.evaluate(() =>
      Object.keys(JSON.parse(localStorage.getItem("reflex_v3")).customDecks)
    );
    expect(customKeys.length).toBe(1);
    expect(customKeys[0]).toBe("my-mandarin-hsk-1-vocabulary-copy");
  });

  test("@ui the setup block expands and the field count tracks", async ({ page }) => {    await page.locator("#btnNewDeckHome").click();
    await expect(page.locator("#authorView")).toBeVisible();

    await page.locator("#authorFields > summary").click();
    expect(await page.locator("#authorFields").evaluate((el) => el.open)).toBe(true);
    await expect(page.locator("#deckFieldsList .deck-field-row")).toHaveCount(3);
    await expect(page.locator("#deckDefaultPrompt")).toBeVisible();

    await page.locator("#btnDeckFieldAdd").click();
    await expect(page.locator("#authorFieldsCount")).toHaveText("4 fields");
  });
});
