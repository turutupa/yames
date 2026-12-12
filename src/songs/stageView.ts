/**
 * How you like to READ a tab — not how you like one song (W29 item 3).
 *
 * Two things, and both belong to the player rather than to the piece:
 *
 * **Tab, or tab and notes.** The stage drew standard notation AND tablature
 * for every system, so a screen held half the bars it could. The owner:
 * *"figure out how to use as much space as possible on the stage area with
 * tabs, right now a lot of space is under used"*. Tab with the rhythm under
 * it is how the tab players people use draw it, and it is what somebody with
 * a guitar in their hands is reading; the notation staff is there for the
 * people who want it, one press away.
 *
 * **How big.** Fitted to the stage by default (w3-sizes I.1), and a step
 * either side of that with Ctrl/Cmd and the wheel, or the buttons in the
 * head. A player with a piece of sixteenths wants it a bit bigger than fit,
 * wherever the screen is.
 *
 * Per player and not per song, deliberately. "I read tab" and "I need it
 * bigger" are facts about a person's eyes and habits, and having to say them
 * again on every piece they import is the kind of memory nobody thanks an app
 * for. The song remembers what you were WORKING on (`songEngine.ts`'s mix
 * setting); this remembers how you look at it.
 */
import { storeLoad, storeSave } from "../ipc";

export type StageView = {
  /** Draw the standard notation staff above the tab as well. */
  notation: boolean;
  /**
   * How far from "fit" the player has stepped: an integer, 0 is fitted
   * (w3-sizes I.1). The size drawn is `scaleOf(fit, step)`; the fit itself is
   * a function of the stage and is never stored.
   */
  step: number;
};

/**
 * Tab, no notation, fitted to the stage.
 *
 * Tablature-first is the default because this is a mode for playing a piece
 * off a page with an instrument in your hands, and because it is what every
 * tab player a guitarist has ever used opens with.
 */
export const DEFAULT_STAGE_VIEW: StageView = { notation: false, step: 0 };

/**
 * How far either side of fit, and the step between (w3-sizes I.1).
 *
 * Ten per cent a press, three down and six up: at a fit of 1 (a laptop) that
 * is exactly the old 0.7 … 1.6 range. 0.7 is where a sixteenth-note run stops
 * being readable — below that the beams merge — and 1.6 is where two bars fill
 * a row and the page stops being a page. Relative to fit now, so "a bit
 * bigger" on the laptop is "a bit bigger than fit" on a 32-inch monitor,
 * rather than a 1.2 that is tiny there.
 */
export const STEP_MIN = -3;
export const STEP_MAX = 6;
export const STEP_SIZE = 0.1;

/** Hold a step inside the range, as a whole number. */
export function clampStep(step: number): number {
  if (!Number.isFinite(step)) return DEFAULT_STAGE_VIEW.step;
  return Math.min(STEP_MAX, Math.max(STEP_MIN, Math.round(step)));
}

/** A step in or out, from whatever it is at now. */
export function stepBy(view: StageView, steps: number): StageView {
  const next = clampStep(view.step + steps);
  return next === view.step ? view : { ...view, step: next };
}

/** Back to fit. The same object when it is already there. */
export function toFit(view: StageView): StageView {
  return view.step === 0 ? view : { ...view, step: 0 };
}

/*
 * ── Fit: how big the engraving is drawn by default (w3-sizes I.1) ───────
 *
 * F15 (the 32-inch review): at 2560 px the tab was one thin line of eight
 * bars at the top of a 2258 x 1186 stage, fret numbers 12.5 px. Fit draws it
 * as wide as a laptop's page is drawn at 1.0, and never fewer than three
 * systems in view.
 *
 * By WIDTH, on purpose: the same reading size for every song, short or long.
 * Filling the height would draw an 8-bar song bigger than a 48-bar one, and
 * would need the engraving's own height, which means engrave, measure and
 * engrave again. So `SYS_H` is a constant — one system's height at scale 1
 * on the fixture — and is never read off alphaTab's `boundsLookup`.
 */
/** The stage's content width at 1440 x 900 with the rail open: fit 1.00 there. */
export const FIT_REF_WIDTH = 1136;
/** One system's height at scale 1: tab only, and tab with the notation staff. */
export const SYS_H_TAB = 122;
export const SYS_H_NOTATION = 230;
export const FIT_MIN = 1;
export const FIT_MAX = 2;

/**
 * The fit for a stage of `width` x `height` CSS px (the alphaTab container's
 * content box), in 0.05 steps, so a small resize does not re-engrave.
 * Anything unmeasured (0 x 0, a test DOM) is 1.
 */
export function fitScale({
  width,
  height,
  notation,
}: {
  width: number;
  height: number;
  notation: boolean;
}): number {
  if (!(width > 0) || !(height > 0)) return FIT_MIN;
  const sysH = notation ? SYS_H_NOTATION : SYS_H_TAB;
  const raw = Math.min(width / FIT_REF_WIDTH, height / (3 * sysH));
  const held = Math.min(FIT_MAX, Math.max(FIT_MIN, raw));
  // The epsilon keeps 1.15 * 20 = 22.999… from flooring to 1.10.
  return Math.round(Math.floor(held * 20 + 1e-9) * 5) / 100;
}

/** What alphaTab is told: fit, moved by the player's steps. */
export function scaleOf(fit: number, step: number): number {
  return Math.round(fit * (1 + STEP_SIZE * clampStep(step)) * 1000) / 1000;
}

/**
 * The Fit chip's words: "Fit" at step 0, "Fit +3" / "Fit −1" off it.
 *
 * From the STEP and never from the scale (tech round 2): an integer has one
 * spelling, a float has several. The minus is U+2212, the width of the plus.
 */
export function fitLabel(fitWord: string, step: number): string {
  const k = clampStep(step);
  if (k === 0) return fitWord;
  return `${fitWord} ${k > 0 ? "+" : "\u2212"}${String(Math.abs(k))}`;
}

/**
 * Whatever is in the store, read as a `StageView` and never as a throw.
 *
 * Builds before w3-sizes stored an absolute `zoom` (0.7 … 1.6, 1 the
 * default); that is read as the same number of steps from fit, so a stored
 * 1.2 is +2. Only the new shape is ever written.
 */
export function readStageView(stored: unknown): StageView {
  if (!stored || typeof stored !== "object") return DEFAULT_STAGE_VIEW;
  const { notation, step, zoom } = stored as { notation?: unknown; step?: unknown; zoom?: unknown };
  let k: number = DEFAULT_STAGE_VIEW.step;
  if (typeof step === "number" && Number.isFinite(step)) k = clampStep(step);
  else if (typeof zoom === "number" && Number.isFinite(zoom)) k = clampStep((zoom - 1) / STEP_SIZE);
  return { notation: notation === true, step: k };
}

/** Where it is kept. One key, one object; it is two fields, not two rows. */
const STAGE_VIEW_KEY = "songsStageView";

export async function loadStageView(): Promise<StageView> {
  return readStageView(await storeLoad<unknown>(STAGE_VIEW_KEY));
}

/**
 * Write it down. Serialised, like every other read-modify-write in this mode:
 * Ctrl-wheel fires per notch, and two writes in flight would race.
 */
let writing: Promise<unknown> = Promise.resolve();

export function saveStageView(view: StageView): Promise<void> {
  const apply = () => storeSave(STAGE_VIEW_KEY, view);
  const next = writing.then(apply, apply);
  writing = next;
  return next;
}
