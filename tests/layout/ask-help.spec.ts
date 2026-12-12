import { test, expect, type Page } from "@playwright/test";
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { openShot, settleAnimations, noSidewaysScroll, MOBILE_URL } from "./fits";

/**
 * The help set in Ask (legs c2cb / c2cc; DESIGN 5.3, 5.5): a typed question a
 * Path passage answers, quoted with its Step (English at 1440, Japanese on a
 * phone); "What is this screen for?" (`explain_screen`) on Today and on the
 * Session's result, at 1440 and on a phone, in Ember and Manuscript; and the
 * one sentence a tuning question gets, with "slow the tune down" left alone.
 *
 * The questions typed come from search's own fixtures
 * (`src/coach/ask/searchData/fixtures/<lng>.json`): the first one the loaded
 * Paths answer is used, as `askAnswerers.test.ts` picks it.
 *
 * Pictures go to `$YAMES_SHOT_DIR` when it is set; never to a fixed path.
 */

const SHOTS = process.env.YAMES_SHOT_DIR;

async function shot(page: Page, name: string) {
  if (SHOTS) await page.screenshot({ path: `${SHOTS}/${name}.png` });
}

function questions(lng: string): string[] {
  const file = join(dirname(fileURLToPath(import.meta.url)), "../../src/coach/ask/searchData/fixtures", `${lng}.json`);
  return (JSON.parse(readFileSync(file, "utf8")) as { questions: Array<{ q: string }> }).questions.map((x) => x.q);
}

async function send(page: Page, panel: string, text: string) {
  await page.locator(`${panel} [data-testid=ask-input]`).fill(text);
  await page.locator(`${panel} [data-testid=ask-send]`).click();
}

// A model-off pointer (leg w3-askoff) is its own turn, drawn as a tool turn.
const turns = (page: Page, panel: string) => page.locator(`${panel} .ask-thread :is(.ask-turn, .ask-pointer)`);
const lastCard = (page: Page, panel: string) => page.locator(`${panel} [data-testid=ask-card]`).last();

/** Sends fixture questions until one is answered by a quoted passage; returns it. */
async function askUntilSearch(page: Page, panel: string, lng: string): Promise<string> {
  for (const q of questions(lng)) {
    const before = await turns(page, panel).count();
    await send(page, panel, q);
    await expect.poll(() => turns(page, panel).count()).toBeGreaterThanOrEqual(before + 2);
    if ((await turns(page, panel).last().getAttribute("data-card")) === "search") return q;
  }
  throw new Error(`no ${lng} fixture question was answered by a Path passage`);
}

/** Every card and chip inside the panel, nothing cut off, nothing sideways. */
async function cardsHold(page: Page, panel: string, where: string) {
  const box = (await page.locator(panel).boundingBox())!;
  const items = await page.evaluate(
    (sel) =>
      [...document.querySelectorAll(`${sel} :is(.ask-turn-card, .ask-turn-card *, .ask-card-chips button, .ask-empty-text)`)]
        .filter((e) => e.getBoundingClientRect().width > 0)
        .map((e) => {
          const r = e.getBoundingClientRect();
          return { cls: `${e.tagName.toLowerCase()}.${e.className}`, left: r.left, right: r.right, overflow: e.scrollWidth - e.clientWidth };
        }),
    panel,
  );
  expect(items.length, `${where}: something to measure`).toBeGreaterThan(0);
  for (const b of items) {
    expect(b.left, `${where}: ${b.cls} left`).toBeGreaterThanOrEqual(box.x - 0.5);
    expect(b.right, `${where}: ${b.cls} right`).toBeLessThanOrEqual(box.x + box.width + 0.5);
    expect(b.overflow, `${where}: ${b.cls} cut off`).toBeLessThanOrEqual(1);
  }
  await noSidewaysScroll(page, where);
}

async function openOnToday(page: Page, panel: string) {
  if (panel === ".ask-panel") await page.locator(".rail-footer .rail-action").first().click();
  else await page.locator('[data-testid="header-ask"]').click();
  await expect(page.locator(panel)).toBeVisible();
  await settleAnimations(page);
  await page.waitForTimeout(400);
}

async function openInSession(page: Page, panel: string) {
  await settleAnimations(page);
  await page.waitForTimeout(600);
  await page.locator('[data-testid="session-coach-ask"]').click();
  await expect(page.locator(panel)).toBeVisible();
  await settleAnimations(page);
  await page.waitForTimeout(400);
}

async function helpChip(page: Page, panel: string, startsWith: string, where: string) {
  const chips = page.locator(`${panel} [data-testid=ask-card-chips] button`);
  await expect(chips.first()).toBeVisible();
  expect(await chips.count(), `${where}: three chips at most`).toBeLessThanOrEqual(3);
  await page.locator(`${panel} [data-testid=ask-card-chip-help]`).click();
  const card = lastCard(page, panel);
  await expect(card).toHaveAttribute("data-card", "help");
  await expect(card).toContainText(startsWith);
  await page.locator(`${panel} .ask-thread`).evaluate((el) => (el.scrollTop = el.scrollHeight));
  await cardsHold(page, panel, where);
}

test("at 1440, Ember: a Path passage answers a typed question, and a tuning question gets one sentence", async ({ page }) => {
  await openShot(page, "today-returning", { width: 1440, height: 900 }, "ember");
  await openOnToday(page, ".ask-panel");
  await askUntilSearch(page, ".ask-panel", "en");
  await expect(lastCard(page, ".ask-panel")).toContainText("From the Path");
  await page.locator(".ask-panel .ask-thread").evaluate((el) => (el.scrollTop = el.scrollHeight));
  await cardsHold(page, ".ask-panel", "search 1440");
  await shot(page, "ember-help-search-1440");

  await send(page, ".ask-panel", "How do I tune my guitar?");
  await expect(lastCard(page, ".ask-panel")).toHaveAttribute("data-card", "help");
  await expect(lastCard(page, ".ask-panel")).toContainText("The app has no tuner yet");
  // "The tune" is the piece being played: never the tuning line (review of c2cb, H1).
  const before = await turns(page, ".ask-panel").count();
  await send(page, ".ask-panel", "which bar of the tune slipped?");
  await expect.poll(() => turns(page, ".ask-panel").count()).toBeGreaterThanOrEqual(before + 2);
  await expect(page.locator(".ask-panel [data-testid=ask-card]", { hasText: "The app has no tuner yet" })).toHaveCount(1);
  await page.locator(".ask-panel .ask-thread").evaluate((el) => (el.scrollTop = el.scrollHeight));
  await cardsHold(page, ".ask-panel", "tuning 1440");
  await shot(page, "ember-help-tuning-1440");
});

test("at 1440, Manuscript: 'What is this screen for?' on Today", async ({ page }) => {
  await openShot(page, "today-returning", { width: 1440, height: 900 }, "manuscript");
  await openOnToday(page, ".ask-panel");
  await helpChip(page, ".ask-panel", "Today builds your Session", "today 1440");
  await shot(page, "manuscript-help-today-1440");
});

test("at 1440, Ember: 'What is this screen for?' on the Session's result", async ({ page }) => {
  await openShot(page, "session-result", { width: 1440, height: 900 }, "ember");
  await openInSession(page, ".ask-panel");
  await helpChip(page, ".ask-panel", "This is how the Take went", "result 1440");
  await shot(page, "ember-help-result-1440");
});

/**
 * The authored general advice (leg adv2), dark in the app: `?advice=1` turns it
 * on through the harness's own seam (`src/shots/main.tsx`; shots.html is not
 * part of the app's build). The entries are tried longest heading first (then
 * longest answer), by their own first question, until one is answered by its
 * entry (help and the Paths come first, so a few are answered by those); that
 * heading and every other heading of the same length that its entry answers
 * are measured (adv9c, review adv9a finding 7).
 */
function adviceByLength(): Array<{ ask: string; answer: string; title: string }> {
  const file = join(dirname(fileURLToPath(import.meta.url)), "../../src/coach/ask/advice/text/en.json");
  const entries = (JSON.parse(readFileSync(file, "utf8")) as { entries: Record<string, { title: string; asks: string[]; answer: string }> }).entries;
  // adv8: the longest title first (the heading is the new thing measured), then the longest answer.
  return Object.values(entries)
    .map((e) => ({ ask: e.asks[0], answer: e.answer, title: e.title }))
    .sort((a, b) => b.title.length - a.title.length || b.answer.length - a.answer.length);
}

async function askUntilAdvice(page: Page, panel: string, where: string): Promise<string[]> {
  const all = adviceByLength();
  // adv9 (review adv8 finding 8): the longest heading that answers its own first ask is measured,
  // every longer one skipped is named, and the run logs which it was. adv9c (review adv9a finding 7):
  // and every other heading of that same length (two tie at 50), so a tie is not broken by answer
  // length; the last card left in the thread is a measured one, for `adviceHolds`.
  const skipped: string[] = [];
  const measured: Array<{ ask: string; title: string }> = [];
  for (const { ask, answer, title } of all) {
    if (measured.length > 0 && title.length < measured[0].title.length) break;
    const before = await turns(page, panel).count();
    await send(page, panel, ask);
    await expect.poll(() => turns(page, panel).count()).toBeGreaterThanOrEqual(before + 2);
    const card = lastCard(page, panel);
    if ((await card.locator('.coach-block-source[data-source="general"]').count()) > 0) {
      // The card may draw a long answer as several text blocks: compared without the spaces between them.
      const squash = (s: string) => s.replace(/\s+/g, "");
      expect(squash(await card.innerText())).toContain(squash(answer));
      // adv8: its title is the card's heading, inside the card, above the answer, whole.
      const heading = card.locator("[data-testid=ask-card-heading]");
      await expect(heading).toHaveText(title);
      const h = (await heading.boundingBox())!;
      const first = (await card.locator(".coach-block-sentence").first().boundingBox())!;
      const box = (await card.boundingBox())!;
      expect(h.y + h.height, "the heading above the answer").toBeLessThanOrEqual(first.y + 0.5);
      expect(h.x, "the heading inside the card").toBeGreaterThanOrEqual(box.x - 0.5);
      expect(h.x + h.width, "the heading inside the card").toBeLessThanOrEqual(box.x + box.width + 0.5);
      const clipped = await heading.evaluate((el) => el.scrollWidth - el.clientWidth > 1 || el.scrollHeight - el.clientHeight > 1);
      expect(clipped, "the heading not clipped").toBe(false);
      const note = `${where}: measured "${title}" (${title.length} characters; the longest of ${all.length} is ${all[0].title.length}; ${skipped.length} as long or longer skipped, answered by help or a Path: ${skipped.map((s) => `"${s}"`).join(", ") || "none"})`;
      test.info().annotations.push({ type: "advice-heading", description: note });
      console.log(`[advice-heading] ${note}`);
      measured.push({ ask, title });
      continue;
    }
    skipped.push(title);
  }
  if (measured.length === 0) throw new Error("no advice entry answered its own question");
  // adv12: the triage entry's heading is the longest, and its first ask is a symptom question the route
  // sends to it: it must be the one measured, at 360 and at 1440.
  expect(measured.map((m) => m.title), "the triage heading measured").toContain("Whether a buzz or dead note is the hands or instrument");
  const last = lastCard(page, panel);
  if ((await last.locator('.coach-block-source[data-source="general"]').count()) === 0) {
    // A skipped tie came after the last measured one: ask that one again so the thread ends on it.
    const before = await turns(page, panel).count();
    await send(page, panel, measured[measured.length - 1].ask);
    await expect.poll(() => turns(page, panel).count()).toBeGreaterThanOrEqual(before + 2);
  }
  return measured.map((m) => m.title);
}

async function adviceHolds(page: Page, panel: string, where: string) {
  const card = lastCard(page, panel);
  await expect(card).toHaveAttribute("data-card", "help");
  const label = card.locator('.coach-block-source[data-source="general"]');
  await page.locator(`${panel} .ask-thread`).evaluate((el) => (el.scrollTop = el.scrollHeight));
  await expect(label).toBeVisible();
  await expect(label).toContainText("General advice");
  await cardsHold(page, panel, where);
}

/**
 * adv13: the instrument caveat, drawn under the heading and above the answer of a prone entry
 * (`SYMPTOM_PRONE_IDS`), measured with the longest prone heading. The question is not one of the entry's
 * own asks (an ask is a close restatement and gets the entry bare); `advice.caveat.test.ts` pins that it
 * comes out as that entry under the caveat and that its heading is the longest prone one.
 */
const CAVEAT_QUESTION = "my bass sounds thin when i play with a pick";

function proneLongest(): { titles: string[]; caveat: string } {
  const here = dirname(fileURLToPath(import.meta.url));
  const text = JSON.parse(readFileSync(join(here, "../../src/coach/ask/advice/text/en.json"), "utf8")) as {
    caveat: string;
    entries: Record<string, { title: string }>;
  };
  const ts = readFileSync(join(here, "../../src/coach/ask/advice/advice.ts"), "utf8");
  const block = ts.slice(ts.indexOf("export const SYMPTOM_PRONE_IDS"), ts.indexOf("];", ts.indexOf("export const SYMPTOM_PRONE_IDS")));
  const ids = [...block.matchAll(/"([a-zA-Z]+\.[a-zA-Z]+)"/g)].map((m) => m[1]);
  const titles = ids.map((id) => text.entries[id].title);
  const longest = Math.max(...titles.map((t) => t.length));
  return { titles: titles.filter((t) => t.length === longest), caveat: text.caveat };
}

async function caveatHolds(page: Page, panel: string, where: string) {
  const { titles, caveat } = proneLongest();
  const before = await turns(page, panel).count();
  await send(page, panel, CAVEAT_QUESTION);
  await expect.poll(() => turns(page, panel).count()).toBeGreaterThanOrEqual(before + 2);
  const card = lastCard(page, panel);
  await page.locator(`${panel} .ask-thread`).evaluate((el) => (el.scrollTop = el.scrollHeight));
  const heading = card.locator("[data-testid=ask-card-heading]");
  const note = card.locator("[data-testid=ask-card-caveat]");
  await expect(note).toHaveText(caveat);
  expect(titles, `${where}: the longest prone heading`).toContain((await heading.innerText()).trim());
  const h = (await heading.boundingBox())!;
  const c = (await note.boundingBox())!;
  const first = (await card.locator(".coach-block-sentence").first().boundingBox())!;
  const box = (await card.boundingBox())!;
  expect(c.y, `${where}: the caveat under the heading`).toBeGreaterThanOrEqual(h.y + h.height - 0.5);
  expect(c.y + c.height, `${where}: the caveat above the answer`).toBeLessThanOrEqual(first.y + 0.5);
  expect(c.x, `${where}: the caveat inside the card`).toBeGreaterThanOrEqual(box.x - 0.5);
  expect(c.x + c.width, `${where}: the caveat inside the card`).toBeLessThanOrEqual(box.x + box.width + 0.5);
  for (const el of [heading, note]) {
    const clipped = await el.evaluate((e) => e.scrollWidth - e.clientWidth > 1 || e.scrollHeight - e.clientHeight > 1);
    expect(clipped, `${where}: not clipped`).toBe(false);
  }
  // The source line stays as it is, under the answer.
  await expect(card.locator('.coach-block-source[data-source="general"]')).toContainText("General advice");
  await cardsHold(page, panel, where);
}

test("at 1440, Ember: an authored advice entry (switch on through the harness), labelled, inside the panel", async ({ page }) => {
  await openShot(page, "today-returning", { width: 1440, height: 900 }, "ember", { advice: "1" });
  await openOnToday(page, ".ask-panel");
  await askUntilAdvice(page, ".ask-panel", "advice 1440");
  await adviceHolds(page, ".ask-panel", "advice 1440");
  await shot(page, "ember-advice-1440");
  await caveatHolds(page, ".ask-panel", "advice caveat 1440");
  await shot(page, "ember-advice-caveat-1440");
});

test.describe("the authored advice on a 360 px phone", () => {
  test.use({ baseURL: MOBILE_URL, isMobile: true, hasTouch: true });

  test("Manuscript: an authored advice entry, labelled, nothing off the edge", async ({ page }) => {
    await openShot(page, "phone-today-returning", { width: 360, height: 800 }, "manuscript", { advice: "1" });
    await openOnToday(page, ".ask-sheet");
    await askUntilAdvice(page, ".ask-sheet", "advice phone 360");
    await adviceHolds(page, ".ask-sheet", "advice phone 360");
    await shot(page, "manuscript-advice-phone-360");
    await caveatHolds(page, ".ask-sheet", "advice caveat phone 360");
    await shot(page, "manuscript-advice-caveat-phone-360");
  });
});

test.describe("the help set on a phone", () => {
  test.use({ baseURL: MOBILE_URL, isMobile: true, hasTouch: true });

  test("in Japanese, Manuscript: a Path passage answers a typed question", async ({ page }) => {
    await openShot(page, "phone-today-returning", { width: 390, height: 844 }, "manuscript", { lng: "ja" });
    await openOnToday(page, ".ask-sheet");
    await askUntilSearch(page, ".ask-sheet", "ja");
    await page.locator(".ask-sheet .ask-thread").evaluate((el) => (el.scrollTop = el.scrollHeight));
    await cardsHold(page, ".ask-sheet", "search phone ja");
    await shot(page, "manuscript-help-search-phone-ja");
  });

  test("Ember: 'What is this screen for?' on Today", async ({ page }) => {
    await openShot(page, "phone-today-returning", { width: 390, height: 844 }, "ember");
    await openOnToday(page, ".ask-sheet");
    await helpChip(page, ".ask-sheet", "Today builds your Session", "today phone");
    await shot(page, "ember-help-today-phone");
  });

  test("Manuscript: 'What is this screen for?' on the Session's result", async ({ page }) => {
    await openShot(page, "phone-session-result", { width: 390, height: 844 }, "manuscript");
    await openInSession(page, ".ask-sheet");
    await helpChip(page, ".ask-sheet", "This is how the Take went", "result phone");
    await shot(page, "manuscript-help-result-phone");
  });
});
