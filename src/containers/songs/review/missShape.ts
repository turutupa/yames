/**
 * Finding 29 (e2fi) — what the bars around a finding's stretch did, by the
 * same marks the review draws (`marks.ts`), so the coach's sentence about one
 * stretch never says something false about the rest.
 *
 * Display only: it reads the scorer's results and the scorer's bands and
 * decides which sentence is TRUE. Nothing is graded here, and nothing changes
 * which notes count as landed.
 */
import type { TimingBands } from "../../../ipc";
import { barAtBeatInRange } from "../../../songs/position";
import type { BarRange } from "../../../songs/schedule";
import type { OnsetResult, ScoreSchedule, SongScore } from "../../../songs/types";
import type { MissShape } from "../../../songs/verdict";
import { isWrong, markFor } from "./marks";

export type MissShapeInput = {
  score: SongScore;
  range: BarRange;
  schedule: ScoreSchedule;
  /** Every pass's results: a finding is about every pass. */
  results: readonly OnsetResult[];
  bands: TimingBands | null;
  /** The finding's stretch, as played-bar indices. Absent: no stretch. */
  bars?: [number, number];
};

/**
 * - `restHolds`: there are bars outside the stretch, and in every one of them,
 *   on every go, fewer than half the notes are marked wrong (missed, early,
 *   late). No stretch at all is `mixed`: there is no "rest" to speak of.
 * - `mostMissed`: more than half of all the passage's notes were missed, and
 *   some of those misses are outside the stretch.
 * - `mixed`: neither.
 *
 * A soft note that never arrived is not assessed and counts for nothing,
 * as in the picture.
 */
export function missShapeOf(input: MissShapeInput): MissShape {
  const { score, range, schedule, results, bands, bars } = input;
  const barOf = new Map<number, number>();
  for (const onset of schedule.onsets) barOf.set(onset.id, barAtBeatInRange(score, range, onset.beat));

  let scored = 0;
  let missed = 0;
  let missedOutside = 0;
  // Keyed by go and bar: the picture draws one go at a time, so a bar that
  // is all ✕ on any go is not "holding up" however clean the others were.
  const outside = new Map<string, { scored: number; wrong: number }>();
  if (!bars) return "mixed";
  for (const result of results) {
    if (result.state === "softAbsent") continue;
    const bar = barOf.get(result.id);
    if (bar === undefined) continue;
    scored += 1;
    const miss = result.state === "miss";
    if (miss) missed += 1;
    if (bar >= bars[0] && bar <= bars[1]) continue;
    if (miss) missedOutside += 1;
    const key = `${String(result.pass)}:${String(bar)}`;
    const tally = outside.get(key) ?? { scored: 0, wrong: 0 };
    tally.scored += 1;
    if (isWrong(markFor(result, bands))) tally.wrong += 1;
    outside.set(key, tally);
  }

  if (outside.size > 0 && [...outside.values()].every((bar) => bar.wrong * 2 < bar.scored)) {
    return "restHolds";
  }
  if (missedOutside > 0 && missed * 2 > scored) return "mostMissed";
  return "mixed";
}
