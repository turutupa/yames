import { test } from "@playwright/test";
import type { Page } from "@playwright/test";
import { MOBILE_URL, openShot, settleAnimations } from "./fits";

/**
 * w3-polish2 work package A, built, named like its mocks
 * (`<item>-<state>-<width>-<theme>.png`) for the side-by-side check with
 * fw-shots/w3-polish2/mocks. Pictures only, so opt-in: skipped unless
 * `YAMES_SHOT_DIR` names a folder.
 *   YAMES_SHOT_DIR=~/projects/fw-shots/w3-polish2/after npx playwright test tests/layout/w3-polish2-a-shots.spec.ts
 */
const SHOTS_DIR = process.env.YAMES_SHOT_DIR;
test.skip(!SHOTS_DIR, "set YAMES_SHOT_DIR to take the pictures");
const THEMES = ["ember", "ivory"];
const DESKTOP = { width: 1440, height: 900 };
const PHONE = { width: 412, height: 915 };

async function shot(page: Page, name: string) {
  await settleAnimations(page);
  await page.waitForTimeout(200);
  if (SHOTS_DIR) await page.screenshot({ path: `${SHOTS_DIR}/${name}.png` });
}

type Walk = { name: string; scene: string; then?: (page: Page) => Promise<void>; query?: Record<string, string> };
const WALKS: Walk[] = [
  { name: "p1-path-page-new", scene: "path-unmet" },
  { name: "p1-path-page-level", scene: "path-unmet", then: (p) => p.click('[data-testid="level-intermediate"]') },
  { name: "p1-path-page-mine", scene: "path-alternate" },
  {
    name: "p1-path-page-mixoff",
    scene: "path-alternate",
    then: async (p) => {
      await p.locator('[data-testid="path-subscription"] .session-mixswitch').click();
      // The card whose switch went Off, in view (on a phone it sits under the Level card).
      await p.locator('[data-testid="path-subscription"]').evaluate((el) => el.scrollIntoView({ block: "end" }));
    },
  },
  {
    name: "p1-path-page-list",
    scene: "paths",
    // The card in my Paths (Alternate Picking, in Technique) at the top, as the mock shows it.
    then: (p) => p.locator('[data-testid="path-card-alternate-picking"]').evaluate((el) => el.scrollIntoView({ block: "start" })),
  },
  { name: "p4-step-page-default", scene: "step-detail" },
  { name: "p8-today-mine-default", scene: "today-mine" },
  {
    name: "p8-today-mine-removed",
    scene: "today-mine",
    then: async (p) => {
      await p.locator('[data-testid^="today-mine-remove-"]').first().click();
      await p.locator('[data-testid="today-mine-removed"]').waitFor();
    },
  },
  { name: "p13-progress-week-default", scene: "progress-week" },
];

for (const theme of THEMES) {
  test.describe(`work package A, built, on a computer, ${theme}`, () => {
    for (const w of WALKS) {
      test(w.name, async ({ page }) => {
        test.slow();
        await openShot(page, w.scene, DESKTOP, theme, w.query);
        if (w.then) await w.then(page);
        await shot(page, `${w.name}-1440-${theme}`);
      });
    }
    for (const size of [DESKTOP, { width: 2560, height: 1440 }]) {
      test(`s1-today-page-default at ${size.width}`, async ({ page }) => {
        test.slow();
        await openShot(page, "today-returning", size, theme, { neck3d: "on" });
        await page.locator('[data-testid="today"][data-neck3d]').waitFor({ timeout: 15_000 });
        await shot(page, `s1-today-page-default-${size.width}-${theme}`);
      });
    }
  });

  test.describe(`work package A, built, on a phone, ${theme}`, () => {
    test.use({ baseURL: MOBILE_URL, isMobile: true, hasTouch: true });
    for (const w of WALKS) {
      test(w.name, async ({ page }) => {
        test.slow();
        await openShot(page, `phone-${w.scene}`, PHONE, theme, w.query);
        if (w.then) await w.then(page);
        await shot(page, `${w.name}-412-${theme}`);
      });
    }
  });
}
