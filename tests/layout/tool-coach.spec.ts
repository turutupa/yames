import { test, expect, type Page } from "@playwright/test";
import {
  openShot,
  openTool,
  fitsOnOneLine,
  insideViewport,
  noSidewaysScroll,
  notHitTestable,
  settleAnimations,
  MOBILE_URL,
  IN_ENGLISH,
} from "./fits";

/**
 * The tools' coach (leg c2a2, DESIGN 7): Listen on the transport, the line and
 * the note under the stage, and Progress → Tool runs. Desktop only; a phone
 * has none of it.
 *
 * The line's action button and the note are driven through the real coach,
 * not poked into the page: Playwright's clock runs the session forward while
 * the harness's mock answers as the analyzer would (`?coachFeed=lowConf`,
 * `?coachReport=1`, `?toolRuns=N`, see `src/shots/toolCoachFixtures.ts`).
 *
 * Pictures go to `$YAMES_TOOL_SHOTS/<theme>-<scene>.png` when it is set.
 */

const SHOTS = process.env.YAMES_TOOL_SHOTS;
const THEMES = ["ember", "neon", "manuscript"] as const;
const LISTEN = '[data-testid="transport-listen"]';
const COACH = '[data-testid="tool-coach"]';

type Size = { width: number; height: number };
const SIZES: Size[] = [
  { width: 1440, height: 900 },
  { width: 1024, height: 700 },
  { width: 800, height: 900 },
  { width: 620, height: 780 },
];
const MID: Size = { width: 1024, height: 700 };

type R = { left: number; right: number; top: number; bottom: number };
async function rect(page: Page, sel: string): Promise<R> {
  const r = await page.evaluate((s) => {
    const e = document.querySelector(s);
    if (!e) return null;
    const b = e.getBoundingClientRect();
    return { left: b.left, right: b.right, top: b.top, bottom: b.bottom };
  }, sel);
  expect(r, `nothing matched ${sel}`).not.toBeNull();
  return r!;
}

async function shot(page: Page, name: string) {
  if (SHOTS) await page.screenshot({ path: `${SHOTS}/${name}.png` });
}

/** Listen, off: on the bar, inside the window, pressable, and the bar on one line. */
async function listenOffHolds(page: Page, size: Size, where: string) {
  const listen = page.locator(LISTEN);
  await expect(listen, where).toBeVisible();
  await expect(listen, where).toHaveAttribute("role", "switch");
  await expect(listen, where).toHaveAttribute("aria-checked", "false");
  if (IN_ENGLISH) {
    await expect(listen, where).toContainText("Listen");
    await expect(listen, where).not.toContainText("Listening");
  }
  // The track is the switch's state; it is never shed with the word.
  await expect(listen.locator(".transport-switch-track"), `${where}: Listen's track`).toBeVisible();
  await insideViewport(page, LISTEN, where, size);
  expect(await notHitTestable(page, LISTEN), where).toEqual([]);
  await fitsOnOneLine(page, ".transport", where);
  await noSidewaysScroll(page, where);
  expect(await page.locator(COACH).count(), `${where}: the tools' coach with Listen off`).toBe(0);
}

/** Listen, on: the coach's row under the stage, and nothing pushed out of the window. */
async function listenOnHolds(page: Page, size: Size, where: string) {
  const listen = page.locator(LISTEN);
  await listen.click();
  await expect(listen, where).toHaveAttribute("aria-checked", "true");
  // The mock's input opens at once: the switch says it is listening.
  if (IN_ENGLISH) await expect(listen, where).toContainText("Listening");
  // Its lamp (whether sound arrives) and its track (the state) both stay.
  await expect(listen.locator(".transport-signal"), `${where}: Listening's lamp`).toBeVisible();
  await expect(listen.locator(".transport-switch-track"), `${where}: Listen's track`).toBeVisible();
  await expect(page.locator(COACH), where).toBeVisible();
  await expect(page.locator(".tool-coach-row"), where).toBeVisible();
  await expect(page.locator(".system-status-chip"), where).toBeVisible();
  await settleAnimations(page);
  for (const sel of [".transport", COACH, LISTEN, ".transport-play"]) {
    await insideViewport(page, sel, `${where}: ${sel}`, size);
  }
  const coach = await rect(page, COACH);
  const bar = await rect(page, ".transport");
  expect(coach.bottom, `${where}: the coach's row above the transport`).toBeLessThanOrEqual(bar.top + 1);
  await fitsOnOneLine(page, ".tool-coach-row", where);
  await fitsOnOneLine(page, ".transport", where);
  await noSidewaysScroll(page, where);
  expect(await notHitTestable(page, `${LISTEN}, .transport-play`), where).toEqual([]);
}

/**
 * The Metronome's beat row is whole above the coach's row, not cut mid-circle
 * by the stage's scroll edge (pol3a, brief item 6). Asked where the window is
 * 1024 x 700 or larger; a smaller one scrolls the stage as before.
 */
async function beatRowWhole(page: Page, where: string) {
  const boxes = await rect(page, ".group-editor-boxes");
  const stage = await rect(page, ".main-content > .view-transition-wrapper");
  expect(boxes.bottom, `${where}: the beat row whole above the coach's row`).toBeLessThanOrEqual(stage.bottom + 1);
}

/**
 * The context bar: Save preset is not drawn under the chips (pol3a, brief
 * item 7: at 620 px with the rail open it read "Sa" behind the sound chip).
 * Where there is no room for its word it is its icon, as on a phone.
 */
async function saveNotUnderChips(page: Page, where: string) {
  const save = await rect(page, ".preset-save-btn");
  const actions = await rect(page, ".header-actions");
  expect(save.right, `${where}: Save preset left of the chips`).toBeLessThanOrEqual(actions.left + 0.5);
  const header = await rect(page, ".main-header");
  expect(save.left, `${where}: Save preset inside the bar`).toBeGreaterThanOrEqual(header.left - 0.5);
  expect(await notHitTestable(page, ".preset-save-btn"), where).toEqual([]);
}

/** Run the page's clock forward in steps, letting React render between them, until `done`. */
async function runUntil(page: Page, done: () => Promise<boolean>, maxMs: number, stepMs = 2000) {
  for (let ran = 0; ran < maxMs; ran += stepMs) {
    if (await done()) return;
    await page.clock.runFor(stepMs);
    await page.waitForTimeout(40);
  }
  expect(await done(), `nothing after ${maxMs / 1000} s of the page's clock`).toBe(true);
}

/** Pause the page's clock where it is now (it has been running at wall speed since `install`). */
async function pauseClock(page: Page) {
  const now = await page.evaluate(() => Date.now());
  // Far enough ahead that the page's clock, still running, has not passed it
  // by the time the call lands on a busy machine.
  await page.clock.pauseAt(now + 1000);
}

for (const theme of THEMES) {
  test.describe(`the tools' coach, ${theme}`, () => {
    for (const size of SIZES) {
      test(`listen-off: the Metronome at ${size.width}x${size.height}`, async ({ page }) => {
        await openShot(page, "metronome", size, theme);
        await listenOffHolds(page, size, `Metronome ${size.width}`);
        await shot(page, `${theme}-listen-off-metronome-${size.width}`);
        await saveNotUnderChips(page, `Metronome ${size.width}`);
      });

      test(`listen-on: the Metronome at ${size.width}x${size.height}`, async ({ page }) => {
        await openShot(page, "metronome", size, theme);
        await listenOnHolds(page, size, `Metronome ${size.width}`);
        await shot(page, `${theme}-listen-on-metronome-${size.width}`);
        if (size.width >= 1024) await beatRowWhole(page, `Metronome ${size.width}`);
        // And off again: the switch and the row go back.
        await page.locator(LISTEN).click();
        await expect(page.locator(LISTEN)).toHaveAttribute("aria-checked", "false");
      });
    }

    test("listen-input-off: Listen on, the input refused", async ({ page }) => {
      await openShot(page, "metronome", MID, theme, { inputFail: "1" });
      const listen = page.locator(LISTEN);
      await listen.click();
      // On, because the player asked; "Input off", because nothing came up.
      await expect(listen).toHaveAttribute("aria-checked", "true");
      if (IN_ENGLISH) await expect(listen).toContainText("Input off");
      await expect(listen.locator(".transport-switch-track")).toBeVisible();
      expect(await listen.locator(".transport-signal").count(), "no lamp without an input").toBe(0);
      await settleAnimations(page);
      await insideViewport(page, LISTEN, "input off 1024", MID);
      await fitsOnOneLine(page, ".transport", "input off 1024");
      await shot(page, `${theme}-listen-input-off`);
      // And off again, by the same press.
      await listen.click();
      await expect(listen).toHaveAttribute("aria-checked", "false");
    });

    for (const [scene, what] of [
      ["drill", "the Drill"],
      ["setlist-jam", "a loaded Setlist"],
      ["jam", "a Jam"],
    ] as const) {
      test(`listen-off and listen-on: ${what} at 1024x700`, async ({ page }) => {
        await openShot(page, scene, MID, theme);
        await expect(page.locator(".transport")).toBeVisible();
        await listenOffHolds(page, MID, `${what} 1024`);
        await shot(page, `${theme}-listen-off-${scene}-1024`);
        await listenOnHolds(page, MID, `${what} 1024`);
        await shot(page, `${theme}-listen-on-${scene}-1024`);
      });
    }

    for (const size of theme === "ember" ? [MID, SIZES[0]] : [MID]) {
      test(`tool-line-button: the calibration tip and its button at ${size.width}`, async ({ page }) => {
        test.slow();
        /*
         * The real path: the gatekeeper's low-confidence caveat. Mean
         * calibration confidence under 0.5 for 30 s, after the 20 s warm-up,
         * with at least 8 scored beats in the window; the intervention layer
         * then hangs "Recalibrate" on it. About a minute of the page's clock.
         */
        await page.clock.install();
        await openShot(page, "metronome", size, theme, { coachFeed: "lowConf" });
        await page.locator(LISTEN).click();
        await expect(page.locator(LISTEN)).toHaveAttribute("aria-checked", "true");
        if (IN_ENGLISH) await expect(page.locator(LISTEN)).toContainText("Listening");
        await page.locator(".transport-play").click();
        await expect(page.locator(".transport-play.playing")).toBeVisible();
        await pauseClock(page);
        const act = page.locator('[data-testid="tool-coach-act"]');
        await runUntil(page, async () => (await act.count()) > 0, 120_000);
        await page.clock.resume();
        await expect(act).toBeVisible();
        if (IN_ENGLISH) await expect(act).toHaveText(/recalibrate/i);
        await settleAnimations(page);

        const line = await rect(page, '[data-testid="tool-coach-line"]');
        const text = await rect(page, '[data-testid="tool-coach-line"] .coach-line');
        const button = await rect(page, '[data-testid="tool-coach-act"]');
        const where = `tip ${size.width}`;
        expect(button.right, `${where}: the button inside its line`).toBeLessThanOrEqual(line.right + 1);
        expect(button.left, `${where}: the button inside its line`).toBeGreaterThanOrEqual(line.left - 1);
        expect(
          button.left >= text.right - 1 || button.top >= text.bottom - 1,
          `${where}: the button at the end of the line (after the text)`,
        ).toBe(true);
        await insideViewport(page, `${COACH}, .transport, [data-testid="tool-coach-act"]`, where, size);
        const coach = await rect(page, COACH);
        const bar = await rect(page, ".transport");
        expect(coach.bottom, `${where}: the coach above the transport`).toBeLessThanOrEqual(bar.top + 1);
        expect(await notHitTestable(page, `[data-testid="tool-coach-act"], ${LISTEN}, .transport-play`), where).toEqual([]);
        await noSidewaysScroll(page, where);
        await shot(page, `${theme}-tool-line-button-${size.width}`);
        await beatRowWhole(page, where);

        // One press, and the button has done its work.
        await act.click();
        await expect(act).toHaveCount(0);
      });
    }

    test("tool-note: a run of more than 10 s stops; the note, its score and its chips; then Listen off", async ({ page }) => {
      test.slow();
      await page.clock.install();
      await openShot(page, "metronome", MID, theme, { coachReport: "1" });
      await page.locator(LISTEN).click();
      await expect(page.locator(LISTEN)).toHaveAttribute("aria-checked", "true");
      await page.locator(".transport-play").click();
      await expect(page.locator(".transport-play.playing")).toBeVisible();
      await pauseClock(page);
      // Twelve seconds of playing: past the 10 s a run needs for a note.
      for (let i = 0; i < 12; i++) {
        await page.clock.runFor(1000);
        await page.waitForTimeout(40);
      }
      await page.locator(".transport-play").click();
      await expect(page.locator(".transport-play.playing")).toHaveCount(0);
      await page.clock.resume();

      const note = page.locator('[data-testid="tool-coach-note"]');
      await expect(note).toBeVisible({ timeout: 15_000 });
      await expect(note.locator('[data-testid="tool-coach-score"]')).toBeVisible();
      if (IN_ENGLISH) {
        await expect(note).toContainText("Even spacing through most of that run");
        // The source line, the score at its tempo, the three parts by name.
        await expect(note).toContainText("Measured");
        await expect(note.locator('[data-testid="tool-coach-score"]')).toContainText(/Score \d+ at \d+ BPM/);
        for (const part of ["Beats covered", "Notes on a beat", "Locked to the click"]) {
          await expect(note.locator('[data-testid="tool-coach-parts"]')).toContainText(part);
        }
      }
      await expect(note.locator(".tool-coach-strip"), "the note's timing strip").toBeVisible();
      // A note's actions are outline chips, never a solid button.
      expect(await note.locator(".btn-fill, .btn-primary").count(), "a solid button in the note").toBe(0);
      const chips = note.locator('[data-testid^="tool-coach-chip-"]');
      expect(await chips.count(), "the note's question chips").toBeGreaterThan(0);
      await settleAnimations(page);
      await insideViewport(page, `${COACH}, .transport`, "note 1024", MID);
      const coach = await rect(page, COACH);
      const bar = await rect(page, ".transport");
      expect(coach.bottom, "the note above the transport").toBeLessThanOrEqual(bar.top + 1);
      expect(await notHitTestable(page, `[data-testid^="tool-coach-chip-"], ${LISTEN}, .transport-play`)).toEqual([]);
      await noSidewaysScroll(page, "note 1024");
      await shot(page, `${theme}-tool-note`);

      // Listen off: the session's summary, with the way to Progress.
      await page.locator(LISTEN).click();
      await expect(page.locator(LISTEN)).toHaveAttribute("aria-checked", "false");
      const runs = page.locator('[data-testid="tool-coach-runs"]');
      await expect(runs).toBeVisible({ timeout: 15_000 });
      await settleAnimations(page);
      await insideViewport(page, `${COACH}, .transport`, "summary 1024", MID);
      expect(await notHitTestable(page, '[data-testid="tool-coach-runs"]')).toEqual([]);
      await shot(page, `${theme}-tool-note-end`);
      await runs.click();
      await expect(page.locator('[data-testid="tool-runs"]')).toBeVisible();
    });

    // Leg c5c2: the note a run gets when it stops leads with what
    // `analyze_free_play` measured; with nothing measured it is the note above.
    test("tool-note-finding at 1440: a measured sentence leads; the report's own follows", async ({ page }) => {
      test.skip(theme === "neon", "the scene is Ember and Manuscript");
      test.slow();
      const size = SIZES[0];
      await page.clock.install();
      await openShot(page, "metronome", size, theme, { coachReport: "1", toolFinding: "subdivisionWeak" });
      await page.locator(LISTEN).click();
      await expect(page.locator(LISTEN)).toHaveAttribute("aria-checked", "true");
      await page.locator(".transport-play").click();
      await expect(page.locator(".transport-play.playing")).toBeVisible();
      await pauseClock(page);
      for (let i = 0; i < 12; i++) {
        await page.clock.runFor(1000);
        await page.waitForTimeout(40);
      }
      // Nothing of the finding while the click runs.
      expect(await page.locator('[data-testid="tool-coach-finding"]').count(), "a finding during play").toBe(0);
      await page.locator(".transport-play").click();
      await expect(page.locator(".transport-play.playing")).toHaveCount(0);
      await page.clock.resume();

      const note = page.locator('[data-testid="tool-coach-note"]');
      await expect(note).toBeVisible({ timeout: 15_000 });
      const finding = note.locator('[data-testid="tool-coach-finding"]');
      await expect(finding).toBeVisible();
      await expect(finding).toHaveAttribute("data-kind", "subdivisionWeak");
      await expect(note.locator('[data-testid="tool-coach-said"]')).toBeVisible();
      await expect(note.locator('[data-testid="tool-coach-score"]')).toBeVisible();
      if (IN_ENGLISH) {
        await expect(finding).toHaveText("No note landed on the off-beat eighth on 32 of the 48 beats where it was counted.");
        await expect(note.locator('[data-testid="tool-coach-said"]')).toContainText("Even spacing through most of that run");
      }
      // The sentence is the headline: above the report's own line, inside the note.
      const head = await rect(page, '[data-testid="tool-coach-finding"]');
      const said = await rect(page, '[data-testid="tool-coach-said"]');
      expect(head.bottom, "the finding above the report's sentence").toBeLessThanOrEqual(said.top + 1);
      await settleAnimations(page);
      await insideViewport(page, `${COACH}, .transport, [data-testid="tool-coach-finding"]`, "finding 1440", size);
      const coach = await rect(page, COACH);
      const bar = await rect(page, ".transport");
      expect(coach.bottom, "the note above the transport").toBeLessThanOrEqual(bar.top + 1);
      await noSidewaysScroll(page, "finding 1440");
      await shot(page, `${theme}-tool-note-finding-1440`);
    });

    test("tool-note without a finding is the note it was", async ({ page }) => {
      test.skip(theme === "neon", "the scene is Ember and Manuscript");
      test.slow();
      await page.clock.install();
      await openShot(page, "metronome", MID, theme, { coachReport: "1" });
      await page.locator(LISTEN).click();
      await page.locator(".transport-play").click();
      await expect(page.locator(".transport-play.playing")).toBeVisible();
      await pauseClock(page);
      for (let i = 0; i < 12; i++) {
        await page.clock.runFor(1000);
        await page.waitForTimeout(40);
      }
      await page.locator(".transport-play").click();
      await page.clock.resume();
      const note = page.locator('[data-testid="tool-coach-note"]');
      await expect(note).toBeVisible({ timeout: 15_000 });
      await expect(note.locator('[data-testid="tool-coach-finding"]')).toHaveCount(0);
      await expect(note.locator('[data-testid="tool-coach-said"]')).toHaveCount(0);
      if (IN_ENGLISH) await expect(note.locator(".coach-note-head")).toContainText("Even spacing through most of that run");
    });

    for (const size of [SIZES[0], MID]) {
      test(`progress-tool-runs at ${size.width}x${size.height}: the list, then a run's detail`, async ({ page }) => {
        await openShot(page, "progress", size, theme, { toolRuns: "4" });
        const section = page.locator('[data-testid="tool-runs"]');
        await section.scrollIntoViewIfNeeded();
        await expect(section).toBeVisible();
        const rows = page.locator('[data-testid="tool-run"]');
        await expect(rows).toHaveCount(4);
        await settleAnimations(page);
        const where = `Tool runs ${size.width}`;
        const page_ = await rect(page, ".session-page");
        const box = await rect(page, '[data-testid="tool-runs"]');
        expect(box.left, `${where}: inside the page`).toBeGreaterThanOrEqual(page_.left - 1);
        expect(box.right, `${where}: inside the page`).toBeLessThanOrEqual(page_.right + 1);
        expect(box.right, `${where}: inside the window`).toBeLessThanOrEqual(size.width + 1);
        // Inset from the card's border, as the Path cards above it are.
        const title = await rect(page, "#tool-runs-title");
        const clear = await rect(page, '[data-testid="tool-runs-clear"]');
        expect(title.left - box.left, `${where}: the title on the card's border`).toBeGreaterThanOrEqual(8);
        expect(box.right - clear.right, `${where}: Clear all on the card's border`).toBeGreaterThanOrEqual(8);
        for (const r of await rows.all()) {
          const b = (await r.boundingBox())!;
          expect(b.x, `${where}: a row inside the section`).toBeGreaterThanOrEqual(box.left - 1);
          expect(b.x + b.width, `${where}: a row inside the section`).toBeLessThanOrEqual(box.right + 1);
        }
        expect(await cutText(page, '[data-testid="tool-runs"]'), `${where}: text cut`).toEqual([]);
        await noSidewaysScroll(page, where);
        await rows.first().scrollIntoViewIfNeeded();
        await shot(page, `${theme}-progress-tool-runs-${size.width}`);

        await rows.first().click();
        const detail = page.locator('[data-testid="tool-run-detail"]');
        await expect(detail).toBeVisible();
        await detail.scrollIntoViewIfNeeded();
        await settleAnimations(page);
        const d = await rect(page, '[data-testid="tool-run-detail"]');
        expect(d.left, `${where}: the detail inside the section`).toBeGreaterThanOrEqual(box.left - 1);
        expect(d.right, `${where}: the detail inside the section`).toBeLessThanOrEqual(box.right + 1);
        expect(await cutText(page, '[data-testid="tool-run-detail"]'), `${where}: detail text cut`).toEqual([]);
        await noSidewaysScroll(page, `${where} detail`);
        await shot(page, `${theme}-progress-tool-runs-detail-${size.width}`);
        await page.locator('[data-testid="tool-runs-back"]').click();
        await expect(rows).toHaveCount(4);

        // Clear all asks first; cancelling it keeps every run.
        await page.locator('[data-testid="tool-runs-clear"]').click();
        const confirm = page.locator('[data-testid="tool-runs-confirm"]');
        await expect(confirm).toBeVisible();
        await confirm.scrollIntoViewIfNeeded();
        await settleAnimations(page);
        await insideViewport(page, '[data-testid="tool-runs-confirm"]', `${where} confirm`, size);
        await shot(page, `${theme}-progress-tool-runs-confirm-${size.width}`);
        await confirm.locator(".coach-confirm-cancel").click();
        await expect(confirm).toHaveCount(0);
        await expect(rows).toHaveCount(4);
      });
    }

    test("progress-tool-runs-empty at 1024x700: no runs yet", async ({ page }) => {
      await openShot(page, "progress", MID, theme);
      const section = page.locator('[data-testid="tool-runs"]');
      await section.scrollIntoViewIfNeeded();
      const empty = page.locator('[data-testid="tool-runs-empty"]');
      await expect(empty).toBeVisible();
      expect(await page.locator('[data-testid="tool-run"]').count()).toBe(0);
      expect(await page.locator('[data-testid="tool-runs-clear"]').count(), "Clear all with nothing to clear").toBe(0);
      await settleAnimations(page);
      expect(await cutText(page, '[data-testid="tool-runs"]'), "empty: text cut").toEqual([]);
      await noSidewaysScroll(page, "Tool runs empty");
      await shot(page, `${theme}-progress-tool-runs-empty`);
    });
  });
}

/** Text inside `root` that is cut by its own box (an ellipsis or a hidden overflow), or spills past it. */
async function cutText(page: Page, root: string): Promise<string[]> {
  return page.evaluate((sel) => {
    const out: string[] = [];
    const scope = document.querySelector(sel);
    if (!scope) return [`no ${sel}`];
    for (const el of scope.querySelectorAll<HTMLElement>("*")) {
      if (el.closest("svg")) continue;
      const r = el.getBoundingClientRect();
      if (r.width < 2 || r.height < 2) continue;
      const hasText = [...el.childNodes].some((n) => n.nodeType === 3 && (n.textContent ?? "").trim());
      if (!hasText) continue;
      const cs = getComputedStyle(el);
      if (el.scrollWidth > el.clientWidth + 1 && (cs.overflowX !== "visible" || cs.textOverflow === "ellipsis")) {
        out.push(`${el.tagName.toLowerCase()}.${String(el.getAttribute("class") ?? "").split(" ")[0]} "${(el.textContent ?? "").trim().slice(0, 30)}" (${el.scrollWidth} in ${el.clientWidth})`);
      }
    }
    return out;
  }, root);
}

/**
 * The stage beside the coach's cards (finding 38, leg f38).
 *
 * The run's note and, after Listen goes off, the session's end card sit
 * between the stage and the transport and take their height from the stage.
 * The stage scrolls (transitions.css), but with its scrollbar hidden, so at
 * 1280 x 960 the Metronome's subdivision buttons were cut to their top few
 * pixels under the card with nothing on the screen to say the rest was there.
 *
 * With a card showing, every control in the stage is either whole inside it,
 * or the stage scrolls to it AND shows that it scrolls; and no control the
 * stage lets show lies under the coach. Controls inside a scroller of their
 * own (the setlist's list, the drill's climb) are that scroller's business.
 */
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
    const shown = cs.getPropertyValue("scrollbar-width") !== "none";
    const ownScroller = (e: HTMLElement) => {
      for (let p = e.parentElement; p && p !== stage; p = p.parentElement) {
        const ps = getComputedStyle(p);
        if (ps.overflowY !== "visible" || ps.overflowX !== "visible") return true;
      }
      return false;
    };
    const covered: string[] = [];
    const unreachable: string[] = [];
    const clipped: string[] = [];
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
      clipped.push(name);
      // How far the stage would have to move to show all of it.
      const need = r.bottom > bottom ? stage.scrollTop + (r.bottom - bottom) : stage.scrollTop - (top - r.top);
      const reach = scrolls && shown && r.height <= stage.clientHeight + 1 && need >= -1 && need <= maxScroll + 1;
      if (!reach) unreachable.push(`${name} (top ${Math.round(r.top)}, bottom ${Math.round(r.bottom)}; stage ${Math.round(top)}..${Math.round(bottom)}, scrolls ${scrolls}, scrollbar ${cs.getPropertyValue("scrollbar-width")}, room ${maxScroll})`);
    }
    return { covered, unreachable, clipped };
  });
  expect(out, `${where}: the stage and the coach`).not.toBeNull();
  expect(out!.covered, `${where}: a control under the coach's cards`).toEqual([]);
  expect(out!.unreachable, `${where}: a control cut off with no visible way to it`).toEqual([]);
  const coach = await rect(page, COACH);
  const bar = await rect(page, ".transport");
  expect(coach.bottom, `${where}: the cards above the transport`).toBeLessThanOrEqual(bar.top + 1);
  expect(await notHitTestable(page, `${LISTEN}, .transport-play`), where).toEqual([]);
}

test.describe("the stage beside the coach's cards (finding 38)", () => {
  const sizes: Size[] = [...SIZES, { width: 1280, height: 960 }];
  // The Drill and the Jam share the stage and its rule, but in this harness
  // their Play never showed as playing (run coach-f38-before), so no run's
  // note can be reached there: the Metronome and a loaded Setlist carry it.
  for (const scene of ["metronome", "setlist-jam"] as const) {
    for (const size of sizes) {
      test(`stage-cards: ${scene} at ${size.width}x${size.height}, the run's note, then the end card`, async ({ page }) => {
        test.slow();
        await page.clock.install();
        await openShot(page, scene, size, "ember", { coachReport: "1" });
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
});

/**
 * Listen on Songs (finding 21): the same switch on the Songs transport, off
 * until the player presses it, and on it says "Listening" with its lamp. On
 * Songs it is the input for the Songs review, so no tools' coach row appears
 * under the stage, on or off.
 */
test.describe("Listen on Songs", () => {
  test.slow();
  for (const size of SIZES) {
    test(`songs-listen off and on at ${size.width}x${size.height}`, async ({ page }) => {
      await openShot(page, "songs", size);
      await expect(page.locator(".transport")).toBeVisible();
      const listen = page.locator(LISTEN);
      await expect(listen).toBeVisible();
      await expect(listen).toHaveAttribute("role", "switch");
      await expect(listen).toHaveAttribute("aria-checked", "false");
      if (IN_ENGLISH) {
        await expect(listen).toContainText("Listen");
        await expect(listen).not.toContainText("Listening");
      }
      await expect(listen.locator(".transport-switch-track")).toBeVisible();
      await insideViewport(page, LISTEN, `Songs ${size.width}, off`, size);
      expect(await notHitTestable(page, LISTEN), `Songs ${size.width}, off`).toEqual([]);
      await fitsOnOneLine(page, ".transport", `Songs ${size.width}, off`);
      await noSidewaysScroll(page, `Songs ${size.width}, off`);
      await shot(page, `songs-listen-off-${size.width}`);

      await listen.click();
      await expect(listen).toHaveAttribute("aria-checked", "true");
      if (IN_ENGLISH) await expect(listen).toContainText("Listening");
      await expect(listen.locator(".transport-signal")).toBeVisible();
      await expect(listen.locator(".transport-switch-track")).toBeVisible();
      expect(await page.locator(COACH).count(), `Songs ${size.width}: no tools' coach row`).toBe(0);
      await settleAnimations(page);
      for (const sel of [".transport", LISTEN, ".transport-play"]) {
        await insideViewport(page, sel, `Songs ${size.width}, on: ${sel}`, size);
      }
      await fitsOnOneLine(page, ".transport", `Songs ${size.width}, on`);
      await noSidewaysScroll(page, `Songs ${size.width}, on`);
      expect(await notHitTestable(page, `${LISTEN}, .transport-play`), `Songs ${size.width}, on`).toEqual([]);
      await shot(page, `songs-listen-on-${size.width}`);

      // Off again, by the same press.
      await listen.click();
      await expect(listen).toHaveAttribute("aria-checked", "false");
    });
  }
});

test.describe("the tools' coach on a phone: none of it", () => {
  test.use({ baseURL: MOBILE_URL, isMobile: true, hasTouch: true });

  test("no Listen, no coach under the stage, no Tool runs", async ({ page }) => {
    const size = { width: 390, height: 844 };
    await openShot(page, "metronome", size);
    for (const tool of ["beat", "drill"] as const) {
      await openTool(page, tool);
      await expect(page.locator(".transport")).toBeVisible();
      expect(await page.locator(LISTEN).count(), `${tool}: Listen on a phone`).toBe(0);
      expect(await page.locator(COACH).count(), `${tool}: the tools' coach on a phone`).toBe(0);
    }
    await shot(page, "ember-phone-tools");
    await page.click('.mobile-tab[data-tab="progress"]');
    await page.waitForTimeout(600);
    expect(await page.locator('[data-testid="tool-runs"]').count(), "Tool runs on a phone").toBe(0);
    await shot(page, "ember-phone-progress");
  });
});
