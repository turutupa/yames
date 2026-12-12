import { test, expect } from "@playwright/test";
import type { Page } from "@playwright/test";
import { openShot } from "./fits";
import { textContrast, belowAA } from "./contrast";

/**
 * w3-polish2 #22 and #16: the ink of Settings' tonal buttons and of the BETA
 * pill, in every light theme (and Ember, as the dark control).
 *
 * #22: global.css's light-theme rule `button:not(…, .toggle-btn.active, …)`
 * is 0,3,1, so it outranked chrome.css's 0,3,0 tonal rule. Test, MIDI
 * refresh, Reset to defaults and the coach's Remove wore --text-primary, and
 * the Remove (then a solid) wore dark ink on its dark accent fill. Now each
 * wears --btn-tint-ink on --btn-tint, and Download is the one solid.
 * #16: the BETA pill was a hard-coded amber, about 2:1 in Ivory; it is the
 * tonal pair now, so it reads at AA in every theme.
 */
const SIZE = { width: 1440, height: 900 };

/** A token as the browser resolves it, in the same form getComputedStyle gives a colour. */
async function token(page: Page, name: string, prop: "color" | "backgroundColor" = "color") {
  return page.evaluate(
    ({ name, prop }) => {
      const s = document.createElement("span");
      s.style[prop] = `var(${name})`;
      document.querySelector('.main-content[data-view="settings"]')!.appendChild(s);
      const c = getComputedStyle(s)[prop];
      s.remove();
      return c;
    },
    { name, prop },
  );
}

async function inkOf(page: Page, sel: string) {
  const el = page.locator(sel).first();
  await expect(el, `no ${sel} in Settings`).toHaveCount(1, { timeout: 10_000 });
  await el.scrollIntoViewIfNeeded();
  // The buttons' transform transition and the scroll; nothing animates colour.
  await page.waitForTimeout(150);
  return el.evaluate((b) => ({ color: getComputedStyle(b).color, background: getComputedStyle(b).backgroundColor }));
}

const LIGHT = ["ivory", "arctic", "sand", "lavender", "prism", "manuscript"];

test("the light list is every light theme the app ships", async ({ page }) => {
  await openShot(page, "settings-update", SIZE);
  const ids = await page.evaluate(async () => {
    const m = await import(/* @vite-ignore */ "/src/themes.ts" as string);
    return (m.THEMES as { id: string; group: string }[]).filter((t) => t.group === "light").map((t) => t.id);
  });
  expect([...ids].sort()).toEqual([...LIGHT].sort());
});

for (const theme of [...LIGHT, "ember"]) {
  test.describe(`Settings' tonal ink in ${theme}`, () => {
    test("Test, MIDI refresh and Reset to defaults wear --btn-tint-ink on --btn-tint", async ({ page }) => {
      await openShot(page, "settings-update", SIZE, theme);
      const ink = await token(page, "--btn-tint-ink");
      const tint = await token(page, "--btn-tint", "backgroundColor");
      for (const sel of [
        '.main-content[data-view="settings"] #settings-devices .input-test-btn, .main-content[data-view="settings"] .input-test-btn',
        '.main-content[data-view="settings"] .midi-refresh-btn',
        '.main-content[data-view="settings"] .hotkey-defaults-btn',
      ]) {
        const got = await inkOf(page, sel);
        expect(got.color, `${theme}: ${sel} ink`).toBe(ink);
        expect(got.background, `${theme}: ${sel} fill`).toBe(tint);
        const low = belowAA(await textContrast(page, sel.split(", ").pop()!));
        expect(low, `${theme}: ${sel} below AA`).toEqual([]);
      }
    });

    test("the coach's Removes are tonal; the BETA pill is the tonal pair at AA", async ({ page }) => {
      // Both models on disk and an older copy of Studio: three Removes, each
      // with its own line, and "Remove models" under them (the olderCopy scene
      // is the one that opens Settings with models on disk).
      await openShot(page, "coach-model-olderCopy", SIZE, theme);
      const ink = await token(page, "--btn-tint-ink");
      const tint = await token(page, "--btn-tint", "backgroundColor");
      const removes = page.locator('.main-content[data-view="settings"] .coach-tier-remove:not(:disabled)');
      await expect(removes).toHaveCount(3, { timeout: 10_000 });
      for (const sel of [
        '.main-content[data-view="settings"] [data-tier="standard"] .coach-tier-remove',
        '.main-content[data-view="settings"] [data-tier="full"]:not([data-older-copy]) .coach-tier-remove',
        '.main-content[data-view="settings"] [data-older-copy] .coach-tier-remove',
        '.main-content[data-view="settings"] .coach-remove-all',
      ]) {
        const got = await inkOf(page, sel);
        expect(got.color, `${theme}: ${sel} ink`).toBe(ink);
        expect(got.background, `${theme}: ${sel} fill`).toBe(tint);
        expect(belowAA(await textContrast(page, sel)), `${theme}: ${sel} below AA`).toEqual([]);
      }

      const pill = '.main-content[data-view="settings"] #settings-coach .experimental-badge';
      const got = await inkOf(page, pill);
      expect(got.color, `${theme}: the BETA pill's ink`).toBe(ink);
      expect(got.background, `${theme}: the BETA pill's fill`).toBe(tint);
      const hits = await textContrast(page, pill);
      expect(hits.length, "the pill's word was measured").toBeGreaterThan(0);
      expect(belowAA(hits), `${theme}: the BETA pill below AA`).toEqual([]);
    });
  });
}
