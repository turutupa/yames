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
 * The straight-on neck: overhead with no tilt (w3-neck mocks, item 9; the
 * camera's "up" is -z, so high e is on top as in tab), a narrow lens so the six
 * strings sit evenly spaced and the frets do not fan. The same in a portrait slot: the runway under it runs left to right, so
 * the neck must too.
 */
export const FLAT_TILT = 0;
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
 * The string names' gutter left of a Take's 3D board (w3-neck2 mocks, B; card #182): the flat neck's own
 * `max(0.66 sp, 22 px)`, so e B G D A E and "FRET" sit on the page beside the wood, never on it.
 */
export function gutterPx(spPx: number): number {
  return Math.max(0.66 * spPx, 22);
}

/** The slot less the gutter on its left: where the framed frets go. The canvas is not changed. */
export function insetForGutter<R extends { left: number; width: number }>(rect: R, gutter: number): R {
  const g = Math.max(0, Math.min(gutter, rect.width * 0.25));
  return { ...rect, left: rect.left + g, width: rect.width - g };
}
