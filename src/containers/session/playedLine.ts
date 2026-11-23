import { CLEAN_TEMPO_MIN_BARS } from "../../session/grade";

/**
 * The line under an Exercise played with no clean tempo yet (e2e finding 25,
 * owner 2026-11-22 23:35): what a clean tempo takes and how far the player is,
 * in the line itself. `best` is `bestHeldRunOf` over the Exercise's Takes.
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
): string {
  const need = CLEAN_TEMPO_MIN_BARS;
  if (best !== null && best > 0 && best < need) {
    return t("session.paths.playedNoCleanBest", { count, need, best });
  }
  return t("session.paths.playedNoClean", { count, need });
}
