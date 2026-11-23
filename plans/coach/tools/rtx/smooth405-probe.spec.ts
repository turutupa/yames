import { test, expect, type Page } from "@playwright/test";
import { installPerf, samplePerf } from "../../../../tests/layout/perf";

/**
 * Leg smooth405: what in smooth.spec.ts:302 ("the tools' coach under the stage ... while Listen is
 * on") makes the next page load in the same browser stall for about 35 s on the RTX (Windows,
 * headless Chromium), so that 405 ("a tool never loads the 3D engine"), with the default 30 s,
 * times out in page.goto. Each `p*` test does part of what 302 does; the `v*` test after it (a
 * new context in the same browser: workers=1) times a load of the metronome scene. Prints
 * `PROBE <name> goto=<ms> ready=<ms>`; asserts nothing that the stall could fail.
 *
 * Same launch arguments as smooth.spec.ts (which replace the project's fake-media flags).
 */
test.use({
  launchOptions: {
    args: ["--use-gl=angle", "--use-angle=swiftshader", "--enable-unsafe-swiftshader"],
  },
});

const URL = "/shots.html?shot=metronome&theme=ember&window=main&lng=en";

async function timedLoad(page: Page, name: string) {
  await page.setViewportSize({ width: 1440, height: 900 });
  const t0 = Date.now();
  await page.goto(URL, { timeout: 100_000 });
  const goto = Date.now() - t0;
  await page.waitForFunction(() => window.__SHOT_READY__ === true || typeof window.__SHOT_ERROR__ === "string", undefined, { timeout: 100_000 });
  const ready = Date.now() - t0;
  console.log(`PROBE ${name} goto=${goto} ready=${ready}`);
}

/**
 * A timed load, while this (Node) process asks the dev server itself for three of the modules the
 * stalled loads were waiting on, once a second: a module it has served (`a`), the same one under a
 * query it has never seen, so Vite transforms it afresh (`b`), and a pre-bundled dependency (`c`).
 * `t:a/b/c` = ms into the load : ms each answer took. If these stay fast while the page stalls, the
 * stall is in the browser, not the server.
 */
async function victim(page: Page, name: string) {
  test.setTimeout(150_000);
  const base = String(test.info().project.use.baseURL);
  let stop = false;
  const t0 = Date.now();
  const ask = async (path: string) => {
    const t = Date.now();
    try {
      const r = await fetch(base + path);
      await r.text();
      return r.ok ? String(Date.now() - t) : `s${r.status}`;
    } catch {
      return "err";
    }
  };
  const poll = (async () => {
    const out: string[] = [];
    while (!stop) {
      const at = Date.now() - t0;
      const a = await ask("/src/feedback/feedbackUrl.ts");
      const b = await ask(`/src/feedback/feedbackUrl.ts?probe=${at}`);
      const c = await ask("/.layout-cache/desktop/deps/@tauri-apps_api_event.js?v=f7ecc68b");
      out.push(`${at}:${a}/${b}/${c}`);
      await new Promise((r) => setTimeout(r, 1000));
    }
    return out;
  })();
  try {
    await timedLoad(page, name);
  } finally {
    stop = true;
    console.log(`PROBE ${name} server ${(await poll).join(" ")}`);
  }
}

async function listenOn(page: Page) {
  const listen = page.locator('[data-testid="transport-listen"]');
  await listen.click();
  await expect(listen).toHaveAttribute("aria-checked", "true");
}
async function listenOff(page: Page) {
  const listen = page.locator('[data-testid="transport-listen"]');
  await listen.click();
  await expect(listen).toHaveAttribute("aria-checked", "false");
}
async function play(page: Page) {
  await page.locator(".transport-play").click();
  await expect(page.locator(".transport-play.playing")).toBeVisible();
}
async function fetchMs(page: Page, tag: string) {
  const ms = await page.evaluate(async () => {
    const t = performance.now();
    await fetch(`/src/ipc.ts?probe=${Math.random()}`);
    return Math.round(performance.now() - t);
  });
  console.log(`PROBE ${tag} fetch=${ms}`);
}

test("v0 a first load, nothing before it", async ({ page }) => victim(page, "v0-first"));

test("p1 smooth.spec.ts:302's steps", async ({ page }) => {
  test.setTimeout(90_000);
  await installPerf(page, { countRenders: true });
  await timedLoad(page, "p1-own");
  await listenOn(page);
  await play(page);
  await page.waitForTimeout(1200);
  await samplePerf(page, 2500);
  await listenOff(page);
});
test("v1 after p1", async ({ page }) => victim(page, "v1-after-302-steps"));

test("p2 Listen on, play, Listen off (no perf)", async ({ page }) => {
  test.setTimeout(90_000);
  await timedLoad(page, "p2-own");
  await listenOn(page);
  await play(page);
  await page.waitForTimeout(3700);
  await listenOff(page);
});
test("v2 after p2", async ({ page }) => victim(page, "v2-after-listen-play-off"));

test("p3 Listen on, play, Listen left on", async ({ page }) => {
  test.setTimeout(90_000);
  await timedLoad(page, "p3-own");
  await listenOn(page);
  await play(page);
  await page.waitForTimeout(3700);
});
test("v3 after p3", async ({ page }) => victim(page, "v3-after-listen-play"));

test("p4 play only", async ({ page }) => {
  test.setTimeout(90_000);
  await timedLoad(page, "p4-own");
  await play(page);
  await page.waitForTimeout(3700);
});
test("v4 after p4", async ({ page }) => victim(page, "v4-after-play"));

test("p5 Listen on, then off, no play", async ({ page }) => {
  test.setTimeout(90_000);
  await timedLoad(page, "p5-own");
  await listenOn(page);
  await page.waitForTimeout(3700);
  await listenOff(page);
});
test("v5 after p5", async ({ page }) => victim(page, "v5-after-listen-on-off"));

test("p7 Listen on, play, Listen off; the same page fetches, then a second page in the same context", async ({ page }) => {
  test.setTimeout(150_000);
  await timedLoad(page, "p7-own");
  await listenOn(page);
  await play(page);
  await page.waitForTimeout(3700);
  await fetchMs(page, "p7-before-off");
  await listenOff(page);
  await fetchMs(page, "p7-right-after-off");
  await page.waitForTimeout(3000);
  await fetchMs(page, "p7-3s-after-off");
  const second = await page.context().newPage();
  await timedLoad(second, "p7-second-page-same-context");
  await fetchMs(page, "p7-first-page-after-second");
});
test("v7 after p7", async ({ page }) => victim(page, "v7-after-p7"));
