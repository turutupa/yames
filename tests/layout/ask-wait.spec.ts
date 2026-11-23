import { test, expect, type Page } from "@playwright/test";
import { readFileSync, readdirSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { openShot, noSidewaysScroll, MOBILE_URL } from "./fits";

/**
 * Leg advw: the working line while a question waits for the worker ("One
 * moment: I am finishing your report first." and its "something else" twin),
 * measured in the 360 px Ask drawer for every locale: the line and its Stop
 * inside the drawer, nothing cut off, no sideways scroll, three lines at most.
 *
 * A phone never runs a model turn, so no live turn can be put in this drawer:
 * the line is added to the thread with the panel's own markup and classes
 * (`AskPanel.tsx`, case "model"), each locale's text read from its
 * `ask.json`. The drawer is the narrowest Ask there is.
 *
 * Pictures go to `$YAMES_SHOT_DIR` when it is set; never to a fixed path.
 */

const SHOTS = process.env.YAMES_SHOT_DIR;
const LOCALES = join(dirname(fileURLToPath(import.meta.url)), "../../src/locales");

function lines(): Array<{ lng: string; key: string; text: string; stop: string }> {
  const out: Array<{ lng: string; key: string; text: string; stop: string }> = [];
  for (const lng of readdirSync(LOCALES)) {
    const ask = JSON.parse(readFileSync(join(LOCALES, lng, "ask.json"), "utf8")) as { ask?: { model?: Record<string, string> }; model?: Record<string, string> };
    const model = ask.ask?.model ?? ask.model;
    if (!model) throw new Error(`${lng}: no model block in ask.json`);
    for (const key of ["waitBusy"]) {
      expect(model[key], `${lng}: model.${key}`).toBeTruthy();
      out.push({ lng, key, text: model[key], stop: model.stop });
    }
  }
  return out;
}

async function putLine(page: Page, panel: string, text: string, stop: string) {
  await page.evaluate(
    ([p, t, s]) => {
      const thread = document.querySelector(`${p} .ask-thread`) ?? document.querySelector(`${p} .ask-turn`)?.parentElement;
      if (!thread) throw new Error(`no thread in ${p}`);
      document.querySelector("[data-advw-line]")?.remove();
      const row = document.createElement("div");
      row.className = "ask-turn ask-turn-pending ask-model-working";
      row.setAttribute("data-advw-line", "1");
      const span = document.createElement("span");
      span.textContent = t;
      const button = document.createElement("button");
      button.type = "button";
      button.className = "ask-tool-quiet";
      button.textContent = s;
      row.append(span, " ", button);
      thread.append(row);
      row.scrollIntoView({ block: "nearest" });
    },
    [panel, text, stop],
  );
}

/** Every locale's line in `panel`: inside it, nothing cut off, three lines at most. */
async function measure(page: Page, panel: string, label: string) {
  await page.locator(`${panel} .ask-input`).fill("why is 90 slow?");
  await page.keyboard.press("Enter");
  await expect(page.locator(`${panel} .ask-turn-app`).first()).toBeVisible();
  await page.waitForTimeout(400);
  const box = (await page.locator(panel).boundingBox())!;
  let widest = { lng: "", key: "", height: 0 };
  for (const { lng, key, text, stop } of lines()) {
    await putLine(page, panel, text, stop);
    const m = await page.evaluate(() => {
      const row = document.querySelector("[data-advw-line]") as HTMLElement;
      const span = row.querySelector("span")!;
      const button = row.querySelector("button")!;
      const r = row.getBoundingClientRect();
      const b = button.getBoundingClientRect();
      const lineHeight = parseFloat(getComputedStyle(span).lineHeight) || 20;
      return { left: r.left, right: r.right, bRight: b.right, bLeft: b.left, overflow: row.scrollWidth - row.clientWidth, height: r.height, lines: Math.round(span.getBoundingClientRect().height / lineHeight) };
    });
    const where = `${label}, ${lng} model.${key}`;
    expect(m.left, `${where}: left`).toBeGreaterThanOrEqual(box.x - 0.5);
    expect(m.right, `${where}: right`).toBeLessThanOrEqual(box.x + box.width + 0.5);
    expect(m.bRight, `${where}: Stop's right`).toBeLessThanOrEqual(box.x + box.width + 0.5);
    expect(m.overflow, `${where}: cut off`).toBeLessThanOrEqual(1);
    expect(m.lines, `${where}: lines`).toBeLessThanOrEqual(3);
    if (m.height > widest.height) widest = { lng, key, height: m.height };
    if (SHOTS) await page.screenshot({ path: `${SHOTS}/advw-wait-${label.replace(/\W+/g, "-")}-${lng}.png` });
  }
  console.log(`[advw] ${label}: tallest waiting line ${widest.lng} model.${widest.key}, ${Math.round(widest.height)} px`);
  await noSidewaysScroll(page, `${label} with the waiting line`);
  return box;
}

test.describe("on a computer, where the wait happens", () => {
  test("the desktop Ask panel at 1024 x 700, the narrowest window the suite measures it in", async ({ page }) => {
    test.slow();
    await openShot(page, "metronome", { width: 1024, height: 700 });
    await page.locator(".rail-footer .rail-action").first().click();
    await expect(page.locator(".ask-panel")).toBeVisible();
    await page.waitForTimeout(400);
    await measure(page, ".ask-panel", "desktop 1024");
  });
});

test.describe("the 360 px drawer, an upper bound (a phone runs no model turn)", () => {
  // The drawer is the phone build's (as ask.spec.ts's "Ask on a phone").
  test.use({ baseURL: MOBILE_URL, isMobile: true, hasTouch: true });

  test("the waiting line fits the 360 px Ask drawer in every locale", async ({ page }) => {
    test.slow();
    await openShot(page, "phone-today-returning", { width: 844, height: 390 });
    await page.locator('[data-testid="header-ask"]').click();
    await expect(page.locator(".sheet--ask")).toBeVisible();
    const box = await measure(page, ".sheet--ask", "drawer 360");
    expect(Math.round(box.width)).toBe(360);
  });
});
