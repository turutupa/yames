/**
 * The practice reminder (leg rem2): Today's one line above Today's line, whole
 * and never cut, on a computer and on a phone; and Settings → Coach's row, off
 * and on, every control inside its panel and a thumb's 44 px on a phone.
 * `?reminder=on` turns it on in the harness (every day, the last whole hour).
 */
import { test, expect } from "@playwright/test";
import type { Page } from "@playwright/test";
import { openShot, MOBILE_URL, noSidewaysScroll, settleAnimations } from "./fits";

/** Pictures only when `YAMES_SHOT_DIR` names a folder; a test never writes to a fixed path. */
const SHOTS_DIR = process.env.YAMES_SHOT_DIR;

async function shot(page: Page, name: string) {
  if (SHOTS_DIR) await page.screenshot({ path: `${SHOTS_DIR}/${name}.png` });
}

async function reminderWhole(page: Page) {
  await settleAnimations(page);
  const wrap = page.locator(".session-today-reminder");
  await expect(wrap).toHaveCount(1);
  await expect(page.getByTestId("today-reminder")).toBeVisible();
  const box = await wrap.evaluate((el) => {
    const text = el.querySelector(".coach-line-text") as HTMLElement;
    const r = el.getBoundingClientRect();
    const style = getComputedStyle(text);
    return {
      left: r.left,
      right: r.right,
      top: r.top,
      bottom: r.bottom,
      cut: text.scrollWidth > text.clientWidth + 1 || style.textOverflow === "ellipsis" || style.whiteSpace === "nowrap",
      vw: window.innerWidth,
    };
  });
  expect(box.cut, "the reminder is cut").toBe(false);
  expect(box.left).toBeGreaterThanOrEqual(0);
  expect(box.right).toBeLessThanOrEqual(box.vw + 0.5);
  // Above Today's measured line, which still shows.
  const line = page.locator(".session-today-line");
  await expect(line).toHaveCount(1);
  const lineTop = await line.evaluate((el) => el.getBoundingClientRect().top);
  expect(box.bottom).toBeLessThanOrEqual(lineTop + 0.5);
  return box;
}

test.describe("the reminder on Today, on a computer", () => {
  for (const [size, theme, dock] of [
    [{ width: 1440, height: 900 }, "ember", true],
    [{ width: 1024, height: 700 }, "ember", false],
    [{ width: 1440, height: 900 }, "manuscript", false],
  ] as const) {
    test(`above the line, whole, at ${size.width} in ${theme}${dock ? " with Ask docked" : ""}`, async ({ page }) => {
      await openShot(page, "today-line", size, theme, { reminder: "on" });
      if (dock) {
        // The dock open beside Today: Ask, from the rail's row (as ask.spec opens it).
        await page.locator(".rail-footer .rail-action").first().click();
        await expect(page.locator(".ask-panel")).toBeVisible();
        await page.waitForTimeout(260); // the panel's own slide-in
      }
      await reminderWhole(page);
      await expect(page.getByTestId("today-reminder")).toHaveText(/^Your reminder: guitar at .+\.$/);
      await noSidewaysScroll(page, "Today");
      await shot(page, `reminder-today-${size.width}-${theme}${dock ? "-dock" : ""}`);
    });
  }

  test("wraps, never cut, in German at 1024", async ({ page }) => {
    await openShot(page, "today-line", { width: 1024, height: 700 }, "ember", { reminder: "on", lng: "de" });
    await reminderWhole(page);
    await shot(page, "reminder-today-1024-de");
  });

  test("names the player's own instrument: a bass player is not told guitar (rem2c)", async ({ page }) => {
    await openShot(page, "today-line", { width: 1440, height: 900 }, "ember", { reminder: "on", instrument: "bass" });
    await reminderWhole(page);
    await expect(page.getByTestId("today-reminder")).toHaveText(/^Your reminder: bass at .+\.$/);
  });

  // inst1: the wizard's fallback is not a choice.
  for (const size of [
    { width: 1440, height: 900 },
    { width: 1024, height: 700 },
  ]) {
    test(`a fallback player: no instrument named, "What do you play?" asked once, inside the screen at ${size.width}`, async ({ page }) => {
      await openShot(page, "today-line", size, "ember", { reminder: "on", instrumentPicked: "0" });
      await reminderWhole(page);
      await expect(page.getByTestId("today-reminder")).toHaveText(/^Your reminder: practice at .+\.$/);
      const ask = page.getByTestId("today-instrument-ask");
      await expect(ask).toHaveText(/What do you play\?/);
      await askAnswers(ask, "today-instrument-ask", true);
      await askFits(page, ask, 36);
      await shot(page, `inst1-today-ask-${size.width}`);
      await page.getByTestId("today-instrument-ask-bass").click();
      await expect(page.getByTestId("today-reminder")).toHaveText(/^Your reminder: bass at .+\.$/);
      await expect(page.getByTestId("today-instrument-ask-receipt")).toContainText("Saved: bass.");
      await askFits(page, page.getByTestId("today-instrument-ask-receipt"), 36);
      await shot(page, `inst1-today-receipt-${size.width}`);
      await page.getByTestId("today-instrument-ask-undo").click();
      await expect(page.getByTestId("today-reminder")).toHaveText(/^Your reminder: practice at .+\.$/);
      await expect(ask).toBeVisible();
    });
  }

  // inst2: the third, quieter answer; its receipt with Undo, inside the screen.
  for (const size of [
    { width: 1440, height: 900 },
    { width: 1024, height: 700 },
  ]) {
    test(`inst2: "Not now" beside the three answers, the same height, and its receipt, at ${size.width}`, async ({ page }) => {
      await openShot(page, "today-line", size, "ember", { reminder: "on", instrumentPicked: "0" });
      await reminderWhole(page);
      const ask = page.getByTestId("today-instrument-ask");
      const later = page.getByTestId("today-instrument-ask-not-now");
      await expect(later).toHaveText("Not now");
      await askFits(page, ask, 36);
      const [g, l] = [await page.getByTestId("today-instrument-ask-electric-guitar").boundingBox(), await later.boundingBox()];
      expect(Math.abs(g!.height - l!.height), "the same height as Electric guitar").toBeLessThan(1);
      await shot(page, `inst2-today-ask-${size.width}`);
      await later.click();
      const receipt = page.getByTestId("today-instrument-ask-receipt");
      await expect(receipt).toContainText("Not asked here for seven days");
      await expect(page.getByTestId("today-reminder")).toHaveText(/^Your reminder: practice at .+\.$/);
      await askFits(page, receipt, 36);
      await shot(page, `inst2-today-not-now-${size.width}`);
      await page.getByTestId("today-instrument-ask-undo").click();
      await expect(ask).toBeVisible();
    });
  }

  // inst3: the wizard's three answers and "Not now": four controls, one row's
  // worth, whole, the same height, inside the screen, in the long languages too.
  for (const size of [
    { width: 1440, height: 900 },
    { width: 1024, height: 700 },
  ]) {
    for (const lng of ["en", "de", "fr"] as const) {
      test(`inst3: the three answers and Not now, whole and inside their row, at ${size.width} in ${lng}`, async ({ page }) => {
        await openShot(page, "today-line", size, "ember", { reminder: "on", instrumentPicked: "0", lng });
        await reminderWhole(page);
        const ask = page.getByTestId("today-instrument-ask");
        await askAnswers(ask, "today-instrument-ask", true);
        await askFits(page, ask, 36);
        await noSidewaysScroll(page, "Today");
        await shot(page, `inst3-today-ask-${size.width}-${lng}`);
        if (lng !== "en") return;
        // Acoustic guitar: one press, its receipt, Undo puts the question back.
        await page.getByTestId("today-instrument-ask-acoustic-guitar").click();
        const receipt = page.getByTestId("today-instrument-ask-receipt");
        await expect(receipt).toContainText("Saved: acoustic guitar.");
        await expect(page.getByTestId("today-reminder")).toHaveText(/^Your reminder: guitar at .+\.$/);
        await askFits(page, receipt, 36);
        await shot(page, `inst3-today-acoustic-receipt-${size.width}`);
        await page.getByTestId("today-instrument-ask-undo").click();
        await expect(ask).toBeVisible();
        await expect(page.getByTestId("today-reminder")).toHaveText(/^Your reminder: practice at .+\.$/);
      });
    }
  }

  test("a player who picked is not asked", async ({ page }) => {
    await openShot(page, "today-line", { width: 1440, height: 900 }, "ember", { reminder: "on" });
    await reminderWhole(page);
    await expect(page.getByTestId("today-instrument-ask")).toHaveCount(0);
  });

  test("absent when the reminder is off", async ({ page }) => {
    await openShot(page, "today-line", { width: 1440, height: 900 }, "ember");
    await expect(page.locator(".session-today-line")).toHaveCount(1);
    await expect(page.locator(".session-today-reminder")).toHaveCount(0);
  });
});

test.describe("the reminder on Today, on a phone", () => {
  test.use({ baseURL: MOBILE_URL, isMobile: true, hasTouch: true });
  test("under the title, above the line, whole, at 360x800", async ({ page }) => {
    await openShot(page, "phone-today-line", { width: 360, height: 800 }, "ember", { reminder: "on" });
    await reminderWhole(page);
    const title = await page.locator(".session-today-hero .session-mega").first().evaluate((el) => el.getBoundingClientRect().bottom);
    const top = await page.locator(".session-today-reminder").evaluate((el) => el.getBoundingClientRect().top);
    expect(top).toBeGreaterThanOrEqual(title - 0.5);
    await noSidewaysScroll(page, "Today");
    await shot(page, "reminder-phone-today-ember");
  });

  test("inst1: a fallback player is asked, every answer a thumb's width, inside the screen at 360x800", async ({ page }) => {
    await openShot(page, "phone-today-line", { width: 360, height: 800 }, "ember", { reminder: "on", instrumentPicked: "0" });
    await reminderWhole(page);
    const ask = page.getByTestId("today-instrument-ask");
    await expect(ask).toHaveText(/What do you play\?/);
    await askAnswers(ask, "today-instrument-ask", true);
    // A thumb's 44 px, as the coarse-pointer rule promises (inst1b, L6).
    await askFits(page, ask, 44);
    await noSidewaysScroll(page, "Today");
    await shot(page, "inst1-phone-today-ask");
    // inst2: "Not now" is a thumb's size too, and its receipt fits.
    await expect(page.getByTestId("today-instrument-ask-not-now")).toBeVisible();
    await page.getByTestId("today-instrument-ask-not-now").click();
    await askFits(page, page.getByTestId("today-instrument-ask-receipt"), 44);
    await noSidewaysScroll(page, "Today");
    await shot(page, "inst2-phone-today-not-now");
  });

  // inst3: four controls on a 360 px phone in the long languages.
  for (const lng of ["de", "fr"] as const) {
    test(`inst3: the three answers and Not now, a thumb's size, whole, inside the screen at 360x800 in ${lng}`, async ({ page }) => {
      await openShot(page, "phone-today-line", { width: 360, height: 800 }, "ember", { reminder: "on", instrumentPicked: "0", lng });
      await reminderWhole(page);
      const ask = page.getByTestId("today-instrument-ask");
      await askAnswers(ask, "today-instrument-ask", true);
      await askFits(page, ask, 44);
      await noSidewaysScroll(page, "Today");
      await shot(page, `inst3-phone-today-ask-${lng}`);
    });
  }
});

/** The question (or its receipt): inside the window, each button at least `minTarget` px tall. */
async function askFits(page: Page, ask: ReturnType<Page["getByTestId"]>, minTarget: number) {
  await settleAnimations(page);
  const m = await ask.evaluate((el) => {
    const r = el.getBoundingClientRect();
    const buttons = Array.from(el.querySelectorAll("button")).map((b) => {
      const br = b.getBoundingClientRect();
      const style = getComputedStyle(b);
      return {
        id: b.getAttribute("data-testid"),
        left: br.left,
        right: br.right,
        top: br.top,
        bottom: br.bottom,
        height: br.height,
        // inst3: the name whole, never cut or ellipsed.
        cut: b.scrollWidth > b.clientWidth + 1 || style.textOverflow === "ellipsis",
      };
    });
    return { left: r.left, right: r.right, top: r.top, bottom: r.bottom, vw: window.innerWidth, buttons };
  });
  expect(m.left).toBeGreaterThanOrEqual(0);
  expect(m.right).toBeLessThanOrEqual(m.vw + 0.5);
  for (const b of m.buttons) {
    expect(b.left, `${b.id} starts off the screen`).toBeGreaterThanOrEqual(0);
    expect(b.right, `${b.id} ends off the screen`).toBeLessThanOrEqual(m.vw + 0.5);
    expect(b.height, `${b.id} is under ${minTarget} px`).toBeGreaterThanOrEqual(minTarget - 0.5);
    // inst3: inside the question's own box, and its name whole.
    expect(b.left, `${b.id} starts outside its row`).toBeGreaterThanOrEqual(m.left - 0.5);
    expect(b.right, `${b.id} ends outside its row`).toBeLessThanOrEqual(m.right + 0.5);
    expect(b.top, `${b.id} starts above its row`).toBeGreaterThanOrEqual(m.top - 0.5);
    expect(b.bottom, `${b.id} ends below its row`).toBeLessThanOrEqual(m.bottom + 0.5);
    expect(b.cut, `${b.id}'s name is cut`).toBe(false);
  }
  // inst3: every answer (and "Not now") the same height.
  const heights = m.buttons.map((b) => b.height);
  if (heights.length > 1) {
    expect(Math.max(...heights) - Math.min(...heights), "the answers are not the same height").toBeLessThan(1);
  }
  return m.buttons;
}

/** inst3: the wizard's three answers, in its order, then "Not now" where it is offered. */
async function askAnswers(ask: ReturnType<Page["getByTestId"]>, testId: string, notNow: boolean) {
  const ids = await ask.locator("button").evaluateAll((bs) => bs.map((b) => b.getAttribute("data-testid")));
  const three = ["electric-guitar", "acoustic-guitar", "bass"].map((id) => `${testId}-${id}`);
  expect(ids).toEqual(notNow ? [...three, `${testId}-not-now`] : three);
}

async function rowFits(page: Page, minTarget: number) {
  const row = page.getByTestId("coach-reminder-row");
  await row.scrollIntoViewIfNeeded();
  const m = await row.evaluate((el) => {
    const panel = el.closest("section.settings-section")!.getBoundingClientRect();
    const controls = Array.from(el.querySelectorAll("button, input")).map((c) => {
      const r = c.getBoundingClientRect();
      return { id: c.getAttribute("data-testid"), left: r.left, right: r.right, width: r.width, height: r.height };
    });
    return { panel: { left: panel.left, right: panel.right }, controls };
  });
  for (const c of m.controls) {
    expect(c.left, `${c.id} starts outside its panel`).toBeGreaterThanOrEqual(m.panel.left - 0.5);
    expect(c.right, `${c.id} ends outside its panel`).toBeLessThanOrEqual(m.panel.right + 0.5);
    expect(c.height, `${c.id} is under ${minTarget} px`).toBeGreaterThanOrEqual(minTarget - 0.5);
    if (minTarget >= 44) expect(c.width, `${c.id} is narrower than a thumb`).toBeGreaterThanOrEqual(43.5);
  }
  return m;
}

test.describe("Settings → Coach → Practice reminder", () => {
  for (const size of [
    { width: 1400, height: 900 },
    { width: 1024, height: 900 },
    { width: 520, height: 900 },
  ]) {
    test(`off, then on, inside its panel at ${size.width}px`, async ({ page }) => {
      await openShot(page, "settings-update", size);
      const m = await rowFits(page, 20);
      expect(m.controls).toHaveLength(2);
      await shot(page, `reminder-settings-off-${size.width}`);
      await page.getByTestId("coach-reminder-on").click();
      await expect(page.getByTestId("coach-reminder-time")).toHaveValue("18:00");
      const on = await rowFits(page, 20);
      expect(on.controls).toHaveLength(2 + 1 + 7);
      await noSidewaysScroll(page, "Settings");
      await page.getByTestId("coach-reminder-row").scrollIntoViewIfNeeded();
      await shot(page, `reminder-settings-on-${size.width}`);
    });
  }

  test("in Manuscript, on", async ({ page }) => {
    await openShot(page, "settings-update", { width: 1400, height: 900 }, "manuscript", { reminder: "on" });
    await rowFits(page, 20);
    await page.getByTestId("coach-reminder-row").scrollIntoViewIfNeeded();
    await shot(page, "reminder-settings-on-1400-manuscript");
  });
});

test.describe("Settings → Practice reminder on a phone", () => {
  test.use({ baseURL: MOBILE_URL, isMobile: true, hasTouch: true });
  test("its own section, every control 44 px, inside the panel", async ({ page }) => {
    // A phone has no rail: Settings is its tab (as phone-tabs.spec does it).
    await openShot(page, "metronome", { width: 360, height: 800 }, "ember", { reminder: "on" });
    await page.click('.mobile-tab[data-tab="settings"]');
    await page.waitForSelector(".settings-section");
    // Leg c6a: the row sits in Settings → Coach's Suggestions group on a phone too.
    await expect(page.locator('#settings-coach [data-coach-group="suggestions"] [data-testid="coach-reminder-row"]')).toHaveCount(1);
    await rowFits(page, 44);
    await noSidewaysScroll(page, "Settings");
    await page.getByTestId("coach-reminder-row").scrollIntoViewIfNeeded();
    await shot(page, "reminder-phone-settings-on");
  });

  test("inst1: a fallback player is asked in the row, every control 44 px, inside the panel", async ({ page }) => {
    await openShot(page, "metronome", { width: 360, height: 800 }, "ember", { reminder: "on", instrumentPicked: "0" });
    await page.click('.mobile-tab[data-tab="settings"]');
    await page.waitForSelector(".settings-section");
    await expect(page.getByTestId("coach-reminder-instrument-ask")).toHaveText(/What do you play\?/);
    await askAnswers(page.getByTestId("coach-reminder-instrument-ask"), "coach-reminder-instrument-ask", false);
    await rowFits(page, 44);
    await askFits(page, page.getByTestId("coach-reminder-instrument-ask"), 44);
    await noSidewaysScroll(page, "Settings");
    await page.getByTestId("coach-reminder-instrument-ask").scrollIntoViewIfNeeded();
    await shot(page, "inst1-phone-settings-ask");
  });

  // inst3: the three in German on a phone.
  test("inst3: the three answers in German, a thumb's size, whole, inside the panel at 360", async ({ page }) => {
    await openShot(page, "metronome", { width: 360, height: 800 }, "ember", { reminder: "on", instrumentPicked: "0", lng: "de" });
    await page.click('.mobile-tab[data-tab="settings"]');
    await page.waitForSelector(".settings-section");
    const ask = page.getByTestId("coach-reminder-instrument-ask");
    await askAnswers(ask, "coach-reminder-instrument-ask", false);
    await rowFits(page, 44);
    await askFits(page, ask, 44);
    await noSidewaysScroll(page, "Settings");
    await ask.scrollIntoViewIfNeeded();
    await shot(page, "inst3-phone-settings-ask-de");
  });
});

for (const lng of ["en", "de", "fr"] as const) {
  test(`inst1: Settings → Coach asks a fallback player in the reminder's row, inside its panel at 1024 in ${lng}`, async ({ page }) => {
    await openShot(page, "settings-update", { width: 1024, height: 900 }, "ember", { reminder: "on", instrumentPicked: "0", lng });
    const ask = page.getByTestId("coach-reminder-instrument-ask");
    if (lng === "en") await expect(ask).toHaveText(/What do you play\?/);
    // inst3: the wizard's three; inst2: Settings keeps asking, with no "Not now".
    await askAnswers(ask, "coach-reminder-instrument-ask", false);
    await expect(page.getByTestId("coach-reminder-instrument-ask-not-now")).toHaveCount(0);
    await rowFits(page, 20);
    await ask.scrollIntoViewIfNeeded();
    await askFits(page, ask, 20);
    await page.getByTestId("coach-reminder-row").scrollIntoViewIfNeeded();
    await shot(page, lng === "en" ? "inst1-settings-ask-1024" : `inst3-settings-ask-1024-${lng}`);
  });
}
