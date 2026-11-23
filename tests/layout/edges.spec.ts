import { test, expect, type Page } from "@playwright/test";
import { openShot, settleAnimations, notHitTestable, IN_ENGLISH } from "./fits";

/**
 * Two of the end-to-end run's rough edges (findings 17 and 18, 2026-11-22),
 * measured, because happy-dom has no geometry:
 *
 * - the "Show me around" toast lay over the bar and covered Vol and Voice
 *   (800 px, and 1280 px with Ask docked);
 * - Today's SWAP was labelled at 800 px but only an icon at 1280 px with Ask
 *   docked, where its list had more room than a phone's.
 */

type Box = { x: number; y: number; width: number; height: number };

function overlaps(a: Box, b: Box) {
  return a.x < b.x + b.width - 0.5 && b.x < a.x + a.width - 0.5 && a.y < b.y + b.height - 0.5 && b.y < a.y + a.height - 0.5;
}

async function openAsk(page: Page) {
  await page.locator(".rail-footer .rail-action").first().click();
  await expect(page.locator(".ask-panel")).toBeVisible();
  await settleAnimations(page);
  await page.waitForTimeout(300);
}

/** Every visible control on the page that is not the toast's own, against the toast. */
async function controlsUnderToast(page: Page): Promise<string[]> {
  await settleAnimations(page);
  await page.waitForTimeout(300); // the toast's own fade
  return page.evaluate(() => {
    const toast = document.querySelector('[data-testid="tour-offer"]')!;
    const t = toast.getBoundingClientRect();
    const out: string[] = [];
    const controls = document.querySelectorAll<HTMLElement>(
      'button, a[href], input, select, textarea, [role="button"], [role="slider"], [role="tab"], [tabindex]:not([tabindex="-1"])',
    );
    for (const el of controls) {
      if (toast.contains(el) || el.contains(toast)) continue;
      const r = el.getBoundingClientRect();
      const cs = getComputedStyle(el);
      if (r.width < 1 || r.height < 1 || cs.visibility === "hidden" || cs.display === "none") continue;
      const x = Math.max(t.left, r.left);
      const y = Math.max(t.top, r.top);
      const w = Math.min(t.right, r.right) - x;
      const h = Math.min(t.bottom, r.bottom) - y;
      if (w > 0.5 && h > 0.5) out.push(`${el.tagName.toLowerCase()} "${(el.getAttribute("aria-label") ?? el.textContent ?? "").trim().slice(0, 40)}"`);
    }
    return out;
  });
}

const TOAST_SIZES = [
  { width: 480, height: 800, ask: false },
  { width: 800, height: 900, ask: false },
  { width: 1024, height: 800, ask: false },
  { width: 1400, height: 900, ask: false },
  { width: 1280, height: 960, ask: true },
];

test.describe("Show me around, the offer toast (finding 18)", () => {
  for (const size of TOAST_SIZES) {
    const where = `${size.width}x${size.height}${size.ask ? " with Ask docked" : ""}`;
    test(`covers no control at ${where}`, async ({ page }) => {
      await openShot(page, "today-returning", size, "ember", { tourOffer: "1" });
      if (size.ask) await openAsk(page);
      await expect(page.getByTestId("tour-offer")).toBeVisible();
      expect(await controlsUnderToast(page), `${where}: controls under the toast`).toEqual([]);
      // The toast's own buttons are pressable, and inside the window.
      expect(await notHitTestable(page, '[data-testid="tour-offer"] button'), where).toEqual([]);
      const box = (await page.getByTestId("tour-offer").boundingBox())!;
      expect(box.x, `${where}: left edge`).toBeGreaterThanOrEqual(0);
      expect(box.x + box.width, `${where}: right edge`).toBeLessThanOrEqual(size.width + 0.5);
      if (IN_ENGLISH) await expect(page.locator('[data-testid="tour-offer"] .tour-offer-accept')).toHaveText("Show me around");
      // `YAMES_SHOT_DIR=<dir>`: the picture the review looks at.
      const dir = process.env.YAMES_SHOT_DIR;
      if (dir) await page.screenshot({ path: `${dir}/tour-offer-${size.width}${size.ask ? "-ask" : ""}.png` });
    });
  }
  // A French offer is half again as long as the English: where it hangs under
  // the bar beside a docked Ask, it wraps inside the bar's width.
  test("covers no control in French at 1280x960 with Ask docked", async ({ page }) => {
    const size = TOAST_SIZES[4];
    await openShot(page, "today-returning", size, "ember", { tourOffer: "1", lng: "fr" });
    await openAsk(page);
    await expect(page.getByTestId("tour-offer")).toBeVisible();
    expect(await controlsUnderToast(page), "fr 1280 docked: controls under the toast").toEqual([]);
    expect(await notHitTestable(page, '[data-testid="tour-offer"] button'), "fr 1280 docked").toEqual([]);
    const toast = (await page.getByTestId("tour-offer").boundingBox())!;
    const ask = (await page.locator(".ask-panel").boundingBox())!;
    expect(toast.x + toast.width, "fr: the toast stops before Ask").toBeLessThanOrEqual(ask.x + 0.5);
    const dir = process.env.YAMES_SHOT_DIR;
    if (dir) await page.screenshot({ path: `${dir}/tour-offer-fr-1280-ask.png` });
  });

  // Where the bar has least room the toast hangs under it: on the other screens
  // it may be shown on, too, it covers no control. (Not on Songs: the song's
  // head has the bar's slot there, and the offer waits for another screen.)
  test("waits on Songs", async ({ page }) => {
    await openShot(page, "songs", TOAST_SIZES[2], "ember", { tourOffer: "1" });
    await settleAnimations(page);
    await expect(page.getByTestId("tour-offer")).toHaveCount(0);
  });
  for (const scene of ["paths", "progress", "tools", "metronome"]) {
    for (const size of [TOAST_SIZES[0], TOAST_SIZES[4]]) {
      const where = `${scene} at ${size.width}x${size.height}${size.ask ? " with Ask docked" : ""}`;
      test(`covers no control on ${where}`, async ({ page }) => {
        await openShot(page, scene, size, "ember", { tourOffer: "1" });
        if (size.ask) await openAsk(page);
        await expect(page.getByTestId("tour-offer")).toBeVisible();
        expect(await controlsUnderToast(page), `${where}: controls under the toast`).toEqual([]);
        const dir = process.env.YAMES_SHOT_DIR;
        if (dir) await page.screenshot({ path: `${dir}/tour-offer-${scene}-${size.width}${size.ask ? "-ask" : ""}.png` });
      });
    }
  }
});

// Finding 17: the words as drawn (innerText applies text-transform).
test("Settings → Practice Coach: Suggestions reads \"Only when I ask\"", async ({ page }) => {
  test.skip(!IN_ENGLISH, "English words");
  await openShot(page, "settings-update", { width: 1024, height: 900 });
  const asked = page.getByTestId("coach-suggestions-asked");
  await asked.scrollIntoViewIfNeeded();
  expect(await asked.evaluate((el) => (el as HTMLElement).innerText.trim())).toBe("Only when I ask");
});

/** Whether each row's Swap shows its word, and the titles' widths beside it. */
async function swapWords(page: Page) {
  await settleAnimations(page);
  return page.$$eval(".session-plan-row[data-swap]", (rows) =>
    rows.map((row) => {
      const word = row.querySelector<HTMLElement>(".session-swap-btn .session-swap-btn-word");
      const title = row.querySelector(".session-plan-title")!.getBoundingClientRect();
      const r = row.getBoundingClientRect();
      const b = row.querySelector(".session-swap-btn")!.getBoundingClientRect();
      return {
        word: !!word && getComputedStyle(word).display !== "none" && word.getBoundingClientRect().width > 0,
        title: title.width,
        inside: b.left >= r.left - 0.5 && b.right <= r.right + 0.5,
        list: row.closest(".session-plan-list")!.getBoundingClientRect().width,
      };
    }),
  );
}

test.describe("Today's SWAP follows its list's room, not the window (finding 18)", () => {
  for (const [where, size, ask] of [
    ["800 px", { width: 800, height: 900 }, false],
    ["1280 px with Ask docked", { width: 1280, height: 960 }, true],
    ["600 px", { width: 600, height: 900 }, false],
    ["600 px in German", { width: 600, height: 900 }, false],
  ] as const) {
    test(`labelled at ${where}`, async ({ page }) => {
      await openShot(page, "today-returning", size, "ember", where.endsWith("German") ? { lng: "de" } : {});
      if (ask) await openAsk(page);
      const rows = await swapWords(page);
      expect(rows.length).toBeGreaterThan(1);
      for (const row of rows) {
        expect(row.word, `${where}: the word SWAP (list ${Math.round(row.list)} px)`).toBe(true);
        expect(row.inside, `${where}: Swap inside its row`).toBe(true);
        expect(row.title, `${where}: the title keeps its room`).toBeGreaterThanOrEqual(150);
      }
    });
  }
});
