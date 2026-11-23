/**
 * The coach model's one owner (ms1): the player's choice, and the model's
 * life that follows it. Every transition of the state machine, the Take
 * that defers a load, a pick or Off during a load, a failure that never
 * loops, and the download rows of the selector.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  __resetCoachLoaderForTests,
  cancelCoachModelDownload,
  coachLoadPending,
  coachMayReword,
  coachResident,
  coachResidentMay,
  getCoachModelSnapshot,
  openCoachStartupGate,
  pauseCoachModelDownload,
  registerCoachDownloadPort,
  restoreCoachModelChoice,
  retryCoachModel,
  setCoachModelChoice,
  setCoachModelDisk,
  setCoachModelDownload,
  setCoachTakeRunning,
  startCoachModelDownload,
  cancelCoachRouterDownload,
  pauseCoachRouterDownload,
  removeCoachRouter,
  setCoachRouterDownload,
  startCoachRouterDownload,
} from "./coachLoader";
import { setCoachSessionBusy } from "./coachLoadGate";
import i18n from "../i18n";
import { __setRouterLangsForTests } from "../coach/ask/routerModel";
import type { ModelStatus, RouterStatus } from "../ipc.desktop";
import type { ModelTier } from "../types";
import { mockInvoke, setInvokeResponse } from "../test/mocks";

const calls = (command: string) => mockInvoke.mock.calls.filter(([cmd]) => cmd === command).length;

function disk(over: Partial<ModelStatus> = {}): ModelStatus {
  return {
    brainReady: true,
    brainTier: "standard",
    brainFamily: "qwen3",
    brainSizeBytes: 2_497_280_256,
    voiceReady: true,
    voiceSizeBytes: 0,
    studioRecommended: true,
    standardRecommended: true,
    brainUpdateRecommended: false,
    ...over,
  } as ModelStatus;
}

const NOTHING_ON_DISK = disk({ brainReady: false, brainTier: null, brainFamily: null, brainSizeBytes: 0 });

/** What an ms2 backend reports: each tier on its own, and the free space. */
function tiered(o: {
  onDisk?: ModelTier[];
  legacy?: ModelTier[];
  partial?: Partial<Record<ModelTier, number>>;
  freeBytes?: number | null;
} = {}): ModelStatus {
  const onDisk = o.onDisk ?? [];
  const sizes: Record<ModelTier, number> = { standard: 2_497_280_256, full: 5_027_783_488 };
  const tiers = (["standard", "full"] as const).map((tier) => ({
    tier,
    onDisk: onDisk.includes(tier),
    sizeBytes: onDisk.includes(tier) ? sizes[tier] : 0,
    family: onDisk.includes(tier) ? (o.legacy?.includes(tier) ? "legacy" : "qwen3") : null,
    updateRecommended: !!o.legacy?.includes(tier),
    partialBytes: o.partial?.[tier] ?? 0,
    downloadBytes: sizes[tier],
    checksumPinned: true,
  }));
  return disk({
    brainReady: onDisk.length > 0,
    brainTier: onDisk[0] ?? null,
    brainFamily: onDisk.length ? "qwen3" : null,
    brainSizeBytes: tiers.reduce((n, t) => n + t.sizeBytes, 0),
    brainUpdateRecommended: !!o.legacy?.length,
    tiers,
    freeBytes: o.freeBytes === undefined ? 100e9 : o.freeBytes,
  });
}

function caps(over: Record<string, unknown> = {}) {
  return () => ({
    llmCompiled: true,
    modelResident: false,
    loading: false,
    backend: "vulkan",
    modelName: "Qwen3 4B",
    loadError: null,
    brainDownloaded: true,
    studioRecommended: true,
    standardRecommended: true,
    brainUpdateRecommended: false,
    ...over,
  });
}

/** A `load_coach_model` the test finishes by hand. */
function heldLoad() {
  let finish: (ok: boolean) => void = () => {};
  setInvokeResponse(
    "load_coach_model",
    () =>
      new Promise<boolean>((resolve) => {
        finish = resolve;
      }),
  );
  return (ok: boolean) => finish(ok);
}

const flush = async () => {
  for (let i = 0; i < 4; i++) await new Promise((r) => setTimeout(r, 0));
};

const state = () => getCoachModelSnapshot().state;
const row = (tier: ModelTier) => getCoachModelSnapshot().rows.find((r) => r.tier === tier)!;

beforeEach(() => {
  __resetCoachLoaderForTests();
  setInvokeResponse("get_coach_capabilities", caps());
  setInvokeResponse("load_coach_model", () => true);
});

afterEach(() => {
  __resetCoachLoaderForTests();
});

describe("the choice and the model's life", () => {
  it("is off by default and loads nothing", async () => {
    setCoachModelDisk(disk(), 32_768);
    await openCoachStartupGate();
    await flush();
    expect(state()).toBe("off");
    expect(calls("load_coach_model")).toBe(0);
  });

  it("waits for the startup gate, then loads the chosen model once and keeps it", async () => {
    setCoachModelDisk(disk(), 32_768);
    setCoachModelChoice("standard");
    await flush();
    // Before first paint: chosen, on disk, not loading.
    expect(state()).toBe("waiting");
    expect(calls("load_coach_model")).toBe(0);

    const finish = heldLoad();
    await openCoachStartupGate();
    await flush();
    expect(state()).toBe("loading");
    expect(coachLoadPending()).toBe(true);
    finish(true);
    await flush();
    expect(state()).toBe("ready");
    expect(coachResident()).toBe(true);
    expect(calls("load_coach_model")).toBe(1);

    // Anything else that reconciles leaves it alone.
    setCoachModelDisk(disk(), 32_768);
    setCoachTakeRunning(true);
    setCoachTakeRunning(false);
    await flush();
    expect(calls("load_coach_model")).toBe(1);
    expect(calls("unload_coach_model")).toBe(0);
  });

  it("never starts a load while a Take runs: it waits for the Take to end", async () => {
    setCoachModelDisk(disk(), 32_768);
    setCoachModelChoice("standard");
    setCoachTakeRunning(true);
    await openCoachStartupGate();
    await flush();
    expect(state()).toBe("waiting");
    expect(calls("load_coach_model")).toBe(0);

    setCoachTakeRunning(false);
    await flush();
    expect(calls("load_coach_model")).toBe(1);
    expect(state()).toBe("ready");
  });

  it("lets a load already in flight run on when a Take starts", async () => {
    setCoachModelDisk(disk(), 32_768);
    setCoachModelChoice("standard");
    const finish = heldLoad();
    await openCoachStartupGate();
    await flush();
    setCoachTakeRunning(true);
    finish(true);
    await flush();
    expect(state()).toBe("ready");
    expect(calls("unload_coach_model")).toBe(0);
  });

  it("Rust's hold follows a Take and a Session, sticky, from the startup gate on; a load in flight runs on (c3d3a, review M1)", async () => {
    const holds = () =>
      mockInvoke.mock.calls.filter(([cmd]) => cmd === "set_coach_hold").map(([, args]) => (args as { held: boolean }).held);
    setCoachModelDisk(disk(), 32_768);
    setCoachModelChoice("standard");
    // Before the gate no load can exist: nothing is sent.
    setCoachTakeRunning(true);
    setCoachTakeRunning(false);
    await flush();
    expect(holds()).toEqual([]);
    const finish = heldLoad();
    await openCoachStartupGate();
    await flush();
    expect(holds()).toEqual([false]);
    expect(coachLoadPending()).toBe(true);
    setCoachTakeRunning(true);
    expect(holds()).toEqual([false, true]);
    // Still held while the Session runs after the click stops; one change, one message.
    setCoachSessionBusy(true);
    setCoachTakeRunning(false);
    expect(holds()).toEqual([false, true]);
    finish(true);
    await flush();
    // The load itself ran on.
    expect(state()).toBe("ready");
    expect(calls("unload_coach_model")).toBe(0);
    setCoachSessionBusy(false);
    expect(holds()).toEqual([false, true, false]);
  });

  it("the hold's messages are numbered upward, and a failed one is sent again once (c3d3a, re-read L2)", async () => {
    const sent = () =>
      mockInvoke.mock.calls.filter(([cmd]) => cmd === "set_coach_hold").map(([, args]) => args as { held: boolean; seq: number });
    let fail = 1;
    setInvokeResponse("set_coach_hold", () => (fail-- > 0 ? Promise.reject(new Error("boom")) : null));
    setCoachModelDisk(disk(), 32_768);
    await openCoachStartupGate();
    await flush();
    // The first failed and was resent.
    expect(sent().map((m) => m.held)).toEqual([false, false]);
    setCoachTakeRunning(true);
    setCoachTakeRunning(false);
    await flush();
    const seqs = sent().map((m) => m.seq);
    expect(sent().map((m) => m.held)).toEqual([false, false, true, false]);
    expect([...seqs].sort((a, b) => a - b)).toEqual(seqs);
    expect(new Set(seqs).size).toBe(seqs.length);
    // One page id for the page's life (third read L2b).
    const pages = new Set(mockInvoke.mock.calls.filter(([cmd]) => cmd === "set_coach_hold").map(([, args]) => (args as { page: number }).page));
    expect(pages.size).toBe(1);
    expect([...pages][0]).toBeGreaterThan(0);
  });

  it("a cold router (its warm-up owed) is not asked, and not a model for anything else either (c3d3a, review L3)", async () => {
    setCoachModelDisk(disk(), 32_768);
    setCoachModelChoice("standard");
    setInvokeResponse("get_coach_capabilities", caps({ modelResident: true, modelRole: "router", routerCatalogue: "cv1-0", routerCold: true }));
    await openCoachStartupGate();
    await flush();
    expect(coachResidentMay({ kind: "choice" })).toBe(false);
    expect(coachMayReword()).toBe(false);
  });

  it("with the router resident nothing rewords the coach's lines; a stock model does (c3d3a)", async () => {
    setCoachModelDisk(disk(), 32_768);
    setCoachModelChoice("standard");
    setInvokeResponse("get_coach_capabilities", caps({ modelResident: true, modelRole: "router", routerCatalogue: "cv1-0" }));
    await openCoachStartupGate();
    await flush();
    expect(coachResident()).toBe(true);
    expect(coachMayReword()).toBe(false);
    expect(coachResidentMay({ kind: "generate", gen: "summary" })).toBe(false);
    __resetCoachLoaderForTests();
    setInvokeResponse("get_coach_capabilities", caps({ modelResident: true, modelRole: "stock" }));
    setCoachModelDisk(disk(), 32_768);
    setCoachModelChoice("standard");
    await openCoachStartupGate();
    await flush();
    expect(coachMayReword()).toBe(true);
    // An older Rust side that names no role: a stock model.
    __resetCoachLoaderForTests();
    setInvokeResponse("get_coach_capabilities", caps({ modelResident: true }));
    setCoachModelDisk(disk(), 32_768);
    setCoachModelChoice("standard");
    await openCoachStartupGate();
    await flush();
    expect(coachMayReword()).toBe(true);
  });

  it("Off during a load unloads once the load returns, and deletes nothing", async () => {
    setCoachModelDisk(disk(), 32_768);
    setCoachModelChoice("standard");
    const finish = heldLoad();
    await openCoachStartupGate();
    await flush();
    setCoachModelChoice("off");
    await flush();
    // One call at a time: nothing is sent to Rust until the load answers.
    expect(calls("unload_coach_model")).toBe(0);
    finish(true);
    await flush();
    expect(calls("unload_coach_model")).toBe(1);
    expect(calls("delete_models")).toBe(0);
    expect(state()).toBe("off");
    expect(coachResident()).toBe(false);
  });

  it("a pick during a load is settled when the load returns", async () => {
    setCoachModelDisk(disk(), 32_768);
    setCoachModelChoice("standard");
    const finish = heldLoad();
    await openCoachStartupGate();
    await flush();
    // Off and back again while Rust is still loading: nothing to undo.
    setCoachModelChoice("off");
    setCoachModelChoice("standard");
    finish(true);
    await flush();
    expect(state()).toBe("ready");
    expect(calls("load_coach_model")).toBe(1);
    expect(calls("unload_coach_model")).toBe(0);
  });

  it("picking a model that is not on disk unloads the resident one rather than keep the wrong one", async () => {
    setCoachModelDisk(disk(), 32_768);
    setCoachModelChoice("standard");
    await openCoachStartupGate();
    await flush();
    expect(state()).toBe("ready");
    setCoachModelChoice("full");
    await flush();
    expect(calls("unload_coach_model")).toBe(1);
    expect(state()).toBe("notDownloaded");
  });

  it("a failed load says so and never loops; Retry tries once more", async () => {
    setInvokeResponse("load_coach_model", () => false);
    setInvokeResponse("get_coach_capabilities", caps({ loadError: "legacy weights" }));
    setCoachModelDisk(disk(), 32_768);
    setCoachModelChoice("standard");
    await openCoachStartupGate();
    await flush();
    expect(state()).toBe("failed");
    expect(getCoachModelSnapshot().failure).toBe("legacy weights");
    expect(calls("load_coach_model")).toBe(1);

    // Every other input reconciles; none of them tries again.
    setCoachTakeRunning(true);
    setCoachTakeRunning(false);
    setCoachModelDisk(disk(), 32_768);
    await flush();
    expect(calls("load_coach_model")).toBe(1);

    setInvokeResponse("load_coach_model", () => true);
    retryCoachModel();
    await flush();
    expect(calls("load_coach_model")).toBe(2);
    expect(state()).toBe("ready");
  });

  it("a rejected load is a failure, not a crash", async () => {
    setInvokeResponse("load_coach_model", () => Promise.reject(new Error("boom")));
    setCoachModelDisk(disk(), 32_768);
    setCoachModelChoice("standard");
    await openCoachStartupGate();
    await flush();
    expect(state()).toBe("failed");
    expect(coachLoadPending()).toBe(false);
  });

  it("adopts a model Rust already holds (a reloaded webview) without loading it again", async () => {
    setInvokeResponse("is_coach_loaded", () => true);
    setCoachModelDisk(disk(), 32_768);
    setCoachModelChoice("standard");
    await openCoachStartupGate();
    await flush();
    expect(state()).toBe("ready");
    expect(calls("load_coach_model")).toBe(0);
  });

  it("does not drop a resident model before the disk has been read", async () => {
    setInvokeResponse("is_coach_loaded", () => true);
    setCoachModelChoice("standard");
    await openCoachStartupGate();
    await flush();
    expect(calls("unload_coach_model")).toBe(0);
    expect(coachResident()).toBe(true);
  });
});

describe("what each row says", () => {
  it("too little memory is a warning, never a lock: the saved choice still loads (review 1)", async () => {
    // Before the selector a saved tier loaded whatever the RAM; it still must.
    setCoachModelDisk(disk({ standardRecommended: false, studioRecommended: false }), 4_096);
    setCoachModelChoice("standard");
    await openCoachStartupGate();
    await flush();
    expect(row("standard").lowMemory).toBe(true);
    expect(row("standard").state).toBe("ready");
    expect(calls("load_coach_model")).toBe(1);
    // The other tier stays offered as what it is, not "not on this device".
    expect(row("full").state).toBe("notDownloaded");
    expect(row("full").lowMemory).toBe(true);
  });

  it("too little memory still lets a model download into an empty disk (review 1)", async () => {
    setCoachModelDisk(disk({ brainReady: false, brainTier: null, studioRecommended: false }), 8_192);
    await openCoachStartupGate();
    await flush();
    expect(row("full").canDownload).toBe(true);
    expect(row("full").lowMemory).toBe(true);
  });

  it("not on this device: only a build with no model support", async () => {
    setInvokeResponse("get_coach_capabilities", caps({ llmCompiled: false }));
    setCoachModelDisk(disk(), 32_768);
    setCoachModelChoice("standard");
    await openCoachStartupGate();
    await flush();
    expect(row("standard").state).toBe("notOnThisDevice");
    expect(row("standard").why).toBe("noLlm");
    expect(calls("load_coach_model")).toBe(0);
  });

  it("names each model and its size", () => {
    setCoachModelDisk(NOTHING_ON_DISK, 32_768);
    expect(row("standard").name).toBe("Qwen3 4B");
    expect(row("standard").sizeBytes).toBe(2_497_280_256);
    expect(row("full").name).toBe("Qwen3 8B");
  });

  it("with one tier on disk the other row offers its own Download: the two live side by side (ms2)", async () => {
    setCoachModelDisk(disk(), 32_768);
    await openCoachStartupGate();
    await flush();
    expect(row("standard").state).toBe("onDisk");
    expect(row("standard").canDownload).toBe(false);
    expect(row("full").state).toBe("notDownloaded");
    expect(row("full").why).toBe(null);
    expect(row("full").canDownload).toBe(true);
  });

  it("legacy weights on disk are not overwritten from the selector (review 2)", async () => {
    setCoachModelDisk(disk({ brainFamily: null, brainUpdateRecommended: true }), 32_768);
    await openCoachStartupGate();
    await flush();
    // The same tier: the update is Settings' "Update brain", not a row button.
    expect(row("standard").why).toBe("update");
    expect(row("standard").canDownload).toBe(false);
    const started: ModelTier[] = [];
    registerCoachDownloadPort({ start: (t) => started.push(t), pause: () => {}, cancel: () => {} });
    expect(startCoachModelDownload("standard")).toBe(false);
    // The other tier goes to its own folder and never touches them (ms2).
    expect(row("full").canDownload).toBe(true);
    expect(startCoachModelDownload("full")).toBe(true);
    expect(started).toEqual(["full"]);
  });

  it("a brain file whose tier is unreadable blocks both rows (review 2)", async () => {
    setCoachModelDisk(disk({ brainTier: null }), 32_768);
    await openCoachStartupGate();
    await flush();
    expect(row("standard").why).toBe("unplaced");
    expect(row("standard").canDownload).toBe(false);
    expect(row("full").canDownload).toBe(false);
  });

  it("reports what the resident model takes beside the machine's memory", async () => {
    setCoachModelDisk(disk(), 32_768);
    setCoachModelChoice("standard");
    await openCoachStartupGate();
    await flush();
    const snap = getCoachModelSnapshot();
    expect(snap.residentBytes).toBe(2_497_280_256);
    expect(snap.systemMemoryMb).toBe(32_768);
  });
});

describe("downloads in the selector", () => {
  function port() {
    const started: ModelTier[] = [];
    let paused = 0;
    const cancelled: ModelTier[] = [];
    registerCoachDownloadPort({
      start: (tier) => started.push(tier),
      pause: () => {
        paused++;
      },
      cancel: (tier) => cancelled.push(tier),
    });
    return { started, cancelled, paused: () => paused };
  }

  it("nothing downloads without a press: not at startup, not on a pick", async () => {
    const p = port();
    setCoachModelDisk(NOTHING_ON_DISK, 32_768);
    setCoachModelChoice("standard");
    await openCoachStartupGate();
    await flush();
    expect(state()).toBe("notDownloaded");
    expect(p.started).toEqual([]);
    expect(calls("start_model_download")).toBe(0);
  });

  it("idle → running with progress → paused → resumed → finished and selectable", async () => {
    const p = port();
    setCoachModelDisk(NOTHING_ON_DISK, 32_768);
    await openCoachStartupGate();
    await flush();
    expect(row("standard").canDownload).toBe(true);

    expect(startCoachModelDownload("standard")).toBe(true);
    expect(p.started).toEqual(["standard"]);
    setCoachModelDownload({ tier: "standard", phase: "running", stage: "brain", fraction: 0.42, error: null });
    expect(row("standard").download?.fraction).toBe(0.42);
    expect(getCoachModelSnapshot().download?.phase).toBe("running");
    // One download at a time: the other row may not start one.
    expect(row("full").canDownload).toBe(false);
    expect(startCoachModelDownload("full")).toBe(false);

    pauseCoachModelDownload();
    expect(p.paused()).toBe(1);
    setCoachModelDownload({ tier: "standard", phase: "paused", stage: "brain", fraction: 0.42, error: null });
    expect(row("standard").canDownload).toBe(true);
    expect(startCoachModelDownload("standard")).toBe(true);
    expect(p.started).toEqual(["standard", "standard"]);

    // Finished: on disk, the download gone, the choice untouched.
    setCoachModelDownload(null);
    setCoachModelDisk(disk(), 32_768);
    await flush();
    expect(row("standard").state).toBe("onDisk");
    expect(getCoachModelSnapshot().choice).toBe("off");
    expect(calls("load_coach_model")).toBe(0);

    // Selecting it loads it as usual.
    setCoachModelChoice("standard");
    await flush();
    expect(state()).toBe("ready");
  });

  it("a failed download stays on its row and the same press tries again", async () => {
    const p = port();
    setCoachModelDisk(NOTHING_ON_DISK, 32_768);
    await openCoachStartupGate();
    await flush();
    setCoachModelDownload({ tier: "full", phase: "failed", stage: "brain", fraction: null, error: "curl exited" });
    expect(row("full").download?.error).toBe("curl exited");
    expect(row("full").canDownload).toBe(true);
    expect(startCoachModelDownload("full")).toBe(true);
    expect(p.started).toEqual(["full"]);
  });

  it("refuses a download where the row offers none", async () => {
    const p = port();
    setCoachModelDisk(disk(), 8_192);
    await openCoachStartupGate();
    await flush();
    // On disk already.
    expect(startCoachModelDownload("standard")).toBe(false);
    // A build that cannot run a model.
    __resetCoachLoaderForTests();
    const q = port();
    setInvokeResponse("get_coach_capabilities", caps({ llmCompiled: false }));
    setCoachModelDisk(NOTHING_ON_DISK, 8_192);
    await openCoachStartupGate();
    await flush();
    expect(startCoachModelDownload("full")).toBe(false);
    expect(p.started).toEqual([]);
    expect(q.started).toEqual([]);
  });

  it("a download that does not fit is not offered; one that barely fits asks first (ms2)", async () => {
    const p = port();
    // 3.1 GB free: Studio (5.0 GB) does not fit, Standard (2.5 GB) only just.
    setCoachModelDisk(tiered({ freeBytes: 3_100_000_000 }), 32_768);
    await openCoachStartupGate();
    await flush();
    expect(row("full").space?.state).toBe("short");
    expect(row("full").space?.freeBytes).toBe(3_100_000_000);
    expect(row("full").canDownload).toBe(false);
    expect(startCoachModelDownload("full")).toBe(false);
    expect(row("standard").space?.state).toBe("tight");
    expect(row("standard").canDownload).toBe(true);
    // Plenty of room: nothing to say.
    setCoachModelDisk(tiered({ freeBytes: 100e9 }), 32_768);
    expect(row("full").space?.state).toBe("ok");
    // A volume that cannot say gates nothing.
    setCoachModelDisk(tiered({ freeBytes: null }), 32_768);
    expect(row("full").space).toBe(null);
    expect(row("full").canDownload).toBe(true);
    expect(p.started).toEqual([]);
  });

  it("the room a resume needs counts the bytes already kept (ms2)", async () => {
    setCoachModelDisk(
      tiered({ freeBytes: 3_100_000_000, partial: { full: 4_000_000_000 } }),
      32_768,
    );
    await openCoachStartupGate();
    await flush();
    expect(row("full").space?.state).toBe("ok");
    expect(row("full").canDownload).toBe(true);
  });

  it("a pause kept on disk comes back after a restart, with its bytes, Resume and Cancel (ms2)", async () => {
    const p = port();
    setCoachModelDisk(tiered({ partial: { full: 1_200_000_000 } }), 32_768);
    await openCoachStartupGate();
    await flush();
    const d = row("full").download!;
    expect(d.phase).toBe("paused");
    expect(d.downloadedBytes).toBe(1_200_000_000);
    expect(d.totalBytes).toBe(5_027_783_488);
    expect(row("full").canDownload).toBe(true);
    expect(cancelCoachModelDownload("full")).toBe(true);
    expect(p.cancelled).toEqual(["full"]);
    // Nothing to cancel on the other row.
    expect(cancelCoachModelDownload("standard")).toBe(false);
    expect(p.cancelled).toEqual(["full"]);
  });

  it("Cancel stops a running download; a cancelled row offers Download again (ms2)", async () => {
    const p = port();
    setCoachModelDisk(tiered(), 32_768);
    await openCoachStartupGate();
    await flush();
    setCoachModelDownload({ tier: "standard", phase: "running", stage: "checking", fraction: 0.3, error: null });
    expect(row("standard").download?.stage).toBe("checking");
    expect(cancelCoachModelDownload("standard")).toBe(true);
    expect(p.cancelled).toEqual(["standard"]);
    setCoachModelDownload({ tier: "standard", phase: "cancelled", stage: "brain", fraction: null, error: null });
    expect(row("standard").canDownload).toBe(true);
    expect(cancelCoachModelDownload("standard")).toBe(false);
  });
});

describe("both tiers on disk, side by side (ms2)", () => {
  it("both rows are selectable, and the loader asks Rust for the chosen tier's file", async () => {
    setCoachModelDisk(tiered({ onDisk: ["standard", "full"] }), 32_768);
    setCoachModelChoice("full");
    await openCoachStartupGate();
    await flush();
    expect(row("standard").state).toBe("onDisk");
    expect(state()).toBe("ready");
    const loads = mockInvoke.mock.calls.filter(([c]) => c === "load_coach_model");
    expect(loads).toHaveLength(1);
    expect(loads[0][1]).toEqual({ tier: "full" });

    // Switching loads the other tier's file; nothing is downloaded or deleted.
    setCoachModelChoice("standard");
    await flush();
    const after = mockInvoke.mock.calls.filter(([c]) => c === "load_coach_model");
    expect(after).toHaveLength(2);
    expect(after[1][1]).toEqual({ tier: "standard" });
    expect(row("full").state).toBe("onDisk");
    expect(calls("delete_models")).toBe(0);
    expect(calls("start_model_download")).toBe(0);
  });

  it("an update of one tier's older weights leaves the other tier loadable", async () => {
    setCoachModelDisk(tiered({ onDisk: ["standard", "full"], legacy: ["standard"] }), 32_768);
    setCoachModelChoice("full");
    await openCoachStartupGate();
    await flush();
    expect(row("standard").why).toBe("update");
    expect(state()).toBe("ready");
  });

  it("a reloaded webview with both tiers on disk asks for the chosen one rather than guess", async () => {
    setInvokeResponse("is_coach_loaded", () => true);
    setCoachModelDisk(tiered({ onDisk: ["standard", "full"] }), 32_768);
    restoreCoachModelChoice("full");
    await openCoachStartupGate();
    await flush();
    const loads = mockInvoke.mock.calls.filter(([c]) => c === "load_coach_model");
    expect(loads).toHaveLength(1);
    expect(loads[0][1]).toEqual({ tier: "full" });
    expect(state()).toBe("ready");
  });
});

describe("the reviewer's cases", () => {
  it("a failed startup probe reads as failed, and Retry asks again (review 3)", async () => {
    setInvokeResponse("get_coach_capabilities", () => Promise.reject(new Error("ipc down")));
    setCoachModelDisk(disk(), 32_768);
    setCoachModelChoice("standard");
    await openCoachStartupGate();
    await flush();
    expect(state()).toBe("failed");
    expect(calls("load_coach_model")).toBe(0);

    setInvokeResponse("get_coach_capabilities", caps());
    retryCoachModel();
    await flush();
    expect(state()).toBe("ready");
    expect(calls("load_coach_model")).toBe(1);
  });

  it("a failed probe is asked again when the click stops, never in a loop (review 3)", async () => {
    let probes = 0;
    setInvokeResponse("get_coach_capabilities", () => {
      probes++;
      return Promise.reject(new Error("ipc down"));
    });
    setCoachModelDisk(disk(), 32_768);
    setCoachModelChoice("standard");
    await openCoachStartupGate();
    await flush();
    expect(probes).toBe(1);
    await flush();
    expect(probes).toBe(1);

    setInvokeResponse("get_coach_capabilities", caps());
    setCoachTakeRunning(true);
    setCoachTakeRunning(false);
    await flush();
    expect(state()).toBe("ready");
  });

  it("nothing is unloaded before the saved choice is read (review 4)", async () => {
    // Rust already holds a model (a reloaded webview); the probes come back
    // before the store does.
    setInvokeResponse("is_coach_loaded", () => true);
    setCoachModelDisk(disk(), 32_768);
    await openCoachStartupGate();
    await flush();
    expect(coachResident()).toBe(true);
    expect(calls("unload_coach_model")).toBe(0);

    restoreCoachModelChoice("standard");
    await flush();
    expect(calls("unload_coach_model")).toBe(0);
    expect(coachResident()).toBe(true);
  });

  it("a saved Off read late still unloads, once it is known (review 4)", async () => {
    setInvokeResponse("is_coach_loaded", () => true);
    setCoachModelDisk(disk(), 32_768);
    await openCoachStartupGate();
    await flush();
    restoreCoachModelChoice("off");
    await flush();
    expect(calls("unload_coach_model")).toBe(1);
  });

  it("a failed load and a failed question: residency is asked again before Off decides (review 5)", async () => {
    setCoachModelDisk(disk(), 32_768);
    setCoachModelChoice("standard");
    await openCoachStartupGate();
    await flush();
    expect(state()).toBe("ready");

    // New weights land; their load fails and so does the question after it.
    setInvokeResponse("load_coach_model", () => false);
    setInvokeResponse("get_coach_capabilities", () => Promise.reject(new Error("ipc down")));
    setInvokeResponse("is_coach_loaded", () => Promise.reject(new Error("ipc down")));
    setCoachModelDisk(disk({ brainSizeBytes: 2_500_000_000 }), 32_768);
    await flush();
    expect(calls("load_coach_model")).toBe(2);

    // Rust still holds the old model. Off must reach it.
    setInvokeResponse("is_coach_loaded", () => true);
    setCoachModelChoice("off");
    await flush();
    expect(calls("unload_coach_model")).toBe(1);
    expect(coachResident()).toBe(false);
  });

  it("after a double failure, the next input asks Rust whether a model is there (review 5)", async () => {
    setCoachModelDisk(disk(), 32_768);
    setCoachModelChoice("standard");
    setInvokeResponse("load_coach_model", () => false);
    setInvokeResponse("get_coach_capabilities", caps());
    await openCoachStartupGate();
    await flush();
    setInvokeResponse("get_coach_capabilities", () => Promise.reject(new Error("ipc down")));
    setInvokeResponse("is_coach_loaded", () => true);
    retryCoachModel();
    await flush();
    // The retry failed and the question after it threw: Rust was asked
    // directly, and says a model is resident.
    expect(coachResident()).toBe(true);
  });

  it("no load starts while a Path Session is in progress, between Takes included (review 6)", async () => {
    setCoachModelDisk(disk(), 32_768);
    setCoachModelChoice("standard");
    setCoachSessionBusy(true);
    await openCoachStartupGate();
    await flush();
    expect(calls("load_coach_model")).toBe(0);
    expect(state()).toBe("waiting");
    // The click is stopped between Takes: still no load.
    setCoachTakeRunning(true);
    setCoachTakeRunning(false);
    await flush();
    expect(calls("load_coach_model")).toBe(0);

    setCoachSessionBusy(false);
    await flush();
    expect(calls("load_coach_model")).toBe(1);
  });

  it("a load already in flight runs on when a Session starts (review 6)", async () => {
    setCoachModelDisk(disk(), 32_768);
    setCoachModelChoice("standard");
    const finish = heldLoad();
    await openCoachStartupGate();
    await flush();
    setCoachSessionBusy(true);
    finish(true);
    await flush();
    expect(state()).toBe("ready");
  });
});

describe("the router as its own choice (leg c3d3b; warm-read F5)", () => {
  const ROUTER_BYTES = 1_834_426_208;
  function routerStatus(over: Partial<RouterStatus> = {}): RouterStatus {
    return {
      onDisk: true,
      sizeBytes: ROUTER_BYTES,
      partialBytes: 0,
      downloadBytes: ROUTER_BYTES,
      checksumPinned: true,
      url: "https://example.org/yames-router-1.7b-q8_0.gguf",
      catalogueVersion: "cv1-f62e7d931c557043",
      ...over,
    };
  }
  /** A stock tier on disk, and the router as Rust lists it (null: not offered). */
  const withRouter = (router: RouterStatus | null, onDisk: ModelTier[] = ["standard"]) => ({ ...tiered({ onDisk }), router });
  const argsOf = (command: string) => mockInvoke.mock.calls.filter(([cmd]) => cmd === command).map(([, args]) => args);
  const routerRow = () => getCoachModelSnapshot().router;

  it("a reload with the router resident and a stock choice loads the stock tier, not \"ready\" on a guess", async () => {
    setInvokeResponse("is_coach_loaded", () => true);
    setInvokeResponse("get_coach_capabilities", caps({ modelResident: true, modelRole: "router", routerCatalogue: "cv1-0" }));
    setInvokeResponse("load_coach_model", () => {
      setInvokeResponse("get_coach_capabilities", caps({ modelResident: true, modelRole: "stock" }));
      return true;
    });
    setCoachModelDisk(withRouter(null), 32_768);
    restoreCoachModelChoice("standard");
    await openCoachStartupGate();
    await flush();
    expect(argsOf("load_coach_model")).toEqual([{ tier: "standard" }]);
    expect(state()).toBe("ready");
    expect(coachMayReword()).toBe(true);
  });

  it("a stock load that leaves the router resident is a failure, never a loop", async () => {
    setInvokeResponse("is_coach_loaded", () => true);
    setInvokeResponse("get_coach_capabilities", caps({ modelResident: true, modelRole: "router", routerCatalogue: "cv1-0" }));
    setCoachModelDisk(withRouter(null), 32_768);
    restoreCoachModelChoice("standard");
    await openCoachStartupGate();
    await flush();
    expect(calls("load_coach_model")).toBe(1);
    expect(state()).toBe("failed");
    expect(row("standard").state).toBe("failed");
    expect(coachMayReword()).toBe(false);
    setCoachTakeRunning(true);
    setCoachTakeRunning(false);
    await flush();
    expect(calls("load_coach_model")).toBe(1);
  });

  it("the router chosen, offered and on disk: loaded through load_coach_model(\"router\") after the gate", async () => {
    const finish = heldLoad();
    setCoachModelDisk(withRouter(routerStatus()), 32_768);
    restoreCoachModelChoice("router");
    await flush();
    expect(routerRow()?.state).toBe("waiting");
    expect(calls("load_coach_model")).toBe(0);
    await openCoachStartupGate();
    await flush();
    expect(argsOf("load_coach_model")).toEqual([{ tier: "router" }]);
    expect(routerRow()?.state).toBe("loading");
    setInvokeResponse("get_coach_capabilities", caps({ modelResident: true, modelRole: "router", routerCatalogue: "cv1-f62e7d931c557043" }));
    finish(true);
    await flush();
    const snap = getCoachModelSnapshot();
    expect(snap.router?.state).toBe("ready");
    expect(snap.router?.chosen).toBe(true);
    // No stock model is chosen or resident; the stock row is only on disk.
    expect(snap.choice).toBe("off");
    expect(row("standard").state).toBe("onDisk");
    expect(snap.residentBytes).toBe(ROUTER_BYTES);
    expect(coachMayReword()).toBe(false);
  });

  it("the router chosen in a language it does not work in is not loaded; it loads once the language is one of its own (handoff s11)", async () => {
    const before = i18n.language;
    __setRouterLangsForTests(["en"]);
    try {
      await i18n.changeLanguage("es");
      const finish = heldLoad();
      setCoachModelDisk(withRouter(routerStatus()), 32_768);
      restoreCoachModelChoice("router");
      await openCoachStartupGate();
      await flush();
      expect(calls("load_coach_model")).toBe(0);
      // Still chosen: the row says so, and nothing was unchosen or deleted.
      expect(routerRow()?.chosen).toBe(true);
      expect(routerRow()?.state).toBe("waiting");
      // German: measured, not offered (English only since 2026-11-22 23:35).
      await i18n.changeLanguage("de");
      await flush();
      expect(calls("load_coach_model")).toBe(0);
      await i18n.changeLanguage("en");
      await flush();
      expect(argsOf("load_coach_model")).toEqual([{ tier: "router" }]);
      finish(true);
      await flush();
    } finally {
      __setRouterLangsForTests(null);
      await i18n.changeLanguage(before);
    }
  });

  it("the router resident, then the language becomes one it is not offered in (de): unloaded, still chosen; back in English it loads again (the startup language race)", async () => {
    const before = i18n.language;
    __setRouterLangsForTests(["en"]);
    try {
      await i18n.changeLanguage("en");
      setInvokeResponse("load_coach_model", () => {
        setInvokeResponse("get_coach_capabilities", caps({ modelResident: true, modelRole: "router", routerCatalogue: "cv1-f62e7d931c557043" }));
        return true;
      });
      setInvokeResponse("unload_coach_model", () => {
        setInvokeResponse("get_coach_capabilities", caps({ modelResident: false }));
        return undefined;
      });
      setCoachModelDisk(withRouter(routerStatus()), 32_768);
      restoreCoachModelChoice("router");
      await openCoachStartupGate();
      await flush();
      expect(routerRow()?.state).toBe("ready");
      expect(calls("unload_coach_model")).toBe(0);
      // The stored language arrives (or the player switches): German.
      await i18n.changeLanguage("de");
      await flush();
      expect(calls("unload_coach_model")).toBe(1);
      expect(routerRow()?.chosen).toBe(true);
      expect(routerRow()?.state).toBe("waiting");
      expect(getCoachModelSnapshot().residentBytes).toBeNull();
      expect(calls("load_coach_model")).toBe(1);
      await i18n.changeLanguage("en");
      await flush();
      expect(argsOf("load_coach_model")).toEqual([{ tier: "router" }, { tier: "router" }]);
      expect(routerRow()?.state).toBe("ready");
    } finally {
      __setRouterLangsForTests(null);
      await i18n.changeLanguage(before);
    }
  });

  it("a stock model resident when the router is chosen in another language is unloaded, as with Off", async () => {
    const before = i18n.language;
    try {
      await i18n.changeLanguage("ja");
      setInvokeResponse("is_coach_loaded", () => true);
      setInvokeResponse("get_coach_capabilities", caps({ modelResident: true, modelRole: "stock" }));
      setCoachModelDisk(withRouter(routerStatus()), 32_768);
      restoreCoachModelChoice("router");
      await openCoachStartupGate();
      await flush();
      expect(calls("unload_coach_model")).toBeGreaterThan(0);
      expect(calls("load_coach_model")).toBe(0);
    } finally {
      await i18n.changeLanguage(before);
    }
  });

  it("a reload with the router resident and the router chosen keeps it, and a cold one reads \"warming\"", async () => {
    setInvokeResponse("is_coach_loaded", () => true);
    setInvokeResponse("get_coach_capabilities", caps({ modelResident: true, modelRole: "router", routerCatalogue: "cv1-f62e7d931c557043", routerCold: true }));
    setCoachModelDisk(withRouter(routerStatus()), 32_768);
    restoreCoachModelChoice("router");
    await openCoachStartupGate();
    await flush();
    expect(calls("load_coach_model")).toBe(0);
    expect(routerRow()?.state).toBe("warming");
  });

  it("a hold that never got through is sent again at the next input, and the lower that lands reads Rust once, never in a loop (warm-read F6)", async () => {
    const holds = () => argsOf("set_coach_hold").map((a) => (a as { held: boolean }).held);
    let failing = true;
    setInvokeResponse("set_coach_hold", () => (failing ? Promise.reject(new Error("boom")) : null));
    setInvokeResponse("is_coach_loaded", () => true);
    setInvokeResponse("get_coach_capabilities", caps({ modelResident: true, modelRole: "router", routerCatalogue: "cv1-f62e7d931c557043", routerCold: true }));
    setCoachModelDisk(withRouter(routerStatus()), 32_768);
    restoreCoachModelChoice("router");
    await openCoachStartupGate();
    await flush();
    // The reloaded page's first lower failed, and so did its one resend.
    const failed = holds().length;
    expect(failed).toBeGreaterThanOrEqual(2);
    expect(holds().every((h) => h === false)).toBe(true);
    await flush();
    expect(holds().length).toBe(failed);
    // Rust answers again; the next input sends the lower, once.
    failing = false;
    const capsBefore = calls("get_coach_capabilities");
    setCoachModelDisk(withRouter(routerStatus()), 32_768);
    await flush();
    expect(holds().length).toBe(failed + 1);
    expect(holds()[failed]).toBe(false);
    // The lower with the router cold reads Rust once (c3d3b's re-read)...
    expect(calls("get_coach_capabilities")).toBe(capsBefore + 1);
    // ...and nothing after it sends the hold or reads Rust again.
    setCoachModelDisk(withRouter(routerStatus()), 32_768);
    await flush();
    expect(holds().length).toBe(failed + 1);
    expect(calls("get_coach_capabilities")).toBe(capsBefore + 1);
    expect(calls("load_coach_model")).toBe(0);
  });

  it("a hold that never got through on an idle page is sent again on a short timer, three times at most, and not after one got through (c3d3f review, finding 5)", async () => {
    vi.useFakeTimers();
    try {
      const holds = () => argsOf("set_coach_hold").map((a) => (a as { held: boolean }).held);
      const tick = (ms: number) => vi.advanceTimersByTimeAsync(ms);
      let failing = true;
      setInvokeResponse("set_coach_hold", () => (failing ? Promise.reject(new Error("boom")) : null));
      setCoachModelDisk(disk(), 32_768);
      await openCoachStartupGate();
      await tick(0);
      // The reloaded page's lower and its one resend failed; nobody touches it.
      expect(holds()).toEqual([false, false]);
      await tick(2_000);
      expect(holds()).toEqual([false, false, false]);
      // Rust answers again: the next try gets through, and the tries end.
      failing = false;
      await tick(2_000);
      expect(holds()).toEqual([false, false, false, false]);
      await tick(60_000);
      expect(holds().length).toBe(4);

      // Rust never answers: three tries on the timer, then nothing more.
      __resetCoachLoaderForTests();
      failing = true;
      const before = holds().length;
      setCoachModelDisk(disk(), 32_768);
      await openCoachStartupGate();
      await tick(0);
      expect(holds().length - before).toBe(2);
      await tick(60_000);
      expect(holds().length - before).toBe(5);
      expect(holds().slice(before).every((h) => h === false)).toBe(true);
      await tick(60_000);
      expect(holds().length - before).toBe(5);
    } finally {
      vi.useRealTimers();
    }
  });

  it("the timer's resend during a Take or a Session is the raise, never a lower (c3d3f review, finding 5)", async () => {
    vi.useFakeTimers();
    try {
      const holds = () => argsOf("set_coach_hold").map((a) => (a as { held: boolean }).held);
      const tick = (ms: number) => vi.advanceTimersByTimeAsync(ms);
      setInvokeResponse("set_coach_hold", () => Promise.reject(new Error("boom")));
      setCoachModelDisk(disk(), 32_768);
      await openCoachStartupGate();
      await tick(0);
      expect(holds()).toEqual([false, false]);
      // A Take starts before the timer fires: every message from now is a raise.
      setCoachTakeRunning(true);
      await tick(60_000);
      const inTake = holds().slice(2);
      expect(inTake.length).toBeGreaterThan(2);
      expect(inTake.every((h) => h === true)).toBe(true);

      // The same with a Path Session.
      __resetCoachLoaderForTests();
      const before = holds().length;
      setCoachModelDisk(disk(), 32_768);
      await openCoachStartupGate();
      await tick(0);
      expect(holds().length - before).toBe(2);
      setCoachSessionBusy(true);
      await tick(60_000);
      const inSession = holds().slice(before + 2);
      expect(inSession.length).toBeGreaterThan(2);
      expect(inSession.every((h) => h === true)).toBe(true);
    } finally {
      vi.useRealTimers();
    }
  });

  it("a stock pick with the router resident loads the stock tier", async () => {
    setInvokeResponse("is_coach_loaded", () => true);
    setInvokeResponse("get_coach_capabilities", caps({ modelResident: true, modelRole: "router", routerCatalogue: "cv1-f62e7d931c557043" }));
    setCoachModelDisk(withRouter(routerStatus()), 32_768);
    restoreCoachModelChoice("router");
    await openCoachStartupGate();
    await flush();
    setInvokeResponse("load_coach_model", () => {
      setInvokeResponse("get_coach_capabilities", caps({ modelResident: true, modelRole: "stock" }));
      return true;
    });
    setCoachModelChoice("standard");
    await flush();
    expect(argsOf("load_coach_model")).toEqual([{ tier: "standard" }]);
    expect(state()).toBe("ready");
    expect(routerRow()?.state).toBe("onDisk");
  });

  it("the router chosen but not offered: nothing loads, no row, the app runs as Off", async () => {
    setCoachModelDisk(withRouter(null), 32_768);
    restoreCoachModelChoice("router");
    await openCoachStartupGate();
    await flush();
    expect(calls("load_coach_model")).toBe(0);
    expect(routerRow()).toBeNull();
    expect(state()).toBe("off");
    expect(getCoachModelSnapshot().choice).toBe("off");
    // A stock model a reloaded webview finds is unloaded, as with Off.
    __resetCoachLoaderForTests();
    setInvokeResponse("get_coach_capabilities", caps({ modelResident: true, modelRole: "stock" }));
    setInvokeResponse("is_coach_loaded", () => true);
    setInvokeResponse("load_coach_model", () => true);
    setCoachModelDisk(withRouter(null), 32_768);
    restoreCoachModelChoice("router");
    await openCoachStartupGate();
    await flush();
    expect(calls("unload_coach_model")).toBe(1);
    expect(calls("load_coach_model")).toBe(0);
  });

  it("the router chosen, offered, not on disk: nothing loads; a kept part reads paused with Resume", async () => {
    setCoachModelDisk(withRouter(routerStatus({ onDisk: false, sizeBytes: 600_000_000, partialBytes: 600_000_000 })), 32_768);
    restoreCoachModelChoice("router");
    await openCoachStartupGate();
    await flush();
    expect(calls("load_coach_model")).toBe(0);
    const r = routerRow()!;
    expect(r.state).toBe("notDownloaded");
    expect(r.download?.phase).toBe("paused");
    expect(r.download?.downloadedBytes).toBe(600_000_000);
    expect(r.canDownload).toBe(true);
    expect(state()).toBe("off");
  });

  it("not offered: an older backend's status and today's read the same, and nothing about the router is asked", async () => {
    setCoachModelDisk(tiered({ onDisk: ["standard"] }), 32_768);
    setCoachModelChoice("standard");
    await openCoachStartupGate();
    await flush();
    expect(routerRow()).toBeNull();
    expect(startCoachRouterDownload()).toBe(false);
    expect(await removeCoachRouter()).toBe(false);
    expect(argsOf("load_coach_model")).toEqual([{ tier: "standard" }]);
    expect(calls("start_model_download")).toBe(0);
    expect(calls("delete_models")).toBe(0);
  });

  it("Download, Pause and Discard go through the router's calls; a stock download blocks it and it blocks a stock one", async () => {
    const empty = withRouter(routerStatus({ onDisk: false, sizeBytes: 0 }), []);
    setInvokeResponse("get_model_status", () => empty);
    setCoachModelDisk(empty, 32_768);
    await openCoachStartupGate();
    await flush();
    expect(startCoachRouterDownload()).toBe(true);
    expect(argsOf("start_model_download")).toEqual([
      { url: routerStatus().url, component: "router", filename: "model.bin", tier: "router" },
    ]);
    expect(routerRow()?.download?.phase).toBe("running");
    expect(row("standard").canDownload).toBe(false);
    expect(pauseCoachRouterDownload()).toBe(true);
    expect(argsOf("cancel_model_download")).toEqual([{ discard: false, tier: "router", url: routerStatus().url }]);
    expect(cancelCoachRouterDownload()).toBe(true);
    expect(argsOf("cancel_model_download")[1]).toEqual({ discard: true, tier: "router", url: routerStatus().url });
    setCoachRouterDownload(null);
    setCoachModelDownload({ tier: "standard", phase: "running", stage: "brain", fraction: 0.1, error: null });
    expect(routerRow()?.canDownload).toBe(false);
  });

  it("Remove unloads through Rust, reads \"unloading\" meanwhile, and leaves the choice alone", async () => {
    setInvokeResponse("get_coach_capabilities", caps({ modelResident: true, modelRole: "router", routerCatalogue: "cv1-f62e7d931c557043" }));
    setCoachModelDisk(withRouter(routerStatus()), 32_768);
    restoreCoachModelChoice("router");
    await openCoachStartupGate();
    await flush();
    expect(routerRow()?.state).toBe("ready");
    let done: () => void = () => {};
    setInvokeResponse("delete_models", () => new Promise<void>((resolve) => (done = resolve)));
    setInvokeResponse("get_model_status", () => withRouter(routerStatus({ onDisk: false, sizeBytes: 0 })));
    const removal = removeCoachRouter();
    await flush();
    expect(routerRow()?.state).toBe("unloading");
    expect(argsOf("delete_models")).toEqual([{ tier: "router" }]);
    done();
    expect(await removal).toBe(true);
    await flush();
    expect(coachResident()).toBe(false);
    expect(routerRow()?.state).toBe("notDownloaded");
    expect(routerRow()?.chosen).toBe(true);
    expect(calls("load_coach_model")).toBe(1);
  });
});
