import { act, renderHook, waitFor } from "@testing-library/react";
import { expect, it, vi } from "vitest";
import "../../../i18n";
import { ALT, DAY, ceiling, state, take } from "../../../session/testKit";
import { DEFAULT_TEST_STATE, mockInvoke, setInvokeResponse } from "../../../test/mocks";
import { installSettings } from "../../../test/parity/store";
import type { MainView } from "../../main-window/MainHeader";
import { useSessionRun } from "./useSessionRun";

it("retimes Today's held band finisher in place, and releases it on Restart or Exit", async () => {
  const now = Date.now();
  const lastSession = now - DAY;
  const exerciseId = "over-the-band.etude-eighths";
  setInvokeResponse("list_path_states", [state({ startedAt: now - 30 * DAY, updatedAt: lastSession })]);
  setInvokeResponse("list_path_takes", [
    take(ALT.steps[0].exercises[0].id, { startedAt: lastSession, facts: { session: lastSession, role: "focus", verdict: "belowBar" } }),
  ]);
  setInvokeResponse("list_exercise_ceilings", [{ ...ceiling(exerciseId, 90), lastPracticed: now - 3 * DAY }]);
  await installSettings({ "session.minutes": 20 });

  let view: MainView = "today";
  let playing = false;
  const { result, rerender } = renderHook(() => useSessionRun({
    view,
    setView: v => { view = v; },
    isPlaying: playing,
    beat: null,
    state: DEFAULT_TEST_STATE,
    coach: { active: false, cardOpen: false, startSession: async () => {}, endSession: async () => {}, toggleCard: vi.fn() },
    listening: false,
    startInput: async () => ({ device: null, fellBack: false }),
    jams: [],
  }));
  await waitFor(() => expect(result.current.plan.steps.at(-1)).toMatchObject({ kind: "jam", exerciseId }));
  act(() => result.current.actions.startTodayAt(result.current.plan.steps.length - 1));
  await waitFor(() => expect(result.current.run.phase).toBe("timedReady"));
  act(() => result.current.actions.go());
  await waitFor(() => expect(mockInvoke).toHaveBeenCalledWith("set_playing", { playing: true }));
  playing = true;
  rerender();
  mockInvoke.mockClear();

  const transport = () => mockInvoke.mock.calls.filter(([cmd]) =>
    ["set_timed_transport_paused", "set_playing", "clear_song", "load_song", "set_jam"].includes(String(cmd)));
  const hold = ["set_timed_transport_paused", { paused: true }];
  const resume = ["set_timed_transport_paused", { paused: false }];
  act(() => result.current.actions.togglePause());
  await waitFor(() => expect(transport()).toEqual([hold]));
  act(() => result.current.actions.faster());
  act(() => result.current.actions.togglePause());
  const retimed = ["load_song", expect.objectContaining({
    preserveTimedPosition: true,
    transport: expect.objectContaining({ loops: true, tempoMap: [expect.objectContaining({ bpm: 95 })] }),
  })];
  await waitFor(() => expect(transport()).toEqual([hold, retimed, resume]));

  act(() => result.current.actions.togglePause());
  await waitFor(() => expect(transport().at(-1)).toEqual(hold));
  mockInvoke.mockClear();
  act(() => result.current.actions.restart());
  await waitFor(() => expect(transport().at(-1)).toEqual(["set_playing", { playing: true }]));
  expect(transport()[0]).toEqual(["set_playing", { playing: false }]);
  const freshLoad = transport().find(([cmd]) => cmd === "load_song");
  expect(freshLoad?.[1]).toMatchObject({ transport: { startTick: 0, countInBars: 1 } });
  expect(freshLoad?.[1]).not.toHaveProperty("preserveTimedPosition", true);

  act(() => result.current.actions.togglePause());
  await waitFor(() => expect(transport().at(-1)).toEqual(hold));
  mockInvoke.mockClear();
  act(() => result.current.actions.exit());
  await waitFor(() => expect(transport().map(([command]) => command)).toContain("clear_song"));
  expect(transport()).toContainEqual(["set_playing", { playing: false }]);
  expect(transport()).not.toContainEqual(resume);
});

it("a hold the engine refuses leaves the step playing, and still applies the tempo change queued with it", async () => {
  const now = Date.now();
  const lastSession = now - DAY;
  const exerciseId = "over-the-band.etude-eighths";
  setInvokeResponse("list_path_states", [state({ startedAt: now - 30 * DAY, updatedAt: lastSession })]);
  setInvokeResponse("list_path_takes", [
    take(ALT.steps[0].exercises[0].id, { startedAt: lastSession, facts: { session: lastSession, role: "focus", verdict: "belowBar" } }),
  ]);
  setInvokeResponse("list_exercise_ceilings", [{ ...ceiling(exerciseId, 90), lastPracticed: now - 3 * DAY }]);
  // The engine's refusal (`engine::HOLD_REFUSED`): a graded schedule or a take is armed.
  let refuse: (reason: string) => void = () => {};
  setInvokeResponse("set_timed_transport_paused", (args) =>
    args?.paused ? new Promise((_, reject) => { refuse = reject; }) : undefined);
  await installSettings({ "session.minutes": 20 });
  const warn = vi.spyOn(console, "warn").mockImplementation(() => {});

  let view: MainView = "today";
  let playing = false;
  const { result, rerender } = renderHook(() => useSessionRun({
    view,
    setView: v => { view = v; },
    isPlaying: playing,
    beat: null,
    state: DEFAULT_TEST_STATE,
    coach: { active: false, cardOpen: false, startSession: async () => {}, endSession: async () => {}, toggleCard: vi.fn() },
    listening: false,
    startInput: async () => ({ device: null, fellBack: false }),
    jams: [],
  }));
  await waitFor(() => expect(result.current.plan.steps.at(-1)).toMatchObject({ kind: "jam", exerciseId }));
  act(() => result.current.actions.startTodayAt(result.current.plan.steps.length - 1));
  await waitFor(() => expect(result.current.run.phase).toBe("timedReady"));
  act(() => result.current.actions.go());
  await waitFor(() => expect(mockInvoke).toHaveBeenCalledWith("set_playing", { playing: true }));
  playing = true;
  rerender();
  mockInvoke.mockClear();

  const transport = () => mockInvoke.mock.calls.filter(([cmd]) =>
    ["set_timed_transport_paused", "set_playing", "load_song", "set_bpm"].includes(String(cmd)));
  act(() => result.current.actions.togglePause());
  await waitFor(() => expect(transport()).toEqual([["set_timed_transport_paused", { paused: true }]]));
  // While the engine has not answered, the screen says paused and a tempo
  // change is taken; then the engine refuses.
  expect(result.current.run.paused).toBe(true);
  act(() => result.current.actions.faster());
  await act(async () => refuse("a graded Take or a recording is running; it cannot be held (stop it instead)"));
  // The screen goes back to playing, and the tempo change still reaches the engine.
  await waitFor(() => expect(result.current.run.paused).toBe(false));
  await waitFor(() => expect(transport().map(([cmd]) => cmd)).toContain("load_song"));
  expect(transport()[0]).toEqual(["set_timed_transport_paused", { paused: true }]);
  // And no release is sent for a hold that never happened.
  expect(transport()).not.toContainEqual(["set_timed_transport_paused", { paused: false }]);
  expect(result.current.run.phase).toBe("timed");
  expect(warn).toHaveBeenCalledWith("[yames] the engine would not hold this step", expect.anything());
  warn.mockRestore();
});
