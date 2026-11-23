import { test, expect, type Page } from "@playwright/test";
import { openShot, noSidewaysScroll, overlapping, settleAnimations, MOBILE_URL, IN_ENGLISH } from "./fits";

/**
 * e2e finding 25 (owner, 2026-11-22 23:35, item 3b): an Exercise passed with no
 * clean tempo says in its own line what a clean tempo needs and the player's
 * best run ("No clean tempo yet: it needs 8 bars in a row at the pass mark,
 * your best is 7."). The line is longer than it was: it must stay inside its row, clear of
 * the evenness trend and the number beside it, at every width.
 */
const SHOTS_DIR = process.env.YAMES_SHOT_DIR;
const EXERCISE = "even-eighths.four-fingers";

const DESKTOP = [
  { width: 1400, height: 900 },
  { width: 1024, height: 700 },
  { width: 800, height: 900 },
  { width: 620, height: 780 },
];
const PHONE = [
  { width: 360, height: 800 },
  { width: 412, height: 915 },
];

async function lineFitsItsRow(page: Page, where: string) {
  const line = page.getByTestId(`progress-played-${EXERCISE}`);
  await expect(line).toBeVisible();
  await settleAnimations(page);
  await line.scrollIntoViewIfNeeded();
  await settleAnimations(page);
  if (IN_ENGLISH) await expect(line).toHaveText(/No clean tempo yet: it needs 8 bars in a row at the pass mark, your best is 7\./);
  const m = await page.getByTestId(`progress-exercise-${EXERCISE}`).evaluate((row, id) => {
    const r = (el: Element) => {
      const b = el.getBoundingClientRect();
      return { left: b.left, right: b.right, top: b.top, bottom: b.bottom };
    };
    const text = row.querySelector(`[data-testid="progress-played-${id}"]`)!;
    // Every other child of the row: the evenness trend and the number.
    const text0 = row.firstElementChild!;
    const others = [...row.children].filter((c) => c !== text0).map(r);
    return { row: r(row), line: r(text), others, scroll: text.scrollWidth - text.clientWidth };
  }, EXERCISE);
  const slack = 1;
  expect(m.line.left, `${where}: the line starts inside its row`).toBeGreaterThanOrEqual(m.row.left - slack);
  expect(m.line.right, `${where}: the line ends inside its row`).toBeLessThanOrEqual(m.row.right + slack);
  expect(m.line.bottom, `${where}: the line ends above the row's foot`).toBeLessThanOrEqual(m.row.bottom + slack);
  expect(m.scroll, `${where}: no text cut off sideways`).toBeLessThanOrEqual(slack);
  for (const o of m.others) {
    const apart = m.line.right <= o.left + slack || m.line.left >= o.right - slack || m.line.bottom <= o.top + slack || m.line.top >= o.bottom - slack;
    expect(apart, `${where}: the line runs into the trend or the number beside it`).toBe(true);
  }
  await noSidewaysScroll(page, where);
  expect(await overlapping(page)).toEqual([]);
}

for (const size of DESKTOP) {
  test(`progress-no-clean: the line fits its row at ${size.width}px`, async ({ page }) => {
    await openShot(page, "progress-no-clean", size);
    await lineFitsItsRow(page, `progress-no-clean at ${size.width}px`);
    if (SHOTS_DIR) await page.screenshot({ path: `${SHOTS_DIR}/progress-no-clean-${size.width}.png` });
  });
}

test.describe("on a phone", () => {
  test.use({ baseURL: MOBILE_URL, isMobile: true, hasTouch: true });
  for (const size of PHONE) {
    test(`phone-progress-no-clean: the line fits its row at ${size.width}px`, async ({ page }) => {
      test.slow();
      await openShot(page, "phone-progress-no-clean", size);
      await lineFitsItsRow(page, `phone-progress-no-clean at ${size.width}px`);
      if (SHOTS_DIR) await page.screenshot({ path: `${SHOTS_DIR}/phone-progress-no-clean-${size.width}.png` });
    });
  }
});
