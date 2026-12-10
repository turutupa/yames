/**
 * How the camera looks at the neck for each view: the direction it looks from,
 * its field of view and how big the fret numbers are. Plain numbers, no three.js,
 * so the choice is testable without a GL context; `engine/engine.ts` turns
 * them into a shot.
 */
import type { VisibleView } from "./engineTypes";

export type Framing = {
  /** From the target towards the camera (normalised by the engine). +y is up, +z is the low-E side. */
  dir: [number, number, number];
  fov: number;
  numScale: number;
  pool: number;
};

/** True when a slot is taller than it is wide, the way the engine has always judged it. */
export function isPortrait(rect: { width: number; height: number }): boolean {
  return rect.height > rect.width * 1.08;
}

/**
 * The straight-on neck (the runway's): nearly overhead, a narrow lens so the
 * six strings sit evenly spaced and the frets do not fan, high e on top as in
 * tab. The same in a portrait slot: the runway under it runs left to right, so
 * the neck must too.
 */
export const FLAT_TILT = 0.06;
export const FLAT_FOV = 12;

export function framingFor(view: VisibleView, rect: { width: number; height: number }): Framing {
  const portrait = isPortrait(rect);
  // Mock A (acceptance P1-3): every shot is the flat one, straight on and
  // horizontal. The three-quarter tilt read as a product render and fanned
  // the frets at the edges of a wide slot.
  if (view.kind === "whole") {
    return { dir: [0, 1, FLAT_TILT], fov: FLAT_FOV, numScale: portrait ? 2.4 : 1.55, pool: portrait ? 0.55 : 1.1 };
  }
  return { dir: [0, 1, FLAT_TILT], fov: FLAT_FOV, numScale: view.flat ? 0.6 : 0.66, pool: 0.9 };
}

/**
 * The marked fret numbers' digit height in a Take's zoom, in pixels, for a
 * window `h` pixels tall (w3-neck): never smaller than the flat neck's at
 * 1280x800 (21.6 px), and growing with the window (40 at 1440 tall), so a
 * 32-inch screen does not get the same few millimetres a laptop does. The
 * other numbers are drawn at about 0.69 of it (their base size).
 */
export function numDigitPx(h: number): number {
  return Math.max(22, 0.028 * h);
}

/** The gap between the board's edge and the top of the fret numbers' digits, in pixels. */
export function numGapPx(h: number): number {
  return Math.max(3, 0.005 * h);
}
