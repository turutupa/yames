/**
 * The tempo ladder: which rungs an Exercise has, and how to move on them.
 *
 * Only `graded` rungs. A self-checked rung is one the app has said it cannot
 * judge, so a Session never climbs onto one by itself.
 */
import type { Exercise } from "../paths/format";

/** The graded rungs, slowest first. */
export function gradedRungs(exercise: Exercise): number[] {
  return exercise.tempo.rungs
    .filter((rung) => rung.grading === "graded")
    .map((rung) => rung.bpm)
    .sort((a, b) => a - b);
}

/** The first rung, where someone who has never played this begins. */
export function firstRung(exercise: Exercise): number {
  const rungs = gradedRungs(exercise);
  return rungs[0] ?? exercise.tempo.rungs[0]?.bpm ?? 60;
}

/** The rung `steps` above `bpm`, or the top one. `bpm` need not be a rung. */
export function rungAbove(exercise: Exercise, bpm: number, steps = 1): number {
  const rungs = gradedRungs(exercise);
  if (rungs.length === 0) return bpm;
  const at = rungs.findIndex((rung) => rung > bpm);
  if (at < 0) return rungs[rungs.length - 1];
  return rungs[Math.min(rungs.length - 1, at + steps - 1)];
}

/** The rung `steps` below `bpm`, or the bottom one. */
export function rungBelow(exercise: Exercise, bpm: number, steps = 1): number {
  const rungs = gradedRungs(exercise);
  if (rungs.length === 0) return bpm;
  let at = -1;
  for (let i = 0; i < rungs.length; i += 1) if (rungs[i] < bpm) at = i;
  if (at < 0) return rungs[0];
  return rungs[Math.max(0, at - steps + 1)];
}

/** Is there a rung faster than this one? */
export function hasRungAbove(exercise: Exercise, bpm: number): boolean {
  return gradedRungs(exercise).some((rung) => rung > bpm);
}

/** Is there a rung slower than this one? */
export function hasRungBelow(exercise: Exercise, bpm: number): boolean {
  return gradedRungs(exercise).some((rung) => rung < bpm);
}

/**
 * Below the ladder (w3-attempt, design §3): the learning tempo. Under the
 * first rung the stepper moves 5 BPM at a time, down to 40, so the fingers can
 * learn an Exercise before its first graded rung. A Take there is graded with
 * the same pass mark; passing the Exercise still needs the pass tempo.
 */
export const LEARN_STEP = 5;
export const LEARN_FLOOR = 40;

/**
 * One press of "−": on the ladder above its first rung, the rung below; from
 * the first rung or under it, the multiple of 5 just below, never under
 * `LEARN_FLOOR`. `bpm` itself when there is nothing below (or no graded rung).
 */
export function tempoBelow(exercise: Exercise, bpm: number): number {
  const rungs = gradedRungs(exercise);
  if (rungs.length === 0) return bpm;
  if (bpm > rungs[0]) return rungBelow(exercise, bpm);
  const next = Math.ceil(bpm / LEARN_STEP) * LEARN_STEP - LEARN_STEP;
  if (next >= LEARN_FLOOR) return next;
  return bpm > LEARN_FLOOR ? LEARN_FLOOR : bpm;
}

/**
 * One press of "+": under the first rung, the next multiple of 5, never past
 * the first rung; on the ladder, the rung above (`bpm` itself at the top).
 */
export function tempoAbove(exercise: Exercise, bpm: number): number {
  const rungs = gradedRungs(exercise);
  if (rungs.length === 0) return bpm;
  if (bpm < rungs[0]) return Math.min(rungs[0], Math.floor(bpm / LEARN_STEP) * LEARN_STEP + LEARN_STEP);
  return rungAbove(exercise, bpm);
}

/** Is there a slower tempo, the learning tempos included? */
export function hasTempoBelow(exercise: Exercise, bpm: number): boolean {
  return tempoBelow(exercise, bpm) < bpm;
}

/** Is there a faster tempo, the learning tempos included? */
export function hasTempoAbove(exercise: Exercise, bpm: number): boolean {
  return tempoAbove(exercise, bpm) > bpm;
}

/**
 * Where a pass climbs to. On the ladder, `steps` rungs up (`rungAbove`).
 * Under the first rung, 10 BPM up and never past the first rung, whatever
 * `steps` says: a pass at a learning tempo is not a reason for a jump of 20-30.
 */
export function climbFrom(exercise: Exercise, bpm: number, steps = 1): number {
  const rungs = gradedRungs(exercise);
  if (rungs.length > 0 && bpm < rungs[0]) return Math.min(rungs[0], bpm + 2 * LEARN_STEP);
  return rungAbove(exercise, bpm, steps);
}
