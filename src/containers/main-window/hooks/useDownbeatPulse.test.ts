/**
 * `useDownbeatPulse` (pol3b): nothing it starts outlives the component. A
 * pulse's 180 ms timer, a tap's frame and its 300 ms timer left running fired
 * after a test's window was gone, an unhandled error after the suite's
 * teardown ("window is not defined").
 */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { act, renderHook } from "@testing-library/react";
import { useDownbeatPulse } from "./useDownbeatPulse";
import type { UseDownbeatPulseArgs } from "./useDownbeatPulse";
import type { BeatEvent } from "../../../types";

const DOWNBEAT = { isDownbeat: true } as unknown as BeatEvent;

describe("useDownbeatPulse leaves nothing running once unmounted", () => {
  beforeEach(() => {
    vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout", "requestAnimationFrame", "cancelAnimationFrame"] });
  });
  afterEach(() => {
    vi.useRealTimers();
  });

  it("a downbeat's pulse, a tap's frame and the tap's reset: all gone at unmount", () => {
    const args: UseDownbeatPulseArgs = { buttonFlash: true, isPlaying: true, currentBeat: DOWNBEAT, onBpmDetected: vi.fn() };
    const { result, unmount } = renderHook((p: UseDownbeatPulseArgs) => useDownbeatPulse(p), { initialProps: args });
    expect(result.current.isPulsing).toBe(true);
    act(() => {
      result.current.handleTap();
    });
    // The pulse's timer, the tap tempo's 2 s reset and the tap's frame.
    expect(vi.getTimerCount()).toBe(3);
    unmount();
    expect(vi.getTimerCount()).toBe(0);
  });

  it("while mounted it still pulses and settles as before", () => {
    const args: UseDownbeatPulseArgs = { buttonFlash: true, isPlaying: true, currentBeat: DOWNBEAT, onBpmDetected: vi.fn() };
    const { result, unmount } = renderHook((p: UseDownbeatPulseArgs) => useDownbeatPulse(p), { initialProps: args });
    act(() => {
      result.current.handleTap();
    });
    act(() => {
      vi.advanceTimersByTime(20);
    });
    expect(result.current.tapPulse).toBe(true);
    act(() => {
      vi.advanceTimersByTime(400);
    });
    expect(result.current.isPulsing).toBe(false);
    expect(result.current.tapPulse).toBe(false);
    unmount();
  });
});
