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
import { lastTakeLead } from "../containers/session/SessionCoach";
import { decidedKick, gradedBeforeInSession, recapBarsLine, recapNumber } from "../containers/session/SessionView";
import enSession from "../locales/en/session.json";
import { checkBars, decidingCheck, displayValue, judgedBars, numberWindow, shownValue, shownWindow, takeLine, wholeTakeValue } from "./coachWords";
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

/**
 * Ten bars whose counts agree with the Take's (second review, item 6): the
 * notes due add up to `expected`, and the missed ones fall in the first bars,
 * at most three a bar, which then slipped (the placement: bars 1 and 2).
 */
function perBarOf(expected: number, heard: number): TakeMeasures["perBar"] {
  const due = Array.from({ length: 10 }, (_u, i) => Math.floor(expected / 10) + (i < expected % 10 ? 1 : 0));
  let missing = expected - heard;
  return due.map((d) => {
    const miss = Math.min(missing, 3, d);
    missing -= miss;
    return { due: d, heard: d - miss, evenness: miss > 0 ? 0.6 : 0.95 };
  });
}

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
    perBar: perBarOf(s.expected, s.heard),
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
    // A pass under the pass tempo reads as a clean tempo, not as the Exercise passed (w3-attempt v3, item 1).
    expect(kick).toContain('session.result.decidedClean{"bpm":60}');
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
    // It leads with the extra notes of bars 1 to 4, the window the pass mark
    // judged, named; the facts then say they are the whole Take's (finding 28).
    expect(decidingCheck(CLEAN.grade, CLEAN.measures)?.metric).toBe("extraNotes");
    expect(decidedKick(CLEAN, t)).toContain('session.result.judgedBars{"from":1,"to":4}');
    expect(facts.find((f) => f.kind === "heard")?.line.key).toBe("session.note.fact.heardWhole");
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

  it("a miss on extra notes: the big number is the bars' own count, and the words over it name them (finding 28)", () => {
    const miss = outcomeOf({ verdict: "failed", windowFrom: 4, even: 0.9, heardRate: 1, extrasPerFour: 3, heard: 36, expected: 36, extras: 4, heldBars: 0 });
    const check = decidingCheck(miss.grade, miss.measures)!;
    expect(check.metric).toBe("extraNotes");
    expect(shownValue(check, miss.measures)).toBe(3);
    expect(decidedKick(miss, t)).toBe('session.result.decidedMiss · session.result.judgedBars{"from":5,"to":8}');
  });

  it("the fixture's bars agree with its counts: the placement's slipped bars are 1 and 2", () => {
    const bars = PLACEMENT.measures.perBar!;
    expect(bars.reduce((n, b) => n + b.due, 0)).toBe(36);
    expect(bars.reduce((n, b) => n + b.heard, 0)).toBe(30);
    expect(bars.flatMap((b, i) => (b.heard < b.due ? [i + 1] : []))).toEqual([1, 2]);
  });

  it("extra notes as the big number are the window's count, named as a rate's window is (finding 28)", () => {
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
    // The window's count is the big number, and the words over it name the window.
    expect(shownValue(decidingCheck(extras.grade, extras.measures)!, extras.measures)).toBe(3);
    expect(decidedKick(extras, t)).toBe('session.result.decidedMiss · session.result.judgedBars{"from":5,"to":8}');
    expect(decidedKick(CLEAN, t)).toBe('session.result.decidedClean{"bpm":60} · session.result.barChipCount{"bar":2} · session.result.judgedBars{"from":1,"to":4}');
  });
});

describe("second review, item 2: the window's number names its bars away from the result screen too", () => {
  /** A miss on notes heard in bars 1 to 4 (15 of 16), the whole Take 35 of 36: it meets the mark. */
  const heardMiss = () =>
    outcomeOf({ verdict: "failed", windowFrom: 0, even: 0.9, heardRate: 15 / 16, extrasPerFour: 0, heard: 35, expected: 36, extras: 0, heldBars: 0 });

  it("the ready line names the bars of the number it quotes", () => {
    const miss = heardMiss();
    expect(miss.grade.verdict).toBe("belowBar");
    expect(lastTakeLead(t, miss)).toBe('session.note.ready.lastValueBars{"value":94,"metric":"session.metric.heard","from":1,"to":4}');
    // A window that is the whole Take: the plain line, as before.
    const whole = outcomeOf({ verdict: "failed", windowFrom: 0, windowBars: 10, even: 0.9, heardRate: 0.9, extrasPerFour: 0, heard: 36, expected: 40, extras: 0, heldBars: 0 });
    expect(lastTakeLead(t, whole)).toContain("session.note.ready.lastValue{");
  });

  it("the recap names the bars of its number; the placement's 100% says bars 3 to 6", () => {
    expect(recapNumber([PLACEMENT]).bars).toEqual({ from: 3, to: 6 });
    expect(recapNumber([PLACEMENT]).value).toBe(100);
    expect(recapNumber([WHOLE]).bars).toBeNull();
    // Extra notes print the window's count, with its bars (finding 28).
    expect(recapNumber([CLEAN]).percent).toBe(false);
    expect(recapNumber([CLEAN]).value).toBe(0);
    expect(recapNumber([CLEAN]).bars).toEqual({ from: 1, to: 4 });
  });

  it("the recap's bars line names the number it is about, and nothing of the earlier one (e2e 2026-11-22, item 2)", () => {
    // "100 → 81% even / Measured on bars 1 to 4" read as true of both numbers.
    const r = recapNumber([PLACEMENT]);
    expect(r.bars).not.toBeNull();
    const line = recapBarsLine(t, r.value!, r.percent, r.bars!);
    expect(line).toBe('session.recap.judgedBars{"value":"100%","from":3,"to":6}');
    const en = (enSession as unknown as { session: { recap: Record<string, string> } }).session.recap.judgedBars;
    expect(en.replace("{{value}}", "81%").replace("{{from}}", "1").replace("{{to}}", "4")).toBe(
      "81%: measured on bars 1 to 4",
    );
  });

  it("an extra-notes count measured on a stretch (finding 28) gets the one line, the count with no percent sign", () => {
    const r = recapNumber([CLEAN]);
    expect(recapBarsLine(t, r.value!, r.percent, r.bars!)).toBe('session.recap.judgedBars{"value":"0","from":1,"to":4}');
  });

  it("the line names no Take: the number is the last graded one's, not the step's last when that was not caught (review of e2fg, MEDIUM 2)", () => {
    const notCaught = { ...PLACEMENT, grade: { ...PLACEMENT.grade, verdict: "notCaught" as const } };
    const r = recapNumber([PLACEMENT, notCaught]);
    // The number is still the placement's, from bars 3 to 6, though the last Take was not caught.
    expect(r.value).toBe(100);
    expect(r.bars).toEqual({ from: 3, to: 6 });
    // So no locale's line may call it "the last Take": English says only what was measured.
    const en = (enSession as unknown as { session: { recap: Record<string, string> } }).session.recap.judgedBars;
    expect(en).not.toMatch(/take/i);
  });

  it("the lead of a miss on notes heard names the bars, never the whole Take's count that meets the mark (item 3)", () => {
    const miss = heardMiss();
    const line = takeLine(miss.grade, miss.measures, BPM);
    expect(line.key).toBe("session.coach.below.heardBars");
    expect(line.values).toMatchObject({ value: 94, from: 1, to: 4 });
  });
});

describe("third read: M1, M2, M3", () => {
  it("M1: a pass led by extra notes on a stretch still prints the whole Take's right notes", () => {
    const notes = { status: "measured" as const, right: 35, wrong: 4, octave: 1, unpitched: 0 };
    const pass = { ...CLEAN.measures.pass!, notes };
    const outcome = { ...CLEAN, measures: { ...CLEAN.measures, noteIdentity: 1, pass } };
    expect(shownWindow(outcome.grade, outcome.measures)).toEqual({ from: 1, to: 4 });
    const right = factLine(outcome, EXERCISE).find((f) => f.kind === "rightNotes")!;
    expect(right.line).toEqual({ key: "session.note.fact.rightNotesWhole", values: { value: 88, base: 40 } });
  });

  it("M2: evenness held to the end names the last bars of the window, as pass.rs reads it", () => {
    const pass = (windowBars: number, finishedBars: number) =>
      ({
        ...PLACEMENT.measures.pass!,
        windowFromBar: 0,
        windowBars,
        finishedBars,
        checks: [{ metric: "evennessHold", min: 0.85, overBars: 4, measured: 0.7, held: false }],
      }) as ScorerPassResult;
    expect(checkBars("evennessHold", { pass: pass(16, 20) })).toEqual({ from: 13, to: 16 });
    // A window that is the whole Take: the hold is still its last four bars.
    expect(checkBars("evennessHold", { pass: pass(16, 16) })).toEqual({ from: 13, to: 16 });
    expect(checkBars("timingEvenness", { pass: pass(16, 20) })).toEqual({ from: 1, to: 16 });
    expect(numberWindow({ metric: "evennessHold" }, { pass: pass(16, 20) })).toEqual({ from: 13, to: 16 });
  });

  it("M3: a miss on right notes measured on a stretch names it in the lead", () => {
    const base = outcomeOf({ verdict: "failed", windowFrom: 2, even: 0.9, heardRate: 1, extrasPerFour: 0, heard: 36, expected: 36, extras: 0, heldBars: 0 });
    const grade = { ...base.grade, verdict: "belowBar" as const, checks: [{ metric: "noteIdentity", value: 0.75, min: 0.9, met: false }] };
    const line = takeLine(grade, base.measures, BPM);
    expect(line.key).toBe("session.coach.below.notesBars");
    expect(line.values).toMatchObject({ value: 75, from: 3, to: 6 });
  });
});

/**
 * Every line of one Take that prints a count of extra notes, as the screens
 * print them: which count, and which stretch it names (null: the whole Take,
 * unlabelled; "whole": labelled as the whole Take's).
 */
function extrasLines(o: TakeOutcome) {
  const check = decidingCheck(o.grade, o.measures)!;
  const fact = factLine(o, EXERCISE).find((f) => f.kind === "extras")!;
  const note = takeLine(o.grade, o.measures, BPM);
  return {
    big: check.metric === "extraNotes" ? { count: shownValue(check, o.measures), bars: shownWindow(o.grade, o.measures) } : null,
    kick: decidedKick(o, t),
    fact: { key: fact.line.key, count: fact.line.values.count ?? 0 },
    note,
    recap: recapNumber([o]),
    ready: lastTakeLead(t, o),
  };
}

describe("finding 28: extra notes as the big number are the judged window's count, named; the whole Take's is the fact line's", () => {
  /** looks-languages 18 / 14: 26 of 26 heard, 10 extras in ten bars, 4 of them in bars 1 to 4, the window the verdict judged. */
  const ITALIAN = outcomeOf({ verdict: "failed", windowFrom: 0, even: 0.9, heardRate: 1, extrasPerFour: 4, heard: 26, expected: 26, extras: 10, heldBars: 0 });

  it("a miss decided by extra notes: 4 in bars 1 to 4 on the big number, the words over it and the note; 10 in the whole Take on the fact line", () => {
    const l = extrasLines(ITALIAN);
    expect(l.big).toEqual({ count: 4, bars: { from: 1, to: 4 } });
    expect(l.kick).toBe('session.result.decidedMiss · session.result.judgedBars{"from":1,"to":4}');
    expect(l.fact).toEqual({ key: "session.note.fact.extrasWhole", count: 10 });
    expect(l.note).toEqual({ key: "session.coach.below.extrasBars", values: expect.objectContaining({ count: 4, from: 1, to: 4 }) });
    expect(l.recap).toMatchObject({ metric: "extras", value: 4, bars: { from: 1, to: 4 } });
    expect(l.ready).toBe('session.note.ready.lastCountBars{"value":4,"metric":"session.metric.extras","from":1,"to":4}');
  });

  it("a pass with extra notes in the whole Take and none in the window: 0 in bars 1 to 4, the Take's 1 labelled as the whole Take's", () => {
    const l = extrasLines(CLEAN);
    expect(l.big).toEqual({ count: 0, bars: { from: 1, to: 4 } });
    expect(l.kick).toContain('session.result.judgedBars{"from":1,"to":4}');
    expect(l.fact).toEqual({ key: "session.note.fact.extrasWhole", count: 1 });
    expect(l.note.key).toBe("session.coach.passedExtrasWhole");
    expect(l.note.values.count).toBe(1);
    expect(l.recap).toMatchObject({ value: 0, bars: { from: 1, to: 4 } });
  });

  it("a miss decided by something else, extra notes present: no count of them but the fact line's, labelled", () => {
    const miss = outcomeOf({ verdict: "failed", windowFrom: 4, even: 0.81, heardRate: 1, extrasPerFour: 1, heard: 36, expected: 36, extras: 4, heldBars: 0 });
    const l = extrasLines(miss);
    expect(l.big).toBeNull();
    expect(l.kick).toBe('session.result.decidedMiss · session.result.judgedBars{"from":5,"to":8}');
    expect(l.fact).toEqual({ key: "session.note.fact.extrasWhole", count: 4 });
    expect(l.note.key).toBe("session.coach.below.even");
    expect(l.recap.metric).toBe("even");
  });

  it("a window that is the whole Take: one number, the Take's, on every line, and no 'whole Take' label", () => {
    const whole = outcomeOf({ verdict: "failed", windowFrom: 0, windowBars: 10, even: 0.9, heardRate: 1, extrasPerFour: 4, heard: 26, expected: 26, extras: 10, heldBars: 0 });
    const l = extrasLines(whole);
    expect(l.big).toEqual({ count: 10, bars: null });
    expect(l.kick).toBe("session.result.decidedMiss");
    expect(l.fact).toEqual({ key: "session.note.fact.extras", count: 10 });
    expect(l.note).toEqual({ key: "session.coach.below.extras", values: expect.objectContaining({ extras: 10 }) });
    expect(l.recap).toMatchObject({ value: 10, bars: null });
    expect(l.ready).toBe('session.note.ready.lastCount{"value":10,"metric":"session.metric.extras"}');
  });
});

describe("second review, item 4: 'Before this Session' follows whether the arrow's start is from before it", () => {
  const step = (stepId: string, verdict: "passed" | "failed", exerciseId = EXERCISE.id) => ({
    ...outcomeOf({ verdict, windowFrom: 0, even: 0.9, heardRate: 1, extrasPerFour: 0, heard: 36, expected: 36, extras: 0, heldBars: verdict === "passed" ? 8 : 0 }),
    stepId,
    exerciseId,
  });

  it("a LATER step on the same Exercise (Find my edge from here) leaves the first step's label", () => {
    const first = step("block-1", "passed");
    const edge = step("edge-1", "failed");
    expect(gradedBeforeInSession([first, edge], first)).toBe(false);
    // The edge step's own recap starts from the first step's Take: no label there.
    expect(gradedBeforeInSession([first, edge], edge)).toBe(true);
  });

  it("an earlier Take not graded, or on another Exercise, does not hide it", () => {
    const notCaught = { ...step("warm-1", "failed"), grade: { ...step("warm-1", "failed").grade, verdict: "notCaught" as const } };
    const other = step("block-0", "passed", "other-exercise");
    const first = step("block-1", "passed");
    expect(gradedBeforeInSession([notCaught, other, first], first)).toBe(false);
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

describe("w3-attempt v3 item 1: a pass under the pass tempo does not read like passing the Exercise", () => {
  it("the Exercise passed: Passed · exercise done", () => {
    const done = { ...CLEAN, grade: { ...CLEAN.grade, passesExercise: true } };
    expect(decidedKick(done, t).startsWith("session.result.decidedDone")).toBe(true);
  });
  it("a clean Take under the pass tempo: Clean at 60 BPM", () => {
    expect(decidedKick(CLEAN, t).startsWith('session.result.decidedClean{"bpm":60}')).toBe(true);
  });
});
