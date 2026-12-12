import { test, expect } from "@playwright/test";
import type { Page } from "@playwright/test";
import { openShot } from "./fits";
import { withModels } from "./wizard-models";

/**
 * The desktop wizard's frame (w3-setup D, 2026-12-11; mocks in
 * fw-shots/w3-setup/mocks/d-*.png, NOTES-D.md). The user review at 1440x900
 * found Next at y = 617, 663, 597, 592, 818, 574, 681 and 665 on eight
 * steps: the card was as tall as its step, so the footer moved by up to
 * 244 px. Now the card is min(800 px, the window less 40) on every step but
 * Welcome, and the footer sits at its foot: Back and the right-hand button
 * at the same y on every step, and the right-hand button's right edge at the
 * same x. (The input step's own fit is wizard-input-fit.spec.ts.)
 */
const SIZE = { width: 1440, height: 900 };
const THEMES = ["ember", "ivory"];

/** Every desktop step the harness reaches, by scene (and `models` for a coach-llm build). */
const SCENES: Array<{ scene: string; models?: boolean; right: boolean }> = [
  { scene: "firstrun-instrument", right: true },
  { scene: "firstrun-start", right: true },
  { scene: "firstrun-start-path", right: true },
  { scene: "firstrun-start-level", right: true },
  { scene: "firstrun-input-ask", right: true },
  { scene: "firstrun-input", right: true },
  { scene: "firstrun-input-silent", right: true },
  { scene: "firstrun-input-none", right: true },
  { scene: "firstrun-hear-it-work", right: true },
  { scene: "firstrun-coach", right: true },
  { scene: "firstrun-coach", models: true, right: true },
  { scene: "firstrun-hands-free", right: true },
  // W7 carries its own action: the footer is Back alone.
  { scene: "firstrun-ready", right: false },
];

/** The card at 1440x900: 800 tall, 50 from the top; the footer's buttons 20 above its foot. */
const CARD_TOP = 50;
const CARD_HEIGHT = 800;

async function box(page: Page, selector: string) {
  const b = await page.locator(selector).boundingBox();
  expect(b, selector).not.toBeNull();
  return b!;
}

for (const { scene, models, right } of SCENES) {
  for (const theme of THEMES) {
    const name = `${scene}${models ? " (model build)" : ""}`;
    test(`${name}: the footer sits at the card's foot at 1440x900 in ${theme}`, async ({ page }) => {
      test.slow();
      if (models) await withModels(page);
      await openShot(page, scene, SIZE, theme);
      const where = `${name} in ${theme}`;
      const card = await box(page, ".onboarding-card");
      expect(Math.abs(card.height - CARD_HEIGHT), `${where}: card height ${card.height}`).toBeLessThanOrEqual(1);
      expect(Math.abs(card.y - CARD_TOP), `${where}: card top ${card.y}`).toBeLessThanOrEqual(1);

      const back = await box(page, ".onboarding-footer > .onboarding-btn:first-child");
      // Back's foot is the card's foot less its 20 px padding (and the border).
      const foot = card.y + card.height - 20 - 1;
      expect(Math.abs(back.y + back.height - foot), `${where}: Back's foot ${back.y + back.height}, card's ${foot}`).toBeLessThanOrEqual(1);
      expect(Math.abs(back.x - (card.x + 29)), `${where}: Back's left edge`).toBeLessThanOrEqual(1);
      if (right) {
        const slot = await box(page, '[data-testid="onboarding-footer-right"]');
        expect(Math.abs(slot.y - back.y), `${where}: the right-hand button's y ${slot.y}, Back's ${back.y}`).toBeLessThanOrEqual(1);
        expect(Math.abs(slot.x + slot.width - (card.x + card.width - 29)), `${where}: the right-hand button's right edge`).toBeLessThanOrEqual(1);
        expect(slot.width, `${where}: the right-hand slot's width`).toBeGreaterThanOrEqual(84);
      } else {
        await expect(page.locator('[data-testid="onboarding-footer-right"]')).toHaveCount(0);
      }
    });
  }
}
