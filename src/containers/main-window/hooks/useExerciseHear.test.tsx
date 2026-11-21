/**
 * "Hear it" (leg hear1): what the preview of an Exercise is held to, one test
 * per line of the brief's list. The engine is the mock below; the order of
 * the sends is the subject.
 */
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { act, renderHook } from "@testing-library/react";

const calls: string[] = [];
/** The preview's Stops made while a claim waited, outside `asHear`: each would deadlock on the real `ipc.ts`. */
const waited: string[] = [];
const ended: { jam: (() => void) | null } = { jam: null };
const slow: {
  load: null | (() => Promise<void>);
  play: null | (() => Promise<void>);
  clear: null | (() => Promise<void>);
} = { load: null, play: null, clear: null };

vi.mock("../../../ipc", async () => {
  // The real gate: `setPlaying(true)` tells it a Start is on its way, as `ipc.ts` does.
  const gate = await import("../../../soundGate");
  const hold = await import("../../../session/hearHold");
  /** What the real `ipc.ts` Stop would do: wait on a claim still waiting (H1). */
  const wouldWait = (name: string) => {
    if (hold.hearPending() !== null) waited.push(name);
  };
  return {
    setListenDemo: vi.fn((on: boolean, o: { tail?: boolean } = {}) => {
      calls.push(on ? "gate(on)" : `gate(off${o.tail === false ? ",now" : ""})`);
      return Promise.resolve();
    }),
    setPlaying: vi.fn((on: boolean) => {
      calls.push(`setPlaying(${on})`);
      if (!on) wouldWait("setPlaying(false)");
      if (on) gate.soundStarting();
      return on && slow.play ? slow.play() : Promise.resolve();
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
      wouldWait("clearSong");
      return slow.clear ? slow.clear() : Promise.resolve();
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

import { HEAR_BOUND_MS, HEAR_LET_GO_MS, HEAR_START_MS, useExerciseHear } from "./useExerciseHear";
import type { ExerciseHearInput } from "./useExerciseHear";
import { soundStarting } from "../../../soundGate";
import { buildListenDemo } from "../../../session/listenDemo";
import { __resetHearHoldForTests, hearClaim, hearHeld, noteSongLoad, whenHearFree } from "../../../session/hearHold";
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
  waited.length = 0;
  ended.jam = null;
  slow.load = null;
  slow.play = null;
  slow.clear = null;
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

/** With the clock faked: `ms` on, every promise behind it run. */
async function advance(ms: number) {
  await act(async () => {
    await vi.advanceTimersByTimeAsync(ms);
  });
}

async function fakeClock() {
  // Loaded before the clock is faked, so the press's dynamic import answers in microtasks.
  await import("../../../songs/import");
  vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout"] });
}

describe("useExerciseHear: another starter claims the engine (hear1b, M1)", () => {
  it("while its load is in flight: it lets go as a cut, and the claim answers only once the late load is cleared", async () => {
    let answer: () => void = () => {};
    slow.load = () => new Promise<void>((r) => (answer = r));
    const { hook, flush } = setup();
    act(() => hook.result.current.press("a", SOURCE));
    await flush();
    calls.length = 0;
    // What `ipc.ts` does before the Jam's table, a ramp's start, the click's Play.
    let claimed = false;
    const box: { claim: Promise<void> | null } = { claim: null };
    act(() => {
      box.claim = hearClaim();
    });
    expect(box.claim).not.toBeNull();
    void box.claim!.then(() => (claimed = true));
    // A cut: the claimant owns the transport, only the song goes.
    expect(calls).toEqual(["clearSong"]);
    await flush();
    expect(claimed).toBe(false);
    await act(async () => answer());
    await flush();
    expect(claimed).toBe(true);
    // The load that landed after the first clear went again, before the claimant's send.
    expect(calls.filter((c) => c === "clearSong")).toHaveLength(2);
    expect(calls).not.toContain("setPlaying(true)");
    expect(calls).not.toContain("setPlaying(false)");
    expect(hook.result.current.chipFor("a")).toBe("hear");
    // The second clear was made while the claim waited: as the preview's own, it did not wait on it (H1).
    expect(waited).toEqual([]);
  });

  it("while it plays: only its song goes, then the claimant sends", async () => {
    const { flush, playing } = setup();
    await playing();
    calls.length = 0;
    let claimed = false;
    act(() => {
      void hearClaim()!.then(() => (claimed = true));
    });
    await flush();
    expect(calls).toEqual(["clearSong", "gate(off,now)"]);
    expect(claimed).toBe(true);
  });

  it("with no preview out a claim is nothing: the send leaves at once", () => {
    setup();
    expect(hearClaim()).toBeNull();
    expect(calls).toEqual([]);
  });
});

describe("useExerciseHear: the hold always goes (hear1b, M2)", () => {
  it("a load that never answers: stopped by the deadline from the press, let go, and the chip works again", async () => {
    await fakeClock();
    slow.load = () => new Promise<void>(() => {});
    const { hook } = setup();
    act(() => hook.result.current.press("a", SOURCE));
    await advance(0);
    expect(calls).toContain("loadSong");
    calls.length = 0;
    await advance(HEAR_START_MS - 10);
    expect(calls).toEqual([]);
    await advance(10);
    expect(calls).toEqual(["setPlaying(false)", "clearSong"]);
    expect(hearHeld()).toBe(true);
    // Its load still unanswered at the stop: the let-go waits for it, HEAR_START_MS at most (hear1c, M1).
    await advance(HEAR_LET_GO_MS);
    expect(hearHeld()).toBe(true);
    await advance(HEAR_START_MS - HEAR_LET_GO_MS);
    expect(hearHeld()).toBe(false);
    expect(hook.result.current.chipFor("a")).toBe("hear");
    expect(hook.result.current.chipFor("b")).toBe("hear");
    // And a new press plays: the stuck send no longer blocks the hook's line.
    slow.load = null;
    calls.length = 0;
    act(() => hook.result.current.press("b", SOURCE));
    await advance(0);
    expect(calls).toContain("setPlaying(true)");
  });

  it("a Start that never answers: the same deadline", async () => {
    await fakeClock();
    slow.play = () => new Promise<void>(() => {});
    const { hook } = setup();
    act(() => hook.result.current.press("a", SOURCE));
    await advance(HEAR_START_MS + HEAR_LET_GO_MS);
    expect(hearHeld()).toBe(false);
    expect(hook.result.current.chipFor("a")).toBe("hear");
  });

  it("a stop whose clear never answers: a Session's prepare waits HEAR_LET_GO_MS at most, and no stray clear follows", async () => {
    await fakeClock();
    const { hook, set } = setup();
    act(() => hook.result.current.press("a", SOURCE));
    await advance(0);
    set({ isPlaying: true });
    let answer: () => void = () => {};
    slow.clear = () => new Promise<void>((r) => (answer = r));
    // Loaded before: a late answer would have cleared it again.
    let free = false;
    set({ view: "session" });
    void whenHearFree().then(() => (free = true));
    set({ isPlaying: false });
    await advance(HEAR_LET_GO_MS - 1);
    expect(free).toBe(false);
    await advance(1);
    expect(free).toBe(true);
    calls.length = 0;
    slow.clear = null;
    await act(async () => answer());
    await advance(0);
    expect(calls).not.toContain("clearSong");
  });

  it("a start whose IPC fails: it stops, lets go, and the chip is back", async () => {
    slow.play = () => Promise.reject(new Error("no stream"));
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
    const { hook, flush } = setup();
    act(() => hook.result.current.press("a", SOURCE));
    await flush();
    expect(calls).toContain("clearSong");
    expect(hearHeld()).toBe(false);
    expect(hook.result.current.chipFor("a")).toBe("hear");
    slow.play = null;
    slow.load = () => Promise.reject(new Error("bad song"));
    calls.length = 0;
    act(() => hook.result.current.press("a", SOURCE));
    await flush();
    expect(calls).not.toContain("setPlaying(true)");
    expect(calls).toContain("clearSong");
    expect(hearHeld()).toBe(false);
    warn.mockRestore();
  });

  it("a lost transport stop: no dead chip is left once the deadline passes (L4)", async () => {
    await fakeClock();
    const { hook, set } = setup();
    act(() => hook.result.current.press("a", SOURCE));
    await advance(0);
    set({ isPlaying: true });
    act(() => hook.result.current.press("a", SOURCE));
    await advance(0);
    // The engine never says it stopped: a "Hear it" that does nothing would sit here.
    expect(hook.result.current.chipFor("a")).toBe("hear");
    await advance(HEAR_LET_GO_MS);
    // The transport is someone's now: nothing offered while it sounds.
    expect(hook.result.current.chipFor("a")).toBeNull();
  });
});

describe("useExerciseHear: a load that answers late (hear1c, review M1)", () => {
  /** Pressed, its load slow; a Start from elsewhere claims the engine. Returns the load's answer. */
  async function claimedWhileLoading() {
    await fakeClock();
    let answer: () => void = () => {};
    slow.load = () => new Promise<void>((r) => (answer = r));
    const { hook } = setup();
    act(() => hook.result.current.press("a", SOURCE));
    await advance(0);
    expect(calls).toContain("loadSong");
    let claimed = false;
    act(() => {
      void hearClaim()!.then(() => (claimed = true));
    });
    calls.length = 0;
    return { hook, answer: () => answer(), claimed: () => claimed };
  }

  it("answering after HEAR_LET_GO_MS but within HEAR_START_MS: the claimant waits for it, and gets no preview song", async () => {
    const run = await claimedWhileLoading();
    await advance(HEAR_LET_GO_MS + 500);
    // Before hear1c the hold went here, and the load landed after the claimant's send.
    expect(run.claimed()).toBe(false);
    expect(hearHeld()).toBe(true);
    await act(async () => run.answer());
    await advance(0);
    expect(run.claimed()).toBe(true);
    expect(calls).toEqual(["clearSong", "gate(off,now)"]);
  });

  it("answering after HEAR_START_MS, nothing else loaded since: it clears itself", async () => {
    const run = await claimedWhileLoading();
    await advance(HEAR_START_MS);
    expect(run.claimed()).toBe(true);
    expect(hearHeld()).toBe(false);
    calls.length = 0;
    await act(async () => run.answer());
    await advance(0);
    expect(calls).toEqual(["clearSong"]);
    expect(waited).toEqual([]);
  });

  it("answering after HEAR_START_MS, another song asked for since: it leaves that song alone", async () => {
    const run = await claimedWhileLoading();
    await advance(HEAR_START_MS);
    expect(run.claimed()).toBe(true);
    // What `ipc.ts`'s `loadSong` does for a song not the preview's (a Session's prepare, Songs).
    noteSongLoad();
    calls.length = 0;
    await act(async () => run.answer());
    await advance(0);
    expect(calls).not.toContain("clearSong");
  });
});

describe("useExerciseHear: a claim after its Start was sent, before the engine reports it (hear1c, review L1)", () => {
  it("the transport goes too, so the claimant's toggle starts it; once reported, only the song goes", async () => {
    const { hook, flush, set } = setup();
    act(() => hook.result.current.press("a", SOURCE));
    await flush();
    expect(calls).toContain("setPlaying(true)");
    calls.length = 0;
    act(() => {
      void hearClaim();
    });
    expect(calls).toEqual(["setPlaying(false)", "clearSong"]);
    await flush();
    // Reported playing: a cut, as before.
    calls.length = 0;
    act(() => hook.result.current.press("b", SOURCE));
    await flush();
    set({ isPlaying: true });
    calls.length = 0;
    act(() => {
      void hearClaim();
    });
    expect(calls).toEqual(["clearSong"]);
  });
});

describe("useExerciseHear: only the player's press starts it (hear1b, the review's untested row)", () => {
  it("the press is made by the chip alone, and nothing under src/coach (no coach tool) can reach the hook", async () => {
    const { readdirSync, readFileSync, statSync } = await import("node:fs");
    const { dirname, join, relative } = await import("node:path");
    const { fileURLToPath } = await import("node:url");
    const src = join(dirname(fileURLToPath(import.meta.url)), "..", "..", "..");
    const files: string[] = [];
    const walk = (dir: string) => {
      for (const name of readdirSync(dir)) {
        const path = join(dir, name);
        if (statSync(path).isDirectory()) walk(path);
        else if (/\.(ts|tsx)$/.test(name) && !/\.test\.tsx?$/.test(name)) files.push(path);
      }
    };
    walk(src);
    const callers = (pattern: RegExp) =>
      files.filter((f) => pattern.test(readFileSync(f, "utf8"))).map((f) => relative(src, f).split("\\").join("/")).sort();
    expect(callers(/\bhear\.press\(/)).toEqual(["containers/coach/HearItChip.tsx"]);
    expect(callers(/\buseExerciseHear\(/)).toEqual(["containers/main-window/MainWindow.tsx", "containers/main-window/hooks/useExerciseHear.ts"]);
    expect(callers(/exerciseHear"|useExerciseHear"|HearItChip"|hearHold"/).filter((f) => f.startsWith("coach/"))).toEqual([]);
  });
});

describe("useExerciseHear: the review's small ones (hear1b)", () => {
  it("a Start from elsewhere the engine has not reported yet: a press is refused (L1)", async () => {
    const { hook, flush, set } = setup();
    act(() => soundStarting());
    act(() => hook.result.current.press("a", SOURCE));
    await flush();
    expect(calls).toEqual([]);
    expect(hearHeld()).toBe(false);
    // Reported (playing, then stopped): presses again.
    set({ isPlaying: true });
    set({ isPlaying: false });
    act(() => hook.result.current.press("a", SOURCE));
    await flush();
    expect(calls).toContain("loadSong");
  });

  it("a press while it is still letting go starts nothing (the phase guard, isolated)", async () => {
    const { hook, flush, playing, set } = setup();
    await playing();
    let answer: () => void = () => {};
    slow.clear = () => new Promise<void>((r) => (answer = r));
    act(() => hook.result.current.press("a", SOURCE));
    // The engine already says silent: only the phase keeps a second one out.
    set({ isPlaying: false });
    calls.length = 0;
    act(() => hook.result.current.press("a", SOURCE));
    await flush();
    expect(hook.result.current.chipFor("a")).not.toBe("stop");
    slow.clear = null;
    await act(async () => answer());
    await flush();
    // Not even once the stop's clear has answered.
    expect(calls).not.toContain("loadSong");
  });

  it("another key's press while it plays does nothing (L3)", async () => {
    const { hook, flush, playing } = setup();
    await playing();
    calls.length = 0;
    act(() => hook.result.current.press("b", SOURCE));
    await flush();
    expect(calls).toEqual([]);
    expect(hook.result.current.chipFor("a")).toBe("stop");
  });
});
