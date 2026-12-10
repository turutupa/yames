import { test, expect } from "@playwright/test";
import type { Page } from "@playwright/test";
import { openShot } from "./fits";

/**
 * The two desktop wizard steps that read as a wall of text and a shortcut
 * table (w3-polish, 2026-12-09; the owner: "refine and improve what we
 * have"). W4 shows the coach's one line, the question, the privacy line and
 * three one-line choices, with the rest under "What changes with a model?";
 * W3 shows the first Session's four keys and the footswitch, with the rest
 * under "All keys". Before: the coach card stood ~715 px tall and the
 * hands-free card ~840 px at 1440x900, with the hands-free body close to
 * scrolling at 1280x800.
 *
 * At both common laptop sizes, in a dark and a light theme: the step's body
 * does not scroll, the card stays under a height that leaves the window
 * calm, and only so many lines of text are on screen before anything is
 * opened. The disclosures open, and the step still does not scroll at
 * 1440x900 once they are.
 */
const SIZES = [
  { width: 1440, height: 900 },
  { width: 1280, height: 800 },
];
const THEMES = ["ember", "ivory"];
/** Pictures of the opened step, only when `YAMES_SHOT_DIR` names a folder. */
const SHOTS_DIR = process.env.YAMES_SHOT_DIR;

/** Scene → the most the card may measure, and the most text blocks on screen. */
const SCENES: Record<string, { card: number; blocks: number; rows?: number; more: string }> = {
  // Title, lead, question, privacy, three cards (title + spec, + reason on
  // the two greyed ones, + the Recommended badge), the disclosure's summary:
  // 14 text blocks (before: 17, three of them paragraphs of two to four lines).
  "firstrun-coach": { card: 600, blocks: 14, more: '[data-testid="coach-more"]' },
  // Title, subtitle, "In a Session", four rows, "All keys", the remap line,
  // "One footswitch", three gestures (two lines each), the device line.
  "firstrun-hands-free": { card: 640, blocks: 19, rows: 4, more: '[data-testid="hands-free-all-keys"]' },
};

/** The step's body: its own scroller, and how far it would scroll. */
async function bodyOverflow(page: Page) {
  return page.locator(".onboarding-body").evaluate((el) => el.scrollHeight - el.clientHeight);
}

/**
 * Text blocks a player can see: every element in the step that holds text of
 * its own (not only through children), rendered and not folded away.
 */
async function visibleBlocks(page: Page) {
  return page.locator(".onboarding-body").evaluate((body) => {
    const own = (el: Element) =>
      Array.from(el.childNodes).some((n) => n.nodeType === Node.TEXT_NODE && n.textContent!.trim() !== "");
    return Array.from(body.querySelectorAll<HTMLElement>("*")).filter(
      (el) => own(el) && el.tagName !== "KBD" && el.checkVisibility() && el.getClientRects().length > 0,
    ).length;
  });
}

for (const [scene, limit] of Object.entries(SCENES)) {
  for (const size of SIZES) {
    for (const theme of THEMES) {
      test(`${scene} is calm at ${size.width}x${size.height} in ${theme}`, async ({ page }) => {
        test.slow();
        await openShot(page, scene, size, theme);
        const where = `${scene} at ${size.width}x${size.height} in ${theme}`;
        expect(await bodyOverflow(page), `${where}: the step scrolls`).toBeLessThanOrEqual(1);
        const card = await page.locator(".onboarding-card").boundingBox();
        expect(card, where).not.toBeNull();
        console.log(`${where}: card ${Math.round(card!.height)} px, ${await visibleBlocks(page)} text blocks`);
        expect(card!.height, `${where}: the card's height`).toBeLessThanOrEqual(limit.card);
        expect(await visibleBlocks(page), `${where}: text blocks on screen`).toBeLessThanOrEqual(limit.blocks);
        if (limit.rows !== undefined) {
          const rows = await page
            .locator(".onboarding-hf-key-row")
            .evaluateAll((els) => els.filter((el) => (el as HTMLElement).checkVisibility()).length);
          expect(rows, `${where}: key rows before "All keys"`).toBe(limit.rows);
        }

        // The fold is closed by default, and opens on a press.
        const more = page.locator(limit.more);
        await expect(more).not.toHaveAttribute("open", /.*/);
        await more.locator("summary").click();
        await expect(more).toHaveAttribute("open", "");
        if (limit.rows !== undefined) {
          await expect(page.locator(".onboarding-hf-key-row")).toHaveCount(9);
          for (const row of await page.locator(".onboarding-hf-key-row").all()) await expect(row).toBeVisible();
          await expect(page.locator('[data-testid="hands-free-nav"]')).toBeVisible();
        } else {
          await expect(page.locator('[data-testid="coach-model-buys"]')).toBeVisible();
        }
        // Opened, the step still fits a 1440x900 window without scrolling.
        if (size.height >= 900) {
          expect(await bodyOverflow(page), `${where}, opened: the step scrolls`).toBeLessThanOrEqual(1);
        }
        if (SHOTS_DIR) await page.screenshot({ path: `${SHOTS_DIR}/desktop-${scene}-open-${size.width}-${theme}.png` });
      });
    }
  }
}
