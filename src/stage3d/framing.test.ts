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
      // Tilted towards +z (the low-E side), so -z (string 1, high e) is the top of the picture.
      expect(f.dir[2]).toBeGreaterThan(0);
      expect(f.dir[2]).toBe(FLAT_TILT);
      expect(Math.atan2(f.dir[2], f.dir[1])).toBeLessThan(0.1);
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

describe("the 3D neck's fret numbers in a Take (w3-neck)", () => {
  it("are at least the flat neck's size on a laptop and grow on a 32-inch screen", async () => {
    const { numDigitPx, numGapPx } = await import("./framing");
    expect(numDigitPx(800)).toBeGreaterThanOrEqual(21.6);
    expect(numDigitPx(1440)).toBeGreaterThanOrEqual(40);
    // Unmarked at their base's 0.69: 14 px or more on a laptop.
    expect(numDigitPx(800) * (0.084 / 0.122)).toBeGreaterThanOrEqual(14);
    expect(numGapPx(1440)).toBeLessThanOrEqual(12);
    expect(numGapPx(800)).toBeGreaterThanOrEqual(3);
  });
});

describe("the flat neck's fret numbers (w3-neck)", () => {
  it("stay at 30 px on a laptop's board and grow with a 32-inch screen's", async () => {
    const { fretNumberSize } = await import("./FallbackNeck");
    // A 1280x800 Take: strings about 49 px apart.
    expect(fretNumberSize(48.7)).toBe(30);
    expect(fretNumberSize(30)).toBeCloseTo(18.6, 5);
    // 2560x1440: about 145 px apart; 40 px digits or more (0.72 em).
    expect(fretNumberSize(145) * 0.72).toBeGreaterThanOrEqual(40);
  });
});
