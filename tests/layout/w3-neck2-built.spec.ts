import fs from "node:fs";
import path from "node:path";
import { test, expect, type Page } from "@playwright/test";
import { MOBILE_URL } from "./fits";

/**
 * Pictures, not a gate: the Take screens of the w3-neck2 mocks (fw-shots/w3-neck2/mocks: sizing at 2560 and on
 * the phone, the Tab's size, the 3D neck's string names, the chord name and the Runway's muted lanes), with the
 * mocks' own file names, so a sheet can put each beside its mock. Skipped unless `W3_NECK2_BUILT_DIR` names
 * where to write them; `W3_NECK2_ONLY` narrows. The moment is taken as in `w3-neck-built.spec.ts`.
 */
const dir = process.env.W3_NECK2_BUILT_DIR;
const only = process.env.W3_NECK2_ONLY ? process.env.W3_NECK2_ONLY.split(",").filter(Boolean) : undefined;

type State = { state: string; scene: string; beat: number; neck3d?: boolean; widths: number[] };
const STATES: State[] = [
  { state: "neck-chords", scene: "w3-neck-chords-playing", beat: 11, widths: [1440, 2560, 412, 360, 1920] },
  { state: "neck-scale", scene: "w3-neck-scale-playing", beat: 7, widths: [1440, 2560, 412] },
  { state: "runway-chords", scene: "w3-runway-chords-playing", beat: 7, widths: [1440, 2560, 412, 360] },
  { state: "runway-run", scene: "w3-runway-scalerun-playing", beat: 7, widths: [1440, 2560, 412] },
  { state: "tab-chords", scene: "w3-tab-chords-playing", beat: 7, widths: [1440, 2560, 412] },
  { state: "tab-run", scene: "w3-default-run-playing", beat: 7, widths: [412, 360] },
  { state: "tab-fast", scene: "w3-tab-fast-playing", beat: 7, widths: [1440, 2560] },
  { state: "neck3d-scale", scene: "w3-neck-scale-playing", beat: 7, neck3d: true, widths: [1440, 2560, 412] },
  { state: "neck3d-chords", scene: "w3-neck-chords-playing", beat: 11, neck3d: true, widths: [1440, 2560] },
  { state: "ready-four", scene: "w3-ready-fourfingers", beat: -1, widths: [1440, 2560] },
  { state: "ready3d-four", scene: "w3-ready-fourfingers", beat: -1, neck3d: true, widths: [1440, 2560] },
  { state: "ready-em", scene: "w3-ready-emstrings", beat: -1, widths: [1440] },
  { state: "ready3d-em", scene: "w3-ready-emstrings", beat: -1, neck3d: true, widths: [1440] },
  { state: "playing-four", scene: "w3-playing-fourfingers", beat: 7, widths: [1440, 2560] },
  { state: "playing3d-four", scene: "w3-playing-fourfingers", beat: 7, neck3d: true, widths: [1440, 2560] },
  { state: "playing-em", scene: "w3-playing-emstrings", beat: 7, widths: [1440] },
  { state: "playing3d-em", scene: "w3-playing-emstrings", beat: 7, neck3d: true, widths: [1440] },
];
const HEIGHT: Record<number, number> = { 1440: 900, 2560: 1440, 412: 915, 360: 640, 1920: 1080 };
const PHONE = (w: number) => w < 600;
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
    for (const width of s.widths.filter((w) => PHONE(w) === phone)) {
      const themes = width === 360 || width === 1920 ? ["ember"] : ["ember", "ivory"];
      for (const theme of themes) {
        const name = `${s.state}-${theme}-${width}`;
        test(name, async ({ page }) => {
          test.skip(!dir, "set W3_NECK2_BUILT_DIR to take the pictures");
          test.skip(!!only && !only.some((o) => name.includes(o)), "not in W3_NECK2_ONLY");
          test.slow();
          fs.mkdirSync(dir!, { recursive: true });
          await page.clock.install();
          if (s.beat < 0) {
            // A ready screen: no Take to pause, the neck settled.
            await page.setViewportSize({ width: Math.max(width, 1440), height: Math.max(HEIGHT[width], 900) });
            await page.goto(`/shots.html?shot=${s.scene}&theme=${theme}&window=main&lng=en${s.neck3d ? "&neck3d=on" : ""}`);
            await page.waitForFunction(() => window.__SHOT_READY__ === true || typeof window.__SHOT_ERROR__ === "string", undefined, { timeout: 60_000 });
            await page.setViewportSize({ width, height: HEIGHT[width] });
            await page.waitForTimeout(2500);
          } else {
            await openPaused(page, s.scene, { width, height: HEIGHT[width] }, theme, !!s.neck3d);
            await toBeat(page, s.beat, name);
          }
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

