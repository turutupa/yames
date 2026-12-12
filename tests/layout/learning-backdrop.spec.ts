import { test, expect } from "@playwright/test";
import type { Page } from "@playwright/test";
import { openShot, settleAnimations } from "./fits";

/**
 * Today, Paths and Progress wear the theme's backdrop even where the stage can
 * draw 3D (w3-polish2 S1). `data-neck3d` on their pages means "the stage can
 * draw 3D", not "the neck is showing": on these three pages the stage shows
 * nothing, so with the 3D neck on, the empty main column showed the browser's
 * own page colour (#ffffff / #121212 at 2560 in w3-scale's pictures). The
 * scene is opened with the 3D neck switched on (`?neck3d=on`), as a player
 * who opted in has it.
 */
const SIZES = [
  { width: 1440, height: 900 },
  { width: 2560, height: 1440 },
];

type Rgb = [number, number, number];

async function pixel(page: Page, x: number, y: number): Promise<Rgb> {
  const png = (await page.screenshot({ type: "png" })).toString("base64");
  return page.evaluate(
    async ({ b64, x, y }) => {
      const img = new Image();
      img.src = `data:image/png;base64,${b64}`;
      await img.decode();
      const cv = document.createElement("canvas");
      cv.width = img.naturalWidth;
      cv.height = img.naturalHeight;
      const g = cv.getContext("2d", { willReadFrequently: true })!;
      g.drawImage(img, 0, 0);
      const k = img.naturalWidth / window.innerWidth;
      const d = g.getImageData(Math.floor(x * k), Math.floor(y * k), 1, 1).data;
      return [d[0], d[1], d[2]] as Rgb;
    },
    { b64: png, x, y },
  );
}

const SCENES: [string, string][] = [
  ["today-returning", '[data-testid="today"]'],
  ["paths", '[data-testid="paths"]'],
  ["progress", '[data-testid="progress"]'],
];

for (const theme of ["ember", "ivory"]) {
  for (const size of SIZES) {
    for (const [scene, page_] of SCENES) {
      test(`${scene} at ${size.width}, ${theme}, 3D neck on: the theme's backdrop, never the page colour`, async ({ page }) => {
        test.slow();
        await openShot(page, scene, size, theme, { neck3d: "on" });
        await expect(page.locator(page_)).toBeVisible();
        // The stage has warmed to 3D: the case this guards.
        await expect(page.locator(`${page_}[data-neck3d]`)).toHaveCount(1, { timeout: 15_000 });
        await settleAnimations(page);
        const probe = await page.evaluate((sel) => {
          const main = document.querySelector<HTMLElement>(".main-content")!;
          const cs = getComputedStyle(main);
          const body = getComputedStyle(document.body).backgroundColor;
          const r = main.getBoundingClientRect();
          const content = document.querySelector(sel)!.firstElementChild!.getBoundingClientRect();
          // An empty point of the main column: its bottom-right, right of the content where there is room.
          const x = Math.max(content.right + 8, r.right - 24);
          return { bg: cs.backgroundColor, image: cs.backgroundImage, body, x: Math.min(x, r.right - 4), y: r.bottom - 12 };
        }, page_);
        expect(
          probe.image !== "none" || !/rgba\(0, 0, 0, 0\)|transparent/.test(probe.bg),
          `${scene}: the main column paints a backdrop (${probe.bg} / ${probe.image})`,
        ).toBe(true);
        const px = await pixel(page, probe.x, probe.y);
        const hex = "#" + px.map((c) => c.toString(16).padStart(2, "0")).join("");
        expect(["#ffffff", "#121212"], `${scene}: the empty column at ${probe.x},${probe.y} is ${hex}`).not.toContain(hex);
      });
    }
  }
}
