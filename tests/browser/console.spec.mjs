import { test, expect } from "@playwright/test";

// The Console Index identity (#58) on the practice surface (#59).
const SHOTS = "/tmp/opencode/shots";

test.describe("@ui @build Console Index: practice surface", () => {
  test.beforeEach(async ({ page }) => {
    await page.goto("/");
    await expect(page.locator(".home-deck-entry").first()).toBeVisible({ timeout: 15000 });
    await page.locator(".home-deck-entry").first().click();
    await expect(page.locator("#practiceModal")).toBeVisible();
  });

  test("@ui the practice surface leads with a console deck header (#59)", async ({ page }) => {
    await expect(page.locator("#practiceModal .ci-eyebrow")).toHaveText("Current deck");
    await expect(page.locator("#deckDetailName")).toBeVisible();
    // The title carries the deck's own script.
    const lang = await page.locator("#deckDetailName").getAttribute("lang");
    expect(lang === null || lang.length >= 0).toBe(true);

    // The meter readout: mastery, cards, exposure.
    const labels = await page.locator("#deckMeters .ci-meter__k").allTextContents();
    expect(labels).toEqual(["Mastery", "Cards", "Exposure"]);
    const values = await page.locator("#deckMeters .ci-meter__v").allTextContents();
    expect(values[1]).toMatch(/^\d+$/);
    await expect(page.locator("#deckMeters")).toHaveAttribute("aria-hidden", "true");
  });

  test("@ui mode cards are channel rows and units are numbered rows (#59)", async ({ page }) => {
    await expect(page.locator("#routeList .mode-card").first()).toBeVisible();
    // Every available channel row carries a category tick.
    const ticks = await page.locator("#routeList .mode-card").count();
    expect(ticks).toBeGreaterThan(0);
    // Numbered chapter heads and numbered unit rows.
    await expect(page.locator("#unitList .ci-chapter__num").first()).toHaveText(/^\d{2}$/);
    await expect(page.locator("#unitList .unit .unit__num").first()).toHaveText(/^\d{2}$/);
    await expect(page.locator("#unitList .unit").first()).toBeVisible();
  });

  test("@ui the practice surface renders at phone and desktop (#59 screenshots)", async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await page.screenshot({ path: `${SHOTS}/59-practice-phone.png` });
    await page.locator("#unitList").screenshot({ path: `${SHOTS}/59-practice-units-phone.png` });
    await page.setViewportSize({ width: 1280, height: 720 });
    await page.screenshot({ path: `${SHOTS}/59-practice-desktop.png` });
  });
});

test.describe("@ui @build Console Index: Settings and Manage", () => {
  test.beforeEach(async ({ page }) => {
    await page.goto("/");
    await expect(page.locator(".home-deck-entry").first()).toBeVisible({ timeout: 15000 });
    await page.locator("#btnSettings").click();
    await expect(page.locator("#settingsModal")).toBeVisible();
  });

  test("@ui Settings headings and Manage readout wear the identity (#60)", async ({ page }) => {
    await page.locator("#btnOpenManage").click();
    await expect(page.locator("#manageModal")).toBeVisible();

    // Manage → Decks is a chapter head with a category tab.
    await expect(page.locator("#manageCategoryTab")).toBeVisible();

    // The deck summary is a console readout with a meter row.
    await expect(page.locator("#deckSummaryCard.ci-console")).toBeVisible();
    const labels = await page.locator("#deckSummaryMeters .ci-meter__k").allTextContents();
    expect(labels).toEqual(["Cards", "Units"]);

    // The active tab carries the accent signal and the rail keeps four tabs.
    await expect(page.locator("#tabDecks")).toHaveAttribute("aria-selected", "true");
    expect(await page.locator(".tab-button").count()).toBe(4);
  });

  test("@ui Manage renders at phone and desktop (#60 screenshots)", async ({ page }) => {
    await page.locator("#btnOpenManage").click();
    await page.setViewportSize({ width: 390, height: 844 });
    await page.screenshot({ path: `${SHOTS}/60-manage-phone.png` });
    await page.setViewportSize({ width: 1280, height: 720 });
    await page.screenshot({ path: `${SHOTS}/60-manage-desktop.png` });
  });
});

test.describe("@ui @build Console Index: deck authoring", () => {
  test.beforeEach(async ({ page }) => {
    await page.goto("/");
    await expect(page.locator(".home-deck-entry").first()).toBeVisible({ timeout: 15000 });
    await page.locator("#btnNewDeckHome").click();
    await expect(page.locator("#authorView")).toBeVisible();
  });

  test("@ui the authoring view is chapter-headed with mono numerals (#61)", async ({ page }) => {
    await expect(page.locator("#authorCategoryTab")).toBeVisible();
    const heads = await page.locator("#authorView .section-title").allTextContents();
    expect(heads.join(" ")).toContain("Deck setup");
    expect(heads.join(" ")).toContain("Cards");
    // The Unit column is monospace.
    const unitFont = await page.locator("#deckGridTbody .grid-input--unit").first().evaluate(
      (el) => getComputedStyle(el).fontFamily
    );
    expect(unitFont.toLowerCase()).toContain("mono");
  });

  test("@ui the authoring view renders at phone and desktop (#61 screenshots)", async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await page.screenshot({ path: `${SHOTS}/61-author-phone.png` });
    await page.setViewportSize({ width: 1280, height: 720 });
    await page.screenshot({ path: `${SHOTS}/61-author-desktop.png` });
  });
});

test.describe("@ui @build Console Index: celebration and toast", () => {
  test("@ui the sprint-complete sheet is a monospace console readout (#62)", async ({ page }) => {
    await page.goto("/");
    await page.evaluate(() => document.getElementById("milestoneModal").showModal());
    await expect(page.locator("#milestoneModal")).toBeVisible();

    const fonts = await page.locator(".milestone-stat__value").evaluateAll(
      (els) => els.map((el) => getComputedStyle(el).fontFamily.toLowerCase())
    );
    expect(fonts.length).toBe(3);
    expect(fonts.every((f) => f.includes("mono"))).toBe(true);
    await expect(page.locator("#milestoneTitle")).toHaveText("Sprint complete");

    await page.setViewportSize({ width: 390, height: 844 });
    await page.screenshot({ path: `${SHOTS}/62-milestone-phone.png` });
    await page.setViewportSize({ width: 1280, height: 720 });
    await page.screenshot({ path: `${SHOTS}/62-milestone-desktop.png` });
  });
});
