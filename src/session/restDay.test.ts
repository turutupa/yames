/**
 * A rest ends on a day (plat1, owner 2026-11-22): `restEndsAt`, the planner's
 * one rule for when a parked Exercise comes back, and `restDayLabel`, the day
 * the plateau card names.
 *
 * The rule: the start of the first local day that begins 48 hours after the
 * last Take or later. Times here are built from local calendar fields, with
 * the zone pinned for this file (as `totals.test.ts` does) so the daylight
 * saving rows really cross a clock change on every machine; the sweeps also
 * run in zones whose clocks jump at midnight or by half an hour. The zone is
 * put back after the file.
 */
import { afterAll, afterEach, describe, expect, it } from "vitest";

const TZ_BEFORE = process.env.TZ;
const HOME_TZ = "America/Los_Angeles";
process.env.TZ = HOME_TZ;
afterEach(() => {
  process.env.TZ = HOME_TZ;
});
afterAll(() => {
  if (TZ_BEFORE === undefined) delete process.env.TZ;
  else process.env.TZ = TZ_BEFORE;
});
import { PARK_DAYS, isParked, parkedUntil, restEndsAt } from "./rotation";
import { restDayLabel } from "../coach/nudges";
import { NO_PROGRESS, type PlayerProgress } from "./progress";
import { ALT, take } from "./testKit";

const HOUR = 3_600_000;
const REST = PARK_DAYS * 24 * HOUR;
const OPEN = ALT.steps[0].exercises[0];

/** Local time from calendar fields; month is 1-based here, for reading. */
const at = (y: number, m: number, d: number, h = 0, min = 0, s = 0, ms = 0) => new Date(y, m - 1, d, h, min, s, ms).getTime();
/** The local calendar date of an instant, as y-m-d. */
const dateOf = (t: number) => {
  const d = new Date(t);
  return `${d.getFullYear()}-${d.getMonth() + 1}-${d.getDate()}`;
};
const weekday = (t: number) => new Date(t).getDay();

/** Three Sessions on OPEN, a day apart, none raising the clean tempo, the last at `last`. */
function stuckEndingAt(last: number): PlayerProgress {
  const takes = [2, 1, 0].map((back, i) =>
    take(OPEN.id, { id: `s${i}`, startedAt: last - back * 24 * HOUR, bpm: 80, facts: { session: last - back * 24 * HOUR, role: "focus", newClean: false } }),
  );
  return { ...NO_PROGRESS, takes: takes.sort((a, b) => b.startedAt - a.startedAt) };
}

/** What every rest must be, in the zone in force: never shorter than 48 h, and back at the first day start after that. */
function expectRule(last: number) {
  const back = restEndsAt(last);
  const earliest = last + REST;
  // Never shortened.
  expect(back).toBeGreaterThanOrEqual(earliest);
  // At the start of a local day: the instant before it is on another date.
  expect(dateOf(back - 1)).not.toBe(dateOf(back));
  // The FIRST such start: the day before it began before the 48 hours were up.
  const dayBefore = new Date(back - 1);
  dayBefore.setHours(0, 0, 0, 0);
  expect(dayBefore.getTime()).toBeLessThan(earliest);
  // So a rest lasts less than three days (a 25-hour day adds at most one hour).
  expect(back - last).toBeLessThanOrEqual(REST + 25 * HOUR);
}

describe("restEndsAt: back at the start of the first local day 48 hours on", () => {
  it("the owner's example: a last Take Saturday 4:49 AM is back Tuesday, the first day it is whole-day true", () => {
    const last = at(2026, 11, 21, 4, 49); // Saturday
    const back = restEndsAt(last);
    expect(back).toBe(at(2026, 11, 24)); // Tuesday 00:00
    expect(weekday(back)).toBe(2);
    expect(back - last).toBeGreaterThan(REST);
  });

  it("midnight and the day's edges", () => {
    // A last Take at exactly 00:00:00.000: its 48 hours end at a midnight, and that is the day.
    expect(restEndsAt(at(2026, 11, 21))).toBe(at(2026, 11, 23));
    // One millisecond later, the next day.
    expect(restEndsAt(at(2026, 11, 21, 0, 0, 0, 1))).toBe(at(2026, 11, 24));
    // The last instant of the day: the next day too, by a millisecond more than 48 h.
    expect(restEndsAt(at(2026, 11, 21, 23, 59, 59, 999))).toBe(at(2026, 11, 24));
    // At the stroke of the day it is back; a millisecond before, it rests.
    const p = stuckEndingAt(at(2026, 11, 21, 23, 59));
    expect(parkedUntil(p, ALT.id, OPEN)).toBe(at(2026, 11, 24));
    expect(isParked(p, ALT.id, OPEN, at(2026, 11, 24) - 1)).toBe(true);
    expect(isParked(p, ALT.id, OPEN, at(2026, 11, 24))).toBe(false);
  });

  it("a daylight saving change inside the rest: spring forward never shortens it", () => {
    // Los Angeles springs forward on Sunday 2026-03-08 (02:00 → 03:00): that day has 23 hours.
    const last = at(2026, 3, 6, 23, 30); // Friday 23:30 PST
    const back = restEndsAt(last);
    // 48 h later is Monday 00:30 PDT, so Monday 00:00 would be 47.5 h: it is Tuesday.
    expect(back).toBe(at(2026, 3, 10));
    expect(back - last).toBeGreaterThanOrEqual(REST);
    expect(at(2026, 3, 9) - last).toBeLessThan(REST);
    expectRule(last);
  });

  it("a daylight saving change inside the rest: fall back ends it at a midnight, not 23:00", () => {
    // Los Angeles falls back on Sunday 2026-11-01 (02:00 → 01:00): that day has 25 hours.
    const last = at(2026, 10, 31, 0, 30); // Saturday 00:30 PDT
    const back = restEndsAt(last);
    // 48 h later is Sunday 23:30 PST: back Monday 00:00, 48.5 h after.
    expect(back).toBe(at(2026, 11, 2));
    expect(new Date(back).getHours()).toBe(0);
    expect(back - last).toBe(REST + 30 * 60_000);
    expectRule(last);
  });

  for (const zone of ["America/Los_Angeles", "Europe/Berlin", "Australia/Lord_Howe", "America/Santiago", "Asia/Tokyo", "UTC"]) {
    it(`the rule holds every 37 minutes across both clock changes of 2026 (${zone})`, () => {
      process.env.TZ = zone;
      const spans = [
        [Date.UTC(2026, 1, 25), Date.UTC(2026, 3, 12)], // late Feb to mid Apr: the northern springs, the southern autumns
        [Date.UTC(2026, 7, 28), Date.UTC(2026, 10, 8)], // late Aug to early Nov: the southern springs, the northern autumns
      ];
      let checked = 0;
      for (const [from, to] of spans) {
        for (let last = from; last < to; last += 37 * 60_000) {
          expectRule(last);
          checked += 1;
        }
      }
      expect(checked).toBeGreaterThan(4500);
    });
  }

  it("a rest begun under the old rule (the last Take + 48 h, to the minute) is read by the new one, only lengthened", () => {
    // Nothing stores the end of a rest: it is worked out from the Takes, so an
    // Exercise parked before this build is read by the new rule.
    const last = at(2026, 11, 20, 16, 15);
    const p = stuckEndingAt(last);
    const old = last + REST; // what the old rule said: Sunday 16:15
    expect(parkedUntil(p, ALT.id, OPEN)).toBe(at(2026, 11, 23));
    expect(isParked(p, ALT.id, OPEN, old)).toBe(true);
    expect(isParked(p, ALT.id, OPEN, old - 1)).toBe(true);
    expect(isParked(p, ALT.id, OPEN, at(2026, 11, 23))).toBe(false);
  });

  it("the clock moved back: the rest is not shortened, and the card names a date when it is a week or more away", () => {
    const last = at(2026, 11, 21, 4, 49);
    const p = stuckEndingAt(last);
    const back = parkedUntil(p, ALT.id, OPEN)!;
    // The clock now reads ten days before the last Take: still resting.
    const wound = last - 10 * 24 * HOUR;
    expect(isParked(p, ALT.id, OPEN, wound)).toBe(true);
    expect(restDayLabel(back, wound, "en-US")).toContain("24");
    // Set back an hour: still resting, still the weekday alone.
    expect(isParked(p, ALT.id, OPEN, last - HOUR)).toBe(true);
    expect(restDayLabel(back, last - HOUR, "en-US")).toBe("Tuesday");
  });
});

describe("restDayLabel: the day alone, a date from a week away", () => {
  const now = at(2026, 11, 22, 10, 0); // Sunday 10:00
  const tomorrow = at(2026, 11, 23);
  const inThree = at(2026, 11, 25);
  const inEight = at(2026, 11, 30);

  it("English: tomorrow and three days away by the weekday, eight days away with the date", () => {
    expect(restDayLabel(tomorrow, now, "en-US")).toBe("Monday");
    expect(restDayLabel(inThree, now, "en-US")).toBe("Wednesday");
    const eight = restDayLabel(inEight, now, "en-US");
    expect(eight).toContain("Monday");
    expect(eight).toContain("November");
    expect(eight).toContain("30");
  });

  it("German and French: the same days, in their words", () => {
    expect(restDayLabel(tomorrow, now, "de")).toBe("Montag");
    expect(restDayLabel(inThree, now, "de")).toBe("Mittwoch");
    expect(restDayLabel(inEight, now, "de")).toMatch(/Montag.*30.*November/);
    expect(restDayLabel(tomorrow, now, "fr")).toBe("lundi");
    expect(restDayLabel(inThree, now, "fr")).toBe("mercredi");
    expect(restDayLabel(inEight, now, "fr")).toMatch(/lundi 30 novembre/);
  });

  it("never a time, and never 'today' or 'tomorrow'", () => {
    for (const lang of ["en-US", "de", "fr", "es", "ja"]) {
      for (const until of [tomorrow, inThree, inEight]) {
        const label = restDayLabel(until, now, lang);
        expect(label).not.toMatch(/\d:\d|AM|PM/);
        expect(label.toLowerCase()).not.toMatch(/today|tomorrow|morgen|demain|mañana/);
      }
    }
  });

  it("seven days away is a date: the weekday alone would be today's", () => {
    // Six calendar days away, at any hour of today: the weekday alone.
    expect(restDayLabel(at(2026, 11, 28), now, "en-US")).toBe("Saturday");
    expect(restDayLabel(at(2026, 11, 28), at(2026, 11, 22, 23, 59), "en-US")).toBe("Saturday");
    // Seven: "Sunday" on a Sunday would read as today; the date says which.
    const week = restDayLabel(at(2026, 11, 29), now, "en-US");
    expect(week).toContain("Sunday");
    expect(week).toContain("29");
  });

  it("a rest that ends today is never on the card: on that day the Exercise is back", () => {
    // The rest ends at a midnight; once that midnight has come, `isParked` is
    // false and `plateausNow` offers no card. Were it asked anyway, the label is a date, not a bare weekday.
    const p = stuckEndingAt(at(2026, 11, 20, 4, 49));
    expect(parkedUntil(p, ALT.id, OPEN)).toBe(at(2026, 11, 23));
    expect(isParked(p, ALT.id, OPEN, at(2026, 11, 23, 10))).toBe(false);
    expect(restDayLabel(at(2026, 11, 22), now, "en-US")).toContain("22");
  });
});
