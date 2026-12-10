import { describe, expect, it, vi } from "vitest";
import { storeLoad, storeSave } from "../ipc";
import { hasHardwareDirect3D } from "./webgl";
import { getStagePrefs, noteSlowProbe, readNeck3d, resetStagePrefsForTest, setNeck3d, stagePrefsLoaded, stagePrefsReady, wantsFlat } from "./prefs";

vi.mock("../ipc", () => ({ storeLoad: vi.fn(), storeSave: vi.fn(() => Promise.resolve()) }));
vi.mock("./webgl", () => ({ hasHardwareDirect3D: vi.fn() }));

describe("remembered slow pixel readbacks from previous versions", () => {
  it.each([
    { hardware: true, mode: "auto", flat: false },
    { hardware: true, mode: "on", flat: false },
    { hardware: true, mode: "off", flat: true },
    { hardware: false, mode: "auto", flat: true },
  ])("opens in the correct mode for $mode on Direct3D hardware=$hardware", async ({ hardware, mode, flat }) => {
    resetStagePrefsForTest();
    vi.mocked(storeSave).mockClear();
    vi.mocked(hasHardwareDirect3D).mockReturnValue(hardware);
    const saved: Record<string, unknown> = { "stage.forceFlat": true, "stage.slowStrikes": 2, "stage.neck3d": mode };
    vi.mocked(storeLoad).mockImplementation(async <T>(key: string) => saved[key] as T | undefined);
    await stagePrefsReady();
    expect(getStagePrefs()).toEqual({ neck3d: readNeck3d(mode), forceFlat: !hardware });
    expect(wantsFlat()).toBe(flat);
    if (hardware) {
      expect(storeSave).toHaveBeenCalledWith("stage.forceFlat", false);
      expect(storeSave).toHaveBeenCalledWith("stage.slowStrikes", 0);
      expect(storeSave).toHaveBeenCalledWith("stage.d3dRetryDone", true);
    } else {
      expect(storeSave).not.toHaveBeenCalled();
    }
  });
});
describe("the Direct3D erase is a one-time cleanup (review fw-neckperf F2)", () => {
  it("keeps a flat neck the step-down remembered after the old verdicts were forgotten", async () => {
    vi.mocked(hasHardwareDirect3D).mockReturnValue(true);
    const saved: Record<string, unknown> = { "stage.forceFlat": true, "stage.slowStrikes": 2, "stage.neck3d": "auto", "stage.d3dRetryDone": true };
    vi.mocked(storeLoad).mockImplementation(async <T>(key: string) => saved[key] as T | undefined);
    resetStagePrefsForTest();
    vi.mocked(storeSave).mockClear();
    await stagePrefsReady();
    expect(getStagePrefs()).toEqual({ neck3d: "on", forceFlat: true });
    expect(storeSave).not.toHaveBeenCalled();
  });

  it("counts strikes on Direct3D hardware across launches once the cleanup is done", async () => {
    vi.mocked(hasHardwareDirect3D).mockReturnValue(true);
    const saved: Record<string, unknown> = { "stage.slowStrikes": 1, "stage.d3dRetryDone": true };
    vi.mocked(storeLoad).mockImplementation(async <T>(key: string) => saved[key] as T | undefined);
    resetStagePrefsForTest();
    vi.mocked(storeSave).mockClear();
    await stagePrefsReady();
    expect(noteSlowProbe().remembered).toBe(true);
    expect(storeSave).toHaveBeenCalledWith("stage.forceFlat", true);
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

describe("the 3D neck is an opt-in (w3-neck): flat unless the player asked", () => {
  const load = (saved: Record<string, unknown>) =>
    vi.mocked(storeLoad).mockImplementation(async <T>(key: string) => saved[key] as T | undefined);

  it.each([
    { stored: undefined, mode: "off", flat: true, why: "never chose: the new default" },
    { stored: "off", mode: "off", flat: true, why: "chose the flat neck" },
    { stored: "auto", mode: "on", flat: false, why: "an older build's Auto, only ever written by switching the row back on" },
    { stored: "on", mode: "on", flat: false, why: "opted in" },
    { stored: "3d-please", mode: "off", flat: true, why: "a value this build does not know" },
  ])("stored $stored ($why): $mode", async ({ stored, mode, flat }) => {
    vi.mocked(hasHardwareDirect3D).mockReturnValue(false);
    load(stored === undefined ? {} : { "stage.neck3d": stored });
    resetStagePrefsForTest();
    vi.mocked(storeSave).mockClear();
    expect(wantsFlat()).toBe(true); // before the store answers: flat, never a 3D frame first
    expect(stagePrefsLoaded()).toBe(false);
    await stagePrefsReady();
    expect(stagePrefsLoaded()).toBe(true);
    expect(getStagePrefs()).toEqual({ neck3d: mode, forceFlat: false });
    expect(wantsFlat()).toBe(flat);
    // Reading never writes the choice: only the player's own does.
    expect(storeSave).not.toHaveBeenCalledWith("stage.neck3d", expect.anything());
  });

  it("a store that fails to answer is the flat neck, and nothing is written", async () => {
    vi.mocked(hasHardwareDirect3D).mockReturnValue(false);
    vi.mocked(storeLoad).mockImplementation(() => Promise.reject(new Error("store down")));
    resetStagePrefsForTest();
    vi.mocked(storeSave).mockClear();
    await stagePrefsReady();
    expect(stagePrefsLoaded()).toBe(true);
    expect(getStagePrefs()).toEqual({ neck3d: "off", forceFlat: false });
    expect(wantsFlat()).toBe(true);
    expect(storeSave).not.toHaveBeenCalled();
  });

  it.each([
    { neck3d: "on", forceFlat: false, flat: false },
    { neck3d: "on", forceFlat: true, flat: true },
    { neck3d: "off", forceFlat: false, flat: true },
    { neck3d: "off", forceFlat: true, flat: true },
  ] as const)("neck3d $neck3d with forceFlat $forceFlat: flat $flat", ({ neck3d, forceFlat, flat }) => {
    expect(wantsFlat({ neck3d, forceFlat })).toBe(flat);
  });

  it("a slow probe or the Direct3D cleanup never turns the 3D neck on for a player who did not ask", async () => {
    vi.mocked(hasHardwareDirect3D).mockReturnValue(true);
    load({ "stage.forceFlat": true, "stage.slowStrikes": 2 });
    resetStagePrefsForTest();
    vi.mocked(storeSave).mockClear();
    await stagePrefsReady();
    // The old Direct3D verdict is forgotten (forceFlat false), and still the neck is flat: nobody asked for 3D.
    expect(getStagePrefs()).toEqual({ neck3d: "off", forceFlat: false });
    expect(wantsFlat()).toBe(true);
    expect(storeSave).not.toHaveBeenCalledWith("stage.neck3d", expect.anything());
    noteSlowProbe();
    expect(wantsFlat()).toBe(true);
  });

  it("switching the row on writes \"on\"", () => {
    resetStagePrefsForTest();
    vi.mocked(storeSave).mockClear();
    setNeck3d("on");
    expect(wantsFlat()).toBe(false);
    expect(storeSave).toHaveBeenCalledWith("stage.neck3d", "on");
  });
});
