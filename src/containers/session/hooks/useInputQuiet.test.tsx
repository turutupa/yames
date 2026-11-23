import { describe, expect, it, vi, afterEach } from "vitest";
import { act, renderHook } from "@testing-library/react";
import { inputQuiet, useInputQuiet } from "./useInputQuiet";

/**
 * Finding 18 (end-to-end runs, 2026-11-22): the Session bar said "No signal"
 * on the result of a Take that had just heard 36 of 36 notes, and on the
 * ready screen after Move on. The owner's rule: an input that has heard the
 * player in this Session and is simply quiet is not "No signal"; that is kept
 * for an input that has heard nothing since it was turned on.
 */

afterEach(() => {
  vi.useRealTimers();
});

const ON = "on|";

describe("inputQuiet", () => {
  it("is quiet when nothing was heard since the input came on", () => {
    expect(inputQuiet(false, false)).toBe(true);
  });
  it("is not quiet while the level is up", () => {
    expect(inputQuiet(true, false)).toBe(false);
  });
  it("is not quiet once the input has heard the player, however long the silence", () => {
    expect(inputQuiet(false, true)).toBe(false);
  });
});

describe("useInputQuiet", () => {
  it("right after a heard Take, and long after it in silence (the result, then the ready screen after Move on), the chip does not say No signal", () => {
    vi.useFakeTimers();
    vi.setSystemTime(100_000);
    // The e2e run's case: no level reaches the chip during the Take, the result
    // comes a minute after the last note, the player then reads in silence.
    const { result, rerender } = renderHook(({ s, n }) => useInputQuiet(s, n, ON), {
      initialProps: { s: false, n: 0 },
    });
    expect(result.current).toBe(true);
    vi.setSystemTime(160_000);
    rerender({ s: false, n: 1 });
    expect(result.current).toBe(false);
    vi.setSystemTime(400_000);
    rerender({ s: false, n: 1 });
    expect(result.current).toBe(false);
  });

  it("a level heard, then silence: Listening, not No signal", () => {
    vi.useFakeTimers();
    vi.setSystemTime(0);
    const { result, rerender } = renderHook(({ s }) => useInputQuiet(s, 0, ON), { initialProps: { s: true } });
    expect(result.current).toBe(false);
    vi.setSystemTime(120_000);
    rerender({ s: false });
    expect(result.current).toBe(false);
  });

  it("a Take already heard in this Session counts when the chip mounts", () => {
    const { result } = renderHook(() => useInputQuiet(false, 2, ON));
    expect(result.current).toBe(false);
  });

  it("an input moved to another device has heard nothing yet: No signal until it hears", () => {
    const { result, rerender } = renderHook(({ s, n, k }) => useInputQuiet(s, n, k), {
      initialProps: { s: true, n: 1, k: "on|Interface A" },
    });
    rerender({ s: false, n: 1, k: "on|Interface A" });
    expect(result.current).toBe(false);
    rerender({ s: false, n: 1, k: "on|Interface B" });
    expect(result.current).toBe(true);
    // The Takes heard before the move do not count for the new device; a new one does.
    rerender({ s: false, n: 2, k: "on|Interface B" });
    expect(result.current).toBe(false);
  });

  it("heard, then the device unplugged: No signal (review of e2fg, MEDIUM 1); plugged back in, No signal until it hears again", () => {
    const { result, rerender } = renderHook(({ s, n, p }) => useInputQuiet(s, n, "on|Interface A|0", p), {
      initialProps: { s: false, n: 1, p: true },
    });
    expect(result.current).toBe(false);
    rerender({ s: false, n: 1, p: false });
    expect(result.current).toBe(true);
    // Back in the list: the input has heard nothing since.
    rerender({ s: false, n: 1, p: true });
    expect(result.current).toBe(true);
    rerender({ s: true, n: 1, p: true });
    rerender({ s: false, n: 1, p: true });
    expect(result.current).toBe(false);
  });

  it("unplugged while sounding: No signal, though the stale level stays up (e2fg review 2, MEDIUM 1)", () => {
    const { result, rerender } = renderHook(({ s, p }) => useInputQuiet(s, 1, "on|Interface A|0", p), {
      initialProps: { s: true, p: true },
    });
    expect(result.current).toBe(false);
    rerender({ s: true, p: false });
    expect(result.current).toBe(true);
    expect(inputQuiet(true, true, false)).toBe(true);
  });

  it("the device list refreshing while the device stays listed changes nothing", () => {
    const { result, rerender } = renderHook(({ s, p }) => useInputQuiet(s, 1, "on|Interface A|0", p), {
      initialProps: { s: false, p: true },
    });
    rerender({ s: false, p: true });
    rerender({ s: false, p: true });
    expect(result.current).toBe(false);
  });

  it("a channel change on the same device starts over (review of e2fg, LOW 3)", () => {
    const { result, rerender } = renderHook(({ s, k }) => useInputQuiet(s, 1, k), {
      initialProps: { s: false, k: "on|Interface A|0" },
    });
    expect(result.current).toBe(false);
    rerender({ s: false, k: "on|Interface A|1" });
    expect(result.current).toBe(true);
  });

  it("an input turned off and on again starts over", () => {
    const { result, rerender } = renderHook(({ s, k }) => useInputQuiet(s, 0, k), { initialProps: { s: true, k: ON } });
    rerender({ s: false, k: "off|" });
    rerender({ s: false, k: ON });
    expect(result.current).toBe(true);
    rerender({ s: true, k: ON });
    rerender({ s: false, k: ON });
    expect(result.current).toBe(false);
  });

  it("arms no timer: nothing renders by itself, during a Take or after", () => {
    vi.useFakeTimers();
    const { rerender } = renderHook(({ s }) => useInputQuiet(s, 0, ON), { initialProps: { s: true } });
    rerender({ s: false });
    expect(vi.getTimerCount()).toBe(0);
    act(() => {
      vi.advanceTimersByTime(60_000);
    });
    expect(vi.getTimerCount()).toBe(0);
  });
});
