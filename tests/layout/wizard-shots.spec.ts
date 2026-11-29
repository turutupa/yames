import { test, expect } from "@playwright/test";
import type { Page } from "@playwright/test";
import { MOBILE_URL, openShot, noSidewaysScroll, insideViewport } from "./fits";

/**
 * Every step of the first run, on a phone and on a computer, in three themes
 * (fw-wizard, 2026-11-28). Pictures only when `YAMES_SHOT_DIR` names a
 * folder; the checks run either way: the card is inside the window, nothing
 * scrolls sideways, and the step's way forward can be reached.
 */
const SHOTS_DIR = process.env.YAMES_SHOT_DIR;
const THEMES = (process.env.YAMES_WIZ_THEMES ?? "ember,mono,ivory").split(",");

/** Scene id → the control a player presses next on it. */
const STEPS: Record<string, string> = {
  "firstrun-welcome-fresh": ".onboarding-welcome-actions .onboarding-btn-primary",
  "firstrun-welcome": ".onboarding-welcome-actions .onboarding-btn-primary",
  "firstrun-instrument": ".onboarding-footer .onboarding-btn-primary",
  "firstrun-start": ".onboarding-footer .onboarding-btn-primary",
  "firstrun-start-harmony": ".onboarding-footer .onboarding-btn-primary",
  "firstrun-start-path": ".onboarding-footer .onboarding-btn-primary",
  "firstrun-start-level": ".onboarding-footer .onboarding-btn-primary",
  "firstrun-start-level-harmony": ".onboarding-footer .onboarding-btn-primary",
  "firstrun-input": ".onboarding-footer .onboarding-btn-primary",
  "firstrun-coach": ".onboarding-footer .onboarding-btn-primary",
  "firstrun-hands-free": ".onboarding-footer .onboarding-btn-primary",
  "firstrun-ready": ".onboarding-ready-actions .onboarding-btn-primary",
  "firstrun-ready-harmony": ".onboarding-ready-actions .onboarding-btn-primary",
};
/** Steps a phone does not have (2026-11-28: the phone asks only what the first Session needs). */
const DESKTOP_ONLY = new Set<string>(["firstrun-input", "firstrun-coach", "firstrun-hands-free"]);
/** Scenes the desktop harness has no id for. */
const PHONE_ONLY = new Set<string>(["firstrun-start-level-harmony"]);

/**
 * A fresh install (no theme stored) opens in Ember whatever the harness asked
 * for; a store that holds a theme, Mono included, keeps it.
 */
async function expectTheme(page: Page, scene: string, asked: string) {
  await expect(page.locator("html")).toHaveAttribute("data-theme", scene.endsWith("-fresh") ? "ember" : asked);
}

/** No label in the step is cut: a Level read "Intermedi…" at 360 px once. */
async function nothingCut(page: Page, where: string) {
  const cut = await page.$$eval(".onboarding-start-level, .onboarding-start-goal-name, .onboarding-look-label", (els) =>
    els.filter((el) => el.scrollWidth > el.clientWidth + 1).map((el) => el.textContent),
  );
  expect(cut, `${where}: cut labels`).toEqual([]);
}

async function shot(page: Page, name: string) {
  if (SHOTS_DIR) await page.screenshot({ path: `${SHOTS_DIR}/${name}.png` });
}

test.describe("the first run on a phone, 360x640", () => {
  test.use({ baseURL: MOBILE_URL, isMobile: true, hasTouch: true });
  // The small-phone floor (2026-11-28): every step fits it without scrolling
  // (wizard-fit.spec.ts holds that); these are its pictures.
  const size = { width: 360, height: 640 };
  for (const [scene, next] of Object.entries(STEPS)) {
    if (DESKTOP_ONLY.has(scene)) continue;
    for (const theme of THEMES) {
      test(`${scene} in ${theme}`, async ({ page }) => {
        test.slow();
        await openShot(page, `phone-${scene}`, size, theme);
        await expectTheme(page, scene, theme);
        await noSidewaysScroll(page, `${scene} at 360px`);
        await insideViewport(page, ".onboarding-card", `${scene} at 360px`, size);
        await page.locator(next).scrollIntoViewIfNeeded();
        await expect(page.locator(next)).toBeVisible();
        await insideViewport(page, next, `${scene} at 360px`, size);
        await nothingCut(page, `${scene} at 360px in ${theme}`);
        // A phone's step is never focused with a ring after a tap (2026-11-28).
        expect(await page.locator(".onboarding-overlay :focus-visible:not(.onboarding-card)").count(), "a focus ring on a phone").toBe(0);
        await page.locator(".onboarding-body").evaluate((el) => el.scrollTo(0, 0));
        await shot(page, `phone-${scene}-${theme}`);
      });
    }
  }
});

test.describe("the first run on a computer, 1280 px", () => {
  const size = { width: 1280, height: 800 };
  for (const [scene, next] of Object.entries(STEPS)) {
    if (PHONE_ONLY.has(scene)) continue;
    for (const theme of THEMES) {
      test(`${scene} in ${theme}`, async ({ page }) => {
        test.slow();
        await openShot(page, scene, size, theme);
        await expectTheme(page, scene, theme);
        await noSidewaysScroll(page, `${scene} at 1280px`);
        await insideViewport(page, ".onboarding-card", `${scene} at 1280px`, size);
        await page.locator(next).scrollIntoViewIfNeeded();
        await expect(page.locator(next)).toBeVisible();
        await page.locator(".onboarding-body").evaluate((el) => el.scrollTo(0, 0));
        await shot(page, `desktop-${scene}-${theme}`);
      });
    }
  }
});
