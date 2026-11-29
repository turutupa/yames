import { appendFileSync } from "node:fs";
import { test, expect } from "@playwright/test";
import type { Page } from "@playwright/test";
import { MOBILE_URL, openShot } from "./fits";

/**
 * No step of the first run scrolls on a phone (the owner, 2026-11-28: "The
 * wizard should not be something a user has to scroll, it should be super
 * obvious and easy to follow/answer").
 *
 * Every step the phone's run can show, at the small-phone floor (360x640, the
 * owner's Android with its bars) and three common phones, in a dark and a light
 * theme, with the hardware's insets taken: the step's own scroller and the page
 * both hold their content without scrolling, the card is inside the window, and
 * no label is cut.
 *
 * Large text: Android's WebView scales text, and only text, with the system
 * font size (its text zoom). The largest step of the font-size setting before
 * Android 14 is 1.3x. It is applied here as the WebView does it: every text's
 * size and line height in the wizard times 1.3, the boxes left to grow round
 * them. The same checks hold at every size. (Android 14's
 * non-linear scaling up to 2x is not covered: no four-answer step fits a
 * 640 px phone at 2x.)
 */
const SCENES = [
  "firstrun-welcome",
  "firstrun-welcome-fresh",
  "firstrun-instrument",
  "firstrun-start",
  "firstrun-start-harmony",
  "firstrun-start-path",
  "firstrun-start-level",
  "firstrun-start-level-harmony",
  "firstrun-ready",
  "firstrun-ready-harmony",
];
const SIZES = [
  { width: 360, height: 640 },
  { width: 360, height: 800 },
  { width: 390, height: 844 },
  { width: 412, height: 915 },
];
const LARGE_TEXT = SIZES;
/**
 * Room each step must keep free under its content, so a platform whose fonts
 * set a little taller (Windows, against the Linux these run on) still does
 * not scroll.
 */
const SLACK = 24;

/** `YAMES_FIT_REPORT=<file>` collects every step's room to spare, one line each. */
function report(name: string, slack: number) {
  const file = process.env.YAMES_FIT_REPORT;
  if (file) appendFileSync(file, `${slack}\t${name}\n`);
}

/** A status bar above and a gesture bar below, as the phone reports them. */
const INSETS = { top: 24, bottom: 16 };

async function withInsets(page: Page, textZoom = 1) {
  await page.evaluate(
    ({ top, bottom, textZoom }) => {
      const root = document.documentElement;
      root.style.setProperty("--safe-top", `${top}px`);
      root.style.setProperty("--safe-bottom", `${bottom}px`);
      // Ivory's body face is Georgia, which this Linux does not have: it set
      // Liberation Serif (Times' metrics, narrow), while Windows sets Georgia
      // and an Android phone Noto Serif, both much wider, and the answers
      // wrapped there (the RTX gate, 2026-11-29). DejaVu Serif, wider than
      // either, stands in for them here; where Georgia exists it is used.
      if (root.dataset.theme === "ivory") {
        const wide = "'Georgia', 'DejaVu Serif', 'Noto Serif', serif";
        root.style.setProperty("--font-family", wide);
        root.style.setProperty("--font-body", wide);
        document.body.style.fontFamily = wide;
      }
      if (textZoom === 1) return;
      // Read every size first, then write: a write would change what the
      // next element inherits.
      // Elements already scaled keep their size (a tab press re-renders some).
      const els = [...document.querySelectorAll<HTMLElement>(".onboarding-overlay, .onboarding-overlay *")].filter(
        (el) => el.dataset.textZoomed === undefined,
      );
      const sizes = els.map((el) => {
        const cs = getComputedStyle(el);
        return { fs: parseFloat(cs.fontSize), lh: cs.lineHeight.endsWith("px") ? parseFloat(cs.lineHeight) : null };
      });
      els.forEach((el, i) => {
        el.style.fontSize = `${sizes[i].fs * textZoom}px`;
        if (sizes[i].lh !== null) el.style.lineHeight = `${sizes[i].lh! * textZoom}px`;
        el.dataset.textZoomed = "";
      });
    },
    { ...INSETS, textZoom },
  );
  await page.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))));
  await page.waitForTimeout(250);
}

/** What overflows: the step's scroller, the page, the card's edges, any cut label. */
/** The Paths screen shows one track at a time: every track must fit, the longest above all. */
async function eachTrack(page: Page, check: (where: string) => Promise<void>, textZoom = 1) {
  const tabs = page.locator("[data-track]");
  const n = await tabs.count();
  if (n === 0) return check("");
  for (let i = 0; i < n; i++) {
    await tabs.nth(i).click();
    await withInsets(page, textZoom);
    await check(` (${await tabs.nth(i).getAttribute("data-track")})`);
  }
}

async function overflow(page: Page) {
  return page.evaluate(() => {
    const body = document.querySelector<HTMLElement>(".onboarding-body")!;
    const card = document.querySelector<HTMLElement>(".onboarding-card")!;
    const page = document.scrollingElement!;
    const box = card.getBoundingClientRect();
    const vw = window.innerWidth;
    const vh = window.innerHeight;
    const cut = [...card.querySelectorAll<HTMLElement>("button, h1, h2, h3, p, span")]
      .filter((el) => el.offsetParent !== null && el.getClientRects().length > 0)
      .filter((el) => {
        const s = getComputedStyle(el);
        return (s.overflow === "hidden" || s.textOverflow === "ellipsis") && el.scrollWidth > el.clientWidth + 1;
      })
      .map((el) => (el.textContent ?? "").trim().slice(0, 30));
    // The room left under the step's content: what another platform's font
    // metrics may take before the step scrolls (on the RTX's Windows, Ivory's
    // start step at 1.3x took more than the 25 px it had here, 2026-11-29).
    // The card grows with its step until it meets the overlay's padding; only
    // then does the step scroll. So the room is the overlay's inner height
    // less the card's.
    const overlay = document.querySelector<HTMLElement>(".onboarding-overlay")!;
    const ocs = getComputedStyle(overlay);
    const inner = overlay.clientHeight - parseFloat(ocs.paddingTop) - parseFloat(ocs.paddingBottom);
    return {
      slack: Math.floor(inner - card.getBoundingClientRect().height - (body.scrollHeight - body.clientHeight)),
      stepScrolls: body.scrollHeight - body.clientHeight,
      pageScrolls: page.scrollHeight - page.clientHeight,
      pageSideways: page.scrollWidth - page.clientWidth,
      cardOut: box.top < -1 || box.left < -1 || box.bottom > vh + 1 || box.right > vw + 1,
      cut,
    };
  });
}

test.describe("the first run on a phone never scrolls", () => {
  test.use({ baseURL: MOBILE_URL, isMobile: true, hasTouch: true });
  for (const theme of ["ember", "ivory"]) {
    for (const scene of SCENES) {
      for (const size of SIZES) {
        test(`${scene} in ${theme} at ${size.width}x${size.height}`, async ({ page }) => {
          test.slow();
          await openShot(page, `phone-${scene}`, size, theme);
          await withInsets(page);
          await eachTrack(page, async (track) => {
            const o = await overflow(page);
            report(`${test.info().title}${track}`, o.slack);
            expect(o.stepScrolls, `the step scrolls${track}`).toBeLessThanOrEqual(1);
            expect(o.slack, `less than ${SLACK} px to spare${track}`).toBeGreaterThanOrEqual(SLACK);
            expect(o.pageScrolls, `the page scrolls${track}`).toBeLessThanOrEqual(1);
            expect(o.pageSideways, `the page scrolls sideways${track}`).toBeLessThanOrEqual(1);
            expect(o.cardOut, `the card leaves the window${track}`).toBe(false);
            expect(o.cut, `cut labels${track}`).toEqual([]);
          }, 1);
        });
      }
      for (const size of LARGE_TEXT) {
        test(`${scene} in ${theme} at ${size.width}x${size.height}, large text (1.3x)`, async ({ page }) => {
          test.slow();
          await openShot(page, `phone-${scene}`, size, theme);
          await withInsets(page, 1.3);
          await eachTrack(page, async (track) => {
            const o = await overflow(page);
            report(`${test.info().title}${track}`, o.slack);
            expect(o.stepScrolls, `the step scrolls${track}`).toBeLessThanOrEqual(1);
            expect(o.slack, `less than ${SLACK} px to spare${track}`).toBeGreaterThanOrEqual(SLACK);
            expect(o.pageScrolls, `the page scrolls${track}`).toBeLessThanOrEqual(1);
            expect(o.pageSideways, `the page scrolls sideways${track}`).toBeLessThanOrEqual(1);
            expect(o.cardOut, `the card leaves the window${track}`).toBe(false);
            expect(o.cut, `cut labels${track}`).toEqual([]);
          }, 1.3);
        });
      }
    }
  }
});
