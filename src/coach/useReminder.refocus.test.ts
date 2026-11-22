/**
 * The window coming back reads the practice again, once per pair of
 * `visibilitychange` + `focus`. The pair is told apart on the monotonic clock,
 * so a wall clock stepped back (an NTP correction) does not hold every later
 * refocus until it catches up (pol3c, review pol3a L5).
 */
import { act, renderHook } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const reads = vi.fn(async (_since: number) => [] as number[]);
vi.mock("../ipc", () => ({
  getSessionHistory: vi.fn(async () => []),
  listAttemptTimesSince: (since: number) => reads(since),
  listPathTakes: vi.fn(async () => []),
}));

import { setCoachClickPlaying, setCoachSessionBusy } from "../hooks/coachLoadGate";
import type { CoachReminder } from "./store";
import { useReminderPractised } from "./useReminder";

const REMINDER: CoachReminder = { on: true, time: "18:00", days: [0, 1, 2, 3, 4, 5, 6], since: null };
const TAKES: Array<{ startedAt: number }> = [];

beforeEach(() => {
  reads.mockClear();
  setCoachClickPlaying(false);
  setCoachSessionBusy(false);
});
afterEach(() => {
  vi.restoreAllMocks();
});

const flush = () => act(async () => {
  await new Promise((r) => setTimeout(r, 0));
});

describe("useReminderPractised: the window coming back", () => {
  it("a wall clock stepped back an hour does not hold the next refocus's read", async () => {
    let mono = 10_000;
    let wall = Date.UTC(2026, 10, 21, 12);
    vi.spyOn(performance, "now").mockImplementation(() => mono);
    vi.spyOn(Date, "now").mockImplementation(() => wall);
    const hook = renderHook(() => useReminderPractised(REMINDER, { takes: TAKES }));
    await flush();
    expect(reads).toHaveBeenCalledTimes(1);

    // Brought forward: visibilitychange and focus together are one read.
    await act(async () => {
      document.dispatchEvent(new Event("visibilitychange"));
      window.dispatchEvent(new Event("focus"));
    });
    await flush();
    expect(reads).toHaveBeenCalledTimes(2);

    // The wall clock steps back an hour; two seconds pass on the monotonic one.
    wall -= 3_600_000;
    mono += 2_000;
    await act(async () => {
      window.dispatchEvent(new Event("focus"));
    });
    await flush();
    expect(reads).toHaveBeenCalledTimes(3);
    hook.unmount();
  });
});
