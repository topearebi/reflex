import { test, expect } from "@playwright/test";
import { expectFocused } from "./helpers.mjs";

// #31 Manage/Library: the heavy Settings sections move into #manageModal with
// their ids intact, Settings keeps only preferences, and deck authoring is
// reached from the deck (#28). Tags: @ui for the surface behaviour.
test.describe("@ui manage/library (#31)", () => {
  test.beforeEach(async ({ page }) => {
    await page.goto("/");
    await expect(page.locator(".home-deck-entry").first()).toBeVisible({ timeout: 15000 });
  });

  const openManage = async (page) => {
    await page.locator("#btnSettings").click();
    await expect(page.locator("#settingsModal")).toBeVisible();
    await page.locator("#btnOpenManage").click();
    await expect(page.locator("#manageModal")).toBeVisible();
  };

  test("@ui Settings is preferences only and links to Manage", async ({ page }) => {
    await page.locator("#btnSettings").click();
    await expect(page.locator("#settingsModal")).toBeVisible();

    // Preferences stay.
    await expect(page.locator("#settingsModal #themeSelect")).toBeVisible();
    await expect(page.locator("#settingsModal #optDefaultHints")).toBeVisible();
    await expect(page.locator("#settingsModal #optAudio")).toBeVisible();
    await expect(page.locator("#settingsModal #optSlowSpeech")).toBeVisible();
    await expect(page.locator("#settingsModal #btnOpenManage")).toBeVisible();

    // The tab bar and the heavy sections are gone from Settings.
    await expect(page.locator("#settingsModal .tablist")).toHaveCount(0);
    for (const id of ["panelDecks", "panelBackup", "panelSync", "panelCloud"]) {
      await expect(page.locator(`#settingsModal #${id}`)).toHaveCount(0);
    }
  });

  test("@ui the Slow speech preference persists across a reload (#67)", async ({ page }) => {
    await page.locator("#btnSettings").click();
    await expect(page.locator("#settingsModal")).toBeVisible();

    const toggle = page.locator("#settingsModal #optSlowSpeech");
    await expect(toggle).not.toBeChecked();
    await toggle.check();
    await expect(toggle).toBeChecked();

    // The choice is written to stored prefs.
    const stored = await page.evaluate(() => JSON.parse(localStorage.getItem("reflex_v3")).prefs.slowSpeech);
    expect(stored).toBe(true);

    // It survives a reload and is reflected by the control.
    await page.reload();
    await expect(page.locator(".home-deck-entry").first()).toBeVisible({ timeout: 15000 });
    await page.locator("#btnSettings").click();
    await expect(page.locator("#settingsModal #optSlowSpeech")).toBeChecked();

    // Turning it off persists too (stored false, stays unchecked after a reload).
    await page.locator("#settingsModal #optSlowSpeech").uncheck();
    const storedOff = await page.evaluate(() => JSON.parse(localStorage.getItem("reflex_v3")).prefs.slowSpeech);
    expect(storedOff).toBe(false);

    await page.reload();
    await expect(page.locator(".home-deck-entry").first()).toBeVisible({ timeout: 15000 });
    await page.locator("#btnSettings").click();
    await expect(page.locator("#settingsModal #optSlowSpeech")).not.toBeChecked();
  });

  test("@ui Manage opens with the four moved sections intact", async ({ page }) => {
    await openManage(page);

    // Decks
    await expect(page.locator("#tabDecks")).toHaveAttribute("aria-selected", "true");
    await expect(page.locator("#panelDecks")).toBeVisible();
    expect(await page.locator("#settingsDeckSelect option").count()).toBeGreaterThan(0);
    await expect(page.locator("#deckSummaryName")).not.toHaveText("Loading…");
    await expect(page.locator("#deckSummaryMetrics")).not.toContainText("% known");
    await expect(page.locator("#btnNewDeckModal")).toBeVisible();
    await expect(page.locator("#btnExportDeck")).toBeVisible();
    await expect(page.locator("#btnEditCards")).toBeVisible();
    await expect(page.locator("#importText")).toBeVisible();

    // Backup
    await page.locator("#tabBackup").click();
    await expect(page.locator("#panelBackup")).toBeVisible();
    await expect(page.locator("#backupDeckCount")).not.toHaveText("");
    await expect(page.locator("#btnExportFull")).toBeVisible();
    await expect(page.locator("#btnExportProgress")).toBeVisible();
    await expect(page.locator("#btnResetProgress")).toBeVisible();

    // GitHub sync + publishing
    await page.locator("#tabSync").click();
    await expect(page.locator("#panelSync")).toBeVisible();
    await expect(page.locator("#ghToken")).toBeVisible();
    await expect(page.locator("#ghRepo")).toBeVisible();
    await expect(page.locator("#btnTestSync")).toBeVisible();
    await expect(page.locator("#btnPublishDeck")).toBeVisible();

    // Cloud sync
    await page.locator("#tabCloud").click();
    await expect(page.locator("#panelCloud")).toBeVisible();
    await expect(page.locator("#btnCloudEnable")).toBeVisible();
    await expect(page.locator("#cloudKeyInput")).toBeVisible();
    await expect(page.locator("#btnCloudConnect")).toBeVisible();
  });

  test("@ui the Manage sub-tabs keep aria-selected and hidden in sync, and Escape closes", async ({ page }) => {
    await openManage(page);

    await page.locator("#tabCloud").click();
    await expect(page.locator("#tabCloud")).toHaveAttribute("aria-selected", "true");
    await expect(page.locator("#tabDecks")).toHaveAttribute("aria-selected", "false");
    await expect(page.locator("#panelCloud")).toBeVisible();
    await expect(page.locator("#panelDecks")).toBeHidden();

    // Keyboard: focus stays inside the Manage sheet, and Escape closes it.
    await page.keyboard.press("Tab");
    expect(await page.evaluate(() => Boolean(document.activeElement?.closest("#manageModal")))).toBe(true);
    await page.keyboard.press("Escape");
    await expect(page.locator("#manageModal")).toBeHidden();
  });

  test("@ui Manage still switches the deck and downloads a backup", async ({ page }) => {
    await openManage(page);

    const before = await page.locator("#deckSummaryName").innerText();
    const other = await page.locator("#settingsDeckSelect option").nth(1).getAttribute("value");
    await page.locator("#settingsDeckSelect").selectOption(other);
    await expect(page.locator("#deckSummaryName")).not.toHaveText(before);

    // Backup download still fires from the moved panel.
    await page.locator("#tabBackup").click();
    const [download] = await Promise.all([
      page.waitForEvent("download"),
      page.locator("#btnExportFull").click()
    ]);
    expect(download.suggestedFilename()).toMatch(/^reflex-backup-\d{4}-\d{2}-\d{2}\.json$/);
  });

  test("@ui Manage's Edit cards opens the builder for the current deck", async ({ page }) => {
    await openManage(page);
    const deckName = await page.locator("#deckSummaryName").innerText();
    await page.locator("#btnEditCards").click();
    await expect(page.locator("#authorView")).toBeVisible();
    await expect(page.locator("#newDeckTitle")).toHaveText(`Edit Deck · ${deckName}`);
  });

  test("@ui the deck surface carries Edit cards and opens the builder (#28)", async ({ page }) => {
    await page.locator(".home-deck-entry").first().click();
    await expect(page.locator("#practiceModal")).toBeVisible();

    await expect(page.locator("#btnEditCardsDeck")).toBeVisible();
    const deckName = await page.locator("#deckDetailName").innerText();
    await page.locator("#btnEditCardsDeck").click();
    await expect(page.locator("#authorView")).toBeVisible();
    await expect(page.locator("#newDeckTitle")).toHaveText(`Edit Deck · ${deckName}`);
    await expect(page.locator("#tabularDeckName")).toHaveValue(deckName);
  });

  test("@ui the deck surface opens Manage too (#31 decision 1)", async ({ page }) => {
    await page.locator(".home-deck-entry").first().click();
    await expect(page.locator("#practiceModal")).toBeVisible();

    await expect(page.locator("#btnManageDeck")).toBeVisible();
    await page.locator("#btnManageDeck").click();
    await expect(page.locator("#manageModal")).toBeVisible();
    await expect(page.locator("#practiceModal")).toBeHidden();
    await expect(page.locator("#panelDecks")).toBeVisible();
    await expect(page.locator("#deckSummaryName")).not.toHaveText("Loading…");
  });

  test("@ui closing Manage returns focus to its opener", async ({ page }) => {
    // From Settings: focus comes back to the topbar Settings button.
    await page.locator("#btnSettings").click();
    await page.locator("#btnOpenManage").click();
    await expect(page.locator("#manageModal")).toBeVisible();
    await page.keyboard.press("Escape");
    await expect(page.locator("#manageModal")).toBeHidden();
    await expectFocused(page.locator("#btnSettings"));

    // From the deck: focus comes back to the deck card that opened the surface.
    const card = page.locator(".home-deck-entry").first();
    await card.click();
    await page.locator("#btnManageDeck").click();
    await expect(page.locator("#manageModal")).toBeVisible();
    await page.locator("#manageModal [data-close]").click();
    await expect(page.locator("#manageModal")).toBeHidden();
    await expectFocused(card);
  });

  test("@ui all four Manage sub-tabs fit a narrow phone (#51)", async ({ page }) => {
    for (const [width, height] of [[360, 640], [320, 568]]) {
      await page.setViewportSize({ width, height });
      await page.goto("/");
      await expect(page.locator(".home-deck-entry").first()).toBeVisible({ timeout: 15000 });
      await page.locator("#btnSettings").click();
      await page.locator("#btnOpenManage").click();
      await expect(page.locator("#manageModal")).toBeVisible();

      const fit = await page.evaluate(() => {
        const list = document.querySelector("#manageModal .tablist");
        const lr = list.getBoundingClientRect();
        const buttons = [...list.querySelectorAll(".tab-button")].map((b) => {
          const br = b.getBoundingClientRect();
          return { id: b.id, h: Math.round(br.height), inside: br.left >= lr.left - 1 && br.right <= lr.right + 1 };
        });
        return { clientW: list.clientWidth, scrollW: list.scrollWidth, buttons };
      });
      expect(fit.scrollW, `the tab bar must not scroll at ${width}px`).toBeLessThanOrEqual(fit.clientW);
      for (const b of fit.buttons) {
        expect(b.inside, `${b.id} must sit inside the bar at ${width}px`).toBe(true);
        expect(b.h, `${b.id} must keep a 44px touch target`).toBeGreaterThanOrEqual(44);
      }

      // The aria sync still tracks after the reflow.
      await page.locator("#tabCloud").click();
      await expect(page.locator("#tabCloud")).toHaveAttribute("aria-selected", "true");
      await expect(page.locator("#panelCloud")).toBeVisible();
      await expect(page.locator("#panelDecks")).toBeHidden();
    }
  });
});
