/**
 * Tempo and loop helpers for Ask with the coach model Off (leg w3-askoff;
 * DECISIONS.md "Session"): what a typed "60 bpm" or "loop bar 3" means on
 * this Exercise, so Ask can act, offer the nearest end ("This Exercise goes
 * from {{min}} to {{max}} BPM.") or say the bar folds ("This Exercise is
 * {{count}} bars long, so bar {{asked}} is bar {{bar}} again.").
 *
 * Reads the same sources the Session does and changes none of them: the
 * graded rungs (`ladder.ts` `gradedRungs`, the ones `practice.ts`
 * `proposeRung` moves on), `resolve.ts` `snapToRung`, and the bar folding of
 * `runner.ts` `printedLoopBars`.
 *
 * Pure: no React, no store, no i18n.
 */
import type { Exercise } from "../../paths/format";
import { gradedRungs } from "../../session/ladder";
import { printedLoopBars } from "../../session/runner";
import { snapToRung } from "../tools/resolve";

export type TempoAsk =
  /** A rung of the ladder: `steps` rungs from the current tempo (negative: slower; 0: already there); `exact`: the asked tempo is that rung. */
  | { kind: "onLadder"; bpm: number; steps: number; exact: boolean }
  /** Off the ladder: its ends, and the end nearest to what was asked (`nearest` === `now`: already at that end). */
  | { kind: "off"; min: number; max: number; nearest: number }
  /** No graded rung at all. */
  | { kind: "none" };

/**
 * An asked tempo against the Exercise's ladder. On the ladder means a graded
 * rung exactly, or within the snap `proposeRung` already does (`snapToRung`)
 * when the asked tempo lies between the ladder's ends; outside the ends is
 * `off`, with the nearer end.
 */
export function tempoAsked(exercise: Exercise, now: number, asked: number): TempoAsk {
  const rungs = gradedRungs(exercise);
  if (rungs.length === 0 || !Number.isFinite(asked)) return { kind: "none" };
  const min = rungs[0];
  const max = rungs[rungs.length - 1];
  if (asked < min || asked > max) return { kind: "off", min, max, nearest: asked < min ? min : max };
  const bpm = snapToRung(exercise, asked);
  if (bpm === null) return { kind: "none" };
  return { kind: "onLadder", bpm, steps: rungSteps(rungs, now, bpm), exact: bpm === asked };
}

/** How many rungs from `now` to `to` (negative: down). `now` need not be a rung: it counts from where it sits. */
function rungSteps(rungs: readonly number[], now: number, to: number): number {
  if (to === now) return 0;
  if (to > now) return rungs.filter((r) => r > now && r <= to).length;
  return -rungs.filter((r) => r < now && r >= to).length;
}

/**
 * The fallback's `{{bpm}}` in a Session (DECISIONS.md "offSession"): the rung
 * below the current tempo, or the rung above when at the lowest. Null with no
 * other rung.
 */
export function exampleRung(exercise: Exercise, now: number): number | null {
  const rungs = gradedRungs(exercise);
  const below = rungs.filter((r) => r < now);
  if (below.length > 0) return below[below.length - 1];
  return rungs.find((r) => r > now) ?? null;
}

export type BarAsk =
  /** A bar of the pattern as asked. */
  | { kind: "bar"; bar: number; count: number }
  /** A bar of the Take past the pattern's end: it is this pattern bar again. */
  | { kind: "folds"; asked: number; bar: number; count: number }
  /** Not a bar of this Exercise's Take (`printedLoopBars`'s refusal). */
  | { kind: "outside"; count: number };

/**
 * An asked bar against the Exercise's length, as the Session prints its bars
 * (`printedLoopBars`): a bar up to the pattern's length is that bar; past it,
 * a bar of the Take folds onto its pattern bar; past the Take, outside.
 */
export function barAsked(exercise: Exercise, asked: number): BarAsk {
  const count = Math.max(1, exercise.bars);
  const folded = printedLoopBars(exercise, asked, asked);
  if ("refused" in folded) return { kind: "outside", count };
  if (folded.fromBar === asked) return { kind: "bar", bar: asked, count };
  return { kind: "folds", asked, bar: folded.fromBar, count };
}
