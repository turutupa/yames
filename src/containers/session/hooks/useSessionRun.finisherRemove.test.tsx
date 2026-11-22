/**
 * fin1b (review M1): a Session started from Today while "Remove from today"
 * is still with the store does not play the removed finisher. Every start
 * from Today goes through `actions.startToday` / `startTodayAt`: Today's
 * buttons, the coach's `start_today` (`useCoachToolHost.startToday`) and the
 * Play shortcut on Today (`useActionDispatcher`). They are held until the
 * store answers; after it, the plan is the planner's own and starts.
 */
import { afterEach, describe, expect, it, vi } from "vitest";
import { act, renderHook, waitFor } from "@testing-library/react";
import { load } from "@tauri-apps/plugin-store";
import { DEFAULT_TEST_STATE, setInvokeResponse } from "../../../test/mocks";
import "../../../i18n";
import { useSessionRun } from "./useSessionRun";
import type { SessionRunInput } from "./useSessionRun";
import { installSettings } from "../../../test/parity/store";
import { FINISHER_KEY, resetFinisherForTest } from "../../../session/finisherToday";
import { dayKey } from "../../../session/swap";
import type { Jam } from "../../../jam";
import {
  REMOVE_SETTLE_MAX_MS,
  finisherRemovalNow,
  finisherRemovalSettling,
  pressRemoveFinisher,
  resetFinisherRemovalForTests,
} from "../finisherRemove";

const BLUES = { jamId: "j1", title: "Slow blues" };

async function mount() {
  setInvokeResponse("list_path_states", []);
  setInvokeResponse("list_path_takes", []);
  setInvokeResponse("list_exercise_ceilings", []);
  const fake = await installSettings({ "session.grading": "on", [FINISHER_KEY]: { ...BLUES, day: dayKey(Date.now()) } });
  const props: SessionRunInput = {
    // As the other runner tests do: the shell's view once a Session is asked for.
    view: "session",
    setView: vi.fn(),
    isPlaying: false,
    beat: null,
    state: DEFAULT_TEST_STATE,
    coach: { active: false, cardOpen: false, startSession: async () => {}, endSession: async () => {}, toggleCard: vi.fn() },
    listening: false,
    startInput: async () => ({ device: null, fellBack: false }),
    stopInput: async () => {},
    jams: [{ id: BLUES.jamId, name: BLUES.title } as unknown as Jam],
  };
  const hook = renderHook((p: SessionRunInput) => useSessionRun(p), { initialProps: props });
  await waitFor(() => expect(hook.result.current.plan.steps.length).toBeGreaterThan(0));
  await waitFor(() => expect(hook.result.current.finisherToday).toEqual(BLUES));
  return { ...hook, props, fake };
}

/** The store's write held until the returned function is called. */
async function holdWrites(): Promise<() => void> {
  const store = (await load("settings.json")) as unknown as Record<string, (k: string, v: unknown) => Promise<void>>;
  const set = store.set;
  let release = () => {};
  const gate = new Promise<void>((r) => (release = r));
  store.set = async (k, v) => {
    await gate;
    return set(k, v);
  };
  return release;
}

const playsBlues = (steps: ReadonlyArray<{ kind: string }>) =>
  steps.some((s) => s.kind === "jam" && "jamId" in s && (s as { jamId?: string }).jamId === BLUES.jamId);

afterEach(() => {
  resetFinisherRemovalForTests();
  resetFinisherForTest();
});

describe("useSessionRun — a start while Remove from today is with the store (fin1b, review M1)", () => {
  it("Start, Start here and the coach's start are held until the store answers; then the plan has no finisher", async () => {
    const h = await mount();
    const release = await holdWrites();
    let pressed: Promise<void> = Promise.resolve();
    act(() => {
      pressed = pressRemoveFinisher(BLUES, h.result.current.actions.todayNow());
    });
    expect(finisherRemovalSettling()).toBe(true);
    // Today's Start and the Play shortcut (`startToday`), a row's Start here and the coach's start at a part (`startTodayAt`).
    act(() => h.result.current.actions.startToday());
    act(() => h.result.current.actions.startTodayAt(0));
    expect(h.result.current.run.phase).toBe("idle");
    expect(h.props.setView).not.toHaveBeenCalled();
    await act(async () => {
      release();
      await pressed;
    });
    expect(h.fake.writes).toContainEqual([FINISHER_KEY, null]);
    await waitFor(() => expect(h.result.current.finisherToday).toBeNull());
    expect(playsBlues(h.result.current.plan.steps)).toBe(false);
    // Answered: Start starts again, from the planner's own plan.
    act(() => h.result.current.actions.startToday());
    h.rerender({ ...h.props, view: "session" });
    await waitFor(() => expect(h.result.current.run.phase).not.toBe("idle"));
    expect(h.props.setView).toHaveBeenCalledWith("session");
  });

  // fin1b review L-a: a store call that never answers no longer holds Today's starts until a restart.
  it("a write that does not answer lets Start go after REMOVE_SETTLE_MAX_MS, says nothing; a late save gets its receipt", async () => {
    const h = await mount();
    const release = await holdWrites();
    vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout"] });
    try {
      let pressed: Promise<void> = Promise.resolve();
      act(() => {
        pressed = pressRemoveFinisher(BLUES, h.result.current.actions.todayNow());
      });
      await act(async () => {
        await vi.advanceTimersByTimeAsync(REMOVE_SETTLE_MAX_MS - 1);
      });
      expect(finisherRemovalSettling()).toBe(true);
      let out: string | undefined;
      act(() => {
        out = h.result.current.actions.startToday();
      });
      expect(out).toBe("held");
      await act(async () => {
        await vi.advanceTimersByTimeAsync(1);
      });
      // Let go, and nothing said: no "failed" (the write may still land), no receipt.
      expect(finisherRemovalSettling()).toBe(false);
      expect(finisherRemovalNow()).toBeNull();
      // The write lands late: the key follows, and the press gets its receipt and Undo (review LOW 1).
      await act(async () => {
        release();
        await pressed;
      });
      expect(h.fake.writes).toContainEqual([FINISHER_KEY, null]);
      expect(finisherRemovalNow()).toMatchObject({ state: "live", jamId: BLUES.jamId, title: BLUES.title });
      // The plan the next Start plays has no finisher (review LOW 3).
      await act(async () => {
        await vi.advanceTimersByTimeAsync(0);
      });
      expect(h.result.current.finisherToday).toBeNull();
      expect(playsBlues(h.result.current.plan.steps)).toBe(false);
      act(() => {
        out = h.result.current.actions.startToday();
      });
      expect(out).toBe("started");
    } finally {
      vi.useRealTimers();
    }
  });
});
