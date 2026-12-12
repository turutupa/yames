import { test, expect } from "@playwright/test";
import { openShot, noSidewaysScroll } from "./fits";

/**
 * The Settings sheet, measured in a real browser.
 *
 * Written the day the owner sent a screenshot of the update banner and said
 * it was "sitting a bit awkwardly behind the settings". It was: the panel
 * below it carried `margin-top: 0` — it matches neither
 * `.settings-section:first-child` nor `.settings-section + .settings-section`
 * once the banner is the first child — and the banner's own
 * `margin-bottom: -4px`, left over from the long-scroll layout this view used
 * to be, pulled the panel four pixels UP over it.
 *
 * None of that is visible to a unit test. happy-dom computes no geometry, so
 * every box in it is zero by zero and an overlap measures the same as a gap.
 * This is the suite that can see it.
 */
const WIDTHS = [
  { name: "narrow", width: 520, height: 900 },
  { name: "wide", width: 1400, height: 900 },
];

test.describe("the update banner", () => {
  for (const size of WIDTHS) {
    test(`does not sit under the panel below it at ${size.name} (${size.width}px)`, async ({
      page,
    }) => {
      await openShot(page, "settings-update", size);

      const boxes = await page.evaluate(() => {
        const banner = document.querySelector(".update-banner");
        const panel = banner?.nextElementSibling;
        if (!banner || !panel) return null;
        const b = banner.getBoundingClientRect();
        const p = panel.getBoundingClientRect();
        return {
          bannerBottom: b.bottom,
          panelTop: p.top,
          bannerLeft: b.left,
          panelLeft: p.left,
          bannerRight: b.right,
          panelRight: p.right,
          panelClass: panel.className,
        };
      });

      expect(boxes, "no update banner on the settings sheet").not.toBeNull();
      expect(boxes!.panelClass, "the banner is not followed by a settings panel").toContain(
        "settings-section",
      );

      // The bug, stated as a number. It was −4.
      const gap = boxes!.panelTop - boxes!.bannerBottom;
      expect(
        Math.round(gap),
        `the panel starts ${Math.round(gap)}px from the banner's bottom edge — a negative \
number means it is drawn over it`,
      ).toBeGreaterThanOrEqual(8);

      // And it is the stack's own rhythm, not some other gap.
      expect(Math.round(gap), `${Math.round(gap)}px is not the 14px the panels use`).toBeLessThanOrEqual(20);

      // Same column as everything else in the sheet: a banner inset from the
      // panels reads as a different kind of object floating over them.
      expect(Math.round(boxes!.bannerLeft), "the banner's left edge").toBe(
        Math.round(boxes!.panelLeft),
      );
      expect(Math.round(boxes!.bannerRight), "the banner's right edge").toBe(
        Math.round(boxes!.panelRight),
      );
    });
  }

  test("keeps the settings sheet from scrolling sideways", async ({ page }) => {
    await openShot(page, "settings-update", { width: 520, height: 900 });
    await noSidewaysScroll(page, "the settings sheet at 520px");
  });
});

/*
 * P1-10 (acceptance, 2026-11-18): at 1024px the section index's "you are
 * here" label was drawn over the rows it named. Whatever the index shows —
 * ticks, always-on names, the scroll flash — stays out of the sheet, at every
 * width a desktop window is dragged to.
 */
test.describe("the section index", () => {
  for (const width of [900, 1024, 1180, 1300, 1400, 2000, 2560]) {
    test(`never draws over the sheet at ${width}px`, async ({ page }) => {
      await openShot(page, "settings-update", { width, height: 800 });
      const hits: string[] = [];
      for (const y of [0, 700, 1600, 2600, 4000]) {
        const found = await page.evaluate(async (y) => {
          const c = document.querySelector<HTMLElement>(".view-transition-wrapper");
          if (!c) return ["no scroller"];
          c.scrollTop = y;
          c.dispatchEvent(new Event("scroll"));
          await new Promise((r) => setTimeout(r, 200));
          const sections = [...c.querySelectorAll("section.settings-section, section.hotkeys-section")].map(
            (s) => s.getBoundingClientRect(),
          );
          const shown = [...document.querySelectorAll<HTMLElement>(".stl-tick, .stl-tooltip, .stl-popover")].filter((e) => {
            const cs = getComputedStyle(e);
            const rail = e.closest<HTMLElement>(".settings-timeline");
            return (
              cs.display !== "none" &&
              cs.visibility !== "hidden" &&
              Number(cs.opacity) > 0 &&
              (!rail || getComputedStyle(rail).visibility !== "hidden")
            );
          });
          const out: string[] = [];
          for (const e of shown) {
            const r = e.getBoundingClientRect();
            if (r.width === 0) continue;
            for (const s of sections) {
              const x = Math.min(r.right, s.right) - Math.max(r.left, s.left);
              const yv = Math.min(r.bottom, s.bottom) - Math.max(r.top, s.top);
              if (x > 0 && yv > 0) out.push(`${e.className} "${e.textContent?.trim()}" at x ${Math.round(r.left)}–${Math.round(r.right)}, sheet ends at ${Math.round(s.right)}`);
            }
          }
          return out;
        }, y);
        hits.push(...found);
      }
      expect([...new Set(hits)], "the section index is drawn over the settings sheet").toEqual([]);
    });
  }
});

/*
 * w3-polish2 S2: on a 32-inch monitor the index sat pinned to the window's
 * edge, ~600px from the sheet and out of the eye line. From 1700px it stands
 * 48px right of the column, ticks first, the names reading on to the right
 * and all of them whole. Below 1700px it is where it was.
 */
test.describe("the section index next to the column (w3-polish2 S2)", () => {
  for (const width of [1700, 2000, 2560]) {
    test(`stands 48px right of the sheet at ${width}px, names to its right`, async ({ page }) => {
      await openShot(page, "settings-update", { width, height: 1000 });
      await page.waitForTimeout(400);
      const m = await page.evaluate(() => {
        const c = document.querySelector<HTMLElement>(".view-transition-wrapper")!;
        const right = Math.max(
          ...[...c.querySelectorAll("section.settings-section, section.hotkeys-section")].map((s) => s.getBoundingClientRect().right),
        );
        const ticks = [...document.querySelectorAll<HTMLElement>(".settings-timeline .stl-tick")];
        const tips = [...document.querySelectorAll<HTMLElement>(".settings-timeline .stl-tooltip")];
        return {
          right,
          tickLeft: Math.min(...ticks.map((t) => t.getBoundingClientRect().left)),
          tips: tips.map((t, i) => ({
            text: t.textContent,
            left: t.getBoundingClientRect().left,
            right: t.getBoundingClientRect().right,
            tickRight: ticks[i].getBoundingClientRect().right,
            hidden: getComputedStyle(t).visibility === "hidden" || Number(getComputedStyle(t).opacity) === 0,
            clipped: t.scrollWidth > t.clientWidth + 1,
          })),
          vw: window.innerWidth,
        };
      });
      const gap = m.tickLeft - m.right;
      expect(gap, `the rail starts ${Math.round(gap)}px from the sheet`).toBeGreaterThanOrEqual(40);
      expect(gap).toBeLessThanOrEqual(64);
      for (const t of m.tips) {
        expect(t.hidden, `"${t.text}" is not shown`).toBe(false);
        expect(t.left, `"${t.text}" is not to the right of its tick`).toBeGreaterThanOrEqual(t.tickRight);
        expect(t.right, `"${t.text}" runs off the window`).toBeLessThanOrEqual(m.vw);
        expect(t.clipped, `"${t.text}" is cut`).toBe(false);
      }
    });
  }

  test("is where it was at 1440px: at the window's edge, names to its left", async ({ page }) => {
    await openShot(page, "settings-update", { width: 1440, height: 900 });
    await page.waitForTimeout(400);
    const m = await page.evaluate(() => {
      const rail = document.querySelector<HTMLElement>(".settings-timeline")!;
      const tick = rail.querySelector<HTMLElement>(".stl-tick")!.getBoundingClientRect();
      const tip = rail.querySelector<HTMLElement>(".stl-tooltip")!.getBoundingClientRect();
      return { anchored: rail.hasAttribute("data-anchored"), right: window.innerWidth - rail.getBoundingClientRect().right, tipRight: tip.right, tickLeft: tick.left };
    });
    expect(m.anchored).toBe(false);
    expect(Math.round(m.right)).toBe(18);
    expect(m.tipRight).toBeLessThanOrEqual(m.tickLeft);
  });
});

test.describe("About's update button in a light theme (final panel, fix 4)", () => {
  // "Check for updates" (and its "Try again" / "Check again") wore the light
  // themes' text-primary: global.css's light-theme button rule out-specified
  // the Settings tonal rule. It wears the tonal ink, as its neighbours do.
  test("wears the same ink as the Settings tonal buttons in ivory", async ({ page }) => {
    await openShot(page, "coach-model-olderCopy", { width: 1440, height: 900 }, "ivory");
    const inks = await page.evaluate(() => {
      const probe = document.createElement("span");
      probe.style.color = "var(--btn-tint-ink)";
      document.querySelector(".main-content")!.appendChild(probe);
      const tint = getComputedStyle(probe).color;
      probe.remove();
      const check = document.querySelector<HTMLElement>("#settings-about .update-check-btn");
      if (!check) return null;
      const bg = getComputedStyle(check).backgroundColor;
      // The tonal row buttons beside it ("Open", "Start", "Reset"…): the
      // same rule, the same fill.
      const neighbours = [
        ...document.querySelectorAll<HTMLElement>(
          ".main-content[data-view='settings'] .setting-row > .toggle-btn:not(.setting-switch)",
        ),
      ]
        .filter((el) => getComputedStyle(el).backgroundColor === bg)
        .map((el) => getComputedStyle(el).color);
      return { tint, check: getComputedStyle(check).color, neighbours };
    });
    expect(inks, "no Check for updates button in the scene").not.toBeNull();
    expect(inks!.neighbours.length, "no neighbouring tonal button to compare with").toBeGreaterThan(0);
    expect(inks!.neighbours[0], "the neighbour wears the tonal ink").toBe(inks!.tint);
    expect(inks!.check).toBe(inks!.neighbours[0]);
  });
});

test.describe("the section index's highlight (w3-polish settings-rail)", () => {
  // The owner clicked PRACTICE and the rail lit DEVICES: the smooth scroll's
  // own updates relit whichever section was passing, by largest overlap, and
  // a short section under a tall one never won. A click now holds its tick
  // until the scroll ends.
  test("the clicked section is the lit one after the scroll, for every section", async ({ page }) => {
    test.slow();
    await openShot(page, "settings-update", { width: 1440, height: 900 });
    const ticks = page.locator(".settings-timeline .stl-tick");
    const n = await ticks.count();
    expect(n, "no rail").toBeGreaterThan(3);
    const wrong: string[] = [];
    // Down the sheet, then back up, so both directions are walked.
    const order = [...Array(n).keys(), ...[...Array(n).keys()].reverse().slice(1)];
    for (const i of order) {
      await ticks.nth(i).click({ force: true });
      // Wait for the scroll to stop, then past the 600 ms fallback.
      await page.evaluate(async () => {
        const c = document.querySelector<HTMLElement>(".view-transition-wrapper")!;
        let last = -1;
        let still = 0;
        while (still < 4) {
          await new Promise((r) => setTimeout(r, 100));
          still = c.scrollTop === last ? still + 1 : 0;
          last = c.scrollTop;
        }
        await new Promise((r) => setTimeout(r, 700));
      });
      const lit = await ticks.evaluateAll((els) => els.findIndex((e) => e.classList.contains("stl-active")));
      if (lit !== i) wrong.push(`clicked ${i} (${await ticks.nth(i).textContent()}), lit ${lit}`);
    }
    expect(wrong, "the rail lit another section than the one clicked").toEqual([]);
  });

  // Final panel, fix 2: a click, then scrolling on to another section during
  // the smooth scroll. The release at the scroll's end looked at nothing and
  // the clicked tick stayed lit over a section no longer in view.
  test("a click followed by scrolling on lights the section the scroll reached", async ({ page }) => {
    test.slow();
    await openShot(page, "settings-update", { width: 1440, height: 900 });
    const ticks = page.locator(".settings-timeline .stl-tick");
    expect(await ticks.count(), "no rail").toBeGreaterThan(3);
    const clicked = 1;
    const top = () => page.evaluate(() => document.querySelector<HTMLElement>(".view-transition-wrapper")!.scrollTop);
    const before = await top();
    await ticks.nth(clicked).click({ force: true });
    // Straight on, once the smooth scroll is moving: the player scrolls on,
    // well past the clicked section. (Headless Chromium lets the click's
    // smooth scroll swallow page.mouse.wheel's deltas, so the onward scroll
    // is a smooth scrollBy: the same events, scroll steps and one scrollend,
    // all while the click still holds.)
    await expect.poll(top, { timeout: 2000, intervals: [16] }).not.toBe(before);
    await page.evaluate(() => {
      document.querySelector<HTMLElement>(".view-transition-wrapper")!.scrollBy({ top: 2400, behavior: "smooth" });
    });
    const expected = await page.evaluate(async () => {
      const c = document.querySelector<HTMLElement>(".view-transition-wrapper")!;
      let last = -1;
      let still = 0;
      while (still < 4) {
        await new Promise((r) => setTimeout(r, 100));
        still = c.scrollTop === last ? still + 1 : 0;
        last = c.scrollTop;
      }
      await new Promise((r) => setTimeout(r, 700));
      // The rail's own rule: the last section whose top has passed 30 % of
      // the view, or the last one at the sheet's end.
      const r = c.getBoundingClientRect();
      const line = r.top + r.height * 0.3;
      const els = [...c.querySelectorAll("section.settings-section, section.hotkeys-section")];
      let best = 0;
      els.forEach((el, i) => {
        if (el.getBoundingClientRect().top <= line) best = i;
      });
      if (c.scrollTop + c.clientHeight >= c.scrollHeight - 2) best = els.length - 1;
      return best;
    });
    expect(expected, "the onward scroll did not carry the sheet past the clicked section").not.toBe(clicked);
    const lit = await ticks.evaluateAll((els) => els.findIndex((e) => e.classList.contains("stl-active")));
    expect(lit).toBe(expected);
  });
});

/*
 * Acceptance 4, P2-3: at 1400 the column was 718px, held by a gutter kept on
 * both sides for an index that is only on the right, and the Support page's
 * GitHub tile wrapped to three lines. The column grows to a reading width
 * (900–1040px at 1400 and up), and each support tile's hint is one or two lines.
 */
test.describe("the settings column", () => {
  for (const [width, min] of [
    [1400, 860],
    [2000, 1000],
  ] as const) {
    test(`is wide enough for its cards at ${width}px`, async ({ page }) => {
      await openShot(page, "settings-update", { width, height: 900 });
      const sizes = await page.$$eval("section.settings-section", (els) => els.map((e) => e.getBoundingClientRect().width));
      expect(sizes.length).toBeGreaterThan(3);
      for (const w of sizes) {
        expect(w).toBeGreaterThanOrEqual(min);
        expect(w).toBeLessThanOrEqual(1040.5);
      }
      const lines = await page.$$eval(".support-link-hint", (els) =>
        els.map((e) => {
          const lh = parseFloat(getComputedStyle(e).lineHeight) || parseFloat(getComputedStyle(e).fontSize) * 1.3;
          return Math.round(e.getBoundingClientRect().height / lh);
        }),
      );
      expect(lines.length).toBeGreaterThan(1);
      for (const n of lines) expect(n, "a support tile's hint wraps past two lines").toBeLessThanOrEqual(2);
    });
  }
});

/**
 * Recording session (card #109): its switch, its cap field and its two
 * buttons sit inside the Support panel at every width, and the switch never
 * overlaps the long hint beside it.
 */
test.describe("the recording session row", () => {
  for (const size of [
    { width: 520, height: 900 },
    { width: 1024, height: 900 },
    { width: 1400, height: 900 },
  ]) {
    test(`fits its panel at ${size.width}px`, async ({ page }) => {
      await openShot(page, "settings-update", size);
      const row = page.getByTestId("settings-recording-session");
      await row.scrollIntoViewIfNeeded();
      const m = await row.evaluate((el) => {
        const panel = el.closest("section.settings-section")!.getBoundingClientRect();
        const r = (q: string) => {
          const e = el.querySelector(q);
          return e ? e.getBoundingClientRect() : null;
        };
        return {
          panel: { left: panel.left, right: panel.right },
          parts: [".setting-switch", ".recording-session-cap", '[data-testid="recording-session-zip"]', '[data-testid="recording-session-open"]']
            .map((q) => ({ q, b: r(q) }))
            .filter((x) => x.b !== null)
            .map((x) => ({ q: x.q, left: x.b!.left, right: x.b!.right, width: x.b!.width })),
          label: r(".setting-label"),
          toggle: r(".setting-switch"),
        };
      });
      expect(m.parts.length).toBe(4);
      for (const p of m.parts) {
        expect(p.width, `${p.q} has no size`).toBeGreaterThan(10);
        expect(p.left, `${p.q} starts outside its panel`).toBeGreaterThanOrEqual(m.panel.left - 0.5);
        expect(p.right, `${p.q} ends outside its panel`).toBeLessThanOrEqual(m.panel.right + 0.5);
      }
      expect(m.label!.right, "the switch overlaps the hint").toBeLessThanOrEqual(m.toggle!.left + 0.5);
    });
  }
});

/**
 * Send my test sessions to my computer (card #123, test builds; the shot
 * harness shows it too): the switch beside its hint, and once on, the
 * address, the code and Pair inside the Support panel at every width, the
 * fields wide enough to type in.
 */
test.describe("the test inbox row", () => {
  for (const size of [
    { width: 520, height: 900 },
    { width: 1024, height: 900 },
    { width: 1400, height: 900 },
  ]) {
    test(`fits its panel at ${size.width}px`, async ({ page }) => {
      await openShot(page, "settings-update", size);
      const row = page.getByTestId("settings-test-inbox");
      await row.scrollIntoViewIfNeeded();
      await page.getByTestId("test-inbox-switch").click();
      await expect(page.getByTestId("test-inbox-address")).toBeVisible();
      const m = await row.evaluate((el) => {
        const panel = el.closest("section.settings-section")!.getBoundingClientRect();
        const r = (q: string) => {
          const e = el.querySelector(q);
          return e ? e.getBoundingClientRect() : null;
        };
        return {
          panel: { left: panel.left, right: panel.right },
          parts: [".setting-switch", '[data-testid="test-inbox-address"]', '[data-testid="test-inbox-code"]', '[data-testid="test-inbox-pair"]']
            .map((q) => ({ q, b: r(q) }))
            .filter((x) => x.b !== null)
            .map((x) => ({ q: x.q, left: x.b!.left, right: x.b!.right, width: x.b!.width })),
          label: r(".setting-label"),
          toggle: r(".setting-switch"),
        };
      });
      expect(m.parts.length).toBe(4);
      for (const p of m.parts) {
        expect(p.width, `${p.q} has no size`).toBeGreaterThan(10);
        expect(p.left, `${p.q} starts outside its panel`).toBeGreaterThanOrEqual(m.panel.left - 0.5);
        expect(p.right, `${p.q} ends outside its panel`).toBeLessThanOrEqual(m.panel.right + 0.5);
      }
      for (const q of ['[data-testid="test-inbox-address"]', '[data-testid="test-inbox-code"]']) {
        expect(m.parts.find((p) => p.q === q)!.width, `${q} is too narrow to type in`).toBeGreaterThanOrEqual(120);
      }
      expect(m.label!.right, "the switch overlaps the hint").toBeLessThanOrEqual(m.toggle!.left + 0.5);
    });
  }
});
