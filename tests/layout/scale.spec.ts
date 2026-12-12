/**
 * A large window shows more, not bigger (wave 3, leg `scale`).
 *
 * The owner, on a 32-inch QHD monitor: "it was too zoomed in. I wanted to be
 * able to see more from further away. Fit more stuff on screen." The approved
 * spec is the designer's (fw-shots/w3-scale/mocks, PANEL-1.md): text keeps its
 * laptop size, pages add columns at the desk tier and every column has a cap.
 *
 *   L  everything below D: beta.24, unchanged (1280x800, 1440x900, 1700x900,
 *      2000x900, 1152x720 = 1440x900 at 125%).
 *   D  (min-width: 1800px) and (min-height: 1000px): 1920x1032 (a maximised
 *      1080p window), 2560x1440, 3820x2149 (2560 at 67%).
 *   W  D and 2400 wide.  T  D and 1300 tall.
 *
 * The library pages fall back to L with Ask docked (checked at 2560).
 */
import { test, expect, type Page } from "@playwright/test";
import { openShot, noSidewaysScroll, settleAnimations, optInNeck3d } from "./fits";

const LAPTOP = { width: 1280, height: 800 };
const LAPTOP_L = { width: 1440, height: 900 };
const MID = { width: 1700, height: 900 };
const HD = { width: 1920, height: 1032 };
const WIDE_SHORT = { width: 2000, height: 900 };
const QHD = { width: 2560, height: 1440 };
const ZOOM67 = { width: 3820, height: 2149 };
const ZOOM125 = { width: 1152, height: 720 };
const ALL = [LAPTOP, LAPTOP_L, MID, HD, WIDE_SHORT, QHD, ZOOM67, ZOOM125];
const name = (s: { width: number; height: number }) => `${s.width}x${s.height}`;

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

/** Ask docked beside the page, as the rail's "Ask the coach" does. */
async function dockAsk(page: Page) {
  await page.evaluate(async () => {
    const mod = await import("/src/containers/coach/askStore.ts");
    mod.openAsk();
  });
  await expect(page.locator(".main-body[data-ask]")).toHaveCount(1);
  await settle(page);
}

/** The Ember heading scale (themes.ts): "Today" is 98 x 1.06 at most from D up. */
const HS = 1.06;

test.describe("a large window shows more, not bigger", () => {
  test.slow();

  test("Today at D: the type at its D size and no larger, the pair held to its caps", async ({ page }) => {
    await openShot(page, "today-returning", HD);
    for (const size of [HD, QHD, ZOOM67]) {
      await at(page, size);
      const where = `today at ${name(size)}`;
      const mega = await page.$eval(".session-today .session-mega", (el) => parseFloat(getComputedStyle(el).fontSize));
      expect(mega, `${where}: the title`).toBeLessThanOrEqual(98 * HS + 0.5);
      expect(mega, `${where}: the title`).toBeGreaterThanOrEqual(98 * HS - 0.5);
      expect(await page.$eval(".session-today-minutes", (el) => parseFloat(getComputedStyle(el).fontSize)), `${where}: the minutes`).toBe(56);
      const hero = await one(page, ".session-today-hero");
      const plan = await one(page, ".session-today-plan");
      const wide = size.width >= 2400;
      expect(hero.width, `${where}: the hero's width`).toBeCloseTo(wide ? 440 : 420, 0);
      expect(plan.width, `${where}: the plan's width`).toBeCloseTo(wide ? 900 : 860, 0);
      expect(plan.left - hero.right, `${where}: the gap`).toBeCloseTo(wide ? 88 : 72, 0);
      // Every row of the plan in view, none clipped by the list's scroll.
      const list = await one(page, ".session-today-plan .session-plan-list");
      for (const [i, r] of (await rects(page, ".session-today-plan .session-plan-item")).entries()) {
        expect(r.bottom, `${where}: plan row ${i + 1} is inside the list`).toBeLessThanOrEqual(list.bottom + 1);
        expect(r.bottom, `${where}: plan row ${i + 1} is inside the window`).toBeLessThanOrEqual(size.height);
      }
    }
  });

  test("Today on a tall window: the block sits at an offset from the window's height, the same for every plan", async ({ page }) => {
    const tops: Array<{ scene: string; top: number; rows: number }> = [];
    for (const scene of ["today-returning", "today-three-paths", "today-finisher"]) {
      await openShot(page, scene, QHD);
      await settle(page);
      if ((await page.locator(".session-today-hero").count()) === 0) continue;
      const today = await one(page, ".session-today");
      const hero = await one(page, ".session-today-hero");
      const rows = (await rects(page, ".session-today-plan .session-plan-item")).length;
      // (1440 - 94 - 540) / 2 = 403 below the top of Today's box.
      expect(hero.top - today.top, `${scene}: the hero's offset`).toBeCloseTo(403, 0);
      tops.push({ scene, top: hero.top, rows });
    }
    expect(tops.length, "scenes with Today's pair").toBeGreaterThanOrEqual(2);
    expect(new Set(tops.map((t) => t.rows)).size, "plans of different lengths").toBeGreaterThanOrEqual(2);
    for (const t of tops) expect(Math.abs(t.top - tops[0].top), `${t.scene}: the hero did not move with the plan`).toBeLessThanOrEqual(1);
  });

  test("Today in between: 1700x900 and 2000x900 are drawn as beta.24 drew them", async ({ page }) => {
    // beta.24's block for (min-width: 1700px) and (min-height: 860px): hero
    // clamp(340, 22vw, 520), gap clamp(56, 4.5vw, 110), plan clamp(640, 44vw,
    // 1040), the title clamp(88, 10.5vh, 124) x the heading scale.
    await openShot(page, "today-returning", MID);
    for (const size of [MID, WIDE_SHORT]) {
      await at(page, size);
      const where = `today at ${name(size)}`;
      const vw = size.width / 100;
      const hero = await one(page, ".session-today-hero");
      const plan = await one(page, ".session-today-plan");
      expect(hero.width, `${where}: the hero`).toBeCloseTo(Math.min(520, Math.max(340, 22 * vw)), 0);
      expect(plan.width, `${where}: the plan`).toBeCloseTo(Math.min(1040, Math.max(640, 44 * vw)), 0);
      expect(plan.left - hero.right, `${where}: the gap`).toBeCloseTo(Math.min(110, Math.max(56, 4.5 * vw)), 0);
      const mega = await page.$eval(".session-today .session-mega", (el) => parseFloat(getComputedStyle(el).fontSize));
      expect(mega, `${where}: the title`).toBeCloseTo(Math.min(124, Math.max(88, 10.5 * (size.height / 100))) * HS, 0);
    }
  });

  test("Progress: totals beside the title and two columns at D, three at W, one below D or with Ask docked", async ({ page }) => {
    await openShot(page, "progress-week", HD);
    for (const size of [HD, QHD, ZOOM67]) {
      await at(page, size);
      const where = `progress at ${name(size)}`;
      const h1 = await one(page, ".session-progress-page h1");
      const stats = await one(page, ".session-stat-row");
      const paths = await one(page, ".session-prog-paths");
      const runs = await one(page, ".tool-runs");
      const week = await one(page, ".session-progress-page > .companion-card, .session-progress-page > :nth-child(2)");
      expect(stats.top, `${where}: the totals start level with the title`).toBeLessThanOrEqual(h1.bottom);
      expect(stats.left, `${where}: the totals right of the title`).toBeGreaterThanOrEqual(h1.right);
      expect(stats.width, `${where}: three totals of 150-180 px`).toBeGreaterThanOrEqual(3 * 150 + 2 * 12 - 0.5);
      expect(stats.width, `${where}: three totals of 150-180 px`).toBeLessThanOrEqual(3 * 180 + 2 * 12);
      // The title block takes the row's free width: its line does not wrap early.
      const intro = await one(page, '[data-testid="progress-intro"]');
      const lineHeight = await page.$eval('[data-testid="progress-intro"]', (el) => parseFloat(getComputedStyle(el).lineHeight));
      expect(intro.height, `${where}: the line under the title on one line`).toBeLessThan(lineHeight * 1.5);
      const labels = await page.$$eval(".session-stat-row .session-stat-label", (els) => els.map((el) => el.getBoundingClientRect().height / parseFloat(getComputedStyle(el).lineHeight)));
      for (const l of labels) expect(l, `${where}: a total's label on one line`).toBeLessThan(1.5);
      expect(paths.left, `${where}: the Paths beside the week`).toBeGreaterThanOrEqual(week.right);
      expect(paths.top, `${where}: level with it`).toBeCloseTo(week.top, 0);
      if (size.width >= 2400) {
        expect(runs.left, `${where}: the tools' runs a third column`).toBeGreaterThanOrEqual(paths.right);
      } else {
        expect(runs.right, `${where}: the tools' runs under the week`).toBeLessThanOrEqual(paths.left);
        expect(runs.top, `${where}: under the week`).toBeGreaterThanOrEqual(week.bottom);
      }
      const page0 = await one(page, ".session-progress-page");
      expect(page0.width, `${where}: the page's cap`).toBeLessThanOrEqual(2400.5);
    }
    // Below D, and with Ask docked: one column, the totals under the title.
    const oneColumn = async (where: string) => {
      const h1 = await one(page, ".session-progress-page h1");
      const stats = await one(page, ".session-stat-row");
      const paths = await one(page, ".session-prog-paths");
      expect(stats.top, `${where}: the totals under the title`).toBeGreaterThan(h1.bottom);
      expect(Math.abs(paths.left - stats.left), `${where}: one column`).toBeLessThanOrEqual(1);
      expect(paths.top, `${where}: the Paths under the totals`).toBeGreaterThan(stats.bottom);
    };
    for (const size of [WIDE_SHORT, LAPTOP_L, ZOOM125]) {
      await at(page, size);
      await oneColumn(`progress at ${name(size)}`);
    }
    await at(page, QHD);
    await dockAsk(page);
    await oneColumn("progress at 2560x1440 with Ask docked");
  });

  test("a Step at D: the notes open in a 440 px side column, capped at 2304, descriptions whole; two by two from W", async ({ page }) => {
    await openShot(page, "step-detail", HD);
    for (const size of [HD, QHD, ZOOM67]) {
      await at(page, size);
      const where = `step-detail at ${name(size)}`;
      const rows = await rects(page, ".session-exercise");
      expect(rows.length, `${where}: the Exercises`).toBeGreaterThanOrEqual(4);
      expect(firstRow(rows).length, `${where}: Exercises in a row`).toBe(size.width >= 2400 ? 2 : 1);
      if (size.width >= 2400) for (const [i, r] of rows.entries()) expect(r.width, `${where}: Exercise ${i + 1}'s width`).toBeLessThanOrEqual(900.5);
      const side = await one(page, ".session-step-side");
      expect(side.width, `${where}: the side column`).toBeCloseTo(440, 0);
      expect(await page.locator('[data-testid="step-notes"]').count(), `${where}: the notes, once`).toBe(1);
      const notes = page.locator('.session-step-side [data-testid="step-notes"]');
      await expect(notes, `${where}: the notes in the side column`).toHaveCount(1);
      expect(await notes.evaluate((el) => (el as HTMLDetailsElement).open), `${where}: open`).toBe(true);
      const box = await one(page, '[data-testid="step-detail"]');
      expect(box.width, `${where}: the page's cap`).toBeLessThanOrEqual(2304.5);
      const clipped = await page.$$eval(".session-exercise-purpose", (els) =>
        els
          .map((el) => ({ text: el.textContent ?? "", over: el.scrollHeight - el.clientHeight, lines: el.getBoundingClientRect().height / parseFloat(getComputedStyle(el).lineHeight) }))
          .filter((e) => e.over > 1),
      );
      expect(clipped, `${where}: no description cut short`).toEqual([]);
    }
    // Below D: one per row, the notes under them, closed.
    for (const size of [WIDE_SHORT, LAPTOP_L]) {
      await at(page, size);
      const where = `step-detail at ${name(size)}`;
      expect(firstRow(await rects(page, ".session-exercise")).length, `${where}: one per row`).toBe(1);
      await expect(page.locator('.session-step-main [data-testid="step-notes"]'), `${where}: the notes under the Exercises`).toHaveCount(1);
      expect(await page.locator('[data-testid="step-notes"]').count(), `${where}: once`).toBe(1);
    }
  });

  test("Tools: five in a row at D, none wider than 480; three over two on a wide, short window", async ({ page }) => {
    await openShot(page, "tools", HD);
    for (const size of [HD, QHD, ZOOM67]) {
      await at(page, size);
      const where = `tools at ${name(size)}`;
      const cards = await rects(page, ".tools-card");
      expect(cards.length, `${where}: the cards`).toBe(5);
      expect(firstRow(cards).length, `${where}: cards in the first row`).toBe(5);
      for (const [i, c] of cards.entries()) expect(c.width, `${where}: card ${i + 1}'s width`).toBeLessThanOrEqual(480.5);
    }
    for (const size of [WIDE_SHORT, LAPTOP_L]) {
      await at(page, size);
      expect(firstRow(await rects(page, ".tools-card")).length, `tools at ${name(size)}: three over two`).toBe(3);
    }
  });

  test("Paths: more cards in a row at 2560 than at 1280, and the page stops at 2560", async ({ page }) => {
    await openShot(page, "paths", LAPTOP);
    await settle(page);
    const perRow = () =>
      page.$$eval(".session-pathgroup-cards", (groups) =>
        Math.max(
          ...groups.map((g) => {
            const cards = [...g.children].map((c) => c.getBoundingClientRect().top);
            const top = Math.min(...cards);
            return cards.filter((t) => Math.abs(t - top) < 6).length;
          }),
        ),
      );
    const at1280 = await perRow();
    await at(page, QHD);
    expect(await perRow(), "Paths: cards in a row at 2560 against 1280").toBeGreaterThan(at1280);
    await at(page, ZOOM67);
    expect((await one(page, '[data-testid="paths"]')).width, "Paths at 3820: the page's cap").toBeLessThanOrEqual(2560.5);
  });

  /** The neck's slot and the drawn size of the Exercise's dots (`project`, as neck.spec.ts reads them). */
  async function neckNow(page: Page) {
    await expect
      .poll(() => page.evaluate(() => (window as unknown as { __NECK__?: { current: { mode: string; frames: number } | null } }).__NECK__?.current?.mode), { timeout: 30_000 })
      .toBe("3d");
    // The camera lands on the page's own timer after a resize.
    await page.waitForTimeout(1800);
    return page.evaluate(() => {
      const c = (window as unknown as { __NECK__: { current: { getSnapshot(): { notes: Array<{ string: number; fret: number }> }; project(s: number, f: number): { r: number; d?: number } | null } } }).__NECK__.current;
      const slot = document.querySelector(".session-body > .practice-neck")!.getBoundingClientRect();
      // The drawn diameter (`d`, w3-neck's marker scale) where the engine gives
      // it; else a resting dot is drawn 0.94 of its radius (wave3's EXTENT).
      const ds = c.getSnapshot().notes.map((n) => { const p = c.project(n.string, n.fret); return p ? (p.d ?? 2 * p.r * 0.94) : 0; }).filter((d) => d > 0);
      return { slot: slot.height, width: slot.width, dot: ds.length ? Math.max(...ds) : 0 };
    });
  }
  /** The same with the slot's cap taken off: what wave3 drew. */
  async function uncapped(page: Page) {
    const tag = await page.addStyleTag({ content: ".main-window:not(.is-mobile) .session-body > .practice-neck { max-height: none !important; }" });
    await settle(page);
    const m = await neckNow(page);
    await tag.evaluate((el) => el.remove());
    await settle(page);
    return m;
  }

  // Measured on the ready screen: the slot and the camera are the same as in
  // a running Take (fw-shots/w3-scale/proof/measure-1.jsonl), and a Take in
  // the harness ends before the window has been through every size.
  // w3-neck2 (A1): the held slot grows with the window's height, clamp(720, 100vh - 540, 900): 720 at
  // 1920x1080, 900 from 1440 tall (the ready screen's own content may leave it less), so the dots are
  // 76-100 px at 2560 and 3820 (the guitarist's 46-110 range), where 720 drew 64-80.
  test("a Session at D: the neck's slot is held to 720-900 px, its dots 64-100 px at 2560 and 3820, nothing smaller at 1920x1080", async ({ page }) => {
    // The flat neck is the default (w3-neck); these read the 3D camera.
    await optInNeck3d(page);
    await openShot(page, "session-ready", HD);
    for (const size of [{ width: 1920, height: 1080 }, QHD, ZOOM67]) {
      await at(page, size);
      const where = `session-ready at ${name(size)}`;
      const m = await neckNow(page);
      const was = await uncapped(page);
      expect(m.slot, `${where}: the slot's height`).toBeLessThanOrEqual(Math.min(900, Math.max(720, size.height - 540)) + 0.5);
      expect(m.slot, `${where}: no smaller than wave3 drew it`).toBeGreaterThanOrEqual(Math.min(was.slot, 720) - 1);
      expect(m.width, `${where}: the neck still runs the window's width`).toBeGreaterThanOrEqual(size.width - 80);
      if (size.width >= 2400) {
        expect(m.dot, `${where}: a dot's diameter`).toBeGreaterThanOrEqual(64);
        expect(m.dot, `${where}: a dot's diameter`).toBeLessThanOrEqual(100);
      } else {
        expect(m.dot, `${where}: a dot no smaller than wave3's`).toBeGreaterThanOrEqual(was.dot - 1);
      }
      const go = await one(page, '[data-testid="session-transport"]');
      expect(go.bottom, `${where}: the actions are in the window`).toBeLessThanOrEqual(size.height);
    }
  });

  test("a Session below D: 1700x900 and 2000x900 draw the neck as wave3 did", async ({ page }) => {
    // The flat neck is the default (w3-neck); these read the 3D camera.
    await optInNeck3d(page);
    await openShot(page, "session-ready", MID);
    for (const size of [MID, WIDE_SHORT, LAPTOP_L]) {
      await at(page, size);
      const where = `session-ready at ${name(size)}`;
      const m = await neckNow(page);
      const was = await uncapped(page);
      expect(Math.abs(m.slot - was.slot), `${where}: the slot as wave3 (${m.slot} against ${was.slot})`).toBeLessThanOrEqual(1);
      const go = await one(page, '[data-testid="session-transport"]');
      expect(go.bottom, `${where}: the actions are in the window`).toBeLessThanOrEqual(size.height);
    }
  });

  test("a Session: the neck is drawn in its slot at 1440x900 and 2560x1440, not left empty", async ({ page }) => {
    // The flat neck is the default (w3-neck); these read the 3D camera.
    await optInNeck3d(page);
    await openShot(page, "session-ready", LAPTOP_L);
    for (const size of [LAPTOP_L, QHD]) {
      await at(page, size);
      const where = `session-ready at ${name(size)}`;
      await expect
        .poll(() => page.evaluate(() => (window as unknown as { __NECK__?: { current: { mode: string } | null } }).__NECK__?.current?.mode), { timeout: 30_000 })
        .toBe("3d");
      const m = await page.evaluate(() => {
        const c = (window as unknown as { __NECK__: { current: { frames: number; getSnapshot(): { notes: Array<{ string: number; fret: number }> }; project(s: number, f: number): { x: number; y: number; r: number } | null } } }).__NECK__.current;
        const slot = document.querySelector(".session-body > .practice-neck")!.getBoundingClientRect();
        const canvas = [...document.querySelectorAll("canvas")].map((el) => el.getBoundingClientRect()).find((r) => r.width > 0 && r.height > 0);
        const notes = c.getSnapshot().notes.map((n) => c.project(n.string, n.fret)).filter((p): p is { x: number; y: number; r: number } => !!p);
        const inside = notes.filter((p) => p.x >= slot.left && p.x <= slot.right && p.y >= slot.top && p.y <= slot.bottom);
        return { frames: c.frames, slotH: slot.height, canvas: canvas ? { w: canvas.width, h: canvas.height } : null, notes: notes.length, inside: inside.length };
      });
      expect(m.slotH, `${where}: the slot has a height`).toBeGreaterThan(100);
      expect(m.canvas, `${where}: a canvas with a size`).not.toBeNull();
      expect(m.frames, `${where}: frames drawn`).toBeGreaterThan(0);
      expect(m.notes, `${where}: the Exercise's notes on the neck`).toBeGreaterThan(0);
      expect(m.inside, `${where}: drawn inside the slot`).toBe(m.notes);
    }
  });

  test("the zoom's Take guard sees a running Take on the real take screen (uiZoom.ts TAKE_RUNNING)", async ({ page }) => {
    await openShot(page, "session-playing", LAPTOP_L);
    const running = await page.evaluate(async () => {
      const mod = await import("/src/settings/uiZoom.ts");
      return mod.takeRunning();
    });
    expect(running, "session-playing: the guard's selector matches the take screen; if not, SessionView renamed it").toBe(true);
    await openShot(page, "session-ready", LAPTOP_L);
    expect(await page.evaluate(async () => (await import("/src/settings/uiZoom.ts")).takeRunning()), "session-ready: no Take running").toBe(false);
  });

  const SCREENS = ["today-returning", "paths", "progress-week", "tools", "step-detail", "settings-update", "session-ready", "songs", "metronome"];
  for (const scene of SCREENS) {
    test(`no sideways scroll: ${scene} at every size`, async ({ page }) => {
      await openShot(page, scene, LAPTOP);
      for (const size of ALL) {
        await at(page, size);
        await noSidewaysScroll(page, `${scene} at ${name(size)}`);
        const inner = await page.$eval(".main-content", (el) => el.scrollWidth - el.clientWidth);
        expect(inner, `${scene} at ${name(size)}: the page scrolls ${inner}px sideways`).toBeLessThanOrEqual(1);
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
    // Re-baselined by w3-attempt (design v3 item 6, card #188): the ready band holds the coach's note
    // beside the cluster, so the ready neck is the Take's box (was 250 and 309).
    for (const [size, h] of [[LAPTOP, 393], [LAPTOP_L, 525]] as const) {
      await at(page, size);
      const neck = await one(page, ".session-body > .practice-neck");
      near(neck.left, 27, `session ${size.width} neck left`);
      near(neck.width, size.width - 54, `session ${size.width} neck width`);
      near(neck.height, h, `session ${size.width} neck height`);
    }
  });
});
