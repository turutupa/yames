/**
 * w3-attempt: a Take counts when it is played to the end; anything stopped is
 * a practice try (design §1, v2 §4-6). The stepper under the ladder (§3), the
 * caption under it (v2 §7) and the pedal while a Take runs (v2 §2).
 */
import { describe, expect, it } from "vitest";
import type { TakeGrade } from "./grade";
import type { ExerciseRole, PlanStep, SessionPlan } from "./planner";
import {
  EYES_EVERY,
  IDLE,
  REVIEW_TAKES,
  TRIES_BEFORE_SLOWER,
  bigAction,
  currentStep,
  eyesOffer,
  leanOfDeviations,
  loopOffer,
  nextTakeBpm,
  pedalActionFor,
  runReducer,
  tempoCaption,
  tempoNudges,
  tempoStep,
  tryLine,
} from "./runner";
import type { RunEvent, RunState, TakeOutcome } from "./runner";
import { ALT, NOW, onLadder } from "./testKit";

const EX = ALT.steps[0].exercises[0];
/** The same Exercise on a ladder from 80, passing at 100: 60-75 are learning tempos. */
const EIGHTY = onLadder([80, 90, 100, 110], 100);

function run(state: RunState, ...events: RunEvent[]): RunState {
  return events.reduce(runReducer, state);
}

function exerciseStep(role: ExerciseRole, bpm: number, id = "s1"): PlanStep {
  return {
    kind: "exercise",
    id,
    role,
    pathId: ALT.id,
    stepId: ALT.steps[0].id,
    exerciseId: EX.id,
    title: EX.title,
    bpm,
    minutes: 5,
    variantSeed: null,
    why: { code: "chosen", values: {} },
  };
}

function at(role: ExerciseRole, bpm = 80, more: PlanStep[] = []): RunState {
  const plan: SessionPlan = { minutes: 10, mood: "returning", daysAway: null, steps: [exerciseStep(role, bpm), ...more] };
  return run(IDLE, { type: "start", plan, now: NOW });
}

const start: RunEvent = { type: "takeStarted", now: NOW };
const stopAt = (bars: number, totalBars = 10, heardPct: number | null = 0.83): RunEvent => ({
  type: "takeAbandoned",
  bars,
  totalBars,
  heardPct,
  lean: null,
  now: NOW,
});

function outcome(verdict: TakeGrade["verdict"], bpm = 80, stepId = "s1"): TakeOutcome {
  return {
    stepId,
    exerciseId: EX.id,
    title: EX.title,
    bpm,
    takeNumber: 1,
    measures: {
      expected: 16,
      heard: 16,
      extras: 0,
      evenness: 0.9,
      accent: null,
      noteIdentity: null,
      barsPlayed: 8,
      barEvenness: null,
      caught: true,
    },
    grade: { verdict, checks: [], headline: null, unmeasured: [], cleanBpm: null, passesExercise: false },
    previousValue: null,
    cleanBefore: null,
  };
}

function whole(state: RunState, verdict: TakeGrade["verdict"]): RunState {
  return run(state, start, { type: "takeStopped", now: NOW }, { type: "takeResult", outcome: outcome(verdict, state.bpm), now: NOW });
}

describe("a practice try: stopped before the end, nothing counted", () => {
  it("back to the ready screen, with no Take, no outcome, the step not done", () => {
    const s = run(at("focus", 80, [exerciseStep("next", 80, "s2")]), start, stopAt(3));
    expect(s.phase).toBe("ready");
    expect(s.takes).toBe(0);
    expect(s.outcomes).toEqual([]);
    expect(s.lastTry).toEqual({ bar: 3, of: 10, heardPct: 0.83, lean: null, bpm: 80 });
    expect(s.tries).toBe(1);
    // Left now, it is skipped, never done: a try played nothing out.
    const on = run(s, { type: "next", now: NOW });
    expect(on.done).toEqual([]);
    expect(on.skipped).toEqual(["s1"]);
  });

  it("only from `playing`: a stray drop elsewhere changes nothing", () => {
    const ready = at("focus");
    expect(run(ready, stopAt(3))).toBe(ready);
    const listening = run(ready, start, { type: "takeStopped", now: NOW });
    expect(run(listening, stopAt(3))).toBe(listening);
  });

  it("stopped in the count-in or bar 1: no line; the count-in is not even a try", () => {
    const inCountIn = run(at("focus"), start, stopAt(0));
    expect(inCountIn).toMatchObject({ phase: "ready", lastTry: null, tries: 0 });
    expect(tryLine(inCountIn, EX)).toBeNull();
    const inBarOne = run(at("focus"), start, stopAt(1));
    expect(inBarOne).toMatchObject({ phase: "ready", lastTry: null, tries: 1 });
    expect(tryLine(inBarOne, EX)).toBeNull();
  });

  it("the line says where it stopped, and goes when the next Take starts", () => {
    const s = run(at("focus"), start, { ...stopAt(3), lean: "early" } as RunEvent);
    expect(tryLine(s, EX)).toEqual({ kind: "try", bar: 3, of: 10, heardPct: 0.83, lean: "early" });
    const again = run(s, start);
    expect(again.lastTry).toBeNull();
    expect(tryLine(again, EX)).toBeNull();
  });

  it("a review's two Takes are untouched by tries", () => {
    let s = at("review");
    for (let i = 0; i < 5; i += 1) s = run(s, start, stopAt(4));
    expect(s.takes).toBe(0);
    s = whole(s, "belowBar");
    // One whole Take of the two: the review still offers the second.
    expect(REVIEW_TAKES).toBe(2);
    expect(bigAction(s, EX)).toEqual({ kind: "again", bpm: 80 });
  });

  it("a Test out is not ended by a try", () => {
    const s = run(at("test", 100, [exerciseStep("test", 100, "s2")]), start, stopAt(5));
    expect(s.phase).toBe("ready");
    expect(currentStep(s)?.id).toBe("s1");
    expect(bigAction(s, EX)).toEqual({ kind: "playTake", bpm: 100 });
  });

  it("the eyes Take still comes every fifth whole Take, tries not counted", () => {
    let s = at("focus");
    for (let i = 0; i < EYES_EVERY - 2; i += 1) {
      s = run(s, start, stopAt(4));
      s = whole(s, "belowBar");
      s = run(s, { type: "again", now: NOW });
    }
    s = run(s, start, stopAt(4));
    s = whole(s, "belowBar");
    // Four whole Takes and five tries: the next is the fifth Take.
    expect(s.takes).toBe(EYES_EVERY - 1);
    expect(eyesOffer(s, true)).toBe(true);
  });

  it("a whole Take ends the run of tries; another tempo starts it again", () => {
    let s = run(at("focus"), start, stopAt(3), start, stopAt(4));
    expect(s.tries).toBe(2);
    s = whole(s, "belowBar");
    expect(s.tries).toBe(0);
    s = run(s, { type: "again", now: NOW }, start, stopAt(3));
    expect(s.tries).toBe(1);
    s = run(s, { type: "slower", exercise: EX, now: NOW });
    expect(s.tries).toBe(0);
  });

  it("three tries stopped at one tempo: the line offers the tempo below", () => {
    let s = at("focus");
    for (let i = 0; i < TRIES_BEFORE_SLOWER - 1; i += 1) s = run(s, start, stopAt(3));
    expect(tryLine(s, EX)?.kind).toBe("try");
    s = run(s, start, stopAt(3));
    expect(tryLine(s, EX)).toEqual({ kind: "suggestSlower", bpm: 80, to: 70, tries: 3 });
    // On an 80 ladder the first rung has the learning tempo under it.
    const first = run(at("focus", 80), start, stopAt(3), start, stopAt(3), start, stopAt(3));
    expect(tryLine(first, EIGHTY)).toEqual({ kind: "suggestSlower", bpm: 80, to: 75, tries: 3 });
  });

  it("no slower tempo to offer: the plain line", () => {
    let s = at("focus", 40);
    for (let i = 0; i < 3; i += 1) s = run(s, start, stopAt(3));
    expect(tryLine(s, EX)?.kind).toBe("try");
  });

  it("restart from a running Take: dropped, and straight into the next Take", () => {
    const s = run(at("focus"), start, stopAt(6), start);
    expect(s).toMatchObject({ phase: "playing", takes: 0, outcomes: [], lastTry: null, tries: 1 });
  });

  it("leaning: the live dots' mean past 15 ms, over 6 notes or more", () => {
    expect(leanOfDeviations([-20, -25, -18, -30, -16, -22])).toBe("early");
    expect(leanOfDeviations([20, 25, 18, 30, 16, 22])).toBe("late");
    expect(leanOfDeviations([20, -25, 18, -30, 16, -22])).toBeNull();
    expect(leanOfDeviations([-40, -40, -40])).toBeNull();
  });
});

describe("the stepper under the ladder", () => {
  it("an ordinary step goes under the first rung, 5 at a time", () => {
    let s = at("focus", 80);
    expect(tempoNudges(s, EIGHTY)).toMatchObject({ slower: true, slowerWhy: null });
    s = run(s, { type: "slower", exercise: EIGHTY, now: NOW });
    expect(s.bpm).toBe(75);
    s = run(s, { type: "faster", exercise: EIGHTY, now: NOW });
    expect(s.bpm).toBe(80);
  });

  it.each(["review", "benchmark", "placement", "edge"] as const)("a %s keeps to the rungs", (role) => {
    const s = at(role, 80);
    expect(tempoNudges(s, EIGHTY)).toMatchObject({ slower: false, slowerWhy: "floor" });
    expect(run(s, { type: "slower", exercise: EIGHTY, now: NOW }).bpm).toBe(80);
    expect(tempoStep(s, EIGHTY, "slower")).toBe(80);
  });

  it("a Test out is locked, as before", () => {
    const s = at("test", 100);
    expect(tempoNudges(s, EIGHTY)).toMatchObject({ slower: false, faster: false, slowerWhy: "locked" });
  });

  it("never while a Take runs", () => {
    const s = run(at("focus", 80), start);
    expect(tempoNudges(s, EIGHTY)).toMatchObject({ slower: false, faster: false });
    expect(run(s, { type: "slower", exercise: EIGHTY, now: NOW }).bpm).toBe(80);
  });

  it("a pass at a learning tempo proposes 10 up, capped at the first rung", () => {
    expect(bigAction(whole(at("focus", 60), "passed"), EIGHTY)).toEqual({ kind: "again", bpm: 70, up: true });
    expect(bigAction(whole(at("focus", 75), "passed"), EIGHTY)).toEqual({ kind: "again", bpm: 80, up: true });
    // Find my edge too.
    expect(bigAction(whole(at("edge", 60), "passed"), EIGHTY)).toEqual({ kind: "again", bpm: 70, up: true });
    // On the ladder, a rung as before.
    expect(bigAction(whole(at("focus", 80), "passed"), EIGHTY)).toEqual({ kind: "again", bpm: 90, up: true });
  });

  it("a loop is never faster than the Take it comes from under the ladder", () => {
    const s = whole(at("focus", 60), "belowBar");
    const last = s.outcomes[0];
    const withSpot = { ...s, outcomes: [{ ...last, spot: { patternBars: [2], repeat: 1 as const, onceMoreHere: false } }] };
    const offer = loopOffer(withSpot, EIGHTY);
    expect(offer?.loop.bpm).toBe(60);
    // On the ladder: two rungs under, as before.
    const onLadder = whole(at("focus", 100), "belowBar");
    const spotted = { ...onLadder, outcomes: [{ ...onLadder.outcomes[0], spot: withSpot.outcomes[0].spot }] };
    expect(loopOffer(spotted, EIGHTY)?.loop.bpm).toBe(80);
  });
});

describe("the caption under the stepper", () => {
  it("learning, below the pass tempo, at it", () => {
    expect(tempoCaption(at("focus", 60), EIGHTY, null, null)).toEqual({ kind: "learning", passAt: 100, remembered: null });
    expect(tempoCaption(at("focus", 90), EIGHTY, 80, null)).toEqual({ kind: "below", passAt: 100, clean: 80, remembered: null });
    expect(tempoCaption(at("focus", 100), EIGHTY, 100, null)).toEqual({ kind: "passTempo", clean: 100, remembered: null });
  });

  it("a remembered tempo is said while the step is still at it", () => {
    const s = at("focus", 60);
    expect(tempoCaption(s, EIGHTY, null, 60)).toMatchObject({ kind: "learning", remembered: 60 });
    const moved = run(s, { type: "faster", exercise: EIGHTY, now: NOW });
    expect(tempoCaption(moved, EIGHTY, null, 60)).toMatchObject({ kind: "learning", remembered: null });
  });

  it("nothing without an Exercise or a pass tempo", () => {
    expect(tempoCaption(IDLE, EIGHTY, null, null)).toBeNull();
    expect(tempoCaption(at("focus", 60), onLadder([80, 90], null), null, null)).toBeNull();
  });
});

describe("the pedal", () => {
  it("while a Take runs: tap restarts, hold stops", () => {
    const s = run(at("focus"), start);
    expect(pedalActionFor(s, "tap")).toBe("restart");
    expect(pedalActionFor(s, "hold")).toBe("stop");
    expect(pedalActionFor(s, "double")).toBe("none");
  });

  it("anywhere else as before: tap the accented action, double slower, hold again from the top", () => {
    for (const s of [at("focus"), whole(at("focus"), "belowBar")]) {
      expect(pedalActionFor(s, "tap")).toBe("goKey");
      expect(pedalActionFor(s, "double")).toBe("slower");
      expect(pedalActionFor(s, "hold")).toBe("restart");
    }
  });
});

describe("the stepper shows the next Take's tempo (nextTakeBpm)", () => {
  /** A ladder of 80, 90, 95, passing at 95. */
  const LADDER = onLadder([80, 90, 95], 95);

  it("a pass at 80: the stepper shows 90; − goes to ready at 80, + to 95", () => {
    const s = whole(at("focus", 80), "passed");
    expect(nextTakeBpm(s, LADDER)).toBe(90);
    expect(tempoNudges(s, LADDER)).toMatchObject({ slower: true, faster: true });
    expect(run(s, { type: "slower", exercise: LADDER, now: NOW })).toMatchObject({ phase: "ready", bpm: 80 });
    expect(run(s, { type: "faster", exercise: LADDER, now: NOW })).toMatchObject({ phase: "ready", bpm: 95 });
    expect(tempoCaption(s, LADDER, 80, null)).toMatchObject({ kind: "below", passAt: 95 });
  });

  it("below the bar: the stepper shows the Take's tempo, and slower steps from it as before", () => {
    const s = whole(at("focus", 90), "belowBar");
    expect(nextTakeBpm(s, LADDER)).toBe(90);
    expect(run(s, { type: "slower", exercise: LADDER, now: NOW })).toMatchObject({ phase: "ready", bpm: 80 });
  });

  it("under the ladder: a pass at 60 shows 70, and − goes to 65", () => {
    const s = whole(at("focus", 60), "passed");
    expect(nextTakeBpm(s, LADDER)).toBe(70);
    expect(run(s, { type: "slower", exercise: LADDER, now: NOW })).toMatchObject({ phase: "ready", bpm: 65 });
    expect(tempoCaption(s, LADDER, null, null)).toMatchObject({ kind: "learning" });
  });

  it("anywhere but a result: the step's tempo", () => {
    expect(nextTakeBpm(at("focus", 80), LADDER)).toBe(80);
    expect(nextTakeBpm(run(at("focus", 80), start), LADDER)).toBe(80);
  });
});
