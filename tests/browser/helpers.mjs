import { expect } from "@playwright/test";

/**
 * Asserts a locator holds DOM focus without Playwright's `toBeFocused`, which
 * reports `inactive` whenever the page loses window focus — a real flake under
 * CPU load on this container (#69). Reading `document.activeElement` through the
 * element itself does not depend on the page being active.
 */
export async function expectFocused(locator) {
  await expect
    .poll(() => locator.evaluate((el) => el === el.ownerDocument.activeElement))
    .toBe(true);
}
