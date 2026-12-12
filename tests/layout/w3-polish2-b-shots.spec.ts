import { test } from "@playwright/test";
import type { Page } from "@playwright/test";
import { MOBILE_URL, openShot, openTool, settleAnimations } from "./fits";

/**
 * w3-polish2 work package B: the built screens, under the mocks' own file
 * names, to compare side by side with
 * fw-shots/w3-polish2/mocks/<item>-<state>-<width>-<theme>.png.
 * A picture-making spec, so it is opt-in (like polish-shots):
 *   W3P2B_SHOT_DIR=~/projects/fw-shots/w3-polish2/after npx playwright test tests/layout/w3-polish2-b-shots.spec.ts
 */
const DIR = process.env.W3P2B_SHOT_DIR;
test.skip(!DIR, "set W3P2B_SHOT_DIR to take the pictures");
const THEMES = ["ember", "ivory"];
const H: Record<number, number> = { 360: 800, 412: 915, 1440: 900 };
const size = (w: number) => ({ width: w, height: H[w] });

async function snap(page: Page, name: string) {
  await settleAnimations(page);
  await page.waitForTimeout(300);
  await page.screenshot({ path: `${DIR}/${name}.png` });
}

const LOOPED = JSON.stringify({ cyclic: true, currentStep: 22, barsInStep: 2 });

test.describe("desktop", () => {
  for (const theme of THEMES) {
    for (const [state, inputs] of [["device", "device"], ["devicelong", "long"], ["listing", "listing"], ["setup", ""]] as const) {
      test(`p2 ${state} ${theme}`, async ({ page }) => {
        await openShot(page, "today-first", size(1440), theme, inputs ? { inputs } : {});
        await snap(page, `p2-input-chip-${state}-1440-${theme}`);
      });
    }
    test(`p5 running ${theme}`, async ({ page }) => {
      await openShot(page, "drill", size(1440), theme);
      await snap(page, `p5-drill-running-1440-${theme}`);
    });
    test(`p5 looped ${theme}`, async ({ page }) => {
      await openShot(page, "drill", size(1440), theme, { ramp: LOOPED });
      await snap(page, `p5-drill-looped-1440-${theme}`);
    });
    test(`p10 jam ${theme}`, async ({ page }) => {
      await openShot(page, "jam-band", size(1440), theme);
      if ((await page.locator(".jam-band-lane[data-off]").count()) === 0) {
        await page.locator(".jam-band-lane > .jam-switch.on").last().click();
      }
      await snap(page, `p10-tool-switch-jam-1440-${theme}`);
    });
  }
});

test.describe("phone", () => {
  test.use({ baseURL: MOBILE_URL, isMobile: true, hasTouch: true });
  const more = (page: Page) => page.click(".main-header .header-more-wrap > button");
  for (const theme of THEMES) {
    for (const [state, inputs] of [["device", "device"], ["setup", ""]] as const) {
      test(`p2 ${state} 412 ${theme}`, async ({ page }) => {
        await openShot(page, "today-first", size(412), theme, inputs ? { inputs } : {});
        await snap(page, `p2-input-chip-${state}-412-${theme}`);
      });
    }
    test(`p5 412 ${theme}`, async ({ page }) => {
      await openShot(page, "drill", size(412), theme);
      await snap(page, `p5-drill-running-412-${theme}`);
      await openShot(page, "drill", size(412), theme, { ramp: LOOPED });
      await snap(page, `p5-drill-looped-412-${theme}`);
    });
    test(`p5 options 360 ${theme}`, async ({ page }) => {
      await openShot(page, "metronome", size(360), theme);
      await openTool(page, "drill");
      await page.getByText("Options", { exact: true }).first().click();
      await snap(page, `p5-drill-options-360-${theme}`);
    });
    for (const w of [360, 412]) {
      test(`p7 ${w} ${theme}`, async ({ page }) => {
        await openShot(page, "metronome", size(w), theme);
        await snap(page, `p7-tool-bar-closed-${w}-${theme}`);
        await more(page);
        await snap(page, `p7-tool-bar-menu-${w}-${theme}`);
        await page.click(".header-more-menu .header-more-sound");
        await snap(page, `p7-tool-bar-sound-${w}-${theme}`);
      });
    }
    test(`p7 ru 360 ${theme}`, async ({ page }) => {
      await openShot(page, "metronome", size(360), theme, { lng: "ru" });
      await snap(page, `p7-tool-bar-ru-360-${theme}`);
    });
    test(`p10 metronome 412 ${theme}`, async ({ page }) => {
      await openShot(page, "metronome", size(412), theme);
      await snap(page, `p10-tool-switch-metronome-412-${theme}`);
    });
    test(`p14 songs empty 412 ${theme}`, async ({ page }) => {
      await openShot(page, "songs-empty", size(412), theme);
      await snap(page, `p14-songs-empty-412-${theme}`);
    });
  }
});
