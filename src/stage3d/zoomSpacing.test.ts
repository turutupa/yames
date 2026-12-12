import { describe, expect, it } from "vitest";
import { zoomSpacing } from "./FallbackNeck";

describe("the flat neck's string spacing in a Take's zoom (w3-neck2 mocks, A3)", () => {
  it("a wide slot keeps the laptop's rule: the board within 0.45 of the width, or the height", () => {
    expect(zoomSpacing(1400, 450, 2, 8)).toBeCloseTo(Math.min(450 / 7.12, (1400 * 0.45) / 6.3), 5);
  });
  it("a portrait slot grows with the height, held so the note to play keeps inside the narrowest fret", () => {
    const old = (384 * 0.45) / 6.3;
    const sp = zoomSpacing(384, 560, 2, 7);
    expect(sp).toBeGreaterThan(old * 1.5);
    expect(sp).toBeLessThanOrEqual(560 / 7.12);
    // Never smaller than the old rule, however many frets are on show.
    expect(zoomSpacing(384, 560, 0, 12)).toBeGreaterThanOrEqual(old - 1e-9);
  });
});
