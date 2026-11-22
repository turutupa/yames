/**
 * "Add to today" through the runner (leg t2e): the parts are built outside and
 * handed in; Today's plan, the coach's preview and the Session played all get
 * the same ones, only on the day they were chosen for; the Session plays them
 * from the one custom document and starts no Path.
 */
import { afterEach, describe, expect, it, vi } from "vitest";
import { act, renderHook, waitFor } from "@testing-library/react";
import { DEFAULT_TEST_STATE, mockInvoke, setInvokeResponse } from "../../../test/mocks";
import i18n from "../../../i18n";
import { useSessionRun } from "./useSessionRun";
import type { SessionRunInput } from "./useSessionRun";
import { installSettings } from "../../../test/parity/store";
import { CUSTOM_PATH_ID, buildCustomExercise, customExerciseId } from "../../../paths/custom";
import type { Recipe } from "../../../paths/custom";
import { playableDoc } from "../MyExercises";
import {
  CHOSEN_PENDING_MAX_MS,
  CHOSEN_TODAY_KEY,
  NO_CHOSEN_KEYS_HANDED,
  resetChosenTodayForTest,
  updateChosenToday,
  withKey,
} from "../../../session/chosenToday";
import type { ChosenParts } from "../../../session/chosenToday";
import { dayKey } from "../../../session/swap";

const MOCK_17: Recipe = {
  v: 1,
  shape: "box",
  root: "A",
  scale: "minorPentatonic",
  position: 5,
  subdivision: "eighths",
  bars: 3,
  direction: "upAndBack",
};

function parts(): ChosenParts {
  const built = buildCustomExercise(MOCK_17);
  if (!built.ok) throw new Error("mock 17 builds");
  const path = playableDoc(i18n.t.bind(i18n), built.exercise, built.summary);
  return { parts: [{ key: "k1", path, exercise: path.steps[0].exercises[0] }], unbuiltKeys: ["k2"] };
}

async function mount(stored: unknown) {
  setInvokeResponse("list_path_states", []);
  setInvokeResponse("list_path_takes", []);
  setInvokeResponse("list_exercise_ceilings", []);
  await installSettings({ "session.grading": "on", ...(stored === undefined ? {} : { [CHOSEN_TODAY_KEY]: stored }) });
  const props: SessionRunInput = {
    // As the custom test does: the shell's view once a Session is asked for.
    view: "session",
    setView: vi.fn(),
    isPlaying: false,
    beat: null,
    state: DEFAULT_TEST_STATE,
    coach: { active: false, cardOpen: false, startSession: async () => {}, endSession: async () => {}, toggleCard: vi.fn() },
    listening: false,
    startInput: async () => ({ device: null, fellBack: false }),
    stopInput: async () => {},
    jams: [],
  };
  const hook = renderHook((p: SessionRunInput) => useSessionRun(p), { initialProps: props });
  await waitFor(() => expect(hook.result.current.plan.steps.length).toBeGreaterThan(0));
  /** The shell's answer to `setView("session")`: render with the Session's view. */
  const toSession = () => hook.rerender({ ...props, view: "session" });
  return { ...hook, toSession, props };
}

const mineIn = (steps: ReadonlyArray<{ id: string }>) => steps.filter((s) => s.id.startsWith("mine-"));

afterEach(() => resetChosenTodayForTest());

describe("useSessionRun — exercises added to today", () => {
  it("Today, the preview and the Session get the same part; it plays from its own document and starts no Path", async () => {
    mockInvoke.mockClear();
    const h = await mount({ day: dayKey(Date.now()), keys: ["k1", "k2"] });
    act(() => h.result.current.actions.setChosenParts(parts()));
    await waitFor(() => expect(mineIn(h.result.current.plan.steps)).toHaveLength(1));
    const id = customExerciseId(MOCK_17);
    const plan = h.result.current.plan;
    const at = plan.steps.findIndex((s) => s.id === "mine-1");
    expect(plan.steps[at]).toMatchObject({ pathId: CUSTOM_PATH_ID, exerciseId: id, context: { code: "chosenToday" } });
    // The one that could not be built is counted for Today's line, not planned.
    expect(h.result.current.chosenUnbuilt).toBe(1);
    // The coach's preview of other minutes plans it too.
    for (const minutes of [10, 15, 20] as const) {
      expect(mineIn(h.result.current.previewPlan({ minutes }).steps)).toHaveLength(1);
    }
    // At five the lead keeps its place (t2eb M3): the part is left out, for the minutes, and said.
    expect(h.result.current.previewPlan({ minutes: 5 })).toMatchObject({ chosenLeftOut: 1, chosenLeftOutWhy: "minutes" });
    // The Session, from that row.
    act(() => h.result.current.actions.startTodayAt(at));
    h.toSession();
    await waitFor(() => expect(h.result.current.run.phase).toBe("ready"));
    expect(h.result.current.exercise?.id).toBe(id);
    expect(h.result.current.take?.pathId).toBe(CUSTOM_PATH_ID);
    expect(h.result.current.progress.states.some((s) => s.pathId === CUSTOM_PATH_ID)).toBe(false);
    const saved = mockInvoke.mock.calls.filter(([cmd]) => cmd === "save_path_state");
    expect(saved.some(([, a]) => (a as { row?: { pathId?: string } }).row?.pathId === CUSTOM_PATH_ID)).toBe(false);
  });

  it("the part loops as a Path's Exercise does: bars asked, the loop built from its own document (pol3b)", async () => {
    const h = await mount({ day: dayKey(Date.now()), keys: ["k1"] });
    act(() => h.result.current.actions.setChosenParts(parts()));
    await waitFor(() => expect(mineIn(h.result.current.plan.steps)).toHaveLength(1));
    const at = h.result.current.plan.steps.findIndex((s) => s.id === "mine-1");
    act(() => h.result.current.actions.startTodayAt(at));
    h.toSession();
    await waitFor(() => expect(h.result.current.run.phase).toBe("ready"));
    let out: string | null = "notHere";
    act(() => {
      out = h.result.current.actions.startLoop({ fromBar: 2, toBar: 2 });
    });
    expect(out).toBeNull();
    expect(h.result.current.run.phase).toBe("looping");
    expect(h.result.current.run.loop).toMatchObject({ pathId: CUSTOM_PATH_ID, exerciseId: customExerciseId(MOCK_17), fromBar: 2, toBar: 2 });
    // What the engine is handed: the part's own bar, cut from its own document.
    expect(h.result.current.loopPlan).toMatchObject({ pathId: CUSTOM_PATH_ID, fromBar: 2, toBar: 2, bars: 1 });
    act(() => h.result.current.actions.endLoop());
    expect(h.result.current.run.phase).toBe("ready");
    expect(h.result.current.run.outcomes).toEqual([]);
  });

  it("handed in but not chosen for today (nothing stored, or yesterday's): never planned", async () => {
    for (const stored of [undefined, { day: "2020-01-01", keys: ["k1"] }]) {
      resetChosenTodayForTest();
      const h = await mount(stored);
      const before = JSON.stringify(h.result.current.plan);
      act(() => h.result.current.actions.setChosenParts(parts()));
      expect(mineIn(h.result.current.plan.steps)).toHaveLength(0);
      expect(JSON.stringify(h.result.current.plan)).toBe(before);
      expect(h.result.current.chosenUnbuilt).toBe(0);
      h.unmount();
    }
  });

  describe("23:59 to 00:01: one clock (t2eb, review M4)", () => {
    const EVENING = new Date(2026, 10, 21, 23, 59).getTime();
    const AFTER = new Date(2026, 10, 22, 0, 1).getTime();
    let clock = EVENING;
    // Only the clock's spy: `restoreAllMocks` would also undo the store plugin's mock.
    afterEach(() => {
      if (vi.isMockFunction(Date.now)) Date.now.mockRestore();
    });

    it("a move to Paths reads the new day: yesterday's part leaves Today's plan; a press on the new day puts one in", async () => {
      clock = EVENING;
      vi.spyOn(Date, "now").mockImplementation(() => clock);
      const h = await mount({ day: dayKey(EVENING), keys: ["k1"] });
      act(() => h.result.current.actions.setChosenParts(parts()));
      await waitFor(() => expect(mineIn(h.result.current.plan.steps)).toHaveLength(1));
      clock = AFTER;
      // Same screen, no move: the plan's clock stands, Today and Paths both still read 23:59's day.
      expect(dayKey(h.result.current.planClock)).toBe(dayKey(EVENING));
      // Today to Paths: the day is read again.
      h.rerender({ ...h.props, view: "paths" });
      await waitFor(() => expect(dayKey(h.result.current.planClock)).toBe(dayKey(AFTER)));
      expect(mineIn(h.result.current.plan.steps)).toHaveLength(0);
      // The press writes by the same clock, and Today has the part at once.
      const now = h.result.current.actions.todayNow();
      await act(async () => {
        await updateChosenToday((k) => withKey(k, "k1"), now);
      });
      await waitFor(() => expect(mineIn(h.result.current.plan.steps)).toHaveLength(1));
    });

    it("a Session that started at 23:59 keeps its plan when the press moves the clock past midnight", async () => {
      clock = EVENING;
      vi.spyOn(Date, "now").mockImplementation(() => clock);
      const h = await mount({ day: dayKey(EVENING), keys: ["k1"] });
      act(() => h.result.current.actions.setChosenParts(parts()));
      await waitFor(() => expect(mineIn(h.result.current.plan.steps)).toHaveLength(1));
      const at = h.result.current.plan.steps.findIndex((s) => s.id === "mine-1");
      act(() => h.result.current.actions.startTodayAt(at));
      h.toSession();
      await waitFor(() => expect(h.result.current.run.phase).toBe("ready"));
      const running = h.result.current.run.plan;
      expect(mineIn(running!.steps)).toHaveLength(1);
      clock = AFTER;
      act(() => {
        h.result.current.actions.todayNow();
      });
      await waitFor(() => expect(dayKey(h.result.current.planClock)).toBe(dayKey(AFTER)));
      // Today's plan moved to the new day (no part chosen on it); the running Session did not.
      expect(mineIn(h.result.current.plan.steps)).toHaveLength(0);
      expect(h.result.current.run.plan).toBe(running);
      expect(h.result.current.exercise?.id).toBe(customExerciseId(MOCK_17));
    });
  });

  // pol4 (t2e L6): a Start before the builder answers no longer plays a plan without the part.
  it("Start waits while today's added exercises are still being built, and says it was held", async () => {
    const h = await mount({ day: dayKey(Date.now()), keys: ["k1", "k2"] });
    expect(h.result.current.chosenPending).toBe(true);
    let out: string | undefined;
    act(() => {
      out = h.result.current.actions.startToday();
    });
    expect(out).toBe("held");
    act(() => {
      out = h.result.current.actions.startTodayAt(0);
    });
    expect(out).toBe("held");
    expect(h.result.current.run.phase).toBe("idle");
    // The list not read yet: built from nothing, nothing resolved; still waiting.
    act(() => h.result.current.actions.setChosenParts({ parts: [], unbuiltKeys: [], resolved: [] }));
    expect(h.result.current.chosenPending).toBe(true);
    // Resolved: the part is in the plan, and Start starts it.
    act(() => h.result.current.actions.setChosenParts({ ...parts(), resolved: ["k1", "k2"] }));
    await waitFor(() => expect(mineIn(h.result.current.plan.steps)).toHaveLength(1));
    expect(h.result.current.chosenPending).toBe(false);
    act(() => {
      out = h.result.current.actions.startToday();
    });
    expect(out).toBe("started");
    h.toSession();
    await waitFor(() => expect(h.result.current.run.phase).not.toBe("idle"));
  });

  // pol4 review, finding 1: the builder answered for no keys; a key that appears after (the store read after
  // mount, the day's first "Add to today") is pending until the builder answers for it.
  it("the store reads after mount: a key that appears later holds Start until the builder answers for it", async () => {
    const h = await mount(undefined);
    act(() => h.result.current.actions.setChosenParts(NO_CHOSEN_KEYS_HANDED));
    expect(h.result.current.chosenPending).toBe(false);
    const now = h.result.current.actions.todayNow();
    await act(async () => {
      await updateChosenToday((k) => withKey(k, "k1"), now);
    });
    await waitFor(() => expect(h.result.current.chosenPending).toBe(true));
    let out: string | undefined;
    act(() => {
      out = h.result.current.actions.startToday();
    });
    expect(out).toBe("held");
    act(() => h.result.current.actions.setChosenParts({ ...parts(), resolved: ["k1"] }));
    expect(h.result.current.chosenPending).toBe(false);
  });

  // pol4b review, finding 1: the hold never outlives CHOSEN_PENDING_MAX_MS, and a later answer starts it afresh.
  it("a builder that never answers holds Start for CHOSEN_PENDING_MAX_MS at most; a later answer resets the wait", async () => {
    const h = await mount(undefined);
    act(() => h.result.current.actions.setChosenParts(NO_CHOSEN_KEYS_HANDED));
    vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout"] });
    try {
      const flush = () => act(async () => {
        await vi.advanceTimersByTimeAsync(0);
      });
      const now = h.result.current.actions.todayNow();
      await act(async () => {
        await updateChosenToday((k) => withKey(k, "k1"), now);
      });
      await flush();
      expect(h.result.current.chosenPending).toBe(true);
      // One millisecond short: still held.
      await act(async () => {
        await vi.advanceTimersByTimeAsync(CHOSEN_PENDING_MAX_MS - 1);
      });
      expect(h.result.current.chosenPending).toBe(true);
      await act(async () => {
        await vi.advanceTimersByTimeAsync(1);
      });
      expect(h.result.current.chosenPending).toBe(false);
      // The builder answers late: still not pending.
      act(() => h.result.current.actions.setChosenParts({ ...parts(), resolved: ["k1"] }));
      expect(h.result.current.chosenPending).toBe(false);
      // The wait was reset: a key added after holds Start again, for its own full wait.
      await act(async () => {
        await updateChosenToday((k) => withKey(k, "k2"), now);
      });
      await flush();
      expect(h.result.current.chosenPending).toBe(true);
      await act(async () => {
        await vi.advanceTimersByTimeAsync(CHOSEN_PENDING_MAX_MS);
      });
      expect(h.result.current.chosenPending).toBe(false);
      let out: string | undefined;
      act(() => {
        out = h.result.current.actions.startToday();
      });
      expect(out).toBe("started");
    } finally {
      vi.useRealTimers();
    }
  });

  it("nothing chosen: nothing pending, before and after the builder's first answer", async () => {
    const h = await mount(undefined);
    expect(h.result.current.chosenPending).toBe(false);
    act(() => h.result.current.actions.setChosenParts({ parts: [], unbuiltKeys: [] }));
    expect(h.result.current.chosenPending).toBe(false);
  });

  it("nothing chosen, handed in again: the same state, no new plan", async () => {
    const h = await mount(undefined);
    const plan = h.result.current.plan;
    act(() => h.result.current.actions.setChosenParts({ parts: [], unbuiltKeys: [] }));
    expect(h.result.current.plan).toBe(plan);
  });
});
