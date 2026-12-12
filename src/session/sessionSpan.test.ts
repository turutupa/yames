import { describe, expect, it } from "vitest";
import {
  SESSION_CAP_MS,
  SESSION_GAP_MS,
  SESSION_LEAD_MS,
  SESSION_TAIL_MS,
  countedSessionMs,
  shownSessionMinutes,
} from "./sessionSpan";

const MIN = 60_000;
const T0 = 1_760_000_000_000;
const at = (m: number) => T0 + m * MIN;
const span = (from: number, to: number) => ({ start: at(from), end: at(to) });

describe("countedSessionMs: the one rule for a Session's time", () => {
  it("keeps w3-sizes' constants, by name and value", () => {
    expect([SESSION_GAP_MS, SESSION_LEAD_MS, SESSION_CAP_MS, SESSION_TAIL_MS]).toEqual([15 * MIN, 15 * MIN, 3 * 60 * MIN, 15 * MIN]);
  });

  it("counts nothing for a Session with no playing in it", () => {
    expect(countedSessionMs({ start: at(0), end: at(10), spans: [] })).toBe(0);
  });

  it("gaps up to 15 minutes count; a longer one does not", () => {
    // 0-2, gap 10, 12-14: all of 0-14.
    expect(countedSessionMs({ start: at(0), end: at(14), spans: [span(0, 2), span(12, 14)] })).toBe(14 * MIN);
    // 0-2, gap 20, 22-24: 4 minutes.
    expect(countedSessionMs({ start: at(0), end: at(24), spans: [span(0, 2), span(22, 24)] })).toBe(4 * MIN);
  });

  it("the lead-in counts up to 15 minutes, all or nothing", () => {
    expect(countedSessionMs({ start: at(0), end: at(7), spans: [span(5, 7)] })).toBe(7 * MIN);
    expect(countedSessionMs({ start: at(0), end: at(22), spans: [span(20, 22)] })).toBe(2 * MIN);
  });

  it("a timed finisher's tail to the recap counts", () => {
    // Takes 0-10, a jam finisher 11-16 (no row), the recap at 18.
    expect(countedSessionMs({ start: at(0), end: at(18), spans: [span(0, 10), span(11, 16)] })).toBe(18 * MIN);
  });

  it("a 40-minute idle before Exit is not counted", () => {
    expect(countedSessionMs({ start: at(0), end: at(50), spans: [span(0, 10)] })).toBe(10 * MIN);
  });

  it("caps at three hours, and never counts less than the playing itself", () => {
    expect(countedSessionMs({ start: at(0), end: at(300), spans: [span(0, 300)] })).toBe(SESSION_CAP_MS);
    // Overlaps count once; a floor passed in (Progress: its Takes' own length) holds.
    expect(countedSessionMs({ start: at(0), end: at(3), spans: [span(0, 3), span(1, 2)] })).toBe(3 * MIN);
    expect(countedSessionMs({ start: at(0), end: at(0), spans: [], ownMs: 2 * MIN })).toBe(2 * MIN);
  });

  it("a Session of a warm-up and two practice tries counts more than nothing", () => {
    // Warm-up (timed) 1-3, try 4-4.5, try 5-5.5, Exit at 6: none of it saved a row.
    const ms = countedSessionMs({ start: at(0), end: at(6), spans: [span(1, 3), span(4, 4.5), span(5, 5.5)] });
    expect(ms).toBe(6 * MIN);
    expect(shownSessionMinutes(ms)).toEqual({ minutes: 6, under: false });
  });
});

describe("shownSessionMinutes: rounded as Progress rounds", () => {
  it("Math.round, and <1 for a few seconds", () => {
    expect(shownSessionMinutes(89_000)).toEqual({ minutes: 1, under: false });
    expect(shownSessionMinutes(90_000)).toEqual({ minutes: 2, under: false });
    expect(shownSessionMinutes(20_000)).toEqual({ minutes: 0, under: true });
    expect(shownSessionMinutes(0)).toEqual({ minutes: 0, under: false });
  });
});
