/**
 * The router's row in the shot harness (leg c3d3bu): the test seam the
 * layout suite offers the router through. Nothing in the app sets this feed
 * but the loader, which feeds it from Rust; the harness has no Rust, so here a
 * fake stands in for both, and answers the row's presses the way they would be answered
 * (Download → a download at 42%, Pause → paused, Cancel → removed, choose →
 * loading, then warming up, then ready).
 */
import { setRouterRowFeed, type RouterRowInput } from "../containers/main-window/CoachModelSelectorRouter";
import type { RouterStatus } from "../ipc";

export type RouterShot =
  | "notDownloaded"
  | "downloading"
  | "onDisk"
  | "warming"
  | "ready"
  | "unloading"
  | "failed"
  // Leg c3d3g-ui (review c3d3bu L8): the states that had no scene.
  | "loading"
  | "waiting"
  | "checking"
  | "noRoom"
  | "notOnThisDevice"
  | "paused";

const BYTES = 1_834_426_208;

function status(onDisk: boolean, partialBytes = 0): RouterStatus {
  return {
    onDisk,
    sizeBytes: onDisk ? BYTES : partialBytes,
    partialBytes,
    downloadBytes: BYTES,
    checksumPinned: true,
    url: "https://example.invalid/yames-router-1.7b-q8_0.gguf",
    catalogueVersion: "cv1-f62e7d931c557043",
  };
}

const RESIDENT = { modelResident: true, loading: false, modelRole: "router" as const, routerCold: false };

function start(scene: RouterShot): RouterRowInput {
  const base: RouterRowInput = { status: status(false), freeBytes: 120_000_000_000, chosen: false, caps: { modelResident: false } };
  switch (scene) {
    case "notDownloaded":
      return base;
    case "downloading":
      return {
        ...base,
        download: { phase: "running", stage: "brain", fraction: 0.42, downloadedBytes: Math.round(BYTES * 0.42), totalBytes: BYTES, error: null },
      };
    case "onDisk":
      return { ...base, status: status(true) };
    case "warming":
      return { ...base, status: status(true), chosen: true, caps: { ...RESIDENT, routerCold: true } };
    case "ready":
      return { ...base, status: status(true), chosen: true, caps: RESIDENT };
    case "unloading":
      return { ...base, status: status(true), chosen: false, caps: RESIDENT, unloading: true };
    case "failed":
      return { ...base, status: status(true), chosen: true, failed: true, failure: "the file could not be read" };
    case "loading":
      return { ...base, status: status(true), chosen: true, loading: true };
    case "waiting":
      return { ...base, status: status(true), chosen: true };
    case "checking":
      return {
        ...base,
        download: { phase: "running", stage: "checking", fraction: 0.6, downloadedBytes: BYTES, totalBytes: BYTES, error: null },
      };
    case "noRoom":
      return { ...base, freeBytes: 900_000_000 };
    case "notOnThisDevice":
      return { ...base, noModelHere: "noLlm" };
    case "paused":
      return { ...base, status: status(false, Math.round(BYTES * 0.42)) };
  }
}

export function installRouterShot(scene: RouterShot): void {
  let input = start(scene);
  const set = (next: Partial<RouterRowInput>) => {
    input = { ...input, ...next };
    setRouterRowFeed({ input, actions });
  };
  const actions = {
    choose: () => {
      set({ chosen: true, failed: false, loading: true });
      setTimeout(() => set({ loading: false, caps: { ...RESIDENT, routerCold: true } }), 150);
      setTimeout(() => set({ caps: RESIDENT }), 400);
    },
    download: () =>
      set({
        download: { phase: "running", stage: "brain", fraction: 0.42, downloadedBytes: Math.round(BYTES * 0.42), totalBytes: BYTES, error: null },
      }),
    pause: () =>
      set({
        download: { phase: "paused", stage: "brain", fraction: 0.42, downloadedBytes: Math.round(BYTES * 0.42), totalBytes: BYTES, error: null },
      }),
    discard: () => set({ download: { phase: "cancelled", stage: "brain", fraction: null, error: null }, status: status(false) }),
  };
  setRouterRowFeed({ input, actions });
}
