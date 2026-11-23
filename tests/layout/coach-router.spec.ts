import { test, expect, type Page } from "@playwright/test";
import { openShot, settleAnimations, notHitTestable, noSidewaysScroll } from "./fits";

/**
 * The router's row in the model selector (leg c3d3bu), at four window sizes.
 *
 * The router is offered through the shot harness's seam
 * (`src/shots/routerRow.ts`; Rust's `ROUTER_OFFERED` is true, in English
 * only, but the harness has no Rust: its plain scenes stay unoffered). Each state of
 * the row sits inside the coach panel and the window, under the panel's head,
 * with nothing cut or sticking out; and with the router not offered the
 * selector is today's: Off and the two stock models, no fourth row.
 * Pictures go to the folder `YAMES_SHOT_DIR` names, when it is set.
 */

const SHOTS_DIR = process.env.YAMES_SHOT_DIR;
const SIZES = [
  { width: 1440, height: 900 },
  { width: 1280, height: 800 },
  { width: 900, height: 800 },
  { width: 700, height: 700 },
];
const STATES = [
  { scene: "notDownloaded", text: "Not downloaded" },
  { scene: "downloading", text: "of 1.8 GB" },
  { scene: "onDisk", text: "Downloaded, not loaded" },
  { scene: "warming", text: "Warming up" },
  { scene: "ready", text: "Loaded and ready" },
  { scene: "unloading", text: "Unloading" },
  { scene: "failed", text: "Couldn't load" },
  // Leg c3d3g-ui (review c3d3bu L8): the states that had no scene.
  { scene: "loading", text: "Loading…" },
  { scene: "waiting", text: "Loads when the app is idle" },
  { scene: "checking", text: "Checking the download" },
  { scene: "noRoom", text: "Not downloaded. Needs" },
  { scene: "notOnThisDevice", text: "this build can't run a model" },
  { scene: "paused", text: "Paused at" },
] as const;

type Box = { left: number; right: number; top: number; bottom: number; width: number };

async function measure(page: Page) {
  return page.evaluate(() => {
    const b = (sel: string): Box | null => {
      const e = document.querySelector(sel);
      if (!e) return null;
      const r = e.getBoundingClientRect();
      return { left: r.left, right: r.right, top: r.top, bottom: r.bottom, width: r.width };
    };
    const menu = document.querySelector(".coach-model-menu") as HTMLElement | null;
    const cut: string[] = [];
    if (menu) {
      const m = menu.getBoundingClientRect();
      for (const el of menu.querySelectorAll<HTMLElement>("*")) {
        const r = el.getBoundingClientRect();
        if (r.width === 0) continue;
        if (r.left < m.left - 0.5 || r.right > m.right + 0.5) cut.push(`${el.className} sticks out`);
        if (el.scrollWidth > el.clientWidth + 1 && getComputedStyle(el).overflowX !== "visible") cut.push(`${el.className} is cut`);
      }
    }
    return { vw: innerWidth, vh: innerHeight, card: b(".ask-panel"), head: b(".ask-head"), menu: b(".coach-model-menu"), row: b(".coach-model-row[data-router]"), cut };
  });
}

function inside(inner: Box, outer: Box, what: string) {
  expect(inner.left, `${what}: left edge`).toBeGreaterThanOrEqual(outer.left - 0.5);
  expect(inner.right, `${what}: right edge`).toBeLessThanOrEqual(outer.right + 0.5);
  expect(inner.top, `${what}: top edge`).toBeGreaterThanOrEqual(outer.top - 0.5);
  expect(inner.bottom, `${what}: bottom edge`).toBeLessThanOrEqual(outer.bottom + 0.5);
}

async function openMenu(page: Page, scene: string, size: (typeof SIZES)[number], lng?: string) {
  await openShot(page, scene, size, "ember", lng ? { lng } : {});
  await page.mouse.click(5, 300);
  await page.keyboard.press("c");
  await expect(page.locator(".ask-panel")).toBeVisible();
  await settleAnimations(page);
  await noSidewaysScroll(page, `${scene} at ${size.width}`);
  await page.locator(".coach-model-button").click();
  await expect(page.locator(".coach-model-menu")).toBeVisible();
}

async function checkMenu(page: Page, where: string, withRouter: boolean) {
  if (withRouter) await page.locator(".coach-model-row[data-router]").scrollIntoViewIfNeeded();
  await settleAnimations(page);
  const m = await measure(page);
  expect(m.menu, `${where}: the menu is open`).not.toBeNull();
  inside(m.menu!, m.card!, `${where}: the menu in the panel`);
  inside(m.menu!, { left: 0, right: m.vw, top: 0, bottom: m.vh, width: m.vw }, `${where}: the menu in the window`);
  expect(m.menu!.top, `${where}: the menu covers the panel's head`).toBeGreaterThanOrEqual(m.head!.bottom - 0.5);
  expect(m.cut, `${where}: cut or sticking out`).toEqual([]);
  expect(await notHitTestable(page, ".ask-close"), `${where}: Close`).toEqual([]);
  if (withRouter) {
    expect(m.row, `${where}: the router's row`).not.toBeNull();
    inside(m.row!, m.menu!, `${where}: the router's row in the menu`);
  }
}

for (const size of SIZES) {
  test(`not offered: the selector is today's, at ${size.width}px`, async ({ page }) => {
    test.slow();
    await openMenu(page, "coach-model", size);
    await expect(page.locator(".coach-model-row[data-router]")).toHaveCount(0);
    await expect(page.locator(".coach-model-row")).toHaveCount(3);
    await expect(page.getByRole("menuitemradio")).toHaveCount(1);
    await expect(page.locator(".coach-model-menu")).not.toContainText("Qwen3 1.7B");
    await checkMenu(page, `not offered, ${size.width}`, false);
  });

  test(`the router's row in each state, at ${size.width}px`, async ({ page }) => {
    test.slow();
    for (const { scene, text } of STATES) {
      await openMenu(page, `coach-router-${scene}`, size);
      const row = page.locator(".coach-model-row[data-router]");
      await expect(row).toContainText(text);
      await expect(row).toContainText("It writes nothing");
      await expect(row).toContainText("Only helps Ask pick an answer for what you type.");
      // "in English." as shipped; any list starting with English if the switch is reverted.
      await expect(row).toContainText(/Works with requests in English[.,]/);
      await checkMenu(page, `${scene}, ${size.width}`, true);
      if (SHOTS_DIR) await page.screenshot({ path: `${SHOTS_DIR}/router-${scene}-${size.width}.png` });
      // Closed, the button names the choice where the router is it.
      if (scene === "warming" || scene === "ready" || scene === "failed" || scene === "loading" || scene === "waiting") {
        await page.keyboard.press("Escape");
        await expect(page.locator(".coach-model-button")).toContainText("Ask helper");
        expect(await notHitTestable(page, ".ask-close, .ask-input, .ask-send, .coach-model-button")).toEqual([]);
      }
    }
  });
}

test("the presses: Download, Pause, Cancel; then choose, warm up, ready", async ({ page }) => {
  test.slow();
  const size = SIZES[3];
  await openMenu(page, "coach-router-notDownloaded", size);
  await page.getByRole("menuitem", { name: /^Download: Ask helper/ }).click();
  await expect(page.getByRole("menuitem", { name: /^Pause: Ask helper/ })).toBeVisible();
  await expect(page.getByRole("menuitem", { name: /^Cancel: Ask helper/ })).toBeVisible();
  await checkMenu(page, "downloading after a press", true);
  await page.getByRole("menuitem", { name: /^Pause: Ask helper/ }).click();
  await expect(page.locator(".coach-model-row[data-router]")).toContainText("Paused at 0.7 of 1.8 GB");
  await page.getByRole("menuitem", { name: /^Cancel: Ask helper/ }).click();
  await expect(page.locator(".coach-model-row[data-router]")).toContainText("What had downloaded was removed");

  await openMenu(page, "coach-router-onDisk", size);
  await page.getByRole("menuitemradio", { name: /Ask helper/ }).click();
  await expect(page.locator(".coach-model-menu")).toHaveCount(0);
  await expect(page.locator(".coach-model-button")).toContainText("Ask helper");
  await expect(page.locator(".coach-model-button")).toContainText("ready");
});

for (const size of SIZES) {
  test(`chosen in a language it does not work in (es): the button says it is not used there, at ${size.width}px`, async ({ page }) => {
    test.slow();
    await openMenu(page, "coach-router-ready", size, "es");
    const row = page.locator(".coach-model-row[data-router]");
    await expect(row.locator('[data-router-langs="not-here"]')).toHaveCount(1);
    await expect(row.getByRole("menuitemradio")).toHaveAttribute("aria-checked", "true");
    await checkMenu(page, `chosen, es, ${size.width}`, true);
    if (SHOTS_DIR) await page.screenshot({ path: `${SHOTS_DIR}/router-chosen-es-${size.width}.png` });
    await page.keyboard.press("Escape");
    const button = page.locator(".coach-model-button");
    await expect(button).toContainText("no se usa en este idioma");
    await expect(button.locator(".coach-model-mark")).toHaveAttribute("data-state", "off");
    expect(await notHitTestable(page, ".ask-close, .ask-input, .ask-send, .coach-model-button")).toEqual([]);
  });
}

// Languages the helper is offered in under neither switch (German is
// covered by the unit tests, which pin the switch: routerSwitch.test.ts).
for (const lng of ["es", "zh-TW", "ru"]) {
  test(`in ${lng}, a language it is not offered in: no row when nothing of it is here; on disk, it says so and offers no press`, async ({ page }) => {
    test.slow();
    for (const size of [SIZES[0], SIZES[3]]) {
      await openMenu(page, "coach-router-notDownloaded", size, lng);
      await expect(page.locator(".coach-model-row[data-router]")).toHaveCount(0);
      await expect(page.locator(".coach-model-row")).toHaveCount(3);
      await checkMenu(page, `${lng}, not downloaded, ${size.width}`, false);
      await openMenu(page, "coach-router-onDisk", size, lng);
      const row = page.locator(".coach-model-row[data-router]");
      await expect(row.locator('[data-router-langs="not-here"]')).toHaveCount(1);
      await expect(row.locator('[role="menuitem"]:not([aria-disabled])')).toHaveCount(0);
      await expect(row.getByRole("menuitemradio")).toHaveAttribute("aria-disabled", "true");
      await checkMenu(page, `${lng}, on disk, ${size.width}`, true);
      if (SHOTS_DIR) await page.screenshot({ path: `${SHOTS_DIR}/router-not-here-${lng}-${size.width}.png` });
    }
  });
}
