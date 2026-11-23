/**
 * Whether the Session bar's input chip says "No signal" (finding 18, the
 * end-to-end run of 2026-11-22): right after a Take the app had just heard
 * (36 of 36 notes), the chip said "No signal", because it read the level of
 * the last spectrum frame, and a player who has stopped playing to read the
 * result makes no sound.
 *
 * Display only: what counts as heard is not touched. The chip now says
 * "No signal" only when the input has really been quiet for its own window,
 * `QUIET_WINDOW_MS`, since the last time it heard anything: a level over the
 * line, or a graded Take that heard notes. An input that has heard nothing
 * since it came on says so at once, as before: that is the player who needs
 * to know.
 *
 * Nothing during a Take: the timer that turns the chip to "No signal" is not
 * armed while a Take runs, so the quiet window commits no render then; the
 * chip is worked out again by the render that ends the Take.
 */
import { useEffect, useRef, useState } from "react";

/** How long the input must be quiet after it last heard something. */
export const QUIET_WINDOW_MS = 10_000;

/** The rule, without React: is the input quiet, as the chip should say it? */
export function inputQuiet(hasSignal: boolean, heardAt: number | null, now: number, windowMs = QUIET_WINDOW_MS): boolean {
  if (hasSignal) return false;
  if (heardAt === null) return true;
  return now - heardAt >= windowMs;
}

/**
 * @param hasSignal the level is over the line right now
 * @param heardTakes how many graded Takes this Session heard notes in; a new
 *   one counts as hearing the input at that moment
 * @param takeRuns a Take is running: arm no timer
 */
export function useInputQuiet(hasSignal: boolean, heardTakes: number, takeRuns: boolean, now: () => number = Date.now): boolean {
  const heardAt = useRef<number | null>(null);
  const takesSeen = useRef(heardTakes);
  const [, setTick] = useState(0);
  const t = now();
  if (hasSignal) heardAt.current = t;
  if (heardTakes !== takesSeen.current) {
    if (heardTakes > takesSeen.current) heardAt.current = t;
    takesSeen.current = heardTakes;
  }
  const quiet = inputQuiet(hasSignal, heardAt.current, t);
  // The moment the chip turns quiet, so the timer is armed once per silence,
  // not again on every spectrum frame's render.
  const deadline = !quiet && !hasSignal && heardAt.current !== null ? heardAt.current + QUIET_WINDOW_MS : null;
  useEffect(() => {
    if (deadline === null || takeRuns) return;
    const id = setTimeout(() => setTick((n) => n + 1), Math.max(0, deadline - now()));
    return () => clearTimeout(id);
  }, [deadline, takeRuns, now]);
  return quiet;
}
