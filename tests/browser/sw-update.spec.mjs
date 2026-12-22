import { test, expect } from "@playwright/test";

// #90: a cached older shell or module must never be served after a deploy. This
// spec drives the real service worker: it poisons the cache with a stale
// document and stale code under the keys the pre-fix (cache-first, ignoreSearch)
// code would hand back, reloads once, and asserts the real app runs. Fixture-free.
test.describe("@build #90 the service worker never serves stale code", () => {
  test("@build a poisoned shell and modules are replaced within one reload", async ({ page }) => {
    await page.goto("/");
    await page.waitForLoadState("networkidle");
    await page.waitForFunction(() => navigator.serviceWorker && navigator.serviceWorker.controller);
    // Wait until the install precache holds a versioned entry point.
    await page.waitForFunction(async () => {
      for (const name of await caches.keys()) {
        const keys = (await (await caches.open(name)).keys()).map((r) => r.url);
        if (keys.some((u) => /\/js\/app\.js\?v=\d+$/.test(u))) return true;
      }
      return false;
    });

    const poisoned = await page.evaluate(async () => {
      const html = "<!doctype html><title>STALE-SHELL</title><body>STALE-SHELL</body>";
      const script = "export const __stale = 1; // STALE-SHELL";
      const body = (type) =>
        new Response(type === "script" ? script : type === "css" ? "/* STALE-SHELL */" : html, {
          headers: { "Content-Type": type === "script" ? "text/javascript" : type === "css" ? "text/css" : "text/html" }
        });
      let touched = 0;
      for (const name of await caches.keys()) {
        const cache = await caches.open(name);
        // Drop the real versioned copies so only the poisoned entries can answer.
        for (const key of await cache.keys()) {
          if (/\?v=\d+$/.test(key.url) || key.url.endsWith("/index.html") || key.url.endsWith("/")) {
            await cache.delete(key);
          }
        }
        await cache.put("./", body("html"));
        await cache.put("./index.html", body("html"));
        await cache.put("./js/app.js", body("script"));
        await cache.put("./js/app.js?v=43", body("script")); // the old ignoreSearch entry
        await cache.put("./js/state.js", body("script")); // an unversioned ES-module import
        await cache.put("./css/app.css", body("css"));
        touched += 1;
      }
      return touched;
    });
    expect(poisoned).toBeGreaterThan(0);

    // One reload must run the new (real) app, never the poisoned shell or modules.
    await page.reload();
    await expect(page.locator("#homeHub")).toHaveAttribute("aria-busy", "false", { timeout: 15000 });
    expect(await page.content()).not.toContain("STALE-SHELL");
    await expect(page.locator(".home-deck-entry").first()).toBeVisible({ timeout: 15000 });
  });

  // AC2 on the cache-first path: an older `?v=` entry must not answer a newer
  // request for a static (non-code) asset. This is what `ignoreSearch` broke.
  test("@build a ?v-bumped static asset is not answered by an older cache entry", async ({ page }) => {
    await page.goto("/");
    await page.waitForFunction(() => navigator.serviceWorker && navigator.serviceWorker.controller);
    await page.waitForFunction(async () => (await caches.keys()).length > 0);

    await page.evaluate(async () => {
      for (const name of await caches.keys()) {
        const cache = await caches.open(name);
        // Leave only a stale `?v=43` entry: with ignoreSearch it would answer a
        // `?v=44` request; with the exact match it is bypassed for the network.
        for (const key of await cache.keys()) {
          if (key.url.includes("icon-192.png")) await cache.delete(key);
        }
        await cache.put(
          "./assets/icons/icon-192.png?v=43",
          new Response("STALE-ASSET", { headers: { "Content-Type": "image/png" } })
        );
      }
    });

    const res = await page.evaluate(async () => {
      const r = await fetch("./assets/icons/icon-192.png?v=44");
      return { ok: r.ok, contentType: r.headers.get("content-type"), body: await r.text() };
    });
    expect(res.ok).toBe(true);
    expect(res.contentType).toContain("image/png");
    expect(res.body).not.toContain("STALE-ASSET");
  });

  // AC4: offline still opens the app from the cache.
  test("@build the app opens from the cache while offline", async ({ page, context }) => {
    await page.goto("/");
    await page.waitForFunction(() => navigator.serviceWorker && navigator.serviceWorker.controller);
    await page.waitForFunction(async () => {
      for (const name of await caches.keys()) {
        const keys = (await (await caches.open(name)).keys()).map((r) => r.url);
        if (keys.some((u) => /\/js\/app\.js\?v=\d+$/.test(u))) return true;
      }
      return false;
    });

    await context.setOffline(true);
    try {
      await page.reload();
      await expect(page.locator("#homeHub")).toHaveAttribute("aria-busy", "false", { timeout: 15000 });
      await expect(page.locator(".home-deck-entry").first()).toBeVisible({ timeout: 15000 });
    } finally {
      await context.setOffline(false);
    }
  });
});
