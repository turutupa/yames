import { test, expect } from "@playwright/test";
import { openShot } from "./fits";

/**
 * Settings > Appearance > Zoom (`src/settings/uiZoom.ts`): −, the percent, +
 * and Reset sit on one line inside the Appearance panel, beside the label
 * rather than over it, at a desktop width and a narrow window's.
 */
test.describe("the Zoom row", () => {
  for (const size of [
    { width: 1280, height: 900 },
    { width: 700, height: 900 },
  ]) {
    test(`fits on one line at ${size.width}px`, async ({ page }) => {
      await openShot(page, "settings-update", size);
      const row = page.getByTestId("setting-zoom");
      if (!(await row.isVisible())) await page.getByRole("button", { name: "Appearance", exact: true }).first().click();
      await row.scrollIntoViewIfNeeded();
      const m = await row.evaluate((el) => {
        const panel = el.closest("section.settings-section")!.getBoundingClientRect();
        const group = el.querySelector(".toggle-group")!;
        return {
          panel: { left: panel.left, right: panel.right },
          label: el.querySelector(".setting-label")!.getBoundingClientRect().toJSON() as DOMRect,
          group: group.getBoundingClientRect().toJSON() as DOMRect,
          parts: [...group.children].map((c) => {
            const r = c.getBoundingClientRect();
            return { text: c.textContent, left: r.left, right: r.right, top: r.top, bottom: r.bottom, width: r.width };
          }),
        };
      });
      expect(m.parts.map((p) => p.text)).toEqual(["−", "100%", "+", "Reset"]);
      const top = m.parts[0].top;
      for (const p of m.parts) {
        expect(p.width, `${p.text} has no size`).toBeGreaterThan(10);
        expect(Math.abs(p.top - top), `${p.text} wrapped to another line`).toBeLessThan(2);
        expect(p.left, `${p.text} starts outside its panel`).toBeGreaterThanOrEqual(m.panel.left - 0.5);
        expect(p.right, `${p.text} ends outside its panel`).toBeLessThanOrEqual(m.panel.right + 0.5);
      }
      const sideBySide = m.label.right <= m.group.left + 0.5;
      const stacked = m.label.bottom <= m.group.top + 0.5;
      expect(sideBySide || stacked, "the controls overlap the label").toBe(true);
    });
  }
});
