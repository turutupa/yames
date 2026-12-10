/**
 * Where a player stands, derived from what the store keeps.
 *
 * Pure, and the only reader of the store's rows: the planner, the Paths list and
 * Progress all ask here, so "is this Step done" has one definition.
 */
import type { Exercise, Level, PathDoc, Step } from "../paths/format";
import type { ExerciseCeilingRow, PathStateRow, PathTakeRow } from "../ipc";
import type { TakeMeasures } from "./takeMeasures";
import type { TakeVerdict } from "./grade";
import type { TakeOutcome } from "./runner";
import { CLEAN_TEMPO_MIN_BARS } from "./grade";

/** What `PathTakeRow.facts` holds. Everything optional: old rows stay readable. */
export type TakeFacts = {
  measures?: Partial<TakeMeasures>;
  verdict?: TakeVerdict;
  /** The metric the result was about, and its value. */
  headlineMetric?: string;
  headlineValue?: number | null;
  headlineMin?: number;
  headlineMax?: number;
  /**
   * Which Session this Take was in: the Session's start, in ms. Older rows have
   * none, and are grouped by the day they were played on (`sessionKeyOf`).
   */
  session?: number;
  /** The plan's role for the step it was played in (`PlanStep.role`). */
  role?: string;
  /** The planner's reason code for that step, kept for the export. */
  reason?: string;
  /** This Take raised the Exercise's clean tempo. What parking counts. */
  newClean?: boolean;
  /** A benchmark Take: the same Exercise at the same tempo on days 1, 7, 14, 21. */
  benchmark?: { day: number; exerciseId: string; bpm: number };
  /** The player's answer to "Was this grade fair?". Absent: not asked or not answered. */
  fair?: "yes" | "no";
  /**
   * Played without grading (owner, 2026-11-18): the input was off and the
   * player chose to play anyway, or Settings has grading off. Practice, so it
   * counts toward minutes and Takes; never an attempt at the bar.
   */
  ungraded?: "inputOff" | "gradingOff" | "chosen" | "eyes";
  /**
   * Where the Take sat in time, per bar of the pattern (DESIGN 9.3): the signed
   * mean deviation of each pattern bar's heard notes, in ms, relative to the
   * Take's median (positive is late). Relative because the scorer's lag
   * correction absorbs a lean the whole Take shares. `null` for a pattern bar
   * with no heard note. Absent: nothing heard, or an older row.
   */
  lean?: Array<number | null>;
  /**
   * The player's answer after an ungraded Take to "Did they?" (DESIGN 4.4).
   * Moves no tempo. Absent: not asked or not answered.
   */
  heardIt?: "yes" | "notYet";
  /**
   * "This one is for your eyes" (DESIGN 4.2, "Watch your pick"): the player's
   * own answer to "Did any beat start on an upstroke?" after a Take played
   * ungraded to watch the pick. Kept like `heardIt`; moves nothing.
   */
  upstroke?: "yes" | "no";
};

/** A row's answer to "Did any beat start on an upstroke?", when it has one. */
export function upstrokeOf(take: PathTakeRow): "yes" | "no" | null {
  const answer = factsOf(take).upstroke;
  return answer === "yes" || answer === "no" ? answer : null;
}

/** The same row with that answer kept on it. */
export function withUpstroke(take: PathTakeRow, upstroke: "yes" | "no"): PathTakeRow {
  return { ...take, facts: { ...factsOf(take), upstroke } };
}

/** A row's `lean`, when it holds one a reader can trust. */
export function leanOf(take: PathTakeRow): Array<number | null> | null {
  const lean = factsOf(take).lean;
  if (!Array.isArray(lean) || lean.length === 0) return null;
  return lean.every((v) => v === null || (typeof v === "number" && Number.isFinite(v))) ? lean : null;
}

/** A row's answer to "Did they?", when it has one. */
export function heardItOf(take: PathTakeRow): "yes" | "notYet" | null {
  const answer = factsOf(take).heardIt;
  return answer === "yes" || answer === "notYet" ? answer : null;
}

/** The same row with the player's answer to "Did they?" kept on it. */
export function withHeardIt(take: PathTakeRow, heardIt: "yes" | "notYet"): PathTakeRow {
  return { ...take, facts: { ...factsOf(take), heardIt } };
}

export type PlayerProgress = {
  /** Paths this player has started. */
  states: PathStateRow[];
  /** Newest first. */
  takes: PathTakeRow[];
  ceilings: ExerciseCeilingRow[];
  /**
   * Paths the player has unsubscribed from. Their `path_state` row and every
   * Take stay, so subscribing again picks up where they were. Kept in the
   * settings store (`session.unsubscribed`), not in SQLite.
   */
  unsubscribed?: string[];
};

export const NO_PROGRESS: PlayerProgress = { states: [], takes: [], ceilings: [] };

/**
 * The share of a Step's graded Exercises that finishes it: about three of four
 * (`plans/tasks/mvp/CONTENT.md`, progression). The rest go to reviews.
 */
export const STEP_DONE_SHARE = 0.75;

/** How many of `count` graded Exercises finish a Step: 4 → 3, 3 → 2, 2 → 2, 1 → 1. */
export function passesNeeded(count: number): number {
  if (count <= 0) return 0;
  return Math.max(1, Math.min(count, Math.round(count * STEP_DONE_SHARE)));
}

export function ceilingKey(pathId: string, exerciseId: string): string {
  return `${pathId}/${exerciseId}`;
}

/** The clean tempo for one Exercise, or null. */
export function cleanTempoOf(
  progress: PlayerProgress,
  pathId: string,
  exerciseId: string,
): number | null {
  const key = ceilingKey(pathId, exerciseId);
  return progress.ceilings.find((c) => c.exerciseKey === key)?.cleanBpm ?? null;
}

/**
 * Whether a Take's clean tempo raises the stored one. The stored clean tempo
 * is the FASTEST ever clean: a slower clean Take (a learning tempo under the
 * ladder, w3-attempt) never lowers it, here or in the store (`MAX` in
 * `save_path_take`).
 */
export function raisesCleanTempo(cleanBefore: number | null, cleanBpm: number | null): boolean {
  return cleanBpm !== null && (cleanBefore === null || cleanBpm > cleanBefore);
}

/** The player answered "no" to "Was this grade fair?" for this Take. */
export function isMarkedNotFair(take: PathTakeRow): boolean {
  return factsOf(take).fair === "no";
}

/**
 * The stored Take with this id is marked not fair: a Session's outcome
 * (`TakeOutcome.takeId`) read against the answer the player gave on it.
 */
export function isTakeIdMarkedNotFair(progress: PlayerProgress, takeId: string | undefined): boolean {
  if (!takeId) return false;
  const row = progress.takes.find((t) => t.id === takeId);
  return row !== undefined && isMarkedNotFair(row);
}

/**
 * Did this Take hold a clean tempo, whatever the player said about it after:
 * caught, passed, and eight bars in a row that held. The same reading as
 * `clean_tempo_spans_sql` in `src-tauri/src/db.rs`, in the same order: a Take
 * that raised the ceiling (`newClean`) counts; else the scorer's own answer
 * (`measures.pass.countsForCleanTempo`); else a row that says it did not raise
 * it holds no record and does not count; else (a row from before `newClean`)
 * eight bars or more.
 */
export function heldCleanTempo(take: PathTakeRow): boolean {
  if (!take.caught || !take.passed) return false;
  const facts = factsOf(take);
  if (facts.newClean === true) return true;
  const scorer = facts.measures?.pass?.countsForCleanTempo;
  if (typeof scorer === "boolean") return scorer;
  if (facts.newClean !== undefined && facts.newClean !== null) return false;
  return take.bars >= CLEAN_TEMPO_MIN_BARS;
}

/**
 * Does this Take count toward a clean tempo the app shows or quotes: it held
 * one, and the player did not mark its grade not fair (owner, 1k questions,
 * item 3). Unmarking it (answering "yes") counts it again.
 */
export function countsTowardCleanTempo(take: PathTakeRow): boolean {
  return heldCleanTempo(take) && !isMarkedNotFair(take);
}

/**
 * The clean tempo the app shows and quotes for one Exercise, or null.
 *
 * The stored ceiling (`cleanTempoOf`) keeps only the highest clean tempo ever
 * saved, Takes marked not fair included, and it stays what the planner, the
 * Step's pass and the standing read. This is the number a player sees: the
 * ceiling, unless a Take marked not fair is what holds it; then the fastest
 * clean Take not marked so, from the Takes in memory (the store's newest 500),
 * and null when there is none. Not zero: no clean tempo.
 *
 * The 500-Take window cuts both ways (nf1b M1; pinned in `cleanTempo.test.ts`),
 * and the long view (`listCleanTempoSpans`, every Take) can then say otherwise:
 * - the Take marked not fair is older than the window: it cannot be seen, so
 *   the ceiling it set is shown (90) while Progress and the long view read the
 *   fair Takes (85);
 * - the fair Take that set the tempo is older than the window and a Take
 *   marked not fair holds the ceiling: the best fair Take in the window is
 *   shown (75, or null) while the long view says 80.
 * Both need a player with more than 500 Takes. The fix is one source: the
 * spans loaded once with the progress and their `bestBpm` used here; see
 * `plans/coach/progress/nf1b.md` for why that is not done yet.
 */
export function shownCleanTempoOf(
  progress: PlayerProgress,
  pathId: string,
  exerciseId: string,
): number | null {
  return shownCleanTempo(progress, pathId, exerciseId).bpm;
}

/**
 * The clean tempo a plan reason may quote (nf1c): the stored ceiling the
 * planner computes from, and only when it is also the clean tempo the app shows
 * (`shownCleanTempoOf`), so the sentence agrees with Progress and with the
 * tempo printed beside it. Null when a Take marked not fair holds the ceiling
 * (the two differ) or there is no clean tempo: the reason then takes its
 * variant that names no clean tempo.
 */
export function quotableCleanTempoOf(
  progress: PlayerProgress,
  pathId: string,
  exerciseId: string,
): number | null {
  const ceiling = cleanTempoOf(progress, pathId, exerciseId);
  if (ceiling === null) return null;
  return shownCleanTempo(progress, pathId, exerciseId).bpm === ceiling ? ceiling : null;
}

/** `shownCleanTempoOf`, and whether it is the ceiling as stored (no Take marked not fair holds it). */
function shownCleanTempo(
  progress: PlayerProgress,
  pathId: string,
  exerciseId: string,
): { bpm: number | null; stored: boolean } {
  const ceiling = cleanTempoOf(progress, pathId, exerciseId);
  if (ceiling === null) return { bpm: null, stored: true };
  const takes = takesOf(progress, pathId, exerciseId);
  const notFair = takes.some((t) => t.bpm >= ceiling && isMarkedNotFair(t) && heldCleanTempo(t));
  if (!notFair) return { bpm: ceiling, stored: true };
  const fair = takes.filter(countsTowardCleanTempo);
  return { bpm: fair.length > 0 ? Math.max(...fair.map((t) => t.bpm)) : null, stored: false };
}

/**
 * The Take that set the shown clean tempo (`shownCleanTempoOf`), when the
 * Takes in memory hold it: the earliest Take not marked not fair that counts
 * at that tempo. When the shown tempo is the stored ceiling, only the Take
 * that raised it (`newClean`) is that Take: a later one at the same tempo
 * moved nothing.
 */
export function shownCleanTempoTakeOf(
  progress: PlayerProgress,
  pathId: string,
  exerciseId: string,
): PathTakeRow | null {
  const shown = shownCleanTempo(progress, pathId, exerciseId);
  if (shown.bpm === null) return null;
  const at = takesOf(progress, pathId, exerciseId).filter(
    (t) => t.bpm === shown.bpm && countsTowardCleanTempo(t) && (!shown.stored || factsOf(t).newClean === true),
  );
  return at.length > 0 ? at[at.length - 1] : null;
}

/**
 * Does a Session's outcome count toward the clean tempo the app shows, read
 * against the row it was kept as: `countsTowardCleanTempo` of that row (so a
 * Take marked not fair does not, and neither does one the store holds no
 * record of a clean tempo for: graded without the scorer's answer, under a
 * ceiling it did not raise; nf1b L1). With no row in memory (an outcome
 * without an id, a save that never landed) nothing contradicts the result:
 * true, so the sentence on screen does not change.
 */
export function outcomeCountsTowardCleanTempo(progress: PlayerProgress, takeId: string | undefined): boolean {
  if (!takeId) return true;
  const row = progress.takes.find((t) => t.id === takeId);
  return row === undefined || countsTowardCleanTempo(row);
}

/**
 * The clean tempo the app showed just before `first`, an outcome of this
 * Session, read now rather than when `first` settled (nf1b L2): the clean
 * tempo shown before the Session's first Take on that Exercise, raised by
 * each earlier outcome of this Session on it that still counts
 * (`outcomeCountsTowardCleanTempo`). A Take the player marks not fair after
 * `first` settled therefore drops out of it. Null for no clean tempo.
 */
export function cleanBeforeOutcome(
  progress: PlayerProgress,
  outcomes: readonly TakeOutcome[],
  first: TakeOutcome,
): number | null {
  const at = outcomes.indexOf(first);
  const earlier = (at < 0 ? outcomes : outcomes.slice(0, at)).filter((o) => o.exerciseId === first.exerciseId);
  let before = earlier.length > 0 ? earlier[0].cleanBefore : first.cleanBefore;
  for (const o of earlier) {
    const bpm = o.grade.cleanBpm;
    if (bpm !== null && (before === null || bpm > before) && outcomeCountsTowardCleanTempo(progress, o.takeId)) {
      before = bpm;
    }
  }
  return before;
}

/**
 * The latest outcome of `among` (default: all of `outcomes`) that raised the
 * clean tempo the app shows: clean, still counting
 * (`outcomeCountsTowardCleanTempo`) and over the "before" read now
 * (`cleanBeforeOutcome`), so a Take the player marked not fair since neither
 * raises it nor stands as the tempo a later Take had to clear (nf1c L2). The
 * recap's headline and its coach line read this.
 */
export function lastRaisedOutcome(
  progress: PlayerProgress,
  outcomes: readonly TakeOutcome[],
  among: readonly TakeOutcome[] = outcomes,
): TakeOutcome | undefined {
  return [...among].reverse().find((o) => {
    if (o.grade.cleanBpm === null || !outcomeCountsTowardCleanTempo(progress, o.takeId)) return false;
    const before = cleanBeforeOutcome(progress, outcomes, o);
    return before === null || o.grade.cleanBpm > before;
  });
}

/** Takes on one Exercise, newest first. Ungraded ones included. */
export function takesOf(
  progress: PlayerProgress,
  pathId: string,
  exerciseId: string,
): PathTakeRow[] {
  return progress.takes.filter((t) => t.pathId === pathId && t.exerciseId === exerciseId);
}

/** Can this Exercise be passed by the app at all? */
export function isGradable(exercise: Exercise): boolean {
  return exercise.grading === "graded" && exercise.tempo.passAtBpm !== null;
}

/** Has the player passed this Exercise: its clean tempo reached the pass rung? */
export function isExercisePassed(progress: PlayerProgress, pathId: string, ex: Exercise): boolean {
  const clean = cleanTempoOf(progress, pathId, ex.id);
  const passAt = ex.tempo.passAtBpm;
  return clean !== null && passAt !== null && clean >= passAt;
}

/**
 * Is this Step done: about three quarters of what the app can grade in it
 * passed (`passesNeeded`)? The Exercises left over go to reviews.
 */
export function isStepPassed(progress: PlayerProgress, pathId: string, step: Step): boolean {
  const gradable = step.exercises.filter(isGradable);
  if (gradable.length === 0) return false;
  const done = gradable.filter((ex) => isExercisePassed(progress, pathId, ex)).length;
  return done >= passesNeeded(gradable.length);
}

/**
 * The Level this player chose on this Path, or null: none chosen, the Path has
 * no Levels, or the stored id is one the Path no longer offers.
 */
export function chosenLevelOf(progress: PlayerProgress, path: PathDoc): Level | null {
  const id = progress.states.find((s) => s.pathId === path.id)?.level;
  if (!id) return null;
  return (path.levels ?? []).find((l) => l.id === id) ?? null;
}

/** Where a Level starts in `path.steps`: the index of its first Step, 0 if it has none. */
export function levelStartIndex(path: PathDoc, level: Level | null): number {
  if (!level) return 0;
  const at = path.steps.findIndex((s) => s.id === level.stepIds[0]);
  return Math.max(0, at);
}

/**
 * A Step below the Level the player chose, and not passed: skipped, the way a
 * Test out or a placement skips a Step (owner, 2026-11-17: "Levels must
 * actually do something"). The planner starts past it and does not send its
 * Exercises back as leftovers; the Path page marks it skipped. It is never
 * locked: Play this still plays it, and choosing a lower Level, or this Step,
 * brings it back.
 */
export function isStepSkipped(progress: PlayerProgress, path: PathDoc, step: Step): boolean {
  const level = chosenLevelOf(progress, path);
  if (!level) return false;
  const at = path.steps.findIndex((s) => s.id === step.id);
  return at >= 0 && at < levelStartIndex(path, level) && !isStepPassed(progress, path.id, step);
}

/**
 * The Step a Level puts the player on: its first Step not passed yet, or its
 * first if every one is. What choosing a Level sets as the current Step.
 */
export function levelEntryStep(progress: PlayerProgress, path: PathDoc, level: Level): Step {
  const start = levelStartIndex(path, level);
  const own = path.steps.slice(start).filter((s) => level.stepIds.includes(s.id));
  return own.find((s) => !isStepPassed(progress, path.id, s)) ?? own[0] ?? path.steps[start] ?? path.steps[0];
}

/** The Level a Step belongs to, or null for a Path without Levels. */
export function levelOfStep(path: PathDoc, stepId: string): Level | null {
  return (path.levels ?? []).find((l) => l.stepIds.includes(stepId)) ?? null;
}

/**
 * The Step this player is on: the stored one, or the Path's first, and never
 * below the Level they chose. A row written before Levels did anything can say
 * Intermediate and Step 1; it means Intermediate.
 */
export function currentStepOf(progress: PlayerProgress, path: PathDoc): Step {
  const state = progress.states.find((s) => s.pathId === path.id);
  const storedAt = path.steps.findIndex((s) => s.id === state?.currentStepId);
  const floor = levelStartIndex(path, chosenLevelOf(progress, path));
  return path.steps[Math.max(storedAt, floor)] ?? path.steps[0];
}

/**
 * The Step a player should be on once this one is passed, or null to stay.
 *
 * Only ever forward, and only one Step at a time: a player who chose a later
 * Step keeps it. Nothing here locks anything; a Step can always be picked by hand.
 */
export function nextStepAfterPass(
  progress: PlayerProgress,
  path: PathDoc,
): Step | null {
  const current = currentStepOf(progress, path);
  if (!isStepPassed(progress, path.id, current)) return null;
  const at = path.steps.findIndex((s) => s.id === current.id);
  return path.steps[at + 1] ?? null;
}

/** Whole days between two instants. */
export function daysBetween(earlier: number, later: number): number {
  return Math.floor((later - earlier) / 86_400_000);
}

/**
 * Calendar days between two instants, in local time: "yesterday" is the day
 * before, whatever the hour. What a sentence about days means.
 */
export function calendarDaysBetween(earlier: number, later: number): number {
  const day = (at: number) => {
    const d = new Date(at);
    return Date.UTC(d.getFullYear(), d.getMonth(), d.getDate());
  };
  return Math.round((day(later) - day(earlier)) / 86_400_000);
}

/** A Take played without grading, on purpose: practice, never an attempt at the bar. */
export function isUngradedTake(take: PathTakeRow): boolean {
  return factsOf(take).ungraded !== undefined;
}

/**
 * The longest run of bars in a row that held, over one Exercise's graded Takes,
 * at whatever tempo each was played (e2e finding 25: Progress says how far the
 * player is from a clean tempo). The scorer's own `measures.pass.heldBars`: the
 * very stretch `countsForCleanTempo` holds against `CLEAN_TEMPO_MIN_BARS`, so
 * there is one notion of "held", never a second one counted here.
 *
 * A Take that was not caught or did not pass held nothing: 0, with or without
 * the number on the row (the clean tempo also asks `caught && passed` first,
 * `heldCleanTempo`). Takes played ungraded and Takes marked not
 * fair are left out, as the clean tempo leaves them out.
 *
 * Null when it cannot be said from what is stored: no graded Take, or a Take
 * that passed with no `heldBars` on it (a row from before the scorer kept it),
 * which may have held longer than any other. Reads the Takes it is given (the
 * store's newest 500, like the rest of Progress).
 */
export function bestHeldRunOf(takes: readonly PathTakeRow[]): number | null {
  let best: number | null = null;
  for (const take of takes) {
    if (isUngradedTake(take) || isMarkedNotFair(take)) continue;
    // Graded below the pass mark (or not heard): held nothing, whatever the
    // scorer's stretch said; the app's verdict is the one the player was shown.
    if (!take.caught || !take.passed) {
      best = Math.max(best ?? 0, 0);
      continue;
    }
    const held = factsOf(take).measures?.pass?.heldBars;
    let run = 0;
    if (typeof held === "number" && Number.isFinite(held) && held >= 0) run = held;
    else return null;
    best = Math.max(best ?? 0, run);
  }
  return best;
}

/** The most recent Take that was actually heard, at any tempo. */
export function lastCaughtTake(takes: readonly PathTakeRow[]): PathTakeRow | null {
  return takes.find((t) => t.caught) ?? null;
}

/** Read a row's facts, tolerating anything an older build wrote. */
export function factsOf(take: PathTakeRow): TakeFacts {
  return take.facts && typeof take.facts === "object" ? (take.facts as TakeFacts) : {};
}

/**
 * A stored Take's evenness, 0 to 1, as its result, the recap and Today said it
 * (e2e finding 6): the scorer's `timingEvenness` check over the window its
 * verdict judged, else the headline kept with it when that was evenness, and
 * only for a row with neither the whole Take's pooled evenness. Progress read
 * the pooled figure (77%) beside a result that said 79%. Null: none measured.
 */
export function evennessOf(take: PathTakeRow, exercise?: Pick<Exercise, "passBars"> | null): number | null {
  if (!take.caught) return null;
  const facts = factsOf(take);
  // The Exercise's first evenness pass mark, matched on its length as `grade.ts` does.
  const over = exercise?.passBars.find((b) => b.metric === "timingEvenness")?.overBars;
  const check = facts.measures?.pass?.checks?.find(
    (c) => c.metric === "timingEvenness" && (over === undefined || c.overBars === over),
  );
  if (check && typeof check.measured === "number") return check.measured;
  if (facts.headlineMetric === "timingEvenness" && typeof facts.headlineValue === "number") return facts.headlineValue;
  const pooled = facts.measures?.evenness;
  return typeof pooled === "number" ? pooled : null;
}

/** Which Session a Take was played in: its tag, or the day for an older row. */
export function sessionKeyOf(take: PathTakeRow): string {
  const session = factsOf(take).session;
  return typeof session === "number" ? `s${session}` : `d${Math.floor(take.startedAt / 86_400_000)}`;
}

/** Is this Path subscribed: started, and not unsubscribed since? */
export function isSubscribed(progress: PlayerProgress, pathId: string): boolean {
  return (
    progress.states.some((s) => s.pathId === pathId) &&
    !(progress.unsubscribed ?? []).includes(pathId)
  );
}
