/**
 * How you like to read a tab, as arithmetic (W29 item 3, w3-sizes I.1).
 *
 * The store is somebody else's problem; what is checked here is that a value
 * off a disk written by an older build, or by a hand, cannot produce a stage
 * drawn at zero or at forty times, and that the fit is a function of the
 * stage alone.
 */
import { describe, expect, it } from "vitest";
import {
  clampStep,
  DEFAULT_STAGE_VIEW,
  fitLabel,
  fitScale,
  readStageView,
  scaleOf,
  STEP_MAX,
  STEP_MIN,
  stepBy,
  toFit,
} from "./stageView";

describe("the stage view", () => {
  it("opens on the tab, no notation, fitted", () => {
    expect(DEFAULT_STAGE_VIEW).toEqual({ notation: false, step: 0 });
  });

  it("reads anything at all and never throws", () => {
    expect(readStageView(undefined)).toEqual(DEFAULT_STAGE_VIEW);
    expect(readStageView(null)).toEqual(DEFAULT_STAGE_VIEW);
    expect(readStageView("tab")).toEqual(DEFAULT_STAGE_VIEW);
    expect(readStageView({})).toEqual(DEFAULT_STAGE_VIEW);
    expect(readStageView({ notation: "yes", step: "big", zoom: "big" })).toEqual(DEFAULT_STAGE_VIEW);
    expect(readStageView({ step: Number.NaN })).toEqual(DEFAULT_STAGE_VIEW);
  });

  it("keeps what was actually stored, held inside the range", () => {
    expect(readStageView({ notation: true, step: 3 })).toEqual({ notation: true, step: 3 });
    expect(readStageView({ step: -40 }).step).toBe(STEP_MIN);
    expect(readStageView({ step: 40 }).step).toBe(STEP_MAX);
    expect(clampStep(Number.NaN)).toBe(0);
  });

  it("reads an old absolute zoom as the same number of steps from fit", () => {
    expect(readStageView({ zoom: 1.2 }).step).toBe(2);
    expect(readStageView({ zoom: 0.7 }).step).toBe(-3);
    expect(readStageView({ zoom: 1 }).step).toBe(0);
    expect(readStageView({ zoom: 1.6, notation: true })).toEqual({ notation: true, step: 6 });
    expect(readStageView({ zoom: 0.1 }).step).toBe(STEP_MIN);
    expect(readStageView({ zoom: 40 }).step).toBe(STEP_MAX);
    // A new `step` wins over a stale `zoom` beside it.
    expect(readStageView({ zoom: 1.5, step: 1 }).step).toBe(1);
  });

  it("steps in and out, stops at the ends, and returns the same object there", () => {
    expect(stepBy(DEFAULT_STAGE_VIEW, 1).step).toBe(1);
    expect(stepBy(DEFAULT_STAGE_VIEW, -1).step).toBe(-1);
    const top = { notation: false, step: STEP_MAX };
    expect(stepBy(top, 1)).toBe(top);
    const bottom = { notation: false, step: STEP_MIN };
    expect(stepBy(bottom, -1)).toBe(bottom);
    expect(stepBy({ notation: true, step: 0 }, 2)).toEqual({ notation: true, step: 2 });
  });

  it("goes back to fit", () => {
    expect(toFit({ notation: true, step: 4 })).toEqual({ notation: true, step: 0 });
    expect(toFit(DEFAULT_STAGE_VIEW)).toBe(DEFAULT_STAGE_VIEW);
  });
});

describe("fit (w3-sizes I.1)", () => {
  it("is 1 on a laptop's stage and 1.95 on a 32-inch one", () => {
    expect(fitScale({ width: 1136, height: 800, notation: false })).toBe(1);
    expect(fitScale({ width: 1118, height: 646, notation: false })).toBe(1);
    expect(fitScale({ width: 2238, height: 1186, notation: false })).toBe(1.95);
  });

  it("keeps three systems in view with the notation staff", () => {
    expect(fitScale({ width: 2238, height: 1186, notation: true })).toBe(1.7);
  });

  it("is clamped to 1 … 2 and is 1 when nothing was measured", () => {
    expect(fitScale({ width: 400, height: 300, notation: false })).toBe(1);
    expect(fitScale({ width: 9000, height: 9000, notation: false })).toBe(2);
    expect(fitScale({ width: 0, height: 0, notation: false })).toBe(1);
    expect(fitScale({ width: Number.NaN, height: 900, notation: false })).toBe(1);
  });

  it("moves in 0.05 steps only", () => {
    expect(fitScale({ width: 1480, height: 1186, notation: false })).toBe(1.3);
    expect(fitScale({ width: 1500, height: 1186, notation: false })).toBe(1.3);
    expect(fitScale({ width: 1136 * 1.15, height: 1186, notation: false })).toBe(1.15);
  });

  it("draws fit moved by the player's steps", () => {
    expect(scaleOf(1, 0)).toBe(1);
    expect(scaleOf(1, -3)).toBe(0.7);
    expect(scaleOf(1, 6)).toBe(1.6);
    expect(scaleOf(1.95, 3)).toBe(2.535);
    expect(scaleOf(1.95, -1)).toBe(1.755);
  });

  it("labels the chip from the step, never from the scale", () => {
    expect(fitLabel("Fit", 0)).toBe("Fit");
    expect(fitLabel("Fit", 3)).toBe("Fit +3");
    expect(fitLabel("Fit", -1)).toBe("Fit −1");
  });
});
