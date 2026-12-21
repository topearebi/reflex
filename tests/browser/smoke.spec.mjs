import { test, expect } from "@playwright/test";
import { expectFocused } from "./helpers.mjs";

// Smoke coverage for the visible app. Tags follow the board's testing scope:
// @ui for the surface behaviour, @build for the harness. Keep these cheap and
// stable; a repeated manual walkthrough becomes a test here.
test.describe("@build @ui browser smoke", () => {
  test.beforeEach(async ({ page }) => {
    await page.goto("/");
    await page.waitForLoadState("networkidle");
    await expect(page.locator(".home-deck-entry").first()).toBeVisible({ timeout: 15000 });
    await expect(page.locator("#homeHub")).toHaveAttribute("aria-busy", "false", { timeout: 15000 });
  });

  test("@ui @build Home loads the deck grid", async ({ page }) => {
    expect(await page.locator(".home-deck-entry").count()).toBeGreaterThan(0);
    await expect(page.locator("#heroTitle")).not.toHaveText("Loading your decks…");
  });

  test("@ui a deck card opens the deck-detail surface", async ({ page }) => {
    await page.locator(".home-deck-entry").first().click();
    await expect(page.locator("#practiceModal")).toBeVisible();
    await expect(page.locator("#routeList .mode-card").first()).toBeVisible();
    await expect(page.locator("#btnKidStart")).toBeVisible();
    await expect(page.locator("#btnStart")).toContainText("Start");
  });

  test("@ui the kid lock suppresses chrome and the 2s hold unlocks it (#29)", async ({ page }) => {
    await page.locator(".home-deck-entry").first().click();
    await expect(page.locator("#practiceModal")).toBeVisible();

    await page.locator("#btnKidStart").click();

    // Locked: chrome-free, the safety glyph is the only exit.
    await expect(page.locator("body")).toHaveClass(/locked-stage/);
    await expect(page.locator("#safetyLockGlyph")).toBeVisible();
    expect(await page.evaluate(() => document.querySelector(".topbar")?.inert === true)).toBe(true);
    expect(await page.evaluate(() => document.querySelector(".stats")?.inert === true)).toBe(true);

    // The 2s hold leaves the lock and returns to the surface for the same deck.
    await page.locator("#safetyLockGlyph").dispatchEvent("pointerdown");
    await expect(page.locator("body")).not.toHaveClass(/locked-stage/, { timeout: 6000 });
    await expect(page.locator("#practiceModal")).toBeVisible();
    expect(await page.evaluate(() => document.querySelector(".topbar")?.inert !== true)).toBe(true);
  });

  test("@ui releasing the kid lock hold early keeps the stage locked (#29)", async ({ page }) => {
    await page.locator(".home-deck-entry").first().click();
    await page.locator("#btnKidStart").click();
    await expect(page.locator("body")).toHaveClass(/locked-stage/);

    // Start the hold and release it before the 2s threshold.
    await page.locator("#safetyLockGlyph").dispatchEvent("pointerdown");
    await page.waitForTimeout(400);
    await page.locator("#safetyLockGlyph").dispatchEvent("pointerup");

    // Well past when a full hold would have fired, the stage is still locked.
    await page.waitForTimeout(2200);
    await expect(page.locator("body")).toHaveClass(/locked-stage/);
    await expect(page.locator("#safetyLockGlyph")).toBeVisible();
  });

  test("@ui the console shows the current deck, its zero-Enter demo and the meters (#16)", async ({ page }) => {
    await expect(page.locator(".console__eyebrow")).toHaveText("Current deck");
    await expect(page.locator("#heroTitle")).not.toHaveText("Loading your decks…");
    await expect(page.locator(".console__demo-prompt")).toHaveText("我");
    await expect(page.locator(".console__demo-typed")).toHaveText("wo3");
    await expect(page.locator(".console__demo-flash")).toHaveText("Advance");
    await expect(page.locator(".console__demo-cap")).toContainText("advances on its own");
    await expect(page.locator(".console__meters .meter")).toHaveCount(3);
    // The demo is decorative; the value meters duplicate announced readouts.
    await expect(page.locator(".console__demo")).toHaveAttribute("aria-hidden", "true");
    await expect(page.locator(".console__meters")).toHaveAttribute("aria-hidden", "true");
    // The meters are filled by JS from real values, not just the HTML's "0".
    // Seed full mastery on the default deck and assert the computed readouts.
    await page.addInitScript(() => {
      const progress = {};
      for (let i = 1; i <= 150; i++) {
        progress[`zh-hsk1::hsk1-${String(i).padStart(3, "0")}`] = { w: 0.2, n: 5, c: 5, t: Date.now() };
      }
      localStorage.setItem("reflex_v3", JSON.stringify({ version: 3, progress }));
    });
    await page.goto("/");
    await expect(page.locator(".home-deck-entry").first()).toBeVisible({ timeout: 15000 });
    await expect(page.locator("#meterMastery")).toHaveText("100");
    await expect(page.locator("#meterCards")).toHaveText("150");
    const entryMastery = (await page.locator(".home-deck-entry.is-current .home-deck-entry__mastery").innerText()).replace("%", "");
    expect(entryMastery).toBe("100");
    const streak = await page.locator("#meterStreak").innerText();
    await expect(page.locator("#heroMeta")).toContainText(`${streak} streak`);
  });

  test("@ui Home groups decks by language and hints the modes (#27)", async ({ page }) => {
    const titles = await page.locator(".home-deck-chapter__name").allTextContents();
    expect(titles).toEqual(expect.arrayContaining(["Chinese", "French", "Yoruba"]));

    const hints = await page.locator(".home-deck-entry__modes").allTextContents();
    expect(hints.length).toBeGreaterThan(0);
    expect(hints.every((t) => t.trim().length > 0)).toBe(true);
  });

  test("@ui the table of contents lists the language chapters (#16)", async ({ page }) => {
    const items = page.locator("#homeContentsList .home-contents__item");
    expect(await items.count()).toBeGreaterThan(0);
    const labels = await page.locator("#homeContentsList .home-contents__name").allTextContents();
    expect(labels).toEqual(expect.arrayContaining(["中文", "Français", "Yorùbá", "English"]));
    // Every entry is a link to its chapter, and the current language is marked.
    const firstHref = await items.first().locator("a").getAttribute("href");
    expect(firstHref).toMatch(/^#home-chapter-\d+$/);
    await expect(page.locator("#homeContentsList .home-contents__item.is-on")).toHaveCount(1);
  });

  test("@ui the current deck is marked (#27)", async ({ page }) => {
    const current = page.locator(".home-deck-entry.is-current");
    await expect(current).toHaveCount(1);
    await expect(current).toHaveAttribute("aria-current", "true");
    await expect(current.locator(".home-deck-entry__cur")).toHaveText("Current");
  });

  test("@ui a fresh deck offers Start, a drilled deck offers Resume (#27)", async ({ page }) => {
    await expect(page.locator("#btnQuickResume")).toHaveText(/^Start /);

    // Seed a scored progress record for the default deck, then re-load.
    await page.addInitScript(() => {
      localStorage.setItem(
        "reflex_v3",
        JSON.stringify({ version: 3, progress: { "zh-hsk1::seed": { w: 1, n: 1, c: 1, t: Date.now() } } })
      );
    });
    await page.goto("/");
    await expect(page.locator("#btnQuickResume")).toHaveText(/^Resume /);
  });

  test("@ui switching decks flips Start/Resume without a reload (#27)", async ({ page }) => {
    // A drilled current deck offers Resume from the first paint.
    await page.addInitScript(() => {
      localStorage.setItem(
        "reflex_v3",
        JSON.stringify({ version: 3, progress: { "zh-hsk1::seed": { w: 1, n: 1, c: 1, t: Date.now() } } })
      );
    });
    await page.goto("/");
    await expect(page.locator("#btnQuickResume")).toHaveText(/^Resume /);
    const before = await page.locator(".home-deck-entry.is-current .home-deck-entry__name").innerText();
    const meterBefore = await page.locator("#meterCards").innerText();

    // Switch to a different, fresh deck (opens the surface), then close.
    await page.locator(".home-deck-entry:not(.is-current)").first().click();
    await expect(page.locator("#practiceModal")).toBeVisible();
    await page.keyboard.press("Escape");
    await expect(page.locator("#practiceModal")).toBeHidden();

    // Both the CTA and the mark flip live, with no reload.
    await expect(page.locator("#btnQuickResume")).toHaveText(/^Start /);
    await expect(page.locator(".home-deck-entry.is-current")).toHaveCount(1);
    const after = await page.locator(".home-deck-entry.is-current .home-deck-entry__name").innerText();
    expect(after).not.toBe(before);
    // The meters follow the new deck too.
    await expect(page.locator("#meterCards")).not.toHaveText(meterBefore);
  });

  test("@ui the table-of-contents counts match the chapter entries (#16)", async ({ page }) => {
    const entriesPerChapter = await page.locator(".home-deck-chapter").evaluateAll(
      (chs) => chs.map((c) => c.querySelectorAll(".home-deck-entry").length)
    );
    const counts = (await page.locator("#homeContentsList .home-contents__count").allTextContents()).map(Number);
    expect(counts).toEqual(entriesPerChapter);
    expect(counts.every((c) => c >= 1)).toBe(true);
  });

  test("@ui on phone the console leads and the contents chips follow it (#16)", async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto("/");
    await expect(page.locator(".home-deck-entry").first()).toBeVisible({ timeout: 15000 });
    const consoleBox = await page.locator(".console").boundingBox();
    const contentsBox = await page.locator("#homeContents").boundingBox();
    expect(consoleBox).not.toBeNull();
    expect(contentsBox).not.toBeNull();
    expect(consoleBox.y).toBeLessThan(contentsBox.y);
  });

  test("@ui Enter on a contents link scrolls and focuses the chapter, not the drill (#16)", async ({ page }) => {
    const before = page.url();
    const link = page.locator("#homeContentsList .home-contents__link").first();
    await link.press("Enter");
    // The link moves focus into the chapter; the global Enter handler must ignore it.
    await expectFocused(page.locator(".home-deck-chapter").first());
    await expect(page.locator("#homeHub")).toBeVisible();
    await expect(page.locator("#stage")).toBeHidden();
    expect(page.url()).toBe(before);
  });

  test("@ui clicking a contents link scrolls and focuses the chapter (#16)", async ({ page }) => {
    const before = page.url();
    await page.locator("#homeContentsList .home-contents__link").nth(1).click();
    await expectFocused(page.locator(".home-deck-chapter").nth(1));
    await expect(page.locator("#stage")).toBeHidden();
    expect(page.url()).toBe(before);
  });

  test("@ui reduced motion holds the console demo static (#16)", async ({ page }) => {
    await page.emulateMedia({ reducedMotion: "reduce" });
    await page.goto("/");
    await expect(page.locator(".home-deck-entry").first()).toBeVisible({ timeout: 15000 });
    const anim = await page.locator(".console__demo-typed").evaluate((el) => getComputedStyle(el).animationName);
    expect(anim).toBe("none");
    const opacity = await page.locator(".console__demo-flash").evaluate((el) => getComputedStyle(el).opacity);
    expect(Number(opacity)).toBe(1);
  });

  test("@ui Enter starts the drill from Home (#27 keyboard resume)", async ({ page }) => {
    await page.locator("#heroTitle").click();
    // Element-scoped press so the key is delivered even if the page lost focus (#69).
    await page.locator("body").press("Enter");
    await expect(page.locator("#stage")).toBeVisible();
    await expect(page.locator("#homeHub")).toBeHidden();
  });
});
