/**
 * useCoachDownload and the router's download (leg c3d3g-rs, review finding 1).
 *
 * One transfer at a time: a stock download pressed outside the selector
 * (Settings, the wizard, "Update brain") is refused while the router's runs,
 * as the selector's rows refuse it. And a router transfer that Rust stopped
 * for a stock one anyway still ends as the router's pause: its row reads
 * "paused" with its bytes, nothing is stuck at "running", and the stock rows
 * keep their Download. The router's early failures land on its own row.
 */
import { describe, expect, it, beforeEach, afterEach } from "vitest";
import { act, renderHook, waitFor } from "@testing-library/react";
import { useCoachDownload } from "./useCoachDownload";
import {
  __resetCoachLoaderForTests,
  getCoachModelSnapshot,
  openCoachStartupGate,
  setCoachRouterDownload,
  startCoachRouterDownload,
} from "./coachLoader";
import type { RouterStatus } from "../ipc.desktop";
import { mockInvoke, mockListen, setInvokeResponse } from "../test/mocks";

const ROUTER_BYTES = 1_834_426_208;
const ROUTER_URL = "https://example.org/yames-router-1.7b-q8_0.gguf";

function routerStatus(over: Partial<RouterStatus> = {}): RouterStatus {
  return {
    onDisk: false,
    sizeBytes: 0,
    partialBytes: 0,
    downloadBytes: ROUTER_BYTES,
    checksumPinned: true,
    url: ROUTER_URL,
    catalogueVersion: "cv1-f62e7d931c557043",
    ...over,
  };
}

const NOTHING_ON_DISK = {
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
};

const startsOf = (component: string) =>
  mockInvoke.mock.calls.filter(([cmd, args]) => cmd === "start_model_download" && (args as { component?: string })?.component === component).length;

function fire(event: string, payload: unknown) {
  for (const [name, cb] of mockListen.mock.calls) {
    if (name === event) (cb as (e: { payload: unknown }) => void)({ payload });
  }
}

describe("useCoachDownload — the router's download (finding 1)", () => {
  let partial = 0;
  let next = 0;
  beforeEach(() => {
    __resetCoachLoaderForTests();
    partial = 0;
    next = 0;
    setInvokeResponse("get_coach_capabilities", () => ({ llmCompiled: true, modelResident: false, modelName: null, loadError: null }));
    setInvokeResponse("get_model_status", () => ({ ...NOTHING_ON_DISK, router: routerStatus({ partialBytes: partial, sizeBytes: partial }) }));
    setInvokeResponse("start_model_download", () => ++next);
  });
  afterEach(() => {
    __resetCoachLoaderForTests();
  });

  async function routerRunning() {
    const { result } = renderHook(() => useCoachDownload());
    await waitFor(() => expect(result.current.modelStatus).not.toBeNull());
    await act(async () => {
      await openCoachStartupGate();
    });
    await waitFor(() => expect(getCoachModelSnapshot().router?.canDownload).toBe(true));
    await act(async () => {
      expect(startCoachRouterDownload()).toBe(true);
    });
    await act(async () => {
      fire("model-download-progress", {
        component: "router", downloadedBytes: 600_000_000, totalBytes: ROUTER_BYTES, fraction: 0.33, done: false, stage: "transfer", generation: 1,
      });
    });
    expect(getCoachModelSnapshot().router?.download?.phase).toBe("running");
    return result;
  }

  it("Settings, the wizard and Update brain cannot start a stock download while the router's runs", async () => {
    const result = await routerRunning();
    expect(result.current.routerDownloading).toBe(true);
    await act(async () => {
      await result.current.handleStartDownload("standard");
    });
    expect(startsOf("brain")).toBe(0);
    expect(result.current.modelDownloading).toBe(false);
    expect(result.current.downloadingTier).toBeNull();
    expect(getCoachModelSnapshot().router?.download?.phase).toBe("running");
    expect(getCoachModelSnapshot().rows.every((r) => !r.canDownload)).toBe(true);
  });

  it("a refused press is said, never dropped: the confirm dialog closes and the bar says why (review c3d3g M1)", async () => {
    const result = await routerRunning();
    expect(result.current.downloadRefused).toBe(false);
    act(() => result.current.setPendingDownloadTier("standard"));
    await act(async () => {
      await result.current.handleStartDownload("standard");
    });
    expect(startsOf("brain")).toBe(0);
    expect(result.current.pendingDownloadTier).toBeNull();
    expect(result.current.downloadRefused).toBe(true);
    expect(result.current.downloadError).toBeNull();
    // The router's download stops: "wait for it" is no longer true.
    partial = 600_000_000;
    await act(async () => {
      fire("model-download-complete", { success: false, cancelled: true, discarded: false, component: "router", generation: 1 });
    });
    expect(result.current.downloadRefused).toBe(false);
  });

  it("a stopped router transfer's late word does not put a newer one back to paused (review c3d3g L1)", async () => {
    const result = await routerRunning();
    // Paused: the transfer numbered 1 ends, its bytes kept.
    partial = 600_000_000;
    await act(async () => {
      fire("model-download-complete", { success: false, cancelled: true, discarded: false, component: "router", generation: 1 });
    });
    await waitFor(() => expect(getCoachModelSnapshot().router?.canDownload).toBe(true));
    // Resume: Rust numbers the new transfer 2.
    await act(async () => {
      expect(startCoachRouterDownload()).toBe(true);
    });
    expect(startsOf("router")).toBe(2);
    // A late event of transfer 1 (as after a webview reload) is dropped...
    await act(async () => {
      fire("model-download-complete", { success: false, cancelled: true, discarded: false, component: "router", generation: 1 });
      fire("model-download-progress", {
        component: "router", downloadedBytes: 500_000_000, totalBytes: ROUTER_BYTES, fraction: 0.27, done: false, stage: "transfer", generation: 1,
      });
    });
    expect(getCoachModelSnapshot().router?.download?.phase).toBe("running");
    expect(getCoachModelSnapshot().router?.download?.downloadedBytes).not.toBe(500_000_000);
    // ...and transfer 2's own events are taken.
    await act(async () => {
      fire("model-download-progress", {
        component: "router", downloadedBytes: 700_000_000, totalBytes: ROUTER_BYTES, fraction: 0.38, done: false, stage: "transfer", generation: 2,
      });
    });
    expect(getCoachModelSnapshot().router?.download?.downloadedBytes).toBe(700_000_000);
    await act(async () => {
      fire("model-download-complete", { success: true, component: "router", generation: 2 });
    });
    expect(getCoachModelSnapshot().router?.download?.phase).not.toBe("running");
    expect(result.current.routerDownloading).toBe(false);
  });

  it("a router transfer Rust stopped for a stock download reads paused with its bytes; the stock rows keep their Download", async () => {
    const result = await routerRunning();
    // The race the refusal cannot see: the stock start reaches Rust while
    // the router's transfer is still running there (here: the loader has
    // already let go of it), and Rust pauses the router.
    act(() => setCoachRouterDownload(null));
    await act(async () => {
      await result.current.handleStartDownload("full", { select: false });
    });
    expect(startsOf("brain")).toBe(1);
    partial = 600_000_000;
    // The router's pause is numbered below the stock start: still the router's.
    await act(async () => {
      fire("model-download-complete", { success: false, cancelled: true, discarded: false, component: "router", generation: 1 });
    });
    await waitFor(() => expect(getCoachModelSnapshot().router?.download?.phase).toBe("paused"));
    expect(getCoachModelSnapshot().router?.download?.downloadedBytes).toBe(600_000_000);
    expect(result.current.downloadingTier).toBe("full");
    expect(result.current.downloadError).toBeNull();

    // The stock download ends (paused): nothing is left "running", and both
    // the stock rows and the router's row offer their Download / Resume.
    await act(async () => {
      fire("model-download-complete", { success: false, cancelled: true, component: "brain", generation: 2 });
    });
    expect(result.current.modelDownloading).toBe(false);
    expect(result.current.routerDownloading).toBe(false);
    const snap = getCoachModelSnapshot();
    expect(snap.rows.find((r) => r.tier === "standard")?.canDownload).toBe(true);
    expect(snap.router?.canDownload).toBe(true);
  });

  it("the router's early failures (no previous stop, no app folder) land on its row, not the stock tiers'", async () => {
    const result = await routerRunning();
    await act(async () => {
      fire("model-download-complete", {
        success: false, error: "the previous download is still stopping; try again in a moment", component: "router", generation: 1,
      });
    });
    expect(getCoachModelSnapshot().router?.download).toMatchObject({ phase: "failed", error: "the previous download is still stopping; try again in a moment" });
    expect(result.current.downloadError).toBeNull();
    expect(getCoachModelSnapshot().download).toBeNull();
    expect(result.current.routerDownloading).toBe(false);
  });
});
