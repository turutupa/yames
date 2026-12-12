/**
 * The practice view a player gets (w3-neck, 2026-12-09): the Runway by default
 * on a desktop, a stored choice kept, and nothing written but a choice.
 */
import { afterEach, describe, expect, it, vi } from "vitest";
import { act, renderHook, waitFor } from "@testing-library/react";
import { load } from "@tauri-apps/plugin-store";
import { DEFAULT_TEST_STATE, setInvokeResponse } from "../../../test/mocks";
import type { MainView } from "../../main-window/MainHeader";
import { useSessionRun } from "./useSessionRun";

type Store = { get: ReturnType<typeof vi.fn>; set: ReturnType<typeof vi.fn> };

async function storeWith(view: unknown | Error) {
  const store = (await load("settings.json")) as unknown as Store;
  store.get.mockImplementation(async (key: string) => {
    if (key !== "practiceView") return undefined;
    if (view instanceof Error) throw view;
    return view;
  });
  store.set.mockClear();
  return store;
}

function mount() {
  setInvokeResponse("list_path_states", [{ pathId: "alternate-picking", startedAt: 1, updatedAt: 1 }]);
  setInvokeResponse("list_path_takes", []);
  setInvokeResponse("list_exercise_ceilings", []);
  const view: MainView = "today";
  return renderHook(() =>
    useSessionRun({
      view,
      setView: vi.fn(),
      isPlaying: false,
      beat: null,
      state: DEFAULT_TEST_STATE,
      coach: { active: false, cardOpen: false, startSession: async () => {}, endSession: async () => {}, toggleCard: vi.fn() },
      listening: false,
      startInput: async () => ({ device: "mic", fellBack: false }),
      jams: [],
      preload: true,
    }),
  );
}

const wroteView = (store: Store) => store.set.mock.calls.some(([key]) => key === "practiceView");

afterEach(async () => {
  const store = (await load("settings.json")) as unknown as Store;
  store.get.mockReset();
  store.get.mockResolvedValue(undefined);
});

describe("the practice view a player gets", () => {
  it.each([
    { stored: undefined, view: "runway", why: "never chose: the Runway" },
    { stored: "highway", view: "runway", why: "a value this build does not know: never chose" },
    { stored: "neck", view: "neck", why: "chose the Neck: kept" },
    { stored: "tab", view: "tab", why: "chose the Tab: kept" },
    { stored: "runway", view: "runway", why: "chose the Runway: kept" },
  ])("stored $stored ($why)", async ({ stored, view }) => {
    const store = await storeWith(stored);
    const h = mount();
    await waitFor(() => expect(store.get).toHaveBeenCalledWith("practiceView"));
    await act(async () => {});
    expect(h.result.current.practiceView).toBe(view);
    // Reading the choice never writes one.
    expect(wroteView(store)).toBe(false);
  });

  it("a store that fails to answer shows the default and writes nothing over the player's choice", async () => {
    const store = await storeWith(new Error("store down"));
    const h = mount();
    await waitFor(() => expect(store.get).toHaveBeenCalledWith("practiceView"));
    await act(async () => {});
    expect(h.result.current.practiceView).toBe("runway");
    expect(wroteView(store)).toBe(false);
  });

  it("a choice is written when the player makes one", async () => {
    const store = await storeWith(undefined);
    const h = mount();
    await waitFor(() => expect(store.get).toHaveBeenCalledWith("practiceView"));
    act(() => h.result.current.setPracticeView("neck"));
    await waitFor(() => expect(store.set).toHaveBeenCalledWith("practiceView", "neck"));
    expect(h.result.current.practiceView).toBe("neck");
  });
});
