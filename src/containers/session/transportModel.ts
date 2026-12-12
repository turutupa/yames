/**
 * What the transport cluster shows in each state of the runner (w3-attempt,
 * fw-shots/w3-attempt/mocks/SPEC.md "Per state"), as plain data: words,
 * which slot is accented, which test id each control carries. The cluster
 * (`TransportCluster`) draws it; it decides nothing.
 *
 * Kept apart from the component so every state can be checked without a DOM,
 * and so the cluster's props are primitives a `memo` can compare: nothing in
 * here changes while a Take or a loop runs, beat after beat.
 */
import type { BigAction, RunState, TempoCaption, TryLine } from "../../session/runner";
import { currentStep, learnsBelowLadder } from "../../session/runner";
import { firstRung } from "../../session/ladder";
import type { Exercise } from "../../paths/format";
import type { PlanStep } from "../../session/planner";

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type T = (key: string, options?: any) => string;

export type TransportState =
  | "ready"
  | "ask"
  | "playing"
  | "try"
  | "tries"
  | "scoring"
  | "result"
  | "passed"
  | "timedReady"
  | "timedRunning"
  | "timedPaused"
  | "timedEnded"
  | "loop";

export type PlayIcon = "play" | "stop" | "pause" | "busy" | "none";

/** Everything the cluster draws, as primitives (see `TransportCluster`). */
export type TransportModel = {
  state: TransportState;
  /** The second slot: Next (with the step's title), Restart, or nothing (it keeps its space). */
  second: "next" | "restart" | "empty";
  secondTitle: string;
  secondTip: string;
  secondAccent: boolean;
  secondTestId: string;
  secondKey: string;
  /** What the second slot does: `next` skips / moves on, `go` is the big action, `restart` from the top. */
  secondDoes: "next" | "go" | "restart";
  bpm: number;
  slowerOn: boolean;
  fasterOn: boolean;
  /** − / + faded but focusable: a Take is running or being scored. */
  tempoLocked: boolean;
  slowerTip: string;
  fasterTip: string;
  playLabel: string;
  /** A second, smaller word on the play slot ("graded" on a phone's ask). */
  playIcon: PlayIcon;
  playTone: "accent" | "tonal";
  playDisabled: boolean;
  playBusy: boolean;
  playTestId: string;
  playKey: string;
  /** What the play slot does: the big action, Restart, Pause / Resume, or the ask's graded answer. */
  playDoes: "go" | "restart" | "pause" | "graded";
  /** `data-input` on the play slot while the input is off or starting (the harness and specs read it). */
  playInput: "" | "off" | "starting";
  /** The quiet line over the cluster: a bold lead, the rest, and a link-style button after it. */
  noteLead: string;
  noteText: string;
  noteLink: string;
  noteLinkTestId: string;
  noteLinkDoes: "" | "slower" | "next";
  /** The caption under the stepper, and "stay at 80" after it on a suggestion. */
  caption: string;
  /** The caption's one-line phone form (the same when there is no shorter one). */
  captionShort: string;
  stayLabel: string;
  /** AskStart: "Just play" beside / above the play slot, and the ask's one line. */
  justPlay: string;
  askLine: string;
};

export type TransportInput = {
  run: RunState;
  big: BigAction;
  exercise: Exercise | null;
  /** The Take's bars, for "Counts when you play all 10 bars". */
  bars: number | null;
  tryLine: TryLine | null;
  tempoCaption: TempoCaption | null;
  nudges: { slower: boolean; faster: boolean; slowerWhy: string | null; fasterWhy: string | null };
  nextTakeBpm: number;
  suggested: { from: number; to: number } | null;
  /** The Take's Start as `startButton` words it (input off, starting, ask). */
  start: { label: string; busy: boolean; needsInput: boolean; ask: boolean } | null;
  canStart: boolean;
  keys: { next: string; restart: string; space: string };
  /** A timed step's tempo and whether − / + work on it now. */
  timed?: { bpm: number; slower: boolean; faster: boolean } | null;
  /** The loop's own tempo (the loop's stepper is live). */
  loopBpm?: number | null;
};

const EMPTY: Pick<TransportModel, "noteLead" | "noteText" | "noteLink" | "noteLinkTestId" | "noteLinkDoes" | "caption" | "captionShort" | "stayLabel" | "justPlay" | "askLine"> = {
  noteLead: "",
  noteText: "",
  noteLink: "",
  noteLinkTestId: "",
  noteLinkDoes: "",
  caption: "",
  captionShort: "",
  stayLabel: "",
  justPlay: "",
  askLine: "",
};

/** The step after this one, for "Next: <title>". */
function nextStepOf(run: RunState, big: BigAction): PlanStep | null {
  if (big.kind === "next") return big.step;
  return run.plan?.steps[run.stepIndex + 1] ?? null;
}

/** The second slot's title: the next step's, or "Finish" on the last one. */
function nextTitle(run: RunState, big: BigAction, t: T, title: (step: PlanStep) => string): string {
  const step = nextStepOf(run, big);
  return step ? title(step) : t("session.run.finish");
}

/**
 * The caption under the stepper (SPEC "Captions"). The first rung and the
 * floor come from the runner (`nudges.slowerWhy === "floor"`, the ladder's
 * first rung on a step that learns below it), not from a rule of the UI's own.
 * While a Take runs or is scored "− for a learning tempo" is dropped: − is locked then.
 */
export function captionText(
  t: T,
  input: Pick<TransportInput, "run" | "exercise" | "tempoCaption" | "nudges" | "nextTakeBpm">,
  locked: boolean,
  /** The phone's one-line form (final panel): "Exercise passes at 100 BPM" without the rest. */
  short = false,
): string {
  const { run, exercise, tempoCaption: cap, nudges, nextTakeBpm } = input;
  if (!cap || !exercise) return "";
  const pass = exercise.tempo.passAtBpm;
  const k = (long: string, brief: string) => `session.transport.caption.${short ? `short.${brief}` : long}`;
  if (cap.remembered !== null && pass !== null) return t(k("remembered", "remembered"), { bpm: cap.remembered, pass });
  switch (cap.kind) {
    case "learning":
      if (!locked && nudges.slowerWhy === "floor") return t(k("floor", "floor"), { pass: cap.passAt });
      return t(k("learning", "learning"), { pass: cap.passAt });
    case "below": {
      const step = currentStep(run);
      const atFirst = learnsBelowLadder(step) && nextTakeBpm === firstRung(exercise);
      if (atFirst && !locked && nudges.slower) return t(k("firstRung", "passes"), { pass: cap.passAt });
      if (short) return t(k("below", "passes"), { pass: cap.passAt });
      return cap.clean !== null
        ? t("session.transport.caption.belowClean", { pass: cap.passAt, clean: cap.clean })
        : t("session.transport.caption.below", { pass: cap.passAt });
    }
    case "passTempo":
      return cap.clean !== null
        ? t("session.transport.caption.passTempoClean", { clean: cap.clean })
        : t("session.transport.caption.passTempo");
  }
}

/** "Practice try · stopped in bar 3 of 10 · 83% of notes heard · not counted", as a lead and the rest. */
function tryNote(t: T, line: TryLine): Pick<TransportModel, "noteLead" | "noteText" | "noteLink" | "noteLinkTestId" | "noteLinkDoes"> {
  if (line.kind === "suggestSlower") {
    return {
      noteLead: line.tries === 3 ? t("session.transport.note.threeTries", { bpm: line.bpm }) : t("session.transport.note.tries", { count: line.tries, bpm: line.bpm }),
      noteText: "",
      noteLink: t("session.transport.note.trySlower", { bpm: line.to }),
      noteLinkTestId: "session-try-slower",
      noteLinkDoes: "slower",
    };
  }
  const pct = line.heardPct === null ? null : Math.round(line.heardPct * 100);
  const key = pct === null ? "session.transport.note.tryNoPct" : line.lean ? `session.transport.note.try_${line.lean}` : "session.transport.note.try";
  return {
    noteLead: t("session.transport.note.tryLead"),
    noteText: t(key, { n: line.bar, of: line.of, pct }),
    noteLink: "",
    noteLinkTestId: "",
    noteLinkDoes: "",
  };
}

/** The cluster for an exercise Take: ready, the ask, playing, a practice try, scoring, every result. */
export function takeTransport(t: T, input: TransportInput, title: (step: PlanStep) => string): TransportModel {
  const { run, big, exercise, nudges } = input;
  const phase = run.phase;
  const locked = phase === "playing" || phase === "listening";
  const caption = captionText(t, input, locked);
  const captionShort = captionText(t, input, locked, true);
  const nextLabel = nextTitle(run, big, t, title);
  const tips = {
    slowerTip:
      nudges.slowerWhy === "locked"
        ? t("session.run.tempoLocked")
        : nudges.slowerWhy === "floor"
          ? t("session.run.slowerFloor")
          : t("session.run.slower"),
    fasterTip:
      nudges.fasterWhy === "locked"
        ? t("session.run.tempoLocked")
        : nudges.fasterWhy === "ceiling"
          ? t("session.run.fasterCeiling")
          : t("session.run.faster"),
  };
  const nextSecond = {
    second: "next" as const,
    secondTitle: nextLabel,
    secondTip: t("session.transport.second.nextTip", { title: nextLabel }),
    secondKey: input.keys.next,
  };
  const counts =
    exercise && input.bars && !run.ungraded ? t("session.transport.note.counts", { count: input.bars }) : "";

  if (locked) {
    const scoring = phase === "listening";
    return {
      ...EMPTY,
      state: scoring ? "scoring" : "playing",
      second: scoring ? "empty" : "restart",
      secondTitle: scoring ? "" : t("session.transport.second.restart"),
      secondTip: scoring ? "" : t("session.transport.second.restart"),
      secondAccent: false,
      secondTestId: "session-restart",
      secondKey: input.keys.restart,
      secondDoes: "restart",
      bpm: run.bpm,
      slowerOn: false,
      fasterOn: false,
      tempoLocked: true,
      slowerTip: t("session.transport.stepper.locked"),
      fasterTip: t("session.transport.stepper.locked"),
      playLabel: t(scoring ? "session.transport.play.scoring" : "session.transport.play.stop"),
      playIcon: scoring ? "busy" : "stop",
      playTone: "accent",
      playDisabled: scoring,
      playBusy: scoring,
      playTestId: "session-big",
      playKey: scoring ? "" : input.keys.space,
      playDoes: "go",
      playInput: "",
      noteText: scoring ? "" : counts,
      caption,
      captionShort,
    };
  }

  if (phase === "result") {
    // The accent on what the app recommends: Go again below the bar, Next once
    // the exercise is passed (or P2's "leave it"); neither moves.
    const again = big.kind === "again";
    const suggested = input.suggested;
    return {
      ...EMPTY,
      state: again ? "result" : "passed",
      ...nextSecond,
      secondAccent: !again,
      secondTestId: again ? "session-move-on" : "session-big",
      secondDoes: again ? "next" : "go",
      bpm: input.nextTakeBpm,
      slowerOn: nudges.slower,
      fasterOn: nudges.faster,
      tempoLocked: false,
      ...tips,
      playLabel: t("session.transport.play.goAgain"),
      playIcon: "play",
      playTone: again ? "accent" : "tonal",
      playDisabled: false,
      playBusy: false,
      playTestId: again ? "session-big" : "session-again",
      playKey: again ? input.keys.space : input.keys.restart,
      playDoes: again ? "go" : "restart",
      playInput: "",
      caption: suggested ? t("session.transport.caption.suggested", { bpm: suggested.to }) : caption,
      captionShort: suggested ? t("session.transport.caption.suggested", { bpm: suggested.to }) : captionShort,
      stayLabel: suggested ? t("session.transport.caption.stay", { bpm: suggested.from }) : "",
    };
  }

  // Ready: the first Start, the ask, or after a practice try.
  const start = input.start;
  const line = input.tryLine;
  const afterTry = !!run.lastTry || !!line;
  const ask = !!start?.ask;
  const note = line ? tryNote(t, line) : { ...EMPTY, noteText: ask ? "" : counts };
  const playLabel =
    start && (start.needsInput || start.busy)
      ? start.label
      : ask
        ? t("session.transport.play.startGraded")
        : afterTry
          ? t("session.transport.play.goAgain")
          : t("session.transport.play.start");
  return {
    ...EMPTY,
    state: ask ? "ask" : line?.kind === "suggestSlower" ? "tries" : line ? "try" : "ready",
    ...nextSecond,
    secondAccent: false,
    secondTestId: "session-skip",
    secondDoes: "next",
    bpm: run.bpm,
    slowerOn: nudges.slower,
    fasterOn: nudges.faster,
    tempoLocked: false,
    ...tips,
    playLabel,
    playIcon: start?.busy ? "busy" : "play",
    playTone: "accent",
    playDisabled: !input.canStart,
    playBusy: !!start?.busy,
    playTestId: "session-big",
    playKey: ask ? "" : input.keys.space,
    playDoes: ask ? "graded" : "go",
    playInput: start?.needsInput ? (start.busy ? "starting" : "off") : "",
    ...note,
    caption,
    captionShort,
    justPlay: ask ? t("session.ask.justPlay") : "",
    askLine: ask ? t("session.ask.line") : "",
  };
}

/** The cluster on a timed step (warm-up, your turn, jam, finisher, drill). */
export function timedTransport(
  t: T,
  input: Pick<TransportInput, "run" | "big" | "keys" | "timed">,
  step: PlanStep,
  startLabel: string,
  title: (step: PlanStep) => string,
): TransportModel {
  const { run, big, keys } = input;
  const ready = run.phase === "timedReady";
  const ended = !ready && run.ended;
  const paused = !ready && !ended && run.paused;
  const running = !ready && !ended && !paused;
  const timed = input.timed ?? { bpm: run.bpm, slower: false, faster: false };
  const nextLabel = nextTitle(run, big, t, title);
  const restart = running || paused;
  const caption = step.kind === "metronome" ? t("session.transport.caption.timed") : "";
  return {
    ...EMPTY,
    state: ready ? "timedReady" : ended ? "timedEnded" : paused ? "timedPaused" : "timedRunning",
    second: restart ? "restart" : "next",
    secondTitle: restart ? t("session.transport.second.restart") : nextLabel,
    secondTip: restart ? t("session.transport.second.restart") : t("session.transport.second.nextTip", { title: nextLabel }),
    secondAccent: ended,
    secondTestId: restart ? "session-restart" : ended ? "session-big" : "session-skip",
    secondKey: restart ? keys.restart : keys.next,
    secondDoes: restart ? "restart" : ended ? "go" : "next",
    bpm: timed.bpm,
    slowerOn: timed.slower,
    fasterOn: timed.faster,
    tempoLocked: false,
    slowerTip: t("session.run.slower"),
    fasterTip: t("session.run.faster"),
    playLabel: ready
      ? startLabel
      : ended
        ? t("session.transport.play.goAgain")
        : paused
          ? t("session.practice.resume")
          : t("session.practice.pause"),
    playIcon: running ? "pause" : "play",
    playTone: ended ? "tonal" : "accent",
    playDisabled: false,
    playBusy: false,
    playTestId: ready ? "session-big" : ended ? "session-again" : paused ? "session-resume" : "session-pause",
    playKey: ended ? keys.restart : keys.space,
    playDoes: ready ? "go" : ended ? "restart" : "pause",
    playInput: "",
    noteText: "",
    noteLink: restart ? t("session.transport.note.nextLink", { title: nextLabel }) : "",
    noteLinkTestId: restart ? "session-next-link" : "",
    noteLinkDoes: restart ? "next" : "",
    caption,
    captionShort: caption,
  };
}

/** The cluster while a loop runs: its own tempo, live; nothing in the second slot (a loop restarts by itself). */
export function loopTransport(t: T, input: Pick<TransportInput, "keys">, bpm: number, ungraded: boolean): TransportModel {
  return {
    ...EMPTY,
    state: "loop",
    second: "empty",
    secondTitle: "",
    secondTip: "",
    secondAccent: false,
    secondTestId: "",
    secondKey: "",
    secondDoes: "next",
    bpm,
    slowerOn: true,
    fasterOn: true,
    tempoLocked: false,
    slowerTip: t("session.run.slower"),
    fasterTip: t("session.run.faster"),
    playLabel: t("session.loop.stop"),
    playIcon: "stop",
    playTone: "accent",
    playDisabled: false,
    playBusy: false,
    playTestId: "session-big",
    playKey: input.keys.space,
    playDoes: "go",
    playInput: "",
    noteText: t(ungraded ? "session.loop.howUngraded" : "session.loop.how"),
    caption: t("session.transport.caption.loop"),
    captionShort: t("session.transport.caption.loop"),
  };
}
