/** What a ladder is built from: the plan (`SpeedRamp`'s fields), not the run. */
export type LadderPlan = {
  startBpm: number;
  targetBpm: number;
  increment: number;
  decrement: number;
  /** "linear" | "zigzag" | "adaptive"; a string, as the drill's plan holds it. */
  mode: string;
  cyclic: boolean;
};

/**
 * The tempos the climb will draw, in the order the ramp will play them.
 *
 * Moved unchanged out of DrillView (w3-polish2 item 5) so Zen counts the same
 * ladder the Drill draws. It mirrors `advance_ramp` in engine.rs and has to
 * keep mirroring it: it is the picture of a plan the engine is going to
 * execute, and the two disagreeing means the staircase is a lie.
 *
 * Like `advance_ramp`, it thinks in OUT (toward the target) and BACK (toward
 * the start) rather than up and down, so a target below the start is a
 * descending drill rather than an impossible one.
 */
export function rampLadder({ startBpm, targetBpm, increment, decrement, mode, cyclic }: LadderPlan): number[] {
  const descending = targetBpm < startBpm;
  const towardTarget = (bpm: number, by: number) =>
    descending ? Math.max(bpm - by, targetBpm) : Math.min(bpm + by, targetBpm);
  const towardStart = (bpm: number, by: number) =>
    descending ? Math.min(bpm + by, startBpm) : Math.max(bpm - by, startBpm);
  const atTarget = (bpm: number) => (descending ? bpm <= targetBpm : bpm >= targetBpm);
  const atStart = (bpm: number) => (descending ? bpm >= startBpm : bpm <= startBpm);

  const steps: number[] = [];
  let bpm = startBpm;
  let goingOut = true;
  steps.push(bpm);
  // A plan whose start IS its target is one step, not two. It used to draw
  // the same tempo twice, because the first move landed on the target and
  // was pushed as if it had gone somewhere.
  if (!atTarget(bpm)) {
    if (mode === "adaptive") {
      // Adaptive climbs until the playing falls apart, so the picture is a
      // projection: the linear path it would take if nothing went wrong.
      while (!atTarget(bpm) && steps.length < 200) {
        bpm = towardTarget(bpm, increment);
        steps.push(bpm);
      }
    } else {
      for (let i = 0; i < 200; i++) {
        if (mode === "zigzag") {
          // Two forward, one back — and "forward" is whichever way the plan
          // is pointing.
          if (goingOut) {
            bpm = towardTarget(bpm, increment);
            if (atTarget(bpm)) { steps.push(bpm); break; }
            goingOut = false;
          } else {
            bpm = towardStart(bpm, decrement);
            goingOut = true;
          }
        } else if (goingOut) {
          bpm = towardTarget(bpm, increment);
          if (atTarget(bpm)) {
            steps.push(bpm);
            if (cyclic) { goingOut = false; continue; }
            break;
          }
        } else {
          // Cyclic: the round trip home.
          bpm = towardStart(bpm, increment);
          if (atStart(bpm)) { steps.push(bpm); break; }
        }
        steps.push(bpm);
      }
    }
  }
  return steps;
}

/**
 * The "of M" in "Tempo 6 of 16", or null when there is no honest total.
 *
 * `currentStep` counts past the ladder on a Round-trip run (it goes round
 * again) and counts decisions on an Adaptive one, so there "23 of 16" would
 * read as broken: those runs say "Tempo 23" alone. The length check guards a
 * zigzag's count the same way (tech, w3-polish2 round 2).
 */
export function ladderTotal(plan: Pick<LadderPlan, "mode" | "cyclic">, currentStep: number, ladderLength: number): number | null {
  if (plan.cyclic || plan.mode === "adaptive") return null;
  return currentStep < ladderLength ? ladderLength : null;
}
