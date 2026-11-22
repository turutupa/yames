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
}));

vi.mock("../../hooks/useCoachModel", async (orig) => {
  const real = await orig<typeof import("../../hooks/useCoachModel")>();
  const loader = await import("../../hooks/coachLoader");
  return {
    ...real,
    useCoachModel: () => ({ ...loader.getCoachModelSnapshot(), router: feed.router }),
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

function renderSection() {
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
});
