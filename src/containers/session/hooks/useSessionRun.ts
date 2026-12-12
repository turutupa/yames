/**
 * The Session, driving the app: the effects half of `src/session/runner.ts`.
 *
 * The reducer decides; this does. It crosses modes that were built to be
 * mutually exclusive (`CONVERSION_AUDIT.md` §4), so three rules hold throughout:
 *
 * - **It goes through the doors that exist.** A Session is a coach session:
 *   `useSession.startSession` opens the input and `endSession` stops the
 *   analyzer and reads the final report, in that order (TOOLS_PARITY §3.1 item
 *   4). Since finding 22 a Session's (quiet) coach session saves no history row:
 *   that history is Progress's Tool runs. A Take is a Songs pass: `useSongAttempt`
 *   runs the stop. Moving between screens is `setView`, which stops playback.
 * - **The engine is told things one at a time.** Every send goes through one
 *   queue, because a jam's table and a song's table refuse each other in the wrong
 *   order, and a refusal is silence rather than an error.
 * - **The player's metronome is put back.** A warm-up has to set a tempo and a
 *   meter, which the app persists. A Session must not leave the Metronome tab at
 *   its warm-up tempo, so what was there is noted at the start and restored at the
 *   end, the same courtesy `useSetlistRunner` pays.
 *
 * Nothing here records a take or opens a camera: both have a consent door a
 * Session does not go through yet.
 */
import { useCallback, useEffect, useMemo, useReducer, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import {
  clearScoreSchedule,
  clearSong,
  configureSpeedRamp,
  forgetHeardTake,
  listExerciseCeilings,
  listPathStates,
  listPathTakes,
  loadScoreSchedule,
  loadSong,
  onJamEnded,
  onScoreOnset,
  savePathState,
  savePathTake,
  setBeatGroups,
  setBpm,
  setFreeMode,
  setPlaying,
  setSongMix,
  setSubdivision,
  setTimedTransportPaused,
  startSpeedRamp,
  stopSpeedRamp,
  storeLoad,
  storeSave,
} from "../../../ipc";
import { whenScheduleFree } from "../../../songs/scheduleHold";
import { whenHearFree } from "../../../session/hearHold";
import type { PathStateRow, PathTakeRow } from "../../../ipc";
import { compileJam } from "../../../jam";
import type { Jam, JamBand } from "../../../jam";
import { clearJam, pushJam } from "../../main-window/hooks/jamEngine";
import type { MainView } from "../../main-window/MainHeader";
import { useSongAttempt } from "../../songs/review/useSongAttempt";
import { useLiveNoteLights } from "../../songs/review/useLiveNoteLights";
import { useListenDemo } from "./useListenDemo";
import { useHearBack } from "./useHearBack";
import { NO_DEMO, demoEdge, playedMs } from "../../../session/playedClock";
import type { DemoClock } from "../../../session/playedClock";
import { countedSessionMs } from "../../../session/sessionSpan";
import type { ActivitySpan } from "../../../session/sessionSpan";
import { saveRecordedSession } from "../../../session/sessionLog";
import { newAttemptId } from "../../../songs/attempt";
import { DEFAULT_MIX_SETTING, engineMix } from "../../../songs/songEngine";
import type { BeatPosition } from "../../../songs/position";
import type { AppState, Subdivision } from "../../../types";
import type { Exercise, PathDoc, Step } from "../../../paths/format";
import { FIRST_PATH_ID, findExercise, isRunnable, loadAllPacks } from "../../../session/packs";
// The id alone: `paths/custom.ts` would bring the generator into the runner.
import { MY_EXERCISES_PATH_ID as CUSTOM_PATH_ID } from "../../../session/myExercises";
// Light too: today's chosen keys and the one custom document; the parts are built outside.
import {
  NO_CHOSEN_PARTS,
  CHOSEN_PENDING_MAX_MS,
  chosenPendingOf,
  chosenForToday,
  chosenKeysOn,
  chosenNotPlayed,
  customDocOf,
  useChosenTodayStored,
} from "../../../session/chosenToday";
import type { ChosenParts } from "../../../session/chosenToday";
// Light: today's finisher, one settings key (c5a1b).
import { finisherInLibrary, finisherOn, useFinisherStored } from "../../../session/finisherToday";
import { finisherRemovalSettling } from "../finisherRemove";
import { gradeTake } from "../../../session/grade";
import type { BarCheck, TakeGrade } from "../../../session/grade";
import { measureTake } from "../../../session/takeMeasures";
import type { TakeMeasures } from "../../../session/takeMeasures";
import { PLAN_MINUTES, TEST_OUT_MINUTES, edgeStep, planSession, replanRest, testOutSteps } from "../../../session/planner";
import { SUBSCRIPTION_CAP } from "../../../session/rotation";
import type { PlanMinutes, PlanStep, SessionPlan } from "../../../session/planner";
import {
  NO_PROGRESS,
  chosenLevelOf,
  cleanTempoOf,
  currentStepOf,
  factsOf,
  isStepPassed,
  isSubscribed,
  levelEntryStep,
  levelOfStep,
  levelStartIndex,
  nextStepAfterPass,
  raisesCleanTempo,
  shownCleanTempoOf,
  takesOf,
  withHeardIt,
  withUpstroke,
} from "../../../session/progress";
import {
  CHOSEN_KEYS_KEY,
  chosenKeyId,
  keyChoicesOf,
  levelsOf,
  readChosenKeys,
  stepPageSeed,
} from "../../../session/variants";
import type { PlayerProgress, TakeFacts } from "../../../session/progress";
import { takeLean } from "../../../coach/rounds";
import {
  IDLE,
  TIMED_BPM_STEP,
  bigAction,
  canGoBack,
  canJump,
  currentStep,
  eventForBigAction,
  hasPrevious,
  jumpNeedsAsking,
  eyesOffer,
  leaveNeedsAsking,
  isLoopBars,
  loopAsked,
  loopOffer,
  runReducer,
  timedBpm,
  timedTempoAdjustable,
  timedTempoLive,
  tempoNudges,
  learnsBelowLadder,
  leanOfDeviations,
  nextTakeBpm,
  pedalActionFor,
  tempoCaption,
  tryLine,
} from "../../../session/runner";
import type { BigAction, LoopHeard, LoopRefusal, RunState, TakeOutcome, UngradedWhy } from "../../../session/runner";
import type { PedalGesture } from "../../../session/pedalGesture";
import {
  chosenTempoId,
  loadChosenTempos,
  playStartTempo,
  saveChosenTempos,
  withChosenTempo,
  withRememberedTempos,
} from "../../../session/chosenTempo";
import type { ChosenTempos } from "../../../session/chosenTempo";
import { spotOf, takeNote } from "../../../coach/takeNote";
import { pickDirectionMatters } from "../../../session/caveats";
import { loopHeardOf } from "../../../coach/loopLine";
import type { LoopRound } from "../../../coach/loopLine";
import { classifyInputError } from "../../../session/inputStart";
import {
  GRADING_KEY,
  LEGACY_GRADE_KEY,
  legacyGradeFor,
  readGradingChoice,
} from "../../../session/grading";
import type { GradingChoice } from "../../../session/grading";
import type { InputFailure } from "../../../session/inputStart";
import { TAKE_COUNT_IN_BARS, buildLoop, buildTake } from "../../../session/take";
import { GUITAR_BAND, bandVolumeFor, buildTakeBand, readBandVolume, takeMix } from "../../../session/takeBand";
import type { SongBacking } from "../../../songs/types";
import { DEFAULT_PRACTICE_VIEW, isPracticeView, nextPracticeView, takeHasRunway } from "../highway/runwayModel";
import type { PracticeView } from "../highway/runwayModel";
import type { TakePlan } from "../../../session/take";
import {
  SWAPS_KEY,
  applySwaps,
  avoidSet,
  forgetSwap,
  readSwapMemory,
  refOf,
  rememberSwap,
  swapMemoryOn,
  swapOptions,
  swapsIn,
  withScope,
  dayKey,
} from "../../../session/swap";
import {
  FOCUS_KEY,
  MIX,
  OFF_MIX_KEY,
  focusOn,
  readFocus,
  readOffMix,
  readStoredFocus,
  storedFocus,
  todayPaths as todayPathsOf,
} from "../../../session/focus";
import type { StoredFocus, TodayFocus } from "../../../session/focus";
import type { SwapChoice, SwapMemory, SwapOptions } from "../../../session/swap";

/** How many Takes are read back for planning. More than any plan looks at. */
export const TAKES_TO_READ = 500;
const MINUTES_KEY = "session.minutes";
/** Paths the player unsubscribed from; their rows and Takes stay (`PlayerProgress.unsubscribed`). */
const UNSUBSCRIBED_KEY = "session.unsubscribed";
/** Neck or runway on the Take screen (plans/tasks/mvp/RUNWAY.md). A tester's own A/B switch. */
const PRACTICE_VIEW_KEY = "practiceView";
/** The one-time "Switch views any time" hint has been shown and seen. */
const VIEW_HINT_KEY = "session.viewHintSeen";
/** How loud the band is under a jam-backed Take, 0..1.5 (0 is the click alone). */
const BAND_VOLUME_KEY = "session.bandVolume";
/** Settings → Practice → "Grade my playing", now a choice of three (`session/grading.ts`). */
import { setTakeContext } from "../../../settings/recordingSession";
import { useCoachPublishingDispatch } from "../../../coach/sessionEvents";
import type { PublishingDispatch } from "../../../coach/sessionEvents";
import { soundIsStarting } from "../../../coach/voice";
export { GRADING_KEY } from "../../../session/grading";
const TICK_MS = 1000;
/** Minutes per Exercise in Test out: one Take at the pass tempo, and a breath. */
/** How many recent timing deviations the running screen's strip shows. */
const STRIP_NOTES = 24;

/** What the running screen shows while a Take is going, as data allows. */
export type LiveTake = {
  heard: number;
  missed: number;
  /** Bars finished, from the engine's own position. */
  bars: number;
  countingIn: boolean;
  /** The latest notes against the grid, in ms. Negative is early. */
  deviations: number[];
};

const NO_LIVE: LiveTake = { heard: 0, missed: 0, bars: 0, countingIn: false, deviations: [] };

/**
 * The Session's own ask for the input (owner, beta 6): idle, on its way, or
 * refused, with what was opened when it came on.
 */
export type InputStartState = {
  status: "idle" | "starting" | "failed";
  failure: InputFailure | null;
  /** The device the Session opened, by name, once it is on; null when nothing is known. */
  device: string | null;
  /** The selected device was gone and the system's default was opened instead. */
  fellBack: boolean;
};

const INPUT_IDLE: InputStartState = { status: "idle", failure: null, device: null, fellBack: false };

/** A grade that says nothing: the Take was played without grading. */
const UNGRADED_GRADE: TakeGrade = {
  verdict: "ungraded",
  checks: [],
  headline: null,
  unmeasured: [],
  cleanBpm: null,
  passesExercise: false,
};

type EngineSnapshot = {
  bpm: number;
  subdivision: Subdivision;
  beatGroups: number[];
  freeMode: boolean;
};

export type SessionRunInput = {
  view: MainView;
  setView: (view: MainView) => void;
  isPlaying: boolean;
  beat: BeatPosition | null;
  state: AppState;
  /** The coach session. Its call order is what keeps history. */
  coach: {
    active: boolean;
    /** `active` as of the calls made, not the last render (`useSession`). */
    isActive?: () => boolean;
    /**
     * `quiet`: a Session's coach session is for the history, not the coach's feed.
     * `listen: false`: a Session played without grading, which never asks for the input.
     */
    startSession: (options?: { quiet?: boolean; listen?: boolean }) => Promise<void>;
    endSession: () => Promise<void>;
  };
  listening: boolean;
  /**
   * Turn the input on for this Session (`startSessionInput`): resolves with the
   * device's name once it is on, rejects with an error `classifyInputError`
   * reads. Absent where there is no input to turn on.
   */
  startInput?: () => Promise<{ device: string | null; fellBack: boolean }>;
  /** Turn it off again: a Session hands back an input it turned on. */
  stopInput?: () => Promise<unknown>;
  /**
   * The guitar comes in through an interface (the selected input device is one
   * the engine recognises as such), so nothing the speakers play reaches it.
   * Absent or false: a microphone, or a device nobody can vouch for.
   */
  directInput?: boolean;
  /** The jam library, for a jam step. */
  jams: Jam[];
  lineup?: JamBand;
  /**
   * Load the player's Paths and progress even off the learning side: the
   * first-run wizard asks where to start, and can be opened over a tool.
   */
  preload?: boolean;
};

/** The current step's Exercise and its Path, when it has one. */
function exerciseOf(
  step: PlanStep | null,
  paths: readonly PathDoc[],
): { path: PathDoc; step: Step; exercise: Exercise } | null {
  if (!step || step.kind === "drill") return null;
  if (!step.pathId || !step.exerciseId) return null;
  const path = paths.find((p) => p.id === step.pathId);
  if (!path) return null;
  const found = findExercise(path, step.exerciseId);
  return found ? { path, ...found } : null;
}

/**
 * The player's Paths, in their order: the ones subscribed (started, and not
 * unsubscribed since), or, for a player who has started none, the one
 * everybody starts on.
 */
export function playerPaths(paths: readonly PathDoc[], progress: PlayerProgress): PathDoc[] {
  const mine = progress.states
    .filter((state) => isSubscribed(progress, state.pathId))
    .map((state) => paths.find((p) => p.id === state.pathId))
    .filter((path): path is PathDoc => !!path && isRunnable(path.id));
  if (mine.length > 0 || progress.states.length > 0) return mine;
  const first = paths.find((p) => p.id === FIRST_PATH_ID);
  return first ? [first] : [];
}

/** Why a subscribe did not happen. */
export type SubscribeRefusal = "cap" | null;

/**
 * Where a Session goes back to when it ends: Exit, Escape, or the recap's Done.
 *
 * The screen it was started from (QA 2026-11-17: Escape on an Exercise played
 * from a Step's page landed on Today). Today's Start goes back to Today; a
 * Step's Play this, Find my edge and Test out go back to that Step, which keeps
 * its place because the Paths screen's place is kept above it
 * (`usePathsPlace`). Anything that is not a learning screen, or a Session
 * started from inside a Session, goes back to Today, the front door.
 */
/**
 * The gradable Exercise after this one on its Step, or the first of the Steps
 * after it. Null at the end of the Path.
 */
export function followingExercise(
  paths: readonly PathDoc[],
  pathId: string,
  exerciseId: string,
): { path: PathDoc; step: Step; exercise: Exercise } | null {
  const path = paths.find((p) => p.id === pathId);
  if (!path) return null;
  const all = path.steps.flatMap((step) =>
    step.exercises.filter((e) => e.grading === "graded" && e.tempo.passAtBpm !== null).map((exercise) => ({ path, step, exercise })),
  );
  const at = all.findIndex((x) => x.exercise.id === exerciseId);
  return at >= 0 ? all[at + 1] ?? null : null;
}

/**
 * The variant a step plays: an Exercise's, or a warm-up's. The Session screen
 * also carries it as `data-variant-seed`, so the e2e player renders the notes
 * this Take plays rather than the Exercise as written.
 */
export function seedOf(step: PlanStep | null): number | null {
  if (step?.kind === "exercise") return step.variantSeed;
  if (step?.kind === "metronome") return step.variantSeed ?? null;
  return null;
}

export function sessionOrigin(view: MainView): MainView {
  return view === "today" || view === "paths" || view === "progress" || view === "tools"
    ? view
    : "today";
}

/** The number a result is about, on the scale it is written in. */
function headlineFacts(grade: TakeGrade): Pick<
  TakeFacts,
  "headlineMetric" | "headlineValue" | "headlineMin" | "headlineMax"
> {
  const check: BarCheck | null = grade.headline;
  if (!check) return {};
  return {
    headlineMetric: check.metric,
    headlineValue: check.value,
    ...(check.min === undefined ? {} : { headlineMin: check.min }),
    ...(check.max === undefined ? {} : { headlineMax: check.max }),
  };
}

/** The last time this number was heard on this Exercise, to show it move. */
function previousValueOf(
  takes: readonly PathTakeRow[],
  metric: string | undefined,
): number | null {
  if (!metric) return null;
  for (const take of takes) {
    if (!take.caught) continue;
    const facts = factsOf(take);
    if (facts.headlineMetric === metric && typeof facts.headlineValue === "number") {
      return facts.headlineValue;
    }
  }
  return null;
}

/** What makes one Take a different one to load: its notes, tempo and length. */
function takeKey(take: TakePlan, takeNumber: string): string {
  return `${takeNumber}|${take.pathId}|${take.exercise.id}|${take.bpm}|${take.bars}|${take.source.length}`;
}

/**
 * Which variant an Exercise chosen from its Step page plays: none (the
 * Exercise as written) in the app. The screenshot harness sets a seed so a
 * key-moved Exercise can be photographed in a given key (card #79), as
 * `RUNNABLE_PATH_IDS` is widened for a scene.
 */
export const CHOSEN_VARIANT: { seed: number | null } = { seed: null };

export function useSessionRun(input: SessionRunInput) {
  const { view, setView, isPlaying, beat, listening } = input;
  const [run, dispatchRun] = useReducer(runReducer, IDLE);
  // Each transition is also told to the coach (stepReady, takeStarted, takeResult, timedEnded, sessionRecap).
  const publishing = useCoachPublishingDispatch(dispatchRun);
  /**
   * The run as of the last dispatch, ahead of the render that shows it: a
   * press read off the last render could start a loop the reducer then ignores
   * (`startLoop`, lb1b L4). The same pure reducer, so it equals `run` at render.
   */
  const runNow = useRef<RunState>(IDLE);
  const dispatch: PublishingDispatch = useCallback(
    (event, review) => {
      runNow.current = runReducer(runNow.current, event);
      publishing(event, review);
    },
    [publishing],
  );
  const [paths, setPaths] = useState<PathDoc[]>([]);
  const pathsRef = useRef(paths);
  pathsRef.current = paths;
  /** The document of the custom Exercise last played (`playExercise`), or null. */
  const [customPath, setCustomPath] = useState<PathDoc | null>(null);
  /**
   * The player's exercises chosen for today, built outside the runner
   * (`ChosenTodayParts`, which holds the generator) and handed in through
   * `actions.setChosenParts` (t2e). Every stored key's, whatever its day: today's
   * are picked from them by the plan's own day below.
   */
  const [chosenBuilt, setChosenBuilt] = useState<ChosenParts>(NO_CHOSEN_PARTS);
  // pol4 (t2e L6): the keys the builder last said it resolved; none until it first answers, so today's are pending.
  const [chosenResolved, setChosenResolved] = useState<readonly string[] | "all">([]);
  const chosenStored = useChosenTodayStored();
  /** Today's finisher as stored ("Make this my finisher", c5a1b): read here, written only by a press. */
  const finisherStored = useFinisherStored();
  const { i18n } = useTranslation();
  const packLanguage = i18n.resolvedLanguage ?? i18n.language ?? "en";
  const [progress, setProgress] = useState<PlayerProgress>(NO_PROGRESS);
  const [minutes, setMinutesState] = useState<PlanMinutes>(10);
  const [practiceView, setPracticeViewState] = useState<PracticeView>(DEFAULT_PRACTICE_VIEW);
  const [viewHintSeen, setViewHintSeen] = useState(false);
  /** Whether Yames grades the player: on, off, or ask at the ready screen (`session/grading.ts`). */
  const [grading, setGradingState] = useState<GradingChoice>("ask");
  /**
   * Grading is "ask" and this Session has not been told yet: a Take's ready
   * screen offers a graded Take and "Just play", side by side.
   */
  const [asking, setAsking] = useState(false);
  const askingRef = useRef(asking);
  askingRef.current = asking;
  /** "Remember my choice", under the two buttons. */
  const [askRemember, setAskRemember] = useState(false);
  const askRememberRef = useRef(askRemember);
  askRememberRef.current = askRemember;
  /** "Just play this one": the current Take is ungraded, the next is graded again. */
  const ungradedOnce = useRef(false);
  const [inputStart, setInputStart] = useState<InputStartState>(INPUT_IDLE);
  const inputStartRef = useRef(inputStart);
  inputStartRef.current = inputStart;
  /** A block asked for from the bar while something runs: "Go there?" is on screen. */
  const [jumpAsked, setJumpAsked] = useState<number | null>(null);
  /** The player's band volume, or null for "never set" (the default then depends on the input). */
  const [bandChoice, setBandChoice] = useState<number | null>(null);
  /** The key chosen for an Exercise on its ready screen, by `chosenKeyId` (card #93). */
  const [chosenKeys, setChosenKeys] = useState<Record<string, string>>({});
  const chosenKeysRef = useRef(chosenKeys);
  chosenKeysRef.current = chosenKeys;
  /** The tempo the player set per Exercise (`chosenTempo.ts`, w3-attempt): read once, written by the stepper. */
  const [chosenTempos, setChosenTempos] = useState<ChosenTempos>(() => loadChosenTempos());
  const chosenTemposRef = useRef(chosenTempos);
  chosenTemposRef.current = chosenTempos;
  /** The band on the engine now (a Take's, or the finisher's), for live volume moves. */
  const loadedBand = useRef<SongBacking | null>(null);
  /** The song on the engine is the finisher's, which its step's stop clears. */
  const finisherLoaded = useRef(false);
  /**
   * A Session opened by the tour to show its ready screen (card #50): nothing
   * is subscribed, the coach is not started, the input is not asked for, and
   * the neck is shown whatever view the player keeps. Leaving it (the tour
   * moving on) cancels it like any Session walked away from.
   */
  const [preview, setPreview] = useState(false);
  const previewRef = useRef(false);
  previewRef.current = preview;
  const practiceViewRef = useRef(practiceView);
  practiceViewRef.current = practiceView;
  /**
   * The Take the engine holds, once its song, mix and schedule are loaded.
   * Kept as the Take itself rather than a flag: a new Take (Go again at a new
   * tempo) is unprepared in the very render it appears in, so a quick press of
   * Start or the pedal cannot begin it on the last Take's song while the new
   * one is still loading.
   */
  const [preparedTake, setPreparedTake] = useState<string | null>(null);
  const [engineTrouble, setEngineTrouble] = useState<string | null>(null);
  const [live, setLive] = useState<LiveTake>(NO_LIVE);
  // Stamped once a view opens, so a plan does not rebuild on every second.
  const [planClock, setPlanClock] = useState(() => Date.now());
  /**
   * The one clock "today" is read by (t2eb, review M4): the plan's. Moves it to
   * now when the day has turned (same day: left as it is, no new plan) and
   * returns now. A press on Paths writes today's choice by it, and every move
   * between the learning screens calls it, so Today, Paths and the runner
   * agree on the day. A Session already running keeps its plan: that lives in
   * the run, which never re-plans.
   */
  const todayNow = useCallback((): number => {
    const now = Date.now();
    setPlanClock((prev) => (dayKey(prev) === dayKey(now) ? prev : now));
    return now;
  }, []);
  /** Today's swaps as kept (`session/swap.ts`); undefined until the store has answered. */
  const [swapStored, setSwapStored] = useState<SwapMemory | null | undefined>(undefined);
  /** Today's focus, "mix" or one Path (`focus.ts`), and the Paths switched out of the mix. */
  const [focusStored, setFocusStored] = useState<StoredFocus | null>(null);
  const [offMix, setOffMix] = useState<string[]>([]);

  const latest = useRef(input);
  latest.current = input;
  /** Where this Session was started from (`sessionOrigin`). Set by `begin`. */
  const origin = useRef<MainView>("today");
  const runRef = useRef<RunState>(run);
  runRef.current = run;

  /** One queue for every send to the engine. See the top of this file. */
  const queue = useRef<Promise<unknown>>(Promise.resolve());
  const enqueue = useCallback((work: () => Promise<unknown>) => {
    const next = queue.current.then(work).catch((err) => {
      console.warn("[yames] the session could not reach the engine", err);
    });
    queue.current = next;
    return next;
  }, []);

  /** Which prepare of a Take is the current one: a later one, a demo or a teardown makes it moot. */
  const prepareId = useRef(0);
  /**
   * The last graded Take's pitch-pass serial (`ScorerTakeGrade.notesSerial`),
   * by its row id: what "Hear bar N" asks the engine for (c5b2). Set with the
   * verdict, read in the render the verdict causes.
   */
  const heardOf = useRef<{ takeId: string; serial: number } | null>(null);

  const snapshot = useRef<EngineSnapshot | null>(null);
  /** What the last teardown handed back: a Session begun from the recap keeps it. */
  const restoredTo = useRef<EngineSnapshot | null>(null);
  /**
   * The coach session this Session started, and the end of it while that is
   * still running. A coach session the player already had running is theirs:
   * the Session rides along in it and leaves it running, rather than ending it
   * and writing their own practice into the Session's history row.
   *
   * Read instead of `coach.active`, which is a render behind: pressing Start
   * again right after Exit saw the old session still active, took it for the
   * player's own, and did not start one, and the end then switched the input
   * off (B1). `useSession` runs the end and the start in turn; these only
   * decide whose it is.
   */
  const ownsCoach = useRef(false);
  const coachEnding = useRef<Promise<unknown> | null>(null);

  /**
   * The Session's own hold on the input (owner, beta 6). It used to have
   * none: the input came on as a side effect of the coach session starting,
   * whose failure went to the console, and a Take's Start then did nothing.
   */
  /** Bumped by every ask, so an answer to an older one is dropped. */
  const inputAttempt = useRef(0);
  /** This Session turned the input on: it hands it back when it ends. */
  const turnedOnInput = useRef(false);
  /** The input was on when this Session began. */
  const inputWasOn = useRef(false);
  /** The last ask was refused: no more asking by itself, only from a press. */
  const autoInputFailed = useRef(false);
  const gradingRef = useRef(grading);
  gradingRef.current = grading;
  /**
   * Go again starts the count-in by itself (UX audit SES-4), and so does a
   * Start pressed while the input is still coming on. Either is a request the
   * next ready state answers, not a start on the old Take.
   */
  const autoStart = useRef(false);

  // --- what the store knows ------------------------------------------------
  const loadedRef = useRef(false);
  // rem2c: whether the Takes in `progress` came from a read that answered. A
  // read that failed leaves `[]` there for the plan's sake, and the practice
  // reminder must not take that `[]` for "no Takes" (nor the `[]` a press
  // builds from NO_PROGRESS before the first read lands).
  const [takesKnown, setTakesKnown] = useState(false);
  const refresh = useCallback(async () => {
    let takesAnswered = false;
    const [states, takes, ceilings, unsubscribed] = await Promise.all([
      listPathStates().catch(() => [] as PathStateRow[]),
      listPathTakes(TAKES_TO_READ).then(
        (rows) => {
          takesAnswered = true;
          return rows;
        },
        () => [] as PathTakeRow[],
      ),
      listExerciseCeilings().catch(() => []),
      storeLoad<string[]>(UNSUBSCRIBED_KEY).catch(() => undefined),
    ]);
    setProgress({
      states,
      takes,
      ceilings,
      unsubscribed: Array.isArray(unsubscribed) ? unsubscribed.filter((id) => typeof id === "string") : [],
    });
    setTakesKnown(takesAnswered);
  }, []);

  // The learning side is on screen, or the first-run wizard is asking about it.
  const wantsLearning =
    view === "today" || view === "paths" || view === "progress" || view === "session" || input.preload === true;
  useEffect(() => {
    if (!wantsLearning) return;
    setPlanClock(Date.now());
    if (loadedRef.current) return;
    loadedRef.current = true;
    void refresh();
    void storeLoad<number>(MINUTES_KEY).then((saved) => {
      if (PLAN_MINUTES.includes(saved as PlanMinutes)) setMinutesState(saved as PlanMinutes);
    });
    void storeLoad<string>(PRACTICE_VIEW_KEY)
      .then((saved) => {
        // "tab" is new (2026-11-17); a value this build does not know keeps the default.
        // Nothing is written back: only the player's own choice is stored (w3-neck).
        if (isPracticeView(saved)) setPracticeViewState(saved);
      })
      .catch(() => {});
    void storeLoad<boolean>(VIEW_HINT_KEY).then((seen) => {
      if (seen === true) setViewHintSeen(true);
    });
    void storeLoad<number>(BAND_VOLUME_KEY).then((saved) => {
      setBandChoice(readBandVolume(saved));
    });
    void storeLoad<unknown>(CHOSEN_KEYS_KEY)
      .then((saved) => setChosenKeys(readChosenKeys(saved)))
      .catch(() => {});
    void Promise.all([
      storeLoad<unknown>(GRADING_KEY).catch(() => undefined),
      storeLoad<unknown>(LEGACY_GRADE_KEY).catch(() => undefined),
    ]).then(([saved, legacy]) => setGradingState(readGradingChoice(saved, legacy)));
    void storeLoad<unknown>(SWAPS_KEY)
      .then((saved) => setSwapStored(readSwapMemory(saved)))
      .catch(() => setSwapStored(null));
    void storeLoad<unknown>(FOCUS_KEY)
      .then((saved) => setFocusStored(readStoredFocus(saved)))
      .catch(() => {});
    void storeLoad<unknown>(OFF_MIX_KEY)
      .then((saved) => setOffMix(readOffMix(saved)))
      .catch(() => {});
  }, [wantsLearning, refresh]);
  // Moving between the learning screens (Today to Paths and back) reads the
  // day again: one clock for all of them across midnight (t2eb, review M4).
  useEffect(() => {
    if (wantsLearning) todayNow();
  }, [view, wantsLearning, todayNow]);

  // The packs, in the language on screen: loaded with the learning side, and
  // again when the language changes. Ids and notes are the same in every
  // language, so a plan or a Take in progress keeps its place.
  const packsLanguage = useRef<string | null>(null);
  useEffect(() => {
    if (!wantsLearning || packsLanguage.current === packLanguage) return;
    packsLanguage.current = packLanguage;
    let current = true;
    let done = false;
    void loadAllPacks(packLanguage).then((docs) => {
      done = true;
      if (current) setPaths(docs);
    });
    return () => {
      current = false;
      // Interrupted before it arrived: the next run must load it again.
      if (!done && packsLanguage.current === packLanguage) packsLanguage.current = null;
    };
  }, [wantsLearning, packLanguage]);

  const setMinutes = useCallback((next: PlanMinutes) => {
    setMinutesState(next);
    void storeSave(MINUTES_KEY, next).catch(() => {});
  }, []);

  /** The band's level, per player, kept. `null` gives the choice back to the app (the coach's undo). */
  const setBandVolume = useCallback((next: number | null) => {
    const level = next === null ? null : (readBandVolume(next) ?? 0);
    setBandChoice(level);
    void storeSave(BAND_VOLUME_KEY, level).catch(() => {});
  }, []);

  /**
   * The player's choice about grading, kept. The next Session starts by it; one
   * running now is left as it is (its own buttons change it for itself).
   */
  const setGrading = useCallback((next: GradingChoice) => {
    setGradingState(next);
    gradingRef.current = next;
    void storeSave(GRADING_KEY, next).catch(() => {});
    // The old switch says the same, for a build from before the choice.
    const legacy = legacyGradeFor(next);
    if (legacy !== null) void storeSave(LEGACY_GRADE_KEY, legacy).catch(() => {});
  }, []);

  /** The one-time hint is done with: switched once, or read once. */
  const dismissViewHint = useCallback(() => {
    setViewHintSeen((seen) => {
      if (!seen) void storeSave(VIEW_HINT_KEY, true).catch(() => {});
      return true;
    });
  }, []);

  const setPracticeView = useCallback(
    (next: PracticeView) => {
      setPracticeViewState(next);
      void storeSave(PRACTICE_VIEW_KEY, next).catch(() => {});
      dismissViewHint();
    },
    [dismissViewHint],
  );

  const myPaths = useMemo(() => playerPaths(paths, progress), [paths, progress]);
  // What Today plans from: the daily mix, or the one Path chosen for today.
  // A focus is for the day it was chosen on: on the plan's next day, the mix.
  const today = useMemo(
    () => todayPathsOf(myPaths, offMix, focusOn(focusStored, planClock)),
    [myPaths, offMix, focusStored, planClock],
  );
  const todayFocus = today.focus;

  // The swaps as they stand today: yesterday's become this plan's penalty.
  const swapMemory = useMemo(() => swapMemoryOn(swapStored ?? null, planClock), [swapStored, planClock]);
  // A new day changed what is kept: write it down, once the store has answered.
  useEffect(() => {
    if (swapStored === undefined) return;
    if (swapStored?.day === swapMemory.day) return;
    if (swapStored === null && swapMemory.swaps.length === 0 && swapMemory.avoid === null) return;
    setSwapStored(swapMemory);
    void storeSave(SWAPS_KEY, swapMemory).catch(() => {});
  }, [swapStored, swapMemory]);
  const swapContext = useMemo(
    () => ({ paths: myPaths, allPaths: paths, progress, now: planClock }),
    [myPaths, paths, progress, planClock],
  );
  // The exercises the player added to today (t2e), on the plan's own day: the
  // same list goes to every plan below, so Today, the coach's preview, "5 more
  // minutes" and the recap never disagree.
  const chosenToday = useMemo(
    () => chosenForToday(chosenBuilt, chosenKeysOn(chosenStored, planClock)),
    [chosenBuilt, chosenStored, planClock],
  );
  const chosen = chosenToday.parts;
  // Today's finisher (c5a1b), on the plan's own day, and only while its jam is in
  // the library: every plan below gets the same one, as with `chosen`.
  const jamLibrary = input.jams;
  const finisherFound = useMemo(
    () => finisherInLibrary(finisherOn(finisherStored, planClock), jamLibrary),
    [finisherStored, planClock, jamLibrary],
  );
  // By value: a library saved again with the same jam does not re-plan.
  const finisherJamId = finisherFound?.jamId ?? null;
  const finisherTitle = finisherFound?.title ?? null;
  const finisher = useMemo(
    () => (finisherJamId !== null && finisherTitle !== null ? { jamId: finisherJamId, title: finisherTitle } : null),
    [finisherJamId, finisherTitle],
  );
  const basePlan: SessionPlan = useMemo(
    () =>
      planSession({
        minutes,
        now: planClock,
        paths: today.paths,
        progress,
        avoid: avoidSet(swapMemory),
        ungraded: grading === "off",
        ...(today.focusedPath ? { focused: true } : {}),
        chosen,
        finisher,
      }),
    [minutes, planClock, today, progress, swapMemory, grading, chosen, finisher],
  );
  // Swaps belong to the plan they were made in: another focus, another plan.
  const todaySwaps = useMemo(() => swapsIn(swapMemory, todayFocus), [swapMemory, todayFocus]);
  // The tempos the player set last time (w3-attempt): Today shows the tempo the Session will start at.
  const plan: SessionPlan = useMemo(
    () => withRememberedTempos(applySwaps(basePlan, todaySwaps, swapContext), chosenTempos, progress),
    [basePlan, todaySwaps, swapContext, chosenTempos, progress],
  );
  /**
   * Today's plan as it would be with other minutes or another focus, built the
   * way `plan` is and changing nothing (the coach's `set_minutes` / `set_focus`
   * proposal draws it before the player presses). A new focus takes its
   * swaps with it, as `setTodayFocus` does.
   */
  const previewPlan = useCallback(
    (change: { minutes?: PlanMinutes; focus?: TodayFocus }): SessionPlan => {
      const next = change.focus === undefined ? today : todayPathsOf(myPaths, offMix, readFocus(change.focus));
      const base = planSession({
        minutes: change.minutes ?? minutes,
        now: planClock,
        paths: next.paths,
        progress,
        avoid: avoidSet(swapMemory),
        ungraded: grading === "off",
        ...(next.focusedPath ? { focused: true } : {}),
        chosen,
        finisher,
      });
      return withRememberedTempos(applySwaps(base, swapsIn(swapMemory, next.focus), swapContext), chosenTempos, progress);
    },
    [today, myPaths, offMix, minutes, planClock, progress, swapMemory, grading, swapContext, chosen, finisher, chosenTempos],
  );

  /** What Today's row `index` can be swapped for (owner, 2026-11-18). */
  const swapOptionsAt = useCallback(
    (index: number, choice: SwapChoice): SwapOptions => swapOptions(plan, index, choice, swapContext),
    [plan, swapContext],
  );
  const keepSwaps = useCallback((next: SwapMemory) => {
    setSwapStored(next);
    void storeSave(SWAPS_KEY, next).catch(() => {});
  }, []);

  /** Today's focus: the mix, or one subscribed Path. The plan is rebuilt and its swaps go. */
  const setTodayFocus = useCallback(
    (next: TodayFocus) => {
      const focus = readFocus(next);
      // Stamped with the plan's own day, so it lapses when the plan's day does.
      const kept = storedFocus(focus, planClock);
      setFocusStored(kept === MIX ? null : kept);
      void storeSave(FOCUS_KEY, kept).catch(() => {});
      if (focus !== todayFocus) keepSwaps(withScope(swapMemory, focus));
    },
    [todayFocus, swapMemory, keepSwaps, planClock],
  );

  /** "In my daily mix" on one subscribed Path. Its progress stays either way. */
  const setInMix = useCallback((pathId: string, inMix: boolean) => {
    setOffMix((off) => {
      if (off.includes(pathId) !== inMix) return off;
      const next = inMix ? off.filter((id) => id !== pathId) : [...off, pathId];
      void storeSave(OFF_MIX_KEY, next).catch(() => {});
      return next;
    });
  }, []);
  /** Row `index` plays `replacement` today, in the same minutes. */
  const confirmSwap = useCallback(
    (index: number, replacement: PlanStep) => {
      const shown = plan.steps[index];
      const base = shown ? basePlan.steps.find((s) => s.id === shown.id) : undefined;
      const from = base ? refOf(base) : null;
      const now = shown ? refOf(shown) : null;
      const to = refOf(replacement);
      if (!shown || !from || !now || !to || replacement.id !== shown.id) return;
      // Back to what the planner had: that is no swap at all.
      if (from.pathId === to.pathId && from.exerciseId === to.exerciseId) {
        keepSwaps(forgetSwap(withScope(swapMemory, todayFocus), shown.id));
        return;
      }
      keepSwaps(rememberSwap(withScope(swapMemory, todayFocus), shown.id, from, to, now));
    },
    [plan, basePlan, swapMemory, keepSwaps, todayFocus],
  );
  /** Row `index` back as the planner had it. */
  const undoSwap = useCallback(
    (index: number) => {
      const shown = plan.steps[index];
      if (shown) keepSwaps(forgetSwap(withScope(swapMemory, todayFocus), shown.id));
    },
    [plan, swapMemory, keepSwaps, todayFocus],
  );

  // --- what is on the stage ------------------------------------------------
  const step = currentStep(run);
  // A custom Exercise (My exercises) is played from a one-Step document of its
  // own, held here for the Session it was started for; never in `paths`. The
  // last one played and every one built for today's choice share one document
  // (`customDocOf`), whatever the day, so a part already in a Session keeps
  // resolving after midnight.
  const runPaths = useMemo(() => {
    const custom = customDocOf([...(customPath ? [customPath] : []), ...chosenBuilt.parts.map((p) => p.path)]);
    return custom ? [...paths, custom] : paths;
  }, [paths, customPath, chosenBuilt]);
  const current = useMemo(() => exerciseOf(step, runPaths), [step, runPaths]);

  const take: TakePlan | null = useMemo(() => {
    if (!current) return null;
    // A metronome step shows its Exercise at its own tempo, and is not a Take.
    const bpm =
      run.bpm || (step?.kind === "metronome" ? step.bpm : step?.kind === "jam" ? (step.bpm ?? 0) : 0);
    // A warm-up carries a variant too, so its notes change from Session to Session.
    const variantSeed = seedOf(step);
    return bpm > 0 ? buildTake(current.path, current.exercise, bpm, variantSeed) : null;
    // `run.bpm`, the Exercise and its variant are the whole of what a Take is built from.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [current, run.bpm, seedOf(step)]);
  // Which Take of this step it is: Go again at the same tempo is the same
  // notes, and still a new Take that has to be loaded before it can start.
  const takeRef = useRef(take);
  takeRef.current = take;

  // The view hint is shown on a warm-up with an Exercise: once one is over, it has been read.
  const hintPhase = useRef(run.phase);
  useEffect(() => {
    if (hintPhase.current === "timed" && run.phase !== "timed" && takeRef.current) dismissViewHint();
    hintPhase.current = run.phase;
  }, [run.phase, dismissViewHint]);
  const takeNumber = `${run.stepIndex}|${run.takes}`;
  /**
   * Practice tries dropped this Session (w3-attempt). A try counts no Take, so
   * `takeNumber` stays; the Take after it is still a new one to load (its
   * schedule went with the try's stop), and a Start must wait for that.
   */
  const [drops, setDrops] = useState(0);
  const preparedKey = `${takeNumber}#${drops}`;
  const prepared = take !== null && preparedTake === takeKey(take, preparedKey);
  // What the recording session is told the Take is (card #109): read when it
  // is loaded, from this render.
  const captureStepRef = useRef<{ stepId?: string; stepKind?: string; variantSeed: number | null; ungraded: boolean; takeNumber: string }>({
    variantSeed: null,
    ungraded: false,
    takeNumber,
  });
  captureStepRef.current = {
    ...(step ? { stepId: step.id, stepKind: step.kind } : {}),
    variantSeed: seedOf(step),
    ungraded: grading === "off" || ungradedOnce.current,
    takeNumber,
  };

  const onExercise = step?.kind === "exercise";
  // A graded Take on a microphone starts with the band off (see `bandVolumeFor`).
  const bandVolume = bandVolumeFor(bandChoice, input.directInput === true, onExercise);
  const bandVolumeRef = useRef(bandVolume);
  bandVolumeRef.current = bandVolume;

  const canPlayAlong = useMemo(() => {
    if (!current || step?.kind !== "exercise" || !["focus", "next", "recap", "review"].includes(step.role)) return false;
    const { path } = current;
    const chosen = chosenLevelOf(progress, path);
    const level = levelOfStep(path, step.stepId)?.id ?? path.level;
    return path.id !== CUSTOM_PATH_ID && level === "beginner" && (!chosen || chosen.id === "beginner");
  }, [current, step, progress]);

  // Listen first (card #28): Watch with Sound plays one pass on the engine.
  // While it has the engine (`demoOn`) the transport is the demo's, never a Take's.
  const listen = useListenDemo({
    enqueue,
    isPlaying,
    take,
    ready: !!take && ((run.phase === "ready" && onExercise) || run.phase === "timedReady"),
    canPlayAlong,
    shown: view === "session",
    instrument: input.state.instrument,
    lineup: input.lineup,
    bandVolume,
    onTakeOff: () => {
      // The Take's song is about to leave the engine: it is not prepared now,
      // and a prepare still in the queue must not say it is.
      prepareId.current += 1;
      setPreparedTake(null);
      loadedBand.current = null;
    },
  });
  // "Hear bar N: yours, then the demo" (c5b2), on a result. Called here, ahead
  // of the loop's and the prepare's effects: leaving the result stops it in
  // the queue before anything those send can start the transport.
  const lastOutcome = run.outcomes.length > 0 ? run.outcomes[run.outcomes.length - 1] : null;
  const resultTakeId = run.phase === "result" ? (lastOutcome?.takeId ?? null) : null;
  const hear = useHearBack({
    enqueue,
    isPlaying,
    phase: run.phase,
    takeId: resultTakeId,
    serial: resultTakeId !== null && heardOf.current?.takeId === resultTakeId ? heardOf.current.serial : null,
    take: take && lastOutcome && take.bpm === lastOutcome.bpm ? take : null,
    shown: view === "session",
    instrument: input.state.instrument,
    lineup: input.lineup,
    bandVolume,
    onTakeOff: () => {
      prepareId.current += 1;
      setPreparedTake(null);
      loadedBand.current = null;
    },
  });
  const demoOn = listen.active || hear.active;
  // The "played" clock leaves out the time the demo played (acceptance 5, P2-11).
  const [demoClock, setDemoClock] = useState<DemoClock>(NO_DEMO);
  useEffect(() => {
    setDemoClock((c) => demoEdge(c, listen.playing, Date.now(), runRef.current.startedAt));
  }, [listen.playing]);

  /**
   * The Session's stretches of playing (w3-attempt-recap): a Take with its
   * count-in and its scoring, a practice try, a timed step from Start to its
   * pause or end, a loop. Not a demo (Hear it first, hear-back, a preview):
   * a demo is not practice (P2-11), though it may sit in a counted gap like
   * any pause. Edges only, in a ref: nothing per beat,
   * nothing in the audio path. `countedSessionMs` turns them into the time the
   * recap shows and `sessionLog` records for Progress.
   */
  const activity = useRef<{ startedAt: number; spans: ActivitySpan[]; since: number | null }>({
    startedAt: 0,
    spans: [],
    since: null,
  });
  const active =
    run.phase === "playing" ||
    run.phase === "listening" ||
    run.phase === "looping" ||
    (run.phase === "timed" && !run.paused && !run.ended);
  /** The time this Session counts if it ends at `end`: a stretch still running ends there. */
  const countedAt = useCallback((end: number): number => {
    const a = activity.current;
    const spans = a.since === null ? a.spans : [...a.spans, { start: a.since, end }];
    return countedSessionMs({ start: a.startedAt, end, spans });
  }, []);
  /** Write what the Session counts, ending at `end` (never for the tour's look). */
  const recordSession = useCallback(
    (end: number) => {
      const a = activity.current;
      if (previewRef.current || a.startedAt === 0) return;
      const countedMs = countedAt(end);
      if (countedMs > 0) saveRecordedSession({ start: a.startedAt, end, countedMs });
    },
    [countedAt],
  );
  useEffect(() => {
    const a = activity.current;
    if (run.phase === "idle") return;
    if (a.startedAt !== run.startedAt) activity.current = { startedAt: run.startedAt, spans: [], since: null };
    const b = activity.current;
    // On the recap the Session ended at the recap's clock: the stretch ends there too.
    const now = run.phase === "recap" ? run.now : Date.now();
    if (active && b.since === null) b.since = now;
    else if (!active && b.since !== null) {
      b.spans.push({ start: b.since, end: Math.max(b.since, now) });
      b.since = null;
      // Kept up to date as it goes, so a crash or a closed window loses no more than the tail.
      if (run.phase !== "recap") recordSession(now);
    }
  }, [active, run.phase, run.startedAt, run.now, recordSession]);
  // The window closed mid-Session: what it counted so far, to now.
  useEffect(() => {
    const flush = () => {
      const phase = runRef.current.phase;
      if (phase !== "idle" && phase !== "recap") recordSession(Date.now());
    };
    window.addEventListener("pagehide", flush);
    return () => window.removeEventListener("pagehide", flush);
  }, [recordSession]);
  // A move of the slider (or the input changing) is heard at once, on the band loaded now.
  useEffect(() => {
    void enqueue(async () => {
      const band = loadedBand.current;
      if (band) await setSongMix(takeMix(band, bandVolumeRef.current, DEFAULT_MIX_SETTING.mix.click));
    });
  }, [bandVolume, enqueue]);

  // --- the loop (DESIGN 4.2, "Loop a bar") ---------------------------------
  // A bar or two of this Exercise on repeat, slow and ungraded. Its sound is
  // the engine's until it has really stopped after the loop: until then a
  // Take's edge, its attempt and its lights are not this.
  const loopNow = run.loop;
  const loopPlan = useMemo(
    () =>
      loopNow && current
        ? buildLoop(current.path, current.exercise, loopNow.bpm, loopNow.variantSeed, loopNow.fromBar, loopNow.toBar)
        : null,
    [loopNow, current],
  );
  const [loopEngaged, setLoopEngaged] = useState(false);
  useEffect(() => {
    if (run.phase === "looping") setLoopEngaged(true);
    else if (!isPlaying) setLoopEngaged(false);
  }, [run.phase, isPlaying]);
  const loopSound = run.phase === "looping" || loopEngaged;

  const attempt = useSongAttempt({
    score: onExercise && take ? take.score : null,
    scoreId: null,
    range: take?.range ?? { startBar: 0, endBar: 0 },
    loop: false,
    tempoPercent: 100,
    bpm: take?.bpm ?? 120,
    // Only a Take's own edge. A warm-up's click stopping is not a pass, nor a
    // demo, nor a loop.
    isPlaying: isPlaying && onExercise && !demoOn && !loopSound,
    listening,
  });

  const lights = useLiveNoteLights({
    schedule: onExercise ? (take?.schedule ?? null) : null,
    beatInRange: beat && !beat.songCountIn ? beat.songTick / 960 : 0,
    isPlaying: isPlaying && onExercise && !demoOn && !loopSound,
    bpm: take?.bpm,
  });

  // --- entering a step -----------------------------------------------------
  const stopTimed = useCallback(
    (kind: PlanStep["kind"] | null) =>
      enqueue(async () => {
        await setPlaying(false).catch(() => {});
        if (kind === "jam") {
          await clearJam(null);
          // The finisher plays its band as a song. Only its own: a Take that
          // was queued ahead of this stop has already replaced it.
          if (finisherLoaded.current) {
            finisherLoaded.current = false;
            await clearSong().catch(() => {});
            loadedBand.current = null;
          }
        }
        if (kind === "drill") await stopSpeedRamp().catch(() => {});
      }),
    [enqueue],
  );

  /** The timed transport we own, including while it is held. */
  const lastEntered = useRef<{
    index: number;
    kind: PlanStep["kind"];
    runs: number;
    paused: boolean;
    bpm: number;
  } | null>(null);

  /**
   * The loop's rounds as the scorer's live verdicts count them, for the one
   * line after it. Only when it is graded and the input is on: with grading
   * off nothing is listened to and nothing is said.
   */
  const loopRounds = useRef(new Map<number, LoopRound>());
  const loopOnsets = useRef(0);
  const loopGraded = useRef(false);

  /**
   * A loop onto the engine: the bars on repeat as Songs loops a passage
   * (`buildTransport` with `loops`), the band under it, and the scorer's
   * schedule without pass marks when it is graded, for the early / late strip.
   * Again from the top when its tempo moves.
   */
  useEffect(() => {
    if (run.phase !== "looping" || !loopPlan) return;
    const plan = loopPlan;
    const graded = !runRef.current.ungraded && latest.current.listening;
    loopGraded.current = graded;
    loopRounds.current = new Map();
    loopOnsets.current = plan.schedule.onsets.length;
    setLive(NO_LIVE);
    // The Take's song leaves the engine: it is loaded again after the loop.
    prepareId.current += 1;
    setPreparedTake(null);
    void enqueue(async () => {
      await setPlaying(false).catch(() => {});
      await whenScheduleFree();
      await clearScoreSchedule().catch(() => {});
      if (runRef.current.phase !== "looping") return;
      try {
        const importer = await import("../../../songs/import");
        const transport = importer.buildTransport(plan.score, plan.range, {
          loops: true,
          tempoPercent: 100,
          countInBars: TAKE_COUNT_IN_BARS,
          startTick: 0,
        });
        const band = buildTakeBand(plan.exercise, plan.bars, plan.bpm, latest.current.lineup ?? GUITAR_BAND);
        finisherLoaded.current = false;
        await loadSong(transport, band);
        loadedBand.current = band;
        await setSongMix(
          band
            ? takeMix(band, bandVolumeRef.current, DEFAULT_MIX_SETTING.mix.click)
            : engineMix(DEFAULT_MIX_SETTING, 0),
        );
        // No pass marks: nothing in a loop is graded (Songs loads it so).
        if (graded) await loadScoreSchedule(plan.schedule);
        if (runRef.current.phase !== "looping") return;
        await setPlaying(true);
      } catch (err) {
        console.warn("[yames] the loop would not load", err);
        setEngineTrouble(typeof err === "string" ? err : "load");
      }
    });
  }, [run.phase, loopPlan, enqueue]);

  /** Leaving a loop, however it is left: its sound stops and its schedule goes. */
  const wasLooping = useRef(false);
  useEffect(() => {
    const was = wasLooping.current;
    wasLooping.current = run.phase === "looping";
    if (!was || run.phase === "looping") return;
    void enqueue(async () => {
      await setPlaying(false).catch(() => {});
      await whenScheduleFree();
      await clearScoreSchedule().catch(() => {});
      loadedBand.current = null;
    });
  }, [run.phase, enqueue]);

  /** The loop's live verdicts: the strip, and the rounds for the line after it. */
  useEffect(() => {
    if (run.phase !== "looping") return;
    const off = onScoreOnset((onset) => {
      const round = loopRounds.current.get(onset.pass) ?? { seen: 0, missed: 0 };
      loopRounds.current.set(onset.pass, {
        seen: round.seen + 1,
        missed: round.missed + (onset.state === "miss" ? 1 : 0),
      });
      const deviation = onset.deviationMs;
      if (onset.state !== "hit" || deviation === null) return;
      setLive((now) => ({ ...now, deviations: [...now.deviations, deviation].slice(-STRIP_NOTES) }));
    });
    return () => {
      void off.then((fn) => fn()).catch(() => {});
    };
  }, [run.phase]);

  /** Get a Take onto the engine: the song, the mix, then the schedule. Again once a demo lets go. */
  useEffect(() => {
    if (run.phase !== "ready" || !take || !onExercise || demoOn) return;
    const mine = ++prepareId.current;
    setPreparedTake(null);
    setEngineTrouble(null);
    setLive(NO_LIVE);
    void enqueue(async () => {
      try {
        const importer = await import("../../../songs/import");
        const transport = importer.buildTransport(take.score, take.range, {
          loops: false,
          tempoPercent: 100,
          countInBars: TAKE_COUNT_IN_BARS,
          startTick: 0,
        });
        // The band the Exercise asks for, in the song itself: one transport,
        // one clock, and none of its notes in the schedule the scorer reads.
        const band = buildTakeBand(take.exercise, take.bars, take.bpm, latest.current.lineup ?? GUITAR_BAND);
        finisherLoaded.current = false;
        // A "Hear it" preview let go as the Session opened: its clear lands first (hear1).
        await whenHearFree();
        await loadSong(transport, band);
        loadedBand.current = band;
        await setSongMix(
          band
            ? takeMix(band, bandVolumeRef.current, DEFAULT_MIX_SETTING.mix.click)
            : engineMix(DEFAULT_MIX_SETTING, 0),
        );
        // Not under a stop still being graded (a Songs pass, or this
        // Session's last Take): its clear, coming after, would wipe this one.
        await whenScheduleFree();
        const where = captureStepRef.current;
        setTakeContext({
          kind: "take",
          mode: where.ungraded ? "ungraded" : "graded",
          pathId: take.pathId,
          exerciseId: take.exercise.id,
          ...(where.stepId ? { stepId: where.stepId, stepKind: where.stepKind } : {}),
          variantSeed: where.variantSeed,
          takeNumber: where.takeNumber,
          bpm: take.bpm,
          bars: take.bars,
          countInBars: TAKE_COUNT_IN_BARS,
        });
        await loadScoreSchedule(take.schedule, take.exercise.passBars, take.pitches, take.details);
        if (prepareId.current === mine) setPreparedTake(takeKey(take, preparedKey));
      } catch (err) {
        if (prepareId.current !== mine) return;
        setEngineTrouble(typeof err === "string" ? err : "load");
      }
    });
    // `drops`: a try dropped from `playing` comes back to this same `ready`, and loads again.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [run.phase, take, onExercise, enqueue, demoOn, drops]);

  const loadFinisher = useCallback(async (finisher: TakePlan, preservePosition: boolean) => {
    const band = buildTakeBand(finisher.exercise, finisher.bars, finisher.bpm, latest.current.lineup ?? GUITAR_BAND);
    if (!band) return false;
    const importer = await import("../../../songs/import");
    const transport = importer.buildTransport(finisher.score, finisher.range, {
      loops: true,
      tempoPercent: 100,
      countInBars: TAKE_COUNT_IN_BARS,
      startTick: 0,
    });
    await loadSong(transport, band, preservePosition);
    finisherLoaded.current = true;
    loadedBand.current = band;
    await setSongMix(takeMix(band, bandVolumeRef.current, DEFAULT_MIX_SETTING.mix.click));
    return true;
  }, []);

  /** Only Start and Restart create a fresh transport. */
  useEffect(() => {
    if (run.phase !== "timed" || !step || run.ended) return;
    const entered = lastEntered.current;
    if (entered?.index === run.stepIndex && entered.runs === run.runs) return;
    lastEntered.current = { index: run.stepIndex, kind: step.kind, runs: run.runs, paused: false, bpm: run.bpm };
    const { jams, lineup, state } = latest.current;
    const finisher = step.kind === "jam" ? takeRef.current : null;
    // The player's tempo (- / + on the ready screen or while paused), else the step's.
    const bpmNow = run.bpm;
    void enqueue(async () => {
      await setPlaying(false).catch(() => {});
      // A Restart of a ramp: from its first rung again.
      if (step.kind === "drill") await stopSpeedRamp().catch(() => {});
      // After any stop still being graded against it (`scheduleHold.ts`).
      await whenScheduleFree();
      await clearScoreSchedule().catch(() => {});
      await clearSong().catch(() => {});
      finisherLoaded.current = false;
      loadedBand.current = null;
      await clearJam(null);
      if (step.kind === "metronome") {
        await setBpm(bpmNow > 0 ? bpmNow : step.bpm).catch(() => {});
        await setFreeMode(false).catch(() => {});
        await setBeatGroups([4]).catch(() => {});
        await setSubdivision(step.subdivision as Subdivision).catch(() => {});
        await setPlaying(true).catch(() => {});
      } else if (step.kind === "jam" && step.exerciseId && finisher) {
        // The finisher: its Exercise over the band it asks for, looping, at a
        // tempo already passed. Nothing is scheduled for the scorer: ungraded.
        try {
          if (await loadFinisher(finisher, false)) {
            await setPlaying(true).catch(() => {});
            return;
          }
        } catch (err) {
          console.warn("[yames] the finisher's band would not load; the jam plays instead", err);
        }
        const first = jams[0];
        if (!first) return;
        const jam = step.bpm ? { ...first, bpm: bpmNow || step.bpm } : first;
        pushJam(jam, compileJam(jam, { formBar: 0, lineup }));
        await setPlaying(true).catch(() => {});
      } else if (step.kind === "jam") {
        // The player's own finisher (c5a1b): that jam, as saved. Deleted since the
        // plan was made, the band plays the library's first, as a plain jam block does.
        const first = (step.jamId ? jams.find((j) => j.id === step.jamId) : undefined) ?? jams[0];
        if (!first) return;
        // The finisher plays at a tempo already passed on its Exercise.
        const jam = step.bpm ? { ...first, bpm: bpmNow || step.bpm } : first;
        pushJam(jam, compileJam(jam, { formBar: 0, lineup }));
        await setPlaying(true).catch(() => {});
      } else if (step.kind === "drill") {
        const ramp = state.speedRamp;
        await configureSpeedRamp({
          startBpm: step.startBpm,
          targetBpm: step.targetBpm,
          increment: ramp.increment,
          decrement: ramp.decrement,
          barsPerStep: ramp.barsPerStep,
          beatsPerBar: ramp.beatsPerBar,
          mode: ramp.mode,
          cyclic: ramp.cyclic,
          warmupBeats: ramp.warmupBeats,
          aggressiveness: ramp.aggressiveness,
        }).catch(() => {});
        await startSpeedRamp().catch(() => {});
      }
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [run.phase, run.stepIndex, run.ended, run.runs, step, enqueue, loadFinisher]);

  /** Apply changes in order, with any finisher tempo edit inside the hold. */
  useEffect(() => {
    if (run.phase !== "timed" || run.ended) return;
    const entered = lastEntered.current;
    if (!entered || entered.index !== run.stepIndex || entered.runs !== run.runs) return;
    const { paused, bpm } = run;
    const holdChanged = paused !== entered.paused;
    const tempoChanged = bpm !== entered.bpm;
    if (!holdChanged && !tempoChanged) return;
    entered.paused = paused;
    entered.bpm = bpm;
    const finisher = step?.kind === "jam" ? takeRef.current : null;
    void enqueue(async () => {
      try {
        if (holdChanged && paused) {
          try {
            await setTimedTransportPaused(true);
          } catch (err) {
            // The engine refuses a hold while a graded schedule or a take is
            // armed. The audio plays on, so the screen must not say paused;
            // marked first so the resume below asks the engine for nothing.
            console.warn("[yames] the engine would not hold this step", err);
            if (lastEntered.current === entered && entered.paused) {
              entered.paused = false;
              dispatch({ type: "resume", now: Date.now() });
            }
          }
        }
        if (tempoChanged && bpm > 0) {
          if (finisher && finisherLoaded.current) await loadFinisher(finisher, true);
          else await setBpm(bpm);
        }
      } finally {
        if (holdChanged && !paused) await setTimedTransportPaused(false);
      }
    });
  }, [run.phase, run.stepIndex, run.runs, run.paused, run.ended, run.bpm, step, enqueue, loadFinisher, dispatch]);

  /** Leaving or finishing a timed step releases its transport, even if paused. */
  useEffect(() => {
    const entered = lastEntered.current;
    if (!entered) return;
    if (run.phase === "timed" && entered.index === run.stepIndex && !run.ended) return;
    lastEntered.current = null;
    void stopTimed(entered.kind);
  }, [run.phase, run.stepIndex, run.ended, stopTimed]);

  // --- the clock -----------------------------------------------------------
  const running = run.phase !== "idle" && run.phase !== "recap";
  useEffect(() => {
    if (!running) return;
    const timer = setInterval(() => dispatch({ type: "tick", now: Date.now() }), TICK_MS);
    return () => clearInterval(timer);
  }, [running]);

  // --- a Take's edges ------------------------------------------------------
  const wasPlaying = useRef(false);
  const barsReached = useRef(0);
  /** The piece played to its end and stopped itself, rather than being stopped. */
  const playedOut = useRef(false);
  /** When the Take on the stage started, for its row in the history. */
  const takeStartedAt = useRef(0);
  /**
   * The player asked this Take to stop (Stop, Space, Enter, K, Escape, the
   * pedal, Restart, a block jumped to): its end is a practice try, dropped
   * (w3-attempt, design §1). Unset, the engine stopped it by itself: the song
   * played to its end. Read at the falling edge, not `playedOut`: the engine
   * sends `state-changed` (not playing) BEFORE `jam-ended`, so at the edge
   * `playedOut` may not be known yet, and the listener for it goes with `playing`.
   */
  const stopAsked = useRef(false);
  /** The engine's beat says it is still in the count-in. */
  const countingIn = useRef(false);
  const liveRef = useRef(live);
  liveRef.current = live;
  useEffect(() => {
    const was = wasPlaying.current;
    wasPlaying.current = isPlaying;
    // A listen demo's start is not a Take's (`useListenDemo`).
    if (isPlaying && !was && run.phase === "ready" && onExercise && !demoOn) {
      barsReached.current = 0;
      playedOut.current = false;
      stopAsked.current = false;
      countingIn.current = true;
      takeStartedAt.current = Date.now();
      dispatch({ type: "takeStarted", now: takeStartedAt.current });
    } else if (!isPlaying && was && run.phase === "playing") {
      const asked = stopAsked.current && !playedOut.current;
      stopAsked.current = false;
      if (!asked) {
        // Played to its end: scored, as it always was.
        dispatch({ type: "takeStopped", now: Date.now() });
        return;
      }
      // A practice try: nothing scored, saved or counted. The scorer's settle
      // for it lands on a ready screen (or is dropped by the next Take's
      // start, `useSongAttempt`'s generation) and the verdict ignores it.
      const heard = liveRef.current;
      const scored = heard.heard + heard.missed;
      setDrops((n) => n + 1);
      dispatch({
        type: "takeAbandoned",
        bars: countingIn.current ? 0 : barsReached.current,
        totalBars: takeRef.current?.bars ?? 0,
        heardPct: scored > 0 ? heard.heard / scored : null,
        lean: leanOfDeviations(heard.deviations),
        now: Date.now(),
      });
    }
  }, [isPlaying, run.phase, onExercise, demoOn]);

  // A piece that plays to its end stops itself, and says so here. The stop is
  // idempotent, and a toggle would start the click again (`useJamSession`).
  useEffect(() => {
    if (run.phase !== "playing") return;
    const off = onJamEnded(() => {
      playedOut.current = true;
      void setPlaying(false).catch(() => {});
    });
    return () => {
      void off.then((fn) => fn()).catch(() => {});
    };
  }, [run.phase]);

  // What the running screen shows. Provisional, like the lights: the verdict
  // after the Take is the authority, and it can revise the last bar of this.
  useEffect(() => {
    if (run.phase !== "playing") return;
    const off = onScoreOnset((onset) => {
      setLive((now) => {
        const deviation = onset.deviationMs;
        return {
          ...now,
          heard: now.heard + (onset.state === "hit" ? 1 : 0),
          missed: now.missed + (onset.state === "miss" ? 1 : 0),
          deviations:
            onset.state === "hit" && deviation !== null
              ? [...now.deviations, deviation].slice(-STRIP_NOTES)
              : now.deviations,
        };
      });
    });
    return () => {
      void off.then((fn) => fn()).catch(() => {});
    };
  }, [run.phase]);

  useEffect(() => {
    if (run.phase !== "playing" || !beat) return;
    countingIn.current = beat.songCountIn;
    const bars = beat.songCountIn || beat.songBar === null ? 0 : beat.songBar + 1;
    if (bars > barsReached.current) barsReached.current = bars;
    setLive((now) => {
      const finished = Math.max(0, barsReached.current - 1);
      return now.bars === finished && now.countingIn === beat.songCountIn
        ? now
        : { ...now, bars: finished, countingIn: beat.songCountIn };
    });
  }, [run.phase, beat]);

  // --- the verdict ---------------------------------------------------------
  const settledSeen = useRef(attempt.settled);
  useEffect(() => {
    if (attempt.settled === settledSeen.current) return;
    settledSeen.current = attempt.settled;
    const state = runRef.current;
    const stepNow = currentStep(state);
    if (state.phase !== "listening" || !current || !stepNow || stepNow.kind !== "exercise") return;

    const played = take?.bars ?? 0;
    // Played without grading (owner, 2026-11-18): practice, kept as such.
    // Minutes and Takes count it; nothing about the bar moves.
    if (state.ungraded) {
      const barsPlayed = playedOut.current ? played : Math.min(played, Math.max(0, barsReached.current - 1));
      const quiet: TakeMeasures = { ...measureTake(null, { barsPlayed }), caught: false };
      const { path, step: pathStep, exercise } = current;
      const now = Date.now();
      const row: PathTakeRow = {
        id: newAttemptId(),
        pathId: path.id,
        stepId: pathStep.id,
        exerciseId: exercise.id,
        startedAt: takeStartedAt.current || now,
        bpm: state.bpm,
        bars: barsPlayed,
        caught: false,
        passed: false,
        ...(stepNow.variantSeed === null ? {} : { variantSeed: stepNow.variantSeed }),
        facts: {
          measures: quiet,
          verdict: "ungraded",
          ungraded: state.ungraded,
          session: state.startedAt,
          role: stepNow.role,
          reason: stepNow.why.code,
          newClean: false,
          view: practiceViewRef.current,
        } satisfies TakeFacts & { view: string },
      };
      dispatch({
        type: "takeResult",
        now,
        outcome: {
          stepId: stepNow.id,
          exerciseId: exercise.id,
          title: exercise.title,
          bpm: state.bpm,
          takeNumber: state.takes + 1,
          measures: quiet,
          grade: UNGRADED_GRADE,
          previousValue: null,
          cleanBefore: shownCleanTempoOf(progress, path.id, exercise.id),
          takeId: row.id,
          ungraded: state.ungraded,
        },
      });
      setProgress((p) => ({ ...p, takes: [row, ...p.takes] }));
      // No clean tempo with it, ever.
      void savePathTake(row, null).catch((err) => {
        console.warn("[yames] could not keep the Take", err);
      });
      return;
    }
    const measures: TakeMeasures = measureTake(attempt.review?.segment ?? null, {
      // Played to the end, the engine stopped itself on the last bar's line and
      // every bar is finished. Stopped early, the bar it stopped in is not.
      barsPlayed: playedOut.current
        ? played
        : Math.min(played, Math.max(0, barsReached.current - 1)),
      // A silent Take has no segment; the scorer still answers for it.
      grade: attempt.lastGrade,
    });
    const bpm = state.bpm;
    const grade = gradeTake(current.exercise, bpm, measures);
    const { path, step: pathStep, exercise } = current;
    const earlier = takesOf(progress, path.id, exercise.id);
    const metric = grade.headline?.metric;
    const cleanBefore = cleanTempoOf(progress, path.id, exercise.id);
    const now = Date.now();
    const raised = raisesCleanTempo(cleanBefore, grade.cleanBpm);
    // Where it sat in time per bar of the pattern, for tomorrow's line (DESIGN 9.3).
    const lean = takeLean(attempt.review, exercise.bars);
    const facts: TakeFacts = {
      measures,
      verdict: grade.verdict,
      ...headlineFacts(grade),
      // What the planner reads back: which Session, which role, why, and
      // whether this raised the clean tempo (parking counts that).
      session: state.startedAt,
      role: stepNow.role,
      reason: stepNow.why.code,
      newClean: raised,
      ...(lean ? { lean } : {}),
      ...(stepNow.benchmark
        ? { benchmark: { day: stepNow.benchmark.day, exerciseId: exercise.id, bpm } }
        : {}),
    };
    const row: PathTakeRow = {
      id: newAttemptId(),
      pathId: path.id,
      stepId: pathStep.id,
      exerciseId: exercise.id,
      startedAt: takeStartedAt.current || now,
      bpm,
      bars: measures.barsPlayed,
      caught: measures.caught,
      passed: grade.verdict === "passed",
      ...(stepNow.variantSeed === null ? {} : { variantSeed: stepNow.variantSeed }),
      // Which view the Take was played in, so the testers' A/B can be compared.
      // The switch is locked while a Take runs, so this is the view it started in.
      facts: { ...facts, view: practiceViewRef.current },
    };

    const plain: TakeOutcome = {
      stepId: stepNow.id,
      exerciseId: exercise.id,
      title: exercise.title,
      bpm,
      takeNumber: state.takes + 1,
      measures,
      grade,
      previousValue: previousValueOf(earlier, metric),
      // What the result and the notes quote as "before": the clean tempo the
      // app shows, which leaves out a Take marked not fair. `raised` above
      // (what is stored, and what the planner reads) stays on the ceiling.
      cleanBefore: shownCleanTempoOf(progress, path.id, exercise.id),
      takeId: row.id,
    };
    // Where it slipped and how often it has (the note's own facts), kept on
    // the outcome for the rules that read them: P1, P2 and the loop's button
    // (DESIGN 4.2). The note on screen reads the same; the button decides.
    let spot: ReturnType<typeof spotOf> = null;
    try {
      spot = spotOf(
        takeNote(plain, attempt.review, earlier, takeRef.current?.exercise ?? exercise, {
          variantSeed: stepNow.variantSeed,
          session: state.startedAt,
        }),
      );
    } catch (err) {
      console.warn("[yames] the coach could not read where the Take slipped", err);
    }
    const outcome: TakeOutcome = spot ? { ...plain, spot } : plain;
    const notesSerial = attempt.lastGrade?.notesSerial;
    heardOf.current = typeof notesSerial === "number" ? { takeId: row.id, serial: notesSerial } : null;
    dispatch({ type: "takeResult", outcome, now }, attempt.review);

    // What the Session goes on to read: kept in memory at once, in the store as
    // it will be. A save that fails loses this one row, and is not the player's
    // problem in the middle of a Session.
    const cleanBpm = raised ? grade.cleanBpm : null;
    const nextProgress: PlayerProgress = {
      ...progress,
      takes: [row, ...progress.takes],
      ceilings:
        cleanBpm === null
          ? progress.ceilings
          : [
              ...progress.ceilings.filter((c) => c.exerciseKey !== `${path.id}/${exercise.id}`),
              { exerciseKey: `${path.id}/${exercise.id}`, cleanBpm, lastPracticed: now },
            ],
    };
    // Placement that passed at the pass tempo skips the Step it tried; anything
    // else moves on when about three of four in the Step are passed.
    const placedPast =
      stepNow.role === "placement" && grade.passesExercise
        ? path.steps[path.steps.findIndex((s) => s.id === pathStep.id) + 1] ?? null
        : null;
    const currentAt = (id: string | undefined) => path.steps.findIndex((s) => s.id === id);
    const storedStep = currentStepOf(progress, path).id;
    // Test out of a Step that passes moves the player past it, to the first
    // Step after it not passed yet, even when it was not the Step they were on
    // (UX audit PATH-5). Only ever forward.
    const testedPast =
      stepNow.role === "test" && isStepPassed(nextProgress, path.id, pathStep)
        ? path.steps
            .slice(path.steps.findIndex((s) => s.id === pathStep.id) + 1)
            .find((s) => !isStepPassed(nextProgress, path.id, s)) ?? null
        : null;
    const ahead = [placedPast, testedPast].find(
      (s): s is Step => !!s && currentAt(s.id) > currentAt(storedStep),
    );
    // A custom Exercise is part of no Path: it moves no one anywhere.
    const moved = path.id === CUSTOM_PATH_ID ? null : (ahead ?? nextStepAfterPass(nextProgress, path));
    const state0 = progress.states.find((s) => s.pathId === path.id);
    const nextState: PathStateRow | null = moved
      ? {
          pathId: path.id,
          ...(state0?.level ? { level: state0.level } : {}),
          currentStepId: moved.id,
          startedAt: state0?.startedAt ?? now,
          updatedAt: now,
        }
      : null;
    const progressAfter = nextState
      ? { ...nextProgress, states: [...nextProgress.states.filter((s) => s.pathId !== path.id), nextState] }
      : nextProgress;
    setProgress(progressAfter);
    // Placement moved the player: the rest of today's Session follows them
    // (UX audit TODAY-3), rather than serving the Step they just skipped.
    if (nextState && stepNow.role === "placement") {
      const r = runRef.current;
      const plan = r.plan;
      if (plan) {
        const played = new Set(
          plan.steps.slice(0, r.stepIndex + 1).flatMap((x) => (x.kind === "exercise" ? [x.exerciseId] : [])),
        );
        const rest = plan.steps.slice(r.stepIndex + 1);
        dispatch({ type: "replaceRest", steps: replanRest(rest, path, progressAfter, now, played) });
      }
    }
    void savePathTake(row, cleanBpm).catch((err) => {
      console.warn("[yames] could not keep the Take", err);
    });
    if (nextState) void savePathState(nextState).catch(() => {});
    // `settled` is the only edge this answers. The rest is read as of that edge.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [attempt.settled]);

  // --- leaving -------------------------------------------------------------
  /** Everything a Session touched, handed back. Safe to run twice. */
  const teardown = useCallback(() => {
    prepareId.current += 1;
    const saved = snapshot.current;
    snapshot.current = null;
    if (saved) restoredTo.current = saved;
    const entered = lastEntered.current;
    lastEntered.current = null;
    setPreparedTake(null);
    heardOf.current = null;
    void enqueue(async () => {
      await setPlaying(false).catch(() => {});
      // The last Take's audio goes with the Session (c5b2), and a finished
      // bar's slice with it (`forget_heard_take`).
      await forgetHeardTake().catch(() => {});
      if (entered?.kind === "drill") await stopSpeedRamp().catch(() => {});
      // After any stop still being graded against it (`scheduleHold.ts`).
      await whenScheduleFree();
      await clearScoreSchedule().catch(() => {});
      await clearSong().catch(() => {});
      finisherLoaded.current = false;
      loadedBand.current = null;
      await clearJam(null);
      if (!saved) return;
      await setFreeMode(saved.freeMode).catch(() => {});
      await setBeatGroups(saved.beatGroups).catch(() => {});
      await setSubdivision(saved.subdivision).catch(() => {});
      await setBpm(saved.bpm).catch(() => {});
    });
    const { coach } = latest.current;
    // An input this Session turned on, that was off before it and that no
    // coach session of ours will stop, is handed back off (owner, beta 6:
    // "restore the previous state when the Session ends").
    inputAttempt.current += 1;
    setInputStart(INPUT_IDLE);
    autoInputFailed.current = false;
    if (turnedOnInput.current && !inputWasOn.current && !ownsCoach.current) {
      void latest.current.stopInput?.()?.catch?.(() => {});
    }
    turnedOnInput.current = false;
    // Through `useSession`: ends the listening. A quiet session saves no history
    // row (finding 22: that history is Progress's Tool runs).
    if (ownsCoach.current) {
      ownsCoach.current = false;
      const ending = coach.endSession().catch(() => {});
      coachEnding.current = ending;
      void ending.then(() => {
        if (coachEnding.current === ending) coachEnding.current = null;
      });
    }
    // Ask is not closed here: the recap offers it (its own pill), and leaving a
    // result for the recap must not close the drawer the player opened on it.
    // Ask closes on anything that sounds or moves the picture, and is never
    // open during a Take (`useAskSessionRules`).
  }, [enqueue]);

  /** The recap is the end of the Session: the teardown runs as it opens. */
  const endedRef = useRef(false);
  useEffect(() => {
    if (run.phase === "recap" && !endedRef.current) {
      endedRef.current = true;
      // The Session ends at the recap: the time it shows is the time recorded.
      recordSession(runRef.current.now);
      teardown();
    }
    if (run.phase === "idle") endedRef.current = false;
  }, [run.phase, teardown, recordSession]);

  /** Walking away by any other door, a tab hotkey or an opened file, is leaving. */
  useEffect(() => {
    if (run.phase === "idle" || run.phase === "recap") return;
    if (view === "session" || view === "settings") return;
    recordSession(Date.now());
    teardown();
    dispatch({ type: "cancel" });
  }, [view, run.phase, teardown, recordSession]);

  // --- what the player can do ----------------------------------------------
  const begin = useCallback(
    (planned: SessionPlan, options: { untimed?: boolean; at?: number; preview?: boolean } = {}) => {
      if (planned.steps.length === 0) return;
      // Where the plan becomes the run: an ordinary step starts at the tempo the
      // player set last time, while no whole Take has been played since (w3-attempt).
      const next = withRememberedTempos(planned, chosenTemposRef.current, progress);
      const isPreview = options.preview === true;
      previewRef.current = isPreview;
      setPreview(isPreview);
      const { state, coach } = latest.current;
      inputWasOn.current = latest.current.listening;
      turnedOnInput.current = false;
      autoInputFailed.current = false;
      inputAttempt.current += 1;
      setInputStart(INPUT_IDLE);
      setJumpAsked(null);
      const choice = gradingRef.current;
      const ungraded: UngradedWhy | null = choice === "off" ? "gradingOff" : null;
      // Not decided: the ready screen asks, and nothing turns the input on first.
      const ask = choice === "ask" && !isPreview;
      askingRef.current = ask;
      setAsking(ask);
      setAskRemember(false);
      ungradedOnce.current = false;
      snapshot.current = {
        bpm: state.bpm,
        subdivision: state.subdivision,
        beatGroups: state.beatGroups,
        freeMode: state.freeMode,
      };
      // The player's own coach session, running before this: not ours to end.
      // One we are still ending is ours, whatever the last render said.
      // `isActive` and not `active`: the end of our last session may have
      // finished a moment ago with the render that says so still to come.
      const active = coach.isActive ? coach.isActive() : coach.active;
      const theirs = active && !ownsCoach.current && coachEnding.current === null;
      const now = Date.now();
      // A Path is started (subscribed) the first time it is played, not the
      // first time it is shown, so looking at Today writes nothing. Past the cap
      // it is played without subscribing; its Takes are kept all the same.
      let subscribed = progress.states.filter((s) => isSubscribed(progress, s.pathId)).length;
      // The tour's look at a ready screen is not playing: nothing is started.
      const played = isPreview ? [] : next.steps;
      for (const pathId of new Set(played.flatMap((s) => ("pathId" in s && s.pathId ? [s.pathId] : [])))) {
        // My exercises is not a Path: playing one starts nothing.
        if (pathId === CUSTOM_PATH_ID) continue;
        if (!progress.states.some((s) => s.pathId === pathId) && subscribed < SUBSCRIPTION_CAP) {
          subscribed += 1;
          const row: PathStateRow = { pathId, startedAt: now, updatedAt: now };
          setProgress((p) => ({ ...p, states: [...p.states, row] }));
          void savePathState(row).catch(() => {});
        }
      }
      dispatch({ type: "start", plan: next, now, untimed: options.untimed === true, at: options.at, ungraded });
      origin.current = sessionOrigin(latest.current.view);
      setView("session");
      if (!theirs && !isPreview) {
        ownsCoach.current = true;
        // Quiet: the Session listens through the coach (it saves no Tool run), but the
        // player never pressed the coach's Start, so its feed is left alone.
        // Grading off, or not decided yet: no microphone either.
        void coach.startSession({ quiet: true, listen: choice === "on" }).catch(() => {});
      }
    },
    [progress, setView],
  );

  // fin1 (review M1): every start from Today (its buttons, the coach's start_today, the shortcut) is held while a
  // "Remove from today" is with the store: the plan drawn still holds the finisher being removed.
  // pol4: and while the exercises added to today are still being built (t2e L6: the plan drawn lacks them; Today
  // says so). "held" tells the coach's start_today that nothing started (fin1b L-b).
  const chosenWaiting = useMemo(
    () => chosenPendingOf(chosenKeysOn(chosenStored, planClock), chosenResolved) > 0,
    [chosenStored, planClock, chosenResolved],
  );
  // pol4 review, finding 1: a hold never outlives CHOSEN_PENDING_MAX_MS (a key the builder is never handed,
  // e.g. a plan clock two midnights old), so Start can never be left dead.
  const [chosenWaitOver, setChosenWaitOver] = useState(false);
  useEffect(() => {
    if (!chosenWaiting) {
      setChosenWaitOver(false);
      return;
    }
    const timer = setTimeout(() => setChosenWaitOver(true), CHOSEN_PENDING_MAX_MS);
    return () => clearTimeout(timer);
  }, [chosenWaiting]);
  const chosenPending = chosenWaiting && !chosenWaitOver;
  const startToday = useCallback((): "started" | "held" => {
    if (finisherRemovalSettling() || chosenPending) return "held";
    begin(plan);
    return "started";
  }, [begin, plan, chosenPending]);

  /**
   * The tour's Session (card #50): Today's plan, on the ready screen of its
   * first graded Take so Watch, Start take and the blocks are all there.
   */
  const previewToday = useCallback(() => {
    const at = plan.steps.findIndex((s) => s.kind === "exercise");
    begin(plan, { at: Math.max(0, at), preview: true });
  }, [begin, plan]);
  useEffect(() => {
    if (run.phase === "idle" && previewRef.current) {
      previewRef.current = false;
      setPreview(false);
    }
  }, [run.phase]);

  /**
   * Today's plan, from its row `index` (owner, 2026-11-18). The same Session as
   * Start: the blocks before it stay in the plan, neither done nor skipped, so
   * the bar (or Previous) can still take the player back to them. Next runs on
   * from the block chosen; the end of the plan is the recap.
   */
  const startTodayAt = useCallback(
    (index: number): "started" | "held" => {
      if (finisherRemovalSettling() || chosenPending) return "held";
      begin(plan, { at: Math.max(0, Math.min(plan.steps.length - 1, index)) });
      return "started";
    },
    [begin, plan, chosenPending],
  );

  // The Step page's preview and its Take start in the same key and at the same tempo.
  const stepPlayback = useCallback(
    (path: PathDoc, exercise: Exercise) => {
      const takes = takesOf(progress, path.id, exercise.id);
      return {
        // A tempo the player set and has not played a whole Take at since, else the last Take heard (w3-attempt).
        bpm: playStartTempo(progress, path.id, exercise, chosenTempos).bpm,
        variantSeed: CHOSEN_VARIANT.seed ?? stepPageSeed(exercise, takes, chosenKeysRef.current[chosenKeyId(path.id, exercise.id)]),
      };
    },
    [progress, chosenTempos],
  );
  /** `rememberedBpm` for a step that starts at the tempo the player set, or nothing. */
  const rememberedOf = useCallback(
    (pathId: string, exercise: Exercise): { rememberedBpm?: number } => {
      const { remembered } = playStartTempo(progress, pathId, exercise, chosenTemposRef.current);
      return remembered === null ? {} : { rememberedBpm: remembered };
    },
    [progress],
  );
  /** One Exercise, from its Step's page: a short Session of just that. */
  const playExercise = useCallback(
    (path: PathDoc, pathStep: Step, exercise: Exercise) => {
      // A custom Exercise's document is not a pack's: the runner holds it.
      if (path.id === CUSTOM_PATH_ID) setCustomPath(path);
      begin({
        minutes: 5,
        mood: "returning",
        daysAway: null,
        steps: [
          {
            kind: "exercise",
            id: "chosen",
            role: "focus",
            pathId: path.id,
            stepId: pathStep.id,
            exerciseId: exercise.id,
            title: exercise.title,
            ...stepPlayback(path, exercise),
            ...rememberedOf(path.id, exercise),
            minutes: 5,
            why: { code: "chosen", values: { step: pathStep.title } },
          },
        ],
      }, { untimed: true });
    },
    [begin, stepPlayback, rememberedOf],
  );

  /**
   * Choose this Step. No lock: a player can start anywhere and change later.
   * A Step below the chosen Level takes the Level down with it, to the one the
   * Step is in, so the Step chosen is the Step they are on (`currentStepOf`
   * never goes below the Level).
   */
  const chooseStep = useCallback(
    (path: PathDoc, pathStep: Step) => {
      const now = Date.now();
      const stored = progress.states.find((s) => s.pathId === path.id);
      const chosen = chosenLevelOf(progress, path);
      const below =
        chosen !== null &&
        path.steps.findIndex((s) => s.id === pathStep.id) < levelStartIndex(path, chosen);
      const level = below ? levelOfStep(path, pathStep.id)?.id : stored?.level;
      const row: PathStateRow = {
        pathId: path.id,
        ...(level ? { level } : {}),
        currentStepId: pathStep.id,
        startedAt: stored?.startedAt ?? now,
        updatedAt: now,
      };
      setProgress((p) => ({
        ...p,
        states: [...p.states.filter((s) => s.pathId !== path.id), row],
      }));
      void savePathState(row).catch(() => {});
    },
    [progress],
  );

  /**
   * Choose a Level, and start there (owner, 2026-11-17: Levels must actually do
   * something). The current Step becomes the Level's first Step not passed yet;
   * the Steps below it count as skipped (`isStepSkipped`), so Today plans from
   * there. Choosing a lower Level brings them back. Progress is keyed by
   * Exercise, so nothing is lost either way.
   */
  const chooseLevel = useCallback(
    (path: PathDoc, level: string) => {
      const now = Date.now();
      const stored = progress.states.find((s) => s.pathId === path.id);
      const offered = levelsOf(path).find((l) => l.id === level);
      const entry = offered ? levelEntryStep(progress, path, offered) : null;
      const currentStepId = entry?.id ?? stored?.currentStepId;
      const row: PathStateRow = {
        pathId: path.id,
        level,
        ...(currentStepId ? { currentStepId } : {}),
        startedAt: stored?.startedAt ?? now,
        updatedAt: now,
      };
      setProgress((p) => ({
        ...p,
        states: [...p.states.filter((s) => s.pathId !== path.id), row],
      }));
      void savePathState(row).catch(() => {});
    },
    [progress.states],
  );

  /**
   * Subscribe to a Path: start it (its `path_state` row), or take it off the
   * unsubscribed list. Refused at the cap, and says so.
   */
  const subscribe = useCallback(
    (path: PathDoc): SubscribeRefusal => {
      if (isSubscribed(progress, path.id)) return null;
      const count = progress.states.filter((s) => isSubscribed(progress, s.pathId)).length;
      if (count >= SUBSCRIPTION_CAP) return "cap";
      const now = Date.now();
      const unsubscribed = (progress.unsubscribed ?? []).filter((id) => id !== path.id);
      const has = progress.states.some((s) => s.pathId === path.id);
      const row: PathStateRow = { pathId: path.id, startedAt: now, updatedAt: now };
      setProgress((p) => ({
        ...p,
        unsubscribed,
        states: has ? p.states : [...p.states, row],
      }));
      if (!has) void savePathState(row).catch(() => {});
      void storeSave(UNSUBSCRIBED_KEY, unsubscribed).catch(() => {});
      // A new subscription is in the daily mix.
      setInMix(path.id, true);
      return null;
    },
    [progress, setInMix],
  );

  /**
   * Start a Path at a Level in one write (the first-run wizard's "Where do you
   * start?"): `subscribe` and `chooseLevel` together, as the Path page does them
   * one press at a time, so the two never race to the store with two rows.
   * Refused at the cap, as `subscribe` is.
   */
  const startPath = useCallback(
    (path: PathDoc, level: string | null): SubscribeRefusal => {
      const count = progress.states.filter((s) => isSubscribed(progress, s.pathId)).length;
      if (!isSubscribed(progress, path.id) && count >= SUBSCRIPTION_CAP) return "cap";
      const now = Date.now();
      const stored = progress.states.find((s) => s.pathId === path.id);
      const offered = level ? levelsOf(path).find((l) => l.id === level) : undefined;
      const entry = offered ? levelEntryStep(progress, path, offered) : null;
      const currentStepId = entry?.id ?? stored?.currentStepId;
      const row: PathStateRow = {
        pathId: path.id,
        ...(offered ? { level: offered.id } : stored?.level ? { level: stored.level } : {}),
        ...(currentStepId ? { currentStepId } : {}),
        startedAt: stored?.startedAt ?? now,
        updatedAt: now,
      };
      const unsubscribed = (progress.unsubscribed ?? []).filter((id) => id !== path.id);
      setProgress((p) => ({
        ...p,
        unsubscribed,
        states: [...p.states.filter((s) => s.pathId !== path.id), row],
      }));
      void savePathState(row).catch(() => {});
      if (unsubscribed.length !== (progress.unsubscribed ?? []).length) {
        void storeSave(UNSUBSCRIBED_KEY, unsubscribed).catch(() => {});
      }
      if (!isSubscribed(progress, path.id)) setInMix(path.id, true);
      return null;
    },
    [progress, setInMix],
  );

  /** Unsubscribe: Today stops planning it. Its row and every Take stay. */
  const unsubscribe = useCallback(
    (path: PathDoc) => {
      const unsubscribed = [...new Set([...(progress.unsubscribed ?? []), path.id])];
      setProgress((p) => ({ ...p, unsubscribed }));
      void storeSave(UNSUBSCRIBED_KEY, unsubscribed).catch(() => {});
      // Today was on this Path alone: back to the mix.
      if (focusStored?.focus === path.id) setTodayFocus(MIX);
    },
    [progress.unsubscribed, focusStored, setTodayFocus],
  );

  /** Test out of a Step: one Take at each graded Exercise's pass tempo. */
  const testOut = useCallback(
    (path: PathDoc, pathStep: Step) => {
      const steps = testOutSteps(path, pathStep, progress);
      if (steps.length === 0) return;
      const total = steps.length * TEST_OUT_MINUTES;
      const minutes = PLAN_MINUTES.find((m) => m >= total) ?? 20;
      begin({ minutes, mood: "returning", daysAway: null, steps }, { untimed: true });
    },
    [begin, progress],
  );

  /**
   * "Was this grade fair?": kept in the Take's facts, and in the export. Tapping
   * the other answer changes it and saves again; the latest tap wins, read from
   * a ref so two quick taps can't race on a stale list.
   */
  const takesRef = useRef(progress.takes);
  takesRef.current = progress.takes;
  const answerFair = useCallback((takeId: string, fair: "yes" | "no") => {
    const row = takesRef.current.find((t) => t.id === takeId);
    if (!row || factsOf(row).fair === fair) return;
    const next: PathTakeRow = { ...row, facts: { ...factsOf(row), fair } };
    takesRef.current = takesRef.current.map((t) => (t.id === takeId ? next : t));
    setProgress((p) => ({ ...p, takes: p.takes.map((t) => (t.id === takeId ? { ...t, facts: { ...factsOf(t), fair } } : t)) }));
    // The same row again: `INSERT OR REPLACE`, and no clean tempo with it.
    void savePathTake(next, null).catch(() => {});
  }, []);

  /**
   * "Did they?" after an ungraded Take (DESIGN 4.4): kept in the Take's facts
   * like `fair`, by saving the same row again. It moves no tempo.
   */
  const answerHeardIt = useCallback((takeId: string, heardIt: "yes" | "notYet") => {
    const row = takesRef.current.find((t) => t.id === takeId);
    if (!row || factsOf(row).heardIt === heardIt) return;
    const next = withHeardIt(row, heardIt);
    takesRef.current = takesRef.current.map((t) => (t.id === takeId ? next : t));
    setProgress((p) => ({ ...p, takes: p.takes.map((t) => (t.id === takeId ? withHeardIt(t, heardIt) : t)) }));
    void savePathTake(next, null).catch(() => {});
  }, []);

  const exercise = current?.exercise ?? null;
  const big: BigAction = useMemo(() => bigAction(run, exercise), [run, exercise]);
  // w3-attempt: the practice-try line, the stepper's caption and its state, for the transport.
  const tryLineNow = useMemo(() => tryLine(run, exercise), [run, exercise]);
  const rememberedTempo = step?.kind === "exercise" ? (step.rememberedBpm ?? null) : null;
  const captionNow = useMemo(
    () =>
      tempoCaption(
        run,
        exercise,
        step?.kind === "exercise" ? shownCleanTempoOf(progress, step.pathId, step.exerciseId) : null,
        rememberedTempo,
      ),
    [run, exercise, step, progress, rememberedTempo],
  );
  const nudgesNow = useMemo(() => tempoNudges(run, exercise), [run, exercise]);
  const nextBpmNow = useMemo(() => nextTakeBpm(run, exercise), [run, exercise]);
  /** On a result: the app suggests another tempo for the next Take (after a pass, the climb). Null: none. */
  const suggested = useMemo(
    () => (run.phase === "result" && nextBpmNow !== run.bpm ? { from: run.bpm, to: nextBpmNow } : null),
    [run.phase, run.bpm, nextBpmNow],
  );

  /**
   * "Not yet" twice on this Exercise's ungraded Takes (DESIGN 4.4): the loop
   * comes to the front. The player's own answers, read off the stored rows.
   */
  const notYetTwice = useMemo(() => {
    const here = currentStep(run);
    if (!here || !run.ungraded) return false;
    const mine = run.outcomes.filter((o) => o.stepId === here.id).slice(-2);
    return (
      mine.length === 2 &&
      mine.every((o) => {
        if (o.ungraded === undefined || !o.takeId) return false;
        const row = progress.takes.find((t) => t.id === o.takeId);
        return !!row && factsOf(row).heardIt === "notYet";
      })
    );
  }, [run, progress.takes]);
  /** "Loop the first bar", when the Session offers it (`loopOffer`). */
  const loop = useMemo(() => loopOffer(run, exercise, { notYetTwice }), [run, exercise, notYetTwice]);

  /**
   * With no bars, the Session's own offer (`loop`). With bars as printed
   * (`loop_bars`, leg lb1), the loop `loopAsked` builds for them, or why not.
   * Null when a loop started, and only then. A click handler's event is not bars.
   *
   * Read at the press, never off the last render (lb1b L4): the run as of the
   * last dispatch (`runNow`), the Exercise of ITS step, so the identity is
   * stable and a step the reducer has already left is refused, not reported
   * as looping.
   */
  // `runPaths`, not `paths`: a player's own exercise resolves only there, and
  // loops as a Path's does (pol3b; the offer above already reads `exercise`).
  const loopFrom = useRef({ paths: runPaths, notYetTwice });
  loopFrom.current = { paths: runPaths, notYetTwice };
  const startLoop = useCallback(
    // `{ nativeEvent }`: the Session's loop button passes `startLoop` itself as its onClick.
    (bars?: { fromBar: number; toBar: number } | { nativeEvent: unknown }): LoopRefusal | null => {
      // Between a Start and the engine's report the runner is still `ready`
      // and the count-in is about to begin: no loop then, by any door (the
      // Session's Loop button, the coach keys, `loop_bars`). lb1b M1.
      if (soundIsStarting()) return "notHere";
      const state = runNow.current;
      const shown = exerciseOf(currentStep(state), loopFrom.current.paths)?.exercise ?? null;
      const asked = isLoopBars(bars)
        ? loopAsked(state, shown, bars.fromBar, bars.toBar)
        : loopOffer(state, shown, { notYetTwice: loopFrom.current.notYetTwice });
      if (!asked) return "notHere";
      if ("refused" in asked) return asked.refused;
      const event = { type: "loop", loop: asked.loop, now: Date.now() } as const;
      // The reducer's own word: a loop it would not start is not reported as started.
      if (runReducer(state, event).phase !== "looping") return "notHere";
      if (listen.active) listen.stop({ tail: false });
      autoStart.current = false;
      dispatch(event);
      return null;
    },
    [listen, dispatch],
  );

  /** "This one is for your eyes": offered on this result (`eyesOffer`). */
  const pickMatters = !!take && take.exercise.grading === "graded" && pickDirectionMatters(take.exercise);
  const eyes = useMemo(() => eyesOffer(run, pickMatters), [run, pickMatters]);
  /** One ungraded Take to watch the pick, straight into the count-in; graded again after it. */
  const eyesTake = useCallback(() => {
    if (!eyesOffer(runRef.current, pickMatters)) return;
    ungradedOnce.current = true;
    dispatch({ type: "setUngraded", why: "eyes" });
    autoStart.current = true;
    dispatch({ type: "again", now: Date.now() });
  }, [pickMatters]);
  /** The answer to "Did any beat start on an upstroke?", kept on the row like `answerHeardIt`. */
  const answerUpstroke = useCallback((takeId: string, upstroke: "yes" | "no") => {
    const row = takesRef.current.find((t) => t.id === takeId);
    if (!row || factsOf(row).upstroke === upstroke) return;
    const next = withUpstroke(row, upstroke);
    takesRef.current = takesRef.current.map((t) => (t.id === takeId ? next : t));
    setProgress((p) => ({ ...p, takes: p.takes.map((t) => (t.id === takeId ? withUpstroke(t, upstroke) : t)) }));
    void savePathTake(next, null).catch(() => {});
  }, []);

  const endLoop = useCallback(() => {
    if (runRef.current.phase !== "looping") return;
    const heard: LoopHeard | null = loopGraded.current ? loopHeardOf(loopRounds.current, loopOnsets.current) : null;
    dispatch({ type: "loopStopped", heard, now: Date.now() });
  }, []);

  /**
   * Where placement put the player, once its climb is over (UX audit TODAY-3):
   * the result says "You start at Step 2" rather than moving on in silence.
   */
  const placed = useMemo(() => {
    if (run.phase !== "result" || step?.kind !== "exercise" || step.role !== "placement") return null;
    if (big.kind === "again" || (big.kind === "next" && big.insert)) return null;
    const path = paths.find((p) => p.id === step.pathId);
    if (!path) return null;
    const at = currentStepOf(progress, path);
    return { path: path.title, n: at.order, step: at.title };
  }, [run.phase, step, big, paths, progress]);

  const playTake = useCallback(() => {
    // Graded, it needs the input; played without grading, it never does.
    if (!prepared || !(listening || runRef.current.ungraded)) return;
    void enqueue(() => setPlaying(true));
  }, [prepared, listening, enqueue]);

  /**
   * Ask for the input now. Resolves true once it is on. A refusal is kept, in
   * words the ready screen can say, and stops any Start that was waiting on it.
   */
  const startInputNow = useCallback((): Promise<boolean> => {
    const start = latest.current.startInput;
    if (!start) return Promise.resolve(false);
    const mine = ++inputAttempt.current;
    setInputStart({ ...INPUT_IDLE, status: "starting" });
    return start().then(
      (started) => {
        if (inputAttempt.current !== mine) return false;
        turnedOnInput.current = true;
        autoInputFailed.current = false;
        setInputStart({ status: "idle", failure: null, device: started.device, fellBack: started.fellBack });
        return true;
      },
      (err: unknown) => {
        if (inputAttempt.current !== mine) return false;
        console.warn("[yames] the Session could not turn the input on", err);
        autoInputFailed.current = true;
        autoStart.current = false;
        setInputStart({ ...INPUT_IDLE, status: "failed", failure: classifyInputError(err) });
        return false;
      },
    );
  }, []);

  /**
   * A Take's ready screen with the input off, graded: turn it on by itself
   * (owner, beta 6), once. After a refusal it waits for a press, so a missing
   * device is not asked for again on every screen.
   */
  useEffect(() => {
    if (run.phase !== "ready" || run.ungraded || listening || previewRef.current) return;
    // Not decided yet: the player is asked first, and nothing is turned on.
    if (asking) return;
    if (autoInputFailed.current || inputStartRef.current.status === "starting") return;
    void startInputNow();
    // Each ready screen, and a change of mind about grading.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [run.phase, run.stepIndex, run.takes, run.ungraded, listening, asking]);

  // "Just play this one" covered one Take: once it is heard (its outcome keeps
  // why), the next ready screen is graded again.
  useEffect(() => {
    if (run.phase !== "result" || !ungradedOnce.current) return;
    ungradedOnce.current = false;
    // An input that would not come on, or the one Take for the eyes: graded again after it.
    if (run.ungraded === "inputOff" || run.ungraded === "eyes") dispatch({ type: "setUngraded", why: null });
  }, [run.phase, run.ungraded]);

  // On from anywhere (Settings, the wizard, a late answer): nothing failed any more.
  useEffect(() => {
    if (listening && inputStartRef.current.status === "failed") {
      autoInputFailed.current = false;
      setInputStart(INPUT_IDLE);
    }
  }, [listening]);

  /**
   * Stop the running Take at the player's word: a practice try, dropped at the
   * falling edge (w3-attempt). Every door the player has to a stop comes here
   * (Stop, Space, Enter, K, Escape, the pedal's hold, a block jumped to).
   */
  const endTake = useCallback(() => {
    if (runRef.current.phase === "playing") stopAsked.current = true;
    autoStart.current = false;
    void enqueue(() => setPlaying(false));
  }, [enqueue]);

  // Go again, or a Start pressed while the input comes on: the Take starts
  // once its song is on the engine and the input is open (or it is ungraded).
  useEffect(() => {
    if (run.phase !== "ready") {
      // `playing`: a Restart is on its way back to this ready screen, to start again.
      if (run.phase !== "result" && run.phase !== "playing") autoStart.current = false;
      return;
    }
    if (!autoStart.current || engineTrouble) {
      autoStart.current = false;
      return;
    }
    if (prepared && (listening || run.ungraded)) {
      autoStart.current = false;
      playTake();
      return;
    }
    // Waiting on an input nobody is turning on (it was refused before): ask.
    if (!listening && !run.ungraded && !askingRef.current && inputStartRef.current.status !== "starting") {
      void startInputNow();
    }
  }, [run.phase, run.ungraded, prepared, listening, engineTrouble, playTake, startInputNow]);

  /**
   * Grading is "ask": the player answered at the ready screen, for the rest of
   * this Session, and for good with "Remember my choice". Either way the Take
   * starts: graded once the input is on, or at once without it.
   */
  const decide = useCallback(
    (graded: boolean) => {
      askingRef.current = false;
      setAsking(false);
      if (askRememberRef.current) setGrading(graded ? "on" : "off");
      if (runRef.current.phase !== "ready") return;
      if (listen.active) listen.stop({ tail: false });
      autoStart.current = true;
      if (!graded) {
        inputAttempt.current += 1;
        setInputStart(INPUT_IDLE);
        dispatch({ type: "setUngraded", why: "chosen" });
        return;
      }
      autoInputFailed.current = false;
      if (latest.current.listening) {
        if (prepared && !listen.active) {
          autoStart.current = false;
          playTake();
        }
        return;
      }
      if (inputStartRef.current.status !== "starting") void startInputNow();
    },
    [setGrading, listen, prepared, playTake, startInputNow],
  );

  /** The one big next action, from the button, the keyboard or the pedal. */
  const go = useCallback(() => {
    // Not decided: Start (the button, Space, the pedal) is the graded Take,
    // the first of the two the ready screen offers.
    if (big.kind === "playTake" && askingRef.current) return decide(true);
    // Start (a Take's or a timed block's) ends a listen demo first, in the queue
    // ahead of whatever Start sends; a Take then starts once it is loaded again.
    if (listen.active && (big.kind === "playTake" || runRef.current.phase === "timedReady")) {
      // What starts next is the player's: the input counts at once, no tail.
      listen.stop({ tail: false });
      if (big.kind === "playTake") {
        autoStart.current = true;
        if (!runRef.current.ungraded && !listening && inputStartRef.current.status !== "starting") void startInputNow();
        return;
      }
    }
    if (big.kind === "playTake") {
      if (runRef.current.ungraded || listening) return playTake();
      // Never a dead button (owner, beta 6): turn the input on, then start.
      autoStart.current = true;
      if (inputStartRef.current.status !== "starting") void startInputNow();
      return;
    }
    if (big.kind === "endTake") return endTake();
    if (big.kind === "endLoop") return endLoop();
    const event = eventForBigAction(big, Date.now());
    if (!event) return;
    if (event.type === "again") autoStart.current = true;
    dispatch(event);
    if (event.type === "close") setView(origin.current);
  }, [big, listening, playTake, endTake, endLoop, setView, startInputNow, listen, decide]);

  /**
   * "Just play this one": graded, but the input will not come on, so this Take
   * is played without it. The next one is graded again; a refusal stays said,
   * so its ready screen offers the same ways out without asking by itself.
   */
  const playUngraded = useCallback(() => {
    inputAttempt.current += 1;
    setInputStart((now) => (now.status === "failed" ? now : INPUT_IDLE));
    ungradedOnce.current = true;
    dispatch({ type: "setUngraded", why: "inputOff" });
    if (runRef.current.phase === "ready") autoStart.current = true;
  }, []);

  /**
   * "Turn on input": graded again from the next Take, with the input asked for
   * now. Not graded because grading is off in Settings, the same press turns
   * grading back on there too (acceptance 4, P2-4): the input was never the
   * cause.
   */
  const gradeAgain = useCallback(
    (options: { always?: boolean } = {}) => {
      if (options.always) setGrading("on");
      askingRef.current = false;
      setAsking(false);
      ungradedOnce.current = false;
      dispatch({ type: "setUngraded", why: null });
      autoInputFailed.current = false;
      if (!latest.current.listening) void startInputNow();
    },
    [startInputNow, setGrading],
  );

  /**
   * To a block of the bar, or Previous (owner, 2026-11-18). From a ready
   * screen, a result or a timed block it goes at once; with a Take running it
   * asks first, as Escape does, and a Take stopped that way is kept.
   */
  const pendingJump = useRef<number | null>(null);
  const jump = useCallback((index: number) => {
    const state = runRef.current;
    if (index === state.stepIndex || !state.plan?.steps[index]) return;
    if (jumpNeedsAsking(state)) {
      setJumpAsked(index);
      return;
    }
    if (canJump(state)) dispatch({ type: "jump", index, now: Date.now() });
  }, []);
  const previous = useCallback(() => {
    const state = runRef.current;
    if (hasPrevious(state)) jump(state.stepIndex - 1);
  }, [jump]);
  const confirmJump = useCallback(() => {
    const index = jumpAsked;
    setJumpAsked(null);
    if (index === null) return;
    const state = runRef.current;
    if (state.phase === "playing" || state.phase === "listening") {
      // Stop the Take (a practice try, dropped); the jump waits for the ready
      // screen, or for the verdict of a Take already being scored.
      pendingJump.current = index;
      if (state.phase === "playing") endTake();
      return;
    }
    dispatch({ type: "jump", index, now: Date.now() });
  }, [jumpAsked, endTake]);
  const stayHere = useCallback(() => setJumpAsked(null), []);
  useEffect(() => {
    if (pendingJump.current === null || !canJump(run)) return;
    const index = pendingJump.current;
    pendingJump.current = null;
    autoStart.current = false;
    dispatch({ type: "jump", index, now: Date.now() });
  }, [run]);

  /**
   * A timed step's own tempo, a step at a time: on its ready screen or while
   * paused. Not graded, so any tempo is fine (owner, beta 5: slow down to learn).
   */
  const nudgeTimed = useCallback((sign: 1 | -1) => {
    const state = runRef.current;
    // A loop's own tempo, a step at a time: the Take's stays where it was.
    if (state.phase === "looping" && state.loop) {
      dispatch({ type: "setBpm", bpm: timedBpm(state.loop.bpm, sign * TIMED_BPM_STEP), now: Date.now() });
      return true;
    }
    const timedNow =
      state.phase === "timedReady" ||
      (state.phase === "timed" && (state.paused || state.ended || timedTempoLive(currentStep(state))));
    if (!timedNow || !timedTempoAdjustable(currentStep(state))) return false;
    dispatch({ type: "setBpm", bpm: timedBpm(state.bpm, sign * TIMED_BPM_STEP), now: Date.now() });
    return true;
  }, []);

  /**
   * The player moved the tempo of an ordinary step: kept for this Exercise, so
   * it starts there next time until a whole Take is played (`chosenTempo.ts`).
   */
  const rememberTempo = useCallback(() => {
    const state = runNow.current;
    const here = currentStep(state);
    if (!learnsBelowLadder(here) || here?.kind !== "exercise" || state.bpm <= 0) return;
    const next = withChosenTempo(chosenTemposRef.current, chosenTempoId(here.pathId, here.exerciseId), state.bpm, Date.now());
    chosenTemposRef.current = next;
    setChosenTempos(next);
    saveChosenTempos(next);
  }, []);

  // Locked on a Test out, whose Take has to be at the pass tempo (`tempoNudges`).
  const slower = useCallback(() => {
    if (nudgeTimed(-1)) return;
    if (exercise && tempoNudges(runRef.current, exercise).slower) {
      dispatch({ type: "slower", exercise, now: Date.now() });
      rememberTempo();
    }
  }, [exercise, nudgeTimed, rememberTempo]);

  const faster = useCallback(() => {
    if (nudgeTimed(1)) return;
    if (exercise && tempoNudges(runRef.current, exercise).faster) {
      dispatch({ type: "faster", exercise, now: Date.now() });
      rememberTempo();
    }
  }, [exercise, nudgeTimed, rememberTempo]);

  /**
   * K: pause a running timed step, or resume a paused one. An exercise Take
   * cannot be held (the engine refuses a graded hold), so there K is Stop: a
   * practice try (w3-attempt, design §1).
   */
  const togglePause = useCallback(() => {
    const state = runRef.current;
    if (state.phase === "playing") return endTake();
    if (state.phase !== "timed" || state.ended) return;
    dispatch({ type: state.paused ? "resume" : "pause", now: Date.now() });
  }, [endTake]);

  /**
   * R, the Restart button, the pedal's hold (its tap while a Take runs): again
   * from the top, in one press (w3-attempt, design v2 §1). A ready screen
   * starts its Take; a running Take is dropped (a practice try) and goes
   * straight into the count-in again; a result goes again at its tempo; a
   * timed step from the top (running or paused). Nothing anywhere else.
   */
  const restart = useCallback(() => {
    const state = runRef.current;
    if (state.phase === "timed") dispatch({ type: "restart", now: Date.now() });
    else if (state.phase === "result") {
      autoStart.current = true;
      dispatch({ type: "again", now: Date.now() });
    } else if (state.phase === "ready") {
      go();
    } else if (state.phase === "playing") {
      endTake();
      // Answered by the ready screen the drop goes back to, once the Take is loaded again.
      autoStart.current = true;
    } else if (state.phase === "looping") {
      // The loop from its first bar: the runner hands it back anew, and the loop's effect loads it again.
      dispatch({ type: "restart", now: Date.now() });
    }
  }, [go, endTake]);

  /** Back to the warm-up (or the timed step) just before this one, before anything is played here. */
  const back = useCallback(() => {
    dispatch({ type: "back", now: Date.now() });
  }, []);

  /**
   * Space and Enter: what the big button says, except while a timed step runs,
   * where they pause and resume it. The big button there says "Next", and a
   * key pressed to stop the click must not skip the warm-up (owner, beta 5).
   */
  const goKey = useCallback(() => {
    const state = runRef.current;
    if (state.phase === "timed" && !state.ended) return togglePause();
    go();
  }, [go, togglePause]);

  /**
   * "Stay at 80" beside the suggested tempo (`suggested`): from a result, to
   * the ready screen at the Take's own tempo, as − / + go to the ready screen
   * at theirs. No count-in by itself, and not remembered: the player did not
   * set a tempo, they declined a change.
   */
  const stayAtTempo = useCallback(() => {
    const state = runRef.current;
    if (state.phase !== "result") return;
    autoStart.current = false;
    dispatch({ type: "again", bpm: state.bpm, now: Date.now() });
  }, []);

  /**
   * The single footswitch (`useSessionPedal`'s gestures), by `pedalActionFor`:
   * while a Take runs, tap restarts it and hold stops it; elsewhere tap is
   * Space, double is slower, hold is Restart.
   */
  const pedal = useCallback(
    (gesture: PedalGesture) => {
      switch (pedalActionFor(runRef.current, gesture)) {
        case "goKey":
          return goKey();
        case "slower":
          return slower();
        case "restart":
          return restart();
        case "stop":
          return endTake();
        case "none":
          return;
      }
    },
    [goKey, slower, restart, endTake],
  );

  /** Go again at this tempo, whatever the big button is offering: straight into the count-in. */
  const again = useCallback(() => {
    autoStart.current = true;
    dispatch({ type: "again", now: Date.now() });
  }, []);

  /**
   * P1's "Up to N BPM": the rung the pass would have gone to, one tap away
   * while the big button holds the tempo once more. Straight into the count-in.
   */
  const upTo = useCallback(() => {
    if (big.kind !== "again" || !big.onceMore) return;
    autoStart.current = true;
    dispatch({ type: "again", bpm: big.onceMore.up, now: Date.now() });
  }, [big]);

  /**
   * The recap's ways on (UX audit SES-10). "5 more minutes" plans five more
   * minutes the way Today would; from a Step's page it is that Step's
   * Exercise again, still with no countdown. Either way the Session goes back
   * where this one came from when it ends.
   */
  const moreMinutes = useCallback(() => {
    const state = runRef.current;
    if (state.phase !== "recap") return;
    const from = origin.current;
    const lastExercise = [...(state.plan?.steps ?? [])].reverse().find((s) => s.kind === "exercise");
    const next: SessionPlan | null = state.untimed
      ? lastExercise
        ? {
            minutes: 5,
            mood: "returning",
            daysAway: null,
            steps: [{ ...lastExercise, id: `${lastExercise.id}-more`, bpm: state.outcomes[state.outcomes.length - 1]?.bpm ?? lastExercise.bpm }],
          }
        : null
      : planSession({
          minutes: 5,
          now: Date.now(),
          paths: today.paths,
          progress,
          ungraded: gradingRef.current === "off",
          ...(today.focusedPath ? { focused: true } : {}),
          // Never a part this Session already played (t2eb, review M1).
          chosen: chosenNotPlayed(chosen, state.outcomes),
        });
    if (!next || next.steps.length === 0) return;
    dispatch({ type: "close" });
    endedRef.current = false;
    begin(next, { untimed: state.untimed });
    origin.current = from;
    if (restoredTo.current) snapshot.current = restoredTo.current;
  }, [begin, today, progress, chosen]);

  /** Leave the recap for a screen of the player's choosing: where it began, or Progress. */
  const closeTo = useCallback(
    (to: MainView) => {
      dispatch({ type: "close" });
      setView(to);
    },
    [setView],
  );

  /**
   * The next step: Skip this, or N. A Session started with Play this on a
   * Step's page is one Exercise long, so the next step there is the next
   * Exercise on that Step (then the Step after), not the end (UX audit
   * TODAY-2). Anywhere else it is the plan's next step.
   */
  const next = useCallback(() => {
    const r = runRef.current;
    const here = currentStep(r);
    const now = Date.now();
    if (here?.kind === "exercise" && here.why.code === "chosen" && !r.plan?.steps[r.stepIndex + 1]) {
      const following = followingExercise(paths, here.pathId, here.exerciseId);
      if (following) {
        const start = playStartTempo(progress, following.path.id, following.exercise, chosenTemposRef.current);
        dispatch({
          type: "next",
          now,
          insert: {
            kind: "exercise",
            id: `chosen-${r.stepIndex + 1}`,
            role: "focus",
            pathId: following.path.id,
            stepId: following.step.id,
            exerciseId: following.exercise.id,
            title: following.exercise.title,
            bpm: start.bpm,
            ...(start.remembered === null ? {} : { rememberedBpm: start.remembered }),
            minutes: 5,
            variantSeed: null,
            why: { code: "chosen", values: { step: following.step.title } },
          },
        });
        return;
      }
    }
    dispatch({ type: "next", now });
  }, [paths, progress]);

  /** Find my edge on this Exercise, from the tempo reached, then back to the plan. */
  const findEdgeFromHere = useCallback(() => {
    if (!current) return;
    const bpm = runRef.current.bpm;
    dispatch({
      type: "insertStep",
      now: Date.now(),
      step: edgeStep(current, progress, {
        id: `edge-${runRef.current.stepIndex}`,
        bpm,
        why: { code: "edge", values: { bpm } },
      }),
    });
  }, [current, progress]);

  /** Find my edge on one Exercise, as a Session of its own, from a Step page. */
  const findEdge = useCallback(
    (path: PathDoc, pathStep: Step, exercise: Exercise) => {
      const step = edgeStep({ path, step: pathStep, exercise }, progress);
      // Planned as the shortest Session; the step keeps its own minutes.
      begin({ minutes: 5, mood: "returning", daysAway: null, steps: [step] }, { untimed: true });
    },
    [begin, progress],
  );

  /**
   * V on a practice screen: the next of Neck, Runway and Tab. Live in a
   * warm-up or a timed block while it runs; a graded Take keeps the view it
   * started with, so V does nothing while one runs.
   */
  const cycleView = useCallback(() => {
    const phase = runRef.current.phase;
    if (phase !== "ready" && phase !== "timedReady" && phase !== "timed") return;
    // The runway is skipped on a Take that has none (a theory Path's).
    const runway = phase !== "ready" || takeHasRunway(pathsRef.current, takeRef.current?.pathId);
    setPracticeView(nextPracticeView(practiceViewRef.current, runway));
  }, [setPracticeView]);

  const [leaveAsked, setLeaveAsked] = useState(false);

  const exit = useCallback(() => {
    setLeaveAsked(false);
    // Leaving mid-Session ends it now (the recap already recorded its own end).
    const phase = runRef.current.phase;
    if (phase !== "idle" && phase !== "recap") recordSession(Date.now());
    teardown();
    dispatch({ type: "cancel" });
    setView(origin.current);
  }, [teardown, setView, recordSession]);

  /**
   * Escape in a Session (UX audit NAV-2, 2026-11-17). A running Take is
   * stopped first, and kept: that is one press. Leaving is the next one, and
   * once there is anything to lose (a Take, or a warm-up running) it asks
   * rather than walking out on a key that sits next to the ones a player is
   * using (acceptance P2-1). With nothing played yet, or on the recap, it
   * leaves at once.
   */
  const escape = useCallback(() => {
    const state = runRef.current;
    const phase = state.phase;
    // Whatever is sounding stops first (w3-attempt, UXR F13); leaving is the next press.
    if (phase === "playing") return endTake();
    if (phase === "listening") return;
    if (phase === "looping") return endLoop();
    if (listen.active) return listen.stop({ tail: false });
    if (hear.active) return hear.stop({ tail: false });
    if (phase === "timed" && !state.ended && !state.paused) return togglePause();
    if (!leaveNeedsAsking(state)) return exit();
    setLeaveAsked(true);
  }, [endTake, endLoop, listen, hear, togglePause, exit]);

  /** The Exit button: the same question as Escape, by the same rule (acceptance P2-2). */
  const requestExit = useCallback(() => {
    if (!leaveNeedsAsking(runRef.current)) return exit();
    setLeaveAsked(true);
  }, [exit]);

  /**
   * The ready screen's key chooser (card #93): this Take in the key chosen, and
   * the choice kept for this Exercise until it is changed. `null`: back to a
   * new key each time, the one due next.
   */
  const chooseKey = useCallback(
    (seed: number | null) => {
      const at = currentStep(runRef.current);
      if (runRef.current.phase !== "ready" || at?.kind !== "exercise" || !at.pathId || !at.exerciseId) return;
      // `runPaths`: the player's own exercise's chooser answers too (t2e M5, pol3b).
      const found = exerciseOf(at, runPaths);
      if (!found) return;
      const id = chosenKeyId(at.pathId, at.exerciseId);
      const next = { ...chosenKeysRef.current };
      let to = seed;
      if (seed === null) {
        delete next[id];
        to = stepPageSeed(found.exercise, takesOf(progress, at.pathId, at.exerciseId), undefined);
      } else {
        const variant = found.exercise.variation?.variants[seed];
        if (!variant) return;
        next[id] = variant.id;
      }
      setChosenKeys(next);
      void storeSave(CHOSEN_KEYS_KEY, next).catch(() => {});
      if (to !== null) dispatch({ type: "setVariant", seed: to });
    },
    [runPaths, progress],
  );

  /**
   * Today's chosen exercises, built outside (t2e): `ChosenTodayParts` hands
   * them in when the choice, the list or the language changes. Nothing chosen,
   * twice: the same state, no render.
   */
  const setChosenParts = useCallback((next: ChosenParts) => {
    setChosenBuilt((prev) =>
      next.parts.length === 0 &&
      next.unbuiltKeys.length === 0 &&
      prev.parts.length === 0 &&
      prev.unbuiltKeys.length === 0
        ? prev
        : next,
    );
    // pol4: what was resolved, apart, so a first answer of "nothing to build" changes no plan.
    const resolved = next.resolved ?? "all";
    setChosenResolved((prev) =>
      prev === resolved || (prev !== "all" && resolved !== "all" && prev.join("\n") === resolved.join("\n")) ? prev : resolved,
    );
  }, []);

  const stayInSession = useCallback(() => setLeaveAsked(false), []);
  useEffect(() => {
    if (run.phase === "idle") setLeaveAsked(false);
  }, [run.phase]);

  return {
    run,
    plan,
    previewPlan,
    minutes,
    setMinutes,
    practiceView: preview ? ("neck" as PracticeView) : practiceView,
    setPracticeView,
    stepPlayback,
    /** The tour's look at a ready screen, not a Session being played. */
    preview,
    viewHintSeen,
    dismissViewHint,
    bandVolume,
    /** The player's stored band level, or null: none chosen, the app decides (`bandVolumeFor`). */
    bandChoice,
    setBandVolume,
    /**
     * The keys the Exercise on the stage can be played in, and which is on
     * (card #93). Empty for an Exercise without key variants.
     */
    keyChoices: exercise ? keyChoicesOf(exercise) : [],
    keySeed: seedOf(step),
    /** The key was chosen by the player, not picked in turn. */
    keyChosen:
      step?.kind === "exercise" && !!step.pathId && !!step.exerciseId
        ? chosenKeyId(step.pathId, step.exerciseId) in chosenKeys
        : false,
    chooseKey,
    directInput: input.directInput === true,
    /** The Take on the stage has a band under it. */
    hasBand: take?.exercise.backing.kind === "jam",
    paths,
    myPaths,
    /** What Today plans from: the mix or one Path (`focus.ts`). */
    today,
    /**
     * The player's exercises in today's plans (t2e), and how many chosen for
     * today could not be built (left out; Today says so).
     */
    chosenToday: chosen,
    chosenUnbuilt: chosenToday.unbuilt,
    /** Today's added exercises are still being built (pol4, t2e L6): Start waits, Today says so. */
    chosenPending,
    /** Today's finisher, the player's jam, in today's plans (c5a1b), or null. */
    finisherToday: finisher,
    /** The clock today's plan is read by: Paths reads today's choice by it too (t2eb, M4). */
    planClock,
    todayFocus,
    setTodayFocus,
    /** The Paths switched out of the daily mix. */
    offMix,
    setInMix,
    progress,
    /** rem2c: `progress.takes` came from a read that answered (false before it, or when it failed). */
    takesKnown,
    take,
    exercise,
    stepNow: step,
    prepared,
    engineTrouble,
    live,
    lights,
    big,
    /**
     * The quiet line after a practice try, on the ready screen (`tryLine`,
     * w3-attempt): where it stopped, or "three tries at 80, try 75?". Null: none.
     */
    tryLine: tryLineNow,
    /**
     * The tempo the step on screen started at because the player set it last
     * time (`chosenTempo.ts`), or null. The caption says it while the stepper is on it.
     */
    rememberedTempo,
    /** The line under the stepper, as data (`tempoCaption`); the words are the screen's. */
    tempoCaption: captionNow,
    /**
     * The tempo the next Take will play: what the stepper shows (`nextTakeBpm`).
     * On a result whose big action is "again", that action's tempo; else `run.bpm`.
     * − / + step from it.
     */
    nextTakeBpm: nextBpmNow,
    /**
     * On a result, the tempo change the app suggests for the next Take
     * (`{ from: the Take's tempo, to: nextTakeBpm }`), for "Stay at {from}"
     * (`actions.stayAtTempo`). Null when the next Take is at the same tempo.
     */
    suggested,
    /** What − / + can do now, and why one is off (`tempoNudges`, under the ladder on ordinary steps). */
    nudges: nudgesNow,
    /** "Loop the first bar", when it is offered here, and whether it leads the tonal row. */
    loop,
    /** "Hear bar N: yours, then the demo" on the result note (c5b2). */
    hear,
    /** The loop's sound has the engine (looping, or not let go yet): no hear-back then. */
    loopSound,
    /** The loop running now, built to play: the neck and the tab draw it. */
    loopPlan,
    /** "This one is for your eyes" is offered on this result. */
    eyes,
    working: run.phase === "listening",
    /** Watch with Sound: one pass heard before it is played (card #28). */
    listen,
    /** Milliseconds played this Session, less the time the Watch demo played. */
    playedMs: playedMs(run.startedAt, run.now, demoClock),
    /**
     * On the recap, the milliseconds this Session counts (`countedSessionMs`):
     * exactly what it recorded for Progress (w3-attempt-recap). Null elsewhere.
     */
    countedMs: run.phase === "recap" && run.startedAt === activity.current.startedAt ? countedAt(run.now) : null,
    // The tour's look shows a first ready screen, with nothing to go back to.
    canGoBack: !preview && canGoBack(run),
    /** Escape asked "Leave this Session?" and it has not been answered. */
    leaveAsked,
    /** A block asked for from the bar while something runs: "Go there?" waits on this. */
    jumpAsked,
    /** The Session's own ask for the input. */
    inputStart,
    /** Grade my playing: on, off, or ask (`session/grading.ts`). */
    grading,
    setGrading,
    /** Grading is "ask" and this Session's ready screen is asking. */
    asking,
    /** "Remember my choice", under the ask's two buttons. */
    askRemember,
    setAskRemember,
    /** Placement's verdict, on the result that ended its climb. */
    placed,
    /** Where this Session goes back to when it ends. */
    origin: origin.current,
    actions: {
      startToday,
      previewToday,
      startTodayAt,
      swapOptionsAt,
      confirmSwap,
      undoSwap,
      playExercise,
      setChosenParts,
      todayNow,
      chooseStep,
      chooseLevel,
      go,
      goKey,
      slower,
      faster,
      again,
      moreMinutes,
      closeTo,
      next,
      togglePause,
      restart,
      /** One gesture of the single footswitch (MainWindow's `useSessionPedal`). */
      pedal,
      stayAtTempo,
      back,
      findEdgeFromHere,
      findEdge,
      exit,
      escape,
      requestExit,
      stayInSession,
      subscribe,
      startPath,
      unsubscribe,
      testOut,
      answerFair,
      answerHeardIt,
      startLoop,
      endLoop,
      upTo,
      eyesTake,
      answerUpstroke,
      cycleView,
      jump,
      previous,
      confirmJump,
      stayHere,
      playUngraded,
      gradeAgain,
      decide,
      startInput: startInputNow,
    },
  };
}

export type SessionRun = ReturnType<typeof useSessionRun>;
