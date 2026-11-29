import { test, expect, type Page } from "@playwright/test";
import { openShot, settleAnimations, noSidewaysScroll, MOBILE_URL } from "./fits";

/**
 * Today's two bars on a phone (fw-phonebar, owner 2026-11-28, from two
 * Android screenshots of Today in Obsidian):
 *
 *   "Top bar should be better, maybe make it sticky? And the play button box
 *    shadow is also not great."
 *
 * The bar at the top scrolled away with the page, and under it sat 110px of
 * nothing (`.session-today`'s desktop offset, 12vh) before "YOUR FIRST
 * SESSION". Start was the button itself made sticky with a halo of box-shadow:
 * the halo followed the button's rounded corners and stopped 10px under it,
 * while the button stood `10px + --safe-bottom` off the bottom of the scroll,
 * so Step 2's last line showed under Start and the plan showed in its corners.
 * None of that is visible to happy-dom; all of it is geometry.
 */
const PHONES = [
  { width: 360, height: 800 },
  { width: 412, height: 915 },
];
const THEMES = ["obsidian", "ember", "ivory"];

/** The real phone's insets: the status bar and the gesture bar. */
async function phoneInsets(page: Page) {
  await page.evaluate(() => {
    document.documentElement.style.setProperty("--safe-top", "32px");
    document.documentElement.style.setProperty("--safe-bottom", "24px");
  });
  await settleAnimations(page);
}

async function scrollTo(page: Page, top: number) {
  await page.evaluate((y) => {
    const s = document.querySelector(".main-content")!;
    s.scrollTop = y === -1 ? s.scrollHeight : y;
  }, top);
  await page.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))));
}

test.describe("Today's bars on a phone", () => {
  test.use({ baseURL: MOBILE_URL, isMobile: true, hasTouch: true });

  for (const size of PHONES) {
    test(`the top bar stays put while the page scrolls, at ${size.width}px`, async ({ page }) => {
      await openShot(page, "today-first", size, "obsidian");
      await phoneInsets(page);
      const before = await page.evaluate(() => {
        const s = document.querySelector(".main-content")!;
        return { top: document.querySelector(".main-header")!.getBoundingClientRect().top, room: s.scrollHeight - s.clientHeight };
      });
      expect(before.room, "the page does not scroll at this size: nothing to measure").toBeGreaterThan(8);
      await scrollTo(page, -1);
      const after = await page.evaluate(() => {
        const bar = document.querySelector(".main-header")!;
        const r = bar.getBoundingClientRect();
        const controls = [...bar.querySelectorAll(".header-actions > *")].map((n) => {
          const b = n.getBoundingClientRect();
          const hit = document.elementFromPoint(b.left + b.width / 2, b.top + b.height / 2);
          return { what: (n.getAttribute("class") ?? n.tagName).slice(0, 40), w: b.width, h: b.height, onTop: !!hit && bar.contains(hit) };
        });
        return { top: r.top, bg: getComputedStyle(bar).backgroundColor, controls };
      });
      expect(Math.round(after.top), "the bar went up with the page").toBe(Math.round(before.top));
      expect(after.top, "the bar is under the status bar").toBeGreaterThanOrEqual(32);
      // Scrolled, it has a floor of its own: the page does not show through it.
      expect(after.bg, "the bar is see-through with the page under it").not.toMatch(/rgba\(.*, 0\)$/);
      expect(after.controls.length).toBeGreaterThanOrEqual(3);
      for (const c of after.controls) {
        expect(c.onTop, `${c.what} is covered by the page`).toBe(true);
        // A thumb's size, whatever the controls look like now.
        expect(Math.round(c.w), `${c.what} is narrower than a thumb`).toBeGreaterThanOrEqual(44);
        expect(Math.round(c.h), `${c.what} is shorter than a thumb`).toBeGreaterThanOrEqual(44);
      }
    });

    test(`no empty band between the bar and the title, at ${size.width}px`, async ({ page }) => {
      await openShot(page, "today-first", size, "obsidian");
      await phoneInsets(page);
      const gap = await page.evaluate(() => {
        const bar = document.querySelector(".main-header")!.getBoundingClientRect();
        const kick = document.querySelector('[data-testid="today-lead"]')!.getBoundingClientRect();
        return kick.top - bar.bottom;
      });
      expect(gap, `${Math.round(gap)}px of nothing above "YOUR FIRST SESSION"`).toBeLessThanOrEqual(40);
    });

    for (const theme of THEMES) {
      test(`nothing shows through or around Start, in ${theme} at ${size.width}px`, async ({ page }) => {
        await openShot(page, "today-first", size, theme);
        await phoneInsets(page);
        await noSidewaysScroll(page, `today ${theme} ${size.width}`);
        // Half-way: the plan is under Start, which is where it showed.
        const room = await page.evaluate(() => {
          const s = document.querySelector(".main-content")!;
          return s.scrollHeight - s.clientHeight;
        });
        await scrollTo(page, Math.floor(room / 2));
        const leaks = await page.evaluate(() => {
          const scroll = document.querySelector(".main-content")!.getBoundingClientRect();
          const start = document.querySelector('[data-testid="today-start"]')!;
          const s = start.getBoundingClientRect();
          const dock = start.closest('[data-testid="today-dock"]');
          const out: string[] = [];
          // From a little above Start to the bottom of the scroll, edge to edge:
          // Start's corners, its sides and the strip under it.
          for (let y = s.top - 6; y < scroll.bottom - 0.5; y += 4) {
            for (const x of [3, 8, s.left + 4, s.left + s.width / 2, s.right - 4, window.innerWidth - 8, window.innerWidth - 3]) {
              const hit = document.elementFromPoint(x, y);
              const ok = !!hit && (hit === start || start.contains(hit) || (!!dock && (hit === dock || dock.contains(hit))));
              if (!ok) out.push(`${Math.round(x)},${Math.round(y)}: ${hit ? `${hit.tagName.toLowerCase()}.${String(hit.getAttribute("class") ?? "").split(" ")[0]}` : "nothing"}`);
            }
          }
          return out;
        });
        expect(leaks.slice(0, 6), "the page shows around Start").toEqual([]);

        const look = await page.evaluate(() => {
          const dock = document.querySelector('[data-testid="today-dock"]')!;
          const scroll = document.querySelector(".main-content")!.getBoundingClientRect();
          const r = dock.getBoundingClientRect();
          return {
            bg: getComputedStyle(dock).backgroundColor,
            page: getComputedStyle(document.documentElement).backgroundColor,
            shadow: getComputedStyle(dock.querySelector('[data-testid="today-start"]')!).boxShadow,
            left: r.left,
            right: r.right,
            vw: document.documentElement.clientWidth,
            bottomGap: scroll.bottom - r.bottom,
          };
        });
        // The theme's page, solid, edge to edge, on the bottom of the scroll.
        expect(look.bg, "the dock is not the page's colour").toBe(look.page);
        expect(look.shadow, "Start still casts a halo").toBe("none");
        // (The window's own 1px frame is the only thing beside it.)
        expect(Math.round(look.left), "the dock stops short of the left edge").toBeLessThanOrEqual(1);
        expect(Math.round(look.right), "the dock stops short of the right edge").toBeGreaterThanOrEqual(look.vw - 1);
        expect(Math.abs(look.bottomGap), "Start stands off the bottom of the scroll").toBeLessThanOrEqual(1);

        // Scrolled to the end, the last of the plan is clear of it.
        await scrollTo(page, -1);
        const end = await page.evaluate(() => {
          const dock = document.querySelector('[data-testid="today-dock"]')!.getBoundingClientRect();
          const rows = [...document.querySelectorAll(".session-today-plan > *")].map((e) => e.getBoundingClientRect().bottom);
          return { dockTop: dock.top, last: Math.max(...rows) };
        });
        expect(end.last, "the plan's end is under Start at the end of the scroll").toBeLessThanOrEqual(end.dockTop + 1);
      });
    }

    test(`Start's words sit on one line, at ${size.width}px`, async ({ page }) => {
      await openShot(page, "today-first", size, "obsidian");
      await phoneInsets(page);
      const m = await page.evaluate(() => {
        const word = document.querySelector(".session-today-start-word")!.getBoundingClientRect();
        const next = document.querySelector(".session-today-start-next")!;
        const n = next.getBoundingClientRect();
        return { sameLine: Math.abs(word.bottom - n.bottom) < 12, spacing: getComputedStyle(next).letterSpacing };
      });
      expect(m.sameLine, "what Start plays first went under the word").toBe(true);
      // The reading face, not the display face's letter-spaced caps.
      expect(m.spacing === "normal" || m.spacing === "0px", `letter-spacing ${m.spacing}`).toBe(true);
    });
  }
});

test("on a desktop Start is still the hero's own button", async ({ page }) => {
  await openShot(page, "today-first", { width: 1280, height: 800 }, "obsidian");
  await settleAnimations(page);
  const m = await page.evaluate(() => {
    const dock = document.querySelector('[data-testid="today-dock"]')!;
    const hero = document.querySelector(".session-today-hero")!.getBoundingClientRect();
    const start = document.querySelector('[data-testid="today-start"]')!.getBoundingClientRect();
    const header = getComputedStyle(document.querySelector(".main-header")!);
    return { display: getComputedStyle(dock).display, hero: hero.width, start: start.width, pos: header.position };
  });
  expect(m.display).toBe("contents");
  expect(Math.abs(m.start - m.hero)).toBeLessThanOrEqual(1);
  expect(m.pos).toBe("static");
});
