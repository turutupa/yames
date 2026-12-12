// Pictures of the main screens at laptop and desk-monitor sizes, for a person
// to look at beside the designer's mocks (wave 3, the `scale` leg: "on the
// 32-inch it was too zoomed in"). Named as the mocks are,
// `<screen>-<size>-<theme>.png`, so a sheet can put the two side by side.
//
// Not a gate: it only runs when asked for, with a folder to write to.
//
//   YAMES_SCALE_SHOTS=/some/folder npx playwright test tests/layout/scale-shots.spec.ts
//
// `YAMES_SCALE_SCENES=today,progress` takes only those screens (the names
// below, or a harness scene id), `YAMES_SCALE_SIZES=1440,2560` only those sizes. `YAMES_SCALE_ZOOM=0.8` takes them as the user
// zoom would show them: a webview zoom of z is a viewport of size/z drawn at z
// device pixels per CSS pixel, which is exactly what the two numbers below ask
// Chromium for.
import { test, expect, type Page } from "@playwright/test";
import fs from "node:fs";
import path from "node:path";

const OUT = process.env.YAMES_SCALE_SHOTS;
const ZOOM = Number(process.env.YAMES_SCALE_ZOOM ?? "1") || 1;

/** The mock's screen name and the harness scene that draws it. */
const SCREENS: Array<[string, string]> = [
  ["today", "today-returning"],
  ["today-three-paths", "today-three-paths"],
  ["paths", "paths"],
  ["step-detail", "step-detail"],
  ["progress", "progress-week"],
  ["tools", "tools"],
  ["session-ready", "session-ready"],
  ["session-take", "session-playing"],
  ["session-result", "session-result"],
  ["settings-appearance", "settings-update"],
  ["settings-zoom-toast", "today-returning"],
  ["metronome", "metronome"],
  ["songs", "songs"],
];
const ONLY = process.env.YAMES_SCALE_SCENES?.split(",");
/**
 * `YAMES_SCALE_RAW=1`: the harness scenes as they open, named
 * `<scene>-<size>-<theme>.png`, nothing scrolled or pressed. For a pixel
 * comparison against another checkout (the laptop proof), which may not
 * have the Zoom row or the toast at all.
 */
const RAW = !!process.env.YAMES_SCALE_RAW;
const PICK: Array<[string, string]> = RAW
  ? (ONLY ?? []).map((scene) => [scene, scene])
  : SCREENS.filter(([s, scene]) => !ONLY || ONLY.includes(s) || ONLY.includes(scene));

/** name, CSS width, CSS height, device pixels per CSS pixel, themes. */
const SIZES: Array<[string, number, number, number, string[]]> = [
  ["1280", 1280, 800, 1, ["ember"]],
  ["1440", 1440, 900, 1, ["ember", "ivory"]],
  ["1920", 1920, 1080, 1, ["ember"]],
  ["2560", 2560, 1440, 1, ["ember", "ivory"]],
  // A 3840×2160 panel at Windows' 150%: 2560×1440 CSS pixels, 1.5 each.
  ["4k150", 2560, 1440, 1.5, ["ember"]],
];

test.skip(!OUT, "set YAMES_SCALE_SHOTS to a folder to take the pictures");
test.slow();

async function ready(page: Page) {
  await page.waitForFunction(
    () => window.__SHOT_READY__ === true || typeof window.__SHOT_ERROR__ === "string",
    undefined,
    { timeout: 90_000 },
  );
  expect(await page.evaluate(() => window.__SHOT_ERROR__), "the scene did not build").toBeUndefined();
  await page.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))));
  // The screens fade in; a picture taken on the second frame is a picture of
  // a page at 10% opacity. Wait for every animation that ends.
  await page.evaluate(() =>
    Promise.all(
      document
        .getAnimations()
        .filter((a) => Number.isFinite(a.effect?.getComputedTiming().endTime as number))
        .map((a) => a.finished.catch(() => undefined)),
    ),
  );
  await neckDrawn(page);
}

/**
 * A screen with the neck: wait until the 3D stage has drawn it (its engine
 * loads after the page, and a busy machine takes seconds), then for the
 * camera to land (the overlay is placed again 1.5 s after a new view).
 * Without it a picture can catch the slot empty.
 */
async function neckDrawn(page: Page) {
  if ((await page.locator(".practice-neck").count()) === 0) return;
  await page.waitForFunction(
    () => {
      const c = (window as unknown as { __NECK__?: { current: { mode: string; frames: number } | null } }).__NECK__?.current;
      return !!c && ((c.mode === "3d" && c.frames > 2) || c.mode === "fallback");
    },
    undefined,
    { timeout: 60_000, polling: 200 },
  );
  await page.waitForTimeout(1800);
  await page.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))));
}

/** Settings scrolled so the Appearance section's Zoom row is in view. */
async function showZoomRow(page: Page) {
  const row = page.getByTestId("setting-zoom");
  if (!(await row.isVisible())) await page.getByRole("button", { name: "Appearance", exact: true }).first().click();
  // The section from its top, unless that leaves the row below the window
  // (a short one, 1280x800 at 150%): then the row at the window's foot.
  await row.evaluate((el) => {
    el.closest("section")!.scrollIntoView({ block: "start" });
    if (el.getBoundingClientRect().bottom > window.innerHeight) el.scrollIntoView({ block: "end" });
  });
  await page.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))));
}

/**
 * The toast as the keys show it, naming the zoom the picture is drawn at,
 * held still for the picture. The zoom is set one step above, then Ctrl+−
 * comes down to it; the harness's stand-in for the webview's zoom (CSS zoom
 * on the root) is taken off again, since the viewport already is the zoom.
 */
async function showToast(page: Page) {
  await page.evaluate(async (z) => {
    const mod = await import("/src/settings/uiZoom.ts");
    mod.resetUiZoomForTest(mod.stepZoom(z, 1));
  }, ZOOM);
  await page.keyboard.press("Control+Minus");
  await page.evaluate(() => {
    document.documentElement.style.zoom = "";
  });
  await page.getByTestId("zoom-toast").waitFor();
  await page.evaluate(() => document.getAnimations().forEach((a) => a.pause()));
  await page.evaluate(() =>
    document.getAnimations().forEach((a) => {
      if ((a as CSSAnimation).animationName === "zoom-toast-life") a.currentTime = 600;
    }),
  );
}

const SIZES_ONLY = process.env.YAMES_SCALE_SIZES?.split(",");
// `YAMES_SCALE_EXTRA_SIZES=1760x900,1920x960`: more window sizes, Ember, named as given.
for (const extra of process.env.YAMES_SCALE_EXTRA_SIZES?.split(",") ?? []) {
  const [w, h] = extra.split("x").map(Number);
  if (w && h) SIZES.push([extra, w, h, 1, ["ember"]]);
}

for (const [size, width, height, dpr, themes] of SIZES.filter(([s]) => !SIZES_ONLY || SIZES_ONLY.includes(s))) {
  for (const theme of themes) {
    test.describe(`${size} ${theme}`, () => {
      test.use({
        viewport: { width: Math.round(width / ZOOM), height: Math.round(height / ZOOM) },
        deviceScaleFactor: dpr * ZOOM,
      });
      for (const [screen, scene] of PICK) {
        test(screen, async ({ page }) => {
          fs.mkdirSync(OUT!, { recursive: true });
          await page.goto(`/shots.html?shot=${scene}&theme=${theme}&window=main&lng=en`);
          await ready(page);
          if (!RAW && screen === "settings-appearance") await showZoomRow(page);
          if (!RAW && screen === "settings-zoom-toast") await showToast(page);
          await page.screenshot({ path: path.join(OUT!, `${screen}-${size}-${theme}.png`) });
        });
      }
    });
  }
}

// The Zoom row where it has to wrap: a 700 px window and 1280x800 at 150%.
for (const [size, width, height] of [
  ["700", 700, 900],
  ["853", 853, 533],
] as const) {
  test.describe(`narrow ${size}`, () => {
    test.use({ viewport: { width, height } });
    test("settings-appearance", async ({ page }) => {
      test.skip(RAW || (!!ONLY && !ONLY.includes("settings-appearance")), "not asked for");
      fs.mkdirSync(OUT!, { recursive: true });
      // Built at 1440 as the layout tests do (`openShot`), then narrowed.
      await page.setViewportSize({ width: 1440, height: 900 });
      await page.goto(`/shots.html?shot=settings-update&theme=ember&window=main&lng=en`);
      await ready(page);
      await page.setViewportSize({ width, height });
      await showZoomRow(page);
      await page.screenshot({ path: path.join(OUT!, `settings-appearance-${size}-ember.png`) });
    });
  });
}
