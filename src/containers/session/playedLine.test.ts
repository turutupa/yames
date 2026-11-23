/**
 * e2e finding 25 (owner, 2026-11-22 23:35, item 3b): where no clean tempo is
 * stored, the line under the Exercise says what a clean tempo needs and how far
 * the player is, from the scorer's own held stretch (`measures.pass.heldBars`).
 */
import { beforeAll, describe, expect, it } from "vitest";
import i18n from "../../i18n";
import type { PathTakeRow } from "../../ipc";
import { ALT } from "../../session/testKit";
import { CLEAN_TEMPO_MIN_BARS } from "../../session/grade";
import { bestHeldRunOf, isGradable, type TakeFacts } from "../../session/progress";
import { groupsFrom } from "./ProgressView";
import { bestRunShownOf, cleanTempoNeedOf, playedNoCleanLine } from "./playedLine";
import { TAKES_TO_READ } from "./hooks/useSessionRun";

const PATH = ALT;
const EX = PATH.steps[0].exercises[0];
const ALL = PATH.steps.flatMap((s) => s.exercises);
const stepOf = (exerciseId: string) => PATH.steps.find((s) => s.exercises.some((e) => e.id === exerciseId))!.id;

type Pass = NonNullable<TakeFacts["measures"]>["pass"];
const pass = (heldBars: number, counts = false): Pass =>
  ({ verdict: heldBars > 0 ? "passed" : "failed", heldBars, countsForCleanTempo: counts }) as Pass;

function take(id: string, at: number, bpm: number, facts: TakeFacts, row: Partial<PathTakeRow> = {}): PathTakeRow {
  return {
    id,
    pathId: PATH.id,
    stepId: PATH.steps[0].id,
    exerciseId: EX.id,
    startedAt: at,
    bpm,
    bars: 10,
    caught: true,
    passed: true,
    facts,
    ...row,
  };
}

/** Passed at its tempo, held `n` bars in a row, no clean tempo (finding 25's Takes). */
const passedHeld = (id: string, at: number, bpm: number, n: number) =>
  take(id, at, bpm, { verdict: "passed", newClean: false, measures: { pass: pass(n) } });
const failed = (id: string, at: number) =>
  take(id, at, 60, { verdict: "belowBar", measures: { pass: pass(0) } }, { passed: false });
const ungraded = (id: string, at: number) => take(id, at, 60, { ungraded: "inputOff" }, { caught: false, passed: false });

const en = () => i18n.getFixedT("en");

/** What Progress prints under the Exercise, in English. */
function progressLine(takes: PathTakeRow[]): string {
  const s = groupsFrom([...takes].sort((a, b) => b.startedAt - a.startedAt), [PATH])[0].exercises[0];
  expect(s.clean).toEqual([]);
  return playedNoCleanLine(en(), s.takes, s.bestRun, s.need, s.topPlayed);
}

beforeAll(async () => {
  await i18n.changeLanguage("en");
});

describe("finding 25: the no-clean-tempo line says what it needs and how far the player is", () => {
  it("the number it needs is the rule's own constant, or the pass mark's longer stretch", () => {
    expect(CLEAN_TEMPO_MIN_BARS).toBe(8);
    expect(cleanTempoNeedOf(EX)).toBe(8);
    expect(cleanTempoNeedOf({ ...EX, passBars: [{ metric: "timingEvenness", min: 0.85, overBars: 4 }] })).toBe(8);
    expect(cleanTempoNeedOf(null)).toBe(8);
  });

  it("a real 16-bar pass mark from the pack: the line says 16, through Progress", () => {
    const long = ALL.find((e) => isGradable(e) && e.passBars.some((b) => b.overBars === 16));
    expect(long, "a graded Exercise with a 16-bar pass mark in the pack").toBeDefined();
    expect(cleanTempoNeedOf(long)).toBe(16);
    const row = { ...passedHeld("a", 1, 60, 0), stepId: stepOf(long!.id), exerciseId: long!.id, passed: false };
    const s = groupsFrom([row], [PATH])[0].exercises[0];
    expect(playedNoCleanLine(en(), s.takes, s.bestRun, s.need, s.topPlayed)).toBe(
      "1 take. No clean tempo yet: it needs 16 bars in a row at the pass mark.",
    );
  });

  it("an Exercise the app does not grade: no clean tempo can be earned, so no need is said", () => {
    const self = ALL.find((e) => !isGradable(e) || e.passBars.length === 0);
    expect(self, "an ungraded Exercise in the pack").toBeDefined();
    expect(cleanTempoNeedOf(self)).toBeNull();
    expect(playedNoCleanLine(en(), 2, null, null, 72)).toBe("2 takes, up to 72 BPM.");
  });

  it("one Take passed at 60 whose best run is 7", () => {
    expect(progressLine([passedHeld("a", 1, 60, 7)])).toBe(
      "1 take. No clean tempo yet: it needs 8 bars in a row at the pass mark, your best is 7.",
    );
  });

  it("the best over several Takes at any tempo, Take count plural", () => {
    const line = progressLine([passedHeld("a", 1, 50, 6), passedHeld("b", 2, 60, 7), passedHeld("c", 3, 60, 5), failed("d", 4)]);
    expect(line).toBe("4 takes. No clean tempo yet: it needs 8 bars in a row at the pass mark, your best is 7.");
  });

  it("a 16-bar pass mark: the need is 16, never 8", () => {
    expect(playedNoCleanLine(en(), 2, 0, 16, 60)).toBe("2 takes. No clean tempo yet: it needs 16 bars in a row at the pass mark.");
  });

  it("every Take below the pass mark: no 'your best is 0'", () => {
    expect(bestHeldRunOf([failed("a", 1), failed("b", 2)])).toBe(0);
    expect(progressLine([failed("a", 1), failed("b", 2)])).toBe("2 takes. No clean tempo yet: it needs 8 bars in a row at the pass mark.");
  });

  it("a Take the app graded below the pass mark counts 0, whatever the scorer's stretch says", () => {
    const below = take("a", 1, 60, { verdict: "belowBar", measures: { pass: pass(6) } }, { passed: false });
    expect(bestHeldRunOf([below])).toBe(0);
  });

  it("zero graded Takes: unknown, never a measured 0", () => {
    const takes = [ungraded("a", 1), ungraded("b", 2)];
    expect(bestHeldRunOf(takes)).toBeNull();
    expect(playedNoCleanLine(en(), 2, bestHeldRunOf(takes), 8, 60)).toBe("2 takes. No clean tempo yet: it needs 8 bars in a row at the pass mark.");
  });

  it("an older Take that passed with no held stretch stored: the best is unknown, left out", () => {
    const old = take("old", 1, 55, { verdict: "passed" }, { bars: 6 });
    expect(bestHeldRunOf([old, passedHeld("b", 2, 60, 7)])).toBeNull();
    expect(progressLine([old, passedHeld("b", 2, 60, 7)])).toBe("2 takes. No clean tempo yet: it needs 8 bars in a row at the pass mark.");
  });

  it("an older Take that did not pass needs no stored number: it held nothing", () => {
    const old = take("old", 1, 55, { verdict: "belowBar" }, { passed: false });
    expect(bestHeldRunOf([old, passedHeld("b", 2, 60, 4)])).toBe(4);
  });

  it("Takes played ungraded or marked not fair are left out, as the clean tempo leaves them out", () => {
    const unfair = take("u", 1, 60, { verdict: "passed", newClean: false, fair: "no", measures: { pass: pass(7) } });
    expect(bestHeldRunOf([unfair, passedHeld("b", 2, 60, 5), ungraded("c", 3)])).toBe(5);
  });

  it("the store's window full: an older Take may have held longer, so the best is left out", () => {
    const mine = [passedHeld("a", 1, 60, 7)];
    expect(bestRunShownOf(mine, mine)).toBe(7);
    const full = Array.from({ length: TAKES_TO_READ }, (_u, i) => passedHeld(`x${i}`, i, 60, 7));
    expect(bestRunShownOf(full, mine)).toBeNull();
  });

  it("a run at or past the need with no clean tempo shown says the need alone", () => {
    expect(playedNoCleanLine(en(), 3, 9, 8, 60)).toBe("3 takes. No clean tempo yet: it needs 8 bars in a row at the pass mark.");
  });

  it("a clean tempo stored: the clean line, unchanged", () => {
    const clean = take("a", 1, 60, { verdict: "passed", newClean: true, measures: { pass: pass(9, true) } });
    const s = groupsFrom([clean], [PATH])[0].exercises[0];
    expect(s.clean.map((p) => p.bpm)).toEqual([60]);
    expect(en()("session.paths.playedClean", { count: 1, bpm: 60 })).toBe("1 take. Clean tempo 60 BPM.");
  });
});
