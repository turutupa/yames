import { test, expect } from "@playwright/test";
import type { Page } from "@playwright/test";
import { openShot, settleAnimations, MOBILE_URL } from "./fits";

/**
 * w3-setup E1, E2 and F2, built, named as the approved mocks are
 * (fw-shots/w3-setup/mocks): `e-settings-<state>`, `e-session-<state>` and
 * `f-songs-nosite`, at `<width>-<theme>`. Pictures only: skipped unless
 * `YAMES_SHOT_DIR` names a folder.
 */
const SHOTS_DIR = process.env.YAMES_SHOT_DIR;
test.skip(!SHOTS_DIR, "pictures only, when YAMES_SHOT_DIR names a folder");
test.use({ deviceScaleFactor: 1 });

const THEMES = ["ember", "ivory"];
// Owner's budget rule: 1440 and 412, Ember; Ivory only for the open menus
// (where the colours are the question).
const DESKTOP = [{ width: 1440, height: 900 }];
const wanted = (state: string, theme: string) => theme === "ember" || state === "open";
const PHONE = { width: 412, height: 915 };

const shot = (page: Page, name: string) => page.screenshot({ path: `${SHOTS_DIR}/${name}.png` });

async function calm(page: Page) {
  await page.mouse.move(0, 0);
  await settleAnimations(page);
  await page.waitForTimeout(250);
}

/** The mocks draw Drum as the current sound: chosen the way a player does. */
async function chooseDrum(page: Page) {
  const row = page.locator("#settings-click-sound");
  await row.locator(".instrument-dropdown-trigger").click();
  await row.getByRole("option", { name: /Drum/ }).click();
  await expect(row.locator(".instrument-dropdown-trigger")).toContainText("Drum");
}

async function settingsDevices(page: Page, state: string, name: string) {
  await page.locator("#settings-devices").evaluate((el) => el.scrollIntoView({ block: "start" }));
  await chooseDrum(page);
  await page.locator("#settings-devices").evaluate((el) => el.scrollIntoView({ block: "start" }));
  if (state === "open") {
    await page.locator("#settings-click-sound .instrument-dropdown-trigger").click();
    await expect(page.locator("#settings-click-sound [role=listbox]")).toBeVisible();
  }
  await calm(page);
  await shot(page, name);
}

async function sessionMenu(page: Page, state: string, name: string) {
  const sound = page.getByTestId("practice-sound");
  await expect(sound).toBeVisible();
  // Drum as the current click, as in the mock.
  await sound.click();
  await page.locator('[data-testid="practice-sound-menu"] [data-sound-id="drum"]').click();
  await expect(page.getByTestId("practice-sound-menu")).toHaveCount(0);
  if (state === "open") {
    await sound.click();
    await expect(page.getByTestId("practice-sound-menu")).toBeVisible();
  }
  await calm(page);
  await shot(page, name);
}

for (const size of DESKTOP) {
  for (const theme of THEMES) {
    for (const state of ["closed", "open"].filter((st) => wanted(st, theme))) {
      test(`e-settings-${state}-${size.width}-${theme}`, async ({ page }) => {
        test.slow();
        await openShot(page, "coach-model-olderCopy", size, theme);
        await settingsDevices(page, state, `e-settings-${state}-${size.width}-${theme}`);
      });
      test(`e-session-${state}-${size.width}-${theme}`, async ({ page }) => {
        test.slow();
        await openShot(page, "session-neck-fingers", size, theme);
        await page.waitForTimeout(1200);
        await sessionMenu(page, state, `e-session-${state}-${size.width}-${theme}`);
      });
    }
    if (theme === "ember") test(`f-songs-nosite-${size.width}-${theme}`, async ({ page }) => {
      test.slow();
      await openShot(page, "songs-library", size, theme);
      await expect(page.locator(".songs-empty-what")).toBeVisible();
      await calm(page);
      await shot(page, `f-songs-nosite-${size.width}-${theme}`);
    });
  }
}

test.describe("on a phone", () => {
  test.use({ baseURL: MOBILE_URL, isMobile: true, hasTouch: true });
  for (const theme of THEMES) {
    for (const state of ["closed", "open"].filter((st) => wanted(st, theme))) {
      test(`e-settings-${state}-412-${theme}`, async ({ page }) => {
        test.slow();
        await openShot(page, "phone-today-returning", PHONE, theme);
        await page.click('.mobile-tab[data-tab="settings"]');
        await page.waitForSelector("#settings-devices");
        await settingsDevices(page, state, `e-settings-${state}-412-${theme}`);
      });
      test(`e-session-${state}-412-${theme}`, async ({ page }) => {
        test.slow();
        await openShot(page, "session-neck-fingers", PHONE, theme);
        await page.waitForTimeout(1200);
        await sessionMenu(page, state, `e-session-${state}-412-${theme}`);
      });
    }
    if (theme === "ember") test(`f-songs-nosite-412-${theme}`, async ({ page }) => {
      test.slow();
      await openShot(page, "songs-empty", PHONE, theme);
      await expect(page.locator(".songs-empty-what")).toBeVisible();
      await calm(page);
      await shot(page, `f-songs-nosite-412-${theme}`);
    });
  }
});
