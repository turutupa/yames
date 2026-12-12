/**
 * w3-attempt-recap: the Session records the time it counts (`sessionLog`), at
 * the recap and on Exit, from every stretch of playing, including the ones
 * that save no Take row (a warm-up, a practice try, a timed finisher); and
 * the recap's number is exactly the recorded one.
 */
import { act, renderHook, waitFor } from "@testing-library/react";
import { beforeEach, expect, it, vi } from "vitest";
import "../../../i18n";
import { ALT, DAY, ceiling, state, take } from "../../../session/testKit";
import { DEFAULT_TEST_STATE, mockInvoke, setInvokeResponse } from "../../../test/mocks";
import { installSettings } from "../../../test/parity/store";
import { loadRecordedSessions } from "../../../session/sessionLog";
import type { MainView } from "../../main-window/MainHeader";
import { useSessionRun } from "./useSessionRun";

// happy-dom here gives no localStorage: a small one of our own (as the attempt test).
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

async function mount() {
  const now = Date.now();
  const lastSession = now - DAY;
  setInvokeResponse("list_path_states", [state({ startedAt: now - 30 * DAY, updatedAt: lastSession })]);
  setInvokeResponse("list_path_takes", [
    take(ALT.steps[0].exercises[0].id, { startedAt: lastSession, facts: { session: lastSession, role: "focus", verdict: "belowBar" } }),
  ]);
  setInvokeResponse("list_exercise_ceilings", [{ ...ceiling("over-the-band.etude-eighths", 90), lastPracticed: now - 3 * DAY }]);
  await installSettings({ "session.minutes": 20 });
  let view: MainView = "today";
  const props = { playing: false };
  const hook = renderHook(() =>
    useSessionRun({
      view,
      setView: (v) => {
        view = v;
      },
      isPlaying: props.playing,
      beat: null,
      state: DEFAULT_TEST_STATE,
      coach: { active: false, cardOpen: false, startSession: async () => {}, endSession: async () => {}, toggleCard: vi.fn() },
      listening: false,
      startInput: async () => ({ device: null, fellBack: false }),
      jams: [],
    }),
  );
  await waitFor(() => expect(hook.result.current.plan.steps.length).toBeGreaterThan(2));
  return {
    ...hook,
    playing(on: boolean) {
      props.playing = on;
      hook.rerender();
    },
  };
}
type H = Awaited<ReturnType<typeof mount>>;

const playingCalls = (on: boolean) =>
  mockInvoke.mock.calls.filter(([c, a]) => c === "set_playing" && (a as { playing: boolean }).playing === on).length;
const saves = () => mockInvoke.mock.calls.filter(([c]) => c === "save_path_take").length;
const tick = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

/** Start the timed step on screen, let it run `ms`, and pause it. */
async function runTimed(h: H, ms: number) {
  await waitFor(() => expect(h.result.current.run.phase).toBe("timedReady"));
  const before = playingCalls(true);
  act(() => h.result.current.actions.go());
  await waitFor(() => expect(playingCalls(true)).toBe(before + 1));
  h.playing(true);
  await waitFor(() => expect(h.result.current.run.phase).toBe("timed"));
  await tick(ms);
}

/** A Take started and stopped by the player: a practice try, no row. */
async function practiceTry(h: H, ms: number) {
  await waitFor(() => expect(h.result.current.prepared).toBe(true), { timeout: 4000 });
  const before = playingCalls(true);
  // Grading is "ask" here: the first answer starts the Take (played without grading).
  if (h.result.current.asking) act(() => h.result.current.actions.decide(false));
  else act(() => h.result.current.actions.go());
  await waitFor(() => expect(playingCalls(true)).toBe(before + 1));
  h.playing(true);
  expect(h.result.current.run.phase).toBe("playing");
  await tick(ms);
  const stops = playingCalls(false);
  act(() => h.result.current.actions.go());
  await waitFor(() => expect(playingCalls(false)).toBeGreaterThan(stops));
  h.playing(false);
  expect(h.result.current.run.phase).toBe("ready");
}

beforeEach(() => {
  mockInvoke.mockClear();
  backing.clear();
});

it("a warm-up and two practice tries, then the recap: recorded, more than nothing, and the recap's number is the record", async () => {
  const h = await mount();
  expect(h.result.current.plan.steps[0].kind).toBe("metronome");
  act(() => h.result.current.actions.startTodayAt(0));
  await runTimed(h, 120);
  act(() => h.result.current.actions.togglePause());
  await waitFor(() => expect(h.result.current.run.paused).toBe(true));
  act(() => h.result.current.actions.next());
  h.playing(false);
  await waitFor(() => expect(h.result.current.run.phase).toBe("ready"));
  await practiceTry(h, 80);
  await practiceTry(h, 80);
  const startedAt = h.result.current.run.startedAt;
  for (let i = 0; i < 12 && h.result.current.run.phase !== "recap"; i++) {
    act(() => h.result.current.actions.next());
    await waitFor(() => expect(h.result.current.run.phase).not.toBe("idle"));
  }
  await waitFor(() => expect(h.result.current.run.phase).toBe("recap"));
  expect(saves()).toBe(0);
  const records = loadRecordedSessions();
  expect(records).toHaveLength(1);
  expect(records[0]).toMatchObject({ key: `s${startedAt}`, start: startedAt, end: h.result.current.run.now });
  // The warm-up and the tries are in it (and the short gaps between them).
  expect(records[0].countedMs).toBeGreaterThanOrEqual(280);
  expect(records[0].countedMs).toBeLessThanOrEqual(h.result.current.run.now - startedAt);
  expect(h.result.current.countedMs).toBe(records[0].countedMs);
});

it("Exit during a timed finisher records the Session up to Exit, with nothing saved", async () => {
  const h = await mount();
  act(() => h.result.current.actions.startTodayAt(h.result.current.plan.steps.length - 1));
  const startedAt = h.result.current.run.startedAt;
  await runTimed(h, 150);
  const before = Date.now();
  act(() => h.result.current.actions.exit());
  await waitFor(() => expect(h.result.current.run.phase).toBe("idle"));
  expect(saves()).toBe(0);
  const records = loadRecordedSessions();
  expect(records).toHaveLength(1);
  expect(records[0].start).toBe(startedAt);
  expect(records[0].end).toBeGreaterThanOrEqual(before);
  expect(records[0].countedMs).toBeGreaterThanOrEqual(150);
  expect(h.result.current.countedMs).toBeNull();
});

it("a demo heard is not playing (P2-11): a Session of only a demo records nothing", async () => {
  const h = await mount();
  act(() => h.result.current.actions.startTodayAt(0));
  await waitFor(() => expect(h.result.current.run.phase).toBe("timedReady"));
  const before = playingCalls(true);
  act(() => h.result.current.listen.start());
  await waitFor(() => expect(playingCalls(true)).toBe(before + 1));
  h.playing(true);
  await waitFor(() => expect(h.result.current.listen.playing).toBe(true));
  await tick(150);
  act(() => h.result.current.actions.exit());
  await waitFor(() => expect(h.result.current.run.phase).toBe("idle"));
  expect(loadRecordedSessions()).toEqual([]);
});
