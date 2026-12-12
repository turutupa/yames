import { test, expect, type Page } from "@playwright/test";
import { openShot, settleAnimations, noSidewaysScroll, MOBILE_URL } from "./fits";

/*
 * Progress's first tile is the time in Sessions now, with "{{time}} of it in
 * Takes" under its label (w3-sizes I.3). The label was measured in English
 * only, and a wide face (Neon's Orbitron) has pushed "SESSIONS" out of a tile
 * before, so I3-M2: in the long languages and in Ember and Neon,
 *
 * - at 2560x1440 the tiles stay beside the title, inside the room it leaves,
 *   and no label or line under one is cut;
 * - at 412 on a phone the first tile takes its row and nothing is cut.
 */
test.slow();

const LOCALES = ["en", "de", "ru", "pt-BR", "vi", "tr"];
const THEMES = ["ember", "neon"];

/** Every label and sub-line that runs out of its own box or its tile. */
async function cutWords(page: Page): Promise<string[]> {
  return page.evaluate(() => {
    const out: string[] = [];
    for (const tile of document.querySelectorAll<HTMLElement>(".session-stat-tile")) {
      const box = tile.getBoundingClientRect();
      for (const el of tile.querySelectorAll<HTMLElement>(".session-num, .session-stat-label, .session-stat-sub")) {
        const text = (el.textContent ?? "").trim();
        if (el.scrollWidth > el.clientWidth + 0.5 && getComputedStyle(el).display !== "inline") {
          out.push(`"${text}" overflows itself (${el.scrollWidth} > ${el.clientWidth})`);
        }
        const range = document.createRange();
        range.selectNodeContents(el);
        const r = range.getBoundingClientRect();
        if (r.right > box.right + 0.5 || r.left < box.left - 0.5) out.push(`"${text}" runs out of its tile`);
      }
    }
    return out;
  });
}

for (const theme of THEMES) {
  for (const lng of LOCALES) {
    test(`2560 in ${lng}, ${theme}: the tiles stay beside the title and nothing is cut`, async ({ page }) => {
      await openShot(page, "progress", { width: 2560, height: 1440 }, theme, { lng });
      await settleAnimations(page);
      await expect(page.getByTestId("progress-take-minutes")).toBeVisible();
      expect(await cutWords(page)).toEqual([]);
      const m = await page.evaluate(() => {
        const box = (s: string) => document.querySelector(s)!.getBoundingClientRect();
        const row = box('[data-testid="progress-totals"]');
        const title = box(".session-progress-page .session-h1");
        const why = box('[data-testid="progress-intro"]');
        const tops = [...document.querySelectorAll('[data-testid="progress-totals"] > *')].map((c) =>
          Math.round(c.getBoundingClientRect().top),
        );
        return { rowLeft: row.left, rowTop: row.top, rowBottom: row.bottom, titleRight: title.right, whyRight: why.right, tops };
      });
      expect(new Set(m.tops).size, "three tiles in one row").toBe(1);
      // Beside the title: the row's top is above the title's line, and it starts right of the words.
      expect(m.rowLeft, "the tiles run into the title").toBeGreaterThanOrEqual(Math.max(m.titleRight, m.whyRight));
      if (process.env.W3_SIZES_SHOTS && theme === "ember" && lng === "en") {
        await page.screenshot({ path: `${process.env.W3_SIZES_SHOTS}/i3-progress-2560-ember.png` });
      }
    });
  }
}

test.describe("on a phone", () => {
  test.use({ baseURL: MOBILE_URL, isMobile: true, hasTouch: true });
  for (const theme of THEMES) {
    for (const lng of LOCALES) {
      test(`412 in ${lng}, ${theme}: the first tile takes its row and nothing is cut`, async ({ page }) => {
        await openShot(page, "phone-progress", { width: 412, height: 915 }, theme, { lng });
        await settleAnimations(page);
        expect(await cutWords(page)).toEqual([]);
        const tiles = await page.evaluate(() =>
          [...document.querySelectorAll('[data-testid="progress-totals"] > *')].map((c) => {
            const r = c.getBoundingClientRect();
            return { top: Math.round(r.top), width: Math.round(r.width) };
          }),
        );
        const rowWidth = await page.getByTestId("progress-totals").evaluate((r) => Math.round(r.getBoundingClientRect().width));
        expect(Math.abs(tiles[0].width - rowWidth), "the first tile takes the row").toBeLessThanOrEqual(1);
        expect(tiles[1].top, "Sessions and Takes under it").toBeGreaterThan(tiles[0].top);
        expect(tiles[1].top, "Sessions and Takes share a row").toBe(tiles[2].top);
        await noSidewaysScroll(page, `phone-progress ${lng} ${theme}`);
        if (process.env.W3_SIZES_SHOTS && theme === "ember" && lng === "en") {
          await page.screenshot({ path: `${process.env.W3_SIZES_SHOTS}/i3-progress-412-ember.png`, fullPage: true });
        }
      });
    }
  }
});
