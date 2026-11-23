import { describe, expect, it, vi, afterEach } from "vitest";
import { act, renderHook } from "@testing-library/react";
import { QUIET_WINDOW_MS, inputQuiet, useInputQuiet } from "./useInputQuiet";

/**
 * Finding 18 (end-to-end run, 2026-11-22): the Session bar said "No signal"
 * on the result of a Take that had just heard 36 of 36 notes. The chip reads
 * as quiet only once the input has been quiet for its window since it last
 * heard anything.
 */

afterEach(() => {
  vi.useRealTimers();
});

describe("inputQuiet", () => {
  it("is quiet at once when nothing was ever heard", () => {
    expect(inputQuiet(false, null, 0)).toBe(true);
  });
  it("is not quiet while the level is up", () => {
    expect(inputQuiet(true, null, 0)).toBe(false);
  });
  it("waits its window after the last thing heard", () => {
    expect(inputQuiet(false, 1_000, 1_000 + QUIET_WINDOW_MS - 1)).toBe(false);
    expect(inputQuiet(false, 1_000, 1_000 + QUIET_WINDOW_MS)).toBe(true);
  });
});

describe("useInputQuiet", () => {
  it("right after a heard Take, the chip does not say No signal; it does once the window has passed in silence", () => {
    vi.useFakeTimers();
    vi.setSystemTime(100_000);
    // The Take runs: no level reaches the chip (the e2e run's case), then the
    // result arrives with one heard Take.
    const { result, rerender } = renderHook(({ s, n, r }) => useInputQuiet(s, n, r), {
      initialProps: { s: false, n: 0, r: true },
    });
    expect(result.current).toBe(true);
    rerender({ s: false, n: 1, r: false });
    expect(result.current).toBe(false);
    act(() => {
      vi.advanceTimersByTime(QUIET_WINDOW_MS - 1);
    });
    expect(result.current).toBe(false);
    act(() => {
      vi.advanceTimersByTime(1);
    });
    expect(result.current).toBe(true);
  });

  it("a level that drops after playing waits the window too", () => {
    vi.useFakeTimers();
    vi.setSystemTime(0);
    const { result, rerender } = renderHook(({ s }) => useInputQuiet(s, 0, false), { initialProps: { s: true } });
    expect(result.current).toBe(false);
    rerender({ s: false });
    expect(result.current).toBe(false);
    act(() => {
      vi.advanceTimersByTime(QUIET_WINDOW_MS);
    });
    expect(result.current).toBe(true);
  });

  it("arms no timer while a Take runs", () => {
    vi.useFakeTimers();
    vi.setSystemTime(0);
    const { result, rerender } = renderHook(({ s, r }) => useInputQuiet(s, 0, r), { initialProps: { s: true, r: true } });
    rerender({ s: false, r: true });
    expect(vi.getTimerCount()).toBe(0);
    act(() => {
      vi.advanceTimersByTime(QUIET_WINDOW_MS * 2);
    });
    // No render happened, so the chip still shows what it showed.
    expect(result.current).toBe(false);
    // The render that ends the Take works it out again.
    rerender({ s: false, r: false });
    expect(result.current).toBe(true);
  });
});
