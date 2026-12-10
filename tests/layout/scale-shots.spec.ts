// Pictures of the main screens at desk-monitor sizes, for a person to look at
// (wave 3, the `scale` leg: "on the 32-inch it was too zoomed in").
//
// Not a gate: it only runs when asked for, with a folder to write to.
//
//   YAMES_SCALE_SHOTS=/some/folder npx playwright test tests/layout/scale-shots.spec.ts
//
// `YAMES_SCALE_ZOOM=0.8` takes the same pictures as the user zoom would show
// them: a webview zoom of z is a viewport of size/z drawn at z device pixels
// per CSS pixel, which is exactly what the two numbers below ask Chromium for.
import { test, expect } from "@playwright/test";
import fs from "node:fs";
import path from "node:path";

const OUT = process.env.YAMES_SCALE_SHOTS;
const ZOOM = Number(process.env.YAMES_SCALE_ZOOM ?? "1") || 1;

const SCENES = (process.env.YAMES_SCALE_SCENES ??
  "today-returning,today-three-paths,paths,step-detail,progress,tools,metronome,session-ready,session-playing,session-runway-playing,session-playing-tab,session-result,songs,songs-playing,songs-library,settings-update,jam"
).split(",");

/** name, CSS width, CSS height, device pixels per CSS pixel. */
const SIZES: Array<[string, number, number, number]> = [
  ["1280x800", 1280, 800, 1],
  ["1920x1080", 1920, 1080, 1],
  ["2560x1440", 2560, 1440, 1],
  // A 3840×2160 panel at Windows' 150%: 2560×1440 CSS pixels, 1.5 each.
  ["4k-150", 2560, 1440, 1.5],
];

test.skip(!OUT, "set YAMES_SCALE_SHOTS to a folder to take the pictures");
test.slow();

for (const [name, width, height, dpr] of SIZES) {
  test.describe(name, () => {
    test.use({
      viewport: { width: Math.round(width / ZOOM), height: Math.round(height / ZOOM) },
      deviceScaleFactor: dpr * ZOOM,
    });
    for (const scene of SCENES) {
      test(scene, async ({ page }) => {
        fs.mkdirSync(OUT!, { recursive: true });
        await page.goto(`/shots.html?shot=${scene}&theme=ember&window=main&lng=en`);
        await page.waitForFunction(
          () => window.__SHOT_READY__ === true || typeof window.__SHOT_ERROR__ === "string",
          undefined,
          { timeout: 90_000 },
        );
        expect(await page.evaluate(() => window.__SHOT_ERROR__), "the scene did not build").toBeUndefined();
        await page.evaluate(
          () => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))),
        );
        // The screens fade in; a picture taken on the second frame is a
        // picture of a page at 10% opacity. Wait for every animation that ends.
        await page.evaluate(() =>
          Promise.all(
            document
              .getAnimations()
              .filter((a) => Number.isFinite(a.effect?.getComputedTiming().endTime as number))
              .map((a) => a.finished.catch(() => undefined)),
          ),
        );
        await page.screenshot({ path: path.join(OUT!, `${scene}-${name}.png`) });
      });
    }
  });
}
