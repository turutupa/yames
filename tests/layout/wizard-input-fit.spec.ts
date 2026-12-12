import { test, expect } from "@playwright/test";
import type { Page } from "@playwright/test";
import { openShot } from "./fits";

/**
 * The input step ("How will I hear you?") fits 1440x900 without scrolling
 * in each of its states (w3-setup D, 2026-12-11): the user review found it
 * scrolling with 756 px of content in a 723 px body. The guitar heard, the
 * nothing-heard panel (the tallest) and no input at all, in a dark and a
 * light theme.
 */
const SIZE = { width: 1440, height: 900 };
const THEMES = ["ember", "ivory"];

/** The body's overflow: how far its own scroller would scroll. */
async function bodyOverflow(page: Page) {
  return page.locator(".onboarding-body").evaluate((el) => el.scrollHeight - el.clientHeight);
}

for (const scene of ["firstrun-input", "firstrun-input-silent", "firstrun-input-none"]) {
  for (const theme of THEMES) {
    test(`${scene} fits 1440x900 without scrolling in ${theme}`, async ({ page }) => {
      test.slow();
      await openShot(page, scene, SIZE, theme);
      const overflow = await bodyOverflow(page);
      expect(overflow, `${scene} in ${theme}: the body scrolls by ${overflow} px`).toBeLessThanOrEqual(1);
      // Nothing that says "there is more below" when there is not.
      await expect(page.locator(".onboarding-body")).not.toHaveClass(/overflows/);
    });
  }
}
