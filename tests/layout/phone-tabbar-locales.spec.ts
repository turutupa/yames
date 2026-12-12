import { test, expect } from "@playwright/test";
import { openShot, MOBILE_URL } from "./fits";

/**
 * The bottom tab bar's words at 13 px (w3-sizes H18, tech H-M7), in every language, at the narrowest phone.
 *
 * They fit because the tabs are content-sized (shell.css `.mobile-tab { flex: 1 1 auto }`, which only
 * source order sets over the base `flex: 1 1 0`). With five equal 72 px tabs at 360 px, es "Herramientas",
 * ru "Инструменты" and pt-BR "Ferramentas" are cut. Nothing else guards that rule.
 */
const LOCALES = ["de", "en", "es", "fr", "it", "ja", "ko", "nl", "pl", "pt-BR", "ru", "tr", "vi", "zh-CN", "zh-TW"];

test.describe("the phone's tab bar reads whole in 15 languages (360x800)", () => {
  test.use({ baseURL: MOBILE_URL, isMobile: true, hasTouch: true });
  for (const lng of LOCALES) {
    test(`no tab's word is cut in ${lng}`, async ({ page }) => {
      await openShot(page, "today-returning", { width: 360, height: 800 }, "ember", { lng });
      await expect(page.locator(".mobile-tab-label").first()).toBeVisible();
      const labels = await page.locator(".mobile-tab-label").evaluateAll((els) =>
        els
          .filter((el) => (el as HTMLElement).offsetParent !== null)
          .map((el) => ({
            text: el.textContent ?? "",
            px: parseFloat(getComputedStyle(el).fontSize),
            cut: el.scrollWidth > el.clientWidth + 0.5,
          })),
      );
      expect(labels.length, "the bar's tabs").toBeGreaterThanOrEqual(4);
      for (const l of labels) expect(l.px, `"${l.text}"'s size`).toBe(13);
      expect(labels.filter((l) => l.cut).map((l) => l.text), "words cut short").toEqual([]);
    });
  }
});
