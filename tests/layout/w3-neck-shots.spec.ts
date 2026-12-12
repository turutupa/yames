import fs from "node:fs";
import path from "node:path";
import { test, expect, type Page } from "@playwright/test";

/**
 * Pictures, not a gate: the readability study of the Take's three pictures
 * (wave 3, w3-neck). The same moment of a Take on the 3D neck (an opt-in
 * since w3-neck: `?neck3d=on`), the flat neck (the true default, what a new
 * player sees), the Runway and the Tab, for a scale, a chord change and a fast
 * passage, at 1280x800 and at 2560x1440 (deviceScaleFactor 1: the owner's
 * 32-inch monitor), in Ember, Obsidian and Ivory.
 *
 * Skipped unless `W3_NECK_SHOTS_DIR` names where to write them (never a fixed
 * path). Each picture is `<dir>/<view>-<exercise>-<theme>-<width>.png`, with a
 * `.json` beside it of what the page says it drew there (markers, labels,
 * fonts, colours, the stage's projection) for the measuring step.
 * `W3_NECK_ONLY=neck3d-scale-ember-1280` (a comma list of substrings) narrows
 * the run.
 *
 * The moment is deterministic: Playwright's clock is installed before the page
 * loads, paused once the Take runs, and stepped to the Take's beat 7 (the
 * song's fourth after the four of the count-in), then 60 ms on. Every timer, frame and `performance.now`
 * the page sees is that clock's, so each view is photographed at the same
 * place in the same Take.
 */
const dir = process.env.W3_NECK_SHOTS_DIR;
const only = process.env.W3_NECK_ONLY?.split(",").filter(Boolean);

const VIEWS = ["neck3d", "neckflat", "runway", "tab"] as const;
const EXERCISES = ["scale", "chords", "fast", "scalerun"] as const;
const THEMES = ["ember", "obsidian", "ivory"] as const;
const SIZES = [
  { width: 1280, height: 800 },
  { width: 2560, height: 1440 },
];
/** The Take's beat (from its start, the count-in's four included) the photograph is taken on. */
const AT_BEAT = 7;

const scene = (view: (typeof VIEWS)[number], ex: (typeof EXERCISES)[number]) =>
  `w3-${view.startsWith("neck") ? "neck" : view}-${ex}-playing`;

test.use({ deviceScaleFactor: 1 });

/** Everything the page can say about the picture, in one task, while the clock is paused. */
async function measure(page: Page) {
  return page.evaluate(() => {
    const r = (el: Element) => {
      const b = el.getBoundingClientRect();
      return { x: b.x, y: b.y, w: b.width, h: b.height };
    };
    // Ink height of a digit per px of font-size, for a face and weight, from the browser's own metrics.
    const ink = (family: string, weight: string) => {
      const c = document.createElement("canvas").getContext("2d")!;
      c.font = `${weight} 100px ${family}`;
      const m = c.measureText("0123456789");
      const x = c.measureText("x");
      return { digit: (m.actualBoundingBoxAscent + m.actualBoundingBoxDescent) / 100, xHeight: x.actualBoundingBoxAscent / 100 };
    };
    const textInfo = (el: Element) => {
      const cs = getComputedStyle(el);
      const fs = parseFloat(cs.fontSize);
      const k = ink(cs.fontFamily, cs.fontWeight);
      return {
        text: (el.textContent || "").trim(),
        rect: r(el),
        fontSize: fs,
        family: cs.fontFamily,
        weight: cs.fontWeight,
        color: cs.color,
        fill: cs.fill,
        digitPx: fs * k.digit,
        opacity: cs.opacity,
      };
    };
    const rootVar = (n: string) => getComputedStyle(document.documentElement).getPropertyValue(n).trim();
    const c = window.__NECK__?.current;
    const out: Record<string, unknown> = {
      viewport: { w: window.innerWidth, h: window.innerHeight },
      mode: c?.mode ?? "none",
      // What the stage logged (a lost context, a fallback), and whether the GL context is alive now.
      stageErrors: (c as unknown as { errors?: string[] } | undefined)?.errors ?? [],
      glLost: [...document.querySelectorAll("canvas")].filter((el) => el.getBoundingClientRect().width > 0).map((el) => {
        const gl = (el as HTMLCanvasElement).getContext("webgl2") as WebGL2RenderingContext | null;
        return gl ? gl.isContextLost() : null;
      }),
      numFont: rootVar("--font-num"),
      numInk: ink(rootVar("--font-num") || "sans-serif", "700"),
      numInk500: ink(rootVar("--font-num") || "sans-serif", "500"),
    };
    const pick = (sel: string) => document.querySelector(sel);
    for (const [k, sel] of Object.entries({
      practiceNeck: '[data-testid="practice-neck"]',
      runway: '[data-testid="runway"]',
      runwayLanes: ".runway-lanes",
      tab: '[data-testid="practice-tab"]',
      tabStaff: ".tabstrip-staff",
      fretstrip: ".practice-fretstrip",
      neckStrip: '[data-testid="neck-strip"]',
      fallback: '[data-testid="neck-fallback"]',
      runwayNeck: "[data-runway-neck]",
      ring: ".practice-ring",
      nextTag: '[data-testid="practice-next-tag"]',
      session: '[data-testid="session"]',
    })) {
      const el = pick(sel);
      if (el) out[k] = { rect: r(el), visible: getComputedStyle(el).visibility === "visible" && getComputedStyle(el).display !== "none" };
    }
    const canvas = [...document.querySelectorAll("canvas")].map((el) => ({ rect: r(el), w: (el as HTMLCanvasElement).width, h: (el as HTMLCanvasElement).height }));
    out.canvases = canvas;
    if (c && c.mode !== "idle") {
      const dots = [];
      for (const n of c.getSnapshot().notes) {
        const p = c.project(n.string, n.fret);
        if (p) dots.push({ string: n.string, fret: n.fret, kind: n.kind, label: n.label ?? null, ...p });
      }
      out.dots = dots;
      out.stageView = (c.getSnapshot() as { view?: unknown }).view ?? null;
      const frets = dots.map((d) => d.fret);
      const lo = Math.max(0, Math.min(...frets, 99) - 2);
      const hi = Math.min(24, Math.max(...frets, 0) + 2);
      const grid: Record<string, { x: number; y: number; r: number } | null> = {};
      for (let s = 1; s <= 6; s++) for (let f = lo; f <= hi; f++) grid[`${s}:${f}`] = c.project(s, f);
      out.grid = { lo, hi, at: grid };
    }
    // The flat neck's own drawing.
    out.flatDots = [...document.querySelectorAll('[data-testid="fret-dot"]')].map((el) => ({
      kind: el.getAttribute("data-kind"),
      string: el.getAttribute("data-string"),
      fret: el.getAttribute("data-fret"),
      rect: r(el),
      fill: el.getAttribute("fill"),
      stroke: el.getAttribute("stroke"),
    }));
    out.flatLabels = [...document.querySelectorAll(".neck-fallback-label")].map((el) => ({ kind: el.getAttribute("data-kind"), ...textInfo(el) }));
    out.flatNums = [...document.querySelectorAll(".neck-fallback-num text")].map(textInfo);
    out.flatNames = [...document.querySelectorAll(".neck-fallback-string")].map(textInfo);
    const fb = document.querySelector(".neck-fallback-svg rect");
    out.flatBoard = fb ? { rect: r(fb), fill: fb.getAttribute("fill") } : null;
    // The Runway.
    out.runwayNotes = [...document.querySelectorAll(".runway-note")]
      .map((el) => {
        const cs = getComputedStyle(el);
        return { ...textInfo(el), state: (el as HTMLElement).dataset.state ?? null, string: (el as HTMLElement).dataset.string, bg: cs.backgroundColor, border: cs.borderColor, boxShadow: cs.boxShadow };
      })
      .filter((n) => n.rect.x + n.rect.w > 0 && n.rect.x < window.innerWidth);
    out.runwayNames = [...document.querySelectorAll(".runway-names > *")].map(textInfo);
    out.runwayLane = [...document.querySelectorAll(".runway-lane")].slice(0, 1).map((el) => ({ rect: r(el), bg: getComputedStyle(el).backgroundColor }));
    // The Tab.
    out.tabNotes = [...document.querySelectorAll(".tabstrip-note > text")]
      .map((el) => ({ ...textInfo(el), current: el.parentElement?.hasAttribute("data-current") ?? false, string: el.parentElement?.getAttribute("data-string") }))
      .filter((n) => n.rect.x + n.rect.w > 0 && n.rect.x < window.innerWidth && n.rect.w > 0);
    out.tabLetters = [...document.querySelectorAll(".tabstrip-tab")].map(textInfo);
    out.tabLabels = [...document.querySelectorAll(".tabstrip-label, .tabstrip-nowlabel, .tabstrip-count")].map(textInfo);
    out.tabCursor = [...document.querySelectorAll(".tabstrip-cursor")].map((el) => ({ rect: r(el), bg: getComputedStyle(el).backgroundColor }));
    out.overviewNums = [...document.querySelectorAll(".practice-fretstrip text, [data-testid='neck-strip'] text")].map(textInfo);
    return out;
  });
}

/**
 * `openShot`, with the clock paused the moment the Take runs.
 *
 * `openShot` waits for the harness to say it is ready and then resizes the
 * window, and on a busy machine the 3D neck's first frames under SwiftShader
 * took long enough (with the clock flowing) that the Take was past the beat to
 * photograph before the test could pause it. Here the clock is paused as soon
 * as the Take is live, and everything after (the harness's own last frames,
 * the resize, the beats up to the photograph) runs on the paused clock.
 */
async function openPaused(page: Page, shot: string, size: { width: number; height: number }, theme: string, neck3d: boolean) {
  await page.setViewportSize({ width: 1440, height: Math.max(size.height, 900) });
  await page.goto(`/shots.html?shot=${shot}&theme=${theme}&window=main&lng=en${neck3d ? "&neck3d=on" : ""}`);
  await page.waitForFunction(
    () => !!document.querySelector('[data-testid="session-live"]') || typeof window.__SHOT_ERROR__ === "string",
    undefined,
    { timeout: 0, polling: 20 },
  );
  for (let ahead = 30; ; ahead *= 2) {
    try {
      await page.clock.pauseAt(await page.evaluate((a) => Date.now() + a, ahead));
      break;
    } catch (e) {
      if (ahead > 4000) throw e;
    }
  }
  expect(await page.evaluate(() => window.__SHOT_ERROR__), `the "${shot}" scene did not build`).toBeUndefined();
  for (let i = 0; i < 500 && !(await page.evaluate(() => window.__SHOT_READY__ === true)); i++) await page.clock.runFor(16);
  expect(await page.evaluate(() => window.__SHOT_READY__), `the "${shot}" scene never said it was ready`).toBe(true);
  await page.setViewportSize(size);
  await page.clock.runFor(50);
}

for (const view of VIEWS) {
  for (const ex of EXERCISES) {
    for (const theme of THEMES) {
      for (const size of SIZES) {
        // "scalerun" (alternate picking's four-finger run) is the Runway's stand-in for the scale,
        // which on a theory Path has no Runway: taken for the Runway alone.
        if (ex === "scalerun" && view !== "runway") continue;
        const name = `${view}-${ex}-${theme}-${size.width}`;
        test(name, async ({ page }) => {
          test.skip(!dir, "set W3_NECK_SHOTS_DIR to take the pictures");
          test.skip(!!only && !only.some((o) => name.includes(o)), "not in W3_NECK_ONLY");
          test.slow();
          fs.mkdirSync(dir!, { recursive: true });
          await page.clock.install();
          await openPaused(page, scene(view, ex), size, theme, view === "neck3d");
          await page.evaluate(async ({ ipcUrl }) => {
            const { onBeat }: typeof import("../../src/ipc") = await import(ipcUrl);
            const w = window as unknown as { __W3_BEAT__: unknown };
            w.__W3_BEAT__ = null;
            await onBeat((e) => {
              if (e.subdivision === 0) w.__W3_BEAT__ = e;
            });
          }, { ipcUrl: "/src/ipc.ts" });
          type Beat = { beat: number; songCountIn?: boolean; songTick?: number; songBar?: number | null };
          let beat: Beat | null = null;
          for (let i = 0; i < 3000; i++) {
            beat = await page.evaluate(() => (window as unknown as { __W3_BEAT__: Beat | null }).__W3_BEAT__);
            if (beat && beat.beat >= AT_BEAT) break;
            await page.clock.runFor(10);
          }
          expect(beat?.beat, `${name}: the Take never reached beat ${AT_BEAT}`).toBe(AT_BEAT);
          expect(beat?.songCountIn, `${name}: still counting in at beat ${AT_BEAT}`).toBeFalsy();
          await page.clock.runFor(60);
          const m = await measure(page);
          if (view === "neck3d") expect(m.mode, `${name}: the 3D neck must be the 3D one`).toBe("3d");
          if (m.mode === "3d") {
            // Twice in the first run (5 workers, SwiftShader) the canvas kept its 1440 px backing after
            // the resize and drew nothing: a blank stage photographed as a baseline. Fail it instead.
            const gl = (m.canvases as { rect: { w: number }; w: number }[]).filter((c) => c.rect.w > 0);
            expect(gl.map((c) => c.w), `${name}: the 3D canvas never took the window's size`).toEqual(gl.map((c) => c.rect.w));
          }
          if (view === "neckflat") expect(m.mode, `${name}: the flat neck, the default`).toBe("fallback");
          await page.screenshot({ path: path.join(dir!, `${name}.png`) });
          fs.writeFileSync(path.join(dir!, `${name}.json`), JSON.stringify({ name, view, ex, theme, size, beat, ...m }, null, 1));
        });
      }
    }
  }
}
