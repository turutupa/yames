import { test, expect, type Page } from "@playwright/test";
import { MOBILE_URL, openShot } from "./fits";

/**
 * w3-attempt: one transport cluster, `[Next / Restart] [− 80 BPM +] [PLAY]`, the
 * same three rects in every state at a given window size (fw-shots/w3-attempt/
 * mocks/SPEC.md "Measured rects"; design v3). The owner's report was that the
 * main button moved between ready, playing and the result; this measures it.
 *
 * For each size: the play slot, the second slot and the stepper of every scene
 * below (in the Neck, Runway and Tab views where the scene has a picture) are
 * the first scene's to 1 px, within 2 px of the mock's, and fully on screen with
 * nothing scrolled (the 360x640 blocker). Nothing of the cluster lies over the
 * stage, opening "What should I try?" on a result moves nothing, the note line
 * and the caption are 16 px or more, and a phone Take shows exactly one BPM.
 */
type Box = { x: number; y: number; width: number; height: number };
type Rects = { play: Box; second: Box; stepper: Box };

/** The mock's rects (SPEC.md, rects.json). The app's window frame is 1 px: hence ±2. */
const SIZES: Array<{ width: number; height: number; phone: boolean; mock: Rects }> = [
  { width: 1280, height: 720, phone: false, mock: { play: b(914, 604, 340, 66), second: b(466, 615, 220, 44), stepper: b(718, 615, 180, 44) } },
  { width: 1440, height: 900, phone: false, mock: { play: b(1074, 784, 340, 66), second: b(626, 795, 220, 44), stepper: b(878, 795, 180, 44) } },
  { width: 2560, height: 1440, phone: false, mock: { play: b(2194, 1324, 340, 66), second: b(1746, 1335, 220, 44), stepper: b(1998, 1335, 180, 44) } },
  { width: 412, height: 915, phone: true, mock: { play: b(16, 843, 380, 60), second: b(16, 791, 192, 44), stepper: b(232, 791, 164, 44) } },
  { width: 360, height: 640, phone: true, mock: { play: b(16, 568, 328, 60), second: b(16, 516, 154, 44), stepper: b(194, 516, 150, 44) } },
];

function b(x: number, y: number, width: number, height: number): Box {
  return { x, y, width, height };
}

/** Scenes with a picture of the Take: measured in each view. */
const VIEWED = ["ready", "playing", "practice-try", "scoring", "loop"];
/** The rest: one view (results draw their own neck; timed steps their own picture). */
const PLAIN = [
  "ready-floor",
  "ready-remembered",
  "three-tries",
  "result-below",
  "result-up",
  "result-passed",
  "nocatch",
  "ungraded",
  "timed-ready",
  "timed-running",
  "timed-paused",
];

async function open(page: Page, scene: string, size: { width: number; height: number; phone: boolean }, view: string | null) {
  if (!size.phone) {
    await openShot(page, `w3a-${scene}`, size, "ember", view ? { view } : {});
    return;
  }
  // The phone build, at the phone's size from the start (the mobile shell has no rail to build wide).
  await page.setViewportSize(size);
  await page.goto(`${MOBILE_URL}/shots.html?shot=w3a-${scene}&theme=ember&window=main&lng=en${view ? `&view=${view}` : ""}`);
  await page.waitForFunction(() => window.__SHOT_READY__ === true || typeof window.__SHOT_ERROR__ === "string", undefined, { timeout: 0 });
  expect(await page.evaluate(() => window.__SHOT_ERROR__), `w3a-${scene} built`).toBeUndefined();
}

/**
 * Every entrance finished (the view's own transition into the Session scales
 * the page for a moment): a measurement sees where things rest. Infinite ones
 * (the scoring spinner, a pulse) cannot finish and do not move anything.
 */
async function settle(page: Page) {
  await page.evaluate(async () => {
    for (const a of document.getAnimations()) {
      const iterations = a.effect?.getTiming().iterations;
      if (iterations === Infinity) continue;
      try {
        a.finish();
      } catch {
        // Not finishable: left as it is.
      }
    }
    await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));
  });
}

async function measure(page: Page) {
  await settle(page);
  return page.evaluate(() => {
    const box = (id: string) => {
      const r = document.querySelector(`[data-testid="${id}"]`)!.getBoundingClientRect();
      return { x: r.x, y: r.y, width: r.width, height: r.height };
    };
    const scroller = document.scrollingElement!;
    const stage = [...document.querySelectorAll<HTMLElement>(
      ".session-body > .practice-neck, .session-body > .practice-tab:not([data-compact]), .session-body > .session-slot, .runway, .session-between .session-slot",
    )]
      .map((el) => el.getBoundingClientRect())
      .filter((r) => r.width > 0 && r.height > 0)
      .map((r) => ({ x: r.x, y: r.y, width: r.width, height: r.height }));
    const cluster = document.querySelector('[data-testid="session-transport"]')!;
    const parts = [...cluster.querySelectorAll<HTMLElement>(".session-transport-row > *, .session-transport-note:not([data-empty]), .session-transport-caption:not([data-empty])")]
      .filter((el) => el.offsetParent !== null)
      .map((el) => el.getBoundingClientRect())
      .map((r) => ({ x: r.x, y: r.y, width: r.width, height: r.height }));
    const font = (id: string) => {
      const el = document.querySelector<HTMLElement>(`[data-testid="${id}"]`);
      return el && el.offsetParent !== null && el.textContent ? parseFloat(getComputedStyle(el).fontSize) : null;
    };
    return {
      rects: { play: box("session-play-slot"), second: box("session-second"), stepper: box("session-tempo-stepper") },
      scrollTop: scroller.scrollTop,
      vw: innerWidth,
      vh: innerHeight,
      stage,
      parts,
      noteFont: font("session-transport-note"),
      captionFont: font("session-tempo-caption"),
    };
  });
}

function same(a: Box, b: Box, tol: number) {
  return Math.abs(a.x - b.x) <= tol && Math.abs(a.y - b.y) <= tol && Math.abs(a.width - b.width) <= tol && Math.abs(a.height - b.height) <= tol;
}

function overlaps(a: Box, b: Box) {
  return a.x < b.x + b.width - 1 && b.x < a.x + a.width - 1 && a.y < b.y + b.height - 1 && b.y < a.y + a.height - 1;
}

for (const size of SIZES) {
  test.describe(`the cluster at ${size.width}x${size.height}`, () => {
    const views = size.phone ? ["tab", "neck", "runway"] : ["runway", "neck", "tab"];
    const runs: Array<[string, string | null]> = [
      ...VIEWED.flatMap((scene) => views.map((view): [string, string | null] => [scene, view])),
      ...PLAIN.map((scene): [string, string | null] => [scene, null]),
    ];
    for (const [scene, view] of runs) {
      test(`${scene}${view ? ` (${view})` : ""}: the same rects, on screen, off the stage`, async ({ page }) => {
        test.slow();
        await open(page, scene, size, view);
        const m = await measure(page);
        const where = `${scene}${view ? `/${view}` : ""} at ${size.width}x${size.height}`;
        for (const part of ["play", "second", "stepper"] as const) {
          const got = m.rects[part];
          expect(same(got, size.mock[part], 2), `${where}: ${part} ${JSON.stringify(got)} against the mock's ${JSON.stringify(size.mock[part])}`).toBe(true);
          // Fully on screen, with nothing scrolled to get there.
          expect(got.x, `${where}: ${part} left`).toBeGreaterThanOrEqual(0);
          expect(got.y, `${where}: ${part} top`).toBeGreaterThanOrEqual(0);
          expect(got.x + got.width, `${where}: ${part} right`).toBeLessThanOrEqual(m.vw + 0.5);
          expect(got.y + got.height, `${where}: ${part} bottom`).toBeLessThanOrEqual(m.vh + 0.5);
        }
        expect(m.scrollTop, `${where}: nothing scrolled`).toBe(0);
        // On a phone the ready and result pages scroll under the fixed block by design; the
        // stage must clear it while a Take, the scoring or a loop holds the page to the screen.
        const held = !size.phone || ["playing", "scoring", "loop"].includes(scene);
        for (const stage of held ? m.stage : []) {
          for (const part of m.parts) {
            expect(overlaps(part, stage), `${where}: a part of the cluster ${JSON.stringify(part)} over the stage ${JSON.stringify(stage)}`).toBe(false);
          }
        }
        if (m.noteFont !== null) expect(m.noteFont, `${where}: the note line's size`).toBeGreaterThanOrEqual(16);
        if (m.captionFont !== null) expect(m.captionFont, `${where}: the caption's size`).toBeGreaterThanOrEqual(16);
      });
    }

    if (!size.phone) {
      test("opening What should I try? on a result moves nothing", async ({ page }) => {
        test.slow();
        await open(page, "result-below", size, null);
        const before = (await measure(page)).rects;
        const chip = page.locator('[data-testid="session-between"] [data-testid="coach-try"]').first();
        await expect(chip).toBeVisible();
        await chip.click();
        await page.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))));
        const after = (await measure(page)).rects;
        for (const part of ["play", "second", "stepper"] as const) {
          expect(same(after[part], before[part], 1), `${part}: ${JSON.stringify(before[part])} → ${JSON.stringify(after[part])}`).toBe(true);
        }
      });
    }

    if (size.phone) {
      for (const view of ["tab", "neck", "runway"]) {
        test(`a phone Take shows exactly one BPM (${view})`, async ({ page }) => {
          test.slow();
          await open(page, "playing", size, view);
          const shown = await page.evaluate(() => {
            const out: string[] = [];
            const walker = document.createTreeWalker(document.querySelector(".session-page")!, NodeFilter.SHOW_TEXT);
            for (let n = walker.nextNode(); n; n = walker.nextNode()) {
              if (!/\bBPM\b/.test(n.textContent ?? "")) continue;
              const el = n.parentElement!;
              const r = el.getBoundingClientRect();
              if (r.width === 0 || r.height === 0 || !el.checkVisibility({ visibilityProperty: true, opacityProperty: true })) continue;
              if (r.bottom <= 0 || r.top >= innerHeight) continue;
              out.push(el.closest("[data-testid]")?.getAttribute("data-testid") ?? el.className);
            }
            return out;
          });
          expect(shown, "the BPMs visible on a phone Take").toHaveLength(1);
          expect(shown[0]).toBe("session-tempo-stepper");
        });
      }
    }
  });
}
