import { test, expect } from "@playwright/test";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";

// #87: a deck can carry its own clip files. A card whose audio-field value is a
// same-origin relative path is fetched and played through the Web Audio tier;
// speech stays the fallback. The clip is served by an intercepted route so the
// test needs no binary fixture in the repo.
const HERE = dirname(fileURLToPath(import.meta.url));
const FIXTURE = join(HERE, "fixtures", "clip-deck.json");

// The app's service worker passes the clip fetch through, and Playwright's
// page.route does not intercept service-worker requests — block it here so the
// clip request is observable.
test.use({ serviceWorkers: "block" });

/** A short, valid 16-bit mono WAV of silence that decodeAudioData accepts. */
function silenceWav(samples = 800, sampleRate = 8000) {
  const data = Buffer.alloc(samples * 2);
  const header = Buffer.alloc(44);
  header.write("RIFF", 0);
  header.writeUInt32LE(36 + data.length, 4);
  header.write("WAVE", 8);
  header.write("fmt ", 12);
  header.writeUInt32LE(16, 16);
  header.writeUInt16LE(1, 20); // PCM
  header.writeUInt16LE(1, 22); // mono
  header.writeUInt32LE(sampleRate, 24);
  header.writeUInt32LE(sampleRate * 2, 28);
  header.writeUInt16LE(2, 32);
  header.writeUInt16LE(16, 34);
  header.write("data", 36);
  header.writeUInt32LE(data.length, 40);
  return Buffer.concat([header, data]);
}

test.describe("@audio #87 a deck can carry its own clip files", () => {
  test.beforeEach(async ({ page }) => {
    await page.addInitScript(() => {
      window.__spoken = [];
      const synth = {
        getVoices: () => [{ name: "English (US)", lang: "en-US", default: true }],
        addEventListener() {}, removeEventListener() {}, cancel() {},
        speak(u) { window.__spoken.push({ text: u.text }); if (typeof u.onend === "function") setTimeout(() => u.onend(), 0); }
      };
      Object.defineProperty(window, "speechSynthesis", { value: synth, configurable: true });
      class FakeUtterance { constructor(t) { this.text = t; this.lang = ""; this.voice = null; this.onend = null; this.onerror = null; } }
      Object.defineProperty(window, "SpeechSynthesisUtterance", { value: FakeUtterance, configurable: true });
    });
  });

  test("@audio the clip is fetched and played; speech is not used", async ({ page }) => {
    const wav = silenceWav();
    const hits = [];
    await page.route("**/sounds/test-clip.wav", async (route) => {
      hits.push(route.request().url());
      await route.fulfill({ status: 200, contentType: "audio/wav", body: wav });
    });

    await page.goto("/");
    await page.waitForFunction(() => !!document.querySelector("#importFile"));
    await page.setInputFiles("#importFile", FIXTURE);
    await page.waitForFunction(() => {
      try { return !!JSON.parse(localStorage.getItem("reflex_v3")).customDecks["clip-test"]; } catch { return false; }
    });

    // Open the deck, choose Audio Flashcards, run it, reveal the card.
    await page.locator(".home-deck-entry", { hasText: "Clip Test" }).click();
    await expect(page.locator("#practiceModal")).toBeVisible();
    await page.locator('.mode-card[data-mode="audio"]').click();
    await page.locator("#btnStart").click();
    await expect(page.locator("#stage")).toBeVisible();
    await page.locator("#sensoryTapSurface").dispatchEvent("click");

    // The clip path is requested, and no speech is spoken for it.
    await expect.poll(() => hits.length).toBeGreaterThan(0);
    await page.waitForTimeout(300);
    expect(hits[0]).toContain("/sounds/test-clip.wav");
    expect(await page.evaluate(() => window.__spoken.length)).toBe(0);
  });

  test("@audio an external clip URL is not fetched", async ({ page }) => {
    const external = [];
    await page.route("**/*evil.example/**", async (route) => { external.push(route.request().url()); await route.abort(); });

    await page.goto("/");
    const spoken = await page.evaluate(async () => {
      const { AudioController } = await import("/js/audio.js");
      window.__spoken.length = 0;
      const controller = new AudioController({ autoUnlock: false, mediaResolver: async () => null });
      await controller.playCurrent({ id: "x", prompt: "sh", speech: "ship", media: "https://evil.example/x.mp3", lang: "en" }, "reveal");
      return window.__spoken.length;
    });

    expect(external.length).toBe(0);
    expect(spoken).toBeGreaterThan(0); // speech fallback ran
  });
});
