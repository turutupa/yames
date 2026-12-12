import fs from "node:fs";
import path from "node:path";
import { test, expect, type Page } from "@playwright/test";
import { MOBILE_URL, openShot } from "./fits";

/**
 * Pictures, not a gate: the built transport cluster (w3-attempt) beside its
 * approved mocks. For every mock in `fw-shots/w3-attempt/mocks/` whose state the
 * app has a scene for (`w3a-*` in src/shots/scenarios.ts), the same state at the
 * same size and theme, in the same view when the mock names one.
 *
 * Skipped unless `W3_ATTEMPT_SHOTS_DIR` names where to write them (never a fixed
 * path); the mocks are read from `W3_ATTEMPT_MOCKS_DIR`. Each picture is
 * `<dir>/after-<state>-<theme>-<size>[-view].png`, and `<dir>/rects.json` lists
 * the play slot, the second slot and the stepper of each, for the table beside
 * the mock's. `W3_ATTEMPT_ONLY` (a comma list of substrings) narrows the run.
 */
const dir = process.env.W3_ATTEMPT_SHOTS_DIR;
const mocks = process.env.W3_ATTEMPT_MOCKS_DIR;
const only = process.env.W3_ATTEMPT_ONLY?.split(",").filter(Boolean);

const STATES = [
  "ask",
  "ready",
  "ready-floor",
  "ready-remembered",
  "playing",
  "practice-try",
  "three-tries",
  "scoring",
  "result-below",
  "result-up",
  "result-passed",
  "nocatch",
  "timed-ready",
  "timed-running",
  "timed-paused",
  "loop",
];
const SIZES: Record<string, { width: number; height: number; phone: boolean }> = {
  "1440": { width: 1440, height: 900, phone: false },
  "1440x900": { width: 1440, height: 900, phone: false },
  "2560": { width: 2560, height: 1440, phone: false },
  "1280x720": { width: 1280, height: 720, phone: false },
  "412": { width: 412, height: 915, phone: true },
  "360x640": { width: 360, height: 640, phone: true },
};
const VIEWS = new Set(["neck", "runway", "tab"]);

type Shot = { state: string; theme: string; size: string; view: string | null; name: string };

function shotsFromMocks(): Shot[] {
  if (!mocks || !fs.existsSync(mocks)) return [];
  const out = new Map<string, Shot>();
  for (const file of fs.readdirSync(mocks)) {
    const m = /^mock-(.+)-(ember|ivory)-(\d+(?:x\d+)?)(?:-([a-z-]+))?\.png$/.exec(file);
    if (!m) continue;
    const [, state, theme, size, variant] = m;
    if (!STATES.includes(state) || !SIZES[size]) continue;
    // Other variants (an open answer, focus rings, red lines, German chips) are the mock's own studies.
    if (variant && !VIEWS.has(variant)) continue;
    const view = variant ?? null;
    const name = `after-${state}-${theme}-${size}${view ? `-${view}` : ""}`;
    out.set(name, { state, theme, size, view, name });
  }
  return [...out.values()].filter((s) => !only || only.some((o) => s.name.includes(o)));
}

async function open(page: Page, shot: Shot) {
  const size = SIZES[shot.size];
  if (!size.phone) {
    await openShot(page, `w3a-${shot.state}`, size, shot.theme, shot.view ? { view: shot.view } : {});
    return;
  }
  await page.setViewportSize(size);
  await page.goto(
    `${MOBILE_URL}/shots.html?shot=w3a-${shot.state}&theme=${shot.theme}&window=main&lng=en${shot.view ? `&view=${shot.view}` : ""}`,
  );
  await page.waitForFunction(() => window.__SHOT_READY__ === true || typeof window.__SHOT_ERROR__ === "string", undefined, { timeout: 0 });
  expect(await page.evaluate(() => window.__SHOT_ERROR__)).toBeUndefined();
}

test.describe("w3-attempt: the built screens beside the mocks", () => {
  test.skip(!dir, "set W3_ATTEMPT_SHOTS_DIR (and W3_ATTEMPT_MOCKS_DIR) to take the pictures");
  for (const shot of shotsFromMocks()) {
    test(shot.name, async ({ page }) => {
      test.slow();
      await open(page, shot);
      await page.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))));
      await page.waitForTimeout(400);
      // Every entrance finished (the result's number falls in, the metric fades in): where things rest.
      await page.evaluate(async () => {
        for (const a of document.getAnimations()) {
          if (a.effect?.getTiming().iterations === Infinity) continue;
          try {
            a.finish();
          } catch {
            // Not finishable.
          }
        }
        await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));
      });
      const rects = await page.evaluate(() => {
        const r = (id: string) => {
          const b = document.querySelector(`[data-testid="${id}"]`)?.getBoundingClientRect();
          return b ? [Math.round(b.x), Math.round(b.y), Math.round(b.width), Math.round(b.height)] : null;
        };
        return { play: r("session-play-slot"), second: r("session-second"), stepper: r("session-tempo-stepper") };
      });
      fs.mkdirSync(dir!, { recursive: true });
      fs.appendFileSync(path.join(dir!, "rects.jsonl"), JSON.stringify({ name: shot.name, ...rects }) + "\n");
      await page.screenshot({ path: path.join(dir!, `${shot.name}.png`) });
    });
  }
});
