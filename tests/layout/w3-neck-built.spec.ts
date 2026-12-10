import fs from "node:fs";
import path from "node:path";
import { test, expect, type Page } from "@playwright/test";
import { MOBILE_URL } from "./fits";

/**
 * Pictures, not a gate: the built screens for the w3-neck mocks' states
 * (fw-shots/w3-neck/mocks, the owner's designer-first rule), with the mocks'
 * own file names, so a sheet can put each beside its mock. Skipped unless
 * `W3_NECK_BUILT_DIR` names where to write them. `W3_NECK_ONLY` narrows.
 *
 * The moment: Playwright's clock paused once the Take runs and stepped to a
 * beat of the Take (from 0: the count-in is 0 to 3, the song's first beat 4),
 * then 60 ms on, as `w3-neck-shots.spec.ts` does. E minor, A minor, C plays
 * one strum a beat, a bar a chord: beat 7 is the last E minor strum (NEXT is
 * A minor), beat 11 the last A minor (NEXT is C).
 */
const dir = process.env.W3_NECK_BUILT_DIR;
const only = process.env.W3_NECK_ONLY?.split(",").filter(Boolean);

type State = { state: string; scene: string; beat: number; neck3d?: boolean; widths: number[] };
const STATES: State[] = [
  { state: "neck-scale", scene: "w3-neck-scale-playing", beat: 7, widths: [1440, 2560, 412] },
  { state: "neck-chords", scene: "w3-neck-chords-playing", beat: 11, widths: [1440, 2560, 412] },
  { state: "neck-chords-emam", scene: "w3-neck-chords-playing", beat: 7, widths: [1440] },
  { state: "neck-fast", scene: "w3-neck-fast-playing", beat: 7, widths: [1440, 2560] },
  { state: "neck3d-scale", scene: "w3-neck-scale-playing", beat: 7, neck3d: true, widths: [1440, 2560] },
  { state: "runway-chords", scene: "w3-runway-chords-playing", beat: 7, widths: [1440, 2560, 412] },
  { state: "runway-run", scene: "w3-runway-scalerun-playing", beat: 7, widths: [1440, 2560] },
  { state: "tab-default", scene: "w3-default-run-playing", beat: 7, widths: [412] },
];
const HEIGHT: Record<number, number> = { 1440: 900, 2560: 1440, 412: 915 };

test.use({ deviceScaleFactor: 1 });

async function openPaused(page: Page, shot: string, size: { width: number; height: number }, theme: string, neck3d: boolean) {
  await page.setViewportSize({ width: Math.max(size.width, 1440), height: Math.max(size.height, 900) });
  await page.goto(`/shots.html?shot=${shot}&theme=${theme}&window=main&lng=en${neck3d ? "&neck3d=on" : ""}`);
  await page.waitForFunction(
    () => !!document.querySelector('[data-testid="session-live"]') || typeof window.__SHOT_ERROR__ === "string",
    undefined,
    { timeout: 0, polling: 20 },
  );
  for (let ahead = 30; ; ahead *= 2) {
    try {
      await page.clock.pauseAt(await page.evaluate((a) => Date.now() + a, ahead));
      break;
    } catch (e) {
      if (ahead > 4000) throw e;
    }
  }
  expect(await page.evaluate(() => window.__SHOT_ERROR__), `the "${shot}" scene did not build`).toBeUndefined();
  for (let i = 0; i < 500 && !(await page.evaluate(() => window.__SHOT_READY__ === true)); i++) await page.clock.runFor(16);
  await page.setViewportSize(size);
  await page.clock.runFor(50);
}

async function toBeat(page: Page, at: number, name: string) {
  await page.evaluate(async ({ ipcUrl }) => {
    const { onBeat }: typeof import("../../src/ipc") = await import(ipcUrl);
    const w = window as unknown as { __W3_BEAT__: unknown };
    w.__W3_BEAT__ = null;
    await onBeat((e) => {
      if (e.subdivision === 0) w.__W3_BEAT__ = e;
    });
  }, { ipcUrl: "/src/ipc.ts" });
  let beat: { beat: number } | null = null;
  for (let i = 0; i < 4000; i++) {
    beat = await page.evaluate(() => (window as unknown as { __W3_BEAT__: { beat: number } | null }).__W3_BEAT__);
    if (beat && beat.beat >= at) break;
    await page.clock.runFor(10);
  }
  expect(beat?.beat, `${name}: the Take never reached beat ${at}`).toBe(at);
  await page.clock.runFor(60);
}

function shots(phone: boolean) {
  for (const s of STATES) {
    for (const width of s.widths.filter((w) => (w === 412) === phone)) {
      const themes = width === 1440 && s.state !== "tab-default" ? ["ember", "ivory", "obsidian"] : ["ember", "ivory"];
      for (const theme of themes) {
        const name = `${s.state}-${theme}-${width}`;
        test(name, async ({ page }) => {
          test.skip(!dir, "set W3_NECK_BUILT_DIR to take the pictures");
          test.skip(!!only && !only.some((o) => name.includes(o)), "not in W3_NECK_ONLY");
          test.slow();
          fs.mkdirSync(dir!, { recursive: true });
          await page.clock.install();
          await openPaused(page, s.scene, { width, height: HEIGHT[width] }, theme, !!s.neck3d);
          await toBeat(page, s.beat, name);
          if (s.neck3d) expect(await page.evaluate(() => window.__NECK__?.current?.mode)).toBe("3d");
          await page.screenshot({ path: path.join(dir!, `${name}.png`) });
        });
      }
    }
  }
}

test.describe("desktop", () => shots(false));
test.describe("phone", () => {
  test.use({ baseURL: MOBILE_URL, isMobile: true, hasTouch: true });
  shots(true);
});

/** The switch in its states and the Settings row, one element shot each, for the switch-states sheet. */
for (const theme of ["ember", "ivory"]) {
  const name = `switch-states-${theme}-1440`;
  test(name, async ({ page }) => {
    test.skip(!dir, "set W3_NECK_BUILT_DIR to take the pictures");
    test.skip(!!only && !only.some((o) => name.includes(o)), "not in W3_NECK_ONLY");
    test.slow();
    fs.mkdirSync(path.join(dir!, "parts"), { recursive: true });
    const part = async (scene: string, label: string, locator: string, extra = "") => {
      await page.setViewportSize({ width: 1440, height: 900 });
      await page.goto(`/shots.html?shot=${scene}&theme=${theme}&window=main&lng=en${extra}`);
      await page.waitForFunction(() => window.__SHOT_READY__ === true || typeof window.__SHOT_ERROR__ === "string", undefined, { timeout: 60_000 });
      const el = page.locator(locator).first();
      await el.scrollIntoViewIfNeeded();
      await page.waitForTimeout(600);
      const box = (await el.boundingBox())!;
      await page.screenshot({
        path: path.join(dir!, "parts", `${theme}-${label}.png`),
        // Room under the switch only where it says why (unlocked on a theory Take): elsewhere
        // the extra caught the tempo's digits under it (final panel D5).
        clip: { x: Math.max(0, box.x - 12), y: Math.max(0, box.y - 10), width: box.width + 24, height: box.height + (label === "2-theory-unlocked" ? 34 : 20) },
      });
    };
    await part("w3-default-ready", "1-runway-chosen", '[data-testid="practice-view"]');
    await part("w3-theory-ready", "2-theory-unlocked", '[data-testid="practice-view"]');
    await part("w3-runway-chords-playing", "3-locked-runway", '[data-testid="practice-view"]');
    await part("w3-neck-scale-playing", "4-locked-theory", '[data-testid="practice-view"]');
    await part("settings-update", "5-settings-off", '[data-testid="setting-neck3d"]');
    await part("settings-update", "6-settings-on", '[data-testid="setting-neck3d"]', "&neck3d=on");
  });
}
