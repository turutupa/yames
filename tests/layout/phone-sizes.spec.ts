import fs from "node:fs";
import path from "node:path";
import { test, expect, type Page } from "@playwright/test";
import { openShot, settleAnimations, MOBILE_URL } from "./fits";

/**
 * Text a player reads from a phone on a music stand, at arm's length (w3-sizes H, uxr phone M3).
 *
 * The floor (DECISIONS H1): body text 14 px; display caps (uppercase, tracked) 13 px, since a 13 px cap
 * stands taller than 14 px lowercase; numerals the player plays from (fret numbers, beat counts) 14 px.
 * The beat counts under the Tab were 10 px and the bottom bar's words 10.24 px when this was written.
 *
 * Anything smaller is named in ALLOWED, one selector a line, with its smallest size and why it may stay
 * (NOTES.md "What stays under 14 px"). A new small text fails here until it is either grown or listed.
 *
 * `YAMES_SIZES_REPORT=<folder>` writes every text under the floor that was found, allowed or not, a file a test.
 */
const ALLOWED: { sel: string; min: number; why: string }[] = [
  { sel: ".tabstrip-tab", min: 11, why: "the T A B letters: decorative, drawn faint; the view switch says Tab" },
  { sel: ".tabstrip-label", min: 13, why: "bar N over the staff: a place-finder, kept under the 14 px fret numbers at f 14" },
  { sel: ".tabstrip-nowlabel", min: 13, why: "now · bar N: the same label, on the scrolling view" },
  { sel: ".tabstrip-strumkey", min: 13, why: "the strum key: a legend, read once" },
  { sel: '[data-testid="session-bar"] [data-testid="practice-view"]', min: 13, why: "the view switch in a Take's bar: locked while it runs, three words across 360 px" },
  { sel: ".practice-num small", min: 12, why: "the BPM unit beside a 26 px tempo (the attempt leg removes it)" },
  { sel: ".mobile-tab-label", min: 13, why: "the tab bar: navigation, used in hand; the 21 px icon carries it; 0 cuts in 15 locales" },
  { sel: ".coach-bar-x", min: 12, why: "the cross in a missed bar cell: decorative, the colour says missed" },
  { sel: ".coach-bar", min: 13, why: "numbers inside 30 px coloured cells: the colour carries the meaning" },
  // Outside M3's list, measured and left as they are (NOTES.md "Found while measuring"): pressed in hand, not read from the stand.
  { sel: ".session-skip-this", min: 13, why: "Skip: a control pressed in hand, 44 px tall; its word is its label" },
  { sel: ".session-coach-ask", min: 13, why: "Ask: a control pressed in hand" },
  { sel: ".context-chip-label", min: 12.5, why: "the header's context chips: controls, used in hand" },
  { sel: ".session-input-note", min: 13, why: "'Listening. Play a note to check.': a status read once as the Take starts, beside its dot" },
];

type Small = { text: string; px: number; caps: boolean; floor: number; sel: string; allowed: string | null };

async function smallTexts(page: Page, roots: string): Promise<Small[]> {
  return page.evaluate(({ allowed, roots }) => {
    const out: Small[] = [];
    const seen = new Set<Element>();
    const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
    for (let n = walker.nextNode(); n; n = walker.nextNode()) {
      const text = (n.textContent ?? "").trim();
      if (!text || !/[\p{L}\p{N}]/u.test(text)) continue;
      const el = n.parentElement;
      if (!el || seen.has(el) || !el.closest(roots)) continue;
      seen.add(el);
      if (el.closest("script, style, title, desc, defs, [hidden], .visually-hidden, .sr-only")) continue;
      if (typeof el.checkVisibility === "function" && !el.checkVisibility({ checkOpacity: true, checkVisibilityCSS: true })) continue;
      const range = document.createRange();
      range.selectNodeContents(n);
      const r = range.getBoundingClientRect();
      if (r.width < 1 || r.height < 1) continue;
      // Off the page sideways (a closed drawer, a pre-scrolled track) is not on the screen.
      if (r.right < 0 || r.left > innerWidth) continue;
      const cs = getComputedStyle(el);
      if (parseFloat(cs.opacity) === 0) continue;
      let px = parseFloat(cs.fontSize);
      if (el instanceof SVGElement && el.ownerSVGElement) {
        const m = (el as SVGGraphicsElement).getScreenCTM?.();
        if (m) px *= Math.hypot(m.a, m.b);
      }
      const letters = text.replace(/[^\p{L}]/gu, "");
      const caps = cs.textTransform === "uppercase" || (letters.length > 1 && letters === letters.toUpperCase() && letters !== letters.toLowerCase());
      // The display and numeral faces (Barlow Condensed, Fraunces): their caps and figures stand taller than body
      // text's lowercase, so 13 px is their floor (NOTES "The rule"): the neck's string names, a finger's number.
      const display = /barlow|fraunces|condensed/i.test(cs.fontFamily);
      const floor = caps || display ? 13 : 14;
      if (px >= floor - 0.05) continue;
      const hit = allowed.find((a) => el.closest(a.sel));
      const sel = `${el.tagName.toLowerCase()}${el.id ? `#${el.id}` : ""}${[...el.classList].slice(0, 3).map((c) => `.${c}`).join("")}`;
      out.push({ text: text.slice(0, 40), px: Math.round(px * 10) / 10, caps, floor, sel, allowed: hit && px >= hit.min - 0.05 ? hit.sel : null });
    }
    return out;
  }, { allowed: ALLOWED, roots });
}

// The Session and its neck (drawn in a layer of its own, outside the page) are what is read from the stand;
// on Today only the bottom bar is in this leg's scope (Today is read in hand).
const SESSION = '.session-page, [data-testid="neck-slot-layer"]';
const SCENES: [string, string][] = [
  // The ready screen on the Tab: bar labels, beat counts, the strip's numbers, the clock.
  ["session-ready-tab", SESSION],
  // A running Take on the Tab (the phone's default view).
  ["session-playing", SESSION],
  // A running Take on the flat neck: late/early, fret numbers, FRET, the legend, CHORD.
  ["w3-neck-chords-playing", SESSION],
  // The result: "From the Path · Step N", "BAR BY BAR · …".
  ["session-result", SESSION],
  // Today, with the bottom tab bar.
  ["today-returning", ".mobile-tabs"],
];
const SIZES = [
  { width: 360, height: 640 },
  { width: 412, height: 915 },
] as const;

test.describe("phone text is readable from the stand (w3-sizes H)", () => {
  test.use({ baseURL: MOBILE_URL, isMobile: true, hasTouch: true });
  // `YAMES_SIZES_REPORT=<folder>`: one JSON a test, of everything under the floor it found.
  const keep = (name: string, found: Small[]) => {
    const dir = process.env.YAMES_SIZES_REPORT;
    if (dir) fs.writeFileSync(path.join(dir, `${name}.json`), JSON.stringify(found, null, 1));
  };

  for (const size of SIZES) {
    for (const [scene, roots] of SCENES) {
      test(`no text under the floor but the listed ones: ${scene} at ${size.width}x${size.height}`, async ({ page }) => {
        await openShot(page, scene, size);
        await settleAnimations(page);
        // The whole page, as a player scrolls it: measured at its top, then at its bottom.
        const found = await smallTexts(page, roots);
        await page.evaluate(() => {
          const s = document.querySelector(".main-content > .view-transition-wrapper");
          if (s) s.scrollTop = s.scrollHeight;
        });
        await page.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))));
        found.push(...(await smallTexts(page, roots)));
        keep(`${scene}@${size.width}`, found);
        const bad = [...new Map(found.filter((s) => !s.allowed).map((s) => [`${s.sel}|${s.text}`, s])).values()];
        expect(bad.map((s) => `${s.px}px${s.caps ? " caps" : ""} ${s.sel} "${s.text}"`), "text under the floor").toEqual([]);
      });
    }
  }

  // H11 (option A): the clock leaves the bar while a Take runs, at every phone width; the ready screen keeps it.
  test("the clock is on the ready screen's bar and not in a running Take's (412)", async ({ page }) => {
    await openShot(page, "session-ready", { width: 412, height: 915 });
    await expect(page.locator('[data-testid="session-bar"] .session-bar-left')).toBeVisible();
    expect(await page.locator(".session-bar-left").evaluate((el) => parseFloat(getComputedStyle(el).fontSize))).toBe(14);
    await openShot(page, "w3-neck-chords-playing", { width: 412, height: 915 });
    await expect(page.locator('[data-testid="session-bar"] [data-testid="practice-view"]')).toBeVisible();
    await expect(page.locator('[data-testid="session-bar"] .session-bar-left')).toBeHidden();
  });

  // H12 (tech H-M8): late/early at 14 px leaves the plot room to read in the longest labels.
  for (const lng of ["pl", "ru"]) {
    test(`the timing strip's plot keeps 60 px beside its 14 px labels in ${lng} at 360x640`, async ({ page }) => {
      await openShot(page, "w3-neck-chords-playing", { width: 360, height: 640 }, "ember", { lng });
      const strip = page.locator(".practice-live .session-strip").first();
      await expect(strip).toBeVisible();
      const m = await strip.evaluate((el) => ({
        area: el.querySelector(".session-strip-area")!.getBoundingClientRect().width,
        px: parseFloat(getComputedStyle(el.querySelector(".session-strip-labels")!).fontSize),
      }));
      expect(m.px, "late/early's size").toBe(14);
      expect(m.area, "the plot's width").toBeGreaterThanOrEqual(60);
    });
  }

  // H9 (tech H-M4): "FRET" at 13 px (11 at the least) stays inside the slot, or is left out.
  for (const lng of ["en", "es", "ja", "tr"]) {
    for (const theme of ["ember", "ivory"]) {
      test(`FRET stays inside the neck's slot in ${lng} (${theme}, 360x640)`, async ({ page }) => {
        await openShot(page, "w3-neck-chords-playing", { width: 360, height: 640 }, theme, { lng });
        await expect(page.locator("svg[data-sp]").first()).toBeVisible();
        const word = await page.evaluate(() => {
          const el = document.querySelector<SVGTextElement>(".neck-fallback-fretword");
          if (!el) return null;
          // The Session's neck panel: the drawing sits in a layer over its slot, so the panel is found by its id.
          const slot = (document.querySelector('[data-testid="practice-neck"]') ?? el.ownerSVGElement!.parentElement!).getBoundingClientRect();
          const r = el.getBoundingClientRect();
          return { left: r.left, right: r.right, slotLeft: slot.left, px: parseFloat(getComputedStyle(el).fontSize) };
        });
        if (lng === "en") expect(word, "English FRET is drawn").not.toBeNull();
        if (word) {
          expect(word.left, "FRET starts on the screen").toBeGreaterThanOrEqual(0);
          expect(word.left, "FRET starts inside the slot").toBeGreaterThanOrEqual(word.slotLeft - 0.5);
          expect(word.px, "FRET's size").toBeGreaterThanOrEqual(11);
          if (lng === "en") expect(word.px).toBeGreaterThanOrEqual(13);
        }
      });
    }
  }
});

// H4 (tech H-M2): at 13 px on a phone's half-bar segments the paused label went through no fit and ran
// into the next segment's "bar 3".
test("the paused Tab's labels in a row never overlap (360)", async ({ page }) => {
  for (const width of [360, 412]) {
    await openShot(page, "tabstrip-paused", { width, height: 800 });
    await expect(page.locator('.tabstrip-seg[data-rel="mark"] .tabstrip-label')).toContainText("paused here");
    const clashes = await page.evaluate(() => {
      const out: string[] = [];
      for (const row of document.querySelectorAll(".tabstrip-staff")) {
        const boxes = [...row.querySelectorAll(".tabstrip-label")].map((l) => ({ r: l.getBoundingClientRect(), t: l.textContent }));
        for (let i = 0; i < boxes.length; i++)
          for (let j = i + 1; j < boxes.length; j++) {
            const a = boxes[i].r;
            const b = boxes[j].r;
            if (a.left < b.right && b.left < a.right && a.top < b.bottom && b.top < a.bottom) out.push(`"${boxes[i].t}" / "${boxes[j].t}"`);
          }
      }
      return out;
    });
    expect(clashes, `labels that overlap at ${width}`).toEqual([]);
  }
});
