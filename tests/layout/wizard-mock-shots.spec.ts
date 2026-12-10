import { test, expect } from "@playwright/test";
import type { Page } from "@playwright/test";
import { MOBILE_URL, openShot } from "./fits";

/**
 * The built wizard at the approved mocks' sizes and themes (w3-polish,
 * 2026-12-10; mocks in fw-shots/w3-polish/mocks/wiz-*.png), named as the
 * mocks are, `wiz-<step>-<state>-<width>-<theme>.png`, so each opens beside
 * its mock. Pictures only: the whole file is skipped unless `YAMES_SHOT_DIR`
 * names a folder. The checks live in wizard-desktop-calm.spec.ts.
 *
 * The pictures show what a player who moved through the wizard with the
 * mouse sees: the card holds focus (no ring). A keyboard player's ring on
 * the chosen control is deliberate (the panel: keyboard players land on a
 * control).
 */
const SHOTS_DIR = process.env.YAMES_SHOT_DIR;
test.skip(!SHOTS_DIR, "pictures only, when YAMES_SHOT_DIR names a folder");

const THEMES = ["ember", "ivory"];
const DESKTOP = [
  { width: 1440, height: 900 },
  { width: 2560, height: 1440 },
];

/**
 * "models": a build that can run a model on a machine with room for both.
 * The shot harness has no such first-run scene, so the page's mocked Tauri
 * transport is wrapped before the harness installs it, and answers
 * `get_coach_capabilities` as a coach-llm build does. Nothing is on disk.
 */
async function withModels(page: Page) {
  await page.addInitScript(() => {
    let inner: Record<string, unknown> | undefined;
    Object.defineProperty(window, "__TAURI_INTERNALS__", {
      configurable: true,
      get: () => inner,
      set(v: Record<string, unknown>) {
        inner = v;
        let real = v.invoke as ((cmd: string, args?: unknown, opts?: unknown) => Promise<unknown>) | undefined;
        Object.defineProperty(v, "invoke", {
          configurable: true,
          get: () =>
            real &&
            ((cmd: string, args?: unknown, opts?: unknown) =>
              cmd === "get_coach_capabilities"
                ? Promise.resolve({
                    llmCompiled: true,
                    modelResident: false,
                    loading: false,
                    backend: "vulkan",
                    modelName: null,
                    loadError: null,
                    brainDownloaded: false,
                    studioRecommended: true,
                    standardRecommended: true,
                    brainUpdateRecommended: false,
                  })
                : real!(cmd, args, opts)),
          set(f) {
            real = f;
          },
        });
      },
    });
  });
}

async function calm(page: Page) {
  await page.locator(".onboarding-card").focus();
  await page.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))));
}

const shot = (page: Page, name: string) => page.screenshot({ path: `${SHOTS_DIR}/${name}.png` });

const STEPS: Array<{ step: string; scene: string; states: string[]; more?: string }> = [
  { step: "coach", scene: "firstrun-coach", states: ["default", "open", "models"], more: '[data-testid="coach-more"] > summary' },
  { step: "handsfree", scene: "firstrun-hands-free", states: ["default", "open"], more: '[data-testid="hands-free-all-keys"] > summary' },
  { step: "ready", scene: "firstrun-ready", states: ["default"] },
  { step: "welcome", scene: "firstrun-welcome", states: ["default"] },
];

for (const { step, scene, states, more } of STEPS) {
  for (const state of states) {
    for (const size of DESKTOP) {
      for (const theme of THEMES) {
        test(`wiz-${step}-${state}-${size.width}-${theme}`, async ({ page }) => {
          test.slow();
          if (state === "models") await withModels(page);
          await openShot(page, scene, size, theme);
          if (state === "models") {
            await expect(page.locator('[data-testid="coach-tier-standard"]')).toHaveAttribute("aria-pressed", "true");
          }
          await calm(page);
          if (state === "open") {
            await page.locator(more!).click();
            await page.mouse.move(0, 0);
          }
          await shot(page, `wiz-${step}-${state}-${size.width}-${theme}`);
        });
      }
    }
  }
}

test.describe("on a phone", () => {
  test.use({ baseURL: MOBILE_URL, isMobile: true, hasTouch: true });
  const size = { width: 412, height: 915 };
  for (const step of ["ready", "welcome"]) {
    for (const theme of THEMES) {
      test(`wiz-${step}-default-412-${theme}`, async ({ page }) => {
        test.slow();
        await openShot(page, `phone-firstrun-${step}`, size, theme);
        await calm(page);
        await shot(page, `wiz-${step}-default-412-${theme}`);
      });
    }
  }
});
