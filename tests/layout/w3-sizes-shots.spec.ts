import { test } from "@playwright/test";
import path from "node:path";
import { MOBILE_URL, openShot, settleAnimations } from "./fits";

/**
 * The phone screens of w3-sizes H, built, named like the mocks (`h-<state>-<width>-<theme>.png` in
 * fw-shots/w3-sizes/mocks), to compare side by side. Opt-in: skipped unless `YAMES_SHOT_DIR` names a folder.
 *   YAMES_SHOT_DIR=~/projects/fw-shots/w3-sizes/after YAMES_SHOT_THEMES=ember npx playwright test tests/layout/w3-sizes-shots.spec.ts
 */
const SHOTS_DIR = process.env.YAMES_SHOT_DIR;
test.skip(!SHOTS_DIR, "set YAMES_SHOT_DIR to take the pictures");
const THEMES = (process.env.YAMES_SHOT_THEMES ?? "ember").split(",");

const STATES: { name: string; scene: string; sizes: { width: number; height: number }[]; scroll?: Record<number, number> }[] = [
  // The ready screen on the Tab; at 360 scrolled as a player would, to the strip (the mock: 114 px).
  { name: "ready", scene: "session-ready-tab", sizes: [{ width: 412, height: 915 }, { width: 360, height: 640 }], scroll: { 360: 114 } },
  { name: "take", scene: "w3-neck-chords-playing", sizes: [{ width: 412, height: 915 }, { width: 360, height: 640 }] },
  { name: "result", scene: "session-result", sizes: [{ width: 412, height: 915 }] },
  { name: "tabbar", scene: "today-returning", sizes: [{ width: 412, height: 915 }, { width: 360, height: 800 }] },
  { name: "wizard", scene: "firstrun-start", sizes: [{ width: 360, height: 640 }] },
];

test.describe("w3-sizes H after-shots", () => {
  test.use({ baseURL: MOBILE_URL, isMobile: true, hasTouch: true });
  for (const theme of THEMES)
    for (const s of STATES)
      for (const size of s.sizes) {
        test(`h-${s.name}-${size.width}-${theme}`, async ({ page }) => {
          await openShot(page, s.scene, size, theme);
          await settleAnimations(page);
          const y = s.scroll?.[size.width];
          if (y) {
            await page.evaluate((top) => {
              const el = document.querySelector(".main-content > .view-transition-wrapper");
              if (el) el.scrollTop = top;
            }, y);
            await page.waitForTimeout(200);
          }
          await page.screenshot({ path: path.join(SHOTS_DIR!, `h-${s.name}-${size.width}-${theme}.png`) });
        });
      }
});
