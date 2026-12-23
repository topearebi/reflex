import { test, expect } from "@playwright/test";

// #112: the mode collapse needs no data migration. In a real browser, Drill and
// Review sessions leave progress/exposure in storage and never a practice route,
// and the per-deck strictness key survives sessions and reloads. Data-only guard
// for epic #99 (story E).

const STORAGE_KEY = "reflex_v3";
const ROUTE_IDS = ["reflex", "contextual-cloze", "variable-cloze", "sensory-flash", "strict-production"];
const RETIRED_MODES = ["recall", "cloze", "audio"];
const STRICTNESS = ["standard", "relaxed", "strict"];

async function gotoHome(page) {
  await page.goto("/");
  await expect(page.locator(".home-deck-entry").first()).toBeVisible({ timeout: 15000 });
}

async function currentDeckId(page) {
  return page.evaluate((key) => JSON.parse(localStorage.getItem(key) || "{}").prefs?.currentDeckId, STORAGE_KEY);
}

/** Reads the current card's answer from the built-in deck (Drill hides it). */
async function answerCurrentCard(page) {
  const prompt = (await page.locator("#cardPrompt").innerText()).trim();
  const answer = await page.evaluate(async (p) => {
    const { Store, cardView } = await import("/js/state.js");
    const store = new Store();
    await store.init();
    const deck = store.currentDeck;
    for (const c of deck.cards) {
      const v = cardView(deck, c);
      if (v.prompt === p) return v.answer;
    }
    return null;
  }, prompt);
  return answer;
}

/** Runs a Drill session to a scored correct (typing the card's own answer). */
async function runDrill(page) {
  await page.locator(".home-deck-entry").first().click();
  await expect(page.locator("#practiceModal")).toBeVisible();
  await page.locator('.mode-card[data-mode="drill"]').click();
  await page.locator("#btnStart").click();
  await expect(page.locator("#stage")).toBeVisible();
  await expect(page.locator("body")).toHaveAttribute("data-route", /^(reflex|strict-production)$/);
  const answer = await answerCurrentCard(page);
  expect(answer).toBeTruthy();
  await page.locator("#answerInput").fill(answer);
  await page.waitForFunction(
    (key) => Object.keys(JSON.parse(localStorage.getItem(key) || "{}").progress || {}).length > 0,
    STORAGE_KEY,
    { timeout: 15000 }
  );
}

/** Runs a Review session to its first reveal (which banks exposure). */
async function runReview(page) {
  // The pre-Review exposure total, so the wait proves Review added exposure.
  const before = await page.evaluate(
    (key) => Object.values(JSON.parse(localStorage.getItem(key) || "{}").seen || {}).reduce((s, e) => s + (e.n || 0), 0),
    STORAGE_KEY
  );
  await page.locator(".home-deck-entry").first().click();
  await expect(page.locator("#practiceModal")).toBeVisible();
  await page.locator('.mode-card[data-mode="review"]').click();
  await page.locator("#btnStart").click();
  await expect(page.locator("#stage")).toBeVisible();
  await expect(page.locator("body")).toHaveAttribute("data-route", "sensory-flash");
  await page.waitForFunction(
    ({ key, prior }) =>
      Object.values(JSON.parse(localStorage.getItem(key) || "{}").seen || {}).reduce((s, e) => s + (e.n || 0), 0) > prior,
    { key: STORAGE_KEY, prior: before },
    { timeout: 15000 }
  );
}

/** Every key name and string value anywhere in localStorage (JSON, or JSONL for the ledger). */
async function scanStorage(page) {
  return page.evaluate(() => {
    const keys = [];
    const values = [];
    const walk = (x) => {
      if (Array.isArray(x)) x.forEach(walk);
      else if (x && typeof x === "object") {
        for (const [k, v] of Object.entries(x)) {
          keys.push(k);
          walk(v);
        }
      } else if (typeof x === "string") values.push(x);
    };
    for (let i = 0; i < localStorage.length; i++) {
      const name = localStorage.key(i);
      keys.push(name);
      const raw = localStorage.getItem(name);
      try {
        walk(JSON.parse(raw));
      } catch {
        for (const line of raw.split("\n")) {
          try {
            walk(JSON.parse(line));
          } catch {
            values.push(line);
          }
        }
      }
    }
    return { keys, values };
  });
}

test.describe("@data #112 no mode data migration; the strictness key is not repurposed", () => {
  test("@data Drill and Review sessions leave progress/exposure and no practice route", async ({ page }) => {
    await gotoHome(page);
    const deckId = await currentDeckId(page);
    expect(deckId).toBeTruthy();

    await runDrill(page);
    await gotoHome(page);
    await runReview(page);

    const state = await page.evaluate((key) => JSON.parse(localStorage.getItem(key) || "{}"), STORAGE_KEY);
    expect(Object.keys(state.progress || {}).length).toBeGreaterThan(0);
    expect(Object.keys(state.seen || {}).length).toBeGreaterThan(0);

    // No practice route or retired mode is stored as any key or value.
    const { keys, values } = await scanStorage(page);
    for (const name of ["route", "activeRoute", "practiceMode", "practiceRoute"]) {
      expect(keys, `persisted key ${name}`).not.toContain(name);
    }
    for (const value of values) {
      expect(ROUTE_IDS, `route value ${value}`).not.toContain(value);
      expect(RETIRED_MODES, `retired mode value ${value}`).not.toContain(value);
    }

    // `prefs.decks[id].mode` was not repurposed: it holds a strictness value.
    const mode = (state.prefs.decks[deckId] || {}).mode;
    if (mode != null) expect(STRICTNESS).toContain(mode);
  });

  test("@data the stored strictness key survives Drill and Review sessions and two reloads", async ({ page }) => {
    await gotoHome(page);
    const deckId = await currentDeckId(page);
    expect(deckId).toBeTruthy();

    // Set strictness through the practice surface, the way a learner does.
    await page.locator(".home-deck-entry").first().click();
    await expect(page.locator("#practiceModal")).toBeVisible();
    await page.locator("#modeSelect").selectOption("strict");
    await page.locator("#practiceModal [data-close]").first().click();
    const stored = await page.evaluate((key) => JSON.parse(localStorage.getItem(key) || "{}"), STORAGE_KEY);
    expect(stored.prefs.decks[deckId].mode).toBe("strict");

    // A session in each mode saves state; the strictness key must not be clobbered.
    await runDrill(page);
    await gotoHome(page);
    await runReview(page);

    for (const round of [1, 2]) {
      await page.reload();
      await expect(page.locator(".home-deck-entry").first()).toBeVisible({ timeout: 15000 });
      const state = await page.evaluate((key) => JSON.parse(localStorage.getItem(key) || "{}"), STORAGE_KEY);
      expect(state.prefs.decks[deckId].mode, `reload ${round}`).toBe("strict");
    }
  });
});
