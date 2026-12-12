import { test, expect, type Page } from "@playwright/test";
import { openShot, MOBILE_URL, optInNeck3d } from "./fits";
import { installPerf, samplePerf, type PerfSample } from "./perf";

// About the 3D neck, which a player opts in to since w3-neck ("Realistic neck"): this spec opts in,
// except where a title says "[default]": the picture a player who never chose gets (final panel T3).
test.beforeEach(({ page }, info) => (info.title.includes("[default]") ? undefined : optInNeck3d(page)));

/**
 * Smoothness, held (the pass of 2026-11-19; the survey behind it is
 * `smooth-measure.spec.ts`, its numbers in `plans/HANDOFF-smooth.md`).
 *
 * What a running Take may not do to the frame it shares with the click's
 * visuals: hold the main thread for a long task, redraw what did not change,
 * restart an animation with a forced reflow, or let the lane fall behind the display. And what
 * the screens around it may not do: build the 3D engine in the frame a
 * Session opens on.
 *
 * Written for a busy machine (see README, "When the machine is busy"):
 *
 * - Nothing here is a count over a second of wall clock. Renders are counted
 *   per commit, the lane's frames per frame the page got, and a long task is
 *   looked for in the best of three windows: load can add a long task to a
 *   window, it cannot take one out.
 * - The running neck is measured twice here. In 3D, as every machine with a
 *   GPU draws it: SwiftShader draws it on the CPU, which makes any wait the
 *   page does on the GPU (a shader's first use, a read-back) a long task
 *   that is easy to see. A GPU pays the same waits, smaller, and ANGLE on
 *   D3D11 pays a shader compile at first draw. And flat, which is what the
 *   app itself picks on SwiftShader. `YAMES_TAKE_NECK_CHECK=hardware-3d`
 *   measures the 3D neck on the machine's GPU instead (D3D11 on Windows,
 *   Vulkan elsewhere); `forced-software-3d` or `player-software` runs one.
 *   (fw-neckperf, 2026-11-27: a4f76752 had replaced the 3D run with the flat
 *   one, which is how a 52 ms long task in it went away. That task was the
 *   strings' vibration shader linked in the first Take frame that showed it.)
 */
type NeckRun = "forced-software-3d" | "player-software" | "hardware-3d";
const NECK_RUNS: Record<string, NeckRun[]> = {
  software: ["forced-software-3d", "player-software"],
  "forced-software-3d": ["forced-software-3d"],
  "player-software": ["player-software"],
  "hardware-3d": ["hardware-3d"],
};
const neckEnv = process.env.YAMES_TAKE_NECK_CHECK ?? "software";
if (!NECK_RUNS[neckEnv]) throw new Error(`Unknown YAMES_TAKE_NECK_CHECK: ${neckEnv}`);
const neckRuns = NECK_RUNS[neckEnv];
const onGpu = neckEnv === "hardware-3d";
test.use({
  launchOptions: {
    args: onGpu
      ? process.platform === "win32"
        ? ["--use-gl=angle", "--use-angle=d3d11"]
        : ["--use-angle=vulkan", "--enable-features=Vulkan", "--ignore-gpu-blocklist"]
      : ["--use-gl=angle", "--use-angle=swiftshader", "--enable-unsafe-swiftshader"],
  },
});

const WIDE = { width: 1400, height: 900 };
const PHONE = { width: 390, height: 844 };
const WINDOW_MS = 2500;

/**
 * Renders of a component by its name, however the dev build spelled it.
 * `export const X = memo(function X …)` is served with the inner function
 * renamed `X2` (the module already has an `X`), so a count read under `X`
 * alone stays 0 whatever the component does.
 */
function rendersOf(s: PerfSample, name: string): number {
  return Object.entries(s.renders)
    .filter(([n]) => n === name || new RegExp(`^${name}\\d+$`).test(n))
    .reduce((sum, [, v]) => sum + v, 0);
}

/** Up to three windows of a running scene; the one with the fewest long tasks. */
async function bestWindow(page: Page, during?: () => Promise<void>): Promise<PerfSample> {
  let best: PerfSample | null = null;
  for (let i = 0; i < 3; i++) {
    const s = await samplePerf(page, WINDOW_MS, during);
    if (!best || s.longTasks < best.longTasks) best = s;
    if (s.longTasks === 0) break;
  }
  return best!;
}

/** The Take's big button has switched to End take. */
async function takeRunning(page: Page) {
  await expect(page.locator('[data-testid="session-take"]')).toHaveAttribute("data-phase", "playing", { timeout: 30_000 });
}

/** Only song-bar reports advance this count. The tab cursor also moves between reports. */
async function nextTakeBar(page: Page) {
  const completed = () => page.evaluate(() => {
    const bars = document.querySelector('[data-testid="session-take"][data-phase="playing"] [data-testid="session-live-bars"]');
    return Number.parseInt(bars?.textContent ?? "", 10);
  });
  const bar = await completed();
  expect(bar, "the playing Tab Take shows its completed bar count").toBeGreaterThanOrEqual(0);
  await expect.poll(completed, {
    timeout: 12_000, message: "the playing Tab Take receives a later song bar from the engine",
  }).toBeGreaterThan(bar);
}

async function expectTakeNeck(page: Page, run: NeckRun) {
  const stage = page.getByTestId("neck-stage");
  const canvas = page.locator("canvas.neck-stage-canvas");
  if (run === "player-software") {
    await expect(stage).toHaveAttribute("data-mode", "fallback");
    const board = page.getByTestId("session-take").getByTestId("neck-fallback").locator('svg[role="img"]');
    await expect(board).toBeVisible();
    await expect(board.locator('[data-testid="fret-dot"]:visible').first()).toBeVisible();
    await expect(canvas).toBeHidden();
    return;
  }
  try {
    await expect(stage).toHaveAttribute("data-mode", "3d");
  } catch (e) {
    // Say why: the frame-time guard's verdict, or the engine's error.
    const why = await page.evaluate(() => {
      const c = window.__NECK__?.current;
      return JSON.stringify({ mode: c?.mode, probe: c?.lastProbe ?? null, errors: c?.errors ?? [] });
    });
    throw new Error(`the 3D neck is not up during the Take: ${why}\n${String(e)}`);
  }
  await expect(canvas).toBeVisible();
  await expect.poll(() => page.evaluate(() => {
    const c = window.__NECK__?.current;
    const slot = c?.getSnapshot().slot?.getBoundingClientRect();
    if (!c || !slot || c.frames === 0) return false;
    return c.getSnapshot().notes.some(note => {
      const dot = c.project(note.string, note.fret);
      return dot && dot.r > 0 && dot.x >= slot.left && dot.x <= slot.right && dot.y >= slot.top && dot.y <= slot.bottom;
    });
  }), "a 3D note projects inside the playing fretboard").toBe(true);
}

async function neckAdapter(page: Page): Promise<string> {
  return page.evaluate(() => {
    const board = document.querySelector<HTMLCanvasElement>("canvas.neck-stage-canvas");
    const gl = (board ?? document.createElement("canvas")).getContext("webgl2");
    if (!gl) return "unavailable";
    const info = gl.getExtension("WEBGL_debug_renderer_info");
    const name = String(gl.getParameter(info?.UNMASKED_RENDERER_WEBGL ?? gl.RENDERER));
    if (!board) gl.getExtension("WEBGL_lose_context")?.loseContext();
    return name;
  });
}

/**
 * The WebGL calls that wait for a shader program to finish linking: three
 * makes them the first time a program draws (`onFirstUse`: its logs, its
 * uniforms). None may come once the stage shows the 3D neck, so none can
 * fall in a Take frame: the engine draws every program once as it is built
 * (`StageEngine.warm`). Counted from the moment the stage says "3d", not from
 * the first window: the Take's first vibrating string can come before that.
 */
async function countProgramFirstUse(page: Page) {
  await page.addInitScript(() => {
    const w = window as unknown as { __GL_FIRST_USE__: Array<[string, number]>; __NECK_3D_AT__: number | null };
    w.__GL_FIRST_USE__ = [];
    w.__NECK_3D_AT__ = null;
    new MutationObserver(() => {
      if (w.__NECK_3D_AT__ === null && document.querySelector('[data-testid="neck-stage"][data-mode="3d"]')) w.__NECK_3D_AT__ = performance.now();
    }).observe(document, { subtree: true, attributes: true, attributeFilter: ["data-mode"], childList: true });
    const proto = WebGL2RenderingContext.prototype as unknown as Record<string, (...a: unknown[]) => unknown>;
    for (const name of ["getActiveUniform", "getProgramInfoLog", "getShaderInfoLog"]) {
      const orig = proto[name];
      proto[name] = function (this: unknown, ...a: unknown[]) {
        w.__GL_FIRST_USE__.push([name, performance.now()]);
        return orig.apply(this, a);
      };
    }
  });
  /** The waits since the stage first said "3d", and how many came before. */
  return () => page.evaluate(() => {
    const w = window as unknown as { __GL_FIRST_USE__: Array<[string, number]>; __NECK_3D_AT__: number | null };
    const at = w.__NECK_3D_AT__;
    if (at === null) return { before: -1, after: ["the stage never said 3d"] };
    return { before: w.__GL_FIRST_USE__.filter(([, t]) => t < at).length, after: w.__GL_FIRST_USE__.filter(([, t]) => t >= at).map(([n]) => n) };
  });
}

/** A note played, as an onset lights it during a Take: the string vibrates, and a flash goes off. */
async function playANote(page: Page) {
  await page.evaluate(() => window.__NECK__?.current?.pluck(3, 5, "now"));
  await page.waitForTimeout(400);
  await page.evaluate(() => window.__NECK__?.current?.pluck(1, 3, "tone"));
}

const TAKES: Array<{ scene: string; phone?: boolean; what: string; neck?: NeckRun }> = [
  ...neckRuns.map((neck) => ({ scene: "session-playing", what: neck === "player-software" ? "the neck, flat" : "the neck", neck })),
  // The default picture, no opt-in (w3-neck): the Runway, and the Neck view's flat neck.
  { scene: "session-runway-playing", what: "the runway [default]" },
  { scene: "session-playing", what: "the neck flat, never opted in [default]", neck: "player-software" },
  { scene: "session-runway-playing", what: "the runway" },
  { scene: "session-playing-tab", what: "the tab" },
  { scene: "phone-session-playing", phone: true, what: "the tab, on a phone" },
  { scene: "phone-session-runway-playing", phone: true, what: "the runway, on a phone" },
];

for (const build of ["desktop", "phone"] as const) {
  test.describe(`a running Take, ${build}`, () => {
    if (build === "phone") test.use({ baseURL: MOBILE_URL, viewport: PHONE, isMobile: true, hasTouch: true });
    for (const take of TAKES.filter((t) => !!t.phone === (build === "phone"))) {
      test(`${take.scene}: no long task, and nothing redrawn that did not change (${take.what})`, async ({ page }) => {
        test.slow();
        const neck = take.neck;
        if (neck && neck !== "forced-software-3d") {
          // shots/main.tsx enables software 3D for screenshots. Keep the
          // player's default in this performance check, on either adapter.
          await page.addInitScript(() => {
            Object.defineProperty(window, "__YAMES_ALLOW_SOFTWARE_GL__", { get: () => false, set() {} });
          });
        }
        const firstUse = neck && neck !== "player-software" ? await countProgramFirstUse(page) : null;
        await installPerf(page, { countRenders: true });
        await openShot(page, take.scene, take.phone ? PHONE : WIDE);
        await takeRunning(page);
        if (neck) await expectTakeNeck(page, neck);
        // A quiet tab can still say End take while the next song report is due.
        // Keep each timed window open until the player also sees a bar advance.
        const tab = take.scene === "session-playing-tab" || take.scene === "phone-session-playing";
        const s = await bestWindow(page, tab ? () => nextTakeBar(page) : firstUse ? () => playANote(page) : undefined);
        if (tab) await takeRunning(page);
        if (neck) {
          await takeRunning(page);
          await expectTakeNeck(page, neck);
          const renderer = await neckAdapter(page);
          if (neck === "hardware-3d") {
            expect(renderer).toMatch(process.platform === "win32"
              ? /\b(NVIDIA|AMD|Intel|Qualcomm|Adreno|ATI)\b.*\b(?:Direct3D|D3D)11\b/i
              : /\b(NVIDIA|AMD|Intel|Qualcomm|Adreno|ATI)\b.*\bVulkan\b/i);
            expect(renderer).not.toMatch(/SwiftShader|WARP|Basic Render|software/i);
          } else {
            expect(renderer).toMatch(/SwiftShader/i);
          }
          console.log(`Take neck ${neck}: ${renderer}; ${s.longTasks} long tasks, longest ${s.longTaskMaxMs} ms, ${s.commits} commits`);
          if (firstUse) {
            const waits = await firstUse();
            expect(waits.after, "no shader program is first used once the 3D neck is up (a link wait in a Take frame)").toEqual([]);
            expect(waits.before, "the engine's programs were linked as it was built").toBeGreaterThan(0);
          }
        }

        // 1. The main thread is never held for a frame budget three times over.
        expect(s.longTasks, `long tasks in the best of three windows (longest ${s.longTaskMaxMs} ms)`).toBe(0);

        // 2. A commit per report from the engine, and not many times that: at
        //    80 BPM in sixteenths the engine reports about five times a second
        //    and the lights follow each note (nine commits a second measured).
        expect(s.commits, "the Take is running: React commits as the engine reports").toBeGreaterThan(0);
        expect(s.commits / (s.ms / 1000), `${s.commits} commits in ${s.ms} ms`).toBeLessThan(24);

        // 3. The tab's notes are drawn once, not at every beat. Before the
        //    pass every `Segment` on screen re-rendered with each commit
        //    (thirty `TechMarks` nine times a second).
        const marks = s.renders.TechMarks ?? 0;
        expect(marks, `TechMarks rendered ${marks} times in ${s.commits} commits`).toBeLessThanOrEqual(s.commits * 4);

        // 4. The overview strip under the neck changes with the notes, not with the shell.
        const strip = s.renders.OverviewStrip ?? 0;
        expect(strip, `OverviewStrip rendered ${strip} times in ${s.commits} commits`).toBeLessThanOrEqual(Math.ceil(s.commits * 0.75));

        // 5. The lane moves on every frame the page gets (this webview is not
        //    one held to 30, and the fallback has not been given cause).
        if (/runway/.test(take.scene)) {
          expect(s.runwayFrames, "the lane is moving").toBeGreaterThan(10);
          expect(s.runwayFrames / s.frames, `${s.runwayFrames} lane frames in ${s.frames} page frames`).toBeGreaterThan(0.45);
        }
      });
    }
  });
}

/*
 * The coach's order during a Take (DESIGN 3.4): rendered once, as the Take
 * starts, and never again while it runs. It reads no beat and no count, so
 * the commits the engine's reports cause must not reach it; nor may the
 * coach's note, which has no business on a running screen at all.
 */
// c4c: and when the order is the cue the last Take chose, the same, on the neck and on the runway.
// (The neck's was missing: the harness hurried the Take after Go again too, so it was over before the
// scene returned. It runs at its tempo now; pol1.)
for (const scene of ["coach-take-order", "coach-take-order-runway", "coach-next-order", "coach-next-order-runway"]) {
  test(`${scene}: the coach's line and note never commit during a running Take`, async ({ page }) => {
    test.slow();
    await installPerf(page, { countRenders: true });
    await openShot(page, scene, WIDE);
    await takeRunning(page);
    await expect(page.locator('[data-testid="coach-order"]')).toBeVisible();
    const s = await samplePerf(page, WINDOW_MS);
    expect(s.commits, "the Take is running: React commits as the engine reports").toBeGreaterThan(0);
    expect(s.renders.TakeOrder ?? 0, `TakeOrder rendered in ${s.commits} commits`).toBe(0);
    expect(s.renders.CoachNote ?? 0, `CoachNote rendered in ${s.commits} commits`).toBe(0);
    expect(s.renders.CoachLine ?? 0, `CoachLine rendered in ${s.commits} commits`).toBe(0);
    // w3-attempt v3 item 9: the transport cluster (memo, primitive props) holds still while the Take runs.
    const cluster = rendersOf(s, "TransportCluster");
    expect(cluster, `TransportCluster rendered ${cluster} times in ${s.commits} commits`).toBe(0);
  });
}

/*
 * The loop (coach leg c1c; DESIGN 4.2, "Loop a bar"): a per-beat screen like
 * a Take, held to the same rules, and the coach's note (which it does not
 * show) never commits under it.
 */
test("coach-loop: a loop running holds a Take's rules, and the coach's note never commits", async ({ page }) => {
  test.slow();
  await installPerf(page, { countRenders: true });
  await openShot(page, "coach-loop", WIDE);
  await expect(page.locator('[data-testid="session-loop-screen"]')).toHaveAttribute("data-phase", "looping", { timeout: 30_000 });
  const s = await bestWindow(page);
  expect(s.longTasks, `long tasks in the best of three windows (longest ${s.longTaskMaxMs} ms)`).toBe(0);
  expect(s.commits, "the loop is running: React commits as the engine reports").toBeGreaterThan(0);
  expect(s.commits / (s.ms / 1000), `${s.commits} commits in ${s.ms} ms`).toBeLessThan(24);
  const strip = s.renders.OverviewStrip ?? 0;
  expect(strip, `OverviewStrip rendered ${strip} times in ${s.commits} commits`).toBeLessThanOrEqual(Math.ceil(s.commits * 0.75));
  expect(s.renders.CoachNote ?? 0, `CoachNote rendered in ${s.commits} commits`).toBe(0);
  expect(s.renders.CoachLine ?? 0, `CoachLine rendered in ${s.commits} commits`).toBe(0);
  // w3-attempt v3 item 9: the loop's cluster holds still too.
  const cluster = rendersOf(s, "TransportCluster");
  expect(cluster, `TransportCluster rendered ${cluster} times in ${s.commits} commits`).toBe(0);
});

/*
 * "Hear bar N: yours, then the demo" (coach leg c5b2): while the player's
 * bar plays nothing renders per frame. The chip's words change at the press
 * and at the boundary between the halves, nothing in between; and during a
 * Take the chip is not in the page at all.
 */
test("hear-back: the player's bar plays without a commit per frame, and a Take has no chip", async ({ page }) => {
  test.slow();
  await installPerf(page, { countRenders: true });
  await openShot(page, "session-between", WIDE, "ember", { hearBack: "1" });
  const chip = page.locator('[data-testid="coach-hear-back"]');
  await expect(chip).toBeVisible({ timeout: 30_000 });
  // The result screen's own commits (the Session's clock) with nothing playing: the baseline.
  const quiet = await samplePerf(page, 700);
  await chip.click();
  await expect(chip).toHaveText(/^Yours: bar \d+(?: of the tune, round \d+)? · Stop$/);
  // The harness's bar lasts 1.2 s; this window sits inside it, after the press's own commit.
  const s = await samplePerf(page, 700);
  expect(
    s.commits,
    `${s.commits} commits while the player's bar played, ${quiet.commits} on the quiet result`,
  ).toBeLessThanOrEqual(quiet.commits + 2);
  expect(
    rendersOf(s, "CoachNote"),
    `CoachNote rendered ${rendersOf(s, "CoachNote")} times while it played, ${rendersOf(quiet, "CoachNote")} quiet`,
  ).toBeLessThanOrEqual(rendersOf(quiet, "CoachNote") + 2);
  await expect(chip).toHaveText(/^Hear bar \d+(?: of the tune, round \d+)?: yours, then the demo$/, {
    timeout: 30_000,
  });

  await openShot(page, "session-playing", WIDE, "ember", { hearBack: "1" });
  await takeRunning(page);
  await expect(page.locator('[data-testid="coach-hear-back"]')).toHaveCount(0);
});

test("the lane keeps the display's beat: a frame for every frame, or exactly every other", async ({ page }) => {
  test.slow();
  await installPerf(page);
  await openShot(page, "session-runway-playing", WIDE, "ember", { takefps: "120" });
  await takeRunning(page);
  // Forced to the display's rate (`?takefps`), so a machine too busy to hold
  // it cannot trip the fallback mid-measure: then every page frame moves the lane.
  const s = await samplePerf(page, WINDOW_MS);
  expect(s.runwayFrames / s.frames, `${s.runwayFrames} lane frames in ${s.frames} page frames`).toBeGreaterThan(0.9);

  await openShot(page, "session-runway-playing", WIDE, "ember", { takefps: "30" });
  await takeRunning(page);
  const low = await samplePerf(page, WINDOW_MS);
  // Held to 30 on a 60 Hz page: every other frame, never more.
  expect(low.runwayFrames / low.frames, `${low.runwayFrames} lane frames in ${low.frames} page frames at 30`).toBeLessThan(0.62);
  expect(low.runwayFrames, "the lane still moves at 30").toBeGreaterThan(10);
});

test("Ask commits nothing during a running Take: the Ask key there is one static label", async ({ page }) => {
  test.slow();
  /*
   * DESIGN 3.4 (leg c2a1): nothing of Ask exists while a Take runs. The key
   * pressed then shows "Ask opens after this Take" in the bar, once, and the
   * panel itself is not mounted, so it cannot render with the shell at each
   * report from the engine.
   */
  /*
   * hd1: it waits on states, not on time. Under load the three windows of
   * `bestWindow` could outlast the Take, and once the Take ends Ask opens as
   * the bar promised, which read as "rendered during the Take". Now every
   * window measured begins and ends with the Take playing (one that the Take
   * ended in is thrown away), the counts of the DOM are read while it plays,
   * and AskPanel's renders are summed over every window kept, not read from
   * the best one alone. When the Take ends before the three windows the old
   * test had and none was free of long tasks, the scene is opened again (three
   * openings at most) for the rest of the three: never more windows than
   * before, only every one of them inside a running Take.
   */
  await installPerf(page, { countRenders: true });
  let best: PerfSample | null = null;
  let askRenders = 0;
  let windows = 0;
  const seen: string[] = [];
  for (let opening = 0; opening < 3; opening++) {
    await openShot(page, "session-playing", WIDE);
    await takeRunning(page);
    await page.keyboard.press("Shift+Slash");
    await expect(page.locator('[data-testid="session-coach-ask-later"]')).toBeVisible({ timeout: 30_000 });
    // The press's own commit is over: two frames have been drawn since.
    await page.evaluate(() => new Promise<void>((r) => requestAnimationFrame(() => requestAnimationFrame(() => r()))));
    if ((await takePhase(page)) !== "playing") continue;
    expect(await page.locator(".ask-panel").count(), "the Ask panel is mounted during the Take").toBe(0);
    expect(await page.locator('[data-testid="session-coach-ask"]').count(), "an Ask button in the bar during the Take").toBe(0);
    const kept = await windowsInTake(page, 3 - windows);
    windows += kept.windows.length;
    seen.push(`opening ${opening + 1}: ${kept.windows.map((w) => w.longTasks).join(",") || "-"}${kept.ended ? " (Take ended)" : ""}`);
    for (const s of kept.windows) {
      askRenders += s.renders.AskPanel ?? 0;
      if (!best || s.longTasks < best.longTasks) best = s;
    }
    // Done at a window free of long tasks, or at the old test's three windows
    // in all: never more chances than it had, only all of them inside a Take.
    if ((best && best.longTasks === 0) || windows >= 3) break;
  }
  expect(best, "no measuring window began and ended inside the Take, in three openings of the scene").not.toBeNull();
  const s = best!;
  expect(s.commits, "the Take is running").toBeGreaterThan(0);
  expect(askRenders, `the Ask panel rendered during the Take (${windows} windows)`).toBe(0);
  expect(s.longTasks, `long tasks in the best of ${windows} windows (longest ${s.longTaskMaxMs} ms; ${seen.join("; ")})`).toBe(0);
});

/** What the Take's big button says it is doing. */
function takePhase(page: Page): Promise<string | null> {
  return page.locator('[data-testid="session-take"]').getAttribute("data-phase");
}

/**
 * `bestWindow`'s windows, held inside the Take: up to `most`, each kept only
 * when the Take was still playing as it ended (it was as the first began, and
 * none is taken after one the Take ended in); it stops early at a window free
 * of long tasks, as `bestWindow` does.
 */
async function windowsInTake(page: Page, most: number): Promise<{ windows: PerfSample[]; ended: boolean }> {
  const windows: PerfSample[] = [];
  for (let i = 0; i < most; i++) {
    const s = await samplePerf(page, WINDOW_MS);
    if ((await takePhase(page)) !== "playing") return { windows, ended: true };
    windows.push(s);
    if (s.longTasks === 0) break;
  }
  return { windows, ended: false };
}

/** A memoized component keeps its hook list when React skips its render. */
async function watchComponentRenders(page: Page, selector: string, name: string) {
  const probe = await page.locator(selector).evaluateHandle((element, name) => {
    type Fiber = { type: unknown; return: Fiber | null; alternate: Fiber | null; memoizedState: unknown };
    const key = Object.keys(element).find(key => key.startsWith("__reactFiber$"));
    let fiber = key ? (element as unknown as Record<string, Fiber>)[key] : null;
    const expected = new RegExp(`^${name}\\d*$`);
    while (fiber && !(typeof fiber.type === "function" && expected.test(fiber.type.name))) fiber = fiber.return;
    if (!fiber) throw new Error(`Could not find ${name}'s React fiber`);
    const component = fiber;
    const original = new Set([component.memoizedState, component.alternate?.memoizedState]);
    return () => [component.memoizedState, component.alternate?.memoizedState].some(
      state => state !== undefined && !original.has(state),
    );
  }, name);
  return () => probe.evaluate(changed => changed());
}

/** Wait for the running drill to light a different beat on screen. */
async function nextDrillBeat(page: Page) {
  const active = ".drill-beat-dots .drill-dot.active";
  const previous = await page.locator(active).elementHandle({ timeout: 12_000 });
  try {
    await page.waitForFunction(({ previous, active }) => {
      const dot = document.querySelector(active);
      return !!dot && dot !== previous;
    }, { previous, active }, { timeout: 12_000 });
  } finally {
    await previous.dispose();
  }
}

test("the open Ask panel on a tool screen does not re-render with the beat", async ({ page }) => {
  test.slow();
  /*
   * Review of leg c2a1: the tools' coach inside Ask was a new element at
   * every render of the shell, which re-renders at every report from the
   * engine, so the panel's `memo` did nothing. The drill is climbing, the
   * click playing, Ask open over it: the shell commits, the panel does not.
   * (Since c2a2 the tools' coach is not in Ask at all; this still holds the
   * panel's own `memo`.)
   */
  await installPerf(page, { countRenders: true });
  await openShot(page, "drill", WIDE);
  await page.locator(".rail-footer .rail-action").first().click();
  await expect(page.locator(".ask-panel")).toBeVisible();
  await expect(page.locator(".transport-play.playing")).toBeVisible();
  await nextDrillBeat(page);
  const rendered = await watchComponentRenders(page, ".ask-panel", "AskPanel");
  // A busy browser can deliver two beats more than 2.5 seconds apart. Count
  // every commit from the start of the sample through two visible advances.
  const s = await samplePerf(page, WINDOW_MS, async () => {
    await nextDrillBeat(page);
    await nextDrillBeat(page);
  });
  expect(s.commits, "the click is playing: the shell commits as the engine reports").toBeGreaterThan(0);
  expect(await rendered(), `AskPanel rendered in ${s.commits} commits`).toBe(false);
  expect(rendersOf(s, "AskPanel"), `AskPanel counted in ${s.commits} commits`).toBe(0);
  await page.getByTestId("ask-tab-notebook").click();
  await expect(page.getByTestId("ask-tab-notebook")).toHaveAttribute("aria-selected", "true");
  await expect.poll(rendered, { message: "AskPanel renders when its own tab changes" }).toBe(true);
});

test("the tools' coach under the stage does not re-render with the beat while Listen is on", async ({ page }) => {
  test.slow();
  /*
   * Leg c2a2: `ToolCoach` sits under every tool's stage, inside the shell
   * that re-renders at each report from the engine. It is `memo` and none of
   * its props change at a beat, so with the click playing and Listen on the
   * shell commits and it does not. Listen first, then the click, the way a
   * player does it (the metronome: its tempo stays put, so no settings change
   * opens a new run under the sample).
   */
  await installPerf(page, { countRenders: true });
  await openShot(page, "metronome", WIDE);
  const listen = page.locator('[data-testid="transport-listen"]');
  await listen.click();
  await expect(listen).toHaveAttribute("aria-checked", "true");
  await expect(page.locator('[data-testid="tool-coach"]')).toBeVisible();
  await page.locator(".transport-play").click();
  await expect(page.locator(".transport-play.playing")).toBeVisible();
  // The run's own start (`runStartedAt`) and the status chip's "playing" are
  // one render each, as the click starts; let them land before sampling.
  await page.waitForTimeout(1200);
  /*
   * Asked of ToolCoach's own fiber, not of `perf.ts`'s commit walk: that walk
   * does not reach the shell's main content (it counts the Transport 0 times
   * in a window where its bar count visibly changes), so a 0 from it here
   * would prove nothing. A function component that renders gets a new hook
   * list; one that `memo` bails out of keeps the one it had. So: the hook
   * lists on the fiber pair before the window, and after it.
   */
  const rendered = await watchComponentRenders(page, '[data-testid="tool-coach"]', "ToolCoach");
  const s = await samplePerf(page, WINDOW_MS);
  expect(s.commits, "the click is playing: the shell commits as the engine reports").toBeGreaterThan(0);
  expect(await rendered(), `ToolCoach rendered during ${s.commits} commits of the shell`).toBe(false);
  expect(rendersOf(s, "ToolCoach"), `ToolCoach counted in ${s.commits} commits`).toBe(0);
  // And the check can fail: turning Listen off is a change ToolCoach renders for.
  await page.locator('[data-testid="transport-listen"]').click();
  await expect(page.locator('[data-testid="transport-listen"]')).toHaveAttribute("aria-checked", "false");
  await expect.poll(rendered, { message: "ToolCoach renders when Listen goes off" }).toBe(true);
});

test("the level meter pulses without reading the layout", async ({ page }) => {
  test.slow();
  /*
   * It restarted its pulse with "attribute off, read offsetWidth, attribute
   * on" at every note heard: a style-and-layout pass over the whole Take
   * screen each time, the top of the profile of a running Take. It plays an
   * `el.animate` now. Asked of the read itself, by who made it, because the
   * count of layouts a second moves with how many frames a busy machine
   * gives the page (0.16 to 0.55 a commit for one build, measured), and a
   * gate that moves with the machine is not one.
   */
  await page.addInitScript(() => {
    const w = window as unknown as { __METER_READS__: number };
    w.__METER_READS__ = 0;
    const d = Object.getOwnPropertyDescriptor(HTMLElement.prototype, "offsetWidth")!;
    Object.defineProperty(HTMLElement.prototype, "offsetWidth", {
      configurable: true,
      get(this: HTMLElement) {
        if (this.classList?.contains("live-level") || /LiveLevelBars/.test(String(new Error().stack ?? ""))) w.__METER_READS__ += 1;
        return d.get!.call(this);
      },
    });
  });
  await openShot(page, "session-playing", WIDE);
  await takeRunning(page);
  // The meter is on screen and has pulsed: notes have been heard and lit.
  await expect(page.locator(".live-level").first()).toBeVisible();
  await page.waitForFunction(() => document.querySelectorAll(".live-level[data-pulse]").length > 0, undefined, { timeout: 20_000 });
  await page.waitForTimeout(1500);
  expect(await page.evaluate(() => (window as unknown as { __METER_READS__: number }).__METER_READS__)).toBe(0);
});

test("the 3D neck is ready before the first Start: a Session does not open on the engine being built", async ({ page }) => {
  test.slow();
  await openShot(page, "today-returning", WIDE);
  // Today has no neck on it. Idle, it gets the engine ready all the same.
  expect(await page.evaluate(() => window.__NECK__?.current?.getSnapshot().view.kind)).toBe("hidden");
  await page.waitForFunction(() => window.__NECK__?.current?.mode === "3d", undefined, { timeout: 30_000 });
  // Ready, and drawing nothing: rule 1 holds on a calm screen.
  const frames = await page.evaluate(() => window.__NECK__!.current!.frames);
  await page.waitForTimeout(600);
  expect(await page.evaluate(() => window.__NECK__!.current!.frames), "frames drawn with no neck on screen").toBe(frames);
  expect(await page.evaluate(() => window.__NECK__!.current!.scheduler.active)).toBe(false);
  // And the same engine is the one the Session draws with.
  await page.locator('[data-testid="today-start"]').click();
  await page.waitForFunction(() => window.__NECK__?.current?.getSnapshot().view.kind === "zoom", undefined, { timeout: 15_000 });
  expect(await page.evaluate(() => window.__NECK__!.current!.mode)).toBe("3d");
});

// The other half of that promise, "a tool never loads the 3D engine", is in neck.spec.ts: it needs
// none of this file's launch arguments, and on the Windows PC they cost it its page load (leg smooth405).
