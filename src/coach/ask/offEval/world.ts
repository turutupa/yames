/**
 * Test-only: the world the "Ask with the coach model Off" evaluation is asked
 * in (leg w3-askoff). Not imported by the app.
 *
 * The player of both user reviews (F6, H4): the wizard's "technique" answer,
 * so they follow Alternate Picking (`GOAL_PATHS.technique`), have played
 * nothing before today, and have the coach model Off (the wizard's
 * recommended choice). Every situation is built from the real English Paths
 * (`loadAllPacks("en")`), the real planner (`planSession`) and the real
 * Session reducer (`runReducer`), so the tools read the same plan, rungs and
 * bars the app would:
 *
 * - `today`: Today, the 15-minute plan (warm-up, "A tune over the open E",
 *   "Four fingers, one string").
 * - `sessionReady`: that plan started, on the reviewers' Exercise, "Four
 *   fingers, one string" (two bars; the phone shots say "Looking at: Four
 *   fingers, one string" and "at 80 BPM"), Faster pressed up to 80 (Slower and
 *   Faster both open).
 * - `sessionResult`: one Take of it at 80, below the pass mark (timing
 *   evenness, bars 2 and 3 of the Take slipped late).
 * - `pathPage` / `stepPage`: Paths, on Chords in a Key / its Step 10, "The
 *   key of G, in full" (a Path the player does not follow).
 * - `metronome`: Tools → Metronome at 100 BPM.
 *
 * The host is `fakeHost` (it records every member called, so a change that
 * RAN is seen), with the eval world's reads (`evalHost`) and, in a Session,
 * the real runner's doors (`tempoNudges`, `loopAsked`) over the real state.
 */
import type { PathDoc, Exercise, Step } from "../../../paths/format";
import type { CoachContext } from "../../context";
import { buildCoachContext } from "../../context";
import { fakeHost, type FakeHost } from "../../tools/fakeHost";
import type { CoachToolHost } from "../../tools/host";
import { evalHost, type Situation } from "../evalWorld";
import { planSession, type SessionPlan } from "../../../session/planner";
import type { PlayerProgress } from "../../../session/progress";
import { IDLE, bigAction, currentStep, loopAsked, runReducer, tempoNudges, type RunState, type TakeOutcome } from "../../../session/runner";
import { gradedRungs } from "../../../session/ladder";
import { buildTake } from "../../../session/take";
import { gradeTake } from "../../../session/grade";
import type { TakeMeasures } from "../../../session/takeMeasures";
import type { ScorerPassResult } from "../../../ipc";
import type { OnsetResult } from "../../../songs/types";
import type { SongAttemptReview } from "../../../containers/songs/review/useSongAttempt";

export const OFF_SITUATIONS = ["today", "sessionReady", "sessionResult", "pathPage", "stepPage", "metronome"] as const;
export type OffSituation = (typeof OFF_SITUATIONS)[number];

/** `GOAL_PATHS.technique`: what the reviewers' player follows. */
export const OFF_FOLLOWED = ["alternate-picking"] as const;
/** The reviewers' Exercise: the plan's third part. */
export const OFF_SESSION_EXERCISE = "even-eighths.four-fingers";
/** The Path and Step the Paths pages show (not followed: the reviewers' "Chords in a Key"). */
export const OFF_PAGE_PATH = "chords-in-a-key";
export const OFF_PAGE_STEP = 10;
export const OFF_NOW = 1_794_000_000_000;
const DAY = 86_400_000;
export const OFF_MINUTES = 15;
export const OFF_METRONOME_BPM = 100;
/** The Session's tempo: the reviewers' 80, reached by pressing Faster on the ready screen. */
export const OFF_SESSION_BPM = 80;

export type OffWorld = {
  host: FakeHost;
  ctx: () => CoachContext;
  /** The Session's run, in a Session. */
  run: RunState | null;
  plan: SessionPlan;
  /** The Exercise on screen, in a Session. */
  exercise: Exercise | null;
};

function progressOf(): PlayerProgress {
  return {
    states: OFF_FOLLOWED.map((pathId) => ({ pathId, startedAt: OFF_NOW - 2 * DAY, updatedAt: OFF_NOW - DAY })),
    takes: [],
    ceilings: [],
  };
}

function exerciseOf(paths: readonly PathDoc[], pathId: string, exerciseId: string): { path: PathDoc; step: Step; exercise: Exercise } {
  const path = paths.find((p) => p.id === pathId);
  if (!path) throw new Error(`no Path ${pathId}`);
  for (const step of path.steps) {
    const exercise = step.exercises.find((e) => e.id === exerciseId);
    if (exercise) return { path, step, exercise };
  }
  throw new Error(`no Exercise ${exerciseId} on ${pathId}`);
}

/** The plan started, moved on to the reviewers' Exercise's ready screen (the bar's block pressed, as a player jumps to it). */
function sessionAtExercise(plan: SessionPlan): RunState {
  const at = plan.steps.findIndex((s) => s.kind === "exercise" && s.exerciseId === OFF_SESSION_EXERCISE);
  if (at < 0) throw new Error(`the plan has no ${OFF_SESSION_EXERCISE}`);
  let state = runReducer(IDLE, { type: "start", plan, now: OFF_NOW });
  state = runReducer(state, { type: "jump", index: at, now: OFF_NOW });
  if (currentStep(state)?.kind !== "exercise" || state.phase !== "ready") throw new Error(`not on the Exercise's ready screen (phase ${state.phase})`);
  return state;
}

/**
 * One Take below the pass mark, built as `cardFixtures.fixture` builds one
 * (the real Take plan, `gradeTake` for the grade), on the Exercise and tempo
 * the Session is at: timing evenness fails, bars 2 and 3 (from 1) slip late.
 */
function belowTake(path: PathDoc, exercise: Exercise, bpm: number, stepId: string): { outcome: TakeOutcome; review: SongAttemptReview } {
  const plan = buildTake(path, exercise, bpm, null);
  const slipped = new Set([1, 2]);
  const perBar = Array.from({ length: plan.bars }, (_u, bar) => ({ due: 6, heard: 6, evenness: slipped.has(bar) ? 0.6 : 0.95 }));
  const pass: ScorerPassResult = {
    verdict: "failed",
    windowBars: 4,
    finishedBars: plan.bars,
    heldBars: Math.max(0, plan.bars - slipped.size),
    heldFromBar: 0,
    countsForCleanTempo: false,
    windowFromBar: 0,
    checks: exercise.passBars.map((bar) => {
      const value = bar.metric === "timingEvenness" ? 0.74 : bar.metric === "notesHeard" ? 1 : bar.metric === "extraNotes" ? 0 : 0.97;
      const held = bar.max !== undefined ? value <= bar.max : value >= (bar.min ?? 0);
      return { ...bar, measured: value, held };
    }),
    notAssessed: [],
    notes: { status: "measured", right: 56, wrong: 2, octave: 0, unpitched: 0 },
  };
  const measures: TakeMeasures = {
    expected: 60,
    heard: 60,
    extras: 0,
    evenness: 0.74,
    accent: null,
    noteIdentity: 0.97,
    barsPlayed: plan.bars,
    barEvenness: perBar.map((b) => b.evenness),
    perBar,
    caught: true,
    pass,
  };
  const grade = gradeTake(exercise, bpm, measures);
  const outcome: TakeOutcome = {
    stepId,
    exerciseId: exercise.id,
    title: exercise.title,
    bpm,
    takeNumber: 1,
    measures,
    grade,
    previousValue: null,
    cleanBefore: null,
    takeId: "now",
    // The spot the Session's note names (as `useSessionRun` sets it from the findings): bars 2 and 3 of the
    // Take, the two-bar pattern's bar 2 then bar 1; the Session's own loop button offers it.
    spot: { patternBars: [...new Set([...slipped].map((bar) => (bar % Math.max(1, exercise.bars)) + 1))], repeat: 1, onceMoreHere: false },
  };
  const barTicks = plan.score.bars[0].lengthTicks;
  const onsetResults: OnsetResult[] = plan.schedule.onsets.map((o) => {
    const bar = Math.floor((o.beat * plan.score.ticksPerQuarter) / barTicks);
    return { id: o.id, state: "hit", deviationMs: slipped.has(bar % Math.max(1, plan.bars)) ? 45 : 4, pass: 0 };
  });
  const review = { score: plan.score, schedule: plan.schedule, findings: [], segment: { onsetResults } } as unknown as SongAttemptReview;
  return { outcome, review };
}

function evalSituation(situation: OffSituation): Situation {
  switch (situation) {
    case "today":
      return { view: "today" };
    case "pathPage":
      return { view: "paths", path: OFF_PAGE_PATH };
    case "stepPage":
      return { view: "paths", path: OFF_PAGE_PATH, step: OFF_PAGE_STEP };
    case "metronome":
      return { view: "beat", tempo: OFF_METRONOME_BPM };
    case "sessionReady":
    case "sessionResult":
      // The eval world's Session sits on Today (`evalHost`'s view); its run is ours (below).
      return { view: "today" };
  }
}

/** The world for one situation; built fresh for each item, so no item changes the next one's. */
export function offWorld(situation: OffSituation, paths: readonly PathDoc[]): OffWorld {
  const progress = progressOf();
  const followed = paths.filter((p) => (OFF_FOLLOWED as readonly string[]).includes(p.id));
  const plan = planSession({ minutes: OFF_MINUTES, now: OFF_NOW, paths: followed, progress });
  const reads = evalHost(evalSituation(situation), paths, "en");
  const session = situation === "sessionReady" || situation === "sessionResult";

  let run: RunState | null = null;
  let played: { path: PathDoc; step: Step; exercise: Exercise } | null = null;
  let lastTake: TakeOutcome | null = null;
  let review: SongAttemptReview | null = null;
  if (session) {
    run = sessionAtExercise(plan);
    const part = currentStep(run);
    if (part?.kind !== "exercise") throw new Error("not on an Exercise");
    played = exerciseOf(paths, part.pathId, part.exerciseId);
    // The reviewers played at 80 ("why was I late at 80?"): Faster pressed until the run is there.
    for (let i = 0; i < 10 && run.bpm < OFF_SESSION_BPM; i += 1) {
      const before = run.bpm;
      run = runReducer(run, { type: "faster", exercise: played.exercise, now: OFF_NOW });
      if (run.bpm === before) break;
    }
    if (run.bpm !== OFF_SESSION_BPM) throw new Error(`the Session could not reach ${OFF_SESSION_BPM} (at ${run.bpm})`);
    if (situation === "sessionResult") {
      const take = belowTake(played.path, played.exercise, run.bpm, part.id);
      run = [
        { type: "takeStarted" as const, now: OFF_NOW },
        { type: "takeStopped" as const, now: OFF_NOW },
        { type: "takeResult" as const, outcome: take.outcome, now: OFF_NOW },
      ].reduce(runReducer, run);
      if (run.phase !== "result") throw new Error(`the Take did not end on a result (phase ${run.phase})`);
      lastTake = take.outcome;
      review = take.review;
    }
  }
  const state = (): RunState => run ?? IDLE;
  const sessionDoors: Partial<CoachToolHost> = session
    ? {
        // The app's view while a Session is open is "session" (`useTabRouting`, `MainWindow`), not Today:
        // the eval world's `evalHost` says "today", which routes a bare "start" otherwise than the app does.
        view: () => "session",
        sessionActive: () => true,
        tempo: () => state().bpm,
        nudges: () => {
          const can = tempoNudges(state(), played?.exercise ?? null);
          return { slower: can.slower, faster: can.faster };
        },
        // The Session's doors as the real host has them (`useCoachToolHost`), over the real reducer.
        nudgeTempo: (direction) => {
          if (!played || !run) return "notWiredYet";
          run = runReducer(run, { type: direction, exercise: played.exercise, now: OFF_NOW });
          return "done";
        },
        setRung: (bpm) => {
          if (!played || !run || (run.phase !== "ready" && run.phase !== "result")) return "notWiredYet";
          const rungs = gradedRungs(played.exercise);
          if (!rungs.includes(bpm) || bpm === run.bpm) return "notWiredYet";
          const way = bpm < run.bpm ? "slower" : "faster";
          for (let i = 0; i < rungs.length && run.bpm !== bpm; i += 1) run = runReducer(run, { type: way, exercise: played.exercise, now: OFF_NOW });
          return "done";
        },
        pressStart: () => (run && run.phase === "ready" && bigAction(run, played?.exercise ?? null).kind === "playTake" ? "done" : "notWiredYet"),
        loopAsk: (fromBar, toBar) => {
          const asked = loopAsked(state(), played?.exercise ?? null, fromBar, toBar);
          if ("refused" in asked) return { refused: asked.refused };
          const { fromBar: from, toBar: to, bpm, id, variantSeed } = asked.loop;
          return { fromBar: from, toBar: to, bpm, loopId: id, variantSeed: variantSeed ?? null };
        },
      }
    : {};
  const host = fakeHost(
    { view: session ? "session" : reads.view(), at: reads.pathsAt(), paths, session },
    { ...reads, plan: () => plan, progress: () => progress, previewPlan: () => plan, ...sessionDoors },
  );

  const page = situation === "pathPage" || situation === "stepPage" ? exerciseOfPage(paths, situation) : null;
  const ctx = () =>
    buildCoachContext({
      screen: () => (session ? "session" : situation === "pathPage" ? "path" : situation === "stepPage" ? "step" : situation === "metronome" ? "beat" : "today"),
      locale: () => "en",
      now: () => OFF_NOW,
      grading: () => "on",
      input: () => ({ listening: true, direct: true }),
      brain: () => ({ llmCompiled: true, choice: "off", resident: false, fastEnough: false }),
      progress: () => progress,
      plan: () => plan,
      run: () => run,
      path: () => played?.path ?? page?.path ?? null,
      step: () => played?.step ?? page?.step ?? null,
      exercise: () => (played ? { exercise: played.exercise, variantSeed: null } : null),
      lastTake: () => lastTake,
      review: () => review,
    });
  return { host, ctx, run, plan, exercise: played?.exercise ?? null };
}

function exerciseOfPage(paths: readonly PathDoc[], situation: "pathPage" | "stepPage"): { path: PathDoc; step: Step | null } {
  const path = paths.find((p) => p.id === OFF_PAGE_PATH);
  if (!path) throw new Error(`no Path ${OFF_PAGE_PATH}`);
  return { path, step: situation === "stepPage" ? (path.steps.find((s) => s.order === OFF_PAGE_STEP) ?? null) : null };
}
