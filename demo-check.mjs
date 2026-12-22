import { chromium } from "@playwright/test";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";

const HERE = dirname(fileURLToPath(import.meta.url));
const BASE = "http://127.0.0.1:3010";
let browser;
const ok = (c, m) => { console.log((c ? "PASS " : "FAIL ") + m); if (!c) process.exitCode = 1; };

try {
  browser = await chromium.launch();
  const page = await browser.newPage();
  await page.addInitScript(() => {
    window.__spoken = [];
    window.__webaudioStarts = 0;
    if (window.AudioBufferSourceNode) {
      const orig = window.AudioBufferSourceNode.prototype.start;
      window.AudioBufferSourceNode.prototype.start = function (...a) { window.__webaudioStarts++; return orig.apply(this, a); };
    }
    const synth = { getVoices: () => [{ name: "English (UK)", lang: "en-GB", default: true }], addEventListener() {}, removeEventListener() {}, cancel() {}, speak(u) { window.__spoken.push(u.text); if (typeof u.onend === "function") setTimeout(() => u.onend(), 0); } };
    Object.defineProperty(window, "speechSynthesis", { value: synth, configurable: true });
    class F { constructor(t) { this.text = t; this.onend = null; this.onerror = null; } }
    Object.defineProperty(window, "SpeechSynthesisUtterance", { value: F, configurable: true });
  });
  const clipResp = [];
  page.on("response", (r) => { if (r.url().includes("/sounds/")) clipResp.push(`${r.url().split("/").pop()}:${r.status()}`); });

  await page.goto(BASE + "/", { waitUntil: "domcontentloaded" });
  await page.waitForFunction(() => !!document.querySelector("#importFile"));
  await page.setInputFiles("#importFile", join(HERE, "kids-decks", "phonics-demo.json"));
  await page.waitForFunction(() => { try { return !!JSON.parse(localStorage.getItem("reflex_v3")).customDecks["phonics-demo"]; } catch { return false; } });
  console.log("demo deck imported");

  await page.locator(".home-deck-entry", { hasText: "Phonics demo" }).click();
  await page.locator("#practiceModal").waitFor({ state: "visible" });
  console.log("start:", await page.locator("#btnStart").textContent());
  await page.locator('.mode-card[data-mode="audio"]').click();
  await page.locator("#btnStart").click();
  await page.locator("#stage").waitFor({ state: "visible" });

  // Reveal a few cards; each should play a real clip, never speech.
  for (let i = 0; i < 3; i++) {
    await page.locator("#sensoryTapSurface").click();
    await page.waitForTimeout(700);
  }
  const starts = await page.evaluate(() => window.__webaudioStarts);
  const spoken = await page.evaluate(() => window.__spoken);
  console.log("clip responses:", clipResp.slice(0, 6).join(" "));
  console.log("webaudio starts:", starts, "| spoken:", JSON.stringify(spoken));
  ok(clipResp.some((r) => r.endsWith(":200")), "clip files served 200");
  ok(starts > 0, "clips played through Web Audio (decoded)");
  ok(spoken.length === 0, "no speech used");
  console.log(process.exitCode ? "\nSOME CHECKS FAILED" : "\nALL DEMO CHECKS PASSED");
} catch (e) {
  console.log("ERR:", e.message);
  process.exitCode = 1;
} finally {
  if (browser) await browser.close();
}
