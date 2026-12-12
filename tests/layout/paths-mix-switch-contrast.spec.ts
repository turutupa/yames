import { test, expect } from "@playwright/test";
import type { Page } from "@playwright/test";
import { openShot, settleAnimations } from "./fits";

/**
 * "In my daily mix", the Paths switch, measured on the rendered pixels in all
 * 13 themes (w3-polish2, card #180 item 10, the Paths half; the tools' own
 * switches are WP-B's). The same method and the same bar as
 * `settings-switch-contrast.spec.ts`: WCAG 1.4.11, an Off switch's ring and
 * knob need 3:1 against what they sit on. Before the fix the Off track was a
 * 1px `--l-line2` hairline, 1.34:1 against the card in Sand and 1.84 in Ember.
 * Off is now Settings' hollow ring (`--l-control-edge`), On the accent fill.
 *
 * Scene `paths-mix`: three Paths in my Paths, Blues out of the daily mix, so
 * the list holds an Off switch and an On one. Device scale 2, where the
 * 1.5px ring is three whole device pixels.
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
const SIZE = { width: 1400, height: 900 };
const OFF = ".session-mixswitch:not([data-on])";
const ON = ".session-mixswitch[data-on]";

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

async function trackOf(page: Page, sel: string) {
  const sw = page.locator(sel).first();
  await expect(sw, `no ${sel} on Paths`).toHaveCount(1, { timeout: 10_000 });
  await sw.scrollIntoViewIfNeeded();
  await settleAnimations(page);
  await page.waitForTimeout(300); // the track's transition is 0.2s
  return sw.evaluate((b) => {
    const t = b.querySelector(".session-mixswitch-track")!.getBoundingClientRect();
    const k = b.querySelector(".session-mixswitch-thumb")!.getBoundingClientRect();
    const btn = b.getBoundingClientRect();
    return {
      track: { x: t.left, y: t.top, w: t.width, h: t.height },
      knob: { x: k.left, y: k.top, w: k.width, h: k.height },
      button: { x: btn.left, y: btn.top, w: btn.width, h: btn.height },
    };
  });
}

test.describe("the Paths mix switch's Off reaches 3:1 (rendered, device scale 2)", () => {
  test.use({ deviceScaleFactor: 2 });
  for (const theme of THEMES) {
    test(theme, async ({ page }) => {
      test.slow();
      await openShot(page, "paths-mix", SIZE, theme);
      const off = await trackOf(page, OFF);
      const { track: t, knob: k } = off;
      const cy = t.y + t.h / 2;
      const steps = [0, 0.5, 1, 1.5, 2];
      const [card, knob, well, ...edge] = await (await sampler(page))([
        // The card just left of the switch: the switch starts its row.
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
      console.log(`MIXSWITCH ${JSON.stringify(row)}`);
      expect(row.ringVsCard, `${theme}: the Off ring ${row.ring} on the card ${row.card}`).toBeGreaterThanOrEqual(3);
      expect(row.knobVsWell, `${theme}: the Off knob ${row.knob} on the track ${row.well}`).toBeGreaterThanOrEqual(3);
      expect(row.onVsCard, `${theme}: the On track ${row.onFill} on the card`).toBeGreaterThanOrEqual(3);
      expect(ratio(onFill, well), `${theme}: On and Off fills are told apart`).toBeGreaterThan(1.5);
    });
  }
});

for (const scale of [1, 1.5]) {
  test.describe(`the Paths mix switch's knob is centred at device scale ${scale}`, () => {
    test.use({ deviceScaleFactor: scale });
    for (const theme of ["ember", "ivory"]) {
      test(theme, async ({ page }) => {
        await openShot(page, "paths-mix", SIZE, theme);
        const { track: t, knob: k } = await trackOf(page, OFF);
        const above = k.y - t.y;
        const below = t.y + t.h - (k.y + k.h);
        const before = k.x - t.x;
        expect(Math.abs(above - below), `knob ${above}px from the top, ${below}px from the bottom`).toBeLessThanOrEqual(0.5);
        expect(Math.abs(before - above), `knob ${before}px from the left end, ${above}px from the top`).toBeLessThanOrEqual(0.5);
        const on = await trackOf(page, ON);
        const after = on.track.x + on.track.w - (on.knob.x + on.knob.w);
        expect(Math.abs(after - (on.knob.y - on.track.y)), `On knob ${after}px from the right end`).toBeLessThanOrEqual(0.5);
      });
    }
  });
}
