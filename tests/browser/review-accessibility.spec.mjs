import { test, expect } from "@playwright/test";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";
import { expectFocused } from "./helpers.mjs";

// #117: the Review player's accessibility. The six controls are named and sit
// outside the card's live region; focus is retained across a state change by one
// general rule; Previous at the first entry uses aria-disabled and ignores
// activation. Each state is checked on its own (manual, auto-playing,
// auto-paused), never a single impossible pass.
const HERE = dirname(fileURLToPath(import.meta.url));
const FIXTURE = join(HERE, "fixtures", "review-player.json");

let errors;
test.beforeEach(async ({ page }) => {
  errors = [];
  page.on("pageerror", (e) => errors.push(`pageerror: ${e.message}`));
  page.on("console", (msg) => {
    if (msg.type() === "error") errors.push(`console.error: ${msg.text()}`);
  });
  await page.goto("/");
  await expect(page.locator(".home-deck-entry").first()).toBeVisible({ timeout: 15000 });
});

test.afterEach(async () => {
  expect(errors).toEqual([]);
});

async function importDecks(page) {
  await page.setInputFiles("#importFile", FIXTURE);
  await page.waitForFunction(() => {
    const d = JSON.parse(localStorage.getItem("reflex_v3") || "{}").customDecks || {};
    return Boolean(d["review-one"] && d["review-two"] && d["review-sentence"]);
  });
}

async function openReview(page, name, { manual = true } = {}) {
  await importDecks(page);
  await page.locator(".home-deck-entry", { hasText: name }).click();
  await expect(page.locator("#practiceModal")).toBeVisible();
  await page.locator('.mode-card[data-mode="review"]').click();
  await expect(page.locator("#paceControl")).toBeVisible();
  if (manual) await page.locator("#paceManual").click();
  await page.locator("#btnStart").click();
  await expect(page.locator("#stage")).toBeVisible();
}

/** Import, open a deck and start Review auto, then Pause on the surface. */
async function openPausedAutoReview(page, name) {
  await importDecks(page);
  await page.locator(".home-deck-entry", { hasText: name }).click();
  await expect(page.locator("#practiceModal")).toBeVisible();
  await page.locator('.mode-card[data-mode="review"]').click();
  await expect(page.locator("#paceControl")).toBeVisible();
  await page.evaluate(() => document.getElementById("btnReviewPause").click());
  await page.locator("#btnStart").click();
  await expect(page.locator("#stage")).toBeVisible();
}

/** Seed a slow pacing default so auto-playing states are deterministic. */
async function seedSlowPacing(page) {
  await page.addInitScript(() => {
    try {
      const raw = JSON.parse(localStorage.getItem("reflex_v3") || "{}");
      raw.prefs = { ...(raw.prefs || {}), review: { preset: "custom", custom: { front: 15, afterSpeech: 15, silent: 15 } } };
      localStorage.setItem("reflex_v3", JSON.stringify(raw));
    } catch {}
  });
  await page.reload();
  await expect(page.locator(".home-deck-entry").first()).toBeVisible({ timeout: 15000 });
}

/**
 * Focus the first visible player control, then Tab and collect the ids of the
 * player controls reached, in order. Hidden controls are skipped by the browser,
 * so this is exactly the Tab order a screen-reader user would walk.
 */
async function tabThroughControls(page) {
  await page.evaluate(() => {
    const layer = document.getElementById("reviewControls");
    const first = [...layer.querySelectorAll("button")].find((b) => !b.hidden);
    first?.focus();
  });
  const order = [];
  for (let i = 0; i < 8; i += 1) {
    const id = await page.evaluate(() => document.activeElement?.id || "");
    if (!id.startsWith("btnReview")) break;
    order.push(id);
    await page.keyboard.press("Tab");
  }
  return order;
}

test.describe("@ui @drill Review player accessibility (#117)", () => {
  test("@ui the six controls are named and sit outside the card live region", async ({ page }) => {
    await openReview(page, "Review Two Cards");
    await page.locator("#btnReviewReveal").click();
    await expect(page.locator("#cardReveal")).toBeVisible();

    // The live region carries the card, never a control name (R15).
    const cardText = await page.locator("#card").innerText();
    for (const label of ["Reveal", "Next", "Previous", "Skip", "Pause", "Play"]) {
      expect(cardText).not.toContain(label);
    }
    // The controls are outside it.
    expect(await page.locator("#card #reviewControls").count()).toBe(0);

    // Every control is a native <button> whose visible text is its name.
    const controls = await page.$$eval("#reviewControls button", (btns) =>
      Object.fromEntries(btns.map((b) => [b.id, b.textContent.trim()]))
    );
    expect(controls).toEqual({
      btnReviewReveal: "Reveal",
      btnReviewNext: "Next",
      btnReviewPrev: "Previous",
      btnReviewSkip: "Skip",
      btnReviewPause: "Pause",
      btnReviewPlay: "Play"
    });
    await expect(page.getByRole("group", { name: "Review controls" })).toHaveCount(1);
  });

  test("@ui Tab reaches the controls in the manual states", async ({ page }) => {
    await openReview(page, "Review Two Cards");
    // Manual, front: Reveal, Previous (aria-disabled, still reachable), Skip.
    expect(await tabThroughControls(page)).toEqual(["btnReviewReveal", "btnReviewPrev", "btnReviewSkip"]);

    await page.locator("#btnReviewReveal").click();
    await expect(page.locator("#cardReveal")).toBeVisible();
    // Manual, revealed: Next, Previous.
    expect(await tabThroughControls(page)).toEqual(["btnReviewNext", "btnReviewPrev"]);
  });

  test("@ui Tab reaches the controls while auto plays", async ({ page }) => {
    await seedSlowPacing(page);
    await importDecks(page);
    await page.locator(".home-deck-entry", { hasText: "Review Two Cards" }).click();
    await expect(page.locator("#practiceModal")).toBeVisible();
    await page.locator('.mode-card[data-mode="review"]').click();
    await page.locator("#btnStart").click();
    await expect(page.locator("#stage")).toBeVisible();

    // Auto, playing, front: Skip and Pause only.
    await expect(page.locator("#btnReviewPause")).toBeVisible();
    await expect(page.locator("#btnReviewSkip")).toBeVisible();
    expect(await tabThroughControls(page)).toEqual(["btnReviewSkip", "btnReviewPause"]);
  });

  test("@ui Tab reaches the controls when auto is paused", async ({ page }) => {
    await openPausedAutoReview(page, "Review Two Cards");
    // Auto, paused, front: Reveal, Previous, Skip, Play.
    expect(await tabThroughControls(page)).toEqual([
      "btnReviewReveal", "btnReviewPrev", "btnReviewSkip", "btnReviewPlay"
    ]);

    await page.locator("#btnReviewReveal").click();
    await expect(page.locator("#cardReveal")).toBeVisible();
    // Auto, paused, revealed: Next, Previous, Play.
    expect(await tabThroughControls(page)).toEqual(["btnReviewNext", "btnReviewPrev", "btnReviewPlay"]);
  });

  test("@ui activating Reveal moves focus to Next", async ({ page }) => {
    await openReview(page, "Review Two Cards");
    await page.locator("#btnReviewReveal").focus();
    await expectFocused(page.locator("#btnReviewReveal"));
    await page.locator("#btnReviewReveal").press("Enter");
    await expect(page.locator("#cardReveal")).toBeVisible();
    // The Reveal button is gone; focus lands on the first visible control, Next.
    await expectFocused(page.locator("#btnReviewNext"));
  });

  test("@ui the Pause / Play toggle keeps focus", async ({ page }) => {
    await seedSlowPacing(page);
    await importDecks(page);
    await page.locator(".home-deck-entry", { hasText: "Review Two Cards" }).click();
    await expect(page.locator("#practiceModal")).toBeVisible();
    await page.locator('.mode-card[data-mode="review"]').click();
    await page.locator("#btnStart").click();
    await expect(page.locator("#stage")).toBeVisible();

    await expect(page.locator("#btnReviewPause")).toBeVisible();
    await page.locator("#btnReviewPause").focus();
    await page.locator("#btnReviewPause").press("Enter");
    await expect(page.locator("#btnReviewPlay")).toBeVisible();
    await expectFocused(page.locator("#btnReviewPlay"));

    await page.locator("#btnReviewPlay").press("Enter");
    await expect(page.locator("#btnReviewPause")).toBeVisible();
    await expectFocused(page.locator("#btnReviewPause"));
  });

  test("@ui Previous at the first entry is aria-disabled, reachable and inert", async ({ page }) => {
    await openReview(page, "Review Two Cards");
    const first = await page.locator("#cardPrompt").innerText();

    const prev = page.locator("#btnReviewPrev");
    await expect(prev).toHaveAttribute("aria-disabled", "true");
    // Reachable: focus it directly and it holds focus.
    await prev.focus();
    await expectFocused(prev);
    // Activating it does nothing (no move, no reveal). Playwright's own
    // actionability treats aria-disabled as disabled, so drive it the way a
    // browser does: keyboard Enter and a raw click event.
    await page.keyboard.press("Enter");
    await page.evaluate(() => document.getElementById("btnReviewPrev").click());
    await page.waitForTimeout(300);
    expect(await page.locator("#cardPrompt").innerText()).toBe(first);
    await expect(page.locator("#cardReveal")).toBeHidden();
  });

  test("@ui the live region and controls expose the expected accessibility tree", async ({ page }) => {
    await openReview(page, "Review Two Cards");

    const controlsTree = await page.locator("#reviewControls").ariaSnapshot();
    // The names a screen reader reads, in the state shown.
    expect(controlsTree).toContain('button "Reveal"');
    expect(controlsTree).toContain('button "Previous"');
    expect(controlsTree).toContain('button "Skip"');
    // aria-disabled keeps Previous in the tree as a disabled button (not removed).
    expect(controlsTree).toMatch(/button "Previous" \[disabled\]/);

    const cardTree = await page.locator("#card").ariaSnapshot();
    for (const name of ["Reveal", "Next", "Previous", "Skip", "Pause", "Play"]) {
      expect(cardTree).not.toContain(`"${name}"`);
    }
  });
});
