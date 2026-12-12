import { test, expect, type Page } from "@playwright/test";
import { openShot, settleAnimations, IN_ENGLISH } from "./fits";

/*
 * The 12-bar chart on a big screen (w3-sizes I.2, user review F16): on a
 * 32-inch monitor the chord names were 11.5 px in 84x34 cells, the smallest
 * thing on the page, with half the window empty. The chart now takes the
 * spare width, and the chord name is sized by its own cell.
 *
 * I2-M4: nothing is newly cut, at 1440x900 and 2560x1440, with 12, 16, 24
 *        and 32 bars and the longest name the harmony spells ("C#m7b5").
 * I2-M1: with the chord sheet docked beside the stage (always the case at
 *        2560), nothing on the stage runs under the sheet.
 */
test.skip(!IN_ENGLISH, "the form is picked by its English name in the setup sheet");
test.slow();

const SIZES = [
  { name: "laptop", width: 1440, height: 900 },
  { name: "32-inch", width: 2560, height: 1440 },
];

/** Pick the form in the setup sheet the way a person does, then put the sheet away. */
async function pickForm(page: Page, bars: number) {
  const group = page.locator('.jam-sheet section[data-player="form"]');
  await group.scrollIntoViewIfNeeded();
  if (bars !== 12) {
    const shape = group.locator(".jam-dropdown").first();
    await shape.click();
    const name = bars === 16 ? "16-bar" : bars === 32 ? "AABA · 32" : "Your own";
    await page.locator(".jam-dropdown-menu .jam-dropdown-item", { hasText: name }).first().click();
    if (bars === 24) {
      const value = group.locator(".beat-stepper-value");
      const more = group.getByRole("button", { name: "More bars" });
      for (let i = 0; i < 40 && Number(await value.textContent()) < 24; i++) await more.click();
      await expect(value).toHaveText("24");
    }
  }
  await page.locator(".jam-sheet .jam-sheet-done").click();
  await expect(page.locator(".jam-sheet")).toHaveCount(0);
  await expect(page.locator(".jam-timeline-cell")).toHaveCount(bars);
}

/** The cheat sheet remembers being maximized; docked beside the stage is the case asked about. */
async function dockCheatSheet(page: Page) {
  const grow = page.locator('.jam-sheet-grow[aria-pressed="true"]');
  if (await grow.count()) await grow.click();
  await expect(page.locator(".jam-sheet[data-maximized]")).toHaveCount(0);
}

/** Every chord name as the longest the harmony spells, and how each sits in its cell. */
async function measureChords(page: Page) {
  return page.evaluate(() =>
    [...document.querySelectorAll<HTMLElement>(".jam-timeline-cell")].map((cell) => {
      const chord = cell.querySelector<HTMLElement>(".jam-timeline-chord");
      if (chord) chord.textContent = "C#m7b5";
      const c = cell.getBoundingClientRect();
      const r = chord?.getBoundingClientRect();
      return {
        bar: cell.querySelector(".jam-timeline-number")?.textContent ?? "?",
        chord: !!chord,
        cellHeight: Math.round(c.height),
        cellWidth: Math.round(c.width),
        size: chord ? parseFloat(getComputedStyle(chord).fontSize) : 0,
        cut: !!r && (r.left < c.left - 0.5 || r.right > c.right + 0.5),
        overflow: cell.scrollWidth > cell.clientWidth + 0.5,
      };
    }),
  );
}

for (const size of SIZES) {
  for (const bars of [12, 16, 24, 32]) {
    test(`${bars} bars at ${size.name}: no chord name newly cut (I2-M4)`, async ({ page }) => {
      await openShot(page, "jam-setup", { width: 1440, height: size.height });
      await pickForm(page, bars);
      if (size.width !== 1440) {
        await page.setViewportSize(size);
        await page.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))));
      }
      await settleAnimations(page);
      const cells = await measureChords(page);
      expect(cells.length).toBe(bars);
      expect(cells.every((c) => c.chord), "the chart shows no chord names").toBe(true);
      for (const c of cells) {
        // Thirty-two bars at 1440 keep today's 11.5 px floor and clip as today.
        if (c.size <= 11.5) continue;
        expect(c.cut || c.overflow, `bar ${c.bar}: C#m7b5 at ${c.size}px is cut in a ${c.cellWidth}px cell`).toBe(false);
      }
      if (size.width === 2560 && bars === 12) {
        for (const c of cells) {
          expect(c.size, `bar ${c.bar}: the chord name`).toBeGreaterThanOrEqual(24);
          expect(c.cellHeight, `bar ${c.bar}: the cell`).toBe(72);
        }
      }
      if (size.width === 1440 && bars === 12) {
        for (const c of cells) {
          // 20cqi of the cell's content box: about 15.8 px here (the mock's 16.5
          // left out the cell's border and the stage's scrollbar), from 11.5.
          expect(c.size, `bar ${c.bar}: the chord name at 1440`).toBeGreaterThanOrEqual(15.5);
          expect(c.cellHeight, `bar ${c.bar}: the cell at 1440`).toBe(44);
        }
      }
    });
  }
}

test("2560 with the cheat sheet docked: nothing on the stage runs under it (I2-M1)", async ({ page }) => {
  await openShot(page, "jam-chords", { width: 2560, height: 1440 });
  await dockCheatSheet(page);
  await settleAnimations(page);
  await expect(page.locator('.jam-sheet[data-layout="push"]')).toHaveCount(1);
  const m = await page.evaluate(() => {
    const sheet = document.querySelector(".jam-sheet")!.getBoundingClientRect();
    const under = [...document.querySelectorAll<HTMLElement>(".jam-view *")]
      .map((el) => ({ el, r: el.getBoundingClientRect() }))
      .filter(({ r }) => r.width > 0 && r.height > 0 && r.right > sheet.left + 0.5)
      .map(({ el, r }) => `${el.className || el.tagName} right ${Math.round(r.right)}`);
    const chord = document.querySelector<HTMLElement>(".jam-timeline-chord");
    const stage = document.querySelector(".jam-view")!.getBoundingClientRect();
    return {
      sheetLeft: Math.round(sheet.left),
      stageWidth: Math.round(stage.width),
      under: under.slice(0, 8),
      chord: chord ? parseFloat(getComputedStyle(chord).fontSize) : 0,
    };
  });
  expect(m.under, `the sheet starts at ${m.sheetLeft}`).toEqual([]);
  // The stage keeps its width beside the sheet, and the chart still reads.
  // (1500 was written without a run: the leg's own tip measures 1490, the
  // stage's cap with the sheet docked; w3-int.)
  expect(m.stageWidth).toBeGreaterThanOrEqual(1480);
  expect(m.chord).toBeGreaterThanOrEqual(24);
});

/* The after pictures for the side-by-side with the mocks (w3-sizes/after/),
   only when asked for: `W3_SIZES_SHOTS=<dir>`. */
const SHOTS = process.env.W3_SIZES_SHOTS;
test.describe("after pictures", () => {
  test.skip(!SHOTS, "W3_SIZES_SHOTS is not set");
  for (const [scene, name, size] of [
    ["jam", "i2-jam-playing-2560-ember", { width: 2560, height: 1440 }],
    ["jam", "i2-jam-playing-1440-ember", { width: 1440, height: 900 }],
    ["jam-chords", "i2-jam-sheet-2560-ember", { width: 2560, height: 1440 }],
  ] as const) {
    test(name, async ({ page }) => {
      await openShot(page, scene, size);
      if (scene === "jam-chords") await dockCheatSheet(page);
      await settleAnimations(page);
      await page.screenshot({ path: `${SHOTS}/${name}.png` });
    });
  }
});
