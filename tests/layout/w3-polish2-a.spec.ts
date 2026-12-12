import { test, expect } from "@playwright/test";
import { MOBILE_URL, noSidewaysScroll, openShot, settleAnimations } from "./fits";

/**
 * w3-polish2 work package A on a phone, in the phone build at 360 and 412,
 * Ember and Ivory (the widest and the serif face):
 * - Today's Swap keeps its word under the glyph (extra 20), inside its button
 *   and its row; and the YOUR EXERCISE row's "Remove from today" (item 8).
 * - The Step page's three Exercise buttons are a 2+1 grid (item 4): Hear it
 *   and Play this side by side, Push the tempo full width under them.
 * - The Path page's card (items 1 and 3): "Remove from my Paths" a thumb tall,
 *   and the big button holds its second line.
 */
const WIDTHS = [
  { width: 360, height: 800 },
  { width: 412, height: 915 },
];

test.describe("w3-polish2 A on a phone", () => {
  test.use({ baseURL: MOBILE_URL, isMobile: true, hasTouch: true });
  for (const theme of ["ember", "ivory"]) {
    for (const size of WIDTHS) {
      const at = `${size.width}, ${theme}`;

      test(`Today: Swap keeps its word, Remove from today fits (${at})`, async ({ page }) => {
        await openShot(page, "phone-today-mine", size, theme);
        await settleAnimations(page);
        const swaps = page.locator(".session-plan-row .session-swap-btn:not(.session-remove-btn)");
        expect(await swaps.count()).toBeGreaterThan(0);
        const boxes = await swaps.evaluateAll((els) =>
          els.map((b) => {
            const w = b.querySelector(".session-swap-btn-word") as HTMLElement;
            const r = b.getBoundingClientRect();
            const wr = w.getBoundingClientRect();
            const row = b.closest(".session-plan-row")!.getBoundingClientRect();
            return {
              shown: getComputedStyle(w).display !== "none" && wr.width > 0,
              inside: wr.left >= r.left - 0.5 && wr.right <= r.right + 0.5,
              inRow: r.right <= row.right + 0.5,
              w: (b as HTMLElement).offsetWidth,
              h: (b as HTMLElement).offsetHeight,
            };
          }),
        );
        for (const b of boxes) {
          expect(b.shown, "the word under ⇄").toBe(true);
          expect(b.inside, "the word inside its button").toBe(true);
          expect(b.inRow, "the button inside its row").toBe(true);
          expect(Math.min(b.w, b.h)).toBeGreaterThanOrEqual(44);
        }
        const remove = page.locator('[data-testid^="today-mine-remove-"]');
        await expect(remove).toHaveCount(1);
        expect(await remove.evaluate((el) => (el as HTMLElement).offsetHeight)).toBeGreaterThanOrEqual(44);
        // Final panel (tech #2): the narrow list's 9.5px is Swap's word only; Remove keeps its 10.5px.
        const removeWord = await remove.evaluate((el) => getComputedStyle(el.querySelector(".session-swap-btn-word")!).fontSize);
        expect(removeWord, "Remove from today keeps its size").toBe("10.5px");
        await noSidewaysScroll(page, `Today ${at}`);
      });

      test(`Step page: the Exercise buttons are 2+1 (${at})`, async ({ page }) => {
        await openShot(page, "phone-step-detail", size, theme);
        await settleAnimations(page);
        const rows = await page.locator(".session-exercise-actions").evaluateAll((els) =>
          els
            .filter((a) => a.children.length === 3)
            .map((a) => {
              const [h, p, e] = [...a.children].map((c) => c.getBoundingClientRect());
              const box = a.getBoundingClientRect();
              return { sameRow: Math.abs(h.top - p.top) < 1, under: e.top >= Math.max(h.bottom, p.bottom) - 0.5, full: Math.abs(e.width - box.width) < 1 };
            }),
        );
        expect(rows.length, "an Exercise with Hear it, Play this and Push the tempo").toBeGreaterThan(0);
        for (const r of rows) expect(r).toEqual({ sameRow: true, under: true, full: true });
        await noSidewaysScroll(page, `Step ${at}`);
      });

      test(`Path page: Remove from my Paths is a thumb tall; Start holds its second line (${at})`, async ({ page }) => {
        await openShot(page, "phone-path-alternate", size, theme);
        await settleAnimations(page);
        // Its laid-out height: the page comes in with a 98.7% → 100% scale, which a box read mid-way shrinks.
        const remove = await page.locator('[data-testid="path-unsubscribe"]').evaluate((el) => (el as HTMLElement).offsetHeight);
        expect(remove).toBeGreaterThanOrEqual(44);
        const go = page.locator('[data-testid="path-open-current"]');
        const fits = await go.evaluate((b) => {
          const r = b.getBoundingClientRect();
          return [...b.children].every((c) => {
            const k = c.getBoundingClientRect();
            return k.left >= r.left - 0.5 && k.right <= r.right + 0.5 && k.top >= r.top - 0.5 && k.bottom <= r.bottom + 0.5;
          });
        });
        expect(fits, "label and second line inside the button").toBe(true);
        await noSidewaysScroll(page, `Path ${at}`);
      });

      test(`Paths list: "In my Paths" wears the neutral tag, not the accent (${at})`, async ({ page }) => {
        // Final panel (designer #2): the mock's plain tag; the accent competed with Continue under it.
        await openShot(page, "phone-paths-mix", size, theme);
        await settleAnimations(page);
        const tags = page.locator('.session-path-card .session-tag[data-badge="subscribed"]');
        expect(await tags.count()).toBeGreaterThan(0);
        const looks = await tags.evaluateAll((els) => {
          const probe = document.createElement("span");
          probe.className = "session-tag";
          els[0].parentElement!.appendChild(probe);
          const plain = getComputedStyle(probe);
          const want = { color: plain.color, border: plain.borderTopColor, bg: plain.backgroundColor };
          probe.remove();
          return els.map((el) => {
            const cs = getComputedStyle(el);
            return { color: cs.color === want.color, border: cs.borderTopColor === want.border, bg: cs.backgroundColor === want.bg };
          });
        });
        for (const l of looks) expect(l).toEqual({ color: true, border: true, bg: true });
      });
    }
  }
});
