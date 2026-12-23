import { test, expect } from "@playwright/test";
import { expectFocused } from "./helpers.mjs";

// #68: a speaker button on the card speaks the current card's own side on
// demand, returns focus to the input, and is hidden in Audio Flashcards.
// speechSynthesis is stubbed so the utterance handed to the engine can be read
// back, without depending on the host's installed voices.
test.describe("@audio card speaker button (#68)", () => {
  test.beforeEach(async ({ page }) => {
    await page.addInitScript(() => {
      const voices = [
        { name: "English (US)", lang: "en-US", default: true },
        { name: "Chinese (Mainland)", lang: "zh-CN" }
      ];
      window.__spoken = [];
      window.__cancels = 0;
      const synth = {
        getVoices: () => voices,
        addEventListener() {},
        removeEventListener() {},
        cancel() {
          window.__cancels += 1;
        },
        speak(u) {
          window.__spoken.push({
            text: u.text,
            lang: u.lang,
            voiceLang: u.voice?.lang ?? null
          });
          if (typeof u.onend === "function") setTimeout(() => u.onend(), 0);
        }
      };
      Object.defineProperty(window, "speechSynthesis", { value: synth, configurable: true });
      class FakeUtterance {
        constructor(text) {
          this.text = text;
          this.lang = "";
          this.voice = null;
          this.rate = 1;
          this.onend = null;
          this.onerror = null;
        }
      }
      Object.defineProperty(window, "SpeechSynthesisUtterance", {
        value: FakeUtterance,
        configurable: true
      });
    });
    await page.goto("/");
    await expect(page.locator(".home-deck-entry").first()).toBeVisible({ timeout: 15000 });
  });

  // Starts Recall on the Mandarin deck, whose spoken side is the hanzi prompt.
  const startRecall = async (page) => {
    await page.locator(".home-deck-entry", { hasText: "HSK 1" }).click();
    await expect(page.locator("#practiceModal")).toBeVisible();
    await page.locator("#btnStart").click();
    await expect(page.locator("#stage")).toBeVisible();
  };

  test("@audio the speaker button speaks the card and returns focus (#68)", async ({ page }) => {
    await startRecall(page);

    const speak = page.locator("#btnSpeak");
    await expect(speak).toBeVisible();

    // A ≥44px target.
    const box = await speak.boundingBox();
    expect(box.width).toBeGreaterThanOrEqual(44);
    expect(box.height).toBeGreaterThanOrEqual(44);

    const prompt = (await page.locator("#cardPrompt").innerText()).trim();
    await page.evaluate(() => {
      window.__spoken.length = 0;
      window.__cancels = 0;
    });
    await speak.click();

    await expect.poll(() => page.evaluate(() => window.__spoken.length)).toBeGreaterThan(0);
    const spoken = await page.evaluate(() => window.__spoken);
    expect(spoken[spoken.length - 1].text).toBe(prompt);
    expect(spoken[spoken.length - 1].lang).toBe("zh-CN");

    // Typing is not disturbed: focus returns to the answer input.
    await expectFocused(page.locator("#answerInput"));

    // Pressing it again restarts the utterance while it is still live: the app
    // cancels the in-flight speech first (#70 — an idle synthesizer is left
    // alone, so signal a live one to exercise the restart).
    await page.evaluate(() => {
      window.speechSynthesis.speaking = true;
    });
    const cancelsBefore = await page.evaluate(() => window.__cancels);
    await speak.click();
    await expect.poll(() => page.evaluate(() => window.__cancels)).toBeGreaterThan(cancelsBefore);
  });

  test("@audio the speaker button is keyboard focusable and speaks on Enter (#68)", async ({ page }) => {
    await startRecall(page);
    const speak = page.locator("#btnSpeak");
    await speak.focus();
    await expectFocused(speak);

    await page.evaluate(() => {
      window.__spoken.length = 0;
    });
    await page.keyboard.press("Enter");
    await expect.poll(() => page.evaluate(() => window.__spoken.length)).toBeGreaterThan(0);
    await expectFocused(page.locator("#answerInput"));
  });

  test("@audio the speaker button is hidden in Audio Flashcards (#68)", async ({ page }) => {
    await page.locator(".home-deck-entry", { hasText: "HSK 1" }).click();
    await expect(page.locator("#practiceModal")).toBeVisible();
    await page.locator('.mode-card[data-mode="review"]').click();
    await page.locator("#btnStart").click();
    await expect(page.locator("#stage")).toBeVisible();
    await expect(page.locator("#btnSpeak")).toBeHidden();
  });

  test("@audio the speaker button hides when speech is turned off (#68)", async ({ page }) => {
    await startRecall(page);
    await expect(page.locator("#btnSpeak")).toBeVisible();

    await page.locator("#btnSettings").click();
    await expect(page.locator("#settingsModal")).toBeVisible();
    await page.locator("#settingsModal #optAudio").uncheck();
    await page.locator("#settingsModal [data-close]").first().click();
    await expect(page.locator("#settingsModal")).toBeHidden();

    await expect(page.locator("#btnSpeak")).toBeHidden();
  });
});

// #68: without speechSynthesis support the button must stay hidden even when
// the speech preference is on.
test.describe("@audio card speaker button without speech support (#68)", () => {
  test.beforeEach(async ({ page }) => {
    await page.addInitScript(() => {
      Object.defineProperty(window, "speechSynthesis", { value: undefined, configurable: true });
    });
    await page.goto("/");
    await expect(page.locator(".home-deck-entry").first()).toBeVisible({ timeout: 15000 });
  });

  test("@audio the speaker button stays hidden when speechSynthesis is unavailable (#68)", async ({ page }) => {
    await page.locator(".home-deck-entry", { hasText: "HSK 1" }).click();
    await expect(page.locator("#practiceModal")).toBeVisible();
    await page.locator("#btnStart").click();
    await expect(page.locator("#stage")).toBeVisible();
    await expect(page.locator("#btnSpeak")).toBeHidden();
  });
});
