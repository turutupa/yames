import { test, expect } from "@playwright/test";
import type { Page } from "@playwright/test";
import { MOBILE_URL, openShot } from "./fits";

/**
 * The header's input sheet (w3-setup F1, 2026-12-11; mocks
 * fw-shots/w3-setup/mocks/f-input-*.png). The "Input off" chip on Today used
 * to open Settings scrolled to Devices, in a 6,500 px page. Now it opens a
 * short sheet over Today: the view stays Today, the sheet fits the window, and
 * Done puts the player back where they were. Pictures of each state when
 * `YAMES_SHOT_DIR` names a folder.
 */
const SHOTS_DIR = process.env.YAMES_SHOT_DIR;
const SIZE = { width: 1440, height: 900 };

async function openSheet(page: Page) {
  await page.getByTestId("header-input-off").click();
  await expect(page.getByTestId("input-sheet")).toBeVisible();
  await page.mouse.move(0, 0);
}

async function insideWindow(page: Page, where: string) {
  const box = await page.getByTestId("input-sheet").boundingBox();
  const vp = page.viewportSize()!;
  expect(box, where).not.toBeNull();
  expect(box!.y, `${where}: the sheet's top`).toBeGreaterThanOrEqual(0);
  expect(box!.y + box!.height, `${where}: the sheet's foot`).toBeLessThanOrEqual(vp.height + 1);
  // Done is on screen.
  const done = await page.getByTestId("input-sheet-done").boundingBox();
  expect(done!.y + done!.height, `${where}: Done`).toBeLessThanOrEqual(vp.height + 1);
}

test("the Input off chip opens the input sheet over Today, and Done closes it on Today", async ({ page }) => {
  test.slow();
  await openShot(page, "today-input-heard", SIZE, "ember");
  await expect(page.getByTestId("today")).toBeVisible();
  await openSheet(page);
  // The view stays Today: no Settings behind the sheet.
  await expect(page.getByTestId("today")).toBeVisible();
  await expect(page.locator("#settings-devices")).toHaveCount(0);
  await insideWindow(page, "heard at 1440x900");
  // The guitar is heard through the sheet's meter.
  await expect(page.locator('[data-testid="input-sheet"] .onboarding-input-gate.proven')).toBeVisible({ timeout: 10_000 });
  if (SHOTS_DIR) await page.screenshot({ path: `${SHOTS_DIR}/f-input-heard-1440-ember.png` });
  await page.getByTestId("input-sheet-done").click();
  await expect(page.getByTestId("input-sheet")).toHaveCount(0);
  await expect(page.getByTestId("today")).toBeVisible();
});

test("nothing heard: the sheet says what to try, and still fits 1440x900", async ({ page }) => {
  test.slow();
  await openShot(page, "today-input-nothing", SIZE, "ember");
  await openSheet(page);
  await expect(page.locator('[data-testid="input-sheet"] [data-testid="audio-input-trouble"]')).toBeVisible({ timeout: 15_000 });
  await insideWindow(page, "nothing at 1440x900");
  if (SHOTS_DIR) await page.screenshot({ path: `${SHOTS_DIR}/f-input-nothing-1440-ember.png` });
});

test("no input at all: the sheet says so, without the gate line", async ({ page }) => {
  test.slow();
  await openShot(page, "today-first", SIZE, "ember");
  await openSheet(page);
  await expect(page.locator('[data-testid="input-sheet"] [data-testid="audio-input-trouble"]')).toBeVisible();
  await expect(page.locator('[data-testid="input-sheet"] [data-testid="audio-input-gate"]')).toHaveCount(0);
  if (SHOTS_DIR) await page.screenshot({ path: `${SHOTS_DIR}/f-input-nodevice-1440-ember.png` });
});

test.describe("on a phone", () => {
  test.use({ baseURL: MOBILE_URL, isMobile: true, hasTouch: true });
  test("a bottom sheet over Today, Done on screen", async ({ page }) => {
    test.slow();
    await openShot(page, "phone-today-input-heard", { width: 412, height: 915 }, "ember");
    await openSheet(page);
    await expect(page.getByTestId("today")).toBeVisible();
    const box = await page.getByTestId("input-sheet").boundingBox();
    // Anchored to the foot of the window, the full width.
    expect(Math.abs(box!.y + box!.height - 915)).toBeLessThanOrEqual(1);
    expect(Math.abs(box!.width - 412)).toBeLessThanOrEqual(1);
    await insideWindow(page, "phone");
    await expect(page.locator('[data-testid="input-sheet"] .onboarding-input-gate.proven')).toBeVisible({ timeout: 10_000 });
    if (SHOTS_DIR) await page.screenshot({ path: `${SHOTS_DIR}/f-input-heard-412-ember.png` });
  });
});
