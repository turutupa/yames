import { describe, expect, it } from "vitest";
import { FLAT_FOV, FLAT_TILT, framingFor, isPortrait } from "./framing";

const WIDE = { width: 1200, height: 400 };
const TALL = { width: 380, height: 700 };

describe("framingFor", () => {
  it("frames the whole neck flat and straight on, like mock A (acceptance P1-3)", () => {
    expect(framingFor({ kind: "whole" }, WIDE)).toEqual({ dir: [0, 1, FLAT_TILT], fov: FLAT_FOV, numScale: 1.55, pool: 1.1 });
    expect(framingFor({ kind: "whole" }, TALL)).toEqual({ dir: [0, 1, FLAT_TILT], fov: FLAT_FOV, numScale: 2.4, pool: 0.55 });
  });

  it("frames every practice zoom flat too, flat asked for or not", () => {
    for (const rect of [WIDE, TALL]) {
      for (const flat of [undefined, false, true]) {
        const f = framingFor({ kind: "zoom", from: 3, to: 9, flat }, rect);
        expect(f.dir).toEqual([0, 1, FLAT_TILT]);
        expect(f.fov).toBe(FLAT_FOV);
      }
    }
  });

  it("looks almost straight down for a flat zoom, high e on top, in any slot", () => {
    for (const rect of [WIDE, TALL]) {
      const f = framingFor({ kind: "zoom", from: 3, to: 9, flat: true }, rect);
      // No sideways component: the neck runs left to right like the runway under it.
      expect(f.dir[0]).toBe(0);
      // Straight on, no tilt (w3-neck mocks, item 9): the engine's camera keeps -z (high e) up.
      expect(f.dir[2]).toBe(0);
      expect(f.dir[2]).toBe(FLAT_TILT);
      // A narrower lens than the hero zoom: less perspective, strings evenly spaced.
      expect(f.fov).toBeLessThan(22);
    }
  });

  it("calls a slot portrait the way the engine always has", () => {
    expect(isPortrait(TALL)).toBe(true);
    expect(isPortrait(WIDE)).toBe(false);
    expect(isPortrait({ width: 100, height: 108 })).toBe(false);
  });
});

describe("the flat neck's fret numbers (w3-neck)", () => {
  it("are 0.46 of the string spacing, never under 15 px", async () => {
    const { fretNumberSize } = await import("./FallbackNeck");
    // A 1280x800 Take: strings about 49 px apart.
    // 0.46 of the string spacing, at least 15 px (w3-neck mocks): 29 px at 1440 (sp 63), 64 at 2560 (sp 139).
    expect(fretNumberSize(63.2)).toBeCloseTo(29.1, 1);
    expect(fretNumberSize(139)).toBeCloseTo(63.9, 1);
    expect(fretNumberSize(20)).toBe(15);
  });

  // w3-sizes H8 (tech H-M3): a Take's zoom is read from the stand, so 16 / 14 px at the least there; the whole
  // neck (Today's picture, frets 10 and 11 about 14 px wide on a phone) keeps 15 / 12.
  it("are 16 and 14 px at the least in a Take's zoom, 15 and 12 on the whole neck", async () => {
    const { fretNumberSize, fretNumberSizeOther } = await import("./FallbackNeck");
    expect(fretNumberSize(20, true)).toBe(16);
    expect(fretNumberSize(20, false)).toBe(15);
    expect(fretNumberSizeOther(34, true)).toBe(14);
    expect(fretNumberSizeOther(6.5)).toBe(12);
    expect(fretNumberSizeOther(43, true)).toBeCloseTo(14.62, 2);
    expect(fretNumberSize(63.2, true)).toBeCloseTo(29.1, 1);
  });
});

describe("the flat neck's FRET word (w3-sizes H9, tech H-M4)", () => {
  it("is 13 px at the least, shrinks to 11 where the gutter is short, and is left out below that", async () => {
    const { fretWordPx, fretWordWidthGuess } = await import("./FallbackNeck");
    const fret = fretWordWidthGuess("FRET");
    expect(fretWordPx(34, 41, fret)).toBe(13);
    expect(fretWordPx(100, 400, fret)).toBe(20);
    // A word 48 px wide at 13 in 41 px: drawn at 41/48 x 13 = 11.1 px, its end still inside the slot.
    expect(fretWordPx(34, 41, 48)).toBeCloseTo(11.1, 1);
    expect((48 * fretWordPx(34, 41, 48)!) / 13).toBeLessThanOrEqual(41.01);
    // ja "フレット" (about 56 px at 13) does not fit 41 px even at 11: left out.
    expect(fretWordPx(34, 41, fretWordWidthGuess("フレット"))).toBeNull();
  });

  it("the zoom's gutter holds English FRET at its size, with the drawing at the panel's edge (w3-int)", async () => {
    const { fretWordPx, fretWordWidthGuess, neckGutterPx } = await import("./FallbackNeck");
    const fret = fretWordWidthGuess("FRET");
    // A 360 px phone (sp 21.6) and a laptop (sp 40), no room left of the drawing.
    for (const sp of [21.57, 40]) {
      const gutter = neckGutterPx(sp, fret, 0);
      expect(gutter).toBeGreaterThanOrEqual(Math.max(0.66 * sp, 22));
      expect(fretWordPx(sp, gutter - sp * 0.16 - 2, fret)).toBe(13);
    }
    // A long word still gives way rather than take the board.
    expect(neckGutterPx(21.57, 200, 0)).toBe(22 + 24);
  });
});

describe("the 3D neck's gutter (w3-neck2 mocks, B)", () => {
  it("is the flat neck's: 0.66 of a string spacing, at least 22 px", async () => {
    const { gutterPx, insetForGutter } = await import("./framing");
    expect(gutterPx(20)).toBe(22);
    expect(gutterPx(100)).toBeCloseTo(66, 5);
    expect(insetForGutter({ left: 10, top: 5, width: 1000, height: 400 }, 66)).toEqual({ left: 76, top: 5, width: 934, height: 400 });
    // Never more than a quarter of a narrow slot.
    expect(insetForGutter({ left: 0, top: 0, width: 80, height: 400 }, 66).width).toBe(60);
  });
});
