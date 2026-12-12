import { describe, expect, it } from "vitest";
import { STRIP_PRIORITY, stripDotX, stripNumbers } from "./OverviewStrip";

// w3-sizes H7: the strip under a phone's Tab draws its marker numbers at 14 px. Every number may not fit
// there, so 12 and 24 always stay and the rest are kept only where they stand clear of their neighbours.
const width = (f: number, px: number) => String(f).length * 0.5 * px;

function closestPair(W: number, px: number, kept: number[]): number {
  let worst = Infinity;
  for (let i = 0; i < kept.length; i++)
    for (let j = i + 1; j < kept.length; j++) {
      const a = kept[i];
      const b = kept[j];
      const room = Math.abs(stripDotX(W, a) - stripDotX(W, b)) - (width(a, px) / 2 + width(b, px) / 2);
      worst = Math.min(worst, room);
    }
  return worst;
}

describe("stripNumbers: the overview strip's marker numbers never touch", () => {
  it("keeps 12 and 24, and 4 px between any two numbers, on a phone's strip at 14 px", () => {
    const kept = stripNumbers(288, 14);
    expect(kept).toContain(12);
    expect(kept).toContain(24);
    expect(kept.length).toBeLessThan(10);
    expect(closestPair(288, 14, kept)).toBeGreaterThanOrEqual(4);
  });

  it("holds the clear-space rule at every phone and desk width it is drawn at", () => {
    for (const px of [14, 16, 20]) {
      for (let W = 240; W <= 2400; W += 8) {
        const kept = stripNumbers(W, px);
        expect(kept, `${W} @ ${px}`).toEqual(expect.arrayContaining([12, 24]));
        expect(closestPair(W, px, kept), `${W} @ ${px}`).toBeGreaterThanOrEqual(4);
        // only marker frets, in fret order
        expect(kept.every((f) => (STRIP_PRIORITY as readonly number[]).includes(f))).toBe(true);
        expect([...kept].sort((a, b) => a - b)).toEqual(kept);
      }
    }
  });

  it("shows every marker where there is room (a desk's strip)", () => {
    expect(stripNumbers(1400, 16)).toEqual([3, 5, 7, 9, 12, 15, 17, 19, 21, 24]);
  });

  it("keeps the low markers first on the narrowest strips (fixed priority, not left to right)", () => {
    const kept = stripNumbers(288, 14);
    for (const f of [3, 5, 7, 9]) expect(kept).toContain(f);
  });
});
