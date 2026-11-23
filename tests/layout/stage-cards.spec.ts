import { test, expect, type Page } from "@playwright/test";
import { openShot, notHitTestable, settleAnimations } from "./fits";

/**
 * The stage beside the tools' coach's cards (finding 38, leg f38).
 *
 * The run's note and, after Listen goes off, the session's end card sit
 * between the stage and the transport and take their height from the stage.
 * The stage scrolls (transitions.css), but with its scrollbar hidden, so at
 * 1280 x 960 the Metronome's subdivision buttons were cut to their top few
 * pixels under the card with nothing on the screen to say the rest was there.
 *
 * With a card showing, every control in the stage is either whole inside it,
 * or the stage scrolls to it AND draws its scrollbar; and no control the stage
 * lets show lies under the coach. Controls inside a scroller of their own (the
 * setlist's list, the drill's climb) are that scroller's business.
 *
 * Its own file because headless Chromium hides every scrollbar by default
 * (`--hide-scrollbars`), which is the one thing this has to see, and a launch
 * option can only be changed for a whole file. Pictures go to
 * `$YAMES_TOOL_SHOTS/stage-cards-<scene>-<size>-<note|end>.png` when it is set.
 */
test.use({
  launchOptions: {
    args: ["--use-fake-device-for-media-stream", "--use-fake-ui-for-media-stream"],
    ignoreDefaultArgs: ["--hide-scrollbars"],
  },
});

const SHOTS = process.env.YAMES_TOOL_SHOTS;
const LISTEN = '[data-testid="transport-listen"]';
const COACH = '[data-testid="tool-coach"]';

type Size = { width: number; height: number };
// The tool-coach suite's four sizes, and the window of the end-to-end run.
const SIZES: Size[] = [
  { width: 1440, height: 900 },
  { width: 1024, height: 700 },
  { width: 800, height: 900 },
  { width: 620, height: 780 },
  { width: 1280, height: 960 },
];

async function shot(page: Page, name: string) {
  if (SHOTS) await page.screenshot({ path: `${SHOTS}/${name}.png` });
}

/** Pause the page's clock where it is now (it has been running at wall speed since `install`). */
async function pauseClock(page: Page) {
  const now = await page.evaluate(() => Date.now());
  await page.clock.pauseAt(now + 1000);
}

async function bottomOf(page: Page, sel: string): Promise<number> {
  const b = await page.evaluate((s) => document.querySelector(s)?.getBoundingClientRect().bottom ?? null, sel);
  expect(b, `nothing matched ${sel}`).not.toBeNull();
  return b!;
}

async function topOf(page: Page, sel: string): Promise<number> {
  const t = await page.evaluate((s) => document.querySelector(s)?.getBoundingClientRect().top ?? null, sel);
  expect(t, `nothing matched ${sel}`).not.toBeNull();
  return t!;
}

async function stageBesideCards(page: Page, where: string) {
  const out = await page.evaluate(() => {
    const stage = document.querySelector<HTMLElement>(".main-content > .view-transition-wrapper");
    const coach = document.querySelector<HTMLElement>('[data-testid="tool-coach"]');
    if (!stage || !coach) return null;
    const cs = getComputedStyle(stage);
    const s = stage.getBoundingClientRect();
    // The stage's visible area: its border box, less its borders.
    const top = s.top + stage.clientTop;
    const bottom = top + stage.clientHeight;
    const c = coach.getBoundingClientRect();
    const scrolls = cs.overflowY === "auto" || cs.overflowY === "scroll";
    const maxScroll = stage.scrollHeight - stage.clientHeight;
    // Asked for, and drawn: a drawn scrollbar takes a lane out of the width.
    const lane = stage.offsetWidth - stage.clientWidth - 2 * stage.clientLeft;
    const shown = cs.getPropertyValue("scrollbar-width") !== "none" && lane > 0;
    const ownScroller = (e: HTMLElement) => {
      for (let p = e.parentElement; p && p !== stage; p = p.parentElement) {
        const ps = getComputedStyle(p);
        if (ps.overflowY !== "visible" || ps.overflowX !== "visible") return true;
      }
      return false;
    };
    const covered: string[] = [];
    const unreachable: string[] = [];
    for (const e of stage.querySelectorAll<HTMLElement>("button, input, select, a[href], [role='switch'], [role='slider']")) {
      const r = e.getBoundingClientRect();
      if (r.width < 3 || r.height < 3 || getComputedStyle(e).visibility === "hidden" || ownScroller(e)) continue;
      const name = `${e.tagName.toLowerCase()}.${String(e.getAttribute("class") ?? "").split(" ")[0]} "${(e.getAttribute("aria-label") || e.textContent || "").trim().slice(0, 24)}"`;
      // What of it the stage lets show: all of it, if the stage does not clip.
      const clips = cs.overflowY !== "visible";
      const showTop = clips ? Math.max(r.top, top) : r.top;
      const showBottom = clips ? Math.min(r.bottom, bottom) : r.bottom;
      if (showBottom > showTop + 0.5 && showTop < c.bottom - 0.5 && showBottom > c.top + 0.5 && r.left < c.right && r.right > c.left) {
        covered.push(name);
      }
      if (r.top >= top - 1 && r.bottom <= bottom + 1) continue;
      // How far the stage would have to move to show all of it.
      const need = r.bottom > bottom ? stage.scrollTop + (r.bottom - bottom) : stage.scrollTop - (top - r.top);
      const reach = scrolls && shown && r.height <= stage.clientHeight + 1 && need >= -1 && need <= maxScroll + 1;
      if (!reach) {
        unreachable.push(
          `${name} (top ${Math.round(r.top)}, bottom ${Math.round(r.bottom)}; stage ${Math.round(top)}..${Math.round(bottom)}, scrolls ${scrolls}, scrollbar ${cs.getPropertyValue("scrollbar-width")} ${lane}px, room ${maxScroll})`,
        );
      }
    }
    return { covered, unreachable };
  });
  expect(out, `${where}: the stage and the coach`).not.toBeNull();
  expect(out!.covered, `${where}: a control under the coach's cards`).toEqual([]);
  expect(out!.unreachable, `${where}: a control cut off with no visible way to it`).toEqual([]);
  expect(await bottomOf(page, COACH), `${where}: the cards above the transport`).toBeLessThanOrEqual(
    (await topOf(page, ".transport")) + 1,
  );
  expect(await notHitTestable(page, `${LISTEN}, .transport-play`), where).toEqual([]);
}

// The Drill and the Jam share the stage and its rule, but in this harness
// their Play never showed as playing (run coach-f38-before), so no run's note
// can be reached there: the Metronome and a loaded Setlist carry it.
for (const scene of ["metronome", "setlist-jam"] as const) {
  for (const size of SIZES) {
    test(`stage-cards: ${scene} at ${size.width}x${size.height}, the run's note, then the end card`, async ({ page }) => {
      test.slow();
      await page.clock.install();
      await openShot(page, scene, size, "ember", { coachReport: "1" });
      // No card yet: the stage draws no scrollbar, as before.
      const before = await page.evaluate(() => {
        const s = document.querySelector<HTMLElement>(".main-content > .view-transition-wrapper");
        return s ? s.offsetWidth - s.clientWidth - 2 * s.clientLeft : null;
      });
      expect(before, `${scene} ${size.width}x${size.height}: a scrollbar with no card`).toBe(0);

      await page.locator(LISTEN).click();
      await expect(page.locator(LISTEN)).toHaveAttribute("aria-checked", "true");
      await page.locator(".transport-play").click();
      await expect(page.locator(".transport-play.playing")).toBeVisible();
      await pauseClock(page);
      for (let i = 0; i < 12; i++) {
        await page.clock.runFor(1000);
        await page.waitForTimeout(40);
      }
      await page.locator(".transport-play").click();
      await expect(page.locator(".transport-play.playing")).toHaveCount(0);
      await page.clock.resume();
      await expect(page.locator('[data-testid="tool-coach-note"]')).toBeVisible({ timeout: 15_000 });
      await settleAnimations(page);
      await shot(page, `stage-cards-${scene}-${size.width}x${size.height}-note`);
      await stageBesideCards(page, `${scene} ${size.width}x${size.height}, the note`);

      await page.locator(LISTEN).click();
      await expect(page.locator(LISTEN)).toHaveAttribute("aria-checked", "false");
      await expect(page.locator('[data-testid="tool-coach-runs"]')).toBeVisible({ timeout: 15_000 });
      await settleAnimations(page);
      await shot(page, `stage-cards-${scene}-${size.width}x${size.height}-end`);
      await stageBesideCards(page, `${scene} ${size.width}x${size.height}, the end card`);
    });
  }
}
