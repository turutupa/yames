/**
 * What the lazy three.js chunk (`engine/engine.ts`) hands back. Types only:
 * importing this file does not load three.js.
 */
import type { NeckKind, NeckNote, NeckView } from "./api";
import type { NeckPalette } from "./neckTheme";
import type { QualityStep } from "./quality";

export type SlotRect = { left: number; top: number; width: number; height: number };
export type VisibleView = Exclude<NeckView, { kind: "hidden" }>;

/**
 * A Take's 3D zoom keeps a gutter left of the board for the string names and "FRET" (w3-neck2 B), in px
 * from the framed rect's top-left: `x` the gutter's width (the board starts there), `ys` the six strings'
 * rows (high e first), `numTop` the fret ruler's digits' top, `numPx` their size, `sp` the string spacing.
 */
export type NeckGutter = { x: number; sp: number; ys: number[]; numTop: number; numPx: number };

export interface StageEngine {
  readonly tier: number;
  /** Frame `view` into `rect` (viewport CSS px). `instant` cuts; otherwise the camera flies. */
  setView(view: VisibleView, rect: SlotRect, instant: boolean): void;
  /** The slot moved or changed size: re-solve the framing without a flight. */
  refit(rect: SlotRect): void;
  setNotes(notes: NeckNote[], fade: number): void;
  pluck(string: number, fret: number, kind: NeckKind): void;
  /** A place's marker on screen (viewport px), framed where the camera is going. */
  project(string: number, fret: number): { x: number; y: number; r: number; d?: number } | null;
  /** The string names' gutter of the view in force, or null (the whole neck, no view yet). */
  gutter?(): NeckGutter | null;
  sweep(): void;
  /** The theme changed: recolour the neck (nothing is rebuilt). */
  setPalette(p: NeckPalette): void;
  /** The window changed size. */
  resize(width: number, height: number): void;
  /** Advance by `dt` seconds and draw. True while something is still moving. */
  frame(dt: number): boolean;
  lowerQuality(step: QualityStep, dprScale: number): boolean;
  /**
   * Draw one invisible frame with every object the neck can show, so each
   * shader program is linked and first used now, while the stage is built
   * (on an idle screen, by the prewarm), rather than in a Take frame.
   */
  warm(): void;
  /**
   * Draw `frames` frames back to back, waiting for each to finish on the GPU
   * (a one-pixel read), and give the time of each in ms. The renderer string
   * can lie (WebKitGTK says "Apple GPU" whatever draws), the clock cannot:
   * this is how the stage tells a CPU rasteriser from a GPU (see `speed.ts`).
   * Returns null for a positively identified Direct3D hardware adapter.
   */
  probe(frames: number): number[] | null;
  dispose(): void;
}

export type EngineOptions = {
  canvas: HTMLCanvasElement;
  reduced: boolean;
  forcedTier: number | null;
  onLost: () => void;
  onRestored: () => void;
};

export type EngineModule = { createEngine: (o: EngineOptions) => Promise<StageEngine> };
