/**
 * Listen on Songs (finding 21), row by row: the tools' switch, for the input
 * the Songs review listens on. Off by default, on by the player's press only,
 * ended by their press, by leaving Songs or by ten idle minutes.
 */
import { act, renderHook } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { LISTEN_IDLE_MS } from "../main-window/hooks/useToolListen";
import { useSongsListen, type SongsListenInput } from "./useSongsListen";

type Props = Omit<SongsListenInput, "setListening">;

function setup(initial: Partial<Props> = {}) {
  const setListening = vi.fn(async (_on: boolean) => {});
  let props: Props = { view: "songs", isPlaying: false, listening: false, ...initial };
  const hook = renderHook((p: Props) => useSongsListen({ ...p, setListening }), { initialProps: props });
  const rerender = (patch: Partial<Props> = {}) => {
    props = { ...props, ...patch };
    hook.rerender(props);
  };
  /** The player's press, then the input coming up as `useEvaluation` reports it. */
  const pressOn = () => {
    act(() => hook.result.current.toggle());
    rerender({ listening: true });
  };
  return { setListening, hook, rerender, pressOn };
}

beforeEach(() => {
  vi.useFakeTimers();
});
afterEach(() => {
  vi.useRealTimers();
});

describe("useSongsListen", () => {
  it("is off by default and turns nothing on by itself: not on mount, not on Play", () => {
    const { setListening, hook, rerender } = setup();
    expect(hook.result.current.on).toBe(false);
    rerender({ isPlaying: true });
    rerender({ isPlaying: false });
    act(() => vi.advanceTimersByTime(LISTEN_IDLE_MS * 2));
    expect(setListening).not.toHaveBeenCalled();
    expect(hook.result.current.on).toBe(false);
  });

  it("the player's press turns the input on, and the same press turns it off", () => {
    const { setListening, hook, rerender, pressOn } = setup();
    pressOn();
    expect(setListening).toHaveBeenLastCalledWith(true);
    expect(hook.result.current.on).toBe(true);
    act(() => hook.result.current.toggle());
    expect(setListening).toHaveBeenLastCalledWith(false);
    rerender({ listening: false });
    expect(hook.result.current.on).toBe(false);
  });

  it("reads on while the input starts (the transport then says Input off), not off", () => {
    const { hook } = setup();
    act(() => hook.result.current.toggle());
    expect(hook.result.current.on).toBe(true);
  });

  it("Settings over Songs keeps it; leaving Songs for anywhere else ends it", () => {
    for (const away of ["today", "paths", "progress", "beat", "jam", "tools"]) {
      const { setListening, hook, rerender, pressOn } = setup();
      pressOn();
      rerender({ view: "settings" });
      expect(hook.result.current.on, `${away}: Settings`).toBe(true);
      rerender({ view: "songs" });
      setListening.mockClear();
      rerender({ view: away });
      expect(setListening, away).toHaveBeenCalledWith(false);
      expect(hook.result.current.on, away).toBe(false);
    }
  });

  it("a Path Session is leaving Songs too: the input this switch opened goes off, the Session asks for its own", () => {
    // Review of songlisten, finding 1: carried into an ungraded Session, the
    // microphone would listen to a Session the player chose not to have graded.
    const { setListening, hook, rerender, pressOn } = setup();
    pressOn();
    setListening.mockClear();
    rerender({ view: "session" });
    expect(setListening).toHaveBeenCalledWith(false);
    expect(setListening).not.toHaveBeenCalledWith(true);
    rerender({ listening: false });
    expect(hook.result.current.on).toBe(false);
  });

  it("ten idle minutes end it; a pass that plays keeps it", () => {
    const { setListening, hook, rerender, pressOn } = setup();
    pressOn();
    rerender({ isPlaying: true });
    act(() => vi.advanceTimersByTime(LISTEN_IDLE_MS + 1));
    expect(setListening).toHaveBeenCalledTimes(1);
    rerender({ isPlaying: false });
    act(() => vi.advanceTimersByTime(LISTEN_IDLE_MS - 1));
    expect(hook.result.current.on).toBe(true);
    act(() => vi.advanceTimersByTime(2));
    expect(setListening).toHaveBeenLastCalledWith(false);
    rerender({ listening: false });
    expect(hook.result.current.on).toBe(false);
  });

  it("the input going off some other way turns the switch off with it", () => {
    const { setListening, hook, rerender, pressOn } = setup();
    pressOn();
    rerender({ listening: false });
    expect(hook.result.current.on).toBe(false);
    // And leaving afterwards turns off nothing it no longer owns.
    setListening.mockClear();
    rerender({ view: "today" });
    expect(setListening).not.toHaveBeenCalled();
  });

  it("an input already on for someone else reads on; a press turns it off; leaving does not", () => {
    const { setListening, hook, rerender } = setup({ listening: true });
    expect(hook.result.current.on).toBe(true);
    rerender({ view: "today" });
    expect(setListening).not.toHaveBeenCalled();
    rerender({ view: "songs" });
    act(() => hook.result.current.toggle());
    expect(setListening).toHaveBeenCalledWith(false);
    expect(setListening).not.toHaveBeenCalledWith(true);
  });

  it("off the Songs screen the switch reads off, whatever the input does", () => {
    const { hook } = setup({ view: "beat", listening: true });
    expect(hook.result.current.on).toBe(false);
  });
});
