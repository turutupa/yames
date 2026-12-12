/**
 * The time a Session counts (w3-attempt-recap): the ONE calculation behind the
 * recap's "Played N min" and, through the recorded value (`sessionLog.ts`),
 * Progress's time in Sessions. The recap used to show the wall clock since
 * Start, which Progress (reading only the Takes a Session saved) later
 * counted as less: players read that as the app losing their time.
 *
 * Input: when the Session began and ended (the recap shown, or Exit), and
 * every stretch of playing in it (`ActivitySpan`): a saved Take, a practice
 * try, a timed step from Start to pause or end, a loop. Not a demo heard:
 * a demo is not practice (P2-11), though it may sit in a counted gap. The
 * rule is w3-sizes' `sessionSecondsFrom` generalised:
 * - the stretches, with the gaps between them of up to `SESSION_GAP_MS`
 *   (a retry, the coach's card, the next block's set-up); a longer gap
 *   means the player left, and is not counted;
 * - the lead-in from the Session's start to its first stretch, when it is up
 *   to `SESSION_LEAD_MS`;
 * - the tail from the last stretch to the Session's end, when it is up to
 *   `SESSION_TAIL_MS` (a jam finisher, then the recap);
 * - never less than the stretches' own length, never more than `SESSION_CAP_MS`.
 * A Session with no stretch at all counts nothing. Pure.
 */

/** The same names and values as w3-sizes' `totals.ts`, so it can import them from here. */
export const SESSION_GAP_MS = 15 * 60_000;
export const SESSION_LEAD_MS = 15 * 60_000;
export const SESSION_CAP_MS = 3 * 3_600_000;
/** The time after the last stretch that still counts: the same as a gap. */
export const SESSION_TAIL_MS = 15 * 60_000;

/** One stretch of playing, in epoch milliseconds. */
export type ActivitySpan = { start: number; end: number };

export type SessionSpanInput = {
  /** When the Session began (`RunState.startedAt`). */
  start: number;
  /** When it ended: the recap shown, or Exit. */
  end: number;
  spans: readonly ActivitySpan[];
  /** A floor besides the stretches' own length (Progress: its Takes' own length). */
  ownMs?: number;
};

/** Milliseconds this Session counts, by the rule above. */
export function countedSessionMs({ start, end, spans, ownMs = 0 }: SessionSpanInput): number {
  const clean = spans
    .map((s) => ({ start: Math.max(start, s.start), end: Math.min(Math.max(end, start), s.end) }))
    .filter((s) => Number.isFinite(s.start) && Number.isFinite(s.end) && s.end > s.start)
    .sort((a, b) => a.start - b.start);
  if (clean.length === 0) return Math.min(SESSION_CAP_MS, Math.max(0, ownMs));
  let covered = 0;
  let own = 0;
  let runStart = clean[0].start;
  let runEnd = clean[0].end;
  let ownEnd = clean[0].start;
  for (const span of clean) {
    // The stretches' own length: their union, an overlap counted once.
    own += Math.max(0, span.end - Math.max(span.start, ownEnd));
    ownEnd = Math.max(ownEnd, span.end);
    if (span.start - runEnd <= SESSION_GAP_MS) {
      runEnd = Math.max(runEnd, span.end);
    } else {
      covered += runEnd - runStart;
      runStart = span.start;
      runEnd = span.end;
    }
  }
  covered += runEnd - runStart;
  const lead = clean[0].start - start;
  if (lead > 0 && lead <= SESSION_LEAD_MS) covered += lead;
  const tail = end - runEnd;
  if (tail > 0 && tail <= SESSION_TAIL_MS) covered += tail;
  return Math.min(SESSION_CAP_MS, Math.max(covered, own, ownMs));
}

/**
 * Whole minutes as the recap shows them, rounded the way Progress rounds
 * (w3-sizes `shownMinutes`: `Math.round`, and `under` for a few seconds,
 * which is more than none).
 */
export function shownSessionMinutes(ms: number): { minutes: number; under: boolean } {
  const minutes = Math.round(Math.max(0, ms) / 60_000);
  return { minutes, under: ms > 0 && minutes < 1 };
}
