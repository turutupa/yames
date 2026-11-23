import { describe, it, expect } from "vitest";
import { coachStatusLabel, coachTierLabel, withRouterState, withRouterTiers } from "./coachStatus";
import type { CoachCapabilities } from "../../ipc.desktop";

const caps = (over: Partial<CoachCapabilities> = {}): CoachCapabilities => ({
  llmCompiled: true,
  modelResident: false,
  loading: false,
  backend: "cpu",
  modelName: null,
  loadError: null,
  brainDownloaded: false,
  studioRecommended: true,
  standardRecommended: true,
  brainUpdateRecommended: false,
  tipsUseModel: false,
  rephraseP50Ms: null,
  ...over,
});

describe("coachStatusLabel", () => {
  it("renders nothing until capabilities have been fetched", () => {
    expect(coachStatusLabel(null, false)).toBeNull();
    expect(coachStatusLabel(null, true)).toBeNull();
  });

  it("says the build cannot run a model when the LLM isn't compiled in", () => {
    const label = coachStatusLabel(
      caps({ llmCompiled: false, backend: "none" }),
      false,
    );
    expect(label).toEqual({
      key: "settings.coach.statusTemplateBuild",
      tone: "info",
    });
  });

  // The regression T03 exists for: shipping binaries had no `coach-llm`
  // feature, so a user who downloaded 2.4 GB of weights must still be
  // told the build can't run them — never "active".
  it("still says template build when weights are downloaded but uncompiled", () => {
    const label = coachStatusLabel(
      caps({ llmCompiled: false, backend: "none" }),
      true,
    );
    expect(label?.key).toBe("settings.coach.statusTemplateBuild");
    expect(label?.tone).toBe("info");
  });

  // The model is deliberately not resident until a session starts, so
  // "downloaded, not loaded" is the normal resting state — a neutral
  // fact, not a warning about a wasted download.
  it("reports downloaded-but-not-loaded as a neutral resting state", () => {
    const label = coachStatusLabel(caps({ modelResident: false }), true);
    expect(label).toEqual({
      key: "settings.coach.statusReadyNotLoaded",
      tone: "info",
    });
  });

  // Weights the engine refuses are the one genuinely actionable case.
  it("warns about weights from a superseded family", () => {
    const label = coachStatusLabel(
      caps({ modelResident: false, brainUpdateRecommended: true }),
      true,
    );
    expect(label).toEqual({
      key: "settings.coach.statusLegacyWeights",
      tone: "warn",
    });
  });

  it("says warming up while a load is in flight", () => {
    const label = coachStatusLabel(
      caps({ loading: true, modelResident: false }),
      true,
    );
    expect(label).toEqual({
      key: "settings.coach.statusWarmingUp",
      tone: "info",
    });
  });

  it("reports nothing downloaded when the build is capable but has no weights", () => {
    const label = coachStatusLabel(caps({ modelResident: false }), false);
    expect(label).toEqual({
      key: "settings.coach.statusNoModel",
      tone: "info",
    });
  });

  // Item 8: the name comes from GGUF metadata, and the backend is
  // capitalised for display — the line used to read "model.bin on vulkan".
  it("names the model and backend when one is resident", () => {
    const label = coachStatusLabel(
      caps({ modelResident: true, modelName: "Qwen3 4B", backend: "vulkan" }),
      true,
    );
    expect(label).toEqual({
      key: "settings.coach.statusActive",
      params: { model: "Qwen3 4B", backend: "Vulkan" },
      tone: "ok",
    });
  });

  it("falls back to a generic model name when the backend didn't report one", () => {
    const label = coachStatusLabel(
      caps({ modelResident: true, modelName: null, backend: "metal" }),
      true,
    );
    expect(label?.params).toEqual({ model: "model", backend: "Metal" });
  });

  // Leg cpuchk: the load's own answer, not the compile-time backend.
  it("says CPU when a Vulkan build's model went to the CPU, and both when it went to both", () => {
    const on = (modelDevice: CoachCapabilities["modelDevice"]) =>
      coachStatusLabel(caps({ modelResident: true, modelName: "Qwen3 4B", backend: "vulkan", modelDevice }), true)?.params?.backend;
    expect(on("cpu")).toBe("CPU");
    expect(on("mixed")).toBe("Vulkan + CPU");
    expect(on("gpu")).toBe("Vulkan");
    expect(on(undefined)).toBe("Vulkan");
    expect(
      coachStatusLabel(caps({ modelResident: true, modelName: "R", backend: "vulkan", modelRole: "router", modelDevice: "cpu" }), true)?.params?.backend,
    ).toBe("CPU");
  });

  it("trusts residency over the on-disk flag", () => {
    // brainDownloaded is derived from a separate IPC that can lag a
    // load; a resident model wins so the line never regresses to
    // "not loaded" while the coach is actively generating.
    const label = coachStatusLabel(
      caps({ modelResident: true, modelName: "Qwen3 4B" }),
      false,
    );
    expect(label?.key).toBe("settings.coach.statusActive");
  });
});

describe("coachTierLabel", () => {
  it("says nothing without capabilities, without an LLM, or with nothing resident", () => {
    expect(coachTierLabel(null)).toBeNull();
    expect(coachTierLabel(caps({ llmCompiled: false }))).toBeNull();
    // Weights on disk but not loaded: the line above already says so, and
    // there is no routing decision to report yet.
    expect(coachTierLabel(caps({ modelResident: false, brainDownloaded: true }))).toBeNull();
  });

  it("says every tier uses the model when tips are fast enough", () => {
    const label = coachTierLabel(
      caps({ modelResident: true, tipsUseModel: true, rephraseP50Ms: 310 }),
    );
    expect(label).toEqual({ key: "settings.coach.tiersAllModel", tone: "ok" });
  });

  // The dishonesty T04b removes: this machine reports backend "vulkan"
  // because that is the compile-time feature string, but has no usable
  // GPU, so tips are templates. "AI brain active on vulkan" alone would
  // be true and still mislead.
  it("admits tips are templates on a vulkan build with no usable GPU", () => {
    const label = coachTierLabel(
      caps({
        modelResident: true,
        backend: "vulkan",
        tipsUseModel: false,
        rephraseP50Ms: 3830,
      }),
    );
    expect(label).toEqual({
      key: "settings.coach.tiersTipsTemplateMeasured",
      params: { seconds: "3.8" },
      tone: "info",
    });
  });

  it("omits the number until a rephrase has actually been measured", () => {
    const label = coachTierLabel(
      caps({ modelResident: true, tipsUseModel: false, rephraseP50Ms: null }),
    );
    expect(label).toEqual({
      key: "settings.coach.tiersTipsTemplate",
      params: undefined,
      tone: "info",
    });
  });
});

describe("the router (Ask helper) resident or loading (leg c3d3g-ui, review c3d3bu M3)", () => {
  const routerCaps = caps({ modelResident: true, backend: "vulkan", modelName: "Qwen3 1.7B", modelRole: "router", tipsUseModel: false, rephraseP50Ms: 900 });

  it("resident: the Ask helper is loaded, never 'Coach model running'", () => {
    expect(coachStatusLabel(routerCaps, true)).toEqual({
      key: "settings.coach.statusRouterActive",
      params: { model: "Qwen3 1.7B", backend: "Vulkan" },
      tone: "ok",
    });
  });

  it("resident: tips, notes and reports are rule-made, never 'Reports: AI'", () => {
    expect(coachTierLabel(routerCaps)).toEqual({ key: "settings.coach.tiersRouter", tone: "info" });
  });

  it("a stock model resident: the lines are as before", () => {
    expect(coachStatusLabel(caps({ modelResident: true, backend: "vulkan", modelName: "Qwen3 4B", modelRole: "stock" }), true)?.key).toBe("settings.coach.statusActive");
    expect(coachTierLabel(caps({ modelResident: true, modelRole: "stock", tipsUseModel: true }))?.key).toBe("settings.coach.tiersAllModel");
  });

  it("one name for one model (e2e finding 15): the tier's name when the loader holds a tier, else the file's own", () => {
    const stock = caps({ modelResident: true, backend: "cpu", modelName: "Qwen3 4B Instruct Awq", modelRole: "stock" });
    expect(coachStatusLabel(stock, true, { stock: "Standard · Qwen3 4B" })?.params?.model).toBe("Standard · Qwen3 4B");
    expect(coachStatusLabel(stock, true, { stock: null })?.params?.model).toBe("Qwen3 4B Instruct Awq");
    expect(coachStatusLabel(routerCaps, true, { stock: "Standard · Qwen3 4B", router: "Qwen3 1.7B" })?.params?.model).toBe("Qwen3 1.7B");
  });

  it("chosen and loading: names the helper, not a coach model with written tips until it is ready", () => {
    const warming = { key: "settings.coach.statusWarmingUp", tone: "info" as const };
    expect(withRouterState(warming, { chosen: true, state: "loading" })).toEqual({ key: "settings.coach.statusRouterLoading", tone: "info" });
    expect(withRouterState({ key: "settings.coach.statusOnDiskOff", tone: "info" }, { chosen: true, state: "loading" })?.key).toBe("settings.coach.statusRouterLoading");
    // Not chosen, or not offered: as before.
    expect(withRouterState(warming, { chosen: false, state: "onDisk" })).toBe(warming);
    expect(withRouterState(warming, null)).toBe(warming);
    expect(withRouterState(null, { chosen: true, state: "loading" })).toBeNull();
  });

  // Review c3d3g L3.
  const noModel = { key: "settings.coach.statusNoModel", tone: "info" as const };
  it("chosen and on disk, no coach model: never 'No model downloaded'", () => {
    for (const state of ["waiting", "failed", "ready", "warming", "unloading"]) {
      expect(withRouterState(noModel, { chosen: true, state })).toEqual({ key: "settings.coach.statusRouterChosen", tone: "info" });
    }
    // Chosen but its file is gone, or not on this device: nothing is downloaded, as said.
    expect(withRouterState(noModel, { chosen: true, state: "notDownloaded" })).toBe(noModel);
    expect(withRouterState(noModel, { chosen: true, state: "notOnThisDevice" })).toBe(noModel);
  });

  it("on disk and not chosen, no coach model: says the helper is there", () => {
    expect(withRouterState(noModel, { chosen: false, state: "onDisk" })).toEqual({ key: "settings.coach.statusNoCoachModel", tone: "info" });
    expect(withRouterState(noModel, { chosen: false, state: "notDownloaded" })).toBe(noModel);
    // Not offered (no router row): today's line.
    expect(withRouterState(noModel, null)).toBe(noModel);
    expect(withRouterState(noModel, undefined)).toBe(noModel);
  });

  it("a stock line is left alone whatever the router does", () => {
    const ready = { key: "settings.coach.statusReadyNotLoaded", tone: "info" as const };
    expect(withRouterState(ready, { chosen: false, state: "onDisk" })).toBe(ready);
    expect(withRouterState(ready, { chosen: true, state: "waiting" })).toBe(ready);
  });

  it("no 'Tips and reports both use the AI' under the helper's loading or not-loaded line", () => {
    const allModel = coachTierLabel(caps({ modelResident: true, modelRole: "stock", tipsUseModel: true }));
    expect(allModel?.key).toBe("settings.coach.tiersAllModel");
    expect(withRouterTiers(allModel, { key: "settings.coach.statusRouterLoading", tone: "info" })).toBeNull();
    expect(withRouterTiers(allModel, { key: "settings.coach.statusRouterChosen", tone: "info" })).toBeNull();
    // A resident helper keeps its own line; every other status keeps today's.
    const routerTiers = coachTierLabel(routerCaps);
    expect(withRouterTiers(routerTiers, coachStatusLabel(routerCaps, true))).toBe(routerTiers);
    expect(withRouterTiers(allModel, { key: "settings.coach.statusActive", tone: "ok" })).toBe(allModel);
    expect(withRouterTiers(allModel, null)).toBe(allModel);
  });
});
