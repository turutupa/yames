import { test, expect } from "@playwright/test";
import type { Page } from "@playwright/test";
import { MOBILE_URL, openShot, settleAnimations } from "./fits";

/**
 * w3-polish2 WP-C, the built screens beside their mocks
 * (fw-shots/w3-polish2/mocks/p180-*, s2-*), under the mocks' file names.
 * A picture-making spec, so it is opt-in: skipped unless `YAMES_SHOT_DIR`
 * names a folder.
 *   YAMES_SHOT_DIR=~/projects/fw-shots/w3-polish2/after npx playwright test tests/layout/polish2-c-shots.spec.ts
 */
const SHOTS_DIR = process.env.YAMES_SHOT_DIR;
test.skip(!SHOTS_DIR, "set YAMES_SHOT_DIR to take the pictures");
const THEMES = ["ember", "ivory"];

async function shot(page: Page, name: string) {
  await settleAnimations(page);
  await page.waitForTimeout(200);
  await page.screenshot({ path: `${SHOTS_DIR}/${name}.png` });
}

/** The section at the top of the sheet, as the mocks frame it. */
async function toSection(page: Page, id: string) {
  await page.locator(`#${id}`).evaluate((el) => el.scrollIntoView({ block: "start" }));
  await page.waitForTimeout(250);
}

/** The harness's IPC, with some answers changed after the scene is built. */
async function overrideIpc(page: Page, kind: "installFails" | "bothOnDisk") {
  await page.evaluate((kind) => {
    const w = window as unknown as { __TAURI_INTERNALS__: { invoke: (cmd: string, a?: unknown, o?: unknown) => Promise<unknown> } };
    const inner = w.__TAURI_INTERNALS__.invoke.bind(w.__TAURI_INTERNALS__);
    const tier = (t: string, bytes: number) => ({
      tier: t,
      onDisk: true,
      sizeBytes: bytes,
      family: "qwen3",
      updateRecommended: false,
      partialBytes: 0,
      downloadBytes: bytes,
      checksumPinned: true,
      olderCopyBytes: 0,
    });
    w.__TAURI_INTERNALS__.invoke = async (cmd: string, a?: unknown, o?: unknown) => {
      if (kind === "installFails" && cmd === "update_install") throw new Error("the download was refused");
      if (kind === "bothOnDisk" && cmd === "get_model_status") {
        return {
          brainReady: true,
          brainTier: "standard",
          brainFamily: "qwen3",
          brainSizeBytes: 2_497_280_256 + 5_027_783_488,
          voiceReady: true,
          voiceSizeBytes: 0,
          studioRecommended: true,
          standardRecommended: true,
          brainUpdateRecommended: false,
          tiers: [tier("standard", 2_497_280_256), tier("full", 5_027_783_488)],
          freeBytes: 120_000_000_000,
        };
      }
      return inner(cmd, a, o);
    };
  }, kind);
}

for (const theme of THEMES) {
  test.describe(`WP-C on a computer, ${theme}`, () => {
    test("Devices and Hotkeys, the coach, at 1440", async ({ page }) => {
      test.slow();
      await openShot(page, "settings-update", { width: 1440, height: 900 }, theme);
      await toSection(page, "settings-devices");
      await shot(page, `p180-settings-ink-devices-1440-${theme}`);
      // Both models on disk, as the mock: the older copy's own Remove first.
      await openShot(page, "coach-model-olderCopy", { width: 1440, height: 900 }, theme);
      const older = page.locator("[data-older-copy] button");
      await older.scrollIntoViewIfNeeded();
      await older.click();
      await expect(page.locator("[data-older-copy]")).toHaveCount(0);
      await toSection(page, "settings-coach");
      await shot(page, `p180-settings-ink-coach-1440-${theme}`);
    });

    for (const width of [1440, 2560]) {
      test(`About after a failed install, at ${width}`, async ({ page }) => {
        test.slow();
        const height = width === 2560 ? 1440 : 900;
        await openShot(page, "settings-update", { width, height }, theme);
        await overrideIpc(page, "installFails");
        await toSection(page, "settings-about");
        await page.locator("#settings-about .update-available-btn").click();
        await expect(page.locator("#settings-about .update-status-failed")).toBeVisible();
        await toSection(page, "settings-about");
        await shot(page, `p180-about-failed-failed-${width}-${theme}`);
      });

      test(`the section index on Practice, at ${width}`, async ({ page }) => {
        test.slow();
        const height = width === 2560 ? 1440 : 900;
        await openShot(page, "settings-update", { width, height }, theme);
        // As a player gets there: the Practice tick.
        const ticks = page.locator(".settings-timeline .stl-tick");
        const practice = ticks.filter({ hasText: /practice$/i }).first();
        await practice.click({ force: true });
        await page.waitForTimeout(900);
        await shot(page, `s2-settings-rail-practice-${width}-${theme}`);
      });
    }
  });

  test.describe(`WP-C on a phone, ${theme}`, () => {
    test.use({ baseURL: MOBILE_URL, isMobile: true, hasTouch: true });
    test("Devices and the coach at 412", async ({ page }) => {
      test.slow();
      await openShot(page, "phone-today-returning", { width: 412, height: 915 }, theme);
      await overrideIpc(page, "bothOnDisk");
      await page.click('.mobile-tab[data-tab="settings"]');
      await page.waitForTimeout(400);
      await toSection(page, "settings-devices");
      await shot(page, `p180-settings-ink-devices-412-${theme}`);
      await toSection(page, "settings-coach");
      await shot(page, `p180-settings-ink-coach-412-${theme}`);
    });
  });
}
