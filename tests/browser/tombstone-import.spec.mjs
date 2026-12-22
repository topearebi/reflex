import { test, expect } from "@playwright/test";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";

// #91: an explicit Backup import wins over a prior delete tombstone. The deck
// file carries `updated: 1000`, the device has a delete tombstone at 2000, so
// without the fix the sweep removes the freshly imported deck.
const HERE = dirname(fileURLToPath(import.meta.url));
const FIXTURE = join(HERE, "fixtures", "tombstone-deck.json");

test.describe("@data #91 an explicit import survives a delete tombstone", () => {
  test("@data a deck imported after a delete appears, with its fields and media", async ({ page }) => {
    // Seed the delete tombstone once (not on the reload below).
    await page.addInitScript(() => {
      if (!localStorage.getItem("reflex_v3")) {
        localStorage.setItem("reflex_v3", JSON.stringify({ version: 3, deletedDecks: { "tombstone-test": 2000 } }));
      }
    });
    await page.goto("/");
    await page.waitForFunction(() => !!document.querySelector("#importFile"));

    await page.setInputFiles("#importFile", FIXTURE);
    await page.waitForFunction(() => {
      const d = (JSON.parse(localStorage.getItem("reflex_v3") || "{}").customDecks || {})["tombstone-test"];
      return !!d;
    });

    const tomb = await page.evaluate(
      () => (JSON.parse(localStorage.getItem("reflex_v3") || "{}").deletedDecks || {})["tombstone-test"]
    );
    expect(tomb).toBeUndefined();
    await expect(page.locator(".home-deck-entry", { hasText: "Tombstone Test" })).toBeVisible();

    // Reload and read the store at load: the deck's fields and media survive
    // (playback itself is covered by the #87 clip spec and #89's at-load check).
    await page.reload();
    await page.waitForFunction(() => !!document.querySelector("#importFile"));
    const loaded = await page.evaluate(async () => {
      const { Store, cardView } = await import("/js/state.js");
      const store = new Store();
      await store.init();
      const deck = store.getDeck("tombstone-test");
      const view = cardView(deck, deck.cards.find((c) => c.id === "t1"));
      return { fields: deck.fields.map((f) => f.id), image: view.image, media: view.media };
    });
    expect(loaded.fields).toEqual(["word", "say", "hint", "picture", "sound"]);
    expect(loaded.image).toBe("kids/images/map.png");
    expect(loaded.media).toBe("kids/sounds/m.m4a");
  });
});
