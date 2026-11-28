import fs from "node:fs";
import path from "node:path";
import { test, expect } from "@playwright/test";
import { openShot } from "./fits";

/**
 * Pictures, not a gate: the Runway at the instant of a click, for a person to
 * compare the note's centre against the hit line before and after a change.
 * Skipped unless `YAMES_SHOT_DIR` names where to write them (never a fixed
 * path). Each run writes `<dir>/<label>/runway-<width>.png` (the lane), a 3x
 * crop of the note nearest the line, and the measured offsets as JSON. `YAMES_SHOT_LABEL`
 * names the run ("before", "after").
 */
const dir = process.env.YAMES_SHOT_DIR;
const label = process.env.YAMES_SHOT_LABEL ?? "shots";

test.use({
  deviceScaleFactor: 3,
  launchOptions: {
    args: ["--use-gl=angle", "--use-angle=swiftshader", "--enable-unsafe-swiftshader"],
  },
});

for (const size of [
  { width: 1400, height: 900 },
  { width: 620, height: 780 },
]) {
  test(`Runway at the click, ${size.width}px`, async ({ page }) => {
    test.skip(!dir, "set YAMES_SHOT_DIR to take the pictures");
    const out = path.join(dir!, label);
    fs.mkdirSync(out, { recursive: true });
    await page.clock.install();
    await openShot(page, "today-first", size, "ember", { lng: "en" });
    await page.getByTestId("today-start").click();
    await page.getByTestId("practice-view-runway").click();
    await expect(page.getByTestId("practice-tempo")).toContainText("50");
    const now = await page.evaluate(() => Date.now());
    await page.clock.pauseAt(now + 1000);

    // The fifth click: the second note's own beat.
    await page.evaluate(async ({ ipcUrl }) => {
      const { onBeat }: typeof import("../../src/ipc") = await import(ipcUrl);
      await onBeat(({ beat, subdivision }) => {
        if (subdivision === 0 && beat === 5) (window as unknown as { __AT_CLICK__: boolean }).__AT_CLICK__ = true;
      });
    }, { ipcUrl: "/src/ipc.ts" });
    await page.getByTestId("session-big").click({ force: true });
    await page.clock.runFor(5500);
    for (let i = 0; i < 1000; i++) {
      if (await page.evaluate(() => (window as unknown as { __AT_CLICK__?: boolean }).__AT_CLICK__ === true)) break;
      await page.clock.runFor(2);
    }
    // The clock stops at the click: the DOM is what the last frame before it
    // wrote, which is what the screen shows as the click sounds.

    const geometry = await page.evaluate(() => {
      const hit = document.querySelector(".runway-hit")!.getBoundingClientRect();
      const lane = document.querySelector(".runway-hit")!.parentElement!.getBoundingClientRect();
      const notes = [...document.querySelectorAll(".runway-note")].map((el) => {
        const b = el.getBoundingClientRect();
        return {
          onset: Number((el as HTMLElement).dataset.onset),
          centre: b.left + b.width / 2,
          middle: b.top + b.height / 2,
          width: b.width,
        };
      });
      const line = hit.left + hit.width / 2;
      const nearest = notes.reduce((a, b) => (Math.abs(b.centre - line) < Math.abs(a.centre - line) ? b : a));
      return {
        line,
        lineBox: { left: hit.left, width: hit.width },
        nearest: { ...nearest, offsetPx: nearest.centre - line },
        lane: { left: lane.left, top: lane.top, width: lane.width, height: lane.height },
      };
    });
    fs.writeFileSync(path.join(out, `runway-${size.width}.json`), JSON.stringify(geometry, null, 2));
    const { lane, line } = geometry;
    await page.screenshot({ path: path.join(out, `runway-${size.width}.png`), clip: { x: lane.left, y: lane.top, width: lane.width, height: lane.height } });
    await page.screenshot({
      path: path.join(out, `runway-${size.width}-line-3x.png`),
      clip: { x: line - 50, y: geometry.nearest.middle - 50, width: 100, height: 100 },
    });
  });
}
