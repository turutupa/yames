import { describe, expect, it, vi } from "vitest";
import { storeLoad, storeSave } from "../ipc";
import { hasHardwareDirect3D } from "./webgl";
import { getStagePrefs, resetStagePrefsForTest, stagePrefsReady, wantsFlat } from "./prefs";

vi.mock("../ipc", () => ({ storeLoad: vi.fn(), storeSave: vi.fn(() => Promise.resolve()) }));
vi.mock("./webgl", () => ({ hasHardwareDirect3D: vi.fn() }));

describe("remembered slow pixel readbacks from previous versions", () => {
  it.each([
    { hardware: true, mode: "auto", flat: false },
    { hardware: true, mode: "off", flat: true },
    { hardware: false, mode: "auto", flat: true },
  ])("opens in the correct mode for $mode on Direct3D hardware=$hardware", async ({ hardware, mode, flat }) => {
    resetStagePrefsForTest();
    vi.mocked(storeSave).mockClear();
    vi.mocked(hasHardwareDirect3D).mockReturnValue(hardware);
    const saved: Record<string, unknown> = { "stage.forceFlat": true, "stage.slowStrikes": 2, "stage.neck3d": mode };
    vi.mocked(storeLoad).mockImplementation(async <T>(key: string) => saved[key] as T | undefined);
    await stagePrefsReady();
    expect(getStagePrefs()).toEqual({ neck3d: mode, forceFlat: !hardware });
    expect(wantsFlat()).toBe(flat);
    if (hardware) {
      expect(storeSave).toHaveBeenCalledWith("stage.forceFlat", false);
      expect(storeSave).toHaveBeenCalledWith("stage.slowStrikes", 0);
    } else {
      expect(storeSave).not.toHaveBeenCalled();
    }
  });
});
describe("the frame-time guard needs two slow launches (card #97)", () => {
  it("flattens one session on the first slow probe and remembers it only on the second", async () => {
    const { resetStagePrefsForTest, noteSlowProbe, noteFastProbe, getStagePrefs } = await import("./prefs");
    resetStagePrefsForTest();
    expect(noteSlowProbe().remembered).toBe(false);
    expect(getStagePrefs().forceFlat).toBe(true);
    expect(noteSlowProbe().remembered).toBe(true);
    resetStagePrefsForTest();
    noteSlowProbe();
    noteFastProbe();
    expect(noteSlowProbe().remembered).toBe(false);
  });
});
