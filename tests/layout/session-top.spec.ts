import { test, expect } from "@playwright/test";
import type { Page } from "@playwright/test";
import { MOBILE_URL, openShot } from "./fits";

/**
 * w3-setup G (phone review H6): a Session opened from a scrolled Step page
 * opened scrolled too, 102 px at 412 and 240 px at 360, with its title gone
 * under the top bar. Scrolled to the last Exercise's "Play this", pressed:
 * the Session is at its top and its title is in the window.
 */
async function playLastFromScrolledStep(page: Page) {
  const plays = page.locator('[data-testid="step-detail"] [data-testid^="play-"]');
  await expect(plays.first()).toBeVisible();
  const last = plays.last();
  await last.scrollIntoViewIfNeeded();
  const before = await page.evaluate(
    () => (document.querySelector(".main-content") as HTMLElement | null)?.scrollTop ?? 0,
  );
  expect(before, "the Step page is scrolled before Play this").toBeGreaterThan(40);
  await last.click();
  await expect(page.locator(".main-content[data-view='session']")).toBeVisible();
  // Two frames: the page that mounts can still be growing in the first.
  await page.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))));
  const at = await page.evaluate(() => ({
    content: (document.querySelector(".main-content") as HTMLElement | null)?.scrollTop ?? 0,
    page: document.scrollingElement?.scrollTop ?? 0,
  }));
  expect(at, "the Session opens at its top").toEqual({ content: 0, page: 0 });
  const title = page.locator(".practice-title, .session-h1, .session-h3").first();
  await expect(title).toBeVisible();
  const box = await title.boundingBox();
  const bar = await page.evaluate(() => {
    const header = document.querySelector(".main-header, header") as HTMLElement | null;
    return header ? header.getBoundingClientRect().bottom : 0;
  });
  expect(box, "the Session's title has a box").not.toBeNull();
  expect(box!.y, "the title is below the top bar, not under it").toBeGreaterThanOrEqual(bar - 1);
}

test.describe("desktop", () => {
  for (const size of [
    { width: 1440, height: 600 },
    { width: 1280, height: 560 },
  ]) {
    test(`a Session from a scrolled Step opens at its top, ${size.width}x${size.height}`, async ({ page }) => {
      await openShot(page, "step-detail", size);
      await playLastFromScrolledStep(page);
    });
  }
});

test.describe("phone", () => {
  test.use({ baseURL: MOBILE_URL, isMobile: true, hasTouch: true });
  for (const size of [
    { width: 360, height: 640 },
    { width: 412, height: 915 },
  ]) {
    test(`a Session from a scrolled Step opens at its top, ${size.width}x${size.height}`, async ({ page }) => {
      await openShot(page, "phone-step-detail", size);
      await playLastFromScrolledStep(page);
    });
  }
});
