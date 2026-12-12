import { test, expect, type Page } from "@playwright/test";
import { openShot, optInNeck3d } from "./fits";

// About the 3D neck, which a player opts in to since w3-neck ("Realistic neck"): this spec opts in.
test.beforeEach(({ page }) => optInNeck3d(page));

/*
 * The neck on a ready screen that comes after another screen (e2e finding 5,
 * 2026-11-22): after "Stop the loop" and after "Move on", the neck was drawn
 * where its slot USED to be, over the BEAT row and the Watch / Sound
 * controls, under the coach's note. The first ready screen was fine.
 *
 * What is measured: once the screen has settled, the rectangle the 3D neck
 * was last framed on is the one its slot gives now (`frameRect`), and every
 * dot on it sits inside the slot, above the beat row.
 */

type Read = {
  mode: string;
  framed: { left: number; top: number; width: number; height: number } | null;
  now: { left: number; top: number; width: number; height: number } | null;
  slot: { top: number; bottom: number } | null;
  foot: { top: number } | null;
  dots: { string: number; fret: number; y: number; r: number }[];
};

async function read(page: Page): Promise<Read> {
  return page.evaluate(() => {
    type C = {
      mode: string;
      lastRect: { left: number; top: number; width: number; height: number } | null;
      frameRect(): { left: number; top: number; width: number; height: number };
      getSnapshot(): { notes: { string: number; fret: number }[] };
      project(s: number, f: number): { x: number; y: number; r: number } | null;
    };
    const c = (window as unknown as { __NECK__?: { current: C | null } }).__NECK__?.current;
    const slotEl = document.querySelector('[data-testid="session-take"] .practice-neck-slot');
    const footEl = document.querySelector('[data-testid="session-take"] .practice-neck-foot');
    const s = slotEl?.getBoundingClientRect();
    const f = footEl?.getBoundingClientRect();
    const dots = c
      ? c
          .getSnapshot()
          .notes.map((n) => ({ n, p: c.project(n.string, n.fret) }))
          .filter((d) => !!d.p)
          .map((d) => ({ string: d.n.string, fret: d.n.fret, y: d.p!.y, r: d.p!.r }))
      : [];
    return {
      mode: c?.mode ?? "none",
      framed: c?.lastRect ? { ...c.lastRect } : null,
      now: c ? c.frameRect() : null,
      slot: s ? { top: s.top, bottom: s.bottom } : null,
      foot: f ? { top: f.top } : null,
      dots,
    };
  });
}

async function neckOnItsSlot(page: Page, where: string) {
  await expect.poll(async () => (await read(page)).mode, { timeout: 20_000, message: `${where}: the 3D neck` }).toBe("3d");
  // The screen's own entrances and the camera's glide (scene settle 2.5 s).
  await page.waitForTimeout(2500);
  const got = await read(page);
  expect(got.framed, `${where}: the neck was framed`).not.toBeNull();
  expect(got.now, `${where}: the slot`).not.toBeNull();
  for (const k of ["left", "top", "width", "height"] as const) {
    expect(Math.abs(got.framed![k] - got.now![k]), `${where}: framed ${k} ${got.framed![k]} against the slot's ${got.now![k]}`).toBeLessThanOrEqual(1);
  }
  expect(got.dots.length, `${where}: dots on the neck`).toBeGreaterThan(0);
  for (const d of got.dots) {
    expect(d.y - d.r, `${where}: ${d.string}:${d.fret} below the slot's top`).toBeGreaterThanOrEqual(got.slot!.top - 1);
    expect(d.y + d.r, `${where}: ${d.string}:${d.fret} above the beat row`).toBeLessThanOrEqual(got.foot!.top + 1);
  }
}

const SIZE = { width: 800, height: 900 };

test("after Stop the loop, the neck is framed on the ready screen's slot", async ({ page }) => {
  test.slow();
  await openShot(page, "coach-after-loop", SIZE);
  await expect(page.locator('[data-testid="session-take"]')).toHaveAttribute("data-phase", "ready", { timeout: 30_000 });
  await neckOnItsSlot(page, "after the loop");
});

test("after a result, the neck is framed on the next ready screen's slot", async ({ page }) => {
  test.slow();
  await openShot(page, "coach-ready-again", SIZE);
  await expect(page.locator('[data-testid="session-take"]')).toHaveAttribute("data-phase", "ready", { timeout: 30_000 });
  await neckOnItsSlot(page, "ready again");
});

/*
 * The cause, measured directly: a ready screen whose blocks above the neck
 * change height after the neck was framed (a line arriving late, a header
 * swapping, a font landing). The slot MOVES and keeps its size, which a
 * ResizeObserver on the slot never reports. The neck has to follow it.
 */
test("the slot moved without resizing: the neck follows it", async ({ page }) => {
  test.slow();
  await openShot(page, "coach-after-loop", SIZE);
  await expect(page.locator('[data-testid="session-take"]')).toHaveAttribute("data-phase", "ready", { timeout: 30_000 });
  await neckOnItsSlot(page, "before the shift");
  for (const h of [64, 0]) {
    await page.evaluate((px) => {
      const neck = document.querySelector('[data-testid="session-take"] [data-testid="practice-neck"]');
      let spacer = document.getElementById("e2fb-shift");
      if (!spacer && neck?.parentElement) {
        spacer = document.createElement("div");
        spacer.id = "e2fb-shift";
        neck.parentElement.insertBefore(spacer, neck);
      }
      if (spacer) spacer.style.cssText = `height:${px}px;flex:none;margin:0;padding:0`;
    }, h);
    await neckOnItsSlot(page, `a block ${h} px tall above the neck`);
  }
});
