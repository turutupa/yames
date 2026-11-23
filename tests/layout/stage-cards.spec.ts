import { test, expect, type Page } from "@playwright/test";
import { openShot, settleAnimations } from "./fits";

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
// The shell's transport, not some other element of the same class in a stage.
const BAR = ".main-content > .transport";

type Size = { width: number; height: number };
// The tool-coach suite's four sizes, and the window of the end-to-end run.
const SIZES: Size[] = [
  { width: 1440, height: 900 },
  { width: 1024, height: 700 },
  { width: 800, height: 900 },
  { width: 620, height: 780 },
  { width: 1280, height: 960 },
  // The window's minimum (tauri.conf.json), where the note is tallest.
  { width: 480, height: 780 },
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

async function stageBesideCards(page: Page, where: string, barTop: number) {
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
    const scroller = (e: HTMLElement) => {
      const es = getComputedStyle(e);
      return ["auto", "scroll"].includes(es.overflowY) || ["auto", "scroll"].includes(es.overflowX);
    };
    // A control inside a scroller of its own is that scroller's business; the
    // scroller itself is still held to "never under the cards".
    const ownScroller = (e: HTMLElement) => {
      for (let p = e.parentElement; p && p !== stage; p = p.parentElement) if (scroller(p)) return true;
      return false;
    };
    const clips = cs.overflowY !== "visible";
    const label = (e: HTMLElement) =>
      `${e.tagName.toLowerCase()}.${String(e.getAttribute("class") ?? "").split(" ")[0]} "${(e.getAttribute("aria-label") || e.textContent || "").trim().slice(0, 24)}"`;
    /** Whether what the stage lets show of `r` lies under the coach. */
    const underCoach = (r: DOMRect) => {
      const showTop = clips ? Math.max(r.top, top) : r.top;
      const showBottom = clips ? Math.min(r.bottom, bottom) : r.bottom;
      return showBottom > showTop + 0.5 && showTop < c.bottom - 0.5 && showBottom > c.top + 0.5 && r.left < c.right && r.right > c.left;
    };
    const covered: string[] = [];
    const unreachable: string[] = [];
    for (const e of stage.querySelectorAll<HTMLElement>("*")) {
      if (!scroller(e) || ownScroller(e)) continue;
      const r = e.getBoundingClientRect();
      if (r.width >= 3 && r.height >= 3 && underCoach(r)) covered.push(`scroller ${label(e)}`);
    }
    for (const e of stage.querySelectorAll<HTMLElement>("button, input, select, a[href], [role='switch'], [role='slider']")) {
      const r = e.getBoundingClientRect();
      if (r.width < 3 || r.height < 3 || getComputedStyle(e).visibility === "hidden" || ownScroller(e)) continue;
      const name = label(e);
      if (underCoach(r)) covered.push(name);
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
    // The coach's own content: no child of it runs into the next, and none of
    // its buttons starts above the coach's scroll origin (unreachable there).
    const origin = c.top + coach.clientTop - coach.scrollTop;
    const kids = [...coach.children] as HTMLElement[];
    for (let i = 0; i + 1 < kids.length; i++) {
      const a = kids[i].getBoundingClientRect();
      const b = kids[i + 1].getBoundingClientRect();
      if (a.bottom > b.top + 0.5) covered.push(`coach ${label(kids[i])} runs into ${label(kids[i + 1])}`);
    }
    for (const k of kids) {
      const kr = k.getBoundingClientRect();
      for (const e of k.querySelectorAll<HTMLElement>("button")) {
        const r = e.getBoundingClientRect();
        if (r.width < 3 || r.height < 3) continue;
        if (r.top < origin - 0.5) unreachable.push(`coach ${label(e)} above the coach's origin`);
        if (r.top < kr.top - 0.5 || r.bottom > kr.bottom + 0.5) covered.push(`coach ${label(e)} outside its row`);
      }
    }
    return { covered, unreachable };
  });
  expect(out, `${where}: the stage and the coach`).not.toBeNull();
  expect(out!.covered, `${where}: a control under the coach's cards`).toEqual([]);
  expect(out!.unreachable, `${where}: a control cut off with no visible way to it`).toEqual([]);
  expect(await bottomOf(page, COACH), `${where}: the cards above the transport`).toBeLessThanOrEqual(
    (await topOf(page, BAR)) + 1,
  );
  // The transport where it was before any card.
  const barNow = await topOf(page, BAR);
  expect(Math.abs(barNow - barTop), `${where}: the transport moved from ${barTop} to ${barNow}`).toBeLessThanOrEqual(1);
  // Play and Listen take a press where they are drawn. Not `notHitTestable`:
  // it scrolls each control into view first, and `.main-content` (overflow
  // hidden) can be scrolled that way, which moves everything after it.
  const hidden = await page.evaluate((sel) => {
    const out: string[] = [];
    for (const el of document.querySelectorAll<HTMLElement>(sel)) {
      const r = el.getBoundingClientRect();
      if (r.width === 0 || r.height === 0) continue;
      const top = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2);
      if (!top || !(top === el || el.contains(top))) out.push(`"${(el.textContent ?? "").trim().slice(0, 30)}"`);
    }
    return out;
  }, `${LISTEN}, .transport-play`);
  expect(hidden, `${where}: Play or Listen under something`).toEqual([]);
}

// The Drill and the Jam share the stage and its rule, but in this harness
// their Play never showed as playing (run coach-f38-before), so no run's note
// can be reached there: the Metronome and a loaded Setlist carry it.
// Each with the plain note, and with the tallest note a run gets: a measured
// finding leading, the report's own sentence under it.
const NOTES = [
  { tag: "", extra: {} },
  { tag: "-finding", extra: { toolFinding: "subdivisionWeak" } },
] as const;
for (const scene of ["metronome", "setlist-jam"] as const) {
  for (const size of SIZES) for (const { tag, extra } of NOTES) {
    test(`stage-cards${tag}: ${scene} at ${size.width}x${size.height}, the run's note, then the end card`, async ({ page }) => {
      test.slow();
      await page.clock.install();
      await openShot(page, scene, size, "ember", { coachReport: "1", ...extra });
      // No card yet: the stage draws no scrollbar, as before.
      const before = await page.evaluate(() => {
        const s = document.querySelector<HTMLElement>(".main-content > .view-transition-wrapper");
        return s ? s.offsetWidth - s.clientWidth - 2 * s.clientLeft : null;
      });
      expect(before, `${scene} ${size.width}x${size.height}: a scrollbar with no card`).toBe(0);

      await page.locator(LISTEN).click();
      await expect(page.locator(LISTEN)).toHaveAttribute("aria-checked", "true");
      // Where the transport sits with Listen on and no card (the scene has
      // settled by now; straight after it opens a Setlist was still loading).
      await settleAnimations(page);
      const barTop = await topOf(page, BAR);
      await shot(page, `stage-cards${tag}-${scene}-${size.width}x${size.height}-start`);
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
      await shot(page, `stage-cards${tag}-${scene}-${size.width}x${size.height}-note`);
      await stageBesideCards(page, `${scene}${tag} ${size.width}x${size.height}, the note`, barTop);

      await page.locator(LISTEN).click();
      await expect(page.locator(LISTEN)).toHaveAttribute("aria-checked", "false");
      await expect(page.locator('[data-testid="tool-coach-runs"]')).toBeVisible({ timeout: 15_000 });
      await settleAnimations(page);
      await shot(page, `stage-cards${tag}-${scene}-${size.width}x${size.height}-end`);
      await stageBesideCards(page, `${scene}${tag} ${size.width}x${size.height}, the end card`, barTop);
    });
  }
}
