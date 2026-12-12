import { test, expect, type Page } from "@playwright/test";
import { openShot, noSidewaysScroll, insideViewport } from "./fits";

/**
 * The practice runway (plans/tasks/mvp/RUNWAY.md), measured.
 *
 * The lane is DOM moved by one transform per frame from the engine's song
 * position, so the questions here are about motion and place: it moves while a
 * Take runs and stops when it ends; a note the analyzer has ruled on has
 * already reached the hit line; the switch flips the screen, is locked during a
 * Take, and the Take remembers which view it was played in.
 *
 * One picture at a time (the owner, 2026-11-16): before a runway Take the
 * neck shows where the hand goes; while it runs the runway is alone; theory
 * keeps the neck and has no runway; the neck view hides the tab while playing.
 */
test.use({
  launchOptions: {
    args: ["--use-gl=angle", "--use-angle=swiftshader", "--enable-unsafe-swiftshader"],
  },
});

const WIDE = { width: 1400, height: 900 };
const NARROW = { width: 620, height: 780 };
const PHONE = { width: 390, height: 844 };

const SCENES: Array<[string, Array<{ width: number; height: number }>]> = [
  ["session-runway-ready", [WIDE, NARROW]],
  ["session-runway-playing", [WIDE, NARROW]],
  ["session-runway-theory", [WIDE, NARROW]],
  ["session-theory-playing", [WIDE]],
  ["session-band-playing", [WIDE, NARROW, PHONE]],
  ["session-runway-phone", [PHONE]],
];

/** The strip's x offset, from its transform. */
const stripX = (page: Page) =>
  page.locator('[data-testid="runway-strip"]').evaluate((el) => new DOMMatrixReadOnly(getComputedStyle(el).transform).m41);

for (const size of [WIDE, NARROW]) {
  test(`Today Runway centers each quarter note on the click at ${size.width}px`, async ({ page }) => {
    await page.clock.install();
    await openShot(page, "today-first", size, "ember", { lng: "en" });
    await page.getByTestId("today-start").click();
    await page.getByTestId("practice-view-runway").click();
    // The warm-up's tempo is the cluster's stepper (w3-attempt: one tempo on a timed step).
    await expect(page.getByTestId("session-tempo-stepper")).toContainText("50");
    const now = await page.evaluate(() => Date.now());
    await page.clock.pauseAt(now + 1000);
    const beatMs = 60_000 / 50;

    // Observe the same mock audio events the app receives. Measure the DOM at
    // the click itself, before React can correct the lane using the new report.
    const samples = await page.evaluateHandle(async ({ ipcUrl, beatMs }) => {
      const { onBeat }: typeof import("../../src/ipc") = await import(ipcUrl);
      const samples: Array<{ beat: number; early: number; on: number; late: number; radius: number; quarterSpacing: number }> = [];
      const sideMs = 144;
      const center = (el: Element) => {
        const box = el.getBoundingClientRect();
        return box.left + box.width / 2;
      };
      const note = (i: number) => document.querySelector(`.runway-note[data-onset="${i}"]`)!;
      const offset = (i: number) => center(note(i)) - center(document.querySelector(".runway-hit")!);
      let early = 0;
      await onBeat(({ beat, subdivision }) => {
        if (subdivision !== 0 || beat < 3 || beat > 6) return;
        const i = beat - 4; // Four count-in clicks, then a note on each beat.
        if (i >= 0) {
          const quarterSpacing = center(note(i + 1)) - center(note(i));
          const radius = note(i).getBoundingClientRect().width / 2;
          const sample = { beat, early, on: offset(i), late: 0, radius, quarterSpacing };
          samples.push(sample);
          setTimeout(() => { sample.late = offset(i); }, sideMs);
        }
        setTimeout(() => { early = offset(i + 1); }, beatMs - sideMs);
      });
      return samples;
    }, { ipcUrl: "/src/ipc.ts", beatMs });

    await page.getByTestId("session-big").click({ force: true });
    await page.clock.runFor(7500);
    const crossings = await samples.jsonValue();
    await test.info().attach("note-center-offsets-px", {
      body: JSON.stringify(crossings),
      contentType: "application/json",
    });
    expect(crossings.map(({ beat }) => beat)).toEqual([4, 5, 6]);
    for (const { beat, early, on, late, radius, quarterSpacing } of crossings) {
      // A held frame can leave the center approaching from the right. Limit
      // the allowed lag to one 30 Hz frame and keep it well inside even the
      // smallest circle. The DOM is measured here, not the screen: the strip
      // is placed one display frame ahead (`runwayLeadMs`, at most 20 ms),
      // because what this frame writes is composited a frame later. So at
      // the click the DOM may be that far past the line, and no further.
      const roundingPx = 0.5;
      const allowedLag = Math.min(quarterSpacing * (1000 / 30) / beatMs + roundingPx, radius / 4);
      const allowedLead = quarterSpacing * 20 / beatMs + roundingPx;
      expect(early, `before click ${beat}, in pixels`).toBeGreaterThan(allowedLag);
      expect(on, `ahead of click ${beat}, in pixels`).toBeGreaterThanOrEqual(-allowedLead);
      expect(on, `behind click ${beat}, in pixels`).toBeLessThanOrEqual(allowedLag);
      expect(late, `after click ${beat}, in pixels`).toBeLessThan(-allowedLag);
    }
  });
}

for (const [scene, sizes] of SCENES) {
  for (const size of sizes) {
    test(`${scene} fits at ${size.width}x${size.height}`, async ({ page }) => {
      await openShot(page, scene, size);
      await noSidewaysScroll(page, `${scene} at ${size.width}px`);
      await expect(page.locator('[data-testid="session-big"]')).toBeVisible();
      await insideViewport(page, '[data-testid="session-big"]', `${scene} at ${size.width}px`, size);
      const runwayShown = scene === "session-runway-playing" || scene === "session-runway-phone";
      const neckShown = scene === "session-runway-ready";
      // A theory Take has no runway (w3-neck): with the Runway chosen it is the
      // ordinary Neck view, and the switch says so.
      if (scene === "session-runway-theory") {
        await expect(page.getByTestId("practice-neck"), "the Neck view's neck").toBeVisible();
        const neck = await page.getByTestId("practice-neck").boundingBox();
        expect(neck!.height).toBeGreaterThan(150);
        await expect(page.locator('[data-testid="runway"]'), "no runway on a theory Take").toHaveCount(0);
        await expect(page.locator("[data-runway-neck]")).toHaveCount(0);
        await expect(page.getByTestId("practice-view-neck")).toHaveAttribute("aria-checked", "true");
        await expect(page.getByTestId("practice-view-runway")).toHaveAttribute("aria-disabled", "true");
      }
      if (runwayShown) {
        const lane = await page.locator('[data-testid="runway"]').boundingBox();
        expect(lane, "the runway is on the screen").not.toBeNull();
        expect(lane!.x).toBeGreaterThanOrEqual(-1);
        expect(lane!.x + lane!.width).toBeLessThanOrEqual(size.width + 1);
        expect(lane!.height).toBeGreaterThan(100);
        await expect(page.locator("[data-runway-neck]"), "one picture: no neck over a running runway").toHaveCount(0);
      }
      if (neckShown) {
        const neck = await page.locator("[data-runway-neck]").boundingBox();
        expect(neck, "the neck is on the screen").not.toBeNull();
        expect(neck!.height).toBeGreaterThan(150);
        await expect(page.locator('[data-testid="runway"]'), "one picture: no runway beside the neck").toHaveCount(0);
      }
      if (scene === "session-band-playing") {
        await expect(page.locator('[data-testid="session-band"]'), "the band's slider").toBeVisible();
        await insideViewport(page, '[data-testid="session-band"]', `${scene} at ${size.width}px`, size);
      }
      if (scene === "session-theory-playing") {
        await expect(page.locator('[data-testid="runway"]')).toHaveCount(0);
        await expect(page.locator('[data-testid="practice-tab"]'), "no tab while the neck view plays").toHaveCount(0);
      }
    });
  }
}

test("the runway's neck is the straight-on zoom", async ({ page }) => {
  await openShot(page, "session-runway-ready", WIDE);
  const view = await page.evaluate(() => window.__NECK__?.current?.getSnapshot().view);
  expect(view).toMatchObject({ kind: "zoom", flat: true });
});

test("the lane moves while a Take runs, and stops when it ends", async ({ page }) => {
  await openShot(page, "session-runway-playing", WIDE);
  // Under SwiftShader the neck's first frames can hold the main thread for a
  // moment; measure once the lane's own frames are flowing.
  const start = await page.evaluate(() => window.__RUNWAY_FRAMES__ ?? 0);
  await page.waitForFunction((f) => (window.__RUNWAY_FRAMES__ ?? 0) > f + 10, start, { timeout: 15_000 });
  const x0 = await stripX(page);
  await page.waitForTimeout(500);
  const x1 = await stripX(page);
  expect(x1, "the strip travels right to left").toBeLessThan(x0 - 10);
  // At 80 BPM a bar is three seconds and the lane is three bars wide: half a
  // second is about a sixth of the lane (a stalled frame may add a little).
  const lane = (await page.locator(".runway-lanes").boundingBox())!;
  expect(x0 - x1).toBeLessThan(lane.width / 2);

  // A note the analyzer has ruled on has reached the line (within a beat).
  const late = await page.evaluate(() => {
    const hit = document.querySelector(".runway-hit")!.getBoundingClientRect().left;
    const beat = document.querySelector(".runway-lanes")!.getBoundingClientRect().width / 12;
    return [...document.querySelectorAll<HTMLElement>(".runway-note[data-state]")]
      .map((el) => el.getBoundingClientRect())
      .filter((r) => r.left + r.width / 2 > hit + beat).length;
  });
  expect(late, "judged notes still ahead of the hit line").toBe(0);
  expect(await page.locator(".runway-note[data-state]").count()).toBeGreaterThan(0);

  // Stop: a practice try since w3-attempt, back on the Take's ready screen
  // (no result page), and the lane is still.
  await page.locator('[data-testid="session-big"]').click();
  await expect(page.locator('[data-testid="session-take"]')).toHaveAttribute("data-phase", "ready", { timeout: 15_000 });
  await expect(page.locator('[data-testid="runway-strip"]')).toHaveCount(0);
  const f0 = await page.evaluate(() => window.__RUNWAY_FRAMES__ ?? 0);
  await page.waitForTimeout(600);
  expect(await page.evaluate(() => window.__RUNWAY_FRAMES__ ?? 0), "frames after the Take").toBe(f0);
});

test("the Take remembers the view it was played in", async ({ page }) => {
  // A Take played to its end is the one kept (w3-attempt: a stopped one is a
  // practice try, not saved): started from the Runway's ready screen, the
  // harness's beats paced so its bars pass in a few seconds.
  await openShot(page, "session-runway-ready", WIDE);
  const before = await page.evaluate(
    () => (window as unknown as { __SHOT_PATHS__: { takes: unknown[] } }).__SHOT_PATHS__.takes.length,
  );
  await page.evaluate(() => {
    (window as unknown as { __SHOT_TAKE_PACE_MS__?: number }).__SHOT_TAKE_PACE_MS__ = 40;
  });
  await page.locator('[data-testid="session-big"]').click();
  await page.waitForFunction(
    (n) => (window as unknown as { __SHOT_PATHS__: { takes: unknown[] } }).__SHOT_PATHS__.takes.length > n,
    before,
    { timeout: 20_000 },
  );
  const facts = await page.evaluate(
    () => (window as unknown as { __SHOT_PATHS__: { takes: Array<{ facts: { view?: string } }> } }).__SHOT_PATHS__.takes[0].facts,
  );
  expect(facts.view).toBe("runway");
});

test("the switch flips the Take screen between three views, and is locked while a Take runs", async ({ page }) => {
  await openShot(page, "session-ready", WIDE);
  await expect(page.locator('[data-testid="practice-view-neck"]')).toHaveAttribute("aria-checked", "true");
  // The neck, numbered in playing order: the one picture, no tab beside it.
  await expect(page.locator('[data-testid="practice-neck"]')).toBeVisible();
  await expect(page.locator('[data-testid="practice-tab"]')).toHaveCount(0);
  await page.locator('[data-testid="practice-view-runway"]').click();
  // Before the Take the runway view shows the neck alone; the lane comes with the Take.
  await expect(page.locator("[data-runway-neck]")).toBeVisible();
  await expect(page.locator('[data-testid="practice-tab"]')).toHaveCount(0);
  await expect(page.locator('[data-testid="runway"]')).toHaveCount(0);
  await page.locator('[data-testid="practice-view-tab"]').click();
  await expect(page.locator('[data-testid="practice-tab"]')).toBeVisible();
  await expect(page.locator('[data-testid="practice-neck"]')).toHaveCount(0);
  // V goes round: tab to neck.
  await page.keyboard.press("v");
  await expect(page.locator('[data-testid="practice-view-neck"]')).toHaveAttribute("aria-checked", "true");
  await expect(page.locator('[data-testid="practice-neck"]')).toBeVisible();

  await openShot(page, "session-runway-playing", WIDE);
  await expect(page.locator('[data-testid="practice-view-neck"]')).toBeDisabled();
  await expect(page.locator('[data-testid="practice-view-runway"]')).toBeDisabled();
  await expect(page.locator('[data-testid="practice-view-tab"]')).toBeDisabled();
});

test("the neck view hides the tab while a Take runs, and leads note by note", async ({ page }) => {
  await openShot(page, "session-playing", WIDE);
  await expect(page.locator('[data-testid="practice-tab"]')).toHaveCount(0);
  await expect(page.locator('[data-testid="runway"]')).toHaveCount(0);
  await expect(page.locator('[data-testid="practice-beats"] i')).toHaveCount(4);
  const notes = await page.evaluate(() => window.__NECK__?.current?.getSnapshot().notes ?? []);
  expect(notes.some((n: { kind: string }) => n.kind === "now"), "a NOW on the neck").toBe(true);
});
