/**
 * Tempo and loop helpers, model off (leg w3-askoff), on the reviewers' real
 * Exercise ("Four fingers, one string": two bars, graded rungs 60 to 120 by
 * tens) and one whose top rungs are self-checked.
 */
import { beforeAll, describe, expect, it } from "vitest";
import type { Exercise, PathDoc } from "../../paths/format";
import { findExercise, loadAllPacks } from "../../session/packs";
import { takeBarsOf } from "../../session/grade";
import { barAsked, exampleRung, tempoAsked } from "./offSession";

let fourFingers: Exercise;
let mixed: Exercise;

beforeAll(async () => {
  const paths: PathDoc[] = await loadAllPacks("en");
  const find = (pathId: string, id: string) => findExercise(paths.find((p) => p.id === pathId)!, id)!.exercise;
  fourFingers = find("alternate-picking", "even-eighths.four-fingers");
  mixed = paths.flatMap((p) => p.steps.flatMap((s) => s.exercises)).find((e) => e.id === "four-strings.c-four")!;
});

describe("tempoAsked", () => {
  it("a rung of the ladder, counted from where the tempo is", () => {
    expect(tempoAsked(fourFingers, 80, 60)).toEqual({ kind: "onLadder", bpm: 60, steps: -2, exact: true });
    expect(tempoAsked(fourFingers, 80, 70)).toEqual({ kind: "onLadder", bpm: 70, steps: -1, exact: true });
    expect(tempoAsked(fourFingers, 80, 120)).toEqual({ kind: "onLadder", bpm: 120, steps: 4, exact: true });
    expect(tempoAsked(fourFingers, 80, 80)).toEqual({ kind: "onLadder", bpm: 80, steps: 0, exact: true });
  });

  it("between two rungs: the snap proposeRung already does (a tie goes down)", () => {
    expect(tempoAsked(fourFingers, 80, 65)).toEqual({ kind: "onLadder", bpm: 60, steps: -2, exact: false });
    expect(tempoAsked(fourFingers, 80, 97)).toEqual({ kind: "onLadder", bpm: 100, steps: 2, exact: false });
  });

  it("off the ladder: its ends and the nearer one", () => {
    expect(tempoAsked(fourFingers, 80, 200)).toEqual({ kind: "off", min: 60, max: 120, nearest: 120 });
    expect(tempoAsked(fourFingers, 80, 40)).toEqual({ kind: "off", min: 60, max: 120, nearest: 60 });
  });

  it("only graded rungs: a self-checked top rung is off the ladder", () => {
    expect(tempoAsked(mixed, 80, 120)).toEqual({ kind: "off", min: 60, max: 100, nearest: 100 });
  });

  it("from a tempo between rungs, steps count from where it sits", () => {
    expect(tempoAsked(fourFingers, 75, 80)).toMatchObject({ steps: 1 });
    expect(tempoAsked(fourFingers, 75, 70)).toMatchObject({ steps: -1 });
  });
});

describe("exampleRung", () => {
  it("the rung below, or above at the lowest", () => {
    expect(exampleRung(fourFingers, 80)).toBe(70);
    expect(exampleRung(fourFingers, 60)).toBe(70);
    expect(exampleRung(mixed, 60)).toBe(70);
  });
});

describe("barAsked", () => {
  it("a bar of the two-bar pattern is itself", () => {
    expect(fourFingers.bars).toBe(2);
    expect(barAsked(fourFingers, 2)).toEqual({ kind: "bar", bar: 2, count: 2 });
  });

  it("a bar of the Take past the pattern folds: bar 3 is bar 1 again, bar 4 is bar 2", () => {
    expect(barAsked(fourFingers, 3)).toEqual({ kind: "folds", asked: 3, bar: 1, count: 2 });
    expect(barAsked(fourFingers, 4)).toEqual({ kind: "folds", asked: 4, bar: 2, count: 2 });
  });

  it("past the Take, or not a bar: outside", () => {
    expect(barAsked(fourFingers, takeBarsOf(fourFingers) + 1)).toEqual({ kind: "outside", count: 2 });
    expect(barAsked(fourFingers, 0)).toEqual({ kind: "outside", count: 2 });
  });
});
