/**
 * A large window shows more, not bigger (wave 3, leg `scale`).
 *
 * The owner, on a 32-inch QHD monitor: "it was too zoomed in. I wanted to be
 * able to see more from further away. Fit more stuff on screen." 2560x1440 at
 * ~92 ppi is the same pixel size as a 24-inch 1080p, so type keeps its size;
 * what is measured here is what used to GROW with the window and the layouts
 * that left most of a wide one empty:
 *
 * - Today's title and minutes stop growing past what 1920x1080 draws;
 * - Progress is more than one 980 px column pinned to the left;
 * - Tools shows its five cards in one row, none wider than ~520 px;
 * - a Step lays its Exercises two by two instead of 1900 px rows;
 * - Paths puts more cards in a row at 2560 than at 1280;
 * - a Session's neck slot holds the height 1920x1080 gives it, so the same
 *   width shows more frets at the same size instead of fewer, larger ones;
 * - nothing scrolls sideways at 1280, 1920, 2560 or 3840 (the user zoom at
 *   67% makes a 2560 window ~3840 CSS px wide);
 * - and 1280x800 and 1440x900 lay out as they did before this pass.
 */
import { test, expect, type Page } from "@playwright/test";
import { openShot, noSidewaysScroll, settleAnimations } from "./fits";

const LAPTOP = { width: 1280, height: 800 };
const LAPTOP_L = { width: 1440, height: 900 };
const HD = { width: 1920, height: 1080 };
const QHD = { width: 2560, height: 1440 };
const UHD = { width: 3840, height: 2160 };

type Rect = { left: number; top: number; right: number; bottom: number; width: number; height: number };

/** Every animation that ends has ended: the pages rise and fade in. */
async function settle(page: Page) {
  await settleAnimations(page);
  await page.evaluate(() =>
    Promise.all(
      document
        .getAnimations()
        .filter((a) => Number.isFinite(a.effect?.getComputedTiming().endTime as number))
        .map((a) => {
          try {
            a.finish();
          } catch {
            // not finishable
          }
          return a.finished.catch(() => undefined);
        }),
    ),
  );
  await page.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))));
}

async function rects(page: Page, selector: string): Promise<Rect[]> {
  return page.$$eval(selector, (nodes) =>
    nodes.map((n) => {
      const b = n.getBoundingClientRect();
      return { left: b.left, top: b.top, right: b.right, bottom: b.bottom, width: b.width, height: b.height };
    }),
  );
}

async function one(page: Page, selector: string): Promise<Rect> {
  const all = await rects(page, selector);
  expect(all.length, `${selector} is on the page`).toBeGreaterThan(0);
  return all[0];
}

/** The page's own content box: the width a layout had to use. */
async function contentBox(page: Page, selector: string) {
  return page.$eval(selector, (el) => {
    const b = el.getBoundingClientRect();
    const cs = getComputedStyle(el);
    const left = b.left + parseFloat(cs.paddingLeft);
    const right = b.right - parseFloat(cs.paddingRight);
    return { left, right, width: right - left };
  });
}

async function at(page: Page, size: { width: number; height: number }) {
  await page.setViewportSize(size);
  await settle(page);
}

/** How many of these boxes sit in the first row (their tops within a few px of the first's). */
function firstRow(boxes: Rect[]) {
  const top = Math.min(...boxes.map((b) => b.top));
  return boxes.filter((b) => Math.abs(b.top - top) < 6);
}

test.describe("a large window shows more, not bigger", () => {
  test.slow();

  test("Today: the title and the minutes stop growing past 1920x1080, and the plan shows every row", async ({ page }) => {
    await openShot(page, "today-returning", HD);
    await settle(page);
    const fontAt = () => page.$eval(".session-today .session-mega", (el) => parseFloat(getComputedStyle(el).fontSize));
    const minutesAt = () => page.$eval(".session-today-minutes", (el) => parseFloat(getComputedStyle(el).fontSize));
    const hd = await fontAt();
    const hdMinutes = await minutesAt();
    for (const size of [QHD, UHD]) {
      await at(page, size);
      const where = `today at ${size.width}x${size.height}`;
      const title = await fontAt();
      // 131 px at 2560x1440 before this pass (120 at 1920x1080).
      expect(title, `${where}: the title's size`).toBeLessThanOrEqual(120);
      expect(title, `${where}: the title is no bigger than at 1920x1080`).toBeLessThanOrEqual(hd * 1.02);
      expect(await minutesAt(), `${where}: the minutes are no bigger than at 1920x1080`).toBeLessThanOrEqual(hdMinutes * 1.02);
      // The two columns hold their width too: the plan was 1040 px, the hero 520.
      expect((await one(page, ".session-today-plan")).width, `${where}: the plan's width`).toBeLessThanOrEqual(900);
      expect((await one(page, ".session-today-hero")).width, `${where}: the hero's width`).toBeLessThanOrEqual(450);
      // Every row of the plan in view, none clipped by the list's scroll.
      const list = await one(page, ".session-today-plan .session-plan-list");
      const rows = await rects(page, ".session-today-plan .session-plan-item");
      expect(rows.length, `${where}: the plan's rows`).toBeGreaterThanOrEqual(3);
      for (const [i, r] of rows.entries()) {
        expect(r.bottom, `${where}: plan row ${i + 1} is inside the list`).toBeLessThanOrEqual(list.bottom + 1);
        expect(r.bottom, `${where}: plan row ${i + 1} is inside the window`).toBeLessThanOrEqual(size.height);
      }
    }
  });

  test("Progress: the summary, the Paths and the tools' runs side by side on a wide window", async ({ page }) => {
    await openShot(page, "progress-week", QHD);
    for (const size of [QHD, UHD]) {
      await at(page, size);
      const where = `progress at ${size.width}x${size.height}`;
      const box = await contentBox(page, ".session-progress-page");
      const stats = await one(page, ".session-stat-row");
      const paths = await one(page, ".session-prog-paths");
      const runs = await one(page, ".tool-runs");
      // Two columns at least: the Paths beside the totals, not under them.
      expect(paths.left, `${where}: the Paths start right of the totals`).toBeGreaterThanOrEqual(stats.right);
      expect(paths.top, `${where}: the Paths start level with the summary`).toBeLessThan(stats.top);
      // From 2400 px, the tools' runs in a third column.
      expect(runs.left, `${where}: the tools' runs beside the Paths`).toBeGreaterThanOrEqual(paths.right);
      // What it uses of the page: 980 of 2254 px (43%) before this pass.
      const used = Math.max(stats.right, paths.right, runs.right) - box.left;
      const cap = 2500 - 52; // the page's cap, less its padding
      expect(used, `${where}: the width the page's blocks use`).toBeGreaterThanOrEqual(Math.min(0.85 * box.width, 0.95 * cap));
      expect(used, `${where}: held to the cap`).toBeLessThanOrEqual(cap + 2);
    }
  });

  test("Tools: all five cards in one row, none wider than 520 px", async ({ page }) => {
    await openShot(page, "tools", QHD);
    for (const size of [QHD, UHD]) {
      await at(page, size);
      const where = `tools at ${size.width}x${size.height}`;
      const cards = await rects(page, ".tools-card");
      expect(cards.length, `${where}: the cards`).toBe(5);
      expect(firstRow(cards).length, `${where}: cards in the first row`).toBe(5);
      for (const [i, c] of cards.entries()) {
        // 742 and 1120 px at 2560x1440 before this pass.
        expect(c.width, `${where}: card ${i + 1}'s width`).toBeLessThanOrEqual(520);
        expect(c.width, `${where}: card ${i + 1} keeps its 1440-wide size or more`).toBeGreaterThanOrEqual(340);
      }
      const box = await contentBox(page, ".tools-page");
      const used = Math.max(...cards.map((c) => c.right)) - box.left;
      expect(used, `${where}: the row uses the page, or stops at its cap`).toBeGreaterThanOrEqual(Math.min(0.85 * box.width, 5 * 480 + 4 * 14 - 2));
    }
  });

  test("a Step: the Exercises two by two, at a reading width", async ({ page }) => {
    await openShot(page, "step-detail", QHD);
    for (const size of [QHD, UHD]) {
      await at(page, size);
      const where = `step-detail at ${size.width}x${size.height}`;
      const rows = await rects(page, ".session-exercise");
      expect(rows.length, `${where}: the Exercises`).toBeGreaterThanOrEqual(4);
      expect(firstRow(rows).length, `${where}: Exercises side by side`).toBe(2);
      for (const [i, r] of rows.entries()) {
        // 1926 px rows at 2560x1440 before this pass.
        expect(r.width, `${where}: Exercise ${i + 1}'s width`).toBeLessThanOrEqual(1150);
      }
      const box = await contentBox(page, '[data-testid="step-detail"]');
      const side = await one(page, ".session-step-side");
      const used = side.right - box.left;
      expect(used, `${where}: the Step uses the page, or stops at its cap`).toBeGreaterThanOrEqual(Math.min(0.85 * box.width, 2300 - 2));
      expect(used, `${where}: held to the cap`).toBeLessThanOrEqual(2302);
    }
  });

  test("Paths: more cards in a row at 2560 than at 1280", async ({ page }) => {
    await openShot(page, "paths", LAPTOP);
    await settle(page);
    const narrow = firstRow(await rects(page, ".session-path-card:not(:only-child)"));
    const perRow = async () => {
      const all = await rects(page, ".session-pathgroup-cards");
      // The widest group's row: the group with the most cards side by side.
      const counts = await page.$$eval(".session-pathgroup-cards", (groups) =>
        groups.map((g) => {
          const cards = [...g.children].map((c) => c.getBoundingClientRect().top);
          const top = Math.min(...cards);
          return cards.filter((t) => Math.abs(t - top) < 6).length;
        }),
      );
      expect(all.length).toBeGreaterThan(0);
      return Math.max(...counts);
    };
    const at1280 = await perRow();
    expect(narrow.length).toBeGreaterThan(0);
    await at(page, QHD);
    const at2560 = await perRow();
    expect(at2560, "Paths: cards in a row at 2560 against 1280").toBeGreaterThan(at1280);
    for (const c of await rects(page, ".session-path-card")) {
      expect(c.width, "Paths: a card at 2560 is no wider than at 1280").toBeLessThanOrEqual(500);
    }
  });

  test("a Session: the neck's slot holds the height 1920x1080 gives it, and Start stays in the window", async ({ page }) => {
    await openShot(page, "session-ready", HD);
    await settle(page);
    const hd = await one(page, ".session-body > .practice-neck");
    for (const size of [QHD, UHD]) {
      await at(page, size);
      const where = `session-ready at ${size.width}x${size.height}`;
      const neck = await one(page, ".session-body > .practice-neck");
      // 843 px at 2560x1440 before this pass: the camera fits the strings to
      // the slot's height, so the taller slot drew frets 2–12 at twice the size.
      expect(neck.height, `${where}: the neck's slot height`).toBeLessThanOrEqual(520);
      expect(neck.height, `${where}: no taller than at 1920x1080`).toBeLessThanOrEqual(hd.height + 30);
      expect(neck.width, `${where}: the neck still runs the window's width`).toBeGreaterThanOrEqual(size.width - 80);
      const go = await one(page, ".session-actions");
      expect(go.bottom, `${where}: the actions are in the window`).toBeLessThanOrEqual(size.height);
      // At the window's foot, where they are on every other size.
      expect(size.height - go.bottom, `${where}: the actions sit at the foot`).toBeLessThanOrEqual(40);
    }
  });

  const SCREENS = ["today-returning", "paths", "progress", "tools", "step-detail", "settings-update", "session-ready", "songs", "metronome"];
  for (const scene of SCREENS) {
    test(`no sideways scroll: ${scene} at 1280, 1920, 2560 and 3840`, async ({ page }) => {
      await openShot(page, scene, LAPTOP);
      for (const size of [LAPTOP, HD, QHD, UHD]) {
        await at(page, size);
        await noSidewaysScroll(page, `${scene} at ${size.width}x${size.height}`);
      }
    });
  }

  /*
   * A laptop lays out as it did before this pass. The numbers were measured on
   * the base (wave3, 202c2fde54) before any rule here was written. Only what
   * the layout decides is pinned (left edges, column widths, a vh-sized font),
   * never a height that follows a line of text, so a different machine's font
   * metrics do not trip it.
   */
  const near = (got: number, want: number, where: string) =>
    expect(Math.abs(got - want), `${where}: ${got.toFixed(1)} against ${want} before`).toBeLessThanOrEqual(3);

  test("1280x800 and 1440x900: Today, Progress, Tools, a Step and a Session as before", async ({ page }) => {
    await openShot(page, "today-returning", LAPTOP);
    await settle(page);
    const today = async (size: string, mega: number, hero: [number, number], plan: [number, number]) => {
      near(await page.$eval(".session-today .session-mega", (el) => parseFloat(getComputedStyle(el).fontSize)), mega, `today ${size} title`);
      const h = await one(page, ".session-today-hero");
      const p = await one(page, ".session-today-plan");
      near(h.left, hero[0], `today ${size} hero left`);
      near(h.width, hero[1], `today ${size} hero width`);
      near(p.left, plan[0], `today ${size} plan left`);
      near(p.width, plan[1], `today ${size} plan width`);
    };
    await today("1280", 80.56, [279, 340], [670, 583]);
    await at(page, LAPTOP_L);
    await today("1440", 90.63, [328, 340], [724, 640]);

    await openShot(page, "progress", LAPTOP);
    await settle(page);
    for (const [size, width] of [[LAPTOP, 974], [LAPTOP_L, 980]] as const) {
      await at(page, size);
      const kids = await rects(page, ".session-progress-page > :not(:first-child)");
      for (const k of kids) {
        near(k.left, 279, `progress ${size.width} block left`);
        near(k.width, width, `progress ${size.width} block width`);
      }
    }

    await openShot(page, "tools", LAPTOP);
    for (const [size, want] of [
      [LAPTOP, [[279, 315], [608, 315], [938, 315], [279, 480], [773, 480]]],
      [LAPTOP_L, [[279, 369], [662, 369], [1044, 369], [279, 560], [853, 560]]],
    ] as const) {
      await at(page, size);
      const cards = await rects(page, ".tools-card");
      const page0 = (await one(page, ".tools-page")).left - 253;
      expect(firstRow(cards).length, `tools ${size.width}: three over two`).toBe(3);
      cards.forEach((c, i) => {
        near(c.left - page0, want[i][0], `tools ${size.width} card ${i + 1} left`);
        near(c.width, want[i][1], `tools ${size.width} card ${i + 1} width`);
      });
    }

    await openShot(page, "step-detail", LAPTOP);
    for (const [size, ex, side] of [[LAPTOP, 646, 953], [LAPTOP_L, 806, 1113]] as const) {
      await at(page, size);
      for (const r of await rects(page, ".session-exercise")) {
        near(r.left, 279, `step ${size.width} Exercise left`);
        near(r.width, ex, `step ${size.width} Exercise width`);
      }
      near((await one(page, ".session-step-side")).left, side, `step ${size.width} side column left`);
    }

    await openShot(page, "session-ready", LAPTOP);
    for (const [size, h] of [[LAPTOP, 250], [LAPTOP_L, 309]] as const) {
      await at(page, size);
      const neck = await one(page, ".session-body > .practice-neck");
      near(neck.left, 27, `session ${size.width} neck left`);
      near(neck.width, size.width - 54, `session ${size.width} neck width`);
      near(neck.height, h, `session ${size.width} neck height`);
    }
  });
});
