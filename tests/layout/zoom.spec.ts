import { test, expect, type Page } from "@playwright/test";
import { openShot } from "./fits";

/**
 * Settings > Appearance > Zoom (`src/settings/uiZoom.ts`, PANEL-1): one
 * segmented control of the eight steps, a radiogroup with exactly one checked.
 * Beside the label on a desktop width; on its own line under the label when
 * the row is too narrow for both (a 700 px window, or 1280x800 at 150% =
 * 853x533 CSS px), its segments sharing the width, four a line when even
 * that is too narrow. No segment clipped or
 * outside the panel, and the label never under 200 px.
 *
 * And the zoom toast the keys show: top centre of the page area, no pointer
 * events, never on the tour offer.
 */
async function zoomRow(page: Page) {
  const row = page.getByTestId("setting-zoom");
  if (!(await row.isVisible())) await page.getByRole("button", { name: "Appearance", exact: true }).first().click();
  await row.scrollIntoViewIfNeeded();
  return row;
}

test.describe("the Zoom row", () => {
  for (const size of [
    { width: 1280, height: 900 },
    { width: 853, height: 533 },
    { width: 700, height: 900 },
  ]) {
    test(`the eight steps fit at ${size.width}x${size.height}`, async ({ page }) => {
      await openShot(page, "settings-update", size);
      const row = await zoomRow(page);
      const m = await row.evaluate((el) => {
        const panel = el.closest("section.settings-section")!.getBoundingClientRect();
        const group = el.querySelector('[role="radiogroup"]')!;
        return {
          panel: { left: panel.left, right: panel.right },
          label: el.querySelector(".setting-label")!.getBoundingClientRect().toJSON() as DOMRect,
          group: group.getBoundingClientRect().toJSON() as DOMRect,
          parts: [...group.querySelectorAll('[role="radio"]')].map((c) => {
            const r = c.getBoundingClientRect();
            return {
              text: c.textContent,
              checked: c.getAttribute("aria-checked"),
              left: r.left,
              right: r.right,
              top: r.top,
              width: r.width,
              clipped: c.scrollWidth - c.clientWidth,
            };
          }),
        };
      });
      const where = `${size.width}x${size.height}`;
      expect(m.parts.map((p) => p.text)).toEqual(["67%", "75%", "80%", "90%", "100%", "110%", "125%", "150%"]);
      expect(m.parts.filter((p) => p.checked === "true").map((p) => p.text), `${where}: exactly one checked`).toEqual(["100%"]);
      // One line of eight, or (a very narrow row) two lines of four.
      const lines = [...new Set(m.parts.map((p) => Math.round(p.top)))];
      expect([1, 2], `${where}: lines of segments`).toContain(lines.length);
      const perLine = 8 / lines.length;
      for (const [i, p] of m.parts.entries()) {
        const top = m.parts[i - (i % perLine)].top;
        expect(p.width, `${where}: ${p.text} has no size`).toBeGreaterThan(30);
        expect(p.clipped, `${where}: ${p.text}'s words are cut`).toBeLessThanOrEqual(0);
        expect(Math.abs(p.top - top), `${where}: ${p.text} is off its line`).toBeLessThan(2);
        expect(p.left, `${where}: ${p.text} starts outside its panel`).toBeGreaterThanOrEqual(m.panel.left - 0.5);
        expect(p.right, `${where}: ${p.text} ends outside its panel`).toBeLessThanOrEqual(m.panel.right + 0.5);
      }
      expect(m.label.width, `${where}: the label's width`).toBeGreaterThanOrEqual(200);
      const sideBySide = m.label.right <= m.group.left + 0.5;
      const stacked = m.label.bottom <= m.group.top + 0.5;
      expect(sideBySide || stacked, `${where}: the control overlaps the label`).toBe(true);
      if (stacked) {
        // On its own line the segments share the row's width.
        expect(m.group.width, `${where}: the control takes the row`).toBeGreaterThanOrEqual(m.label.width - 1);
      }
    });
  }
});

test.describe("the keys line", () => {
  for (const size of [
    { width: 1920, height: 1080 },
    { width: 2560, height: 1440 },
  ]) {
    test(`at most two lines, never "100%." alone, at ${size.width}x${size.height}`, async ({ page }) => {
      await openShot(page, "settings-update", size);
      const row = await zoomRow(page);
      const m = await row.evaluate((el) => {
        const keys = el.querySelector('[data-testid="zoom-keys"]')!;
        const range = document.createRange();
        range.selectNodeContents(keys);
        const tops = [...range.getClientRects()].filter((r) => r.width > 0).map((r) => Math.round(r.top));
        const lines = [...new Set(tops)].sort((a, b) => a - b);
        // Merge tops within a few px (a chip sits a little higher than the text beside it).
        const merged = lines.filter((t, i) => i === 0 || t - lines[i - 1] > 8);
        const last = [...range.getClientRects()].filter((r) => r.width > 0).filter((r) => Math.round(r.top) >= merged[merged.length - 1] - 8);
        const width = (el.querySelector(".zoom-row-inner") as HTMLElement).getBoundingClientRect().width;
        const keysWidth = keys.getBoundingClientRect().width;
        return { lines: merged.length, lastWidth: last.reduce((w, r) => w + r.width, 0), width, keysWidth };
      });
      const where = `${size.width}x${size.height}`;
      expect(m.lines, `${where}: lines of the keys line`).toBeLessThanOrEqual(2);
      if (m.lines === 2) expect(m.lastWidth, `${where}: the second line is more than a word`).toBeGreaterThan(80);
      expect(m.keysWidth, `${where}: the keys line runs the row's width`).toBeGreaterThanOrEqual(m.width - 1);
    });
  }
});

test.describe("the zoom toast", () => {
  // Ctrl+0 at 100%: the toast shows and the page keeps its zoom. The harness
  // can only imitate the webview's zoom with CSS `zoom` (mockIpc.ts), which
  // fires no resize and would skew the geometry this measures.
  test("after Ctrl+0: top centre of the page area, no pointer events, clear of the tour offer", async ({ page }) => {
    await openShot(page, "today-returning", { width: 1440, height: 900 }, "ember", { tourOffer: "1" });
    await expect(page.getByTestId("tour-offer")).toBeVisible();
    await page.keyboard.press("Control+Digit0");
    const toast = page.getByTestId("zoom-toast");
    await expect(toast).toBeVisible();
    await expect(toast).toContainText("100%");
    await expect(toast).toContainText("Ctrl 0");
    const m = await page.evaluate(() => {
      const r = (s: string) => document.querySelector(s)!.getBoundingClientRect().toJSON() as DOMRect;
      const t = document.querySelector('[data-testid="zoom-toast"]')!;
      return { toast: r('[data-testid="zoom-toast"]'), offer: r('[data-testid="tour-offer"]'), content: r(".main-content"), pe: getComputedStyle(t).pointerEvents, live: document.querySelector('[data-testid="zoom-toast-live"]')!.getAttribute("aria-live") };
    });
    expect(m.pe).toBe("none");
    expect(m.live).toBe("polite");
    const apart = m.toast.top >= m.offer.bottom || m.toast.bottom <= m.offer.top || m.toast.left >= m.offer.right || m.toast.right <= m.offer.left;
    expect(apart, `the toast ${JSON.stringify(m.toast)} sits on the tour offer ${JSON.stringify(m.offer)}`).toBe(true);
    const centre = m.toast.left + m.toast.width / 2;
    expect(Math.abs(centre - (m.content.left + m.content.width / 2)), "centred over the page area").toBeLessThanOrEqual(2);
    // Gone after its 1.6 s.
    await expect(toast).toHaveCount(0, { timeout: 4000 });
  });
});

/**
 * A Mac older than macOS 11 (card #178): its webview has no zoom, and the
 * call would crash the app (`src-tauri/src/ui_zoom.rs`). `?zoomUnsupported=1`
 * is the harness's answer "no" to `ui_zoom_supported`.
 */
test.describe("on a Mac older than macOS 11", () => {
  test("the row says so, and the keys and the wheel never reach the webview", async ({ page }) => {
    await openShot(page, "settings-update", { width: 1280, height: 900 }, "ember", { zoomUnsupported: "1" });
    const row = await zoomRow(page);
    await expect(row.getByTestId("zoom-unsupported")).toHaveText("Zoom needs macOS 11 or later.");
    await expect(row.getByRole("radiogroup")).toHaveCount(0);
    await page.keyboard.press("Control+Equal");
    await page.keyboard.press("Meta+Equal");
    await page.mouse.move(400, 300);
    await page.keyboard.down("Control");
    await page.mouse.wheel(0, -100);
    await page.keyboard.up("Control");
    await page.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))));
    const calls = await page.evaluate(() => (window as unknown as { __yamesZoomCalls?: number[] }).__yamesZoomCalls ?? []);
    expect(calls, "no webview zoom call at all").toEqual([]);
    await expect(page.getByTestId("zoom-toast")).toHaveCount(0);
  });
});
