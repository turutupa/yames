/**
 * A rest ends on a day (plat1, owner 2026-11-22): `restEndsAt`, the planner's
 * one rule for when a parked Exercise comes back, `restDaysLeft`, the count
 * the plan and the recap both say, and `restDayLabel`, the day the plateau
 * card names.
 *
 * The rule: back at the start (local midnight) of the second calendar day
 * after the local day of the last Take. A last Take any time on Saturday is
 * back all of Monday. Times here are built from local calendar fields, with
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
import { PARK_DAYS, isParked, parkedUntil, restDaysLeft, restEndsAt } from "./rotation";
import { restDayLabel } from "../coach/nudges";
import { NO_PROGRESS, calendarDaysBetween, type PlayerProgress } from "./progress";
import { ALT, take } from "./testKit";

const HOUR = 3_600_000;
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

/** What every rest must be, in the zone in force. */
function expectRule(last: number) {
  const back = restEndsAt(last);
  // At the start of a local day: the instant before it is on another date.
  expect(dateOf(back - 1)).not.toBe(dateOf(back));
  // That day is the second calendar day after the Take's day ...
  expect(calendarDaysBetween(last, back)).toBe(PARK_DAYS);
  // ... and the instant before it is on the first: one whole local day lies between.
  expect(calendarDaysBetween(last, back - 1)).toBe(PARK_DAYS - 1);
  // So a rest lasts about 24 to 48 hours; a 23- or 25-hour day moves that by up to an hour.
  expect(back - last).toBeGreaterThan(23 * HOUR - 1);
  expect(back - last).toBeLessThanOrEqual(49 * HOUR);
}

describe("restEndsAt: back at the start of the second local day after the Take's", () => {
  it("the owner's example: a last Take Saturday 4:49 AM is back Monday", () => {
    const last = at(2026, 11, 21, 4, 49); // Saturday
    const back = restEndsAt(last);
    expect(back).toBe(at(2026, 11, 23)); // Monday 00:00
    expect(weekday(back)).toBe(1);
  });

  it("midnight and the day's edges: any time on Saturday is back Monday 00:00", () => {
    expect(restEndsAt(at(2026, 11, 21))).toBe(at(2026, 11, 23));
    expect(restEndsAt(at(2026, 11, 21, 0, 0, 0, 1))).toBe(at(2026, 11, 23));
    expect(restEndsAt(at(2026, 11, 21, 4, 49))).toBe(at(2026, 11, 23));
    expect(restEndsAt(at(2026, 11, 21, 23, 59, 59, 999))).toBe(at(2026, 11, 23));
    // A Take at Friday's last instant belongs to Friday: back Sunday.
    expect(restEndsAt(at(2026, 11, 21) - 1)).toBe(at(2026, 11, 22));
    // At the stroke of the day it is back; a millisecond before, it rests.
    const p = stuckEndingAt(at(2026, 11, 21, 23, 59));
    expect(parkedUntil(p, ALT.id, OPEN)).toBe(at(2026, 11, 23));
    expect(isParked(p, ALT.id, OPEN, at(2026, 11, 23) - 1)).toBe(true);
    expect(isParked(p, ALT.id, OPEN, at(2026, 11, 23))).toBe(false);
  });

  it("a daylight saving change inside the rest: spring forward (a 23-hour Sunday)", () => {
    // Los Angeles springs forward on Sunday 2026-03-08 (02:00 → 03:00).
    expect(restEndsAt(at(2026, 3, 7, 23, 59, 59, 999))).toBe(at(2026, 3, 9));
    expect(at(2026, 3, 9) - at(2026, 3, 7, 23, 59, 59, 999)).toBe(23 * HOUR + 1);
    expect(restEndsAt(at(2026, 3, 7))).toBe(at(2026, 3, 9));
    expect(at(2026, 3, 9) - at(2026, 3, 7)).toBe(47 * HOUR);
    expectRule(at(2026, 3, 7, 12));
  });

  it("a daylight saving change inside the rest: fall back (a 25-hour Sunday), where 'Take + 48 h' would land on Sunday", () => {
    // Los Angeles falls back on Sunday 2026-11-01 (02:00 → 01:00).
    const last = at(2026, 10, 31, 0, 30); // Saturday 00:30 PDT
    // 48 h later is Sunday 23:30 PST: flooring that to its midnight would say Sunday.
    expect(dateOf(last + 48 * HOUR)).toBe("2026-11-1");
    const back = restEndsAt(last);
    expect(back).toBe(at(2026, 11, 2)); // Monday 00:00 PST
    expect(new Date(back).getHours()).toBe(0);
    expect(back - last).toBe(48 * HOUR + 30 * 60_000);
    expectRule(last);
  });

  it("month and year rollovers", () => {
    expect(restEndsAt(at(2026, 12, 31, 23))).toBe(at(2027, 1, 2));
    expect(restEndsAt(at(2026, 12, 30, 8))).toBe(at(2027, 1, 1));
    expect(restEndsAt(at(2026, 1, 30, 8))).toBe(at(2026, 2, 1));
    expect(restEndsAt(at(2026, 2, 27, 8))).toBe(at(2026, 3, 1)); // 2026 is not a leap year
    expect(restEndsAt(at(2028, 2, 28, 8))).toBe(at(2028, 3, 1)); // 2028 is
  });

  it("a zone whose midnight does not exist: the day starts at its first instant", () => {
    // Santiago springs forward at 00:00 on Sunday 2026-09-06: that day starts at 01:00.
    process.env.TZ = "America/Santiago";
    const back = restEndsAt(at(2026, 9, 4, 15)); // Friday
    expect(dateOf(back)).toBe("2026-9-6");
    expect(new Date(back).getHours()).toBe(1);
    expect(dateOf(back - 1)).toBe("2026-9-5");
    expectRule(at(2026, 9, 4, 15));
  });

  for (const zone of ["America/Los_Angeles", "Europe/Berlin", "Australia/Lord_Howe", "America/Santiago", "Asia/Tokyo", "UTC"]) {
    it(`the rule holds every 37 minutes across both clock changes of 2026 (${zone})`, () => {
      process.env.TZ = zone;
      const spans = [
        [Date.UTC(2026, 1, 25), Date.UTC(2026, 3, 12)], // late Feb to mid Apr: the northern springs, the southern autumns
        [Date.UTC(2026, 7, 28), Date.UTC(2026, 10, 8)], // late Aug to early Nov: the southern springs, the northern autumns
        [Date.UTC(2026, 11, 28), Date.UTC(2027, 0, 4)], // the year's end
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

  it("a rest begun under the old rule (the last Take + 48 h, to the minute) is read by the new one", () => {
    // Nothing stores the end of a rest: it is worked out from the Takes, so an
    // Exercise parked before this build is read by the new rule. It comes back
    // at the midnight before the old minute.
    const last = at(2026, 11, 20, 16, 15); // Friday
    const p = stuckEndingAt(last);
    expect(parkedUntil(p, ALT.id, OPEN)).toBe(at(2026, 11, 22)); // Sunday 00:00, not Sunday 16:15
    expect(isParked(p, ALT.id, OPEN, at(2026, 11, 22) - 1)).toBe(true);
    expect(isParked(p, ALT.id, OPEN, at(2026, 11, 22, 10))).toBe(false);
  });

  it("the clock moved back: still resting, and the card names a date when its day is a week or more away", () => {
    const last = at(2026, 11, 21, 4, 49);
    const p = stuckEndingAt(last);
    const back = parkedUntil(p, ALT.id, OPEN)!;
    const wound = last - 10 * 24 * HOUR;
    expect(isParked(p, ALT.id, OPEN, wound)).toBe(true);
    expect(restDayLabel(back, wound, "en-US")).toContain("23");
    // Set back an hour: still resting, still the weekday alone.
    expect(isParked(p, ALT.id, OPEN, last - HOUR)).toBe(true);
    expect(restDayLabel(back, last - HOUR, "en-US")).toBe("Monday");
  });
});

describe("restDaysLeft: one count for the plan and the recap", () => {
  it("calendar days until it is back: two on the day of the park, one the day after, never under one", () => {
    const back = restEndsAt(at(2026, 11, 21, 4, 49)); // Monday
    expect(restDaysLeft(back, at(2026, 11, 21, 5))).toBe(2);
    expect(restDaysLeft(back, at(2026, 11, 21, 23, 59))).toBe(2);
    expect(restDaysLeft(back, at(2026, 11, 22, 0))).toBe(1);
    expect(restDaysLeft(back, at(2026, 11, 22, 23, 59))).toBe(1);
    expect(restDaysLeft(back, back + HOUR)).toBe(1);
  });

  it("a 25-hour day inside the rest does not add one", () => {
    const back = restEndsAt(at(2026, 10, 31, 0, 30));
    expect(restDaysLeft(back, at(2026, 10, 31, 0, 31))).toBe(2);
  });
});

describe("restDayLabel: the day alone, a date from a week away", () => {
  const now = at(2026, 11, 22, 10, 0); // Sunday 10:00
  const tomorrow = at(2026, 11, 23);
  const inThree = at(2026, 11, 25);
  const inEight = at(2026, 11, 30);

  it("the owner's example: parked Saturday after a 4:49 AM Take, the card says Monday", () => {
    const back = restEndsAt(at(2026, 11, 21, 4, 49));
    expect(restDayLabel(back, at(2026, 11, 21, 5), "en-US")).toBe("Monday");
  });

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
    expect(parkedUntil(p, ALT.id, OPEN)).toBe(at(2026, 11, 22));
    expect(isParked(p, ALT.id, OPEN, now)).toBe(false);
    expect(restDayLabel(at(2026, 11, 22), now, "en-US")).toContain("22");
  });
});
