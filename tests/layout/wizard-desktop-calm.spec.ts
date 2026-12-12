import { test, expect } from "@playwright/test";
import type { Page } from "@playwright/test";
import { openShot } from "./fits";
import { withModels } from "./wizard-models";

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
 * does not scroll, and only so many lines of text are on screen before
 * anything is opened. The disclosures open, and the step still does not
 * scroll at 1440x900 once they are.
 *
 * Since w3-setup D (2026-12-11) the card is one height on every desktop step
 * but Welcome, min(800 px, the window less its two 20 px gutters), so the
 * footer never moves: 800 at 1440x900, 760 at 1280x800. The coach step is
 * measured on a build that can run a model (`withModels`): on a build that
 * cannot, it shows one line instead of the choices and the fold.
 */
const SIZES = [
  { width: 1440, height: 900 },
  { width: 1280, height: 800 },
];
const THEMES = ["ember", "ivory"];
/** Pictures of the opened step, only when `YAMES_SHOT_DIR` names a folder. */
const SHOTS_DIR = process.env.YAMES_SHOT_DIR;

/** Scene → the most text blocks on screen, and the fold to open. */
const SCENES: Record<string, { blocks: number; rows?: number; more: string }> = {
  // Title, lead, question, privacy, three cards (title + spec, + reason on
  // the two greyed ones, + the Recommended badge), the disclosure's summary:
  // 14 text blocks (before: 17, three of them paragraphs of two to four lines).
  "firstrun-coach": { blocks: 14, more: '[data-testid="coach-more"]' },
  // Title, subtitle, "In a Session", four rows, "All keys", "One footswitch",
  // three gestures (two lines each), the device line: 18 (the remap line went
  // inside "All keys" with the mocks, 2026-12-10).
  "firstrun-hands-free": { blocks: 18, rows: 4, more: '[data-testid="hands-free-all-keys"]' },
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
        if (scene === "firstrun-coach") await withModels(page);
        await openShot(page, scene, size, theme);
        const where = `${scene} at ${size.width}x${size.height} in ${theme}`;
        expect(await bodyOverflow(page), `${where}: the step scrolls`).toBeLessThanOrEqual(1);
        const card = await page.locator(".onboarding-card").boundingBox();
        expect(card, where).not.toBeNull();
        console.log(`${where}: card ${Math.round(card!.height)} px, ${await visibleBlocks(page)} text blocks`);
        // The frame (w3-setup D): one height, whatever the step holds.
        expect(Math.abs(card!.height - Math.min(800, size.height - 40)), `${where}: the card's height (${card!.height})`).toBeLessThanOrEqual(1);
        expect(await visibleBlocks(page), `${where}: text blocks on screen`).toBeLessThanOrEqual(limit.blocks);
        if (limit.rows !== undefined) {
          const rows = await page
            .locator(".onboarding-hf-key-row")
            .evaluateAll((els) => els.filter((el) => (el as HTMLElement).checkVisibility()).length);
          expect(rows, `${where}: key rows before "All keys"`).toBe(limit.rows);
        }

        // The mocks (2026-12-10): the step opens on a control of its own, not
        // on the footer's Back.
        const focused = page.locator(".onboarding-overlay :focus");
        await expect(focused).toHaveCount(1);
        expect(await focused.evaluate((el) => !!el.closest(".onboarding-body")), `${where}: first focus is in the step`).toBe(true);
        if (limit.rows === undefined) {
          // The privacy line sits under the choices, its left edge on theirs.
          const tiers = await page.locator('[data-testid="coach-tiers"]').boundingBox();
          const privacy = await page.locator('[data-testid="coach-privacy"]').boundingBox();
          expect(Math.abs(privacy!.x - tiers!.x), `${where}: the privacy line's left edge`).toBeLessThanOrEqual(1);
          expect(privacy!.y, `${where}: the privacy line under the choices`).toBeGreaterThanOrEqual(tiers!.y + tiers!.height);
          // Final panel, fix 5: it runs the cards' whole width in every
          // theme. Balanced, Ember's two lines stopped at half the card.
          expect(Math.abs(privacy!.x + privacy!.width - (tiers!.x + tiers!.width)), `${where}: the privacy line's right edge`).toBeLessThanOrEqual(1);
          const lines = await page.locator('[data-testid="coach-privacy"] > span').evaluate((span) => {
            const range = document.createRange();
            range.selectNodeContents(span);
            const rows = new Map<number, { left: number; right: number }>();
            for (const r of range.getClientRects()) {
              if (r.width === 0) continue;
              const key = Math.round(r.top);
              const row = rows.get(key);
              rows.set(key, row ? { left: Math.min(row.left, r.left), right: Math.max(row.right, r.right) } : { left: r.left, right: r.right });
            }
            const box = span.getBoundingClientRect();
            const clone = span.cloneNode(true) as HTMLElement;
            clone.style.cssText = "position:absolute;visibility:hidden;white-space:nowrap;width:auto";
            span.parentElement!.appendChild(clone);
            const natural = clone.getBoundingClientRect().width;
            clone.remove();
            const widths = [...rows.entries()].sort((a, b) => a[0] - b[0]).map(([, r]) => r.right - r.left);
            return { widths, room: box.width, natural };
          });
          if (lines.natural <= lines.room) {
            expect(lines.widths.length, `${where}: the privacy line fits on one line`).toBe(1);
          } else {
            expect(lines.widths[0], `${where}: the privacy line's first line fills the width (${JSON.stringify(lines)})`).toBeGreaterThanOrEqual(lines.room * 0.8);
          }
        } else {
          // "Every key is remappable" is folded with all the keys.
          await expect(page.locator('[data-testid="hands-free-remap"]')).toBeHidden();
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
          await expect(page.locator('[data-testid="hands-free-remap"]')).toBeVisible();
          // A hairline between the main four and the extra rows.
          const extra = page.locator('[data-testid="hands-free-more-keys"]');
          expect(await extra.evaluate((el) => getComputedStyle(el).borderTopWidth)).toBe("1px");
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
