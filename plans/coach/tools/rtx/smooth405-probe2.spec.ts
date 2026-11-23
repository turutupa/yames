import { test, expect, type Page } from "@playwright/test";

/**
 * Leg smooth405, probe 2. Probe 1 found that pressing Play on the metronome scene is enough: the
 * next page load in the same browser stalls ~35 s on the RTX (and not on the DGX), with the dev
 * server answering in milliseconds throughout. smooth.spec.ts launches Chromium with
 * `--use-gl=angle --use-angle=swiftshader`, and the RTX's WebGL then reports a desktop-OpenGL
 * driver ("GL Driver Message (OpenGL ...)" in the traces), not SwiftShader. So: the same three
 * steps (a first load, Play, a timed load after it) under each of the config's four projects
 * (launch configurations), each printing what WebGL says it renders with. Prints
 * `PROBE2 <project> ...`; asserts nothing the stall could fail.
 */
const URL = "/shots.html?shot=metronome&theme=ember&window=main&lng=en";

async function timedLoad(page: Page, tag: string) {
  await page.setViewportSize({ width: 1440, height: 900 });
  const t0 = Date.now();
  await page.goto(URL, { timeout: 100_000 });
  const goto = Date.now() - t0;
  await page.waitForFunction(() => window.__SHOT_READY__ === true || typeof window.__SHOT_ERROR__ === "string", undefined, { timeout: 100_000 });
  console.log(`PROBE2 ${test.info().project.name} ${tag} goto=${goto} ready=${Date.now() - t0}`);
}

async function renderer(page: Page): Promise<string> {
  return page.evaluate(() => {
    const gl = document.createElement("canvas").getContext("webgl");
    if (!gl) return "no webgl";
    const ext = gl.getExtension("WEBGL_debug_renderer_info");
    return ext ? String(gl.getParameter(ext.UNMASKED_RENDERER_WEBGL)) : String(gl.getParameter(gl.RENDERER));
  });
}

test("a: first load", async ({ page }) => {
  test.setTimeout(150_000);
  await timedLoad(page, "first");
});

test("b: Play, then leave it playing", async ({ page }) => {
  test.setTimeout(150_000);
  await timedLoad(page, "play-own");
  await page.locator(".transport-play").click();
  await expect(page.locator(".transport-play.playing")).toBeVisible();
  await page.waitForTimeout(3000);
  console.log(`PROBE2 ${test.info().project.name} webgl=${await renderer(page)}`);
});

test("c: the load after Play", async ({ page }) => {
  test.setTimeout(150_000);
  await timedLoad(page, "after-play");
});
