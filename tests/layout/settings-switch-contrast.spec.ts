import { test, expect } from "@playwright/test";
import type { Page } from "@playwright/test";
import { openShot, settleAnimations, MOBILE_URL } from "./fits";

/**
 * The Off switch in Settings, measured on the rendered pixels in every theme
 * (owner, 2026-12-10: "Off switches across Settings have only a 2:1 outline
 * contrast. Bring them to at least 3:1 against the background in every theme,
 * light ones included.").
 *
 * WCAG 1.4.11: the boundary of a control, and the part that says its state,
 * need 3:1 against what is next to them. The ring of an Off switch was the
 * muted ink at 45% alpha, 2.3 to 3.2:1 against the card (12 of 13 themes
 * under). Measured here from a screenshot at device scale 2, where the 1.5px
 * ring is three whole device pixels, so its middle row is the ring's own
 * colour and not an antialiased edge:
 *   - ring vs the card it sits on      >= 3:1
 *   - knob vs the track's fill (well)  >= 3:1
 *   - On is still the accent-filled track, >= 3:1 against the card.
 * And the knob sits centred in the track at device scales 1 and 1.5, where
 * Chromium snaps the 1.5px border to 1 and 2 device pixels.
 */
const THEMES = [
  "mono",
  "obsidian",
  "velvet",
  "neon",
  "aurora",
  "ivory",
  "arctic",
  "sand",
  "lavender",
  "prism",
  "ash",
  "ember",
  "manuscript",
];
const SIZE = { width: 1440, height: 900 };
const OFF = '.main-content[data-view="settings"] .setting-switch:not(.active):not(:disabled):not([aria-disabled="true"])';
const ON = '.main-content[data-view="settings"] .setting-switch.active:not(:disabled):not([aria-disabled="true"])';

type Rgb = [number, number, number];
const lin = (c: number) => {
  const s = c / 255;
  return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
};
const lum = (c: Rgb) => 0.2126 * lin(c[0]) + 0.7152 * lin(c[1]) + 0.0722 * lin(c[2]);
const ratio = (a: Rgb, b: Rgb) => {
  const [hi, lo] = [lum(a), lum(b)].sort((x, y) => y - x);
  return (hi + 0.05) / (lo + 0.05);
};
const hex = (c: Rgb) => "#" + c.map((x) => x.toString(16).padStart(2, "0")).join("");

/** Pixels of the page as painted, at CSS coordinates (any device scale). */
async function sampler(page: Page) {
  const png = (await page.screenshot({ type: "png" })).toString("base64");
  return async (points: [number, number][]): Promise<Rgb[]> =>
    page.evaluate(
      async ({ b64, points }) => {
        const img = new Image();
        img.src = `data:image/png;base64,${b64}`;
        await img.decode();
        const cv = document.createElement("canvas");
        cv.width = img.naturalWidth;
        cv.height = img.naturalHeight;
        const g = cv.getContext("2d", { willReadFrequently: true })!;
        g.drawImage(img, 0, 0);
        const k = img.naturalWidth / window.innerWidth;
        return points.map(([x, y]) => {
          const d = g.getImageData(Math.floor(x * k), Math.floor(y * k), 1, 1).data;
          return [d[0], d[1], d[2]] as [number, number, number];
        });
      },
      { b64: png, points },
    );
}

/** The first switch matching `sel`, scrolled into view, and its track's box. */
async function trackOf(page: Page, sel: string) {
  const sw = page.locator(sel).first();
  await expect(sw, `no ${sel} in Settings`).toHaveCount(1, { timeout: 10_000 });
  await sw.scrollIntoViewIfNeeded();
  await settleAnimations(page);
  await page.waitForTimeout(250); // the track's colour transition is 0.18s
  return sw.evaluate((b) => {
    const t = b.querySelector(".setting-switch-track")!.getBoundingClientRect();
    const k = b.querySelector(".setting-switch-thumb")!.getBoundingClientRect();
    const btn = b.getBoundingClientRect();
    return {
      track: { x: t.left, y: t.top, w: t.width, h: t.height },
      knob: { x: k.left, y: k.top, w: k.width, h: k.height },
      button: { x: btn.left, y: btn.top, w: btn.width, h: btn.height },
      border: parseFloat(getComputedStyle(b.querySelector(".setting-switch-track")!).borderTopWidth),
    };
  });
}

test("the list is every theme the app ships", async ({ page }) => {
  await openShot(page, "settings-update", SIZE);
  const ids = await page.evaluate(async () => {
    const m = await import(/* @vite-ignore */ "/src/themes.ts" as string);
    return (m.THEMES as { id: string }[]).map((t) => t.id);
  });
  expect([...ids].sort()).toEqual([...THEMES].sort());
});

test.describe("an Off switch in Settings reaches 3:1 (rendered, device scale 2)", () => {
  test.use({ deviceScaleFactor: 2 });
  for (const theme of THEMES) {
    test(theme, async ({ page }) => {
      test.slow();
      await openShot(page, "settings-update", SIZE, theme);
      const off = await trackOf(page, OFF);
      const { track: t, knob: k } = off;
      const cy = t.y + t.h / 2;
      const px = await sampler(page);
      // The ring, on the flat top edge and at the left end's widest point:
      // every device pixel row (column) of its first 2 css px, and the one
      // that differs most from the card is the ring as painted (the track's
      // top can sit on a half pixel, so a fixed offset can land in the well).
      const steps = [0, 0.5, 1, 1.5, 2];
      const [card, knob, well, ...edge] = await px([
        // The card beside the switch: left of the button, where the row is empty.
        [off.button.x - 6, cy],
        [k.x + k.w / 2, k.y + k.h / 2],
        // The well between the knob and the far end of the ring.
        [t.x + t.w - 1.5 - 5, cy],
        ...steps.map((d): [number, number] => [t.x + t.w / 2, t.y + d]),
        ...steps.map((d): [number, number] => [t.x + d, cy]),
      ]);
      const strongest = (pxs: Rgb[]) => pxs.reduce((a, b) => (ratio(b, card) > ratio(a, card) ? b : a));
      const ringTop = strongest(edge.slice(0, steps.length));
      const ringLeft = strongest(edge.slice(steps.length));
      const ring = ratio(ringTop, card) < ratio(ringLeft, card) ? ringTop : ringLeft;

      const on = await trackOf(page, ON);
      const [onFill, onCard] = await (await sampler(page))([
        [on.track.x + 6, on.track.y + on.track.h / 2],
        [on.button.x - 6, on.track.y + on.track.h / 2],
      ]);
      const accent = await page.evaluate(() => {
        const s = document.createElement("span");
        s.style.color = "var(--accent)";
        document.querySelector(".main-content")!.appendChild(s);
        const c = getComputedStyle(s).color;
        s.remove();
        const m = c.match(/[\d.]+/g)!.map(Number);
        return [m[0], m[1], m[2]] as [number, number, number];
      });

      const row = {
        theme,
        ring: hex(ring),
        card: hex(card),
        ringVsCard: +ratio(ring, card).toFixed(2),
        knob: hex(knob),
        well: hex(well),
        knobVsWell: +ratio(knob, well).toFixed(2),
        onFill: hex(onFill),
        onVsCard: +ratio(onFill, onCard).toFixed(2),
      };
      console.log(`SWITCH ${JSON.stringify(row)}`);

      expect(row.ringVsCard, `${theme}: the Off ring ${row.ring} on the card ${row.card}`).toBeGreaterThanOrEqual(3);
      expect(row.knobVsWell, `${theme}: the Off knob ${row.knob} on the track ${row.well}`).toBeGreaterThanOrEqual(3);
      // On is the accent-filled track, and it is not the Off track.
      for (let i = 0; i < 3; i++) expect(Math.abs(onFill[i] - accent[i]), `${theme}: the On track is the accent`).toBeLessThanOrEqual(3);
      expect(row.onVsCard, `${theme}: the On track ${row.onFill} on the card`).toBeGreaterThanOrEqual(3);
      expect(ratio(onFill, well), `${theme}: On and Off fills are told apart`).toBeGreaterThan(1.5);
    });
  }
});

for (const scale of [1, 1.5]) {
  test.describe(`the Off knob is centred at device scale ${scale}`, () => {
    test.use({ deviceScaleFactor: scale });
    for (const theme of ["ember", "ivory"]) {
      test(theme, async ({ page }) => {
        await openShot(page, "settings-update", SIZE, theme);
        const { track: t, knob: k, border } = await trackOf(page, OFF);
        // The border as painted: Chromium floors it to whole device pixels.
        const b = Math.floor(border * scale) / scale || border;
        const above = k.y - (t.y + b);
        const below = t.y + t.h - b - (k.y + k.h);
        const before = k.x - (t.x + b);
        expect(Math.abs(above - below), `knob ${above}px from the top, ${below}px from the bottom`).toBeLessThanOrEqual(0.5);
        expect(Math.abs(before - above), `knob ${before}px from the left end, ${above}px from the top`).toBeLessThanOrEqual(0.5);
        const on = await trackOf(page, ON);
        const after = on.track.x + on.track.w - b - (on.knob.x + on.knob.w);
        expect(Math.abs(after - above), `On knob ${after}px from the right end`).toBeLessThanOrEqual(0.5);
      });
    }
  });
}

// Final panel, fix 9: on a touch screen the keyboard ring went round the
// 52x44 tap pad, an oval. It rings the track, 2px of accent 2px out.
test.describe("a switch's keyboard ring on a phone", () => {
  test.use({ baseURL: MOBILE_URL, isMobile: true, hasTouch: true });
  test("rings the track, not the tap pad", async ({ page }) => {
    await openShot(page, "phone-today-returning", { width: 412, height: 915 });
    await page.click('.mobile-tab[data-tab="settings"]');
    const sw = page.locator(".main-content[data-view='settings'] .toggle-btn.setting-switch").first();
    await sw.scrollIntoViewIfNeeded();
    // A key first, so the focus that follows is a keyboard focus.
    await page.keyboard.press("Shift");
    await sw.focus();
    const ring = await sw.evaluate((el) => {
      const track = el.querySelector(".setting-switch-track")!;
      const probe = document.createElement("span");
      probe.style.color = "var(--accent)";
      el.appendChild(probe);
      const accent = getComputedStyle(probe).color;
      probe.remove();
      const b = getComputedStyle(el);
      const t = getComputedStyle(track);
      return {
        coarse: matchMedia("(pointer: coarse)").matches,
        focusVisible: el.matches(":focus-visible"),
        button: b.outlineStyle,
        track: { style: t.outlineStyle, width: t.outlineWidth, offset: t.outlineOffset, color: t.outlineColor },
        accent,
      };
    });
    expect(ring.coarse, "the phone project is a coarse pointer").toBe(true);
    expect(ring.focusVisible).toBe(true);
    expect(ring.button, "the tap pad wears no ring").toBe("none");
    expect(ring.track).toEqual({ style: "solid", width: "2px", offset: "2px", color: ring.accent });
  });
});

/**
 * The tools' own switches (w3-polish2 item 10): Count-in, Listen, the drill's
 * Round trip and Jam's switches are one `.transport-switch`, and its Off ring
 * was the muted ink at 45% alpha, 2.3 to 2.6:1. It is Settings' hollow switch
 * now. Measured in Jam, on the band and its practice cards, because that is
 * where a faded lane used to halve the switch that turns it back on.
 */
const TOOL_OFF = '.main-content[data-view="jam"] .jam-band .transport-switch:not(.on)';

/** A tool switch's track and its knob (the track's `::after`), in CSS px. */
async function toolTrack(page: Page, sel: string, nth = 0) {
  const sw = page.locator(sel).nth(nth);
  await sw.scrollIntoViewIfNeeded();
  await settleAnimations(page);
  await page.waitForTimeout(250); // the track's transition is 0.15s
  return sw.evaluate((b) => {
    const track = b.querySelector(".transport-switch-track")!;
    const t = track.getBoundingClientRect();
    const k = getComputedStyle(track, "::after");
    let faded = 1;
    for (let el: Element | null = b; el && !el.classList.contains("main-content"); el = el.parentElement) {
      faded *= parseFloat(getComputedStyle(el).opacity);
    }
    return {
      track: { x: t.left, y: t.top, w: t.width, h: t.height },
      knob: { x: t.left + parseFloat(k.left), y: t.top + parseFloat(k.top), w: parseFloat(k.width), h: parseFloat(k.height) },
      opacity: faded,
      inOffLane: !!b.closest(".jam-band-lane[data-off]"),
    };
  });
}

test.describe("an Off switch in the tools reaches 3:1 (rendered, device scale 2)", () => {
  test.use({ deviceScaleFactor: 2 });
  for (const theme of THEMES) {
    test(theme, async ({ page }) => {
      test.slow();
      await openShot(page, "jam-band", SIZE, theme);
      // One player out of the band, as a player sends the keys home.
      if ((await page.locator(".jam-band-lane[data-off]").count()) === 0) {
        await page.locator(".jam-band-lane > .jam-switch.on").last().click();
      }
      await expect(page.locator(".jam-band-lane[data-off]").first()).toBeVisible();
      const count = await page.locator(TOOL_OFF).count();
      expect(count, "no Off switch on the jam's band and practice rows").toBeGreaterThan(0);
      for (let i = 0; i < count; i++) {
        const off = await toolTrack(page, TOOL_OFF, i);
        if (off.track.w === 0) continue;
        const { track: t, knob: k } = off;
        const cy = t.y + t.h / 2;
        const steps = [0, 0.5, 1, 1.5, 2];
        const [surface, knob, well, ...edge] = await (await sampler(page))([
          // What the switch sits on: just above the track.
          [t.x + t.w / 2, t.y - 3],
          [k.x + k.w / 2, k.y + k.h / 2],
          [t.x + t.w - 1.5 - 5, cy],
          ...steps.map((d): [number, number] => [t.x + t.w / 2, t.y + d]),
          ...steps.map((d): [number, number] => [t.x + d, cy]),
        ]);
        const strongest = (pxs: Rgb[]) => pxs.reduce((a, b) => (ratio(b, surface) > ratio(a, surface) ? b : a));
        const ringTop = strongest(edge.slice(0, steps.length));
        const ringLeft = strongest(edge.slice(steps.length));
        const ring = ratio(ringTop, surface) < ratio(ringLeft, surface) ? ringTop : ringLeft;
        const row = {
          theme,
          i,
          offLane: off.inOffLane,
          ring: hex(ring),
          surface: hex(surface),
          ringVsSurface: +ratio(ring, surface).toFixed(2),
          knobVsWell: +ratio(knob, well).toFixed(2),
          opacity: off.opacity,
        };
        console.log(`TOOL-SWITCH ${JSON.stringify(row)}`);
        // An Off lane fades what it says, never the switch that brings it back.
        expect(row.opacity, `${theme} #${i}: the switch is faded`).toBe(1);
        expect(row.ringVsSurface, `${theme} #${i}: the Off ring ${row.ring} on ${row.surface}`).toBeGreaterThanOrEqual(3);
        expect(row.knobVsWell, `${theme} #${i}: the Off knob ${hex(knob)} on the track ${hex(well)}`).toBeGreaterThanOrEqual(3);
      }
    });
  }
});
