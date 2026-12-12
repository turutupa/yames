/**
 * Totals over a player's Takes: the top row of Progress, and the same three
 * numbers for one calendar week (the weekly look-back, DESIGN 6 and 9.1).
 *
 * Pure. Minutes are the Takes' own length, from their bars and tempo, so a
 * warm-up or a pause is not counted: played, not "spent in the app".
 */
import type { PathTakeRow } from "../ipc";
import type { PathDoc } from "../paths/format";
import { barLengthTicks } from "../paths/format";
import { sessionKeyOf } from "./progress";
import { findExercise } from "./packs";
import { SESSION_CAP_MS, SESSION_GAP_MS, SESSION_LEAD_MS } from "./sessionSpan";
import type { RecordedSession } from "./sessionLog";
import { sessionCountWithRecorded, sessionSecondsWithRecorded } from "./sessionLog";

export { SESSION_CAP_MS, SESSION_GAP_MS, SESSION_LEAD_MS };

/** A Take's own length in seconds, from its bars, its meter and its tempo (0 without a tempo). */
export function takeSeconds(take: PathTakeRow, paths: readonly PathDoc[]): number {
  if (!(take.bpm > 0)) return 0;
  return take.bars * barSecondsOf(take, paths);
}

function barSecondsOf(take: PathTakeRow, paths: readonly PathDoc[]): number {
  if (!(take.bpm > 0)) return 0;
  const path = paths.find((p) => p.id === take.pathId);
  const meter = (path && findExercise(path, take.exerciseId)?.exercise.meter) ?? { numerator: 4, denominator: 4 };
  return ((barLengthTicks(meter) / 960) * 60) / take.bpm;
}

/**
 * Time in Sessions (w3-sizes, user review F18): "4 minutes in Takes" after a
 * week of 20-minute Sessions read as "you did nothing". Nothing stores when a
 * Session ended, so this is read from the Takes it left: per Session
 * (`sessionKeyOf`), the span its Takes cover, each from its start (which is
 * before its count-in) to its last bar. Gaps of up to `SESSION_GAP_MS`
 * between Takes count (retries, the coach's card, a warm-up block); a longer
 * one means the player left, and is not counted. The time from the Session's
 * start to its first Take counts when it is up to `SESSION_LEAD_MS`. A
 * Session counts at least its Takes' own length and at most `SESSION_CAP_MS`.
 * Older rows without a Session tag are grouped by day, with no lead-in. It
 * undercounts rather than overcounts: the time after the last Take (a jam
 * finisher, a drill block) leaves no row. A Session that recorded its time
 * as it ended (`sessionLog.ts`, w3-attempt-recap) counts the larger of the
 * two (`totalsFrom`'s `recorded`). The constants are `sessionSpan.ts`'s.
 */
/** The count-in a Take's `startedAt` is taken before (`TAKE_COUNT_IN_BARS` in take.ts). */
export const COUNT_IN_BARS = 1;

export function sessionSecondsFrom(takes: readonly PathTakeRow[], paths: readonly PathDoc[]): number {
  const bySession = new Map<string, PathTakeRow[]>();
  for (const take of takes) {
    const key = sessionKeyOf(take);
    const list = bySession.get(key);
    if (list) list.push(take);
    else bySession.set(key, [take]);
  }
  let totalMs = 0;
  for (const [key, list] of bySession) {
    const spans = list
      .map((t) => {
        const bar = barSecondsOf(t, paths) * 1000;
        return { start: t.startedAt, end: t.startedAt + (t.bars + COUNT_IN_BARS) * bar };
      })
      .sort((a, b) => a.start - b.start);
    let covered = 0;
    let runStart = spans[0].start;
    let runEnd = spans[0].end;
    for (const span of spans.slice(1)) {
      if (span.start - runEnd <= SESSION_GAP_MS) {
        runEnd = Math.max(runEnd, span.end);
      } else {
        covered += runEnd - runStart;
        runStart = span.start;
        runEnd = span.end;
      }
    }
    covered += runEnd - runStart;
    if (key.startsWith("s")) {
      const lead = spans[0].start - Number(key.slice(1));
      if (lead > 0 && lead <= SESSION_LEAD_MS) covered += lead;
    }
    const own = list.reduce((sum, t) => sum + takeSeconds(t, paths) * 1000, 0);
    totalMs += Math.min(SESSION_CAP_MS, Math.max(covered, own));
  }
  return totalMs / 1000;
}

/**
 * The top row. Minutes are the Takes' own length, from their bars and tempo,
 * so a warm-up or a pause is not counted: played, not "spent in the app".
 * Session minutes (`sessionSecondsFrom`) are the time spent in Sessions.
 */
export function totalsFrom(
  takes: readonly PathTakeRow[],
  paths: readonly PathDoc[],
  /** The recorded Sessions in the same range (`recordedSessionsBetween`): a Session with no Take row counts too. */
  recorded: readonly RecordedSession[] = [],
) {
  let seconds = 0;
  for (const take of takes) seconds += takeSeconds(take, paths);
  const sessions = sessionCountWithRecorded(takes, recorded);
  const sessionSeconds = sessionSecondsWithRecorded(takes, paths, recorded, sessionSecondsFrom);
  // No count of days in a row (DESIGN; e2e finding 7, owner 2026-11-22): a
  // number that a missed day resets punishes the day, not the playing. The row
  // says what was played: minutes, Sessions and Takes.
  return {
    minutes: Math.round(seconds / 60),
    seconds,
    sessionMinutes: Math.round(sessionSeconds / 60),
    sessionSeconds,
    sessions,
    takes: takes.length,
  };
}

/** A day of the week as `Date.getDay()` numbers it: 0 is Sunday, 6 is Saturday. */
export type Weekday = 0 | 1 | 2 | 3 | 4 | 5 | 6;

/**
 * Regions whose week starts on Sunday or Saturday, for a webview without
 * `Intl.Locale` week data (CLDR's `firstDay`). Everyone else starts on Monday.
 */
const SUNDAY_REGIONS = new Set([
  "AG", "AS", "BD", "BR", "BS", "BT", "BW", "BZ", "CA", "CN", "CO", "DM", "DO", "ET", "GT", "GU",
  "HK", "HN", "ID", "IL", "IN", "JM", "JP", "KE", "KH", "KR", "LA", "MH", "MM", "MO", "MT", "MX",
  "MZ", "NI", "NP", "PA", "PE", "PH", "PK", "PR", "PT", "PY", "SA", "SG", "SV", "TH", "TT", "TW",
  "UM", "US", "VE", "VI", "WS", "YE", "ZA", "ZW",
]);
const SATURDAY_REGIONS = new Set(["AE", "AF", "BH", "DJ", "DZ", "EG", "IQ", "IR", "JO", "KW", "LY", "OM", "QA", "SD", "SY"]);

/**
 * The first day of the week in a locale (`"en-US"` → Sunday, `"de"` →
 * Monday). Reads the browser's week data where it has it; otherwise the
 * locale's region (most likely one when the tag names none) against CLDR's
 * table, Monday when nothing is known.
 */
export function weekStartOf(locale: string): Weekday {
  try {
    const loc = new Intl.Locale(locale) as Intl.Locale & {
      getWeekInfo?: () => { firstDay: number };
      weekInfo?: { firstDay: number };
    };
    // CLDR's numbering: 1 is Monday, 7 is Sunday.
    const firstDay = loc.getWeekInfo?.().firstDay ?? loc.weekInfo?.firstDay;
    if (typeof firstDay === "number" && firstDay >= 1 && firstDay <= 7) return (firstDay % 7) as Weekday;
    const region = loc.region ?? loc.maximize().region;
    if (region && SUNDAY_REGIONS.has(region)) return 0;
    if (region && SATURDAY_REGIONS.has(region)) return 6;
  } catch {
    // A tag Intl does not accept: Monday, as for an unknown region.
  }
  return 1;
}

/** Sessions, minutes and Takes in one calendar week. */
export type WeekTotals = {
  /** Local midnight on the week's first day, in ms. */
  start: number;
  /** Local midnight on the next week's first day: the week is `[start, end)`. */
  end: number;
  sessions: number;
  minutes: number;
  seconds: number;
  /** Time in Sessions (`sessionSecondsFrom`). */
  sessionMinutes: number;
  sessionSeconds: number;
  takes: number;
};

/** The local midnight that starts the week holding `at`, and the one after it. */
function weekAround(at: number, weekStart: Weekday): { start: number; end: number } {
  const d = new Date(at);
  const back = (d.getDay() - weekStart + 7) % 7;
  // Built from calendar fields, so a week with a clock change in it is still
  // seven days long, whether that is 167 or 169 hours.
  const start = new Date(d.getFullYear(), d.getMonth(), d.getDate() - back);
  const end = new Date(d.getFullYear(), d.getMonth(), d.getDate() - back + 7);
  return { start: start.getTime(), end: end.getTime() };
}

function totalsIn(
  takes: readonly PathTakeRow[],
  paths: readonly PathDoc[],
  span: { start: number; end: number },
  recorded: readonly RecordedSession[],
): WeekTotals {
  const inside = takes.filter((t) => t.startedAt >= span.start && t.startedAt < span.end);
  const recordedIn = recorded.filter((r) => r.start >= span.start && r.start < span.end);
  const { minutes, seconds, sessionMinutes, sessionSeconds, sessions } = totalsFrom(inside, paths, recordedIn);
  return { ...span, sessions, minutes, seconds, sessionMinutes, sessionSeconds, takes: inside.length };
}

/**
 * This calendar week (the one `now` falls in, so far) and the whole week
 * before it, in the player's local time. `weekStart` is the locale's first
 * day (`weekStartOf(i18n.language)`). Takes of a Session that ran across
 * midnight between the two weeks count in the week each was played in.
 */
export function weekTotals(
  takes: readonly PathTakeRow[],
  paths: readonly PathDoc[],
  now: number,
  weekStart: Weekday,
  /** Every recorded Session (`loadRecordedSessions()`); each week takes those that started in it. */
  recorded: readonly RecordedSession[] = [],
): { thisWeek: WeekTotals; lastWeek: WeekTotals } {
  const span = weekAround(now, weekStart);
  const d = new Date(span.start);
  const before = {
    start: new Date(d.getFullYear(), d.getMonth(), d.getDate() - 7).getTime(),
    end: span.start,
  };
  return { thisWeek: totalsIn(takes, paths, span, recorded), lastWeek: totalsIn(takes, paths, before, recorded) };
}
