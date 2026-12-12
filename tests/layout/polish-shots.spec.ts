import { test, expect } from "@playwright/test";
import type { Page } from "@playwright/test";
import { MOBILE_URL, openShot, noSidewaysScroll, settleAnimations } from "./fits";

/**
 * The player-eye walk (w3-polish, 2026-12-09): the screens outside the Take,
 * on the owner's two machines, a wide desktop window and an Android phone.
 * A picture-making spec, so it is opt-in: skipped unless `YAMES_SHOT_DIR`
 * names a folder (the way themes-polish-shots uses THEME_SHOTS_OUT). In the
 * normal suite its long walks timed out at 1.5 min (wave3 gate, 2026-12-10).
 *   YAMES_SHOT_DIR=~/projects/fw-shots/x npx playwright test tests/layout/polish-shots.spec.ts --workers=3
 */
const SHOTS_DIR = process.env.YAMES_SHOT_DIR;
test.skip(!SHOTS_DIR, "set YAMES_SHOT_DIR to take the pictures");
const THEMES = (process.env.YAMES_POLISH_THEMES ?? "ember").split(",");
const DESKTOP = { width: 1440, height: 900 };
const PHONE = { width: 412, height: 915 };

const DESKTOP_SCENES = [
  "firstrun-welcome-fresh",
  "firstrun-instrument",
  "firstrun-start",
  "firstrun-input",
  "firstrun-coach",
  "firstrun-hands-free",
  "firstrun-ready",
  "today-first",
  "today-returning",
  "today-three-paths",
  "today-no-paths",
  "today-back",
  "today-line",
  "today-mine",
  "today-finisher",
  "paths",
  "paths-mine",
  "paths-mix",
  "path-unmet",
  "path-offer",
  "step-detail",
  "progress",
  "progress-empty",
  "progress-week",
  "progress-plateau",
  "tools",
  "metronome",
  "drill",
  "jam",
  "songs",
  "songs-library",
  "songs-empty",
  "notebook",
];
const PHONE_SCENES = [
  "firstrun-ready",
  "today-first",
  "today-returning",
  "today-no-paths",
  "today-back",
  "today-line",
  "today-mine",
  "paths",
  "paths-mine",
  "paths-mix",
  "path-unmet",
  "path-offer",
  "step-detail",
  "progress",
  "progress-week",
  "tools",
  "notebook",
];
const SETTINGS = [
  "settings-general",
  "settings-appearance",
  "settings-instrument",
  "settings-devices",
  "settings-practice",
  "settings-coach",
  "settings-tools",
  "settings-songs",
  "settings-about",
];

async function shot(page: Page, name: string) {
  if (SHOTS_DIR) await page.screenshot({ path: `${SHOTS_DIR}/${name}.png` });
}

for (const theme of THEMES) {
  test.describe(`the walk on a computer, ${theme}`, () => {
    for (const scene of DESKTOP_SCENES) {
      test(scene, async ({ page }) => {
        test.slow();
        await openShot(page, scene, DESKTOP, theme);
        await settleAnimations(page);
        await noSidewaysScroll(page, `${scene} at 1440`);
        await shot(page, `desktop-${scene}-${theme}`);
      });
    }

    test("settings, section by section", async ({ page }) => {
      test.slow();
      await openShot(page, "settings-update", DESKTOP, theme);
      for (const id of SETTINGS) {
        const section = page.locator(`#${id}`);
        if ((await section.count()) === 0) continue;
        await section.evaluate((el) => el.scrollIntoView({ block: "start" }));
        await page.waitForTimeout(120);
        await shot(page, `desktop-${id}-${theme}`);
      }
      await noSidewaysScroll(page, "settings at 1440");
    });

    test("ask beside Today", async ({ page }) => {
      test.slow();
      await openShot(page, "today-returning", DESKTOP, theme);
      await page.locator(".rail-footer .rail-action").first().click();
      await expect(page.locator(".ask-panel")).toBeVisible();
      await settleAnimations(page);
      await page.waitForTimeout(260);
      await shot(page, `desktop-ask-${theme}`);
      const notebook = page.locator('.ask-panel [role="tab"]', { hasText: "Notebook" });
      if (await notebook.count()) {
        await notebook.click();
        await page.waitForTimeout(200);
        await shot(page, `desktop-ask-notebook-${theme}`);
      }
    });
  });

  test.describe(`the walk on a phone, ${theme}`, () => {
    test.use({ baseURL: MOBILE_URL, isMobile: true, hasTouch: true });
    for (const scene of PHONE_SCENES) {
      test(scene, async ({ page }) => {
        test.slow();
        await openShot(page, `phone-${scene}`, PHONE, theme);
        await settleAnimations(page);
        await noSidewaysScroll(page, `${scene} at 412`);
        await shot(page, `phone-${scene}-${theme}`);
      });
    }

    test("the tools and settings", async ({ page }) => {
      test.slow();
      await openShot(page, "phone-today-returning", PHONE, theme);
      for (const id of ["beat", "drill", "setlist", "jam", "songs"]) {
        await page.click('.mobile-tab[data-tab="tools"]');
        const card = page.locator(`[data-testid="tool-card-${id}"]`);
        if ((await card.count()) === 0) continue;
        await card.click();
        await page.waitForTimeout(400);
        await shot(page, `phone-tool-${id}-${theme}`);
      }
      await page.click('.mobile-tab[data-tab="settings"]');
      await page.waitForTimeout(300);
      for (const id of SETTINGS) {
        const section = page.locator(`#${id}`);
        if ((await section.count()) === 0) continue;
        await section.evaluate((el) => el.scrollIntoView({ block: "start" }));
        await page.waitForTimeout(120);
        await shot(page, `phone-${id}-${theme}`);
      }
      await noSidewaysScroll(page, "settings at 412");
    });
  });
}

/**
 * The w3-polish fixes, built, named like their mocks
 * (`<fix-id>-<state>-<width>-<theme>.png`) for the side-by-side check
 * (2026-12-10). Pictures only; run with `-g "the fixes, built"` and
 * `YAMES_SHOT_DIR` set.
 */
const FIX_THEMES = ["ember", "ivory"];
const WIDE = [
  { width: 1440, height: 900 },
  { width: 2560, height: 1440 },
];

async function fixShot(page: Page, name: string) {
  await settleAnimations(page);
  await page.waitForTimeout(150);
  await shot(page, name);
}

for (const theme of FIX_THEMES) {
  test.describe(`the fixes, built, on a computer, ${theme}`, () => {
    for (const size of WIDE) {
      const w = size.width;
      test(`at ${w}`, async ({ page }) => {
        test.slow();
        await openShot(page, "settings-update", size, theme);
        await page.locator(".settings-timeline .stl-tick", { hasText: /^practice$/i }).click({ force: true });
        await page.waitForTimeout(1400);
        await fixShot(page, `settings-rail-practice-${w}-${theme}`);
        await fixShot(page, `sound-chip-settings-${w}-${theme}`);

        await openShot(page, "today-returning", size, theme);
        await page.locator(".rail-footer .rail-action").first().click();
        await expect(page.locator(".ask-panel")).toBeVisible();
        await page.waitForTimeout(300);
        await fixShot(page, `ask-model-chip-off-${w}-${theme}`);
        await page.locator('[data-testid="ask-tab-notebook"]').click();
        await expect(page.locator('[data-testid="notebook"]')).toBeVisible();
        await fixShot(page, `nb-heading-default-${w}-${theme}`);

        // The first-visit hint ("Set up changes the band; Cheat sheet has
        // the chords.") is part of the picture. It is closed by any click
        // outside it, and the harness presses Play once the jam is in: when
        // the hint lands before that press, it is gone (the Ember shots had
        // none). Built again until it lands after.
        for (let tries = 0; tries < 6; tries++) {
          await openShot(page, "jam", size, theme);
          const landed = await page.locator(".hint-card").first().waitFor({ state: "visible", timeout: 2000 }).then(() => true, () => false);
          if (landed) break;
        }
        await expect(page.locator(".hint-card"), "the jam's first-visit hint").toBeVisible();
        await fixShot(page, `jam-band-default-${w}-${theme}`);
        await openShot(page, "songs", size, theme);
        await fixShot(page, `songs-whole-whole-${w}-${theme}`);
        await openShot(page, "songs-portion", size, theme);
        await fixShot(page, `songs-whole-portion-${w}-${theme}`);
        await openShot(page, "songs-library", size, theme);
        await fixShot(page, `songs-pick-default-${w}-${theme}`);
        await openShot(page, "today-first", size, theme);
        await fixShot(page, `today-tools-link-default-${w}-${theme}`);
        await openShot(page, "metronome", size, theme);
        await fixShot(page, `sound-chip-metronome-${w}-${theme}`);
        if (w === 1440) {
          await openShot(page, "progress-week", size, theme);
          await fixShot(page, `copy-sheet-${w}-${theme}`);
        }
      });
    }
  });

  test.describe(`the fixes, built, on a phone, ${theme}`, () => {
    test.use({ baseURL: MOBILE_URL, isMobile: true, hasTouch: true });
    test("at 412", async ({ page }) => {
      test.slow();
      await openShot(page, "phone-today-returning", PHONE, theme);
      await page.click('.mobile-tab[data-tab="tools"]');
      await page.click('[data-testid="tool-card-beat"]');
      await page.waitForTimeout(400);
      await fixShot(page, `ph-toolname-metronome-412-${theme}`);
      await fixShot(page, `sound-chip-metronome-412-${theme}`);
      await page.click('.mobile-tab[data-tab="tools"]');
      await page.click('[data-testid="tool-card-drill"]');
      await page.waitForTimeout(400);
      await fixShot(page, `ph-toolname-drill-412-${theme}`);
      await page.click('.mobile-tab[data-tab="tools"]');
      await page.click('[data-testid="tool-card-songs"]');
      await page.waitForTimeout(400);
      await fixShot(page, `ph-ask-songs-default-412-${theme}`);
      await page.click('.mobile-tab[data-tab="settings"]');
      await page.waitForTimeout(300);
      await fixShot(page, `sound-chip-settings-412-${theme}`);
      await page.locator("#settings-coach").evaluate((el) => el.scrollIntoView({ block: "start" }));
      await page.waitForTimeout(150);
      await fixShot(page, `ph-coach-tiers-default-412-${theme}`);

      await openShot(page, "phone-step-detail", PHONE, theme);
      await fixShot(page, `ph-step-purpose-default-412-${theme}`);
      await openShot(page, "phone-today-first", PHONE, theme);
      await page.locator(".session-today-tools").evaluate((el) => el.scrollIntoView({ block: "center" }));
      await fixShot(page, `today-tools-link-default-412-${theme}`);
      await openShot(page, "songs-empty", PHONE, theme);
      await fixShot(page, `songs-pick-default-412-${theme}`);
      await openShot(page, "phone-today-returning", PHONE, theme);
      await page.locator('[data-testid="header-ask"]').click();
      await page.waitForTimeout(400);
      await page.locator('[data-testid="ask-tab-notebook"]').click();
      await page.waitForTimeout(300);
      await fixShot(page, `nb-heading-default-412-${theme}`);
    });
  });
}
