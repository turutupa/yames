/**
 * Settings → Coach, the router's own Remove (leg c3d3g-ui, review c3d3bu M2,
 * L7, L8) and the status lines with the router (M3). The router's row exists
 * only when Rust offers it; here the loader's snapshot is fed by hand.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import { CoachSettingsSection } from "./CoachSettingsSection";
import type { ModelStatus } from "../../ipc.desktop";
import { setInvokeResponse } from "../../test/mocks";

const BYTES = 1_834_426_208;

const feed = vi.hoisted(() => ({
  router: null as null | { chosen: boolean; state: string; download: null | { phase: string }; status: { sizeBytes: number } },
  remove: null as unknown as ReturnType<typeof vi.fn>,
  /** The selector's rows, when a test needs a tier resident (e2e finding 15). */
  rows: null as null | { tier: string; name: string; state: string }[],
}));

vi.mock("../../hooks/useCoachModel", async (orig) => {
  const real = await orig<typeof import("../../hooks/useCoachModel")>();
  const loader = await import("../../hooks/coachLoader");
  return {
    ...real,
    useCoachModel: () => {
      const snap = loader.getCoachModelSnapshot();
      return { ...snap, router: feed.router, ...(feed.rows ? { rows: feed.rows.map((r) => ({ ...snap.rows[0], ...r })) } : {}) };
    },
    removeCoachRouter: (...args: unknown[]) => feed.remove(...args),
  };
});

const NOTHING = {
  brainReady: false,
  brainTier: null,
  brainFamily: null,
  brainSizeBytes: 0,
  voiceReady: false,
  voiceSizeBytes: 0,
  studioRecommended: true,
  standardRecommended: true,
  brainUpdateRecommended: false,
  freeBytes: 100e9,
} as ModelStatus;

function router(state: string, over: Partial<NonNullable<typeof feed.router>> = {}) {
  return { chosen: true, state, download: null, status: { sizeBytes: BYTES }, ...over };
}

function renderSection(over: Partial<Parameters<typeof CoachSettingsSection>[0]> = {}) {
  return render(
    <CoachSettingsSection
      coachBrainTier="off"
      setCoachBrainTier={vi.fn()}
      coachVoiceMode="silent"
      setCoachVoiceMode={vi.fn()}
      coachVoiceName="lessac"
      setCoachVoiceName={vi.fn()}
      coachVerbosity="default"
      setCoachVerbosity={vi.fn()}
      coachMode="default"
      setCoachMode={vi.fn()}
      coachStance="strict"
      setCoachStance={vi.fn()}
      modelStatus={NOTHING}
      setModelStatus={vi.fn()}
      modelDownloading={false}
      studioAvailable
      standardAvailable
      brainUpdateAvailable={false}
      availableVoices={[]}
      voiceDiagnostics={[]}
      jamCues={false}
      setJamCues={vi.fn()}
      onStartDownload={vi.fn()}
      onRequestDownload={vi.fn()}
      {...over}
    />,
  );
}

const removeButton = () => screen.getByTestId("coach-router-remove").querySelector<HTMLButtonElement>("button")!;

beforeEach(() => {
  feed.remove = vi.fn(async () => true);
});
afterEach(() => {
  cleanup();
  feed.router = null;
  feed.rows = null;
});

describe("Settings → Coach, the router's Remove", () => {
  it("not offered: no router line at all (today's Settings)", () => {
    renderSection();
    expect(screen.queryByTestId("coach-router-remove")).toBeNull();
  });

  it("disabled while it loads, warms up or unloads (an Off or a Remove pending); enabled when ready, failed or on disk (M2)", () => {
    for (const [state, disabled] of [
      ["loading", true],
      ["warming", true],
      ["unloading", true],
      ["ready", false],
      ["failed", false],
      ["onDisk", false],
      ["waiting", false],
    ] as const) {
      feed.router = router(state);
      renderSection();
      expect(removeButton().disabled, state).toBe(disabled);
      cleanup();
    }
  });

  it("a second press while a Remove is on its way does nothing", async () => {
    let done: (ok: boolean) => void = () => {};
    feed.remove = vi.fn(() => new Promise<boolean>((resolve) => (done = resolve)));
    feed.router = router("ready");
    renderSection();
    const button = removeButton();
    await act(async () => {
      fireEvent.click(button);
      fireEvent.click(button);
    });
    expect(feed.remove).toHaveBeenCalledTimes(1);
    await act(async () => done(true));
    expect(screen.queryByRole("alert")).toBeNull();
  });

  it("a failed Remove says so in its own words (L7)", async () => {
    feed.remove = vi.fn(async () => false);
    feed.router = router("onDisk", { chosen: false });
    renderSection();
    await act(async () => {
      fireEvent.click(removeButton());
    });
    expect(screen.getByRole("alert").textContent).toBe("Couldn't remove the Ask helper.");
  });
});

describe("Settings → Coach, the status lines with the router (M3)", () => {
  it("resident: the Ask helper is loaded; tips, notes and reports are rule-made; never 'Coach model running' or 'Reports: AI'", async () => {
    setInvokeResponse("get_coach_capabilities", () => ({
      llmCompiled: true,
      modelResident: true,
      loading: false,
      backend: "vulkan",
      modelName: "Qwen3 1.7B",
      loadError: null,
      brainDownloaded: false,
      tipsUseModel: false,
      rephraseP50Ms: null,
      modelRole: "router",
    }));
    feed.router = router("ready");
    renderSection();
    await act(async () => {
      for (let i = 0; i < 3; i++) await new Promise((resolve) => setTimeout(resolve, 0));
    });
    const text = document.body.textContent ?? "";
    expect(text).toContain("Ask helper loaded — Qwen3 1.7B on Vulkan");
    expect(text).toContain("It only helps Ask pick an answer · Tips, notes and reports: rule-made");
    expect(text).not.toContain("Coach model running");
    expect(text).not.toContain("Reports: AI");
  });

  // Review c3d3g L3.
  const settle = async () => {
    await act(async () => {
      for (let i = 0; i < 3; i++) await new Promise((resolve) => setTimeout(resolve, 0));
    });
  };
  const notResident = () => ({
    llmCompiled: true, modelResident: false, loading: false, backend: "vulkan", modelName: null, loadError: null,
    brainDownloaded: false, tipsUseModel: false, rephraseP50Ms: null,
  });

  it("chosen and on disk with no coach model: never 'No model downloaded'", async () => {
    setInvokeResponse("get_coach_capabilities", notResident);
    feed.router = router("waiting");
    renderSection();
    await settle();
    const text = document.body.textContent ?? "";
    expect(text).toContain("Ask helper chosen, not loaded — tips, notes and reports stay rule-made");
    expect(text).not.toContain("No model downloaded");
  });

  it("on disk and not chosen with no coach model: says the helper is there", async () => {
    setInvokeResponse("get_coach_capabilities", notResident);
    feed.router = router("onDisk", { chosen: false });
    renderSection();
    await settle();
    expect(document.body.textContent).toContain("No coach model downloaded — every note is the app's own. The Ask helper is on disk, not chosen");
  });

  it("not offered: today's 'No model downloaded'", async () => {
    setInvokeResponse("get_coach_capabilities", notResident);
    renderSection();
    await settle();
    expect(document.body.textContent).toContain("No model downloaded — every note is the app's own");
    // e2e finding 9: no model leaves the coach whole, not reduced to "short written tips".
    expect(document.body.textContent).not.toMatch(/written tips/);
  });

  it("loading the helper while a stock model is still resident: no line under it saying what the stock model writes", async () => {
    setInvokeResponse("get_coach_capabilities", () => ({
      ...notResident(), modelResident: true, modelName: "Qwen3 4B", brainDownloaded: true, tipsUseModel: true, modelRole: "stock",
    }));
    feed.router = router("loading");
    renderSection();
    await settle();
    const text = document.body.textContent ?? "";
    expect(text).toContain("Loading the Ask helper — tips, notes and reports stay rule-made");
    expect(text).not.toContain("Tips while you play (in English)");
  });

  // e2e finding 15: one name for one model. The stock Standard download's own
  // GGUF metadata says "Qwen3 4B Instruct Awq"; the list under it says
  // "Standard · Qwen3 4B · 2.5 GB".
  it("Standard loaded: the running line names it as the list does, never by the file's own metadata", async () => {
    setInvokeResponse("get_coach_capabilities", () => ({
      ...notResident(), backend: "cpu", modelResident: true, modelName: "Qwen3 4B Instruct Awq", brainDownloaded: true, tipsUseModel: false, modelRole: "stock",
    }));
    feed.rows = [
      { tier: "standard", name: "Qwen3 4B", state: "ready" },
      { tier: "full", name: "Qwen3 8B", state: "notDownloaded" },
    ];
    renderSection({ coachBrainTier: "standard" });
    await settle();
    const text = document.body.textContent ?? "";
    expect(text).toContain("Coach model running — Standard · Qwen3 4B on CPU");
    expect(text).not.toContain("Instruct Awq");
    expect(text).toContain("Tips while you play: the app's own · The tools' Listen notes: may be in its own words");
    expect(text).not.toMatch(/Reports: AI|instant templates/);
  });

  it("a resident stock model the loader cannot place in a tier keeps its own name, beside no tier's label", async () => {
    setInvokeResponse("get_coach_capabilities", () => ({
      ...notResident(), backend: "cpu", modelResident: true, modelName: "Some Other Model", brainDownloaded: true, tipsUseModel: false, modelRole: "stock",
    }));
    feed.rows = [
      { tier: "standard", name: "Qwen3 4B", state: "onDisk" },
      { tier: "full", name: "Qwen3 8B", state: "onDisk" },
    ];
    renderSection();
    await settle();
    const text = document.body.textContent ?? "";
    expect(text).toContain("Coach model running — Some Other Model on CPU");
    expect(text).not.toMatch(/running — (Standard|Studio)/);
  });

  it("during the helper's download, Update and Download voices wait with their own words, not 'Downloading…'", async () => {
    setInvokeResponse("get_coach_capabilities", notResident);
    feed.router = router("notDownloaded", { chosen: false, download: { phase: "running" } });
    renderSection({
      modelDownloading: true,
      brainUpdateAvailable: true,
      modelStatus: { ...NOTHING, brainReady: true, brainTier: "standard", voiceReady: false },
    });
    await settle();
    const update = screen.getByRole("button", { name: "Update" });
    const voices = screen.getByRole("button", { name: /Download voices/ });
    for (const b of [update, voices]) {
      expect(b).toBeDisabled();
      expect(b.getAttribute("title")).toBe("The Ask helper is downloading. One download at a time: this one can start when it finishes.");
    }
    expect(document.body.textContent).not.toContain("Downloading…");
    // Standard and Studio, disabled for the same reason, say it too (review c3d3j N5).
    expect(document.body.querySelectorAll("[data-tooltip^='The Ask helper is downloading']")).toHaveLength(2);
  });

  it("during a stock download they read 'Downloading…', as today", async () => {
    setInvokeResponse("get_coach_capabilities", notResident);
    renderSection({
      modelDownloading: true,
      brainUpdateAvailable: true,
      modelStatus: { ...NOTHING, brainReady: true, brainTier: "standard", voiceReady: false },
    });
    await settle();
    expect(screen.getAllByRole("button", { name: /Downloading…/ })).toHaveLength(2);
    expect(document.body.querySelector("[title^='The Ask helper is downloading']")).toBeNull();
  });
});
