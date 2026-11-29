import { test, expect } from "@playwright/test";
import type { Page } from "@playwright/test";
import { openShot, noSidewaysScroll, insideViewport } from "./fits";

/** Pictures only when `YAMES_SHOT_DIR` names a folder; a test never writes to a fixed path. */
const SHOTS_DIR = process.env.YAMES_SHOT_DIR;

async function shot(page: Page, name: string) {
  if (SHOTS_DIR) await page.screenshot({ path: `${SHOTS_DIR}/${name}.png` });
}

/**
 * The first run, measured (MVP, 2026-11-16).
 *
 * Each scene is reached by pressing what a new player presses (`shots/main.tsx`):
 * Set me up, an instrument, Next, then the input step with the mocked
 * interface heard, or silent, or with no device at all. A scene that reaches
 * `__SHOT_READY__` has proved those steps still lead to it. On top of that the
 * wizard's card must fit the window, and the control a player needs next must
 * be inside it, at the widest and narrowest sizes the app is held to.
 */
const SCENES: Record<string, string> = {
  "firstrun-welcome": ".onboarding-welcome-actions .onboarding-btn-primary",
  "firstrun-instrument": ".onboarding-footer .onboarding-btn-primary",
  "firstrun-welcome-fresh": ".onboarding-welcome-actions .onboarding-btn-primary",
  "firstrun-start": ".onboarding-footer .onboarding-btn-primary",
  "firstrun-start-harmony": ".onboarding-footer .onboarding-btn-primary",
  "firstrun-hands-free": ".onboarding-footer .onboarding-btn-primary",
  "firstrun-input": ".onboarding-footer .onboarding-btn-primary",
  "firstrun-input-silent": '[data-testid="audio-input-skip"]',
  "firstrun-input-none": '[data-testid="audio-input-skip"]',
  "firstrun-ready": ".onboarding-ready-actions .onboarding-btn-primary",
  "firstrun-ready-harmony": ".onboarding-ready-actions .onboarding-btn-primary",
};

const SIZES = [
  { name: "wide", width: 1400, height: 900 },
  { name: "narrow", width: 620, height: 780 },
];

for (const [scene, next] of Object.entries(SCENES)) {
  for (const size of SIZES) {
    test(`${scene} fits at ${size.name} (${size.width}px)`, async ({ page }) => {
      await openShot(page, scene, size);
      await noSidewaysScroll(page, `${scene} at ${size.width}px`);
      await insideViewport(page, ".onboarding-card", `${scene} at ${size.width}px`, size);
      // The thing to press next may sit below the fold of the card's own
      // scroller; it must be reachable, and then inside the window.
      await page.locator(next).scrollIntoViewIfNeeded();
      await expect(page.locator(next)).toBeVisible();
      await insideViewport(page, next, `${scene} at ${size.width}px`, size);
    });
  }
}

/**
 * The look, on the first screen (fw-wizard, 2026-11-28). A fresh install
 * opens in Ember (no theme stored); a first run whose store holds Mono and
 * has had its first load stays Mono, as every returning player's does. The
 * swatches sit on one row inside the card at all four widths, the one in use
 * ringed and named.
 */
const LOOK_SIZES = [
  { width: 1400, height: 900 },
  { width: 1280, height: 800 },
  { width: 960, height: 720 },
  { width: 620, height: 780 },
];
for (const size of LOOK_SIZES) {
  test(`W0 shows the theme in use, on one row of swatches, at ${size.width}px`, async ({ page }) => {
    await openShot(page, "firstrun-welcome-fresh", size, "mono");
    await expect(page.locator("html")).toHaveAttribute("data-theme", "ember");
    await expect(page.locator('.onboarding-look-swatch[aria-pressed="true"]')).toHaveAttribute("data-theme-id", "ember");
    await expect(page.locator(".onboarding-look-label")).toHaveText("Theme: Ember");
    const tops = await page.$$eval(".onboarding-look-swatch", (els) => els.map((el) => Math.round(el.getBoundingClientRect().top)));
    expect(new Set(tops).size, "the swatches wrapped").toBe(1);
    for (const el of [".onboarding-look-swatches", ".onboarding-look-more"]) {
      await insideViewport(page, el, `${el} at ${size.width}px`, size);
    }
    await noSidewaysScroll(page, `welcome at ${size.width}px`);
    await shot(page, `wizlook-welcome-${size.width}`);

    await openShot(page, "firstrun-welcome", size, "mono");
    await page.waitForTimeout(300);
    await expect(page.locator("html")).toHaveAttribute("data-theme", "mono");
  });
}

/** wiz1: a first run checks no card (a checked card that is no choice is a false statement). */
async function noneChecked(page: Page) {
  const cards = page.locator(".instrument-picker-card");
  for (let i = 0; i < 3; i++) await expect(cards.nth(i)).toHaveAttribute("aria-pressed", "false");
  await expect(page.locator(".instrument-picker-card.selected")).toHaveCount(0);
}

test("W1 offers the two guitars and the bass side by side, one size, none checked and Next open", async ({ page }) => {
  await openShot(page, "firstrun-instrument", { width: 1194, height: 951 });
  const cards = page.locator(".instrument-picker-card");
  await expect(cards).toHaveCount(3);
  await expect(cards.nth(2)).toHaveAttribute("data-instrument", "bass");
  await noneChecked(page);
  // With nothing checked, focus sits on the first card.
  await expect(cards.nth(0)).toBeFocused();
  await shot(page, "w1-1194");
  const [a, b, c] = [await cards.nth(0).boundingBox(), await cards.nth(1).boundingBox(), await cards.nth(2).boundingBox()];
  expect(Math.abs(a!.y - b!.y), "side by side").toBeLessThan(2);
  expect(Math.abs(a!.y - c!.y), "side by side").toBeLessThan(2);
  // inst2: the bass is a card of the same kind, the same size as the guitars.
  for (const other of [b!, c!]) {
    expect(Math.abs(other.width - a!.width), "the same width").toBeLessThan(1);
    expect(Math.abs(other.height - a!.height), "the same height").toBeLessThan(1);
  }
  // Every card's name is whole, not cut.
  for (let i = 0; i < 3; i++) {
    const cut = await cards
      .nth(i)
      .locator(".instrument-picker-card-name")
      .evaluate((el) => el.scrollWidth > el.clientWidth + 1);
    expect(cut, `card ${i}'s name is cut`).toBe(false);
  }
  await expect(page.locator(".onboarding-footer .onboarding-btn-primary")).toBeEnabled();
  // Space on the focused card checks it, and only it; its check shows, the others' stay empty.
  const checkBg = (i: number) =>
    cards.nth(i).locator(".instrument-picker-card-check").evaluate((el) => getComputedStyle(el).backgroundColor);
  const emptyBg = await checkBg(0);
  await page.keyboard.press("Space");
  await expect(cards.nth(0)).toHaveAttribute("aria-pressed", "true");
  await expect(cards.nth(1)).toHaveAttribute("aria-pressed", "false");
  // The check fades in (a CSS transition), so wait for it rather than read it once.
  await expect.poll(() => checkBg(0)).not.toBe(emptyBg);
  expect(await checkBg(1)).toBe(emptyBg);
  // Tab moves to the next card; Space checks that one instead.
  await page.keyboard.press("Tab");
  await expect(cards.nth(1)).toBeFocused();
  await page.keyboard.press("Space");
  await expect(cards.nth(1)).toHaveAttribute("aria-pressed", "true");
  await expect(cards.nth(0)).toHaveAttribute("aria-pressed", "false");
  await expect.poll(() => checkBg(0)).toBe(emptyBg);
  await expect.poll(() => checkBg(1)).not.toBe(emptyBg);
  await shot(page, "w1-1194-pressed");
});

// wiz1 follow-up: a player with a mouse who clicks "Set me up" must not see a
// focus ring on Electric (it would read as "Electric is selected").
test("W1 reached by a mouse click shows no focus ring on any card", async ({ page }) => {
  await openShot(page, "firstrun-welcome", { width: 1194, height: 951 });
  // A real pointer click (Playwright moves the mouse and presses it), not a scripted one.
  await page.locator(".onboarding-welcome-actions .onboarding-btn-primary").click();
  const cards = page.locator(".instrument-picker-card");
  await expect(cards).toHaveCount(3);
  await noneChecked(page);
  await expect(page.locator(".instrument-picker-card:focus-visible")).toHaveCount(0);
  // The pointer off the cards: since the look moved onto W0 (2026-11-28) the
  // welcome card is taller, and "Set me up" sits right where W1's first card
  // lands, so the pointer left there is a hover, which is not the question.
  await page.mouse.move(2, 2);
  // Let the card's transitions settle before reading its look.
  await page.waitForTimeout(400);
  const ring = (i: number) =>
    cards.nth(i).evaluate((el) => {
      const s = getComputedStyle(el);
      return `${s.outlineStyle} ${s.outlineWidth} ${s.outlineColor} | ${s.boxShadow} | ${s.borderColor}`;
    });
  expect(await ring(0), "the first card looks like the others").toBe(await ring(1));
  // No control in the dialog wears a ring, and the dialog itself draws none.
  await expect(page.locator(".onboarding-overlay :is(button, a, input, select):focus-visible")).toHaveCount(0);
  const dialogOutline = await page
    .locator(".onboarding-card")
    .evaluate((el) => getComputedStyle(el).outlineStyle);
  expect(dialogOutline, "no ring round the dialog").toBe("none");
  await shot(page, "w1-1194-mouse");
  // Tab still reaches the first card, and then its keyboard ring is right.
  await page.keyboard.press("Tab");
  await expect(cards.nth(0)).toBeFocused();
  await expect(page.locator(".instrument-picker-card:focus-visible")).toHaveCount(1);
});

test("W1 stacks the guitars and the bass on a narrow window, one size", async ({ page }) => {
  await openShot(page, "firstrun-instrument", { width: 420, height: 800 });
  const cards = page.locator(".instrument-picker-card");
  await expect(cards).toHaveCount(3);
  const [a, b, c] = [await cards.nth(0).boundingBox(), await cards.nth(1).boundingBox(), await cards.nth(2).boundingBox()];
  expect(b!.y, "one under the other").toBeGreaterThan(a!.y + a!.height - 1);
  expect(c!.y, "one under the other").toBeGreaterThan(b!.y + b!.height - 1);
  expect(Math.abs(c!.width - a!.width), "the same width").toBeLessThan(1);
  expect(Math.abs(c!.height - a!.height), "the same height").toBeLessThan(1);
  await noneChecked(page);
  await shot(page, "w1-420");
});

test("W1's three cards in one row at the narrow width the wizard is held to", async ({ page }) => {
  await openShot(page, "firstrun-instrument", { width: 620, height: 780 });
  const cards = page.locator(".instrument-picker-card");
  await expect(cards).toHaveCount(3);
  const boxes = await Promise.all([0, 1, 2].map((i) => cards.nth(i).boundingBox()));
  for (const box of boxes) expect(Math.abs(box!.y - boxes[0]!.y), "one row").toBeLessThan(2);
  for (let i = 0; i < 3; i++) {
    const cut = await cards
      .nth(i)
      .locator(".instrument-picker-card-name")
      .evaluate((el) => el.scrollWidth > el.clientWidth + 1);
    expect(cut, `card ${i}'s name is cut`).toBe(false);
  }
  await noneChecked(page);
  await shot(page, "w1-620");
});

test("the input step says the guitar is heard, with Next open", async ({ page }) => {
  await openShot(page, "firstrun-input", { width: 1400, height: 900 });
  await expect(page.locator(".onboarding-input-gate.proven")).toBeVisible();
  await expect(page.locator(".onboarding-footer .onboarding-btn-primary")).toBeEnabled();
});

/**
 * The wizard wears the current theme, and W0's choice restyles it live
 * (owner, 2026-11-18: "everything should follow the current set theme").
 *
 * The bug the earlier version of these tests guarded still matters: with
 * Ivory picked on W2 the sound cards once went beige under ink meant for a
 * dark card, because half the wizard followed the theme and half did not.
 * Now all of it follows, so after the switch every card has moved and its
 * label still reads (W2 left on 2026-11-28; the look is W0's).
 */
type Rgba = [number, number, number, number];

function luminance([r, g, b]: Rgba): number {
  const lin = (c: number) => {
    const s = c / 255;
    return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
  };
  return 0.2126 * lin(r) + 0.7152 * lin(g) + 0.0722 * lin(b);
}

function contrast(a: Rgba, b: Rgba): number {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (hi + 0.05) / (lo + 0.05);
}

/** Every unchosen answer on "Where do you start?": its background and its name's ink, as RGBA. */
async function goalCards(page: import("@playwright/test").Page) {
  // Off the cards, so none is in its hover state, and past the 120 ms
  // background transition, so none is measured half-way.
  await page.mouse.move(5, 5);
  await page.evaluate(() => (document.activeElement as HTMLElement | null)?.blur());
  await page.waitForTimeout(400);
  return page.evaluate(() => {
    const rgba = (s: string): [number, number, number, number] => {
      const m = s.match(/[\d.]+/g)!.map(Number);
      return [m[0], m[1], m[2], m[3] ?? 1];
    };
    return [...document.querySelectorAll<HTMLElement>(".onboarding-start-goal:not(.selected)")].map((card) => ({
      bg: rgba(getComputedStyle(card).backgroundColor),
      ink: rgba(getComputedStyle(card.querySelector(".onboarding-start-goal-name")!).color),
      sub: rgba(getComputedStyle(card.querySelector(".onboarding-start-goal-paths")!).color),
    }));
  });
}

test("W0's Ivory restyles the wizard itself, and the next steps' cards stay readable", async ({ page }) => {
  await openShot(page, "firstrun-start", { width: 1400, height: 900 }, "obsidian");
  const before = await goalCards(page);
  await openShot(page, "firstrun-welcome", { width: 1400, height: 900 }, "obsidian");
  const panel = () => page.locator(".onboarding-card").evaluate((el) => getComputedStyle(el).backgroundColor);
  const darkPanel = await panel();
  await page.locator('.onboarding-look-swatch[data-theme-id="ivory"]').click();
  await expect(page.locator("html")).toHaveAttribute("data-theme", "ivory");
  expect(await panel(), "the wizard's card did not follow the theme").not.toEqual(darkPanel);
  await page.locator(".onboarding-welcome-actions .onboarding-btn-primary").click();
  await page.locator(".instrument-picker-card").first().click();
  await page.locator(".onboarding-footer .onboarding-btn-primary").click();
  await expect(page.locator(".onboarding-start-goal")).toHaveCount(4);
  const after = await goalCards(page);
  expect(after.length).toBe(before.length);
  for (const [i, card] of after.entries()) {
    expect(card.bg, `answer ${i} did not follow the theme`).not.toEqual(before[i].bg);
    expect(contrast(card.ink, card.bg), `answer ${i} name contrast`).toBeGreaterThanOrEqual(4.5);
    expect(contrast(card.sub, card.bg), `answer ${i} Paths contrast`).toBeGreaterThanOrEqual(4.5);
  }
});

for (const theme of ["ivory", "arctic", "sand", "lavender", "prism", "manuscript"]) {
  test(`the wizard's cards follow the ${theme} theme`, async ({ page }) => {
    const cardBgs = () =>
      page.evaluate(() =>
        [...document.querySelectorAll<HTMLElement>(".onboarding-hf-card")].map((el) => getComputedStyle(el).backgroundColor),
      );
    await openShot(page, "firstrun-hands-free", { width: 1400, height: 900 }, theme);
    const light = await cardBgs();
    await openShot(page, "firstrun-hands-free", { width: 1400, height: 900 }, "obsidian");
    const dark = await cardBgs();
    expect(light.length).toBeGreaterThan(0);
    expect(light).not.toEqual(dark);
  });
}
