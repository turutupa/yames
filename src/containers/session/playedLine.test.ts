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
import { bestHeldRunOf, type TakeFacts } from "../../session/progress";
import { groupsFrom } from "./ProgressView";
import { playedNoCleanLine } from "./playedLine";

const PATH = ALT;
const EX = PATH.steps[0].exercises[0];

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

/** What Progress prints under the Exercise, in English. */
function progressLine(takes: PathTakeRow[]): string {
  const s = groupsFrom([...takes].sort((a, b) => b.startedAt - a.startedAt), [PATH])[0].exercises[0];
  expect(s.clean).toEqual([]);
  return playedNoCleanLine(i18n.getFixedT("en"), s.takes, s.bestRun);
}

beforeAll(async () => {
  await i18n.changeLanguage("en");
});

describe("finding 25: the no-clean-tempo line says what it needs and how far the player is", () => {
  it("the number it needs is the rule's own constant", () => {
    expect(CLEAN_TEMPO_MIN_BARS).toBe(8);
  });

  it("one Take passed at 60 whose best run is 7", () => {
    expect(progressLine([passedHeld("a", 1, 60, 7)])).toBe(
      "1 take. No clean tempo yet: it needs 8 bars in a row held, your best is 7.",
    );
  });

  it("the best over several Takes at any tempo, Take count plural", () => {
    const line = progressLine([passedHeld("a", 1, 50, 6), passedHeld("b", 2, 60, 7), passedHeld("c", 3, 60, 5), failed("d", 4)]);
    expect(line).toBe("4 takes. No clean tempo yet: it needs 8 bars in a row held, your best is 7.");
  });

  it("every Take below the pass mark: no 'your best is 0'", () => {
    expect(bestHeldRunOf([failed("a", 1), failed("b", 2)])).toBe(0);
    expect(progressLine([failed("a", 1), failed("b", 2)])).toBe("2 takes. No clean tempo yet: it needs 8 bars in a row held.");
  });

  it("zero graded Takes: unknown, never a measured 0", () => {
    expect(bestHeldRunOf([ungraded("a", 1), ungraded("b", 2)])).toBeNull();
    expect(playedNoCleanLine(i18n.getFixedT("en"), 2, bestHeldRunOf([ungraded("a", 1), ungraded("b", 2)]))).toBe(
      "2 takes. No clean tempo yet: it needs 8 bars in a row held.",
    );
  });

  it("an older Take that passed with no held stretch stored: the best is unknown, left out", () => {
    const old = take("old", 1, 55, { verdict: "passed" }, { bars: 6 });
    expect(bestHeldRunOf([old, passedHeld("b", 2, 60, 7)])).toBeNull();
    expect(progressLine([old, passedHeld("b", 2, 60, 7)])).toBe("2 takes. No clean tempo yet: it needs 8 bars in a row held.");
  });

  it("an older Take that did not pass needs no stored number: it held nothing", () => {
    const old = take("old", 1, 55, { verdict: "belowBar" }, { passed: false });
    expect(bestHeldRunOf([old, passedHeld("b", 2, 60, 4)])).toBe(4);
  });

  it("Takes played ungraded or marked not fair are left out, as the clean tempo leaves them out", () => {
    const unfair = take("u", 1, 60, { verdict: "passed", newClean: false, fair: "no", measures: { pass: pass(7) } });
    expect(bestHeldRunOf([unfair, passedHeld("b", 2, 60, 5), ungraded("c", 3)])).toBe(5);
  });

  it("a run at or past the need with no clean tempo shown says the need alone", () => {
    expect(playedNoCleanLine(i18n.getFixedT("en"), 3, 9)).toBe("3 takes. No clean tempo yet: it needs 8 bars in a row held.");
  });

  it("a clean tempo stored: the clean line, unchanged", () => {
    const clean = take("a", 1, 60, { verdict: "passed", newClean: true, measures: { pass: pass(9, true) } });
    const s = groupsFrom([clean], [PATH])[0].exercises[0];
    expect(s.clean.map((p) => p.bpm)).toEqual([60]);
    expect(i18n.getFixedT("en")("session.paths.playedClean", { count: 1, bpm: 60 })).toBe("1 take. Clean tempo 60 BPM.");
  });
});
