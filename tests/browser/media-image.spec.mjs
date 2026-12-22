import { test, expect } from "@playwright/test";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";

// #87: a deck can carry its own image files. An image-field value that is a
// same-origin relative path is shown directly; an external URL is refused and
// the image stays hidden.
const HERE = dirname(fileURLToPath(import.meta.url));

// A 1x1 PNG, served by an intercepted route so the test needs no binary fixture.
const PNG = Buffer.from(
  "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==",
  "base64"
);

test.use({ serviceWorkers: "block" });

async function openDeck(page, fixture, name) {
  await page.goto("/");
  await page.waitForFunction(() => !!document.querySelector("#importFile"));
  await page.setInputFiles("#importFile", join(HERE, "fixtures", fixture));
  await page.waitForFunction((id) => {
    try { return !!JSON.parse(localStorage.getItem("reflex_v3")).customDecks[id]; } catch { return false; }
  }, name === "Image Test · #87" ? "image-test" : "image-external");
  await page.locator(".home-deck-entry", { hasText: name }).click();
  await expect(page.locator("#practiceModal")).toBeVisible();
  await page.locator("#btnStart").click();
  await expect(page.locator("#stage")).toBeVisible();
}

test.describe("@ui #87 a deck can carry its own image files", () => {
  test("@ui a same-origin image path is shown on the card", async ({ page }) => {
    const hits = [];
    await page.route("**/images/dot.png", async (route) => {
      hits.push(route.request().url());
      await route.fulfill({ status: 200, contentType: "image/png", body: PNG });
    });

    await openDeck(page, "image-deck.json", "Image Test · #87");

    const img = page.locator("#cardImage");
    await expect(img).toBeVisible();
    await expect.poll(() => hits.length).toBeGreaterThan(0);
    expect(await img.getAttribute("src")).toContain("images/dot.png");
  });

  test("@ui an external image URL is not shown", async ({ page }) => {
    const external = [];
    await page.route("**/*evil.example/**", async (route) => { external.push(route.request().url()); await route.abort(); });

    await openDeck(page, "image-external.json", "Image External · #87");

    await expect(page.locator("#cardImage")).toBeHidden();
    expect(external.length).toBe(0);
  });

  test("@ui a media-id image still shows from the local store (unchanged)", async ({ page }) => {
    await page.goto("/");
    await page.waitForFunction(() => !!document.querySelector("#importFile"));
    await page.setInputFiles("#importFile", join(HERE, "fixtures", "image-deck.json"));
    await page.waitForFunction(() => {
      try { return !!JSON.parse(localStorage.getItem("reflex_v3")).customDecks["image-test"]; } catch { return false; }
    });

    const id = await page.evaluate(async (b64) => {
      const { MediaStore } = await import("/js/media-store.js");
      const store = new MediaStore();
      const bytes = Uint8Array.from(atob(b64), (c) => c.charCodeAt(0));
      return await store.put(null, new Blob([bytes], { type: "image/png" }), { type: "image/png" });
    }, PNG.toString("base64"));

    await page.evaluate((mediaId) => {
      const s = JSON.parse(localStorage.getItem("reflex_v3"));
      s.customDecks["image-test"].cards[0].values.picture = mediaId;
      localStorage.setItem("reflex_v3", JSON.stringify(s));
    }, id);
    await page.reload();
    await page.waitForFunction(() => !!document.querySelector("#importFile"));

    await page.locator(".home-deck-entry", { hasText: "Image Test" }).click();
    await expect(page.locator("#practiceModal")).toBeVisible();
    await page.locator("#btnStart").click();
    await expect(page.locator("#stage")).toBeVisible();
    const img = page.locator("#cardImage");
    await expect(img).toBeVisible();
    expect(await img.getAttribute("src")).toMatch(/^blob:/);
  });

  test("@ui a missing image path keeps the image hidden", async ({ page }) => {
    await page.route("**/images/dot.png", (route) => route.fulfill({ status: 404, contentType: "text/plain", body: "" }));
    await openDeck(page, "image-deck.json", "Image Test · #87");
    await expect(page.locator("#cardImage")).toBeHidden();
  });
});
