/**
 * How a stretch of playing time reads on Progress (w3-sizes I.3, DECISIONS
 * P2): minutes under two hours ("86 min"), hours and minutes from there on
 * ("20 h 40 min"), and "<1 min" for a few seconds, which is more than none.
 *
 * One helper for the first tile's number, its "{{time}} of it in Takes"
 * line and the week card's foot, so the three never disagree on where hours
 * start or on how a minute is rounded.
 */

/** From this many whole minutes the time reads in hours and minutes. */
export const HOURS_FROM_MINUTES = 120;

type T = (key: string, options?: Record<string, unknown>) => string;

/** Whole minutes as shown: `"<1"` for a few seconds, else rounded. */
export function shownMinutes(seconds: number): { minutes: number; under: boolean } {
  const minutes = Math.round(Math.max(0, seconds) / 60);
  return { minutes, under: seconds > 0 && minutes < 1 };
}

/** True when this many seconds reads in hours (and the tile's label shortens). */
export function readsInHours(seconds: number): boolean {
  return shownMinutes(seconds).minutes >= HOURS_FROM_MINUTES;
}

/** "86 min", "2 h 0 min", "<1 min", in the player's language. */
export function formatSessionTime(seconds: number, t: T): string {
  const { minutes, under } = shownMinutes(seconds);
  if (minutes >= HOURS_FROM_MINUTES) {
    return t("session.progress.duration", { h: Math.floor(minutes / 60), m: minutes % 60 });
  }
  return t("session.progress.minutes", { minutes: under ? "<1" : minutes });
}

/** A piece of the tile's number: digits, or a unit drawn smaller beside them. */
export type TimePart = { text: string; unit: boolean };

const H = "\u0001";
const M = "\u0002";

/**
 * The tile's big number in pieces, so the units ("h", "min", "Std.", "時間")
 * can be drawn small and quiet beside the digits. Under two hours it is the
 * bare number ("86", "<1"), as before: the label says what it counts.
 */
export function sessionTimeParts(seconds: number, t: T): TimePart[] {
  const { minutes, under } = shownMinutes(seconds);
  if (minutes < HOURS_FROM_MINUTES) return [{ text: under ? "<1" : String(minutes), unit: false }];
  const h = String(Math.floor(minutes / 60));
  const m = String(minutes % 60);
  const parts: TimePart[] = [];
  for (const piece of t("session.progress.duration", { h: H, m: M }).split(/(\u0001|\u0002)/)) {
    if (piece === H) parts.push({ text: h, unit: false });
    else if (piece === M) parts.push({ text: m, unit: false });
    else if (piece) {
      // The words are units, set close to their digits (the mock's "20h 40min");
      // a space after one stays, at the digits' size, so the pairs read apart.
      const [, , core, trail] = /^(\s*)(.*?)(\s*)$/s.exec(piece)!;
      if (core) parts.push({ text: core, unit: true });
      if (trail) parts.push({ text: trail, unit: false });
    }
  }
  return parts;
}
