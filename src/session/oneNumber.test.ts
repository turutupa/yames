/**
 * One Take, one number on every screen that prints it (the end-to-end run of
 * 2026-11-22, findings 2, 3 and 6; finding 4 is in `coach/takeNote.test.ts`).
 *
 * Each case feeds one Take's facts to every place that prints the number and
 * compares what they print: the result's big number, the coach's note, the
 * fact line, the ready screen's "Last Take", the recap, Today's line (the
 * stored headline it reads) and Progress.
 */
import { describe, expect, it } from "vitest";
import type { ScorerPassResult } from "../ipc";
import type { Exercise } from "../paths/format";
import { factLine, takeNote } from "../coach/takeNote";
import { lastTakeLead } from "../containers/session/SessionCoach";
import { recapNumber } from "../containers/session/SessionView";
import { barStrip, decidingCheck, displayValue, shownValue, takeLine } from "./coachWords";
import { gradeTake } from "./grade";
import { evennessOf } from "./progress";
import type { TakeFacts } from "./progress";
import type { TakeOutcome } from "./runner";
import type { TakeMeasures } from "./takeMeasures";
import { ALT, take as row } from "./testKit";

const BASE = ALT.steps.flatMap((s) => s.exercises)[0];
/** One note a click's marks: even 85% and every note over eight bars, two extras or fewer in four. */
const EXERCISE: Exercise = {
  ...BASE,
  bars: 4,
  passBars: [
    { metric: "timingEvenness", min: 0.85, overBars: 8 },
    { metric: "notesHeard", min: 0.95, overBars: 8 },
    { metric: "extraNotes", max: 2, overBars: 8 },
  ],
};
const BPM = 60;

type Take = {
  verdict: "passed" | "failed";
  /** The scorer's figures over the window it judged. */
  even: number;
  extrasPerFour: number;
  /** The whole Take's figures. */
  extras: number;
  pooledEven: number;
  heldBars: number;
  /** Bars (from 0) with two notes due, too few to read evenness from alone. */
  thinBars?: number[];
};

function outcomeOf(t: Take): TakeOutcome {
  const pass: ScorerPassResult = {
    verdict: t.verdict,
    windowBars: 8,
    finishedBars: 10,
    heldBars: t.heldBars,
    ...(t.heldBars > 0 ? { heldFromBar: 0 } : {}),
    countsForCleanTempo: t.verdict === "passed" && t.heldBars >= 8,
    windowFromBar: 0,
    checks: [
      { metric: "timingEvenness", min: 0.85, overBars: 8, measured: t.even, held: t.even >= 0.85 },
      { metric: "notesHeard", min: 0.95, overBars: 8, measured: 1, held: true },
      { metric: "extraNotes", max: 2, overBars: 8, measured: t.extrasPerFour, held: t.extrasPerFour <= 2 },
    ],
    notAssessed: [],
  };
  const thin = new Set(t.thinBars ?? []);
  const perBar = Array.from({ length: 10 }, (_u, bar) =>
    thin.has(bar) ? { due: 2, heard: 2, evenness: null } : { due: 4, heard: 4, evenness: 0.95 },
  );
  const expected = perBar.reduce((n, b) => n + b.due, 0);
  const measures: TakeMeasures = {
    expected,
    heard: expected,
    extras: t.extras,
    evenness: t.pooledEven,
    accent: null,
    noteIdentity: null,
    barsPlayed: 10,
    barEvenness: null,
    perBar,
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

/** The row `useSessionRun` keeps for the Take: its measures and its headline. */
function storedRow(outcome: TakeOutcome) {
  const head = outcome.grade.headline;
  const facts: TakeFacts = {
    measures: outcome.measures,
    verdict: outcome.grade.verdict,
    ...(head ? { headlineMetric: head.metric, headlineValue: head.value } : {}),
  };
  return row(EXERCISE.id, { bpm: BPM, caught: true, facts });
}

/** A `t` that shows which key and values were asked for. */
const t = ((key: string, values?: Record<string, unknown>) => `${key}${values ? JSON.stringify(values) : ""}`) as never;

describe("extra notes: one count on the result, the note, the fact line and the ready screen (finding 2)", () => {
  // practice-day 07: the scorer's window had none, the Take one, in bar 9.
  const passed = outcomeOf({ verdict: "passed", even: 0.95, extrasPerFour: 0, extras: 1, pooledEven: 0.95, heldBars: 10 });
  // looks-languages 10: ten extras over ten bars, four per four bars.
  const failed = outcomeOf({ verdict: "failed", even: 0.95, extrasPerFour: 4, extras: 10, pooledEven: 0.95, heldBars: 0 });

  // The scorer judged bars 1 to 8 of 10: the big number is those bars' count,
  // named; the fact line the whole Take's, labelled (e2e finding 28). One
  // count per stretch on every line.
  it.each([
    ["a pass with one extra note", passed, 0, 1],
    ["a miss on extra notes", failed, 8, 10],
  ])("%s", (_name, outcome, inWindow, whole) => {
    const check = decidingCheck(outcome.grade);
    expect(check?.metric).toBe("extraNotes");
    // The result's big number.
    expect(shownValue(check!, outcome.measures)).toBe(inWindow);
    // The fact line.
    const facts = factLine(outcome, EXERCISE);
    expect(facts.find((f) => f.kind === "extras")?.line).toEqual({ key: "session.note.fact.extrasWhole", values: { count: whole } });
    // The recap.
    expect(recapNumber([outcome]).value).toBe(inWindow);
    expect(recapNumber([outcome]).bars).toEqual({ from: 1, to: 8 });
  });

  it("the note counts the same extra notes, in a plural form, and says they are the whole Take's", () => {
    const line = takeLine(passed.grade, passed.measures, BPM);
    expect(line.key).toBe("session.coach.passedExtrasWhole");
    expect(line.values.count).toBe(1);
  });

  it("the ready screen's Last Take quotes the same count, with the plain word the line places itself", () => {
    const said = lastTakeLead(t, failed)!;
    expect(said).toContain('"value":8');
    expect(said).toContain("session.note.ready.lastCountBars");
    // Not the counted word: in Japanese, Korean and Chinese it starts with a
    // counter and the line puts the word before the number (e2fa review, item 1).
    expect(said).not.toContain("extrasCount");
  });

  it("a pass never leads with a count over the mark for the Take's length (e2fa review, item 3)", () => {
    // Eight extras, all in the two bars the verdict did not judge.
    const slack = outcomeOf({ verdict: "passed", even: 0.95, extrasPerFour: 0, extras: 8, pooledEven: 0.95, heldBars: 8 });
    expect(decidingCheck(slack.grade, slack.measures)?.metric).not.toBe("extraNotes");
    expect(recapNumber([slack]).metric).not.toBe("extras");
    // One extra over ten bars is within it, and still the closest call.
    expect(decidingCheck(passed.grade, passed.measures)?.metric).toBe("extraNotes");
  });

  it("a stored rate per four bars is never shown as the count it moved from", () => {
    const withBefore = { ...failed, previousValue: 3 };
    expect(recapNumber([withBefore]).before).toBeNull();
  });
});

describe("the held stretch and the strip under it (finding 3)", () => {
  it("a bar too thin to judge alone inside the held stretch is drawn held, so the label agrees", () => {
    const outcome = outcomeOf({ verdict: "passed", even: 0.95, extrasPerFour: 0, extras: 0, pooledEven: 0.95, heldBars: 10, thinBars: [3, 7] });
    const strip = barStrip(EXERCISE, outcome.measures)!;
    expect(strip.cells.filter((c) => c.state === "thin")).toEqual([]);
    const note = takeNote(outcome, null, [], EXERCISE);
    expect(note.strip?.label).toEqual({ key: "session.note.strip.held", values: { count: 10 } });
    expect(note.lead.values.bars).toBe(10);
  });

  it("outside the held stretch it stays too thin to judge", () => {
    const outcome = outcomeOf({ verdict: "passed", even: 0.95, extrasPerFour: 0, extras: 0, pooledEven: 0.95, heldBars: 8, thinBars: [9] });
    const strip = barStrip(EXERCISE, outcome.measures)!;
    expect(strip.cells[9].state).toBe("thin");
  });
});

describe("evenness: one number on the result, the recap, Today and Progress (finding 6)", () => {
  // practice-day 13 / 15: the judged window 79%, the whole Take pooled 77%.
  const outcome = outcomeOf({ verdict: "failed", even: 0.79, extrasPerFour: 0, extras: 0, pooledEven: 0.77, heldBars: 0 });

  it("every screen says 79%", () => {
    const result = displayValue(decidingCheck(outcome.grade)!);
    expect(result).toBe(79);
    expect(recapNumber([outcome]).value).toBe(result);
    const stored = storedRow(outcome);
    // Today's line reads the stored headline.
    expect(Math.round((stored.facts as TakeFacts).headlineValue! * 100)).toBe(result);
    // Progress.
    expect(Math.round(evennessOf(stored)! * 100)).toBe(result);
  });

  it("the recap colours it as met only when it met the pass mark", () => {
    expect(recapNumber([outcome]).met).toBe(false);
    const good = outcomeOf({ verdict: "passed", even: 0.9, extrasPerFour: 0, extras: 0, pooledEven: 0.9, heldBars: 10 });
    expect(recapNumber([good]).met).toBe(true);
  });

  it("an older row without the scorer's checks still reads its pooled evenness", () => {
    const old = row(EXERCISE.id, { caught: true, facts: { measures: { evenness: 0.81 } } });
    expect(evennessOf(old)).toBe(0.81);
    expect(evennessOf(row(EXERCISE.id, { caught: false, facts: { measures: { evenness: 0.81 } } }))).toBeNull();
  });
});
