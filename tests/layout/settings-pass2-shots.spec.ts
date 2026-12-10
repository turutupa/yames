import { test, expect } from "@playwright/test";
import type { Page } from "@playwright/test";
import { openShot, settleAnimations } from "./fits";

/**
 * Settings pass 2 (w3-polish, 2026-12-10), built, named as the approved mocks
 * are (fw-shots/w3-polish/mocks): `update-failed-<state>-<width>-<theme>.png`
 * and `switch-off-contrast-group-<width>-<theme>.png`, plus the Settings
 * switch group in all 13 themes at 1440 (`switch-off-contrast-<theme>-1440`).
 * Pictures only: skipped unless `YAMES_SHOT_DIR` names a folder.
 *
 * The updater's answer is chosen per picture by wrapping the page's mocked
 * Tauri transport before the harness installs it (as wizard-mock-shots.spec.ts
 * does for its "models" state): `update_check` and the Android test build's
 * `beta_update_probe` answer "nothing newer", "a newer one", hang ("Checking…")
 * or fail, as `window.__updMode` says at the moment they are asked.
 *
 * The 412 pictures are the Android TEST build, as the mocks are: the row there
 * exists only with `IS_BETA && IS_MOBILE`, a build the suite's own servers do
 * not make. They run when `YAMES_BETA_PHONE_URL` names a harness served with
 * `YAMES_MOBILE=1 YAMES_CHANNEL=beta`, and are skipped otherwise.
 */
const SHOTS_DIR = process.env.YAMES_SHOT_DIR;
const BETA_PHONE = process.env.YAMES_BETA_PHONE_URL;
test.skip(!SHOTS_DIR, "pictures only, when YAMES_SHOT_DIR names a folder");

const THEMES = ["ember", "ivory"];
const ALL_THEMES = [
  "mono", "obsidian", "velvet", "neon", "aurora", "ivory", "arctic",
  "sand", "lavender", "prism", "ash", "ember", "manuscript",
];
const DESKTOP = [
  { width: 1440, height: 900 },
  { width: 2560, height: 1440 },
];
const PHONE = { width: 412, height: 915 };
type Mode = "none" | "offer" | "hang" | "throw";

async function withUpdater(page: Page, first: Mode) {
  await page.addInitScript((first: string) => {
    const w = window as unknown as { __updMode: string };
    w.__updMode = first;
    let inner: Record<string, unknown> | undefined;
    Object.defineProperty(window, "__TAURI_INTERNALS__", {
      configurable: true,
      get: () => inner,
      set(v: Record<string, unknown>) {
        inner = v;
        let real = v.invoke as ((cmd: string, args?: unknown, opts?: unknown) => Promise<unknown>) | undefined;
        const answer = (cmd: string) => {
          const mode = w.__updMode;
          if (mode === "hang") return new Promise(() => {});
          if (mode === "throw") return Promise.reject(new Error("error sending request for url: dns error"));
          if (cmd === "update_check") {
            return Promise.resolve(mode === "offer" ? { version: "0.9.4", notes: null, beta: false } : null);
          }
          return Promise.resolve({
            installedVersionCode: 1,
            installedVersionName: "0.9.3-beta.57",
            canInstall: true,
            downloaded: false,
            version: "0.9.4-beta.58",
            versionCode: mode === "offer" ? 2 : 1,
            url: "https://example.invalid/yames.apk",
            sha256: "0".repeat(64),
            size: 1,
            notes: "",
          });
        };
        Object.defineProperty(v, "invoke", {
          configurable: true,
          get: () =>
            real &&
            ((cmd: string, args?: unknown, opts?: unknown) =>
              cmd === "update_check" || cmd === "plugin:yames-mobile|beta_update_probe"
                ? answer(cmd)
                : real!(cmd, args, opts)),
          set(f) {
            real = f;
          },
        });
      },
    });
  }, first);
}

const shot = (page: Page, name: string) => page.screenshot({ path: `${SHOTS_DIR}/${name}.png` });

async function calm(page: Page) {
  await page.mouse.move(0, 0);
  await page.evaluate(() => (document.activeElement as HTMLElement | null)?.blur());
  await settleAnimations(page);
  await page.waitForTimeout(250);
}

/** About at the top of the window, as the mocks frame it. */
async function toAbout(page: Page) {
  await page.locator("#settings-about").evaluate((el) => el.scrollIntoView({ block: "start" }));
  await page.waitForTimeout(150);
}

/** The states, reached as a player reaches them: by pressing the button. */
async function reach(page: Page, state: string, line: string, button: string) {
  const press = async (mode: Mode) => {
    await page.evaluate((m) => ((window as unknown as { __updMode: string }).__updMode = m), mode);
    await page.locator(button).click();
  };
  if (state === "checking") await press("hang");
  if (state === "uptodate") {
    await press("none");
    await expect(page.locator(line)).toContainText(/Up to date/);
  }
  if (state === "failed") {
    await press("throw");
    await expect(page.locator(`${line} .update-status-failed`)).toBeVisible();
  }
}

const STATES = ["idle", "checking", "uptodate", "available", "failed"];

for (const size of DESKTOP) {
  for (const theme of THEMES) {
    for (const state of STATES) {
      test(`update-failed-${state}-${size.width}-${theme}`, async ({ page }) => {
        test.slow();
        await withUpdater(page, state === "available" ? "offer" : "none");
        // A Settings scene with no update pending (the banner is not in the mocks).
        await openShot(page, state === "available" ? "settings-update" : "coach-model-olderCopy", size, theme);
        await toAbout(page);
        await reach(page, state, "#settings-about .about-update-line", "#settings-about .update-check-btn");
        await calm(page);
        await toAbout(page);
        await shot(page, `update-failed-${state}-${size.width}-${theme}`);
      });
    }
  }
}

test.describe("on the Android test build", () => {
  test.skip(!BETA_PHONE, "needs YAMES_BETA_PHONE_URL (a YAMES_MOBILE=1 YAMES_CHANNEL=beta harness)");
  test.use({ baseURL: BETA_PHONE, isMobile: true, hasTouch: true });
  for (const theme of THEMES) {
    for (const state of STATES) {
      test(`update-failed-${state}-412-${theme}`, async ({ page }) => {
        test.slow();
        await withUpdater(page, "none");
        await openShot(page, "phone-today-returning", PHONE, theme);
        await page.click('.mobile-tab[data-tab="settings"]');
        await page.waitForSelector("#settings-about");
        await toAbout(page);
        const line = '[data-testid="about-beta-updates"] .about-update-line';
        await expect(page.locator(line)).toBeVisible();
        if (state === "available") {
          await page.evaluate(() => ((window as unknown as { __updMode: string }).__updMode = "offer"));
          await page.locator(`${line} .update-check-btn`).click();
          await expect(page.locator(`${line} .update-available-btn`)).toBeVisible();
        } else {
          await reach(page, state, line, `${line} .update-check-btn`);
        }
        await calm(page);
        await toAbout(page);
        await shot(page, `update-failed-${state}-412-${theme}`);
      });
    }
  }
});

/**
 * General's switches, with the keyboard ring on an Off one, as the mock draws
 * it. `disabled`: the harness has no switch that is disabled in this scene
 * (a Recording session starting, an update downloading), so the picture of
 * that look marks General's first On and first Off `aria-disabled`, which is
 * exactly what the beta switch carries then.
 */
async function switchGroup(page: Page, disabled = false) {
  await page.locator("#settings-general").evaluate((el) => el.scrollIntoView({ block: "start" }));
  await page.waitForTimeout(150);
  const off = page.locator("#settings-general .setting-switch:not(.active)");
  await off.last().focus();
  await page.keyboard.press("Shift");
  if (disabled) {
    await page.evaluate(() => {
      for (const sel of [".setting-switch.active", ".setting-switch:not(.active)"]) {
        document.querySelector(`#settings-general ${sel}`)?.setAttribute("aria-disabled", "true");
      }
      (document.activeElement as HTMLElement | null)?.blur();
    });
  }
  await settleAnimations(page);
  await page.waitForTimeout(250);
}

for (const size of DESKTOP) {
  for (const theme of THEMES) {
    test(`switch-off-contrast-group-${size.width}-${theme}`, async ({ page }) => {
      test.slow();
      await openShot(page, "coach-model-olderCopy", size, theme);
      await switchGroup(page);
      await shot(page, `switch-off-contrast-group-${size.width}-${theme}`);
      await switchGroup(page, true);
      await shot(page, `switch-off-contrast-disabled-${size.width}-${theme}`);
      // The disabled pair: Support's Recording session and About's beta switch,
      // where they are on this build (pictured only if found disabled).
      for (const id of ["#settings-support", "#settings-about"]) {
        await page.locator(id).evaluate((el) => el.scrollIntoView({ block: "start" }));
        await page.waitForTimeout(200);
        await shot(page, `switch-off-contrast-${id.slice(10)}-${size.width}-${theme}`);
      }
    });
  }
}

test.describe("the switch group on a phone", () => {
  test.use({ baseURL: BETA_PHONE, isMobile: true, hasTouch: true });
  test.skip(!BETA_PHONE, "needs YAMES_BETA_PHONE_URL");
  for (const theme of THEMES) {
    test(`switch-off-contrast-group-412-${theme}`, async ({ page }) => {
      test.slow();
      await openShot(page, "phone-today-returning", PHONE, theme);
      await page.click('.mobile-tab[data-tab="settings"]');
      await page.waitForSelector("#settings-general");
      await switchGroup(page);
      await shot(page, `switch-off-contrast-group-412-${theme}`);
    });
  }
});

for (const theme of ALL_THEMES) {
  test(`switch-off-contrast-${theme}-1440 (all themes)`, async ({ page }) => {
    test.slow();
    await openShot(page, "coach-model-olderCopy", DESKTOP[0], theme);
    await switchGroup(page);
    await page.locator("#settings-general").screenshot({ path: `${SHOTS_DIR}/switch-off-contrast-allthemes-${theme}-1440.png` });
  });
}

/**
 * For the owner's list, not a gate: the tools' own switches (the transport's
 * `.transport-switch` in a jam's chord sheet, the Paths view's
 * `.session-mixswitch`), not covered by Settings' rule. Their Off ring against
 * what is beside it, from the rendered pixels at device scale 2.
 */
test.describe("the other switches' Off ring, measured", () => {
  test.use({ deviceScaleFactor: 2 });
  const lin = (c: number) => {
    const s = c / 255;
    return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
  };
  const lum = (c: number[]) => 0.2126 * lin(c[0]) + 0.7152 * lin(c[1]) + 0.0722 * lin(c[2]);
  const ratio = (a: number[], b: number[]) => {
    const [hi, lo] = [lum(a), lum(b)].sort((x, y) => y - x);
    return (hi + 0.05) / (lo + 0.05);
  };
  for (const [scene, sel] of [
    ["jam", ".transport-switch:not(.on) .transport-switch-track"],
    ["paths-mix", ".session-mixswitch:not([data-on]) .session-mixswitch-track"],
  ] as const) {
    for (const theme of ALL_THEMES) {
      test(`${scene} ${theme}`, async ({ page }) => {
        test.slow();
        await openShot(page, scene, DESKTOP[0], theme);
        const el = page.locator(sel).first();
        if ((await el.count()) === 0) {
          console.log(`OTHER ${JSON.stringify({ scene, theme, found: false })}`);
          return;
        }
        await el.scrollIntoViewIfNeeded();
        await settleAnimations(page);
        await page.waitForTimeout(300);
        const r = await el.evaluate((t) => {
          const b = t.getBoundingClientRect();
          return { x: b.left, y: b.top, w: b.width, h: b.height };
        });
        const png = (await page.screenshot({ type: "png" })).toString("base64");
        const [ring, bg] = await page.evaluate(
          async ({ b64, pts }) => {
            const img = new Image();
            img.src = `data:image/png;base64,${b64}`;
            await img.decode();
            const cv = document.createElement("canvas");
            cv.width = img.naturalWidth;
            cv.height = img.naturalHeight;
            const g = cv.getContext("2d")!;
            g.drawImage(img, 0, 0);
            const k = img.naturalWidth / window.innerWidth;
            return pts.map(([x, y]) => [...g.getImageData(Math.floor(x * k), Math.floor(y * k), 1, 1).data].slice(0, 3));
          },
          { b64: png, pts: [[r.x + r.w / 2, r.y + 0.5], [r.x + r.w / 2, r.y - 3]] as [number, number][] },
        );
        console.log(`OTHER ${JSON.stringify({ scene, theme, found: true, ring, bg, ratio: +ratio(ring, bg).toFixed(2) })}`);
      });
    }
  }
});
