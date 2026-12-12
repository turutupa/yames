import { test, expect } from "@playwright/test";
import type { Page } from "@playwright/test";
import { MOBILE_URL, openShot } from "./fits";
import { withModels } from "./wizard-models";

/**
 * The built desktop wizard beside its mocks (w3-setup D, 2026-12-11; mocks
 * fw-shots/w3-setup/mocks/d-*.png), named as the mocks are,
 * `d-<state>-<width>-<theme>.png`. Pictures only: skipped unless
 * `YAMES_SHOT_DIR` names a folder. The checks are wizard-desktop-frame.spec.ts
 * and wizard-input-fit.spec.ts.
 */
const SHOTS_DIR = process.env.YAMES_SHOT_DIR;
test.skip(!SHOTS_DIR, "pictures only, when YAMES_SHOT_DIR names a folder");

const W1440 = { width: 1440, height: 900 };

async function calm(page: Page) {
  await page.locator(".onboarding-card").focus();
  await page.mouse.move(0, 0);
  await page.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))));
}
const shot = (page: Page, name: string) => page.screenshot({ path: `${SHOTS_DIR}/${name}.png` });

type State = { name: string; scene: string; models?: boolean; then?: (page: Page) => Promise<void>; themes?: string[]; sizes?: Array<{ width: number; height: number }> };

const STATES: State[] = [
  { name: "instrument", scene: "firstrun-instrument" },
  { name: "start", scene: "firstrun-start" },
  { name: "start-level", scene: "firstrun-start-level" },
  { name: "input-ask", scene: "firstrun-input-ask", themes: ["ember", "ivory"] },
  {
    // Yes, before the guitar has proved itself (the meter moving, Next off).
    name: "input-meter",
    scene: "firstrun-input-ask",
    themes: ["ember", "ivory"],
    then: async (page) => {
      await page.getByTestId("audio-input-grade-yes").click();
      await expect(page.getByTestId("audio-input-setup")).toBeVisible();
      await page.waitForTimeout(450);
    },
  },
  { name: "input-heard", scene: "firstrun-input", themes: ["ember", "ivory"] },
  { name: "input-nothing", scene: "firstrun-input-silent", themes: ["ember", "ivory"] },
  { name: "hiw-idle", scene: "firstrun-hear-it-work", sizes: [W1440, { width: 2560, height: 1440 }] },
  { name: "coach-nomodel", scene: "firstrun-coach" },
  {
    name: "coach-models-open",
    scene: "firstrun-coach",
    models: true,
    then: async (page) => {
      await page.locator('[data-testid="coach-more"] > summary').click();
    },
  },
  { name: "handsfree", scene: "firstrun-hands-free" },
  {
    name: "handsfree-open",
    scene: "firstrun-hands-free",
    then: async (page) => {
      await page.locator('[data-testid="hands-free-all-keys"] > summary').click();
    },
  },
  { name: "ready-a", scene: "firstrun-ready", sizes: [W1440, { width: 2560, height: 1440 }] },
];

for (const state of STATES) {
  for (const size of state.sizes ?? [W1440]) {
    for (const theme of state.themes ?? ["ember"]) {
      test(`d-${state.name}-${size.width}-${theme}`, async ({ page }) => {
        test.slow();
        if (state.models) await withModels(page);
        await openShot(page, state.scene, size, theme);
        await calm(page);
        if (state.then) await state.then(page);
        await page.mouse.move(0, 0);
        await shot(page, `d-${state.name}-${size.width}-${theme}`);
      });
    }
  }
}

test.describe("on a phone", () => {
  test.use({ baseURL: MOBILE_URL, isMobile: true, hasTouch: true });
  test("d-ready-a-phone-412-ember", async ({ page }) => {
    test.slow();
    await openShot(page, "phone-firstrun-ready", { width: 412, height: 915 }, "ember");
    await calm(page);
    await shot(page, "d-ready-a-phone-412-ember");
  });
});
