// A click on the tab lands where it was clicked (W36 item 1).
//
// The owner, 2026-09-21: *"when i click on a part of the tab that is not on
// the first row … it's scrolling to the wrong location, maybe because i change
// the zoom level"*.
//
// It was not the zoom. `TabStage`'s follow-scroll measured alphaTab's own
// `.at-cursor-bar`, and alphaTab moves that element TWO animation frames after
// `api.tickPosition` is written (`playerPositionChanged` → `beginInvoke` →
// `_cursorUpdateBeat` → `beginInvoke` → `placeBarCursor`). A React effect runs
// in the same commit as the write, so the rule always read the PREVIOUS
// position. Measured here before the fix, on the 120-bar fixture at 2000×1124:
//
//   printed bar 60  — page at 1035, bar at y=1235, clicked → scrolled to 0
//   printed bar 118 — page at 1804, bar at y=2398, clicked → scrolled to 1175
//
// Both landed on the bar clicked *before* them. Changing the zoom made it
// worse rather than caused it: a re-engrave builds a new `AlphaTabApi` whose
// cursor has not been placed at all, so the next scroll went to the top.
//
// The suspects the brief named and this run rules out: alphaTab's
// `BoundsLookup.finish(scale)` multiplies every rectangle by
// `display.scale`, so the lookup is in final CSS pixels and the hit test is
// right at 0.8 and 1.4 — which is what `lands on the bar it was given` asks at
// each zoom.
import { test, expect } from "@playwright/test";
import * as fs from "fs";
import * as path from "path";
import { openShot } from "./fits";

const OUT = path.resolve(process.cwd(), ".w36-shots");

const LONG = { song: "long" };
const WINDOW = { width: 2000, height: 1124 };

/** Printed bars, 0-based: early, the middle of the piece, and near the end. */
const BARS = [4, 59, 117];

/** The zooms the owner moves between, and the default in the middle. */
const ZOOMS = [0.8, 1, 1.4];

test.slow();

test.beforeAll(() => {
  fs.mkdirSync(OUT, { recursive: true });
});

/**
 * What the engraving is currently drawn at, as a multiple of the fit
 * (w3-sizes I.1: the tab is fitted to the stage, and − / + step from there,
 * so 0.8, 1 and 1.4 are two steps down, fit, and four up).
 */
async function zoomOf(page: import("@playwright/test").Page): Promise<number> {
  return page.evaluate(() => {
    const api = (window as unknown as { __SONGS_TAB_API__?: any }).__SONGS_TAB_API__;
    const fit = Number(document.querySelector(".songs-tab-viewport")?.getAttribute("data-fit") ?? NaN);
    const scale = api?.settings?.display?.scale ?? -1;
    return fit > 0 ? Math.round((scale / fit) * 1000) / 1000 : -1;
  });
}

/**
 * Press the head's own − / + until the music is drawn at `want`.
 *
 * Pressed rather than poked: every press re-draws the piece at the new scale
 * (in place since w3-sizes I.1), which is the half of this bug that only
 * appears after a re-engrave.
 */
async function setZoom(page: import("@playwright/test").Page, want: number) {
  for (let i = 0; i < 12; i++) {
    const at = await zoomOf(page);
    if (Math.abs(at - want) < 0.001) return;
    await page.locator(`.songs-zoom-btn`).nth(at > want ? 0 : 1).click();
    await expect(page.locator(".songs-tab-host[data-ready]")).toHaveCount(1, { timeout: 20_000 });
    await page.waitForTimeout(150);
    await engravedAtItsWidth(page);
  }
  expect(await zoomOf(page), `the zoom never reached ${String(want)}`).toBeCloseTo(want, 2);
}

/** Where a printed bar is engraved, in the page's own coordinates. */
async function barBox(page: import("@playwright/test").Page, printed: number) {
  return page.evaluate((bar: number) => {
    const api = (window as unknown as { __SONGS_TAB_API__?: any }).__SONGS_TAB_API__;
    const bounds = api?.renderer?.boundsLookup?.findMasterBarByIndex(bar);
    if (!bounds) return null;
    const b = bounds.visualBounds;
    return { x: b.x, y: b.y, w: b.w, h: b.h };
  }, printed);
}

/**
 * The scene, opened, and engraved at the width it is shown at (songs1,
 * 2026-11-22).
 *
 * `openShot` builds the scene at 1440 px and then widens the window to 2000.
 * alphaTab hears of that through its own `ResizeObserver`, waits out a 10 ms
 * throttle (`resizeThrottle`) and lays the whole score out again — and under
 * load that lands AFTER `openShot` has returned. Caught in
 * `coach-songs1-seek-diag`: a resize 1126 -> 1686 and its render at 1479 ms,
 * after the test had read bar 60's box off the 1126-wide page (y=1630) and
 * before its click at 1531 ms, which then landed on the bar at that point of
 * the NEW page (the mark at y=1415). The app went where it was clicked and kept
 * that bar through the zoom; the test had asked about a different bar. 13 of
 * 100 "keeps your place" and 1 of 100 "lands on the bar at zoom 1" failed so.
 *
 * So the bounds are read only once the engraving's width is the box's:
 * `renderer.width` is what the page was laid out at, `container.width` is the
 * host's live `offsetWidth`, and alphaTab re-lays out exactly when the two
 * differ. Two frames after that for React's commit of `rendered` (the
 * playhead mark and the follow-scroll are drawn from it).
 */
async function engravedAtItsWidth(page: import("@playwright/test").Page) {
  await page
    .waitForFunction(
      () => {
        const api = (window as unknown as { __SONGS_TAB_API__?: any }).__SONGS_TAB_API__;
        const host = document.querySelector(".songs-tab-host[data-ready]");
        const laidOut = Number(api?.renderer?.width ?? -1);
        const box = Number(api?.container?.width ?? -2);
        return !!host && laidOut > 0 && laidOut === box;
      },
      undefined,
      { timeout: 20_000 },
    )
    .catch(async () => {
      const state = await page.evaluate(() => {
        const api = (window as unknown as { __SONGS_TAB_API__?: any }).__SONGS_TAB_API__;
        return `laid out at ${String(api?.renderer?.width)}, box ${String(api?.container?.width)}, box visible ${String(
          api?.container?.isVisible,
        )}, ready ${String(!!document.querySelector(".songs-tab-host[data-ready]"))}`;
      });
      throw new Error(`the engraving never reached its box in 20 s: ${state}`);
    });
  await page.evaluate(
    () => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))),
  );
}

async function openSongs(page: import("@playwright/test").Page, shot: "songs" | "songs-playing") {
  await openShot(page, shot, WINDOW, "ember", LONG);
  await engravedAtItsWidth(page);
}

/**
 * Every engraving alphaTab starts and finishes from here on, with when
 * (songs1, 2026-11-22): a read of the bounds is only about the page on screen
 * if no render began after it. Hooked on the api of the moment, so it is
 * called again after anything that builds a new one (a zoom).
 */
async function recordRenders(page: import("@playwright/test").Page) {
  await page.evaluate(() => {
    const w = window as unknown as { __SONGS_TAB_API__?: any; __songs1Renders?: string[]; __songs1Hooked?: unknown };
    const api = w.__SONGS_TAB_API__;
    if (!w.__songs1Renders) {
      w.__songs1Renders = [];
      const presses = w.__songs1Renders;
      for (const type of ["pointerdown", "pointerup"]) {
        window.addEventListener(
          type,
          (e) => {
            if (presses.length < 400) {
              presses.push(
                `${String(Math.round(performance.now()))} ${type} on ${String((e.target as HTMLElement | null)?.className ?? "?")}`,
              );
            }
          },
          true,
        );
      }
      // Who moves the page: the app's own `scrollTo` calls, and where the
      // page then sits on each scroll event (the first sixty).
      const viewport = document.querySelector(".songs-tab-viewport") as HTMLElement | null;
      if (viewport) {
        const own = viewport.scrollTo.bind(viewport) as (o?: ScrollToOptions) => void;
        (viewport as unknown as { scrollTo: (o?: ScrollToOptions) => void }).scrollTo = (o?: ScrollToOptions) => {
          presses.push(`${String(Math.round(performance.now()))} scrollTo ${String(Math.round(Number(o?.top ?? -1)))} from ${String(Math.round(viewport.scrollTop))}`);
          own(o);
        };
        let n = 0;
        viewport.addEventListener("scroll", () => {
          if (n++ < 60) presses.push(`${String(Math.round(performance.now()))} at ${String(Math.round(viewport.scrollTop))}`);
        });
      }
    }
    if (!api || w.__songs1Hooked === api) return;
    w.__songs1Hooked = api;
    const log = w.__songs1Renders;
    const at = () => String(Math.round(performance.now()));
    // Capped like the scroll log: a failure needs the first few, not all.
    const push = (s: string) => {
      if (log.length < 400) log.push(`${at()} ${s}`);
    };
    api.renderStarted?.on?.(() => push("started"));
    api.postRenderFinished?.on?.(() => push("finished"));
    api.resize?.on?.((e: { oldWidth: number; newWidth: number }) =>
      push(`resize ${String(e.oldWidth)}->${String(e.newWidth)}`),
    );
  });
}

async function rendersSoFar(page: import("@playwright/test").Page): Promise<string> {
  return page.evaluate(() => {
    const w = window as unknown as { __songs1Renders?: string[] };
    return `now ${String(Math.round(performance.now()))}; renders: ${(w.__songs1Renders ?? []).join(", ") || "none"}`;
  });
}

/** The scroller, once it has stopped moving — the scroll is smooth. */
async function settled(page: import("@playwright/test").Page): Promise<number> {
  let last = -1;
  for (let i = 0; i < 40; i++) {
    const at = await page.evaluate(
      () => document.querySelector(".songs-tab-viewport")!.scrollTop,
    );
    if (at === last) return at;
    last = at;
    await page.waitForTimeout(60);
  }
  return last;
}

test.describe("a click on the tab goes where it was clicked", () => {
  for (const zoom of ZOOMS) {
    test(`lands on the bar it was given at zoom ${String(zoom)}`, async ({ page }) => {
      await openSongs(page, "songs");
      await recordRenders(page);
      await setZoom(page, zoom);
      await recordRenders(page);

      for (const printed of BARS) {
        const readAt = await page.evaluate(() => Math.round(performance.now()));
        const box = await barBox(page, printed);
        expect(box, `printed bar ${String(printed + 1)} is not engraved at zoom ${String(zoom)}`)
          .not.toBeNull();

        // Put it on the screen the way a player would — by scrolling to it —
        // and leave it comfortably inside the frame, so "the page must not
        // move" is a fair thing to ask afterwards.
        const before = await page.evaluate((y: number) => {
          const viewport = document.querySelector(".songs-tab-viewport")! as HTMLElement;
          viewport.scrollTop = Math.max(0, y - 200);
          const overlay = document.querySelector(".songs-tab-overlay")!.getBoundingClientRect();
          return {
            scrollTop: viewport.scrollTop,
            clientHeight: viewport.clientHeight,
            overlayTop: overlay.y,
            overlayLeft: overlay.x,
          };
        }, box!.y);

        const wholeBarShowing =
          box!.y >= before.scrollTop &&
          box!.y + box!.h <= before.scrollTop + before.clientHeight;
        expect(
          wholeBarShowing,
          `the test did not manage to show the whole of bar ${String(printed + 1)}`,
        ).toBe(true);

        const markBefore = await page.evaluate(() => {
          const head = document.querySelector(".songs-tab-playhead") as HTMLElement | null;
          return head ? `${head.style.left},${head.style.top}` : "none";
        });
        const clickAt = await page.evaluate(() => Math.round(performance.now()));
        await page.mouse.click(
          before.overlayLeft + box!.x + box!.w / 2,
          before.overlayTop + box!.y + box!.h / 2,
        );
        const after = await settled(page);

        // 1. The seek went to the bar under the pointer, at every zoom. This
        //    is the half that says the hit test reads the same units the
        //    engraving is drawn in.
        const mark = await page.evaluate(() => {
          const head = document.querySelector(".songs-tab-playhead") as HTMLElement | null;
          return head ? { left: parseFloat(head.style.left), top: parseFloat(head.style.top) } : null;
        });
        expect(mark, `no playhead after clicking bar ${String(printed + 1)}`).not.toBeNull();
        const landed = Math.abs(mark!.top - box!.y) <= 2 && Math.abs(mark!.left - box!.x) <= 2;
        const renders = landed
          ? ""
          : `; mark before the click ${markBefore}; bounds read at ${String(readAt)}, click at ${String(clickAt)}, ${await rendersSoFar(page)}`;
        if (!landed) {
          const nowBox = await barBox(page, printed);
          // eslint-disable-next-line no-console
          console.log(
            `[songs1-lands] zoom ${String(zoom)} bar ${String(printed + 1)}: mark ${JSON.stringify(mark)}, bar read ${JSON.stringify(
              box,
            )}, bar now ${JSON.stringify(nowBox)}, page ${String(before.scrollTop)} -> ${String(after)}${renders}`,
          );
        }
        expect(
          Math.abs(mark!.top - box!.y),
          `clicking printed bar ${String(printed + 1)} at zoom ${String(zoom)} put the playhead on the row at y=${String(
            Math.round(mark!.top),
          )}, and that bar is at y=${String(Math.round(box!.y))}${renders}`,
        ).toBeLessThanOrEqual(2);
        expect(Math.abs(mark!.left - box!.x)).toBeLessThanOrEqual(2);

        // 2. And the page did not move, because the bar was already there.
        //    This is the owner's sentence, and it is the one the old rule
        //    failed by up to twelve hundred pixels.
        expect(
          after,
          `clicking printed bar ${String(printed + 1)} at zoom ${String(zoom)} scrolled the page from ${String(
            Math.round(before.scrollTop),
          )} to ${String(Math.round(after))} — the bar was already fully on screen`,
        ).toBe(before.scrollTop);
      }
    });
  }

  /**
   * A bar near the bottom edge is brought fully into view, and no further.
   *
   * The other half of "goes to the right place": when the page DOES have to
   * move, it moves by what is missing rather than to wherever the cursor last
   * was.
   */
  for (const zoom of ZOOMS) {
    test(`brings a half-shown bar in at zoom ${String(zoom)}`, async ({ page }) => {
      await openSongs(page, "songs");
      await setZoom(page, zoom);

      // A bar that starts under the first screenful, found by where it is
      // engraved and not by its number. It used to be printed bar 60 at
      // every zoom, and at 0.8 that bar is drawn at y=686–772 in an 870 px
      // frame: whole, on the first screen, with the page at the top. The
      // "scrolled so it hangs off" below then clamped to 0, nothing was
      // half-shown, the app (rightly) did not move, and the test failed on
      // its own premise. The premise is asserted now, so it cannot go
      // missing quietly again.
      const frame = await page.evaluate(
        () => (document.querySelector(".songs-tab-viewport")! as HTMLElement).clientHeight,
      );
      let box: NonNullable<Awaited<ReturnType<typeof barBox>>> | null = null;
      for (let printed = 59; printed < 120 && !box; printed++) {
        const at = await barBox(page, printed);
        if (at && at.y >= frame) box = at;
      }
      expect(box, `no bar of the long song starts under a ${String(frame)}px frame at zoom ${String(zoom)}`).not.toBeNull();
      if (!box) return;
      // Scrolled so the bar hangs off the bottom by a third of its height.
      const before = await page.evaluate(
        ({ y, h }: { y: number; h: number }) => {
          const viewport = document.querySelector(".songs-tab-viewport")! as HTMLElement;
          viewport.scrollTop = Math.max(0, y + h * (2 / 3) - viewport.clientHeight);
          const overlay = document.querySelector(".songs-tab-overlay")!.getBoundingClientRect();
          return {
            scrollTop: viewport.scrollTop,
            clientHeight: viewport.clientHeight,
            overlayTop: overlay.y,
            overlayLeft: overlay.x,
          };
        },
        { y: box.y, h: box.h },
      );
      // The premise: the page is scrolled, the bar's top is showing and its
      // foot is under the frame's edge.
      expect(before.scrollTop, "the page could not be scrolled to hang the bar off the frame").toBeGreaterThan(0);
      expect(box.y, "the bar's top is not on screen").toBeLessThan(before.scrollTop + before.clientHeight);
      expect(box.y + box.h, "the bar is not hanging off the bottom").toBeGreaterThan(
        before.scrollTop + before.clientHeight + 1,
      );

      // Clicked on the part of it that IS showing.
      await page.mouse.click(
        before.overlayLeft + box.x + box.w / 2,
        before.overlayTop + box.y + box.h / 3,
      );
      const after = await settled(page);

      expect(
        box.y + box.h <= after + before.clientHeight + 1 && box.y >= after - 1,
        `after clicking a half-shown bar the page sits at ${String(Math.round(after))} and the bar runs y=${String(
          Math.round(box.y),
        )}–${String(Math.round(box.y + box.h))} in a ${String(before.clientHeight)}px frame`,
      ).toBe(true);
      // The smallest scroll that does it: down, and not past the bar's top.
      expect(after).toBeGreaterThan(before.scrollTop);
      expect(after).toBeLessThanOrEqual(Math.round(box.y) + 1);
    });
  }

  /**
   * And changing the zoom keeps the place rather than throwing it away.
   *
   * This is the case the owner noticed the bug through. A re-engrave is a new
   * `AlphaTabApi` with an unplaced cursor, so a rule that measured the cursor
   * scrolled to the top of the piece the first time the music was redrawn.
   */
  test("keeps your place in the music when the zoom changes", async ({ page }) => {
    await openSongs(page, "songs");
    await recordRenders(page);

    const box = (await barBox(page, 59))!;
    const seat = await page.evaluate((y: number) => {
      const viewport = document.querySelector(".songs-tab-viewport")! as HTMLElement;
      viewport.scrollTop = Math.max(0, y - 200);
      const overlay = document.querySelector(".songs-tab-overlay")!.getBoundingClientRect();
      return { overlayTop: overlay.y, overlayLeft: overlay.x };
    }, box.y);
    await page.mouse.click(seat.overlayLeft + box.x + box.w / 2, seat.overlayTop + box.y + box.h / 2);
    const seated = await settled(page);
    const markAt1 = await page.evaluate(() => {
      const head = document.querySelector(".songs-tab-playhead") as HTMLElement | null;
      return head ? `${head.style.left},${head.style.top}` : "none";
    });

    await setZoom(page, 1.4);
    await recordRenders(page);
    const after = await settled(page);
    const grown = (await barBox(page, 59))!;
    const frame = await page.evaluate(
      () => document.querySelector(".songs-tab-viewport")!.clientHeight,
    );
    if (!(grown.y + grown.h <= after + frame + 1 && grown.y >= after - 1)) {
      const markAt14 = await page.evaluate(() => {
        const head = document.querySelector(".songs-tab-playhead") as HTMLElement | null;
        return head ? `${head.style.left},${head.style.top}` : "none";
      });
      const later = await settled(page);
      // eslint-disable-next-line no-console
      console.log(
        `[songs1-zoom] bar 60 at zoom 1 ${JSON.stringify(box)}, page ${String(seated)}, mark ${markAt1}; at 1.4 ${JSON.stringify(
          grown,
        )}, page ${String(after)} (then ${String(later)}), mark ${markAt14}; ${await rendersSoFar(page)}`,
      );
    }

    expect(
      grown.y + grown.h <= after + frame + 1 && grown.y >= after - 1,
      `after zooming to 1.4 the page sits at ${String(Math.round(after))} and bar 60 runs y=${String(
        Math.round(grown.y),
      )}–${String(Math.round(grown.y + grown.h))} in a ${String(frame)}px frame — the place in the music was lost`,
    ).toBe(true);

    await page.screenshot({ path: path.join(OUT, "seek-bar-60-after-zoom-1.4.png") });
    // eslint-disable-next-line no-console
    console.log(
      `[w36] bar 60 at zoom 1 y=${String(Math.round(box.y))}, at zoom 1.4 y=${String(
        Math.round(grown.y),
      )}, page scrolled to ${String(Math.round(after))} in a ${String(frame)}px frame`,
    );
  });
});

/**
 * And the same click while the song is PLAYING, which is where the owner
 * found the rest of it.
 *
 * *"when clicking on alphatab to go to a certain place, i think it's mostly
 * flaky WHEN THE TABS ARE PLAYING"*, and *"if they're not playing sometimes
 * they do a flickering thing like the cursor goes to where it was already and
 * then to the target location"*.
 *
 * One cause: the engine reports where it is once per click tick — 625 ms at
 * the fixture's 96 BPM — so for up to one of those intervals after a click
 * the webview was still interpolating from the anchor it already had. The
 * line went on walking at the bar the song was in and then teleported, and
 * the page went with it. `TabStage` believes the click at once now and
 * ignores reports until one agrees with it.
 *
 * Sampled every frame rather than asserted at the end: "it gets there
 * eventually" was always true. What was wrong was the second and a half in
 * between, and only a sample per frame can see it.
 */
test.describe("a click while the song is playing", () => {
  /** Every frame for `ms`: where the line is, and where the page is. */
  async function watch(page: import("@playwright/test").Page, ms: number, afterPressMs = 0) {
    return page.evaluate(
      ({ span, afterPress }: { span: number; afterPress: number }) =>
        new Promise<{ x: number; docY: number; scrollTop: number; at: number; tick: number; bar: number }[]>((resolve) => {
          const out: { x: number; docY: number; scrollTop: number; at: number; tick: number; bar: number }[] = [];
          const opened = performance.now();
          const w = window as unknown as { __w36Opened?: number; __w36PressAt?: number };
          w.__w36Opened = opened;
          // With `afterPress`, the window also runs on until that long after the
          // press reached the overlay (or four spans, if it never does): under
          // load Playwright's press can land after a fixed window has closed.
          const enough = (now: number) =>
            now - opened >= span &&
            (afterPress <= 0 ||
              (w.__w36PressAt !== undefined && now - w.__w36PressAt >= afterPress) ||
              now - opened >= span * 4);
          const sample = () => {
            const cursor = document.querySelector(".songs-tab-host .at-cursor-beat");
            const viewport = document.querySelector(".songs-tab-viewport") as HTMLElement | null;
            const host = document.querySelector(".songs-tab-host") as HTMLElement | null;
            if (cursor && viewport && host) {
              const c = cursor.getBoundingClientRect();
              const h = host.getBoundingClientRect();
              // What the stage told alphaTab to draw, and the bar it is in: the
              // song's position as the app has it, beside where it was drawn.
              const api = (window as unknown as { __SONGS_TAB_API__?: any }).__SONGS_TAB_API__;
              const tick = Number(api?.tickPosition ?? -1);
              const printed = (window as unknown as { __w36PrintedBar?: (t: number) => number }).__w36PrintedBar;
              const bar = printed ? printed(tick) : -1;
              out.push({
                // In the ENGRAVING's own coordinates, so a sample means the
                // same thing however the page has been scrolled.
                x: c.left - h.left,
                docY: c.top - h.top,
                scrollTop: viewport.scrollTop,
                at: performance.now() - opened,
                tick,
                bar,
              });
            }
            if (!enough(performance.now())) requestAnimationFrame(sample);
            else resolve(out);
          };
          requestAnimationFrame(sample);
        }),
      { span: ms, afterPress: afterPressMs },
    );
  }

  /**
   * A bar somebody could actually click mid-song: below the line, and on the
   * screen.
   *
   * Not a fixed bar number, because while the piece runs the page follows the
   * cursor — parking it at bar 40 and clicking there is a gesture nobody can
   * make, and a test that made it would be measuring a scroll fight rather
   * than a seek.
   */
  async function belowTheLine(page: import("@playwright/test").Page) {
    return page.evaluate(() => {
      const api = (window as unknown as { __SONGS_TAB_API__?: any }).__SONGS_TAB_API__;
      const lookup = api?.renderer?.boundsLookup;
      const viewport = document.querySelector(".songs-tab-viewport") as HTMLElement | null;
      const host = document.querySelector(".songs-tab-host") as HTMLElement | null;
      const cursor = document.querySelector(".songs-tab-host .at-cursor-beat");
      if (!lookup || !viewport || !host || !cursor) return null;
      const lineY = cursor.getBoundingClientRect().top - host.getBoundingClientRect().top;
      let best: { index: number; x: number; y: number; w: number; h: number } | null = null;
      for (let i = 0; i < 120; i++) {
        const bounds = lookup.findMasterBarByIndex(i);
        if (!bounds) continue;
        const v = bounds.visualBounds;
        if (v.y <= lineY + 8) continue;
        if (v.y < viewport.scrollTop) continue;
        if (v.y + v.h > viewport.scrollTop + viewport.clientHeight) break;
        // Not a bar the music itself leaves backwards within the window: the
        // window is the rest of the clicked bar and the whole of the next, and a
        // repeat closing on either sends the line back to the repeat's first bar
        // on purpose. On the RTX's layout the clicked bar was the fixture's
        // repeat close (`\rc 2`), and the line went back to its `\ro` 1.3 s on:
        // the song doing what it says, not the click walked back.
        const mbs: { isRepeatEnd?: boolean }[] = api?.score?.masterBars ?? [];
        if (mbs[i]?.isRepeatEnd || mbs[i + 1]?.isRepeatEnd) continue;
        best = { index: i, x: v.x, y: v.y, w: v.w, h: v.h };
      }
      if (!best) return null;
      // Where the next row of the engraving starts: the clicked bar's own row is
      // everything above it. A bar's box can reach past the next row's top (it
      // did on the RTX's fonts), so "above the box's bottom" is not the row.
      let nextRowY = best.y + best.h;
      for (let i = best.index + 1; i < best.index + 400; i++) {
        const b = lookup.findMasterBarByIndex(i);
        if (!b) break;
        if (b.visualBounds.y > best.y + 8) {
          nextRowY = b.visualBounds.y;
          break;
        }
      }
      // Where the song was when the bar was chosen, for the failure message.
      const lineX = cursor.getBoundingClientRect().left - host.getBoundingClientRect().left;
      const lineTick = Number(api?.tickPosition ?? -1);
      const masters: { start: number }[] = api?.score?.masterBars ?? [];
      const printed = (window as unknown as { __w36PrintedBar?: (t: number) => number }).__w36PrintedBar;
      const lineBar = printed ? printed(lineTick) : -1;
      // The bars of the clicked row, with their x, and the row's ticks.
      const row: string[] = [];
      for (let i = Math.max(0, best.index - 12); i < best.index + 12; i++) {
        const b = lookup.findMasterBarByIndex(i);
        if (b && Math.abs(b.visualBounds.y - best.y) < 2) row.push(`${String(i)}@${String(Math.round(b.visualBounds.x))}`);
      }
      return {
        ...best,
        nextRowY,
        lineY,
        lineX,
        lineTick,
        lineBar,
        totalBars: masters.length,
        barStart: masters[best.index]?.start ?? -1,
        row: row.join(" "),
        scrollTop: viewport.scrollTop,
        clientHeight: viewport.clientHeight,
      };
    });
  }

  for (const zoom of ZOOMS) {
    test(`never walks back to where the song was at zoom ${String(zoom)}`, async ({ page }) => {
      await openSongs(page, "songs-playing");
      await setZoom(page, zoom);
      await expect(page.locator(".transport-play.playing")).toHaveCount(1);
      await expect(page.locator(".songs-tab-host .at-cursor-beat")).toHaveCount(1);

      // Every song command the page sends from here on, with when it went:
      // what the engine was told after the click (a seek, a rebuild, a range).
      await page.evaluate(() => {
        const w = window as unknown as {
          __TAURI_INTERNALS__?: {
            invoke: (cmd: string, args?: unknown, o?: unknown) => Promise<unknown>;
            runCallback: (id: number, message: { event?: string; payload?: { id: number } }) => void;
          };
          __w36Sent?: string[];
          __seekGrade?: { tick: number; first: number; ids: number[] };
        };
        // A played tick to its PRINTED bar, the repeat unrolled: the song's
        // ticks count the repeated bars twice, alphaTab's bar list once.
        (w as unknown as { __w36PrintedBar?: (t: number) => number }).__w36PrintedBar = (tick: number) => {
          const api = (window as unknown as { __SONGS_TAB_API__?: any }).__SONGS_TAB_API__;
          const mbs: { start: number; isRepeatStart: boolean; repeatCount: number }[] = api?.score?.masterBars ?? [];
          const done = new Map<number, number>();
          let i = 0;
          let open = 0;
          let at = 0;
          for (let steps = 0; i < mbs.length && steps < 5000; steps++) {
            if (mbs[i].isRepeatStart) open = i;
            const len = i + 1 < mbs.length ? mbs[i + 1].start - mbs[i].start : i > 0 ? mbs[i].start - mbs[i - 1].start : 3840;
            if (tick < at + len) return i;
            at += len;
            const d = done.get(i) ?? 0;
            if (mbs[i].repeatCount > 0 && d < mbs[i].repeatCount - 1) {
              done.set(i, d + 1);
              i = open;
            } else i += 1;
          }
          return -1;
        };
        const internals = w.__TAURI_INTERNALS__;
        if (!internals || w.__w36Sent) return;
        w.__w36Sent = [];
        const deliver = internals.runCallback.bind(internals);
        internals.runCallback = (id, message) => {
          if (w.__seekGrade && message?.event === "score-onset" && message.payload) {
            w.__seekGrade.ids.push(message.payload.id);
          }
          return deliver(id, message);
        };
        const inner = internals.invoke.bind(internals);
        internals.invoke = (cmd, args, o) => {
          if (/song|schedule/.test(cmd)) {
            const a = (args ?? {}) as Record<string, unknown>;
            if (cmd === "load_score_schedule" && a.songClock) {
              const clock = a.songClock as { startTick: number; rangeStartTick: number };
              const schedule = a.schedule as { onsets: { id: number; beat: number }[] };
              const from = (clock.startTick - clock.rangeStartTick) / 960;
              w.__seekGrade = { tick: clock.startTick, first: schedule.onsets.find(n => n.beat >= from)?.id ?? -1, ids: [] };
            }
            let keep = ["tick", "range", "loops", "startTick", "countInBars", "tempoPercent"]
              .filter((k) => k in a)
              .map((k) => `${k}=${JSON.stringify(a[k])}`)
              .join(" ");
            const t = a.transport as Record<string, unknown> | undefined;
            if (t) keep += ` transport.range=${JSON.stringify(t.range)} loops=${String(t.loops)} startTick=${String(t.startTick)}`;
            w.__w36Sent!.push(`${String(Math.round(performance.now()))} ${cmd} ${keep}`);
          }
          return inner(cmd, args, o);
        };
      });
      const box = await belowTheLine(page);
      expect(box, `no bar below the line and on screen at zoom ${String(zoom)}`).not.toBeNull();
      const clickedAt = await page.evaluate(() => Math.round(performance.now()));

      // Clicked through the overlay's own box, so the point is in the
      // engraving's coordinates whatever the page has scrolled to by the
      // instant the press lands — which, mid-song, is not what it was when
      // the bar was chosen.
      await page.locator(".songs-tab-overlay").click({
        position: { x: box!.x + box!.w / 2, y: box!.y + box!.h / 2 },
      });
      // Two and a half seconds, deliberately longer than the second and a
      // half the click is believed for on its own: past that the ENGINE has
      // to be the one keeping the line there. A window that stopped at the
      // backstop would pass on a seek the engine never made.
      const frames = await watch(page, 2600);
      expect(frames.length, "no frames were sampled").toBeGreaterThan(20);

      // Two clocks, and the check keeps them apart (seek1, 2026-11-22).
      //
      // `tick` is what the stage told alphaTab: the app's own position. It is at
      // the clicked bar from the first frame after the click and must never go
      // back above it. That is the check for a stale engine report drawn after
      // the seek.
      //
      // `docY` is where alphaTab has DRAWN the line, and alphaTab draws a write
      // two animation frames later (`beginInvoke` is a `requestAnimationFrame`,
      // twice). The window used to open 120 ms after sampling began, on the
      // assumption that two frames fit inside it. Under load they did not: the
      // failing runs had their first frames 240 to 460 ms apart, so the line
      // was still at the old place (as it had been before the click) on a frame
      // counted as "settled", while `tick` on that same frame was already in the
      // clicked bar. The app had not drawn the old place after the new one.
      // So the window opens on what the app reports, in frames, not in ms:
      // first the frame whose written tick is in the clicked bar, then the
      // first frame drawn there, at most three frames later (alphaTab's two,
      // plus one for the order of the callbacks within a frame). From then on
      // it is never above the clicked bar again.
      const sent = await page.evaluate(() => (window as unknown as { __w36Sent?: string[] }).__w36Sent ?? []);
      const tickIdx = frames.findIndex((f) => f.bar >= box!.index);
      const drawnIdx = frames.findIndex((f, i) => i >= Math.max(0, tickIdx) && f.docY >= box!.y - 2);
      const sentAfter = sent.filter((s) => Number(s.split(" ")[0]) >= clickedAt - 50);
      const seekTarget = Number(/seek_song tick=(\d+)/.exec(sentAfter.join(" "))?.[1] ?? -1);
      const grade = await page.evaluate(() => (window as Window & {
        __seekGrade?: { tick: number; first: number; ids: number[] };
      }).__seekGrade);
      expect(grade?.tick).toBe(seekTarget);
      expect(grade?.first).toBeGreaterThan(0);
      expect(grade?.ids[0], "first verdict must light the clicked note, without replaying earlier notes").toBe(grade?.first);
      expect(grade?.ids.every(id => id >= grade.first)).toBe(true);
      // What the old 120 ms window would have counted, and where those frames
      // were, so a run says which of the two clocks was behind.
      const oldBad = frames.filter((f) => f.at > 120 && f.docY < box!.y - 2);
      if (oldBad.length) {
        // eslint-disable-next-line no-console
        console.log(
          `[seek1-sample] zoom ${String(zoom)}: seek target tick ${String(seekTarget)}, bar index ${String(box!.index)} at y=${String(Math.round(box!.y))}; ` +
            `first written-tick frame #${String(tickIdx)}, first drawn frame #${String(drawnIdx)}` +
            (drawnIdx >= 0 ? ` at ${String(Math.round(frames[drawnIdx].at))} ms` : "") +
            `; old-window bad frames: ${oldBad
              .map((f) => {
                const i = frames.indexOf(f);
                return `#${String(i)} ${String(Math.round(f.at))}ms tick ${String(f.tick)} bar ${String(f.bar)} y=${String(Math.round(f.docY))} ${
                  drawnIdx >= 0 && i < drawnIdx ? "BEFORE-first-drawn" : "AFTER-first-drawn"
                }`;
              })
              .join(" ; ")}; frame gaps ms: ${frames
              .slice(0, 5)
              .map((f) => String(Math.round(f.at)))
              .join(",")}`,
        );
      }
      expect(tickIdx, `the stage never wrote a tick in the clicked bar (seek target ${String(seekTarget)})`).toBeGreaterThanOrEqual(0);
      expect(tickIdx, "the click's tick reached the stage only after several frames").toBeLessThanOrEqual(3);
      const tickBack = frames.slice(tickIdx).filter((f) => f.bar >= 0 && f.bar < box!.index);
      expect(
        tickBack.length,
        `the stage's own tick went back above the clicked bar on ${String(tickBack.length)} frames: ${tickBack
          .slice(0, 3)
          .map((f) => `#${String(frames.indexOf(f))} ${String(Math.round(f.at))}ms tick ${String(f.tick)} bar ${String(f.bar)}`)
          .join(" ; ")} (seek target ${String(seekTarget)})`,
      ).toBe(0);
      expect(drawnIdx, "the line was never drawn at the clicked bar").toBeGreaterThanOrEqual(0);
      expect(
        drawnIdx - tickIdx,
        `the line was drawn at the clicked bar ${String(drawnIdx - tickIdx)} frames after the stage was told; alphaTab takes two`,
      ).toBeLessThanOrEqual(3);
      const settled = frames.slice(drawnIdx);
      expect(settled.length, "nothing was sampled after the click settled").toBeGreaterThan(10);
      // eslint-disable-next-line no-console
      console.log(
        `[w36] zoom ${String(zoom)} playing: the line was at y=${String(
          Math.round(box!.lineY),
        )}, clicked printed bar ${String(box!.index + 1)} at y=${String(
          Math.round(box!.y),
        )} (box ${String(Math.round(box!.h))} tall, next row at y=${String(Math.round(box!.nextRowY))}); the line then ran y=${String(Math.round(settled[0].docY))}…${String(
          Math.round(settled[settled.length - 1].docY),
        )}, the page ${String(Math.round(settled[0].scrollTop))}…${String(
          Math.round(settled[settled.length - 1].scrollTop),
        )} over ${String(settled.length)} frames`,
      );

      // What decides a failure, printed with it: where the song was, what was
      // clicked, what the page told the engine afterwards, and the song's own
      // position (the tick the stage drew, and its bar) on the frames that failed.
      const fr = (f: (typeof frames)[number]) =>
        `#${String(frames.indexOf(f))} ${String(Math.round(f.at))}ms tick ${String(f.tick)} bar ${String(f.bar)} x=${String(Math.round(f.x))} y=${String(Math.round(f.docY))}`;
      const why = (bad: typeof frames) => {
        const i = bad.length ? frames.indexOf(bad[0]) : -1;
        return [
          `before the click: bar ${String(box!.lineBar)} tick ${String(box!.lineTick)} at x=${String(Math.round(box!.lineX))} y=${String(Math.round(box!.lineY))}`,
          `clicked bar index ${String(box!.index)} of ${String(box!.totalBars)} (starts at tick ${String(box!.barStart)}), its row: ${box!.row}`,
          `sent after ${String(clickedAt)}: ${sent.filter((s) => Number(s.split(" ")[0]) >= clickedAt - 50).join(" | ") || "nothing"}`,
          `first frame: ${frames.length ? fr(frames[0]) : "-"}`,
          `last good frame: ${i > 0 ? fr(frames[i - 1]) : "-"}`,
          `first bad frames: ${bad.slice(0, 3).map(fr).join(" ; ") || "-"}`,
          `last frame: ${fr(frames[frames.length - 1])}`,
        ].join("\n");
      };
      // eslint-disable-next-line no-console
      console.log(`[w36-why] zoom ${String(zoom)}\n${why([])}`);

      const above = settled.filter((f) => f.docY < box!.y - 2);
      expect(
        above.length,
        `the line was above the clicked bar on ${String(above.length)} of ${String(
          settled.length,
        )} frames — it went back to where the song was\n${above.length ? why(above) : ""}`,
      ).toBe(0);

      // On the clicked bar's own row it is never left of the bar either.
      // (Once the song has played on to the next row, the line is rightly left
      // of the bar there: that row starts at `nextRowY`.)
      const before = settled.filter((f) => f.docY < box!.nextRowY - 2 && f.x < box!.x - 2);
      expect(
        before.length,
        `the line was left of the clicked bar (x=${String(Math.round(box!.x))}, row y=${String(
          Math.round(box!.y),
        )}…${String(Math.round(box!.nextRowY))}) on ${String(before.length)} frames of its own row, the first at ${
          before.length ? `x=${String(Math.round(before[0].x))} y=${String(Math.round(before[0].docY))}, ${String(Math.round(before[0].at))} ms` : "-"
        }\n${before.length ? why(before) : ""}`,
      ).toBe(0);

      // And the page never lost it: the line is on the screen on every frame.
      const lost = settled.filter(
        (f) => f.docY < f.scrollTop - 2 || f.docY > f.scrollTop + box!.clientHeight + 2,
      );
      expect(
        lost.length,
        `the line was off the screen on ${String(lost.length)} of ${String(
          settled.length,
        )} frames — the page was dragged away from the bar that was clicked`,
      ).toBe(0);
    });
  }

  /**
   * Stopped, the line takes exactly one new position: no bounce.
   *
   * The owner saw it *"go to where it was already and then to the target
   * location"* — two writes to alphaTab's position, which defers each one by
   * two animation frames and so draws both.
   */
  for (const zoom of ZOOMS) {
    test(`moves once and not twice, stopped, at zoom ${String(zoom)}`, async ({ page }) => {
      await openSongs(page, "songs");
      await setZoom(page, zoom);

      const box = (await barBox(page, 39))!;
      await page.evaluate((y: number) => {
        const viewport = document.querySelector(".songs-tab-viewport")! as HTMLElement;
        viewport.scrollTop = Math.max(0, y - 200);
      }, box.y);

      // When the press reached the overlay, on the page's own clock.
      await page.evaluate(() => {
        const w = window as unknown as { __w36PressAt?: number };
        w.__w36PressAt = undefined;
        document.querySelector(".songs-tab-overlay")!.addEventListener(
          "pointerdown",
          () => {
            w.__w36PressAt = performance.now();
          },
          { once: true, capture: true },
        );
      });
      // Sampling starts BEFORE the press, so the old position is in the
      // series and "it moved once" is a thing that can be said about it. It
      // runs at least 1.2 s, and on until 1 s after the press landed: a fixed
      // 1.2 s from the start closed, under load, before the press had (seek1).
      const watching = watch(page, 1200, 1000);
      await page.locator(".songs-tab-overlay").click({
        position: { x: box.x + box.w / 2, y: box.y + box.h / 2 },
      });
      const frames = await watching;
      expect(frames.length, "no frames were sampled").toBeGreaterThan(20);
      const pressedAt = await page.evaluate(() => {
        const w = window as unknown as { __w36Opened?: number; __w36PressAt?: number };
        return w.__w36PressAt !== undefined && w.__w36Opened !== undefined ? w.__w36PressAt - w.__w36Opened : -1;
      });
      // eslint-disable-next-line no-console
      console.log(
        `[seek1-stopped] zoom ${String(zoom)}: the press landed ${String(Math.round(pressedAt))} ms into the window, ${String(
          frames.length,
        )} frames over ${String(Math.round(frames[frames.length - 1].at))} ms`,
      );

      const key = (f: { x: number; docY: number }) =>
        `${String(Math.round(f.x))},${String(Math.round(f.docY))}`;
      const runs: string[] = [];
      for (const frame of frames) {
        const at = key(frame);
        if (runs[runs.length - 1] !== at) runs.push(at);
      }
      // eslint-disable-next-line no-console
      console.log(`[w36] zoom ${String(zoom)} stopped: the line took ${runs.join(" -> ")}`);
      expect(
        runs.length,
        `the line took ${String(runs.length)} positions (${runs.join(" -> ")}) — one press should move it once`,
      ).toBeLessThanOrEqual(2);
      // And it ended on the bar that was clicked.
      const last = frames[frames.length - 1];
      expect(Math.abs(last.docY - box.y)).toBeLessThanOrEqual(box.h);
      expect(last.x).toBeGreaterThanOrEqual(box.x - 2);
    });
  }
});
