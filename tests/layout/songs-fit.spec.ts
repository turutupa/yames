// Songs: the tab is fitted to the stage by default (w3-sizes I.1, F15).
//
// At 2560 x 1440 the tab was one thin line of eight bars at the top of a
// mostly empty stage, fret numbers about 12.5 px. Fit draws it as wide as a
// laptop's page is drawn at 1.0: about 1.95 there, 4 bars a row, numbers
// about 24 px. [−] [Fit] [+] step 10 % either side of fit, the chip says how
// far ("Fit +3") and goes back on a press, and a step is drawn in place on the
// same AlphaTabApi (no rebuild). A laptop (1440 x 900, rail open) stays at
// exactly 1.00.
//
// Pictures go to $SONGS_FIT_SHOTS (the leg's after/ folder) when it is set.
import { test, expect } from "@playwright/test";
import type { Page } from "@playwright/test";
import * as fs from "fs";
import * as path from "path";
import { openShot } from "./fits";

const OUT = process.env.SONGS_FIT_SHOTS ?? path.resolve(process.cwd(), ".w3-sizes-shots");
const WIDE = { width: 2560, height: 1440 };
const LAPTOP = { width: 1440, height: 900 };

test.slow();

test.beforeAll(() => {
  fs.mkdirSync(OUT, { recursive: true });
});

type Api = { settings: { display: { scale: number } }; postRenderFinished: { on: (f: () => void) => void } };
type W = { __SONGS_TAB_API__?: Api; __fitRenders?: number; __fitApi?: Api };

/** Count finished renders on the api of the moment, and remember which api it was. */
async function watchRenders(page: Page) {
  await page.evaluate(() => {
    const w = window as unknown as W;
    const api = w.__SONGS_TAB_API__!;
    w.__fitRenders = 0;
    w.__fitApi = api;
    api.postRenderFinished.on(() => {
      w.__fitRenders = (w.__fitRenders ?? 0) + 1;
    });
  });
}

/** The engraving drawn at its box's width, and at the scale the stage asks for. */
async function settled(page: Page) {
  await expect(page.locator(".songs-tab-host[data-ready]")).toHaveCount(1, { timeout: 20_000 });
  await page.waitForFunction(
    () => {
      const api = (window as unknown as { __SONGS_TAB_API__?: any }).__SONGS_TAB_API__;
      const frame = document.querySelector(".songs-tab-viewport");
      const want = Number(frame?.getAttribute("data-scale"));
      return (
        !!api &&
        Number(api.renderer?.width) > 0 &&
        Number(api.renderer?.width) === Number(api.container?.width) &&
        Math.abs(Number(api.settings.display.scale) - want) < 1e-6
      );
    },
    undefined,
    { timeout: 20_000 },
  );
  await page.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))));
}

/** Press a control and wait for the re-draw it causes. */
async function pressAndDraw(page: Page, selector: string) {
  const before = await page.evaluate(() => (window as unknown as W).__fitRenders ?? 0);
  await page.locator(selector).click();
  await page.waitForFunction((n) => ((window as unknown as W).__fitRenders ?? 0) > n, before, { timeout: 20_000 });
  await settled(page);
}

/** The tab's fret numbers: the median font size of the engraved one- and two-digit texts. */
async function fretPx(page: Page): Promise<number> {
  return page.evaluate(() => {
    const sizes = [...document.querySelectorAll(".songs-tab-host svg text")]
      .filter((t) => /^\d{1,2}$/.test((t.textContent ?? "").trim()))
      .map((t) => parseFloat(getComputedStyle(t).fontSize))
      .filter((n) => n > 0)
      .sort((a, b) => a - b);
    return sizes.length ? sizes[Math.floor(sizes.length / 2)] : -1;
  });
}

async function state(page: Page) {
  return page.evaluate(() => {
    const frame = document.querySelector(".songs-tab-viewport")!;
    const chip = document.querySelector(".songs-head .songs-fit-chip") as HTMLElement | null;
    return {
      fit: Number(frame.getAttribute("data-fit")),
      scale: Number(frame.getAttribute("data-scale")),
      width: (frame as HTMLElement).clientWidth,
      height: (frame as HTMLElement).clientHeight,
      step: Number(document.querySelector(".songs-head .songs-zoom")?.getAttribute("data-step")),
      chip: chip?.querySelector(".songs-fit-label")?.textContent ?? null,
      pressed: chip?.getAttribute("aria-pressed") ?? null,
      sameApi: (window as unknown as W).__fitApi === (window as unknown as W).__SONGS_TAB_API__,
    };
  });
}

const PLUS = ".songs-head .songs-zoom-btn >> nth=1";
const MINUS = ".songs-head .songs-zoom-btn >> nth=0";
const FIT = ".songs-head .songs-fit-chip";

const shot = (page: Page, name: string) => page.screenshot({ path: path.join(OUT, name) });

test("2560: fitted by default, + steps from fit in place, the chip says so and leads back", async ({ page }) => {
  await openShot(page, "songs", WIDE);
  await settled(page);
  await watchRenders(page);

  const fitted = await state(page);
  const px = await fretPx(page);
  // eslint-disable-next-line no-console
  console.log(`[i1] 2560 fitted: ${JSON.stringify(fitted)}, fret numbers ${String(px)} px`);
  expect(fitted.fit, "the 32-inch stage is not fitted").toBeGreaterThanOrEqual(1.9);
  expect(fitted.step).toBe(0);
  expect(fitted.chip).toBe("Fit");
  expect(fitted.pressed).toBe("true");
  expect(px, "fret numbers at 2560").toBeGreaterThanOrEqual(22);
  await shot(page, "i1-songs-fit-short-2560-ember.png");

  // + three times. The + must not move under the hand as the chip's label grows.
  const plusX = async () => (await page.locator(PLUS).boundingBox())!.x;
  const x0 = await plusX();
  for (let i = 0; i < 3; i++) {
    await pressAndDraw(page, PLUS);
    expect(await plusX(), `the + moved after press ${String(i + 1)}`).toBeCloseTo(x0, 0);
  }
  const up = await state(page);
  const upPx = await fretPx(page);
  expect(up.step).toBe(3);
  expect(up.chip).toBe("Fit +3");
  expect(up.pressed).toBe("false");
  expect(up.sameApi, "a step rebuilt the AlphaTabApi").toBe(true);
  expect(upPx / px).toBeGreaterThan(1.25);
  expect(upPx / px).toBeLessThan(1.35);
  await shot(page, "i1-songs-plus3-2560-ember.png");

  // Fit leads back.
  await pressAndDraw(page, FIT);
  const back = await state(page);
  expect(back.step).toBe(0);
  expect(back.chip).toBe("Fit");
  expect(back.pressed).toBe("true");
  expect(await fretPx(page)).toBeCloseTo(px, 1);

  await pressAndDraw(page, MINUS);
  const down = await state(page);
  expect(down.chip).toBe("Fit −1");
  expect(down.sameApi).toBe(true);
  await shot(page, "i1-songs-minus1-2560-ember.png");

  // Ctrl + wheel over the music steps it too.
  const box = (await page.locator(".songs-tab-viewport").boundingBox())!;
  await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
  await page.keyboard.down("Control");
  await page.mouse.wheel(0, -120);
  await page.keyboard.up("Control");
  await expect.poll(async () => (await state(page)).step).toBe(0);
});

test("2560: a long song is fitted the same, and scrolls", async ({ page }) => {
  await openShot(page, "songs", WIDE, "ember", { song: "long" });
  await settled(page);
  const s = await state(page);
  expect(s.fit).toBeGreaterThanOrEqual(1.9);
  expect(await fretPx(page)).toBeGreaterThanOrEqual(22);
  await shot(page, "i1-songs-fit-long-2560-ember.png");
});

test("1440 x 900 with the rail open: a laptop stays at exactly 1.00", async ({ page }) => {
  await openShot(page, "songs", LAPTOP);
  await settled(page);
  await watchRenders(page);
  const s = await state(page);
  // eslint-disable-next-line no-console
  console.log(`[i1] 1440 fitted: ${JSON.stringify(s)}, fret numbers ${String(await fretPx(page))} px`);
  expect(s.fit).toBe(1);
  expect(s.scale).toBe(1);
  expect(s.chip).toBe("Fit");
  await shot(page, "i1-songs-fit-short-1440-ember.png");

  for (let i = 0; i < 3; i++) await pressAndDraw(page, PLUS);
  expect((await state(page)).scale).toBe(1.3);
  await shot(page, "i1-songs-plus3-1440-ember.png");
  await pressAndDraw(page, FIT);
  await pressAndDraw(page, MINUS);
  expect((await state(page)).scale).toBe(0.9);
  await shot(page, "i1-songs-minus1-1440-ember.png");
});

test("1440 x 900: a long song", async ({ page }) => {
  await openShot(page, "songs", LAPTOP, "ember", { song: "long" });
  await settled(page);
  expect((await state(page)).scale).toBe(1);
  await shot(page, "i1-songs-fit-long-1440-ember.png");
});
