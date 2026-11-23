import type { PathTakeRow } from "../../ipc";
import type { Exercise } from "../../paths/format";
import { CLEAN_TEMPO_MIN_BARS } from "../../session/grade";
import { bestHeldRunOf } from "../../session/progress";
import { TAKES_TO_READ } from "./hooks/useSessionRun";

/**
 * How many bars in a row a clean tempo takes on this Exercise: the rule's
 * `CLEAN_TEMPO_MIN_BARS`, or the pass mark's longest stretch when that is longer
 * (the Stamina minutes judge over 16): `score/pass.rs` holds a window only over
 * its whole `overBars`, so no stretch shorter than that ever holds. The same
 * number `takeBarsOf` sizes a Take for. Read here, never changed here.
 */
export function cleanTempoNeedOf(exercise: Pick<Exercise, "passBars"> | null | undefined): number {
  const longest = (exercise?.passBars ?? []).reduce((most, bar) => Math.max(most, bar.overBars), 0);
  return Math.max(CLEAN_TEMPO_MIN_BARS, longest);
}

/**
 * The best run to show for one Exercise, or null when it cannot be vouched
 * for: `bestHeldRunOf` over its Takes, unless the store's window is full
 * (`TAKES_TO_READ`), when an older Take outside it may have held longer.
 */
export function bestRunShownOf(allTakes: readonly PathTakeRow[], exerciseTakes: readonly PathTakeRow[]): number | null {
  if (allTakes.length >= TAKES_TO_READ) return null;
  return bestHeldRunOf(exerciseTakes);
}

/**
 * The line under an Exercise played with no clean tempo yet (e2e finding 25,
 * owner 2026-11-22 23:35): what a clean tempo takes and how far the player is,
 * in the line itself. `best` is `bestRunShownOf`; `need` is `cleanTempoNeedOf`.
 *
 * The "your best" half only when it is a measured run short of the need: never
 * "your best is 0" (no window held, or nothing graded) and never a run the
 * stored rows cannot vouch for (null). A run at or past the need with no clean
 * tempo shown is a Take marked not fair or an odd row: the need alone, then.
 */
export function playedNoCleanLine(
  t: (key: string, values?: Record<string, string | number>) => string,
  count: number,
  best: number | null,
  need: number,
): string {
  if (best !== null && best > 0 && best < need) {
    return t("session.paths.playedNoCleanBest", { count, need, best });
  }
  return t("session.paths.playedNoClean", { count, need });
}
