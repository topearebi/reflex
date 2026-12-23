import { test, expect } from "@playwright/test";

// #65: speech picks a matching voice and maps a script tag to a spoken locale.
// #66: speech detects the language from the script when nothing declares one.
// The real speechSynthesis is stubbed so the utterance actually handed to the
// engine can be read back, without depending on the host's installed voices.
test.describe("@audio speech voice selection (#65) and language detection (#66)", () => {
  test.beforeEach(async ({ page }) => {
    await page.addInitScript(() => {
      const voices = [
        { name: "English (US)", lang: "en-US", default: true },
        { name: "Chinese (Mainland)", lang: "zh-CN" }
      ];
      window.__spoken = [];
      const synth = {
        getVoices: () => voices,
        addEventListener() {},
        removeEventListener() {},
        cancel() {},
        speak(u) {
          window.__spoken.push({
            text: u.text,
            lang: u.lang,
            voiceLang: u.voice?.lang ?? null,
            voiceName: u.voice?.name ?? null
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
          this.onend = null;
          this.onerror = null;
        }
      }
      Object.defineProperty(window, "SpeechSynthesisUtterance", {
        value: FakeUtterance,
        configurable: true
      });
    });
  });

  test("@audio Audio Flashcards speaks the Mandarin card with a zh-CN voice", async ({ page }) => {
    await page.goto("/");
    await expect(page.locator(".home-deck-entry").first()).toBeVisible({ timeout: 15000 });

    await page.locator(".home-deck-entry", { hasText: "HSK 1" }).click();
    await expect(page.locator("#practiceModal")).toBeVisible();
    await page.locator('.mode-card[data-mode="review"]').click();
    await page.locator("#btnStart").click();
    await expect(page.locator("#stage")).toBeVisible();

    // Reveal the card; #65 speaks at reveal (reinforcement), not on arrival.
    await page.locator("#sensoryTapSurface").dispatchEvent("click");
    await expect.poll(() => page.evaluate(() => window.__spoken.length)).toBeGreaterThan(0);

    const spoken = await page.evaluate(() => window.__spoken);
    expect(spoken[0].voiceLang).toBe("zh-CN");
    expect(spoken[0].voiceName).toBe("Chinese (Mainland)");
    // `zh-Hans` is mapped to its spoken locale before speaking.
    expect(spoken[0].lang).toBe("zh-CN");
  });

  test("@audio an undeclared language is detected from the card's script (#66)", async ({ page }) => {
    await page.goto("/");

    const spoken = await page.evaluate(async () => {
      const { AudioController } = await import("/js/audio.js");
      window.__spoken.length = 0;
      const controller = new AudioController({ autoUnlock: false });
      // A card and deck that name no language: the Cyrillic script must decide.
      await controller.playCurrent({ id: "ru-1", prompt: "привет", speech: "привет" });
      return window.__spoken[window.__spoken.length - 1];
    });

    expect(spoken.text).toBe("привет");
    expect(spoken.lang).toBe("ru");
  });
});
