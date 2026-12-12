/**
 * Totals: the top row of Progress (`totalsFrom`, moved here from
 * `ProgressView.tsx` with its test) and one calendar week of it (`weekTotals`).
 *
 * The week tests build their times from local calendar fields. The time zone
 * is pinned for this file (c4b2, from c4b1's review) so the daylight-saving
 * rows really cross a clock change on every machine: Europe/Berlin, and
 * America/New_York inside the one US row. Vitest runs files in forks, and
 * the zone is put back after the file.
 */
import { afterAll, describe, expect, it } from "vitest";

const TZ_BEFORE = process.env.TZ;
process.env.TZ = "Europe/Berlin";
afterAll(() => {
  if (TZ_BEFORE === undefined) delete process.env.TZ;
  else process.env.TZ = TZ_BEFORE;
});
import {
  COUNT_IN_BARS,
  SESSION_CAP_MS,
  SESSION_GAP_MS,
  sessionSecondsFrom,
  takeSeconds,
  totalsFrom,
  weekStartOf,
  weekTotals,
} from "./totals";
import { TAKE_COUNT_IN_BARS } from "./take";
import type { Weekday } from "./totals";
import { SESSION_CAP_MS as SPAN_CAP_MS, SESSION_GAP_MS as SPAN_GAP_MS, countedSessionMs, shownSessionMinutes } from "./sessionSpan";
import { ALT, DAY, NOW, take } from "./testKit";

const EX = ALT.steps[0].exercises[0];

/** Local time from calendar fields; month is 1-based here, for reading. */
const at = (y: number, m: number, d: number, h = 12, min = 0) => new Date(y, m - 1, d, h, min).getTime();

describe("totalsFrom", () => {
  it("counts an ungraded Take toward minutes and Takes", () => {
    const quiet = take(EX.id, {
      bpm: 60,
      bars: 16,
      startedAt: NOW - 1000,
      caught: false,
      facts: { verdict: "ungraded", ungraded: "inputOff" },
    });
    const without = totalsFrom([], [ALT]);
    const withIt = totalsFrom([quiet], [ALT]);
    expect(withIt.seconds).toBeGreaterThan(without.seconds);
    expect(withIt.takes).toBe(1);
    expect(totalsFrom([quiet, take(EX.id, { startedAt: NOW - DAY })], [ALT]).takes).toBe(2);
  });

  // E2e finding 7 (owner, 2026-11-22): no count of days in a row anywhere. A
  // day missed changes nothing here; only what was played does.
  it("keeps no count of days in a row: a gap of days changes nothing", () => {
    const together = totalsFrom([take(EX.id, { startedAt: NOW - 1000 }), take(EX.id, { startedAt: NOW - DAY })], [ALT]);
    const apart = totalsFrom([take(EX.id, { startedAt: NOW - 1000 }), take(EX.id, { startedAt: NOW - 9 * DAY })], [ALT]);
    expect(Object.keys(together).sort()).toEqual(["minutes", "seconds", "sessionMinutes", "sessionSeconds", "sessions", "takes"]);
    expect(apart).toEqual(together);
  });
});

// w3-sizes (user review F18): "4 minutes in Takes" after a week of
// 20-minute Sessions read as "you did nothing". Time in Sessions comes from
// the rows that exist: each Session's tag (its start) and its Takes.
describe("sessionSecondsFrom", () => {
  const MIN = 60_000;
  // 8 bars of 4/4 at 60 BPM: 32 s of playing, 36 s with the count-in.
  const inSession = (start: number, at: number, fields: Parameters<typeof take>[1] = {}) =>
    take(EX.id, { startedAt: at, bpm: 60, bars: 8, facts: { session: start }, ...fields });
  const S = NOW - 2 * DAY;

  it("counts the count-in the Take's start is taken before", () => {
    expect(COUNT_IN_BARS).toBe(TAKE_COUNT_IN_BARS);
    expect(takeSeconds(inSession(S, S), [ALT])).toBe(32);
  });

  it("counts from the Session's start to the end of its last Take, across the gaps between Takes", () => {
    const rows = [0, 5, 10, 20].map((m) => inSession(S, S + 8 * MIN + m * MIN));
    // 8 min of lead-in, then 20 min between the first and last start, then the last Take's 36 s.
    expect(sessionSecondsFrom(rows, [ALT])).toBe(28 * 60 + 36);
    const totals = totalsFrom(rows, [ALT]);
    expect(totals.minutes).toBe(2);
    expect(totals.sessionMinutes).toBe(29);
  });

  it("does not count a gap longer than SESSION_GAP_MS, but counts both sides of it", () => {
    const rows = [inSession(S, S), inSession(S, S + 2 * MIN), inSession(S, S + 2 * MIN + SESSION_GAP_MS + 36_000 + 1)];
    expect(sessionSecondsFrom(rows, [ALT])).toBe(2 * 60 + 36 + 36);
  });

  it("counts no lead-in when the first Take came more than 15 minutes after the start", () => {
    expect(sessionSecondsFrom([inSession(S, S + 20 * MIN)], [ALT])).toBe(36);
    expect(sessionSecondsFrom([inSession(S, S + 15 * MIN)], [ALT])).toBe(15 * 60 + 36);
  });

  it("groups older rows by day, with no lead-in, and two sittings apart count apart", () => {
    const day = at(2026, 12, 2, 9);
    const rows = [take(EX.id, { startedAt: day }), take(EX.id, { startedAt: day + 5 * MIN }), take(EX.id, { startedAt: day + 3 * 60 * MIN })];
    expect(sessionSecondsFrom(rows, [ALT])).toBe(5 * 60 + 36 + 36);
  });

  it("does not count overlapping spans twice, but never less than the Takes' own length", () => {
    // Spans 0-36 s and 50-86 s: 86 s covered, more than the 64 s of playing.
    expect(sessionSecondsFrom([inSession(S, S), inSession(S, S + 50_000)], [ALT])).toBe(86);
    // Rows that overlap (clock trouble): 46 s covered, but 64 s were played.
    expect(sessionSecondsFrom([inSession(S, S), inSession(S, S + 10_000)], [ALT])).toBe(64);
  });

  it("caps a Session at three hours", () => {
    const rows = Array.from({ length: 40 }, (_, i) => inSession(S, S + i * 10 * MIN));
    expect(sessionSecondsFrom(rows, [ALT]) * 1000).toBe(SESSION_CAP_MS);
  });

  it("is never less than the Takes' own minutes", () => {
    let seed = 7;
    const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
    for (let n = 0; n < 50; n += 1) {
      const rows = Array.from({ length: 1 + Math.floor(rnd() * 12) }, () => {
        const start = S + Math.floor(rnd() * 3) * DAY;
        return inSession(start, start + Math.floor(rnd() * 90 * MIN) - 5 * MIN, { bpm: 40 + Math.floor(rnd() * 120), bars: 1 + Math.floor(rnd() * 16) });
      });
      const totals = totalsFrom(rows, [ALT]);
      expect(totals.sessionSeconds).toBeGreaterThanOrEqual(totals.seconds - 1e-9);
    }
  });

  it("is in the week totals too", () => {
    const rows = [0, 10].map((m) => inSession(NOW - 30 * MIN, NOW - 25 * MIN + m * MIN));
    const { thisWeek } = weekTotals(rows, [ALT], NOW, 1);
    expect(thisWeek.takes).toBe(2);
    expect(thisWeek.sessionMinutes).toBe(Math.round((5 * 60 + 10 * 60 + 36) / 60));
  });
});

describe("weekStartOf", () => {
  it.each<[string, Weekday]>([
    ["en-US", 0],
    ["en", 0],
    ["en-GB", 1],
    ["de", 1],
    ["es-ES", 1],
    ["fr", 1],
    ["ja", 0],
    ["pt-BR", 0],
    ["ar-EG", 6],
    ["not a locale!", 1],
  ])("%s starts its week on day %i", (locale, day) => {
    expect(weekStartOf(locale)).toBe(day);
  });
});

describe("weekTotals", () => {
  const MON = 1 as Weekday;
  const SUN = 0 as Weekday;
  const SAT = 6 as Weekday;

  it("the pinned zone changes its clocks inside the DST rows' weeks", () => {
    // 23 to 30 March 2026 in Berlin is 167 hours: the rows above cross a real change.
    expect(Math.round((at(2026, 3, 30, 0) - at(2026, 3, 23, 0)) / 3_600_000)).toBe(167);
    expect(Math.round((at(2026, 10, 26, 0) - at(2026, 10, 19, 0)) / 3_600_000)).toBe(169);
  });

  it("a week with the US spring change, in New York", () => {
    process.env.TZ = "America/New_York";
    try {
      const start = at(2026, 3, 8, 0);
      const end = at(2026, 3, 15, 0);
      expect(Math.round((end - start) / 3_600_000)).toBe(167);
      const { thisWeek } = weekTotals([], [ALT], at(2026, 3, 10), SUN);
      expect(thisWeek.start).toBe(start);
      expect(thisWeek.end).toBe(end);
    } finally {
      process.env.TZ = "Europe/Berlin";
    }
  });

  it("splits a Session that ran across the week's edge between the two weeks", () => {
    const now = at(2026, 4, 1); // Wednesday, Monday-first: the week of 30 March
    const takes = [
      take(EX.id, { startedAt: at(2026, 3, 29, 23, 50), bars: 60, bpm: 60, facts: { session: 7 } }),
      take(EX.id, { startedAt: at(2026, 3, 30, 0, 10), bars: 60, bpm: 60, facts: { session: 7 } }),
    ];
    const { thisWeek, lastWeek } = weekTotals(takes, [ALT], now, MON);
    expect(thisWeek).toMatchObject({ takes: 1, sessions: 1, minutes: 4 });
    expect(lastWeek).toMatchObject({ takes: 1, sessions: 1, minutes: 4 });
  });

  it.each<[string, number, Weekday, number, number]>([
    // name, now, week start, expected start, expected end
    ["across a month end, Monday first", at(2026, 4, 1), MON, at(2026, 3, 30, 0), at(2026, 4, 6, 0)],
    ["across a month end, Sunday first", at(2026, 4, 1), SUN, at(2026, 3, 29, 0), at(2026, 4, 5, 0)],
    ["across a year end", at(2027, 1, 1), MON, at(2026, 12, 28, 0), at(2027, 1, 4, 0)],
    ["on the week's first day itself", at(2026, 3, 30, 0, 5), MON, at(2026, 3, 30, 0), at(2026, 4, 6, 0)],
    // Europe moves its clocks on Sunday 29 March 2026, the US on Sunday 8 March.
    ["a week with Europe's spring change", at(2026, 3, 29, 20), MON, at(2026, 3, 23, 0), at(2026, 3, 30, 0)],
    ["a week with Europe's autumn change", at(2026, 10, 25, 9), MON, at(2026, 10, 19, 0), at(2026, 10, 26, 0)],
    ["a Saturday-first week", at(2026, 4, 1), SAT, at(2026, 3, 28, 0), at(2026, 4, 4, 0)],
    ["a Saturday-first week, on the Saturday", at(2026, 3, 28, 0, 5), SAT, at(2026, 3, 28, 0), at(2026, 4, 4, 0)],
  ])("%s", (_name, now, weekStart, start, end) => {
    const { thisWeek, lastWeek } = weekTotals([], [ALT], now, weekStart);
    expect(thisWeek.start).toBe(start);
    expect(thisWeek.end).toBe(end);
    expect(lastWeek.end).toBe(start);
    const s = new Date(start);
    expect(lastWeek.start).toBe(new Date(s.getFullYear(), s.getMonth(), s.getDate() - 7).getTime());
    // Seven calendar days, whatever the clock did: 167, 168 or 169 hours.
    expect([167, 168, 169]).toContain(Math.round((end - start) / 3_600_000));
  });

  it("puts a Take in the week of the local day it was played on", () => {
    const now = at(2026, 3, 29, 20); // Sunday, Monday-first: the week of 23 March
    const takes = [
      take(EX.id, { startedAt: at(2026, 3, 29, 23, 30), facts: { session: 1 } }), // this week, last evening
      take(EX.id, { startedAt: at(2026, 3, 23, 0, 30), facts: { session: 2 } }), // this week, first hour
      take(EX.id, { startedAt: at(2026, 3, 22, 23, 30), facts: { session: 3 } }), // last week, last hour
      take(EX.id, { startedAt: at(2026, 3, 16, 0, 30), facts: { session: 4 } }), // last week, first hour
      take(EX.id, { startedAt: at(2026, 3, 15, 23, 30), facts: { session: 5 } }), // two weeks ago
    ];
    const { thisWeek, lastWeek } = weekTotals(takes, [ALT], now, MON);
    expect(thisWeek.takes).toBe(2);
    expect(lastWeek.takes).toBe(2);
    expect(thisWeek.sessions).toBe(2);
    expect(lastWeek.sessions).toBe(2);
  });

  it("counts Sessions, minutes and Takes as totalsFrom does over the same Takes", () => {
    const now = at(2026, 4, 1);
    const week = [
      take(EX.id, { startedAt: at(2026, 3, 30, 18), bars: 60, bpm: 60, facts: { session: 10 } }),
      take(EX.id, { startedAt: at(2026, 3, 30, 18, 5), bars: 60, bpm: 60, facts: { session: 10 } }),
      take(EX.id, { startedAt: at(2026, 3, 31, 9), bars: 120, bpm: 90, caught: false, facts: { ungraded: "chosen", session: 20 } }),
    ];
    const { thisWeek, lastWeek } = weekTotals(week, [ALT], now, MON);
    const all = totalsFrom(week, [ALT]);
    expect(thisWeek.takes).toBe(3);
    expect(thisWeek.sessions).toBe(2);
    expect(thisWeek.seconds).toBeCloseTo(all.seconds);
    expect(thisWeek.minutes).toBe(all.minutes);
    expect(thisWeek.minutes).toBeGreaterThan(0);
    expect(lastWeek).toMatchObject({ takes: 0, sessions: 0, minutes: 0, seconds: 0 });
  });

  it("is all zeros with no Sessions at all, or none in either week", () => {
    const now = at(2026, 4, 1);
    const empty = weekTotals([], [ALT], now, MON);
    expect(empty.thisWeek).toMatchObject({ takes: 0, sessions: 0, minutes: 0, seconds: 0 });
    expect(empty.lastWeek).toMatchObject({ takes: 0, sessions: 0, minutes: 0, seconds: 0 });
    const old = weekTotals([take(EX.id, { startedAt: at(2026, 3, 1) })], [ALT], now, MON);
    expect(old.thisWeek.takes).toBe(0);
    expect(old.lastWeek.takes).toBe(0);
  });
});

// w3-attempt-recap: a Session records the time it counted as it ends
// (`sessionLog.ts`). Progress counts the larger of that and its Takes' rule,
// and a recorded Session with no saved Take counts too.
describe("totals with the recorded Sessions", () => {
  const MIN = 60_000;
  const S = NOW - 2 * DAY;
  const inSession = (start: number, startedAt: number) =>
    take(EX.id, { startedAt, bpm: 60, bars: 8, facts: { session: start } });
  const rec = (start: number, countedMs: number) => ({ key: `s${start}`, start, end: start + countedMs, countedMs });

  it("uses the constants of sessionSpan.ts", () => {
    expect([SESSION_GAP_MS, SESSION_CAP_MS]).toEqual([SPAN_GAP_MS, SPAN_CAP_MS]);
  });

  it("a Session of only a warm-up and practice tries (no Take row) counts through its record", () => {
    // Warm-up 1-3, tries 4-4.5 and 5-5.5, Exit at 6: nothing saved.
    const countedMs = countedSessionMs({
      start: S,
      end: S + 6 * MIN,
      spans: [[1, 3], [4, 4.5], [5, 5.5]].map(([a, b]) => ({ start: S + a * MIN, end: S + b * MIN })),
    });
    const totals = totalsFrom([], [ALT], [rec(S, countedMs)]);
    expect(totals.sessionSeconds).toBe(6 * 60);
    expect(totals.sessions).toBe(1);
    expect(totalsFrom([], [ALT]).sessionSeconds).toBe(0);
    const { thisWeek } = weekTotals([], [ALT], S + 7 * MIN, 1, [rec(S, countedMs)]);
    expect(thisWeek.sessionSeconds).toBe(6 * 60);
    expect(thisWeek.sessions).toBe(1);
  });

  it("recap == Progress for one Session: the recap's minutes are Progress's minutes in Sessions", () => {
    // A Take at 2 (row saved), a jam finisher 4-12 (no row), the recap at 14.
    const t = inSession(S, S + 2 * MIN);
    const countedMs = countedSessionMs({
      start: S,
      end: S + 14 * MIN,
      spans: [
        { start: S + 2 * MIN, end: S + 2 * MIN + 36_000 },
        { start: S + 4 * MIN, end: S + 12 * MIN },
      ],
    });
    const recap = shownSessionMinutes(countedMs).minutes;
    const progress = totalsFrom([t], [ALT], [rec(S, countedMs)]);
    expect(recap).toBe(14);
    expect(progress.sessionMinutes).toBe(recap);
    // Without the record the Takes alone say less: what players read as lost time.
    expect(totalsFrom([t], [ALT]).sessionMinutes).toBeLessThan(recap);
    // A record below the Takes' own rule never lowers it.
    expect(totalsFrom([t], [ALT], [rec(S, 1000)]).sessionSeconds).toBe(totalsFrom([t], [ALT]).sessionSeconds);
  });
});
