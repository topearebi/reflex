import { test, expect } from "@playwright/test";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";

// #89: importing a deck over an existing same-id deck reconciles the field
// schema (an incoming superset is adopted) and never silently drops a value.
const HERE = dirname(fileURLToPath(import.meta.url));
const OLD = join(HERE, "fixtures", "import-merge-old.json");
const NEW = join(HERE, "fixtures", "import-merge-new.json");
const DROP_BASE = join(HERE, "fixtures", "import-merge-dropped-base.json");
const DROPPED = join(HERE, "fixtures", "import-merge-dropped.json");

const readDeck = (page, id) =>
  page.evaluate((deckId) => (JSON.parse(localStorage.getItem("reflex_v3") || "{}").customDecks || {})[deckId], id);

test.describe("@data @ui #89 importing a newer deck reconciles the field schema", () => {
  test("@data the new fields and values survive an import and load", async ({ page }) => {
    await page.goto("/");
    await page.waitForFunction(() => !!document.querySelector("#importFile"));

    await page.setInputFiles("#importFile", OLD);
    await page.waitForFunction(() => {
      const d = (JSON.parse(localStorage.getItem("reflex_v3") || "{}").customDecks || {})["import-merge"];
      return d && d.fields.length === 2;
    });

    await page.setInputFiles("#importFile", NEW);
    await page.waitForFunction(() => {
      const d = (JSON.parse(localStorage.getItem("reflex_v3") || "{}").customDecks || {})["import-merge"];
      return d && d.fields.some((f) => f.id === "picture") && d.cards.length === 2;
    });

    const stored = await readDeck(page, "import-merge");
    expect(stored.fields.map((f) => f.id)).toEqual(["word", "say", "hint", "picture", "sound"]);
    const c2 = stored.cards.find((c) => c.id === "c2");
    expect(c2.values.picture).toBe("kids/images/map.png");
    expect(c2.values.sound).toBe("kids/sounds/m.m4a");
    expect(stored.cards.filter((c) => c.id === "c1").length).toBe(1);

    // Reload, then read the store at load through the app's own module: the
    // merged schema is what `cardView` resolves, so the media is no longer
    // stripped (this is the actual bug — storage already had the values).
    await page.reload();
    await page.waitForFunction(() => !!document.querySelector("#importFile"));
    const load = await page.evaluate(async () => {
      const { Store, cardView } = await import("/js/state.js");
      const store = new Store();
      await store.init();
      const deck = store.getDeck("import-merge");
      const view = (id) => cardView(deck, deck.cards.find((c) => c.id === id));
      return { fields: deck.fields.map((f) => f.id), c1: view("c1"), c2: view("c2") };
    });
    expect(load.fields).toEqual(["word", "say", "hint", "picture", "sound"]);
    expect(load.c2.image).toBe("kids/images/map.png");
    expect(load.c2.media).toBe("kids/sounds/m.m4a");
    // c1 existed before the second import; it gained the picture too.
    expect(load.c1.image).toBe("kids/images/cat.png");

    await expect(page.locator(".home-deck-entry", { hasText: "Import Merge Test" })).toBeVisible();
  });

  test("@data @ui a value the merged schema cannot represent is reported over an existing deck", async ({ page }) => {
    await page.goto("/");
    await page.waitForFunction(() => !!document.querySelector("#importFile"));

    await page.setInputFiles("#importFile", DROP_BASE);
    await page.waitForFunction(() => {
      const d = (JSON.parse(localStorage.getItem("reflex_v3") || "{}").customDecks || {})["import-merge-drop"];
      return !!d;
    });

    // The second import is over the existing deck, and its `bonus` value has no
    // field to hold it: the app must say so, not drop it silently.
    await page.setInputFiles("#importFile", DROPPED);
    await expect(page.locator("#toast")).toContainText("not represented", { timeout: 15000 });
    await expect(page.locator("#toast")).toContainText("bonus");
  });
});
