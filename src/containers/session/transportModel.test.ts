/**
 * The transport cluster's states (w3-attempt, fw-shots/w3-attempt/mocks/SPEC.md
 * "Per state", design v3): words, accent, test ids, the stepper's lock and the
 * caption, as data. The cluster draws this and decides nothing.
 */
import { describe, expect, it } from "vitest";
import type { Exercise } from "../../paths/format";
import type { BigAction, RunState, TempoCaption, TryLine } from "../../session/runner";
import type { PlanStep } from "../../session/planner";
import { captionText, loopTransport, takeTransport, timedTransport, type TransportInput } from "./transportModel";

const t = (key: string, options?: Record<string, unknown>) => (options ? `${key}${JSON.stringify(options)}` : key);
const title = (step: PlanStep) => (step as { title?: string }).title ?? "step";

const EXERCISE = {
  id: "four-fingers",
  title: "Four fingers, one string",
  tempo: {
    passAtBpm: 100,
    rungs: [
      { bpm: 80, grading: "graded" },
      { bpm: 90, grading: "graded" },
      { bpm: 100, grading: "graded" },
    ],
  },
} as unknown as Exercise;

const STEP = { id: "s1", kind: "exercise", role: "focus", title: "Four fingers, one string" } as unknown as PlanStep;
const NEXT = { id: "s2", kind: "exercise", role: "next", title: "Spider walk, two strings" } as unknown as PlanStep;

function runOf(over: Partial<RunState>): RunState {
  return {
    phase: "ready",
    bpm: 80,
    stepIndex: 0,
    plan: { steps: [STEP, NEXT] },
    outcomes: [],
    lastTry: null,
    tries: 0,
    ungraded: null,
    ...over,
  } as unknown as RunState;
}

function input(over: Partial<TransportInput> = {}): TransportInput {
  const run = over.run ?? runOf({});
  return {
    run,
    big: { kind: "playTake", bpm: run.bpm } as BigAction,
    exercise: EXERCISE,
    bars: 10,
    tryLine: null,
    tempoCaption: { kind: "below", passAt: 100, clean: null, remembered: null },
    nudges: { slower: true, faster: true, slowerWhy: null, fasterWhy: null },
    nextTakeBpm: run.bpm,
    suggested: null,
    start: { label: "x", busy: false, needsInput: false, ask: false },
    canStart: true,
    keys: { next: "N", restart: "R", space: "Space" },
    ...over,
  };
}

describe("an exercise Take's cluster", () => {
  it("ready: Start take, accented, Next (skip) in the second slot, the counts line", () => {
    const m = takeTransport(t, input(), title);
    expect(m.state).toBe("ready");
    expect(m.playLabel).toBe("session.transport.play.start");
    expect(m.playTestId).toBe("session-big");
    expect(m.playTone).toBe("accent");
    expect(m.second).toBe("next");
    expect(m.secondTitle).toBe("Spider walk, two strings");
    expect(m.secondTestId).toBe("session-skip");
    expect(m.secondDoes).toBe("next");
    expect(m.noteText).toBe('session.transport.note.counts{"count":10}');
  });

  it("playing: Stop in the play slot, Restart beside it, the stepper locked (aria-disabled, not gone)", () => {
    const run = runOf({ phase: "playing" });
    const m = takeTransport(t, input({ run, big: { kind: "endTake" }, nudges: { slower: false, faster: false, slowerWhy: null, fasterWhy: null } }), title);
    expect(m.state).toBe("playing");
    expect(m.playLabel).toBe("session.transport.play.stop");
    expect(m.playTestId).toBe("session-big");
    expect(m.second).toBe("restart");
    expect(m.secondTestId).toBe("session-restart");
    expect(m.secondDoes).toBe("restart");
    expect(m.tempoLocked).toBe(true);
    expect(m.slowerOn).toBe(false);
    expect(m.fasterOn).toBe(false);
    expect(m.bpm).toBe(80);
  });

  it("a stopped Take is a practice try: the ready screen, Go again, the quiet line, no result", () => {
    const run = runOf({ phase: "ready", lastTry: { bar: 3, of: 10, heardPct: 0.83, lean: "early", bpm: 80 } } as Partial<RunState>);
    const line: TryLine = { kind: "try", bar: 3, of: 10, heardPct: 0.83, lean: "early" };
    const m = takeTransport(t, input({ run, tryLine: line }), title);
    expect(m.state).toBe("try");
    expect(m.playLabel).toBe("session.transport.play.goAgain");
    expect(m.playTestId).toBe("session-big");
    expect(m.noteLead).toBe("session.transport.note.tryLead");
    expect(m.noteText).toBe('session.transport.note.try_early{"n":3,"of":10,"pct":83}');
    // The same slots as before the Take: Next beside it, the tempo live.
    expect(m.second).toBe("next");
    expect(m.slowerOn).toBe(true);
  });

  it("three tries at one tempo: the line offers the slower tempo as a link that only moves the stepper", () => {
    const run = runOf({ phase: "ready", tries: 3 } as Partial<RunState>);
    const line: TryLine = { kind: "suggestSlower", bpm: 80, to: 75, tries: 3 };
    const m = takeTransport(t, input({ run, tryLine: line }), title);
    expect(m.state).toBe("tries");
    expect(m.noteLead).toBe('session.transport.note.threeTries{"bpm":80}');
    expect(m.noteLink).toBe('session.transport.note.trySlower{"bpm":75}');
    expect(m.noteLinkDoes).toBe("slower");
    expect(m.noteLinkTestId).toBe("session-try-slower");
  });

  it("scoring: the play slot disabled, the second slot empty, the stepper locked", () => {
    const run = runOf({ phase: "listening" });
    const m = takeTransport(t, input({ run, big: { kind: "none" } }), title);
    expect(m.state).toBe("scoring");
    expect(m.playDisabled).toBe(true);
    expect(m.playLabel).toBe("session.transport.play.scoring");
    expect(m.second).toBe("empty");
    expect(m.tempoLocked).toBe(true);
  });

  it("a result below the bar: Go again accented (session-big), a tonal Next (session-move-on)", () => {
    const run = runOf({ phase: "result" });
    const m = takeTransport(t, input({ run, big: { kind: "again", bpm: 80 } }), title);
    expect(m.state).toBe("result");
    expect(m.playTestId).toBe("session-big");
    expect(m.playTone).toBe("accent");
    expect(m.playLabel).toBe("session.transport.play.goAgain");
    expect(m.secondTestId).toBe("session-move-on");
    expect(m.secondAccent).toBe(false);
    expect(m.secondDoes).toBe("next");
  });

  it("the exercise passed: Next accented is what Space does (session-big), Go again tonal (session-again, R)", () => {
    const run = runOf({ phase: "result", bpm: 100 });
    const m = takeTransport(t, input({ run, big: { kind: "next", step: NEXT } }), title);
    expect(m.state).toBe("passed");
    expect(m.secondTestId).toBe("session-big");
    expect(m.secondAccent).toBe(true);
    expect(m.secondDoes).toBe("go");
    expect(m.playTestId).toBe("session-again");
    expect(m.playTone).toBe("tonal");
    expect(m.playDoes).toBe("restart");
    expect(m.playKey).toBe("R");
  });

  it("the ask: the graded answer is the play slot, Just play beside it, the ask line as the note", () => {
    const m = takeTransport(t, input({ start: { label: "x", busy: false, needsInput: false, ask: true } }), title);
    expect(m.state).toBe("ask");
    expect(m.playLabel).toBe("session.transport.play.startGraded");
    expect(m.playDoes).toBe("graded");
    expect(m.justPlay).toBe("session.ask.justPlay");
    expect(m.askLine).toBe("session.ask.line");
    expect(m.noteText).toBe("");
  });
});

describe("the caption under the stepper", () => {
  const at = (cap: TempoCaption, over: Partial<TransportInput> = {}, locked = false) =>
    captionText(t, input({ tempoCaption: cap, ...over }), locked);

  it("at the first rung: − goes on below it, and says so", () => {
    expect(at({ kind: "below", passAt: 100, clean: null, remembered: null })).toBe('session.transport.caption.firstRung{"pass":100}');
  });

  it("while a Take runs or is scored the − part is dropped (− is locked)", () => {
    expect(at({ kind: "below", passAt: 100, clean: null, remembered: null }, {}, true)).toBe('session.transport.caption.below{"pass":100}');
  });

  it("at the floor: the slowest tempo, from the runner's `floor`", () => {
    const run = runOf({ bpm: 40 });
    expect(
      at({ kind: "learning", passAt: 100, remembered: null }, { run, nextTakeBpm: 40, nudges: { slower: false, faster: true, slowerWhy: "floor", fasterWhy: null } }),
    ).toBe('session.transport.caption.floor{"pass":100}');
  });

  it("under the ladder: a learning tempo", () => {
    const run = runOf({ bpm: 60 });
    expect(at({ kind: "learning", passAt: 100, remembered: null }, { run, nextTakeBpm: 60 })).toBe(
      'session.transport.caption.learning{"pass":100}',
    );
  });

  it("a remembered tempo says so", () => {
    const run = runOf({ bpm: 60 });
    expect(at({ kind: "learning", passAt: 100, remembered: 60 }, { run, nextTakeBpm: 60 })).toBe(
      'session.transport.caption.remembered{"bpm":60,"pass":100}',
    );
  });

  it("on the ladder past the first rung, with a clean tempo; at the pass tempo", () => {
    const run = runOf({ bpm: 90 });
    expect(at({ kind: "below", passAt: 100, clean: 80, remembered: null }, { run, nextTakeBpm: 90 })).toBe(
      'session.transport.caption.belowClean{"pass":100,"clean":80}',
    );
    expect(at({ kind: "passTempo", clean: 100, remembered: null })).toBe('session.transport.caption.passTempoClean{"clean":100}');
  });

  it("after a pass the stepper shows the suggestion, and offers to stay", () => {
    const run = runOf({ phase: "result" });
    const m = takeTransport(
      t,
      input({ run, big: { kind: "again", bpm: 90, up: true }, nextTakeBpm: 90, suggested: { from: 80, to: 90 } }),
      title,
    );
    expect(m.bpm).toBe(90);
    expect(m.caption).toBe('session.transport.caption.suggested{"bpm":90}');
    expect(m.stayLabel).toBe('session.transport.caption.stay{"bpm":80}');
  });
});

describe("timed steps and loops", () => {
  const warmUp = { id: "w", kind: "metronome", why: { code: "warmUp" }, title: "Warm-up" } as unknown as PlanStep;
  const keys = { next: "N", restart: "R", space: "Space" };
  const of = (over: Partial<RunState>) =>
    timedTransport(t, { run: runOf({ plan: { steps: [warmUp, STEP] }, ...over } as Partial<RunState>), big: { kind: "startTimed", step: warmUp }, keys, timed: { bpm: 55, slower: true, faster: true } }, warmUp, "Start warm-up", title);

  it("ready: Start warm-up in the play slot (session-big), Next (session-skip)", () => {
    const m = of({ phase: "timedReady" });
    expect(m.playTestId).toBe("session-big");
    expect(m.playLabel).toBe("Start warm-up");
    expect(m.secondTestId).toBe("session-skip");
    expect(m.caption).toBe("session.transport.caption.timed");
  });

  it("running: Pause (session-pause), Restart (session-restart), the Next link on the note line", () => {
    const m = of({ phase: "timed", paused: false, ended: false } as Partial<RunState>);
    expect(m.playTestId).toBe("session-pause");
    expect(m.secondTestId).toBe("session-restart");
    expect(m.noteLinkTestId).toBe("session-next-link");
  });

  it("paused: Resume (session-resume)", () => {
    expect(of({ phase: "timed", paused: true, ended: false } as Partial<RunState>).playTestId).toBe("session-resume");
  });

  it("played out: Next accented (session-big), Go again tonal (session-again)", () => {
    const m = of({ phase: "timed", paused: false, ended: true } as Partial<RunState>);
    expect(m.secondTestId).toBe("session-big");
    expect(m.secondAccent).toBe(true);
    expect(m.playTestId).toBe("session-again");
    expect(m.playTone).toBe("tonal");
  });

  it("a loop: Stop the loop, its stepper live, nothing in the second slot", () => {
    const m = loopTransport(t, { keys }, 60, false);
    expect(m.playTestId).toBe("session-big");
    expect(m.playLabel).toBe("session.loop.stop");
    expect(m.second).toBe("empty");
    expect(m.slowerOn && m.fasterOn).toBe(true);
    expect(m.tempoLocked).toBe(false);
  });
});

describe("final panel: the caption cannot read as the pass mark's tempo", () => {
  it("names the Exercise, with a one-line phone form", () => {
    const m = takeTransport(t, input(), title);
    expect(m.caption).toBe('session.transport.caption.firstRung{"pass":100}');
    expect(m.captionShort).toBe('session.transport.caption.short.passes{"pass":100}');
    const run = runOf({ bpm: 60 });
    const learning = takeTransport(t, input({ run, nextTakeBpm: 60, tempoCaption: { kind: "learning", passAt: 100, remembered: null } }), title);
    expect(learning.captionShort).toBe('session.transport.caption.short.learning{"pass":100}');
  });
});
