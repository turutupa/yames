/**
 * One Take, one set of numbers on every line of its result (the end-to-end
 * re-run of 2026-11-22, findings 19 and 20; finding 4 is in
 * `coach/takeNote.test.ts`).
 *
 * Finding 19, `reports-after/practice-day/01-yesterday-placement.png`: a
 * placement Take shown as "Passed · Needs 95% / 100% of the notes heard" over
 * "✓ 30 of 36 notes heard · ✓ 6 extra notes". The grader's verdict is
 * `score/pass.rs`'s: a Take passes when a window of `windowBars` bars holds
 * every mark, and its checks are that window's (here bars 3 to 6), while the
 * fact line counts the whole Take. The verdict is the grader's and stays; the
 * screen names the window its rate comes from, says the fact line is the
 * whole Take's, and ticks a fact only where its own count meets its mark.
 */
import { describe, expect, it } from "vitest";
import type { ScorerPassResult } from "../ipc";
import type { Exercise } from "../paths/format";
import { factLine } from "../coach/takeNote";
import { decidedKick, recapNumber } from "../containers/session/SessionView";
import { decidingCheck, displayValue, judgedBars, shownValue, shownWindow, wholeTakeValue } from "./coachWords";
import { gradeTake } from "./grade";
import { evennessOf } from "./progress";
import type { TakeFacts } from "./progress";
import type { TakeOutcome } from "./runner";
import type { TakeMeasures } from "./takeMeasures";
import { ALT, take as row } from "./testKit";

const BASE = ALT.steps.flatMap((s) => s.exercises)[0];
/** One note a click, as the pack writes it: every mark over four bars. */
const EXERCISE: Exercise = {
  ...BASE,
  bars: 4,
  passBars: [
    { metric: "timingEvenness", min: 0.85, overBars: 4 },
    { metric: "notesHeard", min: 0.95, overBars: 4 },
    { metric: "extraNotes", max: 2, overBars: 4 },
  ],
};
const BPM = 60;

type Shape = {
  verdict: "passed" | "failed";
  /** The scorer's window, from 0, and its checks' figures. */
  windowFrom: number;
  windowBars?: number;
  even: number;
  heardRate: number;
  extrasPerFour: number;
  /** The whole Take. */
  heard: number;
  expected: number;
  extras: number;
  heldBars: number;
  heldFrom?: number;
};

function outcomeOf(s: Shape): TakeOutcome {
  const windowBars = s.windowBars ?? 4;
  const pass: ScorerPassResult = {
    verdict: s.verdict,
    windowBars,
    finishedBars: 10,
    heldBars: s.heldBars,
    ...(s.heldBars > 0 ? { heldFromBar: s.heldFrom ?? s.windowFrom } : {}),
    countsForCleanTempo: s.verdict === "passed" && s.heldBars >= 8,
    windowFromBar: s.windowFrom,
    checks: [
      { metric: "timingEvenness", min: 0.85, overBars: 4, measured: s.even, held: s.even >= 0.85 },
      { metric: "notesHeard", min: 0.95, overBars: 4, measured: s.heardRate, held: s.heardRate >= 0.95 },
      { metric: "extraNotes", max: 2, overBars: 4, measured: s.extrasPerFour, held: s.extrasPerFour <= 2 },
    ],
    notAssessed: [],
  };
  const measures: TakeMeasures = {
    expected: s.expected,
    heard: s.heard,
    extras: s.extras,
    evenness: s.even,
    accent: null,
    noteIdentity: null,
    barsPlayed: 10,
    barEvenness: null,
    perBar: Array.from({ length: 10 }, () => ({ due: 4, heard: 4, evenness: 0.95 })),
    caught: true,
    pass,
  };
  return {
    stepId: "block-1",
    exerciseId: EXERCISE.id,
    title: EXERCISE.title,
    bpm: BPM,
    takeNumber: 1,
    measures,
    grade: gradeTake(EXERCISE, BPM, measures),
    previousValue: null,
    cleanBefore: null,
    takeId: "now",
  };
}

/** A `t` that shows which key and values were asked for. */
const t = ((key: string, values?: Record<string, unknown>) => `${key}${values ? JSON.stringify(values) : ""}`) as never;

/** practice-day 01: bars 1 and 2 slipped, bars 3 to 10 held; the window bars 3 to 6 had every note and no extras. */
const PLACEMENT = outcomeOf({
  verdict: "passed",
  windowFrom: 2,
  even: 0.994,
  heardRate: 1,
  extrasPerFour: 0,
  heard: 30,
  expected: 36,
  extras: 6,
  heldBars: 8,
});

describe("finding 19: the placement result, one Take, one set of numbers", () => {
  it("the verdict is the grader's and stays a pass", () => {
    expect(PLACEMENT.grade.verdict).toBe("passed");
  });

  it("the big number is the window's, and the words over it name that window", () => {
    const check = decidingCheck(PLACEMENT.grade, PLACEMENT.measures)!;
    expect(check.metric).toBe("notesHeard");
    expect(shownValue(check, PLACEMENT.measures)).toBe(100);
    expect(judgedBars(PLACEMENT.measures)).toEqual({ from: 3, to: 6 });
    expect(shownWindow(PLACEMENT.grade, PLACEMENT.measures)).toEqual({ from: 3, to: 6 });
    const kick = decidedKick(PLACEMENT, t);
    expect(kick).toContain("session.result.decidedPass");
    expect(kick).toContain('session.result.judgedBars{"from":3,"to":6}');
  });

  it("the fact line says it counts the whole Take, and ticks only what that count meets", () => {
    const facts = factLine(PLACEMENT, EXERCISE);
    const heard = facts.find((f) => f.kind === "heard")!;
    const extras = facts.find((f) => f.kind === "extras")!;
    expect(heard.line).toEqual({ key: "session.note.fact.heardWhole", values: { heard: 30, expected: 36 } });
    // Bars 3 to 6 had none: the six are the whole Take's, and the line says so (e2fd review, item 2).
    expect(extras.line).toEqual({ key: "session.note.fact.extrasWhole", values: { count: 6 } });
    // 30 of 36 is 83%, under 95%; six extras in ten bars is 2.4 in four, over two.
    expect(wholeTakeValue("notesHeard", PLACEMENT.measures)).toBeLessThan(0.95);
    expect(wholeTakeValue("extraNotes", PLACEMENT.measures)).toBeGreaterThan(2);
    expect(heard.mark).not.toBe("check");
    expect(extras.mark).not.toBe("check");
    // Nor a cross: the grader passed the Take; a cross is the verdict's.
    expect(heard.mark).toBe("none");
    expect(extras.mark).toBe("none");
  });

  it("every tick on the line is a count that meets its own mark", () => {
    for (const outcome of [PLACEMENT, CLEAN, WHOLE]) {
      for (const fact of factLine(outcome, EXERCISE)) {
        if (fact.mark !== "check") continue;
        const metric = fact.kind === "heard" ? "notesHeard" : "extraNotes";
        const bar = EXERCISE.passBars.find((b) => b.metric === metric)!;
        const own = wholeTakeValue(metric, outcome.measures)!;
        expect(bar.min === undefined || own >= bar.min, `${fact.kind}`).toBe(true);
        expect(bar.max === undefined || own <= bar.max, `${fact.kind}`).toBe(true);
      }
    }
  });

  it("the right-notes fact is the whole Take's share over the whole Take's base, marked by its own figure (second review, item 1)", () => {
    // Bars 3 to 6 had 16 of 16 right notes (the scorer's 100%); the whole
    // Take 35 of 40 pitched (88%), under a 90% mark.
    const exercise: Exercise = { ...EXERCISE, passBars: [...EXERCISE.passBars, { metric: "noteIdentity", min: 0.9, overBars: 4 }] };
    const pass: ScorerPassResult = {
      ...PLACEMENT.measures.pass!,
      checks: [...PLACEMENT.measures.pass!.checks, { metric: "noteIdentity", min: 0.9, overBars: 4, measured: 1, held: true }],
      notes: { status: "measured", right: 35, wrong: 4, octave: 1, unpitched: 0 },
    };
    const measures: TakeMeasures = { ...PLACEMENT.measures, noteIdentity: 1, pass };
    const outcome = { ...PLACEMENT, measures, grade: gradeTake(exercise, BPM, measures) };
    expect(outcome.grade.verdict).toBe("passed");
    const right = factLine(outcome, exercise).find((f) => f.kind === "rightNotes")!;
    expect(right.line).toEqual({ key: "session.note.fact.rightNotesWhole", values: { value: 88, base: 40 } });
    // 88% is under 90% on a pass: no tick, and no cross (the verdict's).
    expect(right.mark).toBe("none");
    // Without a named window the line is the scorer's figure, as before.
    const plain = { ...WHOLE, measures: { ...WHOLE.measures, noteIdentity: 0.95, pass: { ...WHOLE.measures.pass!, notes: pass.notes } } };
    const plainRight = factLine(plain, EXERCISE).find((f) => f.kind === "rightNotes")!;
    expect(plainRight.line).toEqual({ key: "session.note.fact.rightNotes", values: { value: 95, base: 40 } });
  });
});

/** An Exercise's ordinary good Take: every note, one extra, the window bars 1 to 4. */
const CLEAN = outcomeOf({
  verdict: "passed",
  windowFrom: 0,
  even: 0.9,
  heardRate: 1,
  extrasPerFour: 0,
  heard: 36,
  expected: 36,
  extras: 1,
  heldBars: 10,
});

/** A Take as long as the window: the checks are the whole Take's. */
const WHOLE = outcomeOf({
  verdict: "passed",
  windowFrom: 0,
  windowBars: 10,
  even: 0.9,
  heardRate: 1,
  extrasPerFour: 0,
  heard: 36,
  expected: 36,
  extras: 0,
  heldBars: 10,
});

describe("finding 19: the Exercise's result follows the same rule", () => {
  it("a whole Take that meets its marks is ticked as before", () => {
    const facts = factLine(CLEAN, EXERCISE);
    expect(facts.find((f) => f.kind === "heard")?.mark).toBe("check");
    expect(facts.find((f) => f.kind === "extras")?.mark).toBe("check");
    // It leads with the Take's own count of extra notes: no window, and the plain fact.
    expect(decidingCheck(CLEAN.grade, CLEAN.measures)?.metric).toBe("extraNotes");
    expect(decidedKick(CLEAN, t)).not.toContain("judgedBars");
    expect(facts.find((f) => f.kind === "heard")?.line.key).toBe("session.note.fact.heard");
  });

  it("a window that is the whole Take names nothing and keeps the plain fact", () => {
    expect(judgedBars(WHOLE.measures)).toBeNull();
    expect(decidedKick(WHOLE, t)).not.toContain("judgedBars");
    expect(factLine(WHOLE, EXERCISE).find((f) => f.kind === "heard")?.line.key).toBe("session.note.fact.heard");
  });

  it("a miss names the window of its number, and the check it failed on stays a cross", () => {
    const miss = outcomeOf({
      verdict: "failed",
      windowFrom: 4,
      even: 0.81,
      heardRate: 1,
      extrasPerFour: 3,
      heard: 36,
      expected: 36,
      extras: 4,
      heldBars: 0,
    });
    const check = decidingCheck(miss.grade, miss.measures)!;
    expect(check.metric).toBe("timingEvenness");
    expect(decidedKick(miss, t)).toBe('session.result.decidedMiss · session.result.judgedBars{"from":5,"to":8}');
    // Four extras in ten bars is 1.6 in four, under the mark, while the window's
    // three failed the Take: the two disagree, so the whole Take's line carries
    // no mark, neither a tick nor a cross (e2fd review, item 1).
    const facts = factLine(miss, EXERCISE);
    expect(facts.find((f) => f.kind === "extras")?.mark).toBe("none");
    expect(facts.find((f) => f.kind === "extras")?.line.key).toBe("session.note.fact.extrasWhole");
    // The evenness check failed and the heard count meets: a tick for heard.
    expect(facts.find((f) => f.kind === "heard")?.mark).toBe("check");
  });

  it("a whole-Take count that misses its mark on a failed check is a cross", () => {
    const miss = outcomeOf({ verdict: "failed", windowFrom: 4, even: 0.9, heardRate: 0.8, extrasPerFour: 0, heard: 28, expected: 36, extras: 0, heldBars: 0 });
    expect(factLine(miss, EXERCISE).find((f) => f.kind === "heard")?.mark).toBe("cross");
  });

  it("a miss on extra notes names the bars and how many fell in them, beside the Take's count", () => {
    const miss = outcomeOf({ verdict: "failed", windowFrom: 4, even: 0.9, heardRate: 1, extrasPerFour: 3, heard: 36, expected: 36, extras: 4, heldBars: 0 });
    const check = decidingCheck(miss.grade, miss.measures)!;
    expect(check.metric).toBe("extraNotes");
    expect(shownValue(check, miss.measures)).toBe(4);
    expect(decidedKick(miss, t)).toBe('session.result.decidedMiss · session.result.judgedExtras{"from":5,"to":8,"count":3}');
  });

  it("extra notes print the Take's own count: no window named", () => {
    const extras = outcomeOf({
      verdict: "failed",
      windowFrom: 4,
      even: 0.9,
      heardRate: 1,
      extrasPerFour: 3,
      heard: 36,
      expected: 36,
      extras: 9,
      heldBars: 0,
    });
    expect(decidingCheck(extras.grade, extras.measures)?.metric).toBe("extraNotes");
    // The Take's count is the big number; the bars are named only with their own count.
    expect(decidedKick(extras, t)).not.toContain("judgedBars");
    expect(decidedKick(extras, t)).toContain('"count":3');
    expect(decidedKick(CLEAN, t)).toBe("session.result.decidedPass · session.result.barChipCount{\"bar\":2}");
  });
});

describe("finding 20: one rounding of evenness on every screen", () => {
  /** A stored Take's row, as `useSessionRun` keeps it. */
  function stored(value: number) {
    const facts: TakeFacts = {
      verdict: "passed",
      headlineMetric: "timingEvenness",
      headlineValue: value,
      measures: { evenness: value } as never,
    };
    return row(EXERCISE.id, { bpm: BPM, caught: true, facts });
  }

  it.each([0.994, 0.996, 0.805, 0.815])("%s prints the same whole percent on the result, the recap, Today and Progress", (value) => {
    const expected = Math.round(value * 100);
    // The result's "last time" and the recap's "before" both quote a stored headline.
    expect(displayValue({ metric: "timingEvenness", value })).toBe(expected);
    const failed = outcomeOf({ verdict: "failed", windowFrom: 0, even: 0.81, heardRate: 1, extrasPerFour: 0, heard: 36, expected: 36, extras: 0, heldBars: 0 });
    expect(recapNumber([{ ...failed, previousValue: value }]).before).toBe(expected);
    // Today's line rounds the stored headline (todayLine.ts), Progress reads evennessOf.
    const take = stored(value);
    expect(Math.round((take.facts as TakeFacts).headlineValue! * 100)).toBe(expected);
    expect(Math.round(evennessOf(take)! * 100)).toBe(expected);
  });

  it("the recap's before is the number from before this Session, the result's last time the Take before: two pairs", () => {
    // practice-day: before the Session 0.994 (99), Take 2 0.996 (100), Take 3 0.81.
    const first = { ...CLEAN, previousValue: 0.994, grade: { ...CLEAN.grade, headline: CLEAN.grade.checks[0] } };
    const last = outcomeOf({ verdict: "failed", windowFrom: 0, even: 0.81, heardRate: 1, extrasPerFour: 0, heard: 36, expected: 36, extras: 0, heldBars: 0 });
    const third = { ...last, previousValue: 0.996 };
    // The recap quotes the first Take's before (99); the result of the third its last time (100).
    expect(recapNumber([first, third]).before).toBe(99);
    expect(displayValue({ metric: "timingEvenness", value: third.previousValue })).toBe(100);
  });
});
