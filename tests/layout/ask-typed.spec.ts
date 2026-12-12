import { test, expect, type Page } from "@playwright/test";
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { openShot, settleAnimations, notHitTestable, noSidewaysScroll, MOBILE_URL } from "./fits";

/**
 * A typed command in Ask (leg t1b2b; mock 16, items 1 and 3): the player types
 * "open paths" in the box and sends it; the router makes it a call, the runner
 * goes, and the thread shows the player's words and the receipt with its way
 * back. Then a never-list request, typed: "that one is yours". At 1440 in
 * English, and on a phone in Japanese (a language written without spaces).
 *
 * The words typed come from each language's own lines
 * (`src/coach/ask/commands/lines/<lng>.json`), the same ones its table test
 * proves. Pictures go to `$YAMES_ASK_SHOTS`.
 */

const SHOTS = process.env.YAMES_ASK_SHOTS;

type Lines = { commands: Array<{ id: string; text: string }>; nearMissYours: Array<[string, string]> };

function lines(lng: string): Lines {
  return JSON.parse(readFileSync(join(dirname(fileURLToPath(import.meta.url)), "../../src/coach/ask/commands/lines", `${lng}.json`), "utf8")) as Lines;
}

function typed(lng: string, id: string): string {
  const line = lines(lng).commands.find((c) => c.id === id);
  if (!line) throw new Error(`no ${id} line for ${lng}`);
  return line.text;
}

function yours(lng: string, item: string): string {
  const line = lines(lng).nearMissYours.find(([, i]) => i === item);
  if (!line) throw new Error(`no ${item} near-miss for ${lng}`);
  return line[0];
}

async function shot(page: Page, name: string) {
  if (SHOTS) await page.screenshot({ path: `${SHOTS}/${name}.png` });
}

async function send(page: Page, panel: string, text: string) {
  const box = page.locator(`${panel} [data-testid=ask-input]`);
  await box.fill(text);
  await page.locator(`${panel} [data-testid=ask-send]`).click();
}

/** Everything of the thread inside the panel, nothing solid, nothing sideways. */
async function threadHolds(page: Page, panel: string, where: string, minTarget = 0) {
  const box = (await page.locator(panel).boundingBox())!;
  const items = await page.evaluate(
    (sel) =>
      [...document.querySelectorAll(`${sel} :is(.ask-turn, .ask-tool, .ask-tool-btn, .ask-tool-quiet, .ask-receipt-text)`)].map((e) => {
        const r = e.getBoundingClientRect();
        return { cls: e.className, left: r.left, right: r.right, height: r.height, overflow: e.scrollWidth - e.clientWidth };
      }),
    panel,
  );
  for (const b of items) {
    expect(b.left, `${where}: ${b.cls} left`).toBeGreaterThanOrEqual(box.x - 0.5);
    expect(b.right, `${where}: ${b.cls} right`).toBeLessThanOrEqual(box.x + box.width + 0.5);
    expect(b.overflow, `${where}: ${b.cls} cut off`).toBeLessThanOrEqual(1);
  }
  if (minTarget > 0) {
    for (const b of items.filter((x) => /ask-tool-btn|ask-tool-quiet/.test(x.cls))) {
      expect(b.height, `${where}: ${b.cls} a thumb's target`).toBeGreaterThanOrEqual(minTarget);
    }
  }
  expect(await page.locator(`${panel} .btn-primary`).count(), `${where}: a solid button`).toBe(0);
  expect(await notHitTestable(page, `${panel} .ask-tool-btn`), where).toEqual([]);
  await noSidewaysScroll(page, where);
}

test("typed at 1440: a command and its receipt, then a never-list request", async ({ page }) => {
  await openShot(page, "today-returning", { width: 1440, height: 900 }, "ember");
  await page.locator(".rail-footer .rail-action").first().click();
  await expect(page.locator(".ask-panel")).toBeVisible();
  await settleAnimations(page);

  const command = typed("en", "openPaths");
  await send(page, ".ask-panel", command);
  const receipt = page.locator(".ask-panel [data-testid=ask-receipt]");
  await expect(receipt).toContainText("Opened Paths");
  await expect(receipt.locator("[data-testid=ask-undo]")).toHaveText("Back to Today");
  await expect(page.locator(".ask-panel .ask-turn-user").first()).toHaveText(command);
  await expect(page.locator("[data-testid=ask-input]")).toHaveValue("");

  await send(page, ".ask-panel", yours("en", "input"));
  await expect(page.locator(".ask-panel [data-testid=ask-yours]")).toBeVisible();
  await page.locator(".ask-panel .ask-thread").evaluate((el) => (el.scrollTop = el.scrollHeight));
  await threadHolds(page, ".ask-panel", "typed 1440");
  await shot(page, "ember-typed-1440");
});

test.describe("typed on a phone", () => {
  test.use({ baseURL: MOBILE_URL, isMobile: true, hasTouch: true });

  test("in Japanese: a command and its receipt, then a never-list request; every target 44 px", async ({ page }) => {
    await openShot(page, "phone-today-returning", { width: 390, height: 844 }, "ember", { lng: "ja" });
    await page.locator('[data-testid="header-ask"]').click();
    await expect(page.locator(".sheet--ask")).toBeVisible();
    await page.waitForTimeout(400);

    const command = typed("ja", "openPaths");
    await send(page, ".ask-sheet", command);
    await expect(page.locator(".ask-sheet [data-testid=ask-receipt]")).toBeVisible();
    await expect(page.locator(".ask-sheet .ask-turn-user").first()).toHaveText(command);

    await send(page, ".ask-sheet", yours("ja", "recording"));
    await expect(page.locator(".ask-sheet [data-testid=ask-yours]")).toBeVisible();
    await page.locator(".ask-sheet .ask-thread").evaluate((el) => (el.scrollTop = el.scrollHeight));
    await threadHolds(page, ".ask-sheet", "typed phone ja", 44);
    await shot(page, "ember-typed-phone-ja");
  });
});

/**
 * Ask with the coach model Off (leg w3-askoff; mocks `pointer-step`, `fallback-today`, `typing`,
 * `typing-thread`): the pointer card and the fallback inside the panel at 412 and 1440, and on a phone the
 * Session's Slower chip in view above the box with a draft typed and after an answer. Pictures go to
 * `$YAMES_ASKOFF_SHOTS` under the mocks' names.
 */
const OFF_SHOTS = process.env.YAMES_ASKOFF_SHOTS;
async function offShot(page: Page, name: string) {
  if (OFF_SHOTS) await page.screenshot({ path: `${OFF_SHOTS}/${name}.png` });
}

async function pointerAndFallback(page: Page, panel: string, where: string, minTarget: number, size: string) {
  await send(page, panel, "what is a triad");
  const pointer = page.locator(`${panel} [data-testid=ask-pointer]`);
  await expect(pointer).toBeVisible();
  await expect(pointer.locator("[data-testid=ask-pointer-open]")).toHaveText("Open this Step");
  await threadHolds(page, panel, `${where} pointer`, minTarget);
  await offShot(page, `pointer-step-ember-${size}`);
  await send(page, panel, "which guitar should I buy?");
  const fallback = page.locator(`${panel} [data-testid=ask-off-fallback]`);
  await expect(fallback).toContainText("No match for that.");
  await page.locator(`${panel} .ask-thread`).evaluate((el) => (el.scrollTop = el.scrollHeight));
  await threadHolds(page, panel, `${where} fallback`, minTarget);
  await offShot(page, `fallback-today-ember-${size}`);
}

test("model off at 1440: the pointer card and the fallback inside the panel", async ({ page }) => {
  await openShot(page, "today-returning", { width: 1440, height: 900 }, "ember");
  await page.locator(".rail-footer .rail-action").first().click();
  await expect(page.locator(".ask-panel")).toBeVisible();
  await settleAnimations(page);
  await pointerAndFallback(page, ".ask-panel", "off 1440", 0, "1440");
});

test.describe("model off on a phone", () => {
  test.use({ baseURL: MOBILE_URL, isMobile: true, hasTouch: true });

  test("the pointer card and the fallback inside the sheet at 412", async ({ page }) => {
    await openShot(page, "phone-today-returning", { width: 412, height: 915 }, "ember");
    await page.locator('[data-testid="header-ask"]').click();
    await expect(page.locator(".sheet--ask")).toBeVisible();
    await page.waitForTimeout(400);
    await pointerAndFallback(page, ".ask-sheet", "off 412", 44, "412");
  });

  test("in a Session the Slower chip stays in view above the box, with a draft and after an answer", async ({ page }) => {
    await openShot(page, "phone-session-ready", { width: 412, height: 915 }, "ember");
    await settleAnimations(page);
    await page.waitForTimeout(600);
    await page.locator('[data-testid="session-coach-ask"]').click();
    await expect(page.locator(".sheet--ask")).toBeVisible();
    await page.waitForTimeout(400);
    const box = page.locator(".ask-sheet [data-testid=ask-input]");
    const slower = page.locator(".ask-sheet [data-testid=ask-chip-row] [data-chip=slower]");
    const inView = async (where: string) => {
      await expect(slower, where).toBeVisible();
      const chip = (await slower.boundingBox())!;
      const input = (await box.boundingBox())!;
      expect(chip.y + chip.height, `${where}: above the box`).toBeLessThanOrEqual(input.y + 0.5);
      expect(chip.x + chip.width, `${where}: inside the window`).toBeLessThanOrEqual(page.viewportSize()!.width + 0.5);
      expect(chip.y, `${where}: in view`).toBeGreaterThanOrEqual(0);
    };
    await box.focus();
    await box.fill("this is too f");
    await inView("a draft");
    await noSidewaysScroll(page, "typing");
    await offShot(page, "typing-ember-412");
    await box.fill("this is too fast");
    await page.locator(".ask-sheet [data-testid=ask-send]").click();
    await expect(page.locator(".ask-sheet [data-testid=ask-proposal]")).toBeVisible();
    await box.focus();
    await box.fill("what n");
    await inView("after an answer");
    await offShot(page, "typing-thread-ember-412");
  });
});

/**
 * The built screens for the mocks' states (leg w3-askoff), only with `$YAMES_ASKOFF_SHOTS`: each state from a
 * fresh scene, Ember at 412 and 1440, and `pointer-step` in Ivory at 412.
 */
type OffState = { name: string; where: "today" | "session"; say?: string[]; draft?: string };
const OFF_STATES: OffState[] = [
  { name: "pointer-step", where: "today", say: ["what is a triad"] },
  { name: "pointer-path", where: "today", say: ["what chords are in the key of G?"] },
  { name: "fallback-today", where: "today", say: ["which guitar should I buy?"] },
  { name: "today-next", where: "today", say: ["what should I learn"] },
  { name: "fallback-session", where: "session", say: ["which strings should I buy?"] },
  { name: "s-a-too-fast", where: "session", say: ["this is too fast"] },
  { name: "s-b-command", where: "session", say: ["60 bpm"] },
  { name: "s-c-range", where: "session", say: ["200 bpm"] },
  { name: "s-d-loop", where: "session", say: ["loop bar 3"] },
  { name: "s-e-start", where: "session", say: ["start"] },
  { name: "s-f-next", where: "session", say: ["what next"] },
  { name: "typing", where: "session", draft: "this is too f" },
  { name: "typing-thread", where: "session", say: ["what next"], draft: "this is too f" },
];

async function offState(page: Page, state: OffState, phone: boolean, theme: string, size: string) {
  const scene = state.where === "today" ? "today-returning" : "session-ready";
  await openShot(page, phone ? `phone-${scene}` : scene, phone ? { width: 412, height: 915 } : { width: 1440, height: 900 }, theme);
  await settleAnimations(page);
  await page.waitForTimeout(600);
  if (state.where === "session") await page.locator('[data-testid="session-coach-ask"]').click();
  else if (phone) await page.locator('[data-testid="header-ask"]').click();
  else await page.locator(".rail-footer .rail-action").first().click();
  const panel = phone ? ".ask-sheet" : ".ask-panel";
  await expect(page.locator(panel)).toBeVisible();
  await page.waitForTimeout(400);
  for (const said of state.say ?? []) {
    await send(page, panel, said);
    await page.waitForTimeout(500);
  }
  if (state.name === "s-e-start") {
    // The Take starts and Ask closes; the record is there when Ask is opened again after the Take.
    await page.waitForTimeout(1500);
    if (await page.locator('[data-testid="session-coach-ask"]').isVisible()) await page.locator('[data-testid="session-coach-ask"]').click().catch(() => {});
    await page.waitForTimeout(600);
  }
  if (state.draft) {
    await page.locator(`${panel} [data-testid=ask-input]`).focus();
    await page.locator(`${panel} [data-testid=ask-input]`).fill(state.draft);
  } else {
    // After an answer the mocks show the keyboard down: the box lets go of the caret.
    await page.locator(`${panel} [data-testid=ask-input]`).blur().catch(() => {});
  }
  await settleAnimations(page);
  await page.screenshot({ path: `${OFF_SHOTS}/${state.name}-${theme}-${size}.png` });
}

test.describe("model off: the built screens (pictures)", () => {
  test.skip(!OFF_SHOTS, "YAMES_ASKOFF_SHOTS is not set");
  for (const state of OFF_STATES) {
    test(`${state.name} at 1440`, async ({ page }) => {
      test.slow();
      await offState(page, state, false, "ember", "1440");
    });
  }
});

test.describe("model off: the built screens on a phone (pictures)", () => {
  test.skip(!OFF_SHOTS, "YAMES_ASKOFF_SHOTS is not set");
  test.use({ baseURL: MOBILE_URL, isMobile: true, hasTouch: true });
  for (const state of OFF_STATES) {
    test(`${state.name} at 412`, async ({ page }) => {
      test.slow();
      await offState(page, state, true, "ember", "412");
    });
  }
  test("pointer-step at 412 in Ivory", async ({ page }) => {
    test.slow();
    await offState(page, OFF_STATES[0], true, "ivory", "412");
  });
});
