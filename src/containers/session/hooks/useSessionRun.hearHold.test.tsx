/**
 * hear1b, review M3: a Take's prepare waits for a "Hear it" preview to let go
 * (`await whenHearFree()` before its `loadSong`), so the preview's late clear
 * can never drop the Take's song. `loadSong` is replaced here by a plain
 * invoke, so the wait under test is the Session's own and not the claim in
 * `ipc.ts` (which `src/ipc.hearGate.test.ts` holds to).
 */
import { afterEach, describe, expect, it, vi } from "vitest";
import { act, renderHook, waitFor } from "@testing-library/react";
import { DEFAULT_TEST_STATE, mockInvoke, setInvokeResponse } from "../../../test/mocks";

vi.mock("../../../ipc", async (importOriginal) => {
  const real = await importOriginal<typeof import("../../../ipc")>();
  const { invoke } = await import("@tauri-apps/api/core");
  return {
    ...real,
    loadSong: (transport: unknown, backing: unknown = null) => invoke("load_song", { transport, backing }),
  };
});

import { useSessionRun } from "./useSessionRun";
import type { SessionRunInput } from "./useSessionRun";
import type { MainView } from "../../main-window/MainHeader";
import { __resetHearHoldForTests, holdHear } from "../../../session/hearHold";

function mount() {
  setInvokeResponse("list_path_states", []);
  setInvokeResponse("list_path_takes", []);
  setInvokeResponse("list_exercise_ceilings", []);
  setInvokeResponse("plugin:store|get", () => [null, false]);
  const input = (): SessionRunInput => ({
    view: "session" as MainView,
    setView: vi.fn(),
    isPlaying: false,
    beat: null,
    state: DEFAULT_TEST_STATE,
    coach: {
      active: false,
      cardOpen: false,
      startSession: async () => {},
      endSession: async () => {},
      toggleCard: vi.fn(),
    },
    listening: true,
    startInput: vi.fn(async () => ({ device: "Scarlett 2i2 USB", fellBack: false })),
    stopInput: async () => {},
    jams: [],
  });
  const hook = renderHook((p: SessionRunInput) => useSessionRun(p), { initialProps: input() });
  return { ...hook, again: () => hook.rerender(input()) };
}

const loads = () => mockInvoke.mock.calls.filter(([c]) => c === "load_song");

afterEach(() => {
  __resetHearHoldForTests();
});

describe("useSessionRun: a Take's prepare and a \"Hear it\" preview", () => {
  it("does not load the Take's song before the preview's hold is released", async () => {
    __resetHearHoldForTests();
    mockInvoke.mockClear();
    const release = holdHear();
    const h = mount();
    await waitFor(() => expect(h.result.current.paths.length).toBeGreaterThan(0));
    const path = h.result.current.paths.find((p) => p.id === "alternate-picking")!;
    const step = path.steps[0];
    act(() => h.result.current.actions.playExercise(path, step, step.exercises[0]));
    h.again();
    await waitFor(() => expect(h.result.current.run.phase).toBe("ready"));
    await new Promise((r) => setTimeout(r, 300));
    expect(loads(), "the Take's song was loaded under the preview's late clear").toHaveLength(0);
    expect(h.result.current.prepared).toBe(false);
    release();
    await waitFor(() => expect(h.result.current.prepared).toBe(true));
    expect(loads().length).toBeGreaterThan(0);
  });
});
