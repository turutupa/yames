/**
 * w3-attempt, the effects half: a Take the player stops is a practice try
 * (nothing scored, saved or counted), Restart is one press, K stops a Take,
 * a Take the engine plays to its end is graded and saved as before, and a
 * tempo set with the stepper is where the Exercise starts next time.
 */
import { beforeEach, describe, expect, it, vi } from "vitest";
import { act, renderHook, waitFor } from "@testing-library/react";
import { DEFAULT_TEST_STATE, mockInvoke, mockListen, setInvokeResponse } from "../../../test/mocks";
import { useSessionRun } from "./useSessionRun";
import type { SessionRunInput } from "./useSessionRun";
import type { MainView } from "../../main-window/MainHeader";
import { CHOSEN_TEMPOS_KEY } from "../../../session/chosenTempo";

// happy-dom here gives no localStorage: a small one of our own (as `recordingSession.test.ts`).
const backing = new Map<string, string>();
const fake: Storage = {
  get length() {
    return backing.size;
  },
  key: (i) => [...backing.keys()][i] ?? null,
  getItem: (k) => backing.get(k) ?? null,
  setItem: (k, v) => void backing.set(k, String(v)),
  removeItem: (k) => void backing.delete(k),
  clear: () => backing.clear(),
};
Object.defineProperty(window, "localStorage", { value: fake, configurable: true });

function mount() {
  setInvokeResponse("list_path_states", []);
  setInvokeResponse("list_path_takes", []);
  setInvokeResponse("list_exercise_ceilings", []);
  setInvokeResponse("plugin:store|get", () => [null, false]);
  let props = { view: "session" as MainView, isPlaying: false };
  const base = (): SessionRunInput => ({
    view: props.view,
    setView: vi.fn(),
    isPlaying: props.isPlaying,
    beat: null,
    state: DEFAULT_TEST_STATE,
    coach: { active: false, startSession: async () => {}, endSession: async () => {} },
    listening: true,
    startInput: vi.fn(async () => ({ device: "Scarlett 2i2 USB", fellBack: false })),
    stopInput: async () => {},
    jams: [],
  });
  /** Every phase a render of the hook showed, in order. */
  const seen: string[] = [];
  const hook = renderHook(
    (p: SessionRunInput) => {
      const r = useSessionRun(p);
      if (seen[seen.length - 1] !== r.run.phase) seen.push(r.run.phase);
      return r;
    },
    { initialProps: base() },
  );
  return {
    ...hook,
    seen,
    set(next: Partial<typeof props>) {
      props = { ...props, ...next };
      hook.rerender(base());
    },
  };
}
type H = ReturnType<typeof mount>;

const calls = (cmd: string) => mockInvoke.mock.calls.filter(([c]) => c === cmd);
const playing = (on: boolean) =>
  mockInvoke.mock.calls.filter(([c, a]) => c === "set_playing" && (a as { playing: boolean }).playing === on);

async function playOne(h: H) {
  await waitFor(() => expect(h.result.current.paths.length).toBeGreaterThan(0), { timeout: 15000 });
  const path = h.result.current.paths.find((p) => p.id === "alternate-picking")!;
  const step = path.steps[0];
  act(() => h.result.current.actions.playExercise(path, step, step.exercises[0]));
  h.set({});
  await waitFor(() => expect(h.result.current.run.phase).toBe("ready"));
  await waitFor(() => expect(h.result.current.prepared).toBe(true), { timeout: 4000 });
}

/** Start the Take on screen and let the engine say it plays. */
async function startTake(h: H) {
  const before = playing(true).length;
  act(() => h.result.current.actions.go());
  await waitFor(() => expect(playing(true).length).toBe(before + 1));
  h.set({ isPlaying: true });
  expect(h.result.current.run.phase).toBe("playing");
}

/** The player's stop reaches the engine, and the engine says it stopped. */
async function engineStops(h: H, stopsBefore: number) {
  await waitFor(() => expect(playing(false).length).toBeGreaterThan(stopsBefore));
  h.set({ isPlaying: false });
}

describe("useSessionRun: a Take counts when it is played to the end", () => {
  beforeEach(() => {
    mockInvoke.mockClear();
    localStorage.clear();
  });

  it("Stop mid-Take: back to the ready screen, nothing scored or saved, the Take loaded again", async () => {
    const h = mount();
    await playOne(h);
    await startTake(h);
    const stops = playing(false).length;
    act(() => h.result.current.actions.go());
    await engineStops(h, stops);
    expect(h.result.current.run.phase).toBe("ready");
    expect(h.result.current.working).toBe(false);
    // The try's own stop is still graded by the scorer in the background; once
    // it is through (the Take loads again after its clear), nothing came of it.
    await waitFor(() => expect(h.result.current.prepared).toBe(true), { timeout: 4000 });
    expect(calls("save_path_take")).toHaveLength(0);
    expect(h.result.current.run).toMatchObject({ phase: "ready", takes: 0, outcomes: [], tries: 0 });
  });

  it("K while a Take runs is Stop: dropped, nothing saved", async () => {
    const h = mount();
    await playOne(h);
    await startTake(h);
    const stops = playing(false).length;
    act(() => h.result.current.actions.togglePause());
    await engineStops(h, stops);
    expect(h.result.current.run.phase).toBe("ready");
    await waitFor(() => expect(h.result.current.prepared).toBe(true), { timeout: 4000 });
    expect(calls("save_path_take")).toHaveLength(0);
  });

  it("a Take the engine plays to its end is graded and saved, as before", async () => {
    const h = mount();
    await playOne(h);
    await startTake(h);
    // The engine's order: `state-changed` (not playing) before `jam-ended`.
    h.set({ isPlaying: false });
    expect(h.result.current.run.phase).toBe("listening");
    const ended = mockListen.mock.calls.filter(([event]) => event === "jam-ended").at(-1);
    if (ended) act(() => (ended[1] as () => void)());
    await waitFor(() => expect(h.result.current.run.phase).toBe("result"), { timeout: 4000 });
    expect(h.result.current.run.takes).toBe(1);
    expect(h.result.current.run.outcomes).toHaveLength(1);
    expect(calls("save_path_take")).toHaveLength(1);
  });

  it("Restart mid-Take: one press, straight into the count-in; then exactly one verdict, the second Take's", async () => {
    const h = mount();
    await playOne(h);
    await startTake(h);
    const starts = playing(true).length;
    const stops = playing(false).length;
    act(() => h.result.current.actions.restart());
    await engineStops(h, stops);
    expect(h.result.current.run.phase).toBe("ready");
    // No second press: the Take loads again and starts by itself.
    await waitFor(() => expect(playing(true).length).toBe(starts + 1), { timeout: 4000 });
    const second = Date.now();
    h.set({ isPlaying: true });
    expect(h.result.current.run.phase).toBe("playing");
    // The second Take plays to its end.
    h.set({ isPlaying: false });
    await waitFor(() => expect(h.result.current.run.phase).toBe("result"), { timeout: 4000 });
    // Give any late settle of the dropped Take its chance to be (mis)read.
    await new Promise((resolve) => setTimeout(resolve, 800));
    expect(h.result.current.run.outcomes).toHaveLength(1);
    expect(h.result.current.run.takes).toBe(1);
    const saved = calls("save_path_take");
    expect(saved).toHaveLength(1);
    const row = (saved[0][1] as { take: { startedAt: number } }).take;
    expect(row.startedAt).toBeGreaterThanOrEqual(second);
  });

  it("Restart on the ready screen starts the Take", async () => {
    const h = mount();
    await playOne(h);
    const starts = playing(true).length;
    act(() => h.result.current.actions.restart());
    await waitFor(() => expect(playing(true).length).toBe(starts + 1));
  });

  it("the pedal while a Take runs: hold stops it (a try), tap restarts it", async () => {
    const h = mount();
    await playOne(h);
    await startTake(h);
    let stops = playing(false).length;
    act(() => h.result.current.actions.pedal("hold"));
    await engineStops(h, stops);
    expect(h.result.current.run.phase).toBe("ready");
    await waitFor(() => expect(h.result.current.prepared).toBe(true), { timeout: 4000 });
    await startTake(h);
    const starts = playing(true).length;
    stops = playing(false).length;
    act(() => h.result.current.actions.pedal("tap"));
    await engineStops(h, stops);
    await waitFor(() => expect(playing(true).length).toBe(starts + 1), { timeout: 4000 });
    expect(calls("save_path_take")).toHaveLength(0);
  });
});

/** The scorer's answer for a Take that held every pass bar (a silent Take: no segment). */
function passingGrade(exercise: { passBars: Array<{ metric: string; overBars: number; min?: number; max?: number }> }, bpm: number) {
  return {
    verdict: "graded",
    score: 90,
    evenness: 0.95,
    evennessSigmaMs: 4,
    due: 64,
    heard: 64,
    missed: 0,
    extra: 0,
    notReached: 0,
    heardRatio: 1,
    confidence: 0.9,
    calibration: { offsetMs: 0, source: "none" },
    bpm,
    bars: [],
    pass: {
      verdict: "passed",
      windowBars: 4,
      finishedBars: 8,
      heldBars: 8,
      heldFromBar: 0,
      countsForCleanTempo: true,
      windowFromBar: 0,
      checks: exercise.passBars.map((bar) => ({ ...bar, measured: bar.max === undefined ? 0.95 : 0, held: true })),
      notAssessed: [],
    },
  };
}

describe("useSessionRun: round 3 (no in-between screen, Esc, stay at a tempo, the floor, the loop)", () => {
  beforeEach(() => {
    mockInvoke.mockClear();
    localStorage.clear();
  });

  it("a stop goes playing → ready, never through listening", async () => {
    const h = mount();
    await playOne(h);
    await startTake(h);
    const from = h.seen.length - 1;
    const stops = playing(false).length;
    act(() => h.result.current.actions.go());
    await engineStops(h, stops);
    await waitFor(() => expect(h.result.current.prepared).toBe(true), { timeout: 4000 });
    expect(h.seen.slice(from)).toEqual(["playing", "ready"]);
  });

  it("while a Take played out is scored: listening, working, nothing to press, the stepper still", async () => {
    const h = mount();
    await playOne(h);
    await startTake(h);
    h.set({ isPlaying: false });
    const r = h.result.current;
    expect(r.run.phase).toBe("listening");
    expect(r.working).toBe(true);
    expect(r.big).toEqual({ kind: "none" });
    expect(r.nudges).toMatchObject({ slower: false, faster: false });
    expect(r.nextTakeBpm).toBe(r.run.bpm);
    expect(r.tryLine).toBeNull();
    await waitFor(() => expect(h.result.current.run.phase).toBe("result"), { timeout: 4000 });
  });

  it("Esc during Hear it first stops the demo and stays; the next Esc leaves", async () => {
    const h = mount();
    await playOne(h);
    act(() => h.result.current.listen.start());
    expect(h.result.current.listen.active).toBe(true);
    const stops = playing(false).length;
    act(() => h.result.current.actions.escape());
    expect(h.result.current.leaveAsked).toBe(false);
    expect(h.result.current.run.phase).toBe("ready");
    await waitFor(() => expect(playing(false).length).toBeGreaterThan(stops));
    await waitFor(() => expect(h.result.current.listen.active).toBe(false), { timeout: 4000 });
    act(() => h.result.current.actions.escape());
    expect(h.result.current.run.phase).toBe("idle");
  });

  it("Esc during a loop stops the loop, back to the ready screen; R restarts a loop from its first bar", async () => {
    const h = mount();
    await playOne(h);
    act(() => void h.result.current.actions.startLoop({ fromBar: 1, toBar: 1 }));
    expect(h.result.current.run.phase).toBe("looping");
    const loop = h.result.current.run.loop;
    act(() => h.result.current.actions.restart());
    expect(h.result.current.run.phase).toBe("looping");
    expect(h.result.current.run.loop).toEqual(loop);
    expect(h.result.current.run.loop).not.toBe(loop);
    // Space is the big action there: stop the loop.
    expect(h.result.current.big).toEqual({ kind: "endLoop" });
    act(() => h.result.current.actions.escape());
    expect(h.result.current.run.phase).toBe("ready");
    expect(h.result.current.leaveAsked).toBe(false);
  });

  it("a brand-new exercise on its first rung: Slower goes under it, 5 at a time, to the floor", async () => {
    const h = mount();
    await playOne(h);
    expect(h.result.current.run.bpm).toBe(60);
    expect(h.result.current.nudges).toMatchObject({ slower: true, slowerWhy: null });
    act(() => h.result.current.actions.slower());
    expect(h.result.current.run.bpm).toBe(55);
    for (let i = 0; i < 3; i += 1) act(() => h.result.current.actions.slower());
    expect(h.result.current.run.bpm).toBe(40);
    expect(h.result.current.nudges).toMatchObject({ slower: false, slowerWhy: "floor", faster: true });
  });

  it("after a pass, even at the slowest tempo: the suggestion, and Stay keeps the Take's tempo", async () => {
    const h = mount();
    await playOne(h);
    for (let i = 0; i < 4; i += 1) act(() => h.result.current.actions.slower());
    expect(h.result.current.run.bpm).toBe(40);
    const exercise = h.result.current.exercise!;
    setInvokeResponse("get_take_grade", () => passingGrade(exercise, 40));
    await waitFor(() => expect(h.result.current.prepared).toBe(true), { timeout: 4000 });
    await startTake(h);
    h.set({ isPlaying: false });
    await waitFor(() => expect(h.result.current.run.phase).toBe("result"), { timeout: 4000 });
    expect(h.result.current.run.outcomes[0].grade.verdict).toBe("passed");
    expect(h.result.current.nextTakeBpm).toBe(50);
    expect(h.result.current.suggested).toEqual({ from: 40, to: 50 });
    const starts = playing(true).length;
    act(() => h.result.current.actions.stayAtTempo());
    expect(h.result.current.run).toMatchObject({ phase: "ready", bpm: 40 });
    expect(h.result.current.suggested).toBeNull();
    // No count-in by itself.
    await waitFor(() => expect(h.result.current.prepared).toBe(true), { timeout: 4000 });
    expect(playing(true).length).toBe(starts);
  });
});

describe("useSessionRun: the tempo the player sets is remembered", () => {
  beforeEach(() => {
    mockInvoke.mockClear();
    localStorage.clear();
  });

  it("slower on the ready screen is kept, and Play this starts there next time, saying so", async () => {
    const h = mount();
    await playOne(h);
    const first = h.result.current.run.bpm;
    expect(h.result.current.rememberedTempo).toBeNull();
    act(() => h.result.current.actions.slower());
    const set = h.result.current.run.bpm;
    expect(set).toBeLessThan(first);
    expect(JSON.parse(localStorage.getItem(CHOSEN_TEMPOS_KEY)!)).toEqual({
      "alternate-picking/even-eighths.open-string": { bpm: set, at: expect.any(Number) },
    });
    act(() => h.result.current.actions.exit());
    await playOne(h);
    expect(h.result.current.run.bpm).toBe(set);
    expect(h.result.current.rememberedTempo).toBe(set);
    expect(h.result.current.tempoCaption).toMatchObject({ remembered: set });
    const path = h.result.current.paths.find((p) => p.id === "alternate-picking")!;
    expect(h.result.current.stepPlayback(path, path.steps[0].exercises[0]).bpm).toBe(set);
  });

  it("a Test out does not remember (its tempo is locked)", async () => {
    const h = mount();
    await waitFor(() => expect(h.result.current.paths.length).toBeGreaterThan(0), { timeout: 15000 });
    const path = h.result.current.paths.find((p) => p.id === "alternate-picking")!;
    act(() => h.result.current.actions.testOut(path, path.steps[0]));
    await waitFor(() => expect(h.result.current.run.phase).toBe("ready"));
    act(() => h.result.current.actions.slower());
    expect(localStorage.getItem(CHOSEN_TEMPOS_KEY)).toBeNull();
  });
});
