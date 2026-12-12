/**
 * The Session planner: given minutes, Paths and history, what to play and why.
 *
 * Plain deterministic code, no model and no randomness (`BRIEF.md` rule 3): the
 * same input gives the same Session, so it can be tested and argued with. A
 * reason is data, a code plus the measured values, and `coachWords.ts` turns it
 * into a sentence. That is why no sentence can state something the planner did
 * not compute.
 *
 * ## How the time is spent
 *
 * The total always equals what the player chose (`shape`).
 *
 * | Minutes | Coming back as usual              | After a break                    |
 * |---------|-----------------------------------|----------------------------------|
 * | 5       | lead 5                            | recap 5                          |
 * | 10      | warm-up 2, lead 4, other 4        | recap 3, lead 3, other 4         |
 * | 15      | warm-up 2, lead 5, 4, 4           | recap 3, lead 4, 4, 4            |
 * | 20      | warm-up 2, lead 6, 4, 4, last 4   | recap 3, lead 5, 4, 4, last 4    |
 *
 * With a single Path the lead is one long block: 10 is warm-up 2, lead 8; 15 is
 * warm-up 2, lead 9, 4; 20 is warm-up 2, lead 9, 5, last 4 (UX audit TODAY-4).
 *
 * Across every subscribed Path (`plans/tasks/mvp/CONTENT.md`, the adopted
 * algorithm; the questions it asks of the history are in `rotation.ts`):
 *
 * - One Path leads: the one that has waited longest to lead, ties to the
 *   player's order; a Path unplayed four days or more jumps the queue.
 * - The warm-up slot is a benchmark Take on days 1, 7, 14 and 21 of a Path.
 * - Each other Path gets one block, the one played longest ago first; then
 *   reviews that are due (1, 3, 7, 14, 30 days); then the lead's next Exercise.
 * - At twenty the last block is a finisher with the band (a jam-backed
 *   Exercise at a tempo already passed), else a review, else Find my edge, else
 *   the band.
 * - At most four graded, blocks of three minutes or more, one Session in three
 *   (from fifteen minutes) gives two of the lead's minutes to a self-checked
 *   "your turn" item. A new Path's first block is placement; an Exercise three
 *   Sessions without a new clean rung is parked for two days. A Path with
 *   nothing today says why in `skipped`.
 *
 * Which Paths it is given is Today's choice (`focus.ts`): the daily mix, or
 * one Path for the day (`focused`), which plans that Path alone and fills time
 * it has no fresh work for with its passed Exercises at a higher tempo.
 *
 * Five minutes is one thing rather than two thin slices: splitting it leaves no
 * time for a second Take of anything (the mocks' open question 12).
 *
 * ## What counts as a break
 *
 * Seven days or more since the last Take. A week away drops one rung, two weeks
 * two, a month three. These are design values with no player behind them yet
 * (the mocks' open question 11).
 */
import type { Exercise, PathDoc, Step } from "../paths/format";
import { climbFrom, firstRung, gradedRungs, hasRungBelow, rungAbove, rungBelow } from "./ladder";
import {
  calendarDaysBetween,
  cleanTempoOf,
  currentStepOf,
  daysBetween,
  factsOf,
  isExercisePassed,
  isGradable,
  isMarkedNotFair,
  isStepSkipped,
  isUngradedTake,
  lastCaughtTake,
  quotableCleanTempoOf,
  takesOf,
} from "./progress";
import type { PlayerProgress } from "./progress";
import { pickVariantSeed, warmupsOf } from "./variants";
import {
  benchmarkDue,
  dueReviews,
  finisherPick,
  isNewPath,
  isParked,
  lastPlayedAt,
  othersByLastPlayed,
  parkedUntil,
  pickFocus,
  placementPicks,
  restDaysLeft,
  sessionCount,
  yourTurnPicks,
} from "./rotation";
import { isCustomTake } from "./myExercises";
import type { FinisherChoice } from "./finisherToday";

/**
 * Sessions with a Path Take in them (t2bb): which warm-up turns up and the
 * "your turn" cadence follow the Path Sessions only. A Session of nothing but
 * My exercises moves neither (it still counts as time away not taken).
 */
function pathSessionCount(progress: PlayerProgress): number {
  return sessionCount({ ...progress, takes: progress.takes.filter((t) => !isCustomTake(t)) });
}

export const PLAN_MINUTES = [5, 10, 15, 20] as const;
export type PlanMinutes = (typeof PLAN_MINUTES)[number];

/** Days away that make a coming-back Session. */
export const BREAK_DAYS = 7;

/** How far a value must clear its bar to climb two rungs instead of one. */
const CLEAR_MARGIN = 0.08;
/** How far below its bar a value must be to drop a rung straight away. */
const FAR_BELOW_MARGIN = 0.15;
/** Failed Takes in a row at one tempo before it eases off. */
const STRUGGLING_STREAK = 2;
/** A warm-up sits this far under the clean tempo. */
const WARMUP_SHARE = 0.8;
const MIN_WARMUP_BPM = 40;

/** Every reason a step can have. Each is a sentence in `session.why`. */
export type ReasonCode =
  | "firstEver"
  | "newExercise"
  /** Played only without grading: where the player left it (owner, 2026-11-18). */
  | "playedUngraded"
  /** The tempo the player set last time with the stepper, not played since (w3-attempt, `chosenTempo.ts`). */
  | "yourTempo"
  /** New, but started from a sibling's clean tempo rather than the first rung. */
  | "newFromSibling"
  | "newStep"
  | "belowBar"
  | "easing"
  | "climb"
  | "climbFast"
  | "notCaught"
  | "passedKeepGoing"
  | "nextInStep"
  | "review"
  | "recap"
  | "backEased"
  | "warmUp"
  | "warmUpClean"
  | "jam"
  | "edge"
  | "edgeCheck"
  | "edgeFirst"
  | "chosen"
  // Play now across every subscribed Path (`rotation.ts`).
  | "focusTurn"
  /** The player chose this one Path for today (`focus.ts`). */
  | "focusChosen"
  /** The player added this exercise of theirs to today (My exercises, t2e). */
  | "chosenToday"
  | "keepWarm"
  | "reviewDue"
  | "parked"
  | "skippedToday"
  | "finisher"
  /** The player made one of their jams today's finisher ("Make this my finisher", c5a1b). */
  | "finisherJam"
  | "placement"
  | "testOut"
  | "benchmark"
  | "yourTurn";

export type Reason = {
  code: ReasonCode;
  /** Measured values and names the sentence quotes. Nothing else may be quoted. */
  values: Record<string, string | number>;
};

/**
 * `edge` is Find my edge: the same Exercise, climbing while it passes.
 * `review` is two Takes at the stored clean tempo; `placement` is one easy Take
 * then one at the pass tempo; `test` is one Take at the pass tempo (Test out);
 * `benchmark` is the one Take a day-1/7/14/21 benchmark is.
 */
export type ExerciseRole =
  | "focus"
  | "next"
  | "recap"
  | "edge"
  | "review"
  | "placement"
  | "test"
  | "benchmark";

export type PlanStep =
  | {
      kind: "exercise";
      id: string;
      role: ExerciseRole;
      pathId: string;
      stepId: string;
      exerciseId: string;
      title: string;
      bpm: number;
      minutes: number;
      /** Which notes, when the Exercise has variants. */
      variantSeed: number | null;
      why: Reason;
      /** Why this Path is here today (whose turn it is), beside why this tempo. */
      context?: Reason;
      /**
       * Placement: a climb through `ladder` (about 75%, 100% and 120% of the
       * pass tempo), one Take each, stopping at the first miss (UX audit
       * TODAY-3). Passing at `passAtBpm` places the player past this Step; the
       * last rung passed moves on to `then`, the next Step's try.
       */
      placement?: { passAtBpm: number; ladder?: number[]; then: PlanStep | null };
      /** A benchmark Take's tag, written into its facts. */
      benchmark?: { day: number };
      /** The player swapped this in for the step of this title (`swap.ts`). */
      swappedFrom?: string;
      /**
       * It starts at a tempo the player set last time and has not played a
       * whole Take at since (`chosenTempo.ts`, w3-attempt). Set after planning,
       * never by the planner.
       */
      rememberedBpm?: number;
    }
  | {
      /** The click and nothing else, for a set time. Not graded. */
      kind: "metronome";
      id: string;
      title: string;
      bpm: number;
      subdivision: number;
      /** An Exercise to play over it, shown but not graded. */
      pathId?: string;
      exerciseId?: string;
      /** Which notes of that Exercise, when it has variants: a warm-up's change each Session. */
      variantSeed?: number | null;
      minutes: number;
      why: Reason;
      /** The player swapped this in for the step of this title (`swap.ts`). */
      swappedFrom?: string;
    }
  | {
      /** A band, for a set time. Not graded. */
      kind: "jam";
      id: string;
      title: string;
      /** A key the jam should suit. A hint; the library decides. */
      key?: string;
      /** The fun finisher: an Exercise played over the band at a tempo already passed. */
      pathId?: string;
      exerciseId?: string;
      bpm?: number;
      /**
       * The player's own jam, by id, made today's finisher (c5a1b): the runner
       * plays that jam from the library, as saved. Never with `exerciseId`.
       */
      jamId?: string;
      minutes: number;
      why: Reason;
    }
  | {
      /**
       * Ramp up, reached from a Session. The seam for Find my edge: the planner
       * does not choose this yet, and a result can offer it.
       */
      kind: "drill";
      id: string;
      title: string;
      startBpm: number;
      targetBpm: number;
      minutes: number;
      why: Reason;
    }
  | LoopStep;

/**
 * "Loop the first bar" (DESIGN 4.2, 9.3): the pattern bar (or two) that
 * slipped, slow, on repeat, until the player stops it. Not graded: it stores
 * no Take, moves no tempo and passes nothing. It is never one of a plan's
 * steps: the runner holds it beside the Exercise it came from (`RunState.loop`)
 * and goes back to that Exercise's ready screen when it stops.
 */
export type LoopStep = {
  kind: "loop";
  /** The Exercise step's id with `#loop`: never a block of the Session bar. */
  id: string;
  title: string;
  pathId: string;
  exerciseId: string;
  variantSeed: number | null;
  /** Bars of the pattern, from 1 (`src/coach/rounds.ts`), inclusive. */
  fromBar: number;
  toBar: number;
  bpm: number;
  /** Nothing: a loop runs until it is stopped, on the Exercise's own minutes. */
  minutes: number;
  why: Reason;
};

export type SessionMood = "first" | "returning" | "back";

export type SessionPlan = {
  minutes: PlanMinutes;
  mood: SessionMood;
  /** Whole days since the last Take. Null on a first Session. */
  daysAway: number | null;
  steps: PlanStep[];
  /** The Path that leads today, when there is one. */
  focusPathId?: string | null;
  /** Subscribed Paths with nothing today, and why. Today's footer. */
  skipped?: Array<{ pathId: string; why: Reason }>;
  /**
   * Exercises the player chose for today (`PlannerInput.chosen`) that did not
   * fit in the minutes, counted. Absent when every one fit, or none was chosen.
   */
  chosenLeftOut?: number;
  /**
   * Why `chosenLeftOut` did not fit, for Today to say the true reason (t2eb,
   * review M3): `minutes`, more minutes would make room; `graded`, the
   * Session's cap of `MAX_GRADED` graded Exercises, which more minutes do not
   * change. Present exactly when `chosenLeftOut` is.
   */
  chosenLeftOutWhy?: "minutes" | "graded";
  /** With `graded`: how many of the `MAX_GRADED` places today's Path blocks keep (the warm-up slot's and the lead's). */
  chosenPathPlaces?: number;
  /**
   * Due reviews the planner had today that went to make room for the chosen
   * exercises, counted (pol4, t2e L2), for Today to say so. They stay due
   * (a review is read from progress), so a later plan has them again.
   */
  chosenReviewsMoved?: number;
  /**
   * Today's finisher (`PlannerInput.finisher`) when this plan does not play it,
   * and why (c5a1bb, review M2): `minutes`, the plan is under
   * `FINISHER_MINUTES`; `noSlot`, the plan does not end with the band (its end
   * is a review that is due, the edge block, or the room went to the
   * exercises the player added), and a finisher never takes their place.
   * Absent when it plays, or when none was chosen.
   */
  finisherLeftOut?: { jam: string; why: "minutes" | "noSlot" };
};

/** One of the player's own exercises, chosen for today: its one-Step document and the Exercise. */
export type ChosenExercise = { path: PathDoc; exercise: Exercise };

export type PlannerInput = {
  minutes: PlanMinutes;
  /** The clock, passed in so a test can name the day. */
  now: number;
  /** The player's Paths. Only those with something gradable get a step. */
  paths: readonly PathDoc[];
  progress: PlayerProgress;
  /**
   * `path/exercise` keys the player swapped away from in the last plan: they go
   * to the back of their Path's list for this one (`swap.ts`), so the plan does
   * not serve straight back what was just turned down.
   */
  avoid?: ReadonlySet<string>;
  /**
   * The player chose this one Path for today (`focus.ts`): `paths` is that Path
   * alone. The focus block says so, and time the Path has no fresh work for
   * goes to its passed Exercises at a higher tempo (Find my edge) before the
   * focus block grows. Absent: the plan is exactly what it always was.
   */
  focused?: boolean;
  /**
   * The player chose to play without grading (owner, 2026-11-18): no
   * placement climb, which only means anything when it is graded. A new Path
   * starts on its first Exercise like any other.
   */
  ungraded?: boolean;
  /**
   * The player's own exercises chosen for today ("Add to today" on My
   * exercises, leg t2e), in the order chosen. Each is a block right after the
   * warm-up, and the planner's own blocks make room (`withChosen`). The planner
   * never adds one by itself. Absent or empty: the plan is exactly what it
   * always was.
   */
  chosen?: readonly ChosenExercise[];
  /**
   * One of the player's jams, made today's finisher by a press ("Make this my
   * finisher", c5a1b; `finisherToday.ts`), its jam known to be in the library.
   * It takes the place of the planner's own band block at the end of the plan
   * (`finisherSlotOf`: the finisher over the band, or the plain band) and of
   * nothing else, for that block's minutes, ungraded (c5a1bb, review M2): never
   * a review that is due, the edge block, the warm-up or the exercises the
   * player added. A plan with no such block is exactly what it always was, and
   * says so in `finisherLeftOut`. Absent: the plan is exactly what it always
   * was.
   */
  finisher?: FinisherChoice | null;
};

/** The minutes a plan must have for a finisher slot (the last block at twenty). */
export const FINISHER_MINUTES: PlanMinutes = 20;

/** The finisher block of the player's own jam: ungraded, no Exercise, the jam's name as its title. */
function finisherJamStep(finisher: FinisherChoice, minutes: number): PlanStep {
  return {
    kind: "jam",
    id: "finisher",
    title: finisher.title,
    jamId: finisher.jamId,
    minutes,
    why: { code: "finisherJam", values: { jam: finisher.title } },
  };
}

/** The player's own jam as today's finisher (c5a1b). */
export function isFinisherJam(step: PlanStep): boolean {
  return step.kind === "jam" && typeof step.jamId === "string";
}

/**
 * Where today's finisher goes in `plan`, or -1 (c5a1bb, review M2): the
 * planner's own band block at the end of a plan of `FINISHER_MINUTES` or more
 * (its finisher over the band, `id: "finisher"`, or the plain band when it had
 * nothing else to end on), or the player's finisher already there. A review,
 * the edge block, an exercise the player added: never.
 */
export function finisherSlotOf(plan: { minutes: number; steps: readonly PlanStep[] }): number {
  if (plan.minutes < FINISHER_MINUTES || plan.steps.length === 0) return -1;
  const at = plan.steps.length - 1;
  const last = plan.steps[at];
  return last.kind === "jam" && (last.id === "finisher" || last.id === "jam") ? at : -1;
}

/**
 * Where today's finisher stands in `plan` (c5a1bc, review H1): `slot`, the
 * plan ends with the band and the finisher plays there; `minutes`, the plan is
 * under `FINISHER_MINUTES` and the plan the player would get at
 * `FINISHER_MINUTES` (`atTwenty`, asked only then) does have the slot, so
 * "choose 20 minutes to play it" is true; `noSlot`, neither (an empty plan, a
 * plan that ends on a review, the edge block or an exercise the player added,
 * at its own minutes and at twenty). The one decision behind the planner's
 * `finisherLeftOut` (Today's footnote) and `make_finisher`'s proposal and
 * receipt, so they cannot disagree. Pure: `atTwenty` is the caller's plan.
 */
export type FinisherPlace = "slot" | "minutes" | "noSlot";
export function finisherPlaceOf(
  plan: { minutes: number; steps: readonly PlanStep[] },
  atTwenty: () => { minutes: number; steps: readonly PlanStep[] },
): FinisherPlace {
  if (finisherSlotOf(plan) >= 0) return "slot";
  if (plan.steps.length === 0 || plan.minutes >= FINISHER_MINUTES) return "noSlot";
  return finisherSlotOf(atTwenty()) >= 0 ? "minutes" : "noSlot";
}

/** Today's finisher in place of the planner's own band block, or said not to fit (`finisherLeftOut`). */
function withFinisher(plan: SessionPlan, finisher: FinisherChoice, input: PlannerInput): SessionPlan {
  if (plan.steps.length === 0) return plan;
  const place = finisherPlaceOf(plan, () => planSession({ ...input, minutes: FINISHER_MINUTES, finisher: null }));
  if (place !== "slot") return { ...plan, finisherLeftOut: { jam: finisher.title, why: place } };
  const at = finisherSlotOf(plan);
  const steps = plan.steps.slice();
  const band = steps[at];
  const gone = "pathId" in band ? band.pathId : undefined;
  steps[at] = finisherJamStep(finisher, band.minutes);
  // The band's finisher was its Path's only block (review L-a): that Path now rests today, and Today says so.
  if (gone && plan.skipped && !steps.some((s) => "pathId" in s && s.pathId === gone)) {
    const paths = input.paths.filter((path) => path.steps.some((s) => s.exercises.some(isGradable)));
    return { ...plan, steps, skipped: skippedOf(paths, steps, input.progress, input.now) };
  }
  return { ...plan, steps };
}

/** How many rungs to come down after this long away. */
export function rungsToDrop(daysAway: number): number {
  if (daysAway >= 30) return 3;
  if (daysAway >= 14) return 2;
  if (daysAway >= BREAK_DAYS) return 1;
  return 0;
}

/** Percent, for a sentence. */
function pct(value: number): number {
  return Math.round(value * 100);
}

type Tempo = { bpm: number; why: Reason };

/** A new Exercise starts at this share of a sibling's clean tempo (UX audit TODAY-4). */
export const SIBLING_START_SHARE = 0.8;

/** Beats between the two closest notes: the note grid, as a number. Null: unknown. */
function beatsPerNote(exercise: Exercise): number | null {
  const gap = exercise.computed?.minGapMsAtTop;
  const top = Math.max(0, ...exercise.tempo.rungs.map((r) => r.bpm));
  return gap && top ? (gap * top) / 60_000 : null;
}

/**
 * Where a new Exercise starts when the player is already clean on another in
 * the same Step: about 80% of that clean tempo, as notes per second, so a
 * sixteenth-note sibling at 100 starts an eighth-note Exercise near 160 and
 * not at the ladder's first rung (UX audit TODAY-4: "50 BPM whatever the note
 * grid"). The sibling is the one practised last. A graded rung at or under
 * that, never under the first rung and never over the pass tempo. Null when
 * there is no sibling with a clean tempo, or it would start at the first rung
 * anyway.
 */
function siblingStart(
  path: PathDoc,
  exercise: Exercise,
  progress: PlayerProgress,
): { bpm: number; clean: number | null; title: string } | null {
  const step = path.steps.find((s) => s.exercises.some((e) => e.id === exercise.id));
  const own = beatsPerNote(exercise);
  if (!step || own === null) return null;
  const siblings = step.exercises
    .filter((e) => e.id !== exercise.id && isGradable(e))
    .flatMap((e) => {
      const row = progress.ceilings.find((c) => c.exerciseKey === `${path.id}/${e.id}`);
      const grid = beatsPerNote(e);
      return row && grid !== null ? [{ e, clean: row.cleanBpm, at: row.lastPracticed ?? 0, grid }] : [];
    })
    .sort((a, b) => b.at - a.at);
  const sibling = siblings[0];
  if (!sibling) return null;
  // The tempo is worked out from the stored ceiling (the planner's input); the
  // sentence quotes it only when it is also the clean tempo the app shows
  // (`quotableCleanTempoOf`, nf1c). Otherwise null: "newFromSiblingNoClean".
  const quoted = quotableCleanTempoOf(progress, path.id, sibling.e.id);
  // The same notes per second on this Exercise's grid, then 80% of that.
  const target = SIBLING_START_SHARE * sibling.clean * (own / sibling.grid);
  const rungs = gradedRungs(exercise);
  const passAt = exercise.tempo.passAtBpm ?? Infinity;
  const under = rungs.filter((r) => r <= target && r <= passAt);
  const bpm = under.length > 0 ? under[under.length - 1] : firstRung(exercise);
  if (bpm <= firstRung(exercise)) return null;
  return { bpm, clean: quoted, title: sibling.e.title };
}

/**
 * What tempo to play an Exercise at next, from its own history.
 *
 * - Nothing yet: the first rung.
 * - Last Take unheard: the same tempo. It said nothing about the player.
 * - Passed: up a rung, or two if it cleared the bar by a distance.
 * - Below the bar: stay; come down a rung if it was far below or it is the
 *   second miss in a row here.
 */
export function tempoFor(path: PathDoc, exercise: Exercise, progress: PlayerProgress): Tempo {
  // A Take played without grading said nothing about the bar: as if it were not there.
  const takes = takesOf(progress, path.id, exercise.id).filter((t) => !isUngradedTake(t));
  const passAt = exercise.tempo.passAtBpm ?? firstRung(exercise);
  const values = { exercise: exercise.title };

  // Played, but only without grading: not new, and the tempo is the one the
  // player chose last time. Practice is practice (owner, 2026-11-18).
  const played = takesOf(progress, path.id, exercise.id);
  if (takes.length === 0 && played.length > 0) {
    const bpm = played[0].bpm;
    return { bpm, why: { code: "playedUngraded", values: { ...values, bpm } } };
  }

  if (takes.length === 0) {
    const sibling = siblingStart(path, exercise, progress);
    if (sibling) {
      return {
        bpm: sibling.bpm,
        why: {
          code: "newFromSibling",
          values: {
            ...values,
            bpm: sibling.bpm,
            ...(sibling.clean === null ? {} : { clean: sibling.clean }),
            sibling: sibling.title,
          },
        },
      };
    }
    return { bpm: firstRung(exercise), why: { code: "newExercise", values } };
  }

  const last = lastCaughtTake(takes);
  if (!last || takes[0].id !== last.id) {
    return {
      bpm: takes[0].bpm,
      why: { code: "notCaught", values: { ...values, bpm: takes[0].bpm } },
    };
  }

  const facts = factsOf(last);
  if (last.passed) {
    const stored = cleanTempoOf(progress, path.id, exercise.id);
    const clean = stored ?? last.bpm;
    if (clean >= passAt) {
      // The tempo stays on the ceiling; the words quote it only when the app
      // shows the same clean tempo (nf1c), and never the tempo of a Take marked
      // not fair. Otherwise "passedKeepGoingNoClean", with no number.
      const quoted =
        stored === null
          ? isMarkedNotFair(last)
            ? null
            : last.bpm
          : quotableCleanTempoOf(progress, path.id, exercise.id);
      return {
        bpm: Math.min(rungAbove(exercise, clean), rungAbove(exercise, passAt)),
        why: { code: "passedKeepGoing", values: quoted === null ? values : { ...values, bpm: quoted } },
      };
    }
    const value = facts.headlineValue;
    const min = facts.headlineMin;
    const cleared = typeof value === "number" && typeof min === "number" && value >= min + CLEAR_MARGIN;
    // Under the ladder (a learning tempo, w3-attempt) a pass climbs 10, never
    // past the first rung; on it, a rung or two as always (`climbFrom`).
    const next = Math.min(climbFrom(exercise, last.bpm, cleared ? 2 : 1), passAt);
    return {
      bpm: next,
      why: {
        code: cleared ? "climbFast" : "climb",
        values: {
          ...values,
          bpm: last.bpm,
          next,
          ...(cleared && typeof value === "number" ? { value: pct(value) } : {}),
        },
      },
    };
  }

  const value = facts.headlineValue;
  const min = facts.headlineMin;
  const metric = facts.headlineMetric ?? "timingEvenness";
  const measured = typeof value === "number" && typeof min === "number";
  const farBelow = measured && value < min - FAR_BELOW_MARGIN;

  let streak = 0;
  for (const take of takes) {
    if (!take.caught) continue;
    if (take.bpm !== last.bpm || take.passed) break;
    streak += 1;
  }

  if ((farBelow || streak >= STRUGGLING_STREAK) && hasRungBelow(exercise, last.bpm)) {
    const next = rungBelow(exercise, last.bpm);
    return {
      bpm: next,
      why: {
        code: "easing",
        values: {
          ...values,
          metric,
          bpm: last.bpm,
          next,
          count: streak,
          ...(measured ? { value: pct(value), bar: pct(min) } : {}),
        },
      },
    };
  }

  return {
    bpm: last.bpm,
    why: {
      code: "belowBar",
      values: {
        ...values,
        metric,
        bpm: last.bpm,
        ...(measured ? { value: pct(value), bar: pct(min) } : {}),
      },
    },
  };
}

export type Pick = { path: PathDoc; step: Step; exercise: Exercise };

/** The gradable Exercises of a Path from a Step on, in order. */
function exercisesFrom(path: PathDoc, step: Step): Pick[] {
  const from = path.steps.findIndex((s) => s.id === step.id);
  const out: Pick[] = [];
  for (const s of path.steps.slice(Math.max(0, from))) {
    for (const exercise of s.exercises) {
      if (isGradable(exercise)) out.push({ path, step: s, exercise });
    }
  }
  return out;
}

/** The next things to work on in a Path, most urgent first. */
export function worklist(path: PathDoc, progress: PlayerProgress): Pick[] {
  const step = currentStepOf(progress, path);
  const open = exercisesFrom(path, step).filter(
    (pick) => !isExercisePassed(progress, path.id, pick.exercise),
  );
  if (open.length > 0) return open;
  // Everything from here on is passed, so go back over what is left anywhere,
  // the least recently played first.
  // A Step skipped by the chosen Level is not "left" anywhere: it stays out.
  const every = path.steps
    .filter((s) => !isStepSkipped(progress, path, s))
    .flatMap((s) => s.exercises.filter(isGradable).map((exercise) => ({ path, step: s, exercise })));
  const lastPlayed = (pick: Pick) =>
    takesOf(progress, path.id, pick.exercise.id)[0]?.startedAt ?? 0;
  return [...every].sort((a, b) => lastPlayed(a) - lastPlayed(b));
}

function variantFor(pick: Pick, progress: PlayerProgress): number | null {
  const takes = takesOf(progress, pick.path.id, pick.exercise.id);
  return pickVariantSeed(pick.exercise, takes.length, takes[0]?.variantSeed);
}

/**
 * A warm-up tempo: comfortably under what the player has shown is clean.
 *
 * Not held to the ladder. A warm-up is not graded, so it can go under the first
 * rung, which is the whole point when the first rung is all they have passed.
 */
export function warmupBpm(exercise: Exercise, clean: number | null): number {
  if (clean === null) return firstRung(exercise);
  return Math.max(MIN_WARMUP_BPM, Math.round((clean * WARMUP_SHARE) / 5) * 5);
}

/**
 * How much faster, in notes a second, a pack warm-up may be than the focus
 * block before the focus Exercise takes its place. A little over is a warm-up;
 * three times over (triplets at 60 before a Step at under a note a second) is
 * the hardest thing in the Session.
 */
const WARMUP_HARDER_THAN = 1.25;

/** Notes per second at a tempo, from the note grid; null when it is unknown. */
export function notesPerSecond(exercise: Exercise, bpm: number): number | null {
  const grid = beatsPerNote(exercise);
  return grid ? bpm / 60 / grid : null;
}

/**
 * A warm-up's tempo on any Exercise: a pack warm-up reads its reference's clean
 * tempo (or has its own with no history); anything else is 80% of its own clean.
 */
export function warmupTempo(
  path: PathDoc,
  warmup: Exercise,
  progress: PlayerProgress,
): { bpm: number; clean: number | null } {
  const plan = warmup.warmup;
  const reference = plan?.referenceExercise ?? warmup.id;
  const clean = cleanTempoOf(progress, path.id, reference);
  const bpm = plan
    ? clean === null
      ? plan.fallbackBpm
      : Math.max(MIN_WARMUP_BPM, Math.round((clean * plan.startAtCleanRatio) / 5) * 5)
    : warmupBpm(warmup, clean);
  // `clean` here is for the words only (`warmupStepOn`): the ceiling the tempo
  // above came from, when the app shows the same clean tempo (nf1c).
  return { bpm, clean: quotableCleanTempoOf(progress, path.id, reference) };
}

/**
 * The fastest a warm-up on `warmup` may go before `focus` at `focusBpm`, to the
 * warm-up's rounding (`WARMUP_HARDER_THAN`). Null when either note grid is
 * unknown, which sets no limit.
 */
export function warmupCeiling(warmup: Exercise, focus: Exercise, focusBpm: number): number | null {
  const unit = notesPerSecond(warmup, 60);
  const focusRate = notesPerSecond(focus, focusBpm);
  if (unit === null || focusRate === null) return null;
  // notesPerSecond is linear in the tempo: 60 BPM gives `unit`.
  return Math.floor((focusRate * WARMUP_HARDER_THAN * 60) / unit / 5) * 5;
}

/**
 * One warm-up step on a chosen Exercise, with the reason its tempo has.
 * `clean` is the clean tempo the reason quotes (`quotableCleanTempoOf`), null
 * for none to quote.
 */
export function warmupStepOn(
  path: PathDoc,
  warmup: Exercise,
  progress: PlayerProgress,
  minutes: number,
  bpm: number,
  clean: number | null,
): Extract<PlanStep, { kind: "metronome" }> {
  const variantSeed = pickVariantSeed(warmup, pathSessionCount(progress), undefined);
  // Its own backing: a warm-up's grid need not be the focus Exercise's.
  const backing = warmup.backing.kind === "click" ? warmup.backing.subdivision : 1;
  return {
    kind: "metronome",
    id: "warmup",
    title: warmup.title,
    bpm,
    subdivision: backing,
    pathId: path.id,
    exerciseId: warmup.id,
    ...(variantSeed === null ? {} : { variantSeed }),
    minutes,
    why:
      clean === null
        ? { code: "warmUp", values: { bpm } }
        : { code: "warmUpClean", values: { bpm, clean } },
  };
}

function warmupStep(focus: Pick, progress: PlayerProgress, minutes: number, focusBpm?: number): PlanStep {
  const { path, exercise } = focus;
  // The focus Exercise itself at 80% of its clean tempo, once there is one: the
  // warm-up is then the day's own material, under the speed it is played at
  // (UX audit TODAY-5). Before that, a pack's own warm-ups, in turn so the
  // notes change from day to day, with a variant of their own each Session.
  const focusClean = cleanTempoOf(progress, path.id, exercise.id);
  const own = warmupsOf(path, focus.step.id);
  const sessions = pathSessionCount(progress);
  let warmup = focusClean === null && own.length > 0 ? own[sessions % own.length] : exercise;
  // A pack's warm-up says whose clean tempo it reads and what share of it to
  // start at; with no history it has a tempo of its own.
  let plan = warmup.warmup;
  let reference = plan?.referenceExercise ?? exercise.id;
  let clean = cleanTempoOf(progress, path.id, reference);
  let bpm = plan
    ? clean === null
      ? plan.fallbackBpm
      : Math.max(MIN_WARMUP_BPM, Math.round((clean * plan.startAtCleanRatio) / 5) * 5)
    : warmupBpm(exercise, clean);
  // A warm-up is never harder than what it warms up for: a pack warm-up that
  // asks for more notes a second than the focus block does gives way to the
  // focus Exercise, slower (Sweep Beginner warmed up in triplets at 60 for a
  // Step played at under one note a second).
  if (warmup !== exercise && focusBpm !== undefined) {
    const warmRate = notesPerSecond(warmup, bpm);
    const focusRate = notesPerSecond(exercise, focusBpm);
    if (warmRate !== null && focusRate !== null && warmRate > focusRate * WARMUP_HARDER_THAN) {
      warmup = exercise;
      plan = undefined;
      reference = exercise.id;
      clean = focusClean;
      bpm = warmupBpm(exercise, clean);
    }
  }
  // The tempo comes from the stored ceiling; the reason quotes it only when the
  // app shows the same clean tempo for that Exercise (nf1c).
  const quoted = clean === null ? null : quotableCleanTempoOf(progress, path.id, reference);
  return warmupStepOn(path, warmup, progress, minutes, bpm, quoted);
}

/** Minutes Find my edge gets, planned or added from a result. */
export const EDGE_MINUTES = 3;

/**
 * Find my edge on one Exercise, from `bpm`.
 *
 * Starts where the player is known to be clean when nothing else is said, so
 * the first Take is one they can pass and the climb begins from a real number.
 */
export function edgeStep(
  pick: { path: PathDoc; step: Step; exercise: Exercise },
  progress: PlayerProgress,
  options: { id?: string; bpm?: number; why?: Reason; minutes?: number } = {},
): PlanStep {
  const clean = cleanTempoOf(progress, pick.path.id, pick.exercise.id);
  const bpm = options.bpm ?? clean ?? tempoFor(pick.path, pick.exercise, progress).bpm;
  // The start is the stored ceiling; "Last time it was N" quotes it only when
  // the app shows the same clean tempo (nf1c), otherwise the first-look words.
  // The stored reason code then reads `edgeFirst` (only the export reads it).
  const quoted = clean === null ? null : quotableCleanTempoOf(progress, pick.path.id, pick.exercise.id);
  const why: Reason =
    options.why ??
    (quoted === null
      ? { code: "edgeFirst", values: { bpm } }
      : { code: "edgeCheck", values: { clean: quoted } });
  return exerciseStep(
    pick,
    options.id ?? "edge",
    "edge",
    { bpm, why },
    options.minutes ?? EDGE_MINUTES,
    progress,
  );
}

export function exerciseStep(
  pick: Pick,
  id: string,
  role: ExerciseRole,
  tempo: Tempo,
  minutes: number,
  progress: PlayerProgress,
): Extract<PlanStep, { kind: "exercise" }> {
  return {
    kind: "exercise",
    id,
    role,
    pathId: pick.path.id,
    stepId: pick.step.id,
    exerciseId: pick.exercise.id,
    title: pick.exercise.title,
    bpm: tempo.bpm,
    minutes,
    variantSeed: variantFor(pick, progress),
    why: tempo.why,
  };
}

/** Come down `drop` rungs from where it would be, and say so. */
function eased(pick: Pick, tempo: Tempo, drop: number, daysAway: number, progress: PlayerProgress): Tempo {
  // Words only: the ceiling `tempo` came from, when the app shows the same
  // clean tempo (nf1c); otherwise "backEasedNoClean".
  const clean = quotableCleanTempoOf(progress, pick.path.id, pick.exercise.id);
  // Never faster: from a learning tempo `rungBelow` would answer the first rung.
  const bpm = Math.min(tempo.bpm, rungBelow(pick.exercise, tempo.bpm, drop));
  return {
    bpm,
    why: {
      code: "backEased",
      values: { days: daysAway, bpm, ...(clean === null ? {} : { clean }) },
    },
  };
}

/** What a player just coming back last played, the point to pick up from. */
function recapPick(paths: readonly PathDoc[], progress: PlayerProgress): Pick | null {
  // The last Path Take: a custom one since is not a point to pick up from (t2bb).
  const last = progress.takes.find((t) => !isCustomTake(t));
  if (!last) return null;
  const path = paths.find((p) => p.id === last.pathId);
  if (!path) return null;
  for (const step of path.steps) {
    const exercise = step.exercises.find((e) => e.id === last.exerciseId);
    if (exercise && isGradable(exercise)) return { path, step, exercise };
  }
  return null;
}


/** The most graded Exercises one Session holds. */
export const MAX_GRADED = 4;
/** A block is at least this long: time for two Takes and a breath. */
export const MIN_BLOCK_MINUTES = 3;
/** A "your turn" block: short, self-checked, not graded. */
export const YOUR_TURN_MINUTES = 2;
/** One Session in this many, from fifteen minutes up, has a "your turn" block. */
export const YOUR_TURN_EVERY = 3;
/** Each further Step placement tries, inside the placement block. */
const PLACEMENT_NEXT_MINUTES = 2;

/**
 * How the chosen minutes are split. See the table at the top of this file.
 * `blocks[0]` is the focus Path's; the others are one each for the rest.
 */
function shape(minutes: PlanMinutes, back: boolean, single = false): { warm: number; blocks: number[] } {
  const table: Record<PlanMinutes, { warm: number; blocks: number[] }> = {
    5: { warm: 0, blocks: [5] },
    10: { warm: 2, blocks: [4, 4] },
    15: { warm: 2, blocks: [5, 4, 4] },
    20: { warm: 2, blocks: [6, 4, 4, 4] },
  };
  // One Path: one long focus block (UX audit TODAY-4). Four minutes is two
  // Takes and a breath, too short to climb to a pass; with nobody else to keep
  // warm the time is better spent there, then a review, then the finisher.
  const single_: Record<PlanMinutes, { warm: number; blocks: number[] }> = {
    5: { warm: 0, blocks: [5] },
    10: { warm: 2, blocks: [8] },
    15: { warm: 2, blocks: [9, 4] },
    20: { warm: 2, blocks: [9, 5, 4] },
  };
  const row = (single ? single_ : table)[minutes];
  // The recap takes the warm-up's place and a minute of the focus, so it is a
  // block of its own length.
  if (back && row.warm > 0) {
    return { warm: row.warm + 1, blocks: [row.blocks[0] - 1, ...row.blocks.slice(1)] };
  }
  return { warm: row.warm, blocks: [...row.blocks] };
}

const key = (pick: { path: PathDoc; exercise: Exercise }) => `${pick.path.id}/${pick.exercise.id}`;

/**
 * The worklist with parking applied: an Exercise that has gone three Sessions
 * without a new clean rung waits behind the open ones for two days.
 */
export function openWork(path: PathDoc, progress: PlayerProgress, now: number, avoid?: ReadonlySet<string>) {
  const list = worklist(path, progress);
  const parked = list.filter((p) => isParked(progress, path.id, p.exercise, now));
  // Swapped away last time: behind the open ones, ahead of the parked.
  const avoided = avoid?.size ? list.filter((p) => !parked.includes(p) && avoid.has(key(p))) : [];
  const fresh = list.filter((p) => !parked.includes(p) && !avoided.includes(p));
  return { list: [...fresh, ...avoided, ...parked], parkedHead: parked.includes(list[0]) ? list[0] : null };
}

/** The shares of the pass tempo placement climbs through, one Take each. */
export const PLACEMENT_SHARES = [0.75, 1, 1.2] as const;

/**
 * Placement's tempos on one Exercise: the graded rung at or under 75% of the
 * pass tempo (never under the first), the pass tempo, and the rung at or under
 * 120% of it when the ladder goes that high. Ascending, no repeats.
 */
export function placementLadder(exercise: Exercise, passAt: number): number[] {
  const rungs = gradedRungs(exercise);
  const atOrUnder = (target: number) => {
    const under = rungs.filter((r) => r <= target);
    return under.length > 0 ? under[under.length - 1] : firstRung(exercise);
  };
  const easy = Math.min(passAt, Math.max(firstRung(exercise), atOrUnder(PLACEMENT_SHARES[0] * passAt)));
  const high = atOrUnder(PLACEMENT_SHARES[2] * passAt);
  return [...new Set([easy, passAt, ...(high > passAt ? [high] : [])])];
}

/**
 * The rest of a Session, planned again after placement moved the player on a
 * Path (UX audit TODAY-3: later blocks still served Step 1 after a skip). Each
 * later block of that Path that was the Path's next work ("focus" or "next")
 * takes the next open Exercise from where the player now is, keeping its id
 * and minutes. Everything else stays as it was.
 */
export function replanRest(
  rest: readonly PlanStep[],
  path: PathDoc,
  progress: PlayerProgress,
  now: number,
  played: ReadonlySet<string> = new Set(),
): PlanStep[] {
  const used = new Set(played);
  const list = openWork(path, progress, now).list;
  return rest.map((step) => {
    if (step.kind !== "exercise" || step.pathId !== path.id) return step;
    if (step.role !== "focus" && step.role !== "next") return step;
    const pick = list.find((p) => !used.has(p.exercise.id));
    if (!pick) return step;
    used.add(pick.exercise.id);
    const tempo = tempoFor(path, pick.exercise, progress);
    const why: Reason =
      takesOf(progress, path.id, pick.exercise.id).length > 0
        ? tempo.why
        : tempo.why.code === "newFromSibling"
          ? tempo.why
          : { code: "newStep", values: { step: pick.step.title, bpm: tempo.bpm } };
    return exerciseStep(pick, step.id, step.role, { bpm: tempo.bpm, why }, step.minutes, progress);
  });
}

/** Placement on a new Path: a climb to the pass tempo and past it, Step by Step. */
function placementStep(
  picks: Pick[],
  progress: PlayerProgress,
  minutes: number,
  id: string,
  context?: Reason,
): PlanStep | null {
  const build = (at: number): PlanStep | null => {
    const pick = picks[at];
    if (!pick) return null;
    const passAt = pick.exercise.tempo.passAtBpm ?? firstRung(pick.exercise);
    const ladder = placementLadder(pick.exercise, passAt);
    const bpm = ladder[0];
    const step = exerciseStep(
      pick,
      at === 0 ? id : `${id}-${at}`,
      "placement",
      {
        bpm,
        why: {
          code: "placement",
          values: { path: pick.path.title, step: pick.step.title, bpm, pass: passAt },
        },
      },
      at === 0 ? minutes : PLACEMENT_NEXT_MINUTES,
      progress,
    );
    if (step.kind !== "exercise") return step;
    return {
      ...step,
      ...(context && at === 0 ? { context } : {}),
      placement: { passAtBpm: passAt, ladder, then: build(at + 1) },
    };
  };
  return build(0);
}

/**
 * Whether a benchmark can take the warm-up slot without the Session playing an
 * Exercise twice: when it is the focus Path's head, the Path needs another open
 * Exercise for the focus block. Otherwise the warm-up is the click as usual and
 * the benchmark waits for the next Session in its window.
 */
function benchmarkFits(bench: Pick, focus: Pick | undefined, focusList: readonly Pick[]): boolean {
  if (!focus || key(bench) !== key(focus)) return true;
  return focusList.some((p) => key(p) !== key(bench));
}

/** Calendar days since, for a sentence ("yesterday", "3 days ago"). */
function daysSince(at: number | null, now: number): number | null {
  return at === null ? null : Math.max(0, calendarDaysBetween(at, now));
}

/**
 * Play now, across every subscribed Path.
 *
 * `paths` is the player's subscribed Paths in their order. One Path leads (the
 * one that has waited longest to, or one unplayed for four days); each other
 * Path gets one block, the one played longest ago first; what is left goes to
 * reviews that have come due, then to the focus Path's next Exercise. At twenty
 * minutes the last block is a finisher over the band, else a review, else Find
 * my edge. Never more than four graded Exercises, never a block under three
 * minutes, and a Path with nothing today says why in `skipped`.
 *
 * Exercises the player chose for today (`chosen`) then go in after the
 * warm-up (`withChosen`); with none, this is the plan as it always was.
 */
export function planSession(input: PlannerInput): SessionPlan {
  const base = planFromPaths(input);
  const plan = input.chosen && input.chosen.length > 0 ? withChosen(base, input, input.chosen) : base;
  // Today's finisher last (c5a1bb, review M2): it takes the place the plan, chosen exercises and all, left the band.
  return input.finisher ? withFinisher(plan, input.finisher, input) : plan;
}

/**
 * A chosen exercise's block: time for two Takes and a breath, as any block
 * (`MIN_BLOCK_MINUTES`, declared below; a test holds the two equal).
 */
export const CHOSEN_MINUTES = 3;

/**
 * The player's chosen exercises put into a plan (TOOLS 2.4, leg t2e).
 *
 * - Each is a block of `CHOSEN_MINUTES`, in the order chosen, right after the
 *   warm-up slot (first, at five minutes, which has none). The warm-up is never
 *   touched.
 * - The total stays the minutes chosen. The planner's own blocks make room
 *   from the end: the last block goes first, then the one before it, up to
 *   the lead (the focus block); then the lead shrinks, never under
 *   `MIN_BLOCK_MINUTES`. The lead is never dropped (t2eb, review M3: one rule
 *   at every length; the Path work the player follows keeps its place, and the
 *   limit "Add to today" shows, `CHOSEN_TODAY_MAX`, is what can be planned
 *   beside it). Minutes freed beyond what the chosen blocks need go back to
 *   the lead, or, with no lead (no Paths), to the last chosen block.
 * - A Session still holds at most `MAX_GRADED` graded Exercises: the planner's
 *   blocks go from the end until the chosen ones fit beside the warm-up slot
 *   and the lead.
 * - As many as fit: at most the minutes after the warm-up and the lead's
 *   `MIN_BLOCK_MINUTES` over `CHOSEN_MINUTES`, and at most `MAX_GRADED` less
 *   the warm-up slot's and the lead's Exercise. Those that do not fit are
 *   counted in `chosenLeftOut`, with the reason that bound (`chosenLeftOutWhy`:
 *   the minutes, or the graded cap that more minutes do not change), for Today
 *   to say so; never dropped in silence.
 * - The tempo is the one `tempoFor` gives any Exercise from its own Takes
 *   (eased after a break, like the rest); the context says the player chose
 *   it. A Path's blocks that went say why in `skipped`, as any Path with
 *   nothing today.
 */
function withChosen(plan: SessionPlan, input: PlannerInput, chosenIn: readonly ChosenExercise[]): SessionPlan {
  const { progress, now } = input;
  const seen = new Set<string>();
  const chosen = chosenIn.filter((c) => {
    const k = key(c);
    if (seen.has(k) || !c.path.steps[0] || !isGradable(c.exercise)) return false;
    seen.add(k);
    return true;
  });
  const minutesOf = (list: readonly PlanStep[]) => list.reduce((sum, s) => sum + s.minutes, 0);
  const gradedOf = (list: readonly PlanStep[]) => list.filter((s) => s.kind === "exercise").length;
  const empty = plan.steps.length === 0;
  // The warm-up slot: the first step from ten minutes up (a recap, a benchmark or the click).
  const warmCount = !empty && plan.minutes >= 10 ? 1 : 0;
  const warm = plan.steps.slice(0, warmCount);
  const rest = plan.steps.slice(warmCount);
  const budget = (empty ? plan.minutes : minutesOf(plan.steps)) - minutesOf(warm);
  const leadAt = Math.max(0, rest.findIndex((s) => s.id === "focus"));
  const lead = rest[leadAt];
  const leadGraded = lead && lead.kind === "exercise" ? 1 : 0;
  // The lead keeps at least a block's minutes (it is never dropped).
  const reserve = lead ? MIN_BLOCK_MINUTES : 0;
  const byMinutes = Math.max(0, Math.floor((budget - reserve) / CHOSEN_MINUTES));
  const pathPlaces = gradedOf(warm) + leadGraded;
  const byGraded = Math.max(0, MAX_GRADED - pathPlaces);
  const fit = Math.min(chosen.length, byMinutes, byGraded);
  const leftOut = chosen.length - fit;
  // More minutes help only when the minutes, not the graded cap, are what bound.
  const why = byMinutes < byGraded ? "minutes" : "graded";
  const leftOutOf: Partial<SessionPlan> =
    leftOut > 0
      ? { chosenLeftOut: leftOut, chosenLeftOutWhy: why, ...(why === "graded" ? { chosenPathPlaces: pathPlaces } : {}) }
      : {};
  if (fit === 0) return leftOut > 0 ? { ...plan, ...leftOutOf } : plan;

  const need = fit * CHOSEN_MINUTES;
  let freed = empty ? budget : 0;
  // The planner's blocks after the lead's, then before it, from the end.
  const dropped = new Set<number>();
  const keptGraded = () => gradedOf(rest.filter((_, i) => !dropped.has(i)));
  for (let i = rest.length - 1; i >= 0; i -= 1) {
    if (i === leadAt) continue;
    if (freed >= need && keptGraded() + gradedOf(warm) + fit <= MAX_GRADED) break;
    dropped.add(i);
    freed += rest[i].minutes;
  }
  let leadMinutes = lead ? lead.minutes : 0;
  if (lead && freed < need) {
    // `fit` left the lead at least `MIN_BLOCK_MINUTES`: it shrinks, it never goes.
    leadMinutes -= need - freed;
    freed = need;
  }
  const extra = freed - need;
  const leadKept = lead !== undefined && !dropped.has(leadAt);
  if (leadKept) leadMinutes += extra;

  const daysAway = plan.daysAway ?? 0;
  const drop = plan.mood === "back" ? rungsToDrop(daysAway) : 0;
  const parts: PlanStep[] = chosen.slice(0, fit).map((c, i) => {
    const pick: Pick = { path: c.path, step: c.path.steps[0], exercise: c.exercise };
    const base = tempoFor(c.path, c.exercise, progress);
    const tempo = drop > 0 ? eased(pick, base, drop, daysAway, progress) : base;
    const mins = CHOSEN_MINUTES + (!leadKept && i === fit - 1 ? extra : 0);
    const step = exerciseStep(pick, `mine-${i + 1}`, "next", tempo, mins, progress);
    return { ...step, context: { code: "chosenToday", values: {} } };
  });
  const kept = rest.flatMap((s, i) =>
    dropped.has(i) ? [] : i === leadAt && s.minutes !== leadMinutes ? [{ ...s, minutes: leadMinutes }] : [s],
  );
  const steps = [...warm, ...parts, ...kept];
  const paths = input.paths.filter((path) => path.steps.some((s) => s.exercises.some(isGradable)));
  const focusHere = steps.some((s) => "pathId" in s && s.pathId === plan.focusPathId);
  // pol4 (t2e L2): a due review that made room for the chosen ones is said on Today, never dropped in silence.
  const reviewsMoved = [...dropped].filter((i) => rest[i].kind === "exercise" && rest[i].role === "review").length;
  return {
    ...plan,
    steps,
    focusPathId: focusHere ? plan.focusPathId : null,
    skipped: skippedOf(paths, steps, progress, now),
    ...leftOutOf,
    ...(reviewsMoved > 0 ? { chosenReviewsMoved: reviewsMoved } : {}),
  };
}

function planFromPaths(input: PlannerInput): SessionPlan {
  const { minutes, now, progress } = input;
  const paths = input.paths.filter((path) => path.steps.some((s) => s.exercises.some(isGradable)));
  const lastTake = progress.takes[0];
  const daysAway = lastTake ? Math.max(0, daysBetween(lastTake.startedAt, now)) : null;
  const drop = daysAway === null ? 0 : rungsToDrop(daysAway);
  const back = drop > 0;
  const mood: SessionMood = daysAway === null ? "first" : back ? "back" : "returning";

  const base = { minutes, mood, daysAway };
  const choice = pickFocus(paths, progress, now);
  if (!choice) return { ...base, steps: [], focusPathId: null, skipped: [] };
  const focusPath = choice.path;

  const work = new Map(paths.map((path) => [path.id, openWork(path, progress, now, input.avoid)]));
  const focusWork = work.get(focusPath.id)!;
  let focus = focusWork.list[0];
  const row = shape(minutes, back, paths.length === 1);
  const used = new Set<string>();
  const firstEver = mood === "first";

  const tempoOf = (pick: Pick): Tempo => {
    const tempo = tempoFor(pick.path, pick.exercise, progress);
    if (back) return eased(pick, tempo, drop, daysAway ?? 0, progress);
    return tempo;
  };
  /** The block's head Exercise, saying whose turn it is and what got parked. */
  const headContext = (path: PathDoc, lead: boolean): Reason => {
    const parked = work.get(path.id)?.parkedHead;
    if (parked) {
      const restLeft = restDaysLeft(parkedUntil(progress, path.id, parked.exercise) ?? now, now);
      return {
        code: "parked",
        // The same count as the recap's "rests for N days" (`restDaysLeft`):
        // calendar days until it is back; `count` picks the plural form.
        values: { path: path.title, exercise: parked.exercise.title, days: restLeft, count: restLeft },
      };
    }
    if (lead) {
      return {
        code: "focusTurn",
        values: { path: path.title, ...(choice.awayDays === null ? {} : { days: choice.awayDays }) },
      };
    }
    const played = daysSince(lastPlayedAt(progress, path.id), now);
    return { code: "keepWarm", values: { path: path.title, ...(played === null ? {} : { days: played }) } };
  };

  const steps: PlanStep[] = [];
  const recap = back ? recapPick(paths, progress) : null;

  if (back && recap && row.warm === 0) {
    // Five minutes after a break: the recap is the whole Session.
    steps.push(exerciseStep(recap, "recap", "recap", tempoOf(recap), row.blocks[0], progress));
    return { ...base, steps, focusPathId: recap.path.id, skipped: skippedOf(paths, steps, progress, now) };
  }

  // --- the warm-up slot: a recap, a benchmark, or the click under the focus ---
  if (row.warm > 0) {
    const bench =
      [focusPath, ...paths.filter((p) => p.id !== focusPath.id)]
        .map((path) => benchmarkDue(path, progress, now))
        .find((b) => b !== null) ?? null;
    if (back && recap && recap.exercise.id !== focus.exercise.id) {
      steps.push(exerciseStep(recap, "recap", "recap", tempoOf(recap), row.warm, progress));
      used.add(key(recap));
    } else if (bench && !back && benchmarkFits(bench, focus, focusWork.list)) {
      used.add(key(bench));
      const step = exerciseStep(
        bench,
        "benchmark",
        "benchmark",
        { bpm: bench.bpm, why: { code: "benchmark", values: { path: bench.path.title, day: bench.day, bpm: bench.bpm } } },
        row.warm,
        progress,
      );
      steps.push(step.kind === "exercise" ? { ...step, benchmark: { day: bench.day } } : step);
    } else {
      steps.push(warmupStep(focus, progress, row.warm, tempoOf(focus).bpm));
    }
  }

  // One Exercise once per Session: a benchmark on the focus Path's head moves
  // the focus block on to its next open Exercise.
  if (used.has(key(focus))) focus = focusWork.list.find((p) => !used.has(key(p))) ?? focus;

  // --- the focus block ---
  let focusMinutes = row.blocks[0];
  const chosen: Reason | undefined = input.focused
    ? { code: "focusChosen", values: { path: focusPath.title } }
    : undefined;
  const turn = chosen ?? (mood === "returning" && paths.length > 1 ? headContext(focusPath, true) : undefined);
  const sessions = pathSessionCount(progress);
  const yourTurn =
    minutes >= 15 && sessions % YOUR_TURN_EVERY === YOUR_TURN_EVERY - 1
      ? ([focusPath, ...paths.filter((p) => p.id !== focusPath.id)]
          .map((path) => yourTurnPicks(path, progress))
          .find((list) => list.length > 0) ?? [])
      : [];
  const yourPick = yourTurn.length > 0 ? yourTurn[Math.floor(sessions / YOUR_TURN_EVERY) % yourTurn.length] : null;
  if (yourPick && focusMinutes - YOUR_TURN_MINUTES >= MIN_BLOCK_MINUTES) focusMinutes -= YOUR_TURN_MINUTES;

  const focusIndex = steps.length;
  if (isNewPath(progress, focusPath.id) && !input.ungraded) {
    const placed = placementStep(placementPicks(focusPath, progress), progress, focusMinutes, "focus", turn);
    if (placed) steps.push(placed);
  } else {
    const tempo = tempoOf(focus);
    const why: Tempo = firstEver
      ? { bpm: tempo.bpm, why: { code: "firstEver", values: { bpm: tempo.bpm } } }
      : tempo;
    const step = exerciseStep(focus, "focus", "focus", why, focusMinutes, progress);
    const context = focusWork.parkedHead ? headContext(focusPath, true) : turn;
    steps.push(step.kind === "exercise" && context ? { ...step, context } : step);
  }
  used.add(key(focus));
  if (yourPick && focusMinutes < row.blocks[0]) {
    const backing = yourPick.exercise.backing;
    const bpm = yourPick.exercise.tempo.rungs[0]?.bpm ?? 70;
    steps.push({
      kind: "metronome",
      id: "your-turn",
      title: yourPick.exercise.title,
      bpm,
      subdivision: backing.kind === "click" ? backing.subdivision : 1,
      pathId: yourPick.path.id,
      exerciseId: yourPick.exercise.id,
      minutes: YOUR_TURN_MINUTES,
      why: { code: "yourTurn", values: { exercise: yourPick.exercise.title } },
    });
  }

  // --- one block for each other Path, then reviews, then the focus Path again ---
  const others = othersByLastPlayed(paths, focusPath, progress);
  const due = back ? [] : dueReviews(paths, progress, now);
  const reviewStep = (id: string, mins: number): PlanStep | null => {
    const item = due.find((d) => !used.has(key(d)));
    if (!item) return null;
    used.add(key(item));
    if (item.kind === "review") {
      // "Two Takes at your clean tempo, N BPM" only when N is the clean tempo
      // the app shows (nf1c); the slipped variant names a rung, not a clean tempo.
      const quote =
        item.slips > 0 || quotableCleanTempoOf(progress, item.path.id, item.exercise.id) === item.bpm;
      return exerciseStep(
        item,
        id,
        "review",
        {
          bpm: item.bpm,
          why: {
            code: "reviewDue",
            values: {
              exercise: item.exercise.title,
              path: item.path.title,
              ...(quote ? { bpm: item.bpm } : {}),
              days: daysSince(item.since, now) ?? 0,
              ...(item.slips > 0 ? { slipped: 1 } : {}),
            },
          },
        },
        mins,
        progress,
      );
    }
    const tempo = tempoFor(item.path, item.exercise, progress);
    return exerciseStep(
      item,
      id,
      "review",
      {
        bpm: tempo.bpm,
        why: {
          code: "reviewDue",
          values: { exercise: item.exercise.title, path: item.path.title, step: item.step.title, bpm: tempo.bpm, left: 1 },
        },
      },
      mins,
      progress,
    );
  };

  const rest = row.blocks.slice(1);
  rest.forEach((mins, i) => {
    const id = `block-${i + 1}`;
    const last = i === rest.length - 1;
    if (minutes === 20 && last) {
      const fun = finisherPick(paths, progress, used);
      const full = steps.filter((x) => x.kind === "exercise").length >= MAX_GRADED;
      if (fun && !back) {
        const backing = fun.exercise.backing;
        steps.push({
          kind: "jam",
          id: "finisher",
          title: fun.exercise.title,
          key: backing.kind === "jam" ? backing.key : "A minor",
          pathId: fun.path.id,
          exerciseId: fun.exercise.id,
          bpm: fun.bpm,
          minutes: mins,
          why: { code: "finisher", values: { exercise: fun.exercise.title, bpm: fun.bpm } },
        });
        return;
      }
      // Four graded already: the band, which grades nothing.
      const review = full ? null : reviewStep(id, mins);
      if (review) {
        steps.push(review);
        return;
      }
      if (!full && mood === "returning" && cleanTempoOf(progress, focus.path.id, focus.exercise.id) !== null) {
        steps.push(edgeStep(focus, progress, { minutes: mins }));
        return;
      }
      steps.push({ kind: "jam", id: "jam", title: "", key: "A minor", minutes: mins, why: { code: "jam", values: {} } });
      return;
    }
    // The next other Path's head Exercise.
    const other = others.shift();
    if (other) {
      const list = work.get(other.id)!.list;
      const head = list.find((p) => !used.has(key(p)));
      if (head) {
        used.add(key(head));
        const context = mood === "first" ? undefined : headContext(other, false);
        if (isNewPath(progress, other.id) && !input.ungraded) {
          const placed = placementStep(placementPicks(other, progress), progress, mins, id, context);
          if (placed) {
            steps.push(placed);
            return;
          }
        }
        const tempo = tempoOf(head);
        const why: Reason =
          takesOf(progress, head.path.id, head.exercise.id).length > 0
            ? tempo.why
            : { code: "newStep", values: { step: head.step.title, bpm: tempo.bpm } };
        const step = exerciseStep(head, id, "next", { bpm: tempo.bpm, why }, mins, progress);
        steps.push(step.kind === "exercise" && context ? { ...step, context } : step);
        return;
      }
    }
    const review = reviewStep(id, mins);
    if (review) {
      steps.push(review);
      return;
    }
    // The focus Path's next Exercise, when nothing else wants the time.
    const next = focusWork.list.find((p) => !used.has(key(p)));
    if (next) {
      used.add(key(next));
      const tempo = tempoOf(next);
      const sameStep = next.step.id === focus.step.id;
      const why: Reason =
        takesOf(progress, next.path.id, next.exercise.id).length > 0
          ? tempo.why
          : { code: sameStep ? "nextInStep" : "newStep", values: { step: next.step.title, bpm: tempo.bpm } };
      steps.push(exerciseStep(next, id, "next", { bpm: tempo.bpm, why }, mins, progress));
      return;
    }
    // One Path chosen and nothing fresh left in it: an Exercise already passed,
    // the one played longest ago, pushed past its clean tempo.
    if (input.focused && steps.filter((x) => x.kind === "exercise").length < MAX_GRADED) {
      const again = passedEarlier(focusPath, progress).find((p) => !used.has(key(p)));
      if (again) {
        used.add(key(again));
        steps.push(edgeStep(again, progress, { id, minutes: mins }));
        return;
      }
    }
    const lead = steps[focusIndex];
    if (lead) steps[focusIndex] = { ...lead, minutes: lead.minutes + mins };
  });

  // At most four graded: any beyond go back to the focus block.
  let graded = 0;
  const kept: PlanStep[] = [];
  for (const step of steps) {
    if (step.kind === "exercise") {
      graded += 1;
      if (graded > MAX_GRADED && step.id !== "focus") {
        const at = kept.findIndex((s) => s.id === "focus");
        if (at >= 0) kept[at] = { ...kept[at], minutes: kept[at].minutes + step.minutes };
        continue;
      }
    }
    kept.push(step);
  }

  return {
    ...base,
    steps: kept,
    focusPathId: focusPath.id,
    skipped: skippedOf(paths, kept, progress, now),
  };
}

/**
 * A Path's passed Exercises with a clean tempo, the one played longest ago
 * first: what a day on one Path fills its spare time with (`focused`).
 */
function passedEarlier(path: PathDoc, progress: PlayerProgress): Pick[] {
  const lastPlayed = (pick: Pick) => takesOf(progress, path.id, pick.exercise.id)[0]?.startedAt ?? 0;
  return path.steps
    .flatMap((step) => step.exercises.filter(isGradable).map((exercise) => ({ path, step, exercise })))
    .filter((pick) => isExercisePassed(progress, path.id, pick.exercise))
    .filter((pick) => cleanTempoOf(progress, path.id, pick.exercise.id) !== null)
    .sort((a, b) => lastPlayed(a) - lastPlayed(b));
}

/** Subscribed Paths with no block today, and why: when they were last played. */
function skippedOf(
  paths: readonly PathDoc[],
  steps: readonly PlanStep[],
  progress: PlayerProgress,
  now: number,
): Array<{ pathId: string; why: Reason }> {
  const here = new Set(steps.flatMap((s) => ("pathId" in s && s.pathId ? [s.pathId] : [])));
  return paths
    .filter((path) => !here.has(path.id))
    .map((path) => {
      const days = daysSince(lastPlayedAt(progress, path.id), now);
      return {
        pathId: path.id,
        why: { code: "skippedToday" as const, values: { path: path.title, ...(days === null ? {} : { days }) } },
      };
    });
}

/** Minutes a Test out gives each Exercise: one Take at the pass tempo. */
export const TEST_OUT_MINUTES = 2;

/**
 * Test out of a Step: one Take at the pass tempo for each gradable Exercise
 * not passed yet (QA 2026-11-17 #18). When every one is passed already there is
 * nothing left to prove, so it re-tests them all, and the Step page says so
 * (`testOutRetests`).
 */
export function testOutSteps(path: PathDoc, step: Step, progress: PlayerProgress): PlanStep[] {
  const gradable = step.exercises.filter(isGradable);
  const open = gradable.filter((e) => !isExercisePassed(progress, path.id, e));
  return (open.length > 0 ? open : gradable).map((exercise, i) => {
    const bpm = exercise.tempo.passAtBpm ?? exercise.tempo.rungs[0]?.bpm ?? 60;
    return {
      kind: "exercise",
      id: `test-${i}`,
      role: "test",
      pathId: path.id,
      stepId: step.id,
      exerciseId: exercise.id,
      title: exercise.title,
      bpm,
      minutes: TEST_OUT_MINUTES,
      variantSeed: null,
      why: { code: "testOut", values: { step: step.title, bpm } },
    };
  });
}

/** Whether Test out on this Step would re-test Exercises already passed: all of them are. */
export function testOutRetests(path: PathDoc, step: Step, progress: PlayerProgress): boolean {
  const gradable = step.exercises.filter(isGradable);
  return gradable.length > 0 && gradable.every((e) => isExercisePassed(progress, path.id, e));
}
