/**
 * "Hear it" (leg hear1): what the preview of an Exercise is held to, one test
 * per line of the brief's list. The engine is the mock below; the order of
 * the sends is the subject.
 */
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { act, renderHook } from "@testing-library/react";

const calls: string[] = [];
const ended: { jam: (() => void) | null } = { jam: null };
const slow: { load: null | (() => Promise<void>) } = { load: null };

vi.mock("../../../ipc", async () => {
  // The real gate: `setPlaying(true)` tells it a Start is on its way, as `ipc.ts` does.
  const gate = await import("../../../soundGate");
  return {
    setListenDemo: vi.fn((on: boolean, o: { tail?: boolean } = {}) => {
      calls.push(on ? "gate(on)" : `gate(off${o.tail === false ? ",now" : ""})`);
      return Promise.resolve();
    }),
    setPlaying: vi.fn((on: boolean) => {
      calls.push(`setPlaying(${on})`);
      if (on) gate.soundStarting();
      return Promise.resolve();
    }),
    loadSong: vi.fn(() => {
      calls.push("loadSong");
      return slow.load ? slow.load() : Promise.resolve();
    }),
    setSongMix: vi.fn(() => {
      calls.push("setSongMix");
      return Promise.resolve();
    }),
    clearSong: vi.fn(() => {
      calls.push("clearSong");
      return Promise.resolve();
    }),
    clearScoreSchedule: vi.fn(() => {
      calls.push("clearScoreSchedule");
      return Promise.resolve();
    }),
    storeSave: vi.fn(() => {
      calls.push("storeSave");
      return Promise.resolve();
    }),
    storeLoad: vi.fn(() => {
      calls.push("storeLoad");
      return Promise.resolve(null);
    }),
    onJamEnded: vi.fn((cb: () => void) => {
      ended.jam = cb;
      return Promise.resolve(() => {
        if (ended.jam === cb) ended.jam = null;
      });
    }),
  };
});

import { HEAR_BOUND_MS, useExerciseHear } from "./useExerciseHear";
import type { ExerciseHearInput } from "./useExerciseHear";
import { soundStarting } from "../../../soundGate";
import { buildListenDemo } from "../../../session/listenDemo";
import { __resetHearHoldForTests, hearHeld, whenHearFree } from "../../../session/hearHold";
import { ALT } from "../../../session/testKit";

const EXERCISE = ALT.steps[0].exercises[0];
const SOURCE = () => ({ exercise: EXERCISE, bpm: 60 });
const LENGTH_MS = buildListenDemo({ pathId: "my-exercises", exercise: EXERCISE, bpm: 60 }).lengthMs;

/** Every send the preview may make. Anything else (a store, an input, a schedule, a recording) fails the test. */
const ALLOWED = new Set(["gate(on)", "gate(off)", "gate(off,now)", "loadSong", "setSongMix", "setPlaying(true)", "setPlaying(false)", "clearSong"]);

function setup(over: Partial<ExerciseHearInput> = {}) {
  const base: ExerciseHearInput = {
    isPlaying: false,
    view: "paths",
    sessionActive: false,
    jamTakeRunning: false,
    instrument: "electric-guitar",
    ...over,
  };
  const hook = renderHook((p: ExerciseHearInput) => useExerciseHear(p), { initialProps: base });
  let props = base;
  const set = (change: Partial<ExerciseHearInput>) => {
    props = { ...props, ...change };
    hook.rerender(props);
  };
  const flush = async () => {
    for (let i = 0; i < 8; i += 1) {
      await act(async () => {
        await new Promise((r) => setTimeout(r, 0));
      });
    }
  };
  /** Pressed and playing, as the engine reports it. */
  const playing = async () => {
    act(() => hook.result.current.press("a", SOURCE));
    await flush();
    set({ isPlaying: true });
  };
  return { hook, set, flush, playing };
}

// The press imports the song builder; loaded once here so a test's few ticks are enough.
beforeAll(async () => {
  await import("../../../songs/import");
});

beforeEach(() => {
  calls.length = 0;
  ended.jam = null;
  slow.load = null;
  __resetHearHoldForTests();
});

afterEach(() => {
  vi.useRealTimers();
});

describe("useExerciseHear: offered", () => {
  it("on Today, Paths and Progress with nothing sounding", () => {
    for (const view of ["today", "paths", "progress"]) {
      const { hook } = setup({ view });
      expect(hook.result.current.chipFor("a")).toBe("hear");
      hook.unmount();
    }
  });

  it("nowhere that holds a song, a band, a Take or a tool", () => {
    for (const view of ["beat", "drill", "setlist", "jam", "songs", "session", "tools", "settings"]) {
      const { hook } = setup({ view });
      expect(hook.result.current.chipFor("a")).toBeNull();
      hook.unmount();
    }
  });

  it("not while the click (or anything) sounds, a Session is open, or a jam take is written", () => {
    expect(setup({ isPlaying: true }).hook.result.current.chipFor("a")).toBeNull();
    expect(setup({ sessionActive: true }).hook.result.current.chipFor("a")).toBeNull();
    expect(setup({ jamTakeRunning: true }).hook.result.current.chipFor("a")).toBeNull();
  });

  it("cannot start during a Take: a press where it is not offered sends nothing", async () => {
    const { hook, flush } = setup({ sessionActive: true });
    act(() => hook.result.current.press("a", SOURCE));
    await flush();
    expect(calls).toEqual([]);
    expect(hearHeld()).toBe(false);
  });
});

describe("useExerciseHear: a press", () => {
  it("plays the pass once through the song path, the input's gate up first; nothing stored, scheduled or recorded", async () => {
    const { hook, flush } = setup();
    act(() => hook.result.current.press("a", SOURCE));
    expect(hook.result.current.chipFor("a")).toBe("stop");
    await flush();
    expect(calls).toEqual(["gate(on)", "loadSong", "setSongMix", "setPlaying(true)", "gate(on)"]);
    for (const c of calls) expect(ALLOWED.has(c)).toBe(true);
  });

  it("while it plays every other chip is absent, and a second press never stacks a second playback", async () => {
    const { hook, flush, playing } = setup();
    await playing();
    expect(hook.result.current.chipFor("a")).toBe("stop");
    expect(hook.result.current.chipFor("b")).toBeNull();
    act(() => hook.result.current.press("b", SOURCE));
    await flush();
    expect(calls.filter((c) => c === "loadSong")).toHaveLength(1);
    expect(calls.filter((c) => c === "setPlaying(true)")).toHaveLength(1);
  });

  it("a press while it is still loading stops it: no Start is sent", async () => {
    let answer: () => void = () => {};
    slow.load = () => new Promise<void>((r) => (answer = r));
    const { hook, flush } = setup();
    act(() => hook.result.current.press("a", SOURCE));
    await flush();
    act(() => hook.result.current.press("a", SOURCE));
    await act(async () => answer());
    await flush();
    expect(calls).not.toContain("setPlaying(true)");
    // The load that answered after the stop's clear is cleared again.
    expect(calls.filter((c) => c === "clearSong")).toHaveLength(2);
    expect(hook.result.current.chipFor("a")).toBe("hear");
  });
});

describe("useExerciseHear: it ends", () => {
  it("one press stops it: the transport and the song go back to back, then the gate", async () => {
    const { hook, flush, set, playing } = setup();
    await playing();
    calls.length = 0;
    act(() => hook.result.current.press("a", SOURCE));
    // Sent in the press itself, not behind a reply.
    expect(calls).toEqual(["setPlaying(false)", "clearSong"]);
    await flush();
    expect(calls).toEqual(["setPlaying(false)", "clearSong", "gate(off)"]);
    expect(hook.result.current.chipFor("a")).toBe("hear");
    set({ isPlaying: false });
    expect(hook.result.current.chipFor("a")).toBe("hear");
    expect(hook.result.current.chipFor("b")).toBe("hear");
  });

  it("by itself: the song's end", async () => {
    const { flush, playing } = setup();
    await playing();
    calls.length = 0;
    act(() => ended.jam?.());
    await flush();
    expect(calls).toContain("clearSong");
  });

  it("by itself: the transport stopped from elsewhere (the floating button, the song's last bar)", async () => {
    const { set, flush, playing, hook } = setup();
    await playing();
    calls.length = 0;
    set({ isPlaying: false });
    await flush();
    expect(calls).toContain("clearSong");
    expect(hook.result.current.chipFor("a")).toBe("hear");
  });

  it("by itself: a bound of its own length if the engine never says", async () => {
    // Loaded before the clock is faked, so the press's dynamic import answers in microtasks.
    await import("../../../songs/import");
    vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout"] });
    const { hook } = setup();
    act(() => hook.result.current.press("a", SOURCE));
    for (let i = 0; i < 10; i += 1) await act(async () => vi.advanceTimersByTimeAsync(0));
    calls.length = 0;
    await act(async () => vi.advanceTimersByTimeAsync(LENGTH_MS + HEAR_BOUND_MS - 10));
    expect(calls).toEqual([]);
    await act(async () => vi.advanceTimersByTimeAsync(20));
    expect(calls).toContain("clearSong");
  });

  it("leaving the screen stops it, and so do a Session opening and a jam take starting", async () => {
    for (const change of [{ view: "jam" }, { view: "settings" }, { view: "session" }, { sessionActive: true }, { jamTakeRunning: true }]) {
      calls.length = 0;
      const { set, flush, playing, hook } = setup();
      await playing();
      calls.length = 0;
      set(change);
      expect(calls.slice(0, 2)).toEqual(["setPlaying(false)", "clearSong"]);
      await flush();
      hook.unmount();
    }
  });

  it("the chip leaving the screen stops it; another key's leaving does not", async () => {
    const { hook, flush, playing } = setup();
    await playing();
    calls.length = 0;
    act(() => hook.result.current.leave("b"));
    expect(calls).toEqual([]);
    act(() => hook.result.current.leave("a"));
    await flush();
    expect(calls).toContain("clearSong");
  });

  it("unmounting stops it", async () => {
    const { hook, playing } = setup();
    await playing();
    calls.length = 0;
    hook.unmount();
    expect(calls).toEqual(["setPlaying(false)", "clearSong"]);
  });

  it("a Start from elsewhere is not stopped: only the preview's song goes, the input at once", async () => {
    const { flush, playing } = setup();
    await playing();
    calls.length = 0;
    act(() => soundStarting());
    await flush();
    expect(calls).toEqual(["clearSong", "gate(off,now)"]);
  });
});

describe("useExerciseHear: the hold", () => {
  it("the next screen's load waits until the preview's clear has answered", async () => {
    const { hook, flush, playing } = setup();
    await playing();
    expect(hearHeld()).toBe(true);
    let free = false;
    void whenHearFree().then(() => (free = true));
    act(() => hook.result.current.press("a", SOURCE));
    expect(free).toBe(false);
    await flush();
    expect(free).toBe(true);
    expect(hearHeld()).toBe(false);
  });
});
