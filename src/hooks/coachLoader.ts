/**
 * The one owner of the coach model's life (the model selector, owner
 * decision 2026-11-20).
 *
 * The player picks Off, a local model, or (later) Cloud. The choice is the
 * `coachBrainTier` setting, held here and nowhere else; a chosen local model
 * is loaded once after startup, in the background, and stays loaded across
 * the whole app until the player picks Off or another model. Sessions do not
 * load, unload or arm anything any more, and there is no idle unload.
 *
 * The rules this module keeps:
 *
 *   - **Never before the gate.** Nothing loads until `openCoachStartupGate()`
 *     has run, which `useCoachModelDriver` calls after the first paint, when
 *     the browser says it is idle. First paint never waits for a model.
 *   - **Never starting while a Take runs.** `setCoachTakeRunning(true)` holds
 *     every new load until the click stops. A load already in flight when a
 *     Take starts runs on: llama.cpp cannot be interrupted mid-load (PLAN,
 *     "Things the orchestrator decided" 4).
 *   - **One load at a time.** `load_coach_model` is idempotent in Rust (same
 *     path + size + mtime → no reload; a changed file → the worker swaps
 *     the weights on its own thread), and this side never has two calls in
 *     flight: a pick during a load is reconciled when the load returns.
 *   - **A failure never loops.** A load that fails is remembered against the
 *     tier and the weights it tried; it is tried again only on Retry, on a
 *     new pick, or when different weights land on disk.
 *   - **Off unloads, never deletes.** The weights stay in `models/brain/`.
 *   - **Downloads are the player's press.** The selector's Download button
 *     runs the same download Settings runs, through the port
 *     `useCoachDownload` registers here; nothing in this module starts one,
 *     and a download never changes the choice from the selector.
 *   - **Both tiers on disk, side by side** (leg ms2). Each tier has its own
 *     folder (`models/brain/<tier>/`, `models.rs`), so a download of one
 *     never touches the other, and the loader asks Rust for the chosen
 *     tier's file. A row on disk never offers Download: updating legacy
 *     weights stays Settings' "Update brain", deleting stays Settings'.
 *   - **Room on disk, and a cancel that discards.** A row whose download
 *     would not fit says so and offers none; one that would only just fit
 *     asks first. Pause keeps the bytes; Cancel removes them.
 *
 * Module-level state rather than a hook: residency is a property of the
 * process, not of a React tree, and two mounted components must not each
 * own their own idea of it. `useCoachModel` reads it.
 */
import {
  ROUTER_TIER,
  discardRouterDownload,
  getModelStatus,
  newHoldSeq,
  pauseRouterDownload,
  removeRouter,
  setCoachHold,
  getCoachCapabilities,
  isCoachLoaded,
  loadCoachModel,
  startRouterDownload,
  unloadCoachModel,
} from "../ipc.desktop";
import type { CoachCapabilities, ModelStatus, RouterStatus } from "../ipc.desktop";
import { modelMay, routerLangOn, type ModelUse } from "../coach/ask/routerModel";
import i18n from "../i18n";
import type { BrainTier, ModelTier } from "../types";
import { IS_MOBILE } from "../platform";
import { partialBytes, tierOnDisk, tiersOnDisk, unplacedBrain } from "../coach/brainDisk";
import { coachSessionBusy, setCoachSessionBusy, subscribeCoachSessionBusy } from "./coachLoadGate";
import { workerJob } from "../coach/workerActivity";

/** What the selector says about the player's choice. */
export type CoachModelState =
  | "off"
  | "notDownloaded"
  | "notOnThisDevice"
  | "waiting"
  | "loading"
  | "ready"
  | "failed";

/**
 * One local model's own truth, for its row in the menu. `onDisk` is a model
 * that is downloaded and could be loaded but is not the one chosen.
 */
export type CoachModelRowState = Exclude<CoachModelState, "off"> | "onDisk";

/**
 * Why a row reads "not on this device" or "not downloaded". `unplaced`: an
 * older backend reports a brain whose tier it cannot read, so where a new
 * download would land beside it is unknown and none is offered.
 */
export type CoachModelWhy = "phone" | "noLlm" | "update" | "unplaced";

/**
 * The model download, as the selector shows it. `paused` keeps the bytes
 * fetched so far (the next start resumes from them, after a restart too);
 * `cancelled` is a download the player stopped and whose bytes were removed.
 * `stage` is "checking" while the checksum is computed and "voices" once the
 * weights are adopted and the voice files follow. `fraction` and the bytes
 * are null until Rust has reported any.
 */
export type CoachModelDownload = {
  tier: ModelTier;
  phase: "running" | "paused" | "failed" | "cancelled";
  stage: "brain" | "checking" | "voices";
  fraction: number | null;
  downloadedBytes?: number | null;
  totalBytes?: number | null;
  error: string | null;
  /** Why it failed, when Rust named it: no room, or a checksum mismatch. */
  code?: "space" | "checksum" | null;
};

/**
 * Room for a row's download on the models' volume. `short`: it does not fit
 * (with a margin for the voices), so no Download; `tight`: it fits with less
 * than half its size to spare, so Download asks first.
 */
export type CoachModelSpace = {
  state: "ok" | "tight" | "short";
  /** What the download still needs, the margin included. */
  needBytes: number;
  freeBytes: number;
};

export type CoachModelRow = {
  tier: ModelTier;
  /** What it is: the model's own name, never translated. */
  name: string;
  state: CoachModelRowState;
  why: CoachModelWhy | null;
  /** On disk when it is there; otherwise what the download weighs. */
  sizeBytes: number;
  /** This tier's download, running, paused, failed or cancelled; else null. */
  download: CoachModelDownload | null;
  /** Whether its row may offer Download (or Resume) now. */
  canDownload: boolean;
  /** Room for its download; null when on disk or when the volume cannot say. */
  space: CoachModelSpace | null;
  /**
   * Rust's RAM recommendation says no. Only a warning: the model stays
   * selectable, loadable and downloadable (a saved choice on a small machine
   * loaded before the selector, and still does). It decides no default here.
   */
  lowMemory: boolean;
};

/**
 * Where Cloud will go. Hidden until it exists (PLAN, "Not in this plan"):
 * the type has room for it and nothing ever sets it.
 */
export type CoachCloudEntry = null;

/**
 * The player's choice as the loader holds it: Off, a stock tier, or the
 * router (leg c3d3b). The router is its own choice, persisted as
 * `coachBrainTier: "router"` like the stock tiers, honoured only while this
 * build offers it and its file is whole on disk (`ModelStatus.router.onDisk`);
 * otherwise the app runs as with Off and the stored choice is left alone.
 */
export type CoachChoice = BrainTier | typeof ROUTER_TIER;

/** What the loader can ask Rust to load. */
type LoadTier = ModelTier | typeof ROUTER_TIER;

/**
 * The router's row, as the loader knows it. `notDownloaded`: offered, no
 * whole file (a paused part shows in `download`); `onDisk`: downloaded, not
 * chosen; `waiting`: chosen, not loaded yet (the startup gate, a Take or a
 * Session holds it); `loading`: the load and its warm-up are running;
 * `warming`: resident but its warm-up is owed (`routerCold`; held while a
 * Take or Session runs, see `held`), so it answers nothing yet; `ready`;
 * `unloading`: Off or Remove is unloading it (up to `ROUTER_UNLOAD_BUSY_MS`);
 * `failed`: the last load of these weights failed (`failure`; Retry asks
 * again); `notOnThisDevice`: a phone, or a build with no model support.
 */
export type CoachRouterState =
  | "notOnThisDevice"
  | "notDownloaded"
  | "onDisk"
  | "waiting"
  | "loading"
  | "warming"
  | "ready"
  | "unloading"
  | "failed";

/** The router's download as its row shows it (`stage` "checking" while the SHA-256 runs). */
export type CoachRouterDownload = {
  phase: "running" | "paused" | "failed" | "cancelled";
  stage: "transfer" | "checking";
  fraction: number | null;
  downloadedBytes: number | null;
  totalBytes: number | null;
  error: string | null;
  code?: "space" | "checksum" | null;
};

export type CoachRouterSnapshot = {
  /** The stored choice is the router. */
  chosen: boolean;
  state: CoachRouterState;
  /** A Take or a Path Session holds background model work (the warm-up waits for it). */
  held: boolean;
  /** Rust's facts about the file: sizes, the pinned URL, the version it learnt. */
  status: RouterStatus;
  /** Its download, running or stopped in this run, or a paused part kept on disk; else null. */
  download: CoachRouterDownload | null;
  /** Whether its row may offer Download (or Resume) now. */
  canDownload: boolean;
  /** Room for its download; null when on disk or when the volume cannot say. */
  space: CoachModelSpace | null;
  /** Rust's reason for its last failed load, when `state` is "failed". */
  failure: string | null;
};

export type CoachModelSnapshot = {
  /**
   * The stock choice: "off" while the router is chosen (no stock model is
   * then; `router.chosen` says the router is).
   */
  choice: BrainTier;
  /**
   * The router's row: null while this build does not offer it (the row does
   * not exist; the snapshot is then exactly as before the router).
   */
  router: CoachRouterSnapshot | null;
  state: CoachModelState;
  rows: readonly CoachModelRow[];
  cloud: CoachCloudEntry;
  /** Rust's reason for the last failed load of the chosen model. */
  failure: string | null;
  /**
   * What the loaded model takes, as an honest lower bound: its size on disk.
   * Rust reports nothing finer. Null when nothing is resident.
   */
  residentBytes: number | null;
  /** The machine's memory, or null when unknown. */
  systemMemoryMb: number | null;
  /** The resident model's name from its GGUF metadata. */
  modelName: string | null;
  /** The model download, whichever tier it is for, or null. */
  download: CoachModelDownload | null;
};

/**
 * The two local tiers, named by what they are. The sizes are the published
 * GGUF files (`useCoachDownload.ts` MODEL_URLS; `models.rs` floors), shown
 * until a tier is on disk and its real size is known.
 */
export const COACH_MODEL_TIERS: readonly { tier: ModelTier; name: string; downloadBytes: number }[] = [
  { tier: "standard", name: "Qwen3 4B", downloadBytes: 2_497_280_256 },
  { tier: "full", name: "Qwen3 8B", downloadBytes: 5_027_783_488 },
];

/**
 * Room kept beyond the weights: the speech engine and the voices that follow
 * them (about 200 MB together) and a little air.
 */
export const COACH_DOWNLOAD_MARGIN_BYTES = 300_000_000;

/** Room for a download of `remaining` bytes, given `free` on the volume. */
export function downloadSpace(remaining: number, free: number | null | undefined): CoachModelSpace | null {
  if (free === null || free === undefined || !(free >= 0)) return null;
  const needBytes = remaining + COACH_DOWNLOAD_MARGIN_BYTES;
  const state = free < needBytes ? "short" : free < remaining * 1.5 ? "tight" : "ok";
  return { state, needBytes, freeBytes: free };
}

// ── State ────────────────────────────────────────────────────────────

let choice: CoachChoice = "off";
let disk: ModelStatus | null = null;
let systemMemoryMb: number | null = null;
/** From `get_coach_capabilities`; null until the gate has asked. */
let llmCompiled: boolean | null = null;
let gateOpen = false;
let takeRunning = false;

/** The in-flight `load_coach_model` call, if one is running. */
let inFlight: Promise<boolean> | null = null;
let inFlightTier: LoadTier | null = null;
/** Whether a model is resident, as far as this side knows. */
let resident = false;
/**
 * Which one: a stock tier, the router (Rust's `modelRole`, never guessed from
 * the disk), or null when not known.
 */
let residentTier: LoadTier | null = null;
/** The weights the resident model was loaded from (`stampFor()`). */
let residentStamp: string | null = null;
let modelName: string | null = null;
let failure: { tier: LoadTier; stamp: string; reason: string | null } | null = null;
/** An unload on its way: nothing new loads until Rust has answered it. */
let unloading = false;
/** What that unload drops, for the router's "unloading". */
let unloadingTier: LoadTier | null = null;
/** The router's Remove on its way (it unloads first when resident). */
let removingRouter = false;
let download: CoachModelDownload | null = null;
let routerDownload: CoachRouterDownload | null = null;
/**
 * The router's download events, numbered by Rust in start order like every
 * download's (review c3d3g L1): the highest router number seen, and the
 * oldest still listened to. A press of Download moves the floor above every
 * router number seen, and then to the number Rust returns, so a stopped
 * transfer's late word cannot put a newer transfer's row back to "paused".
 * Module state: a webview reload starts it at 0, so a pre-reload event that
 * lands between the next press and Rust's answer is still taken (Rust's own
 * `download_event_current` drops older router transfers, and the new one's
 * next progress event says "running" again).
 */
let routerGenSeen = 0;
let routerGenFloor = 0;
type DownloadPort = {
  start: (tier: ModelTier) => void;
  pause: () => void;
  /** Stop `tier`'s download (running or paused) and remove its bytes. */
  cancel: (tier: ModelTier) => void;
};
let downloadPort: DownloadPort | null = null;
/**
 * Whether the saved choice has been read (or the player has picked). Until
 * then "off" is only the default, and nothing is unloaded for it.
 */
let choiceKnown = false;
/** The startup probe threw: what the build can do is unknown until it is asked again. */
let probeFailed = false;
let probing = false;
/**
 * A failed load whose follow-up question failed too: Rust may still hold
 * the previous model. Asked again (`isCoachLoaded`) before anything is decided.
 */
let residentUnknown = false;
let asking = false;
let inputWhileAsking = false;

/** The click sounding, or a Path Session in progress: no load starts. */
function holding(): boolean {
  return takeRunning || coachSessionBusy();
}

const listeners = new Set<() => void>();
let snapshot: CoachModelSnapshot = buildSnapshot();
// A Session ending (back to idle or at its recap) may let a held load start.
subscribeCoachSessionBusy(() => {
  syncHold();
  reconcile();
});

/**
 * Rust's hold on background model work (leg c3d3a, review M1), kept equal to
 * `holding()`: up for the whole of a Take or a Path Session. A load in flight
 * runs on, but no router warm-up starts while it is up and one that runs is
 * stopped; lowering it lets Rust run a warm-up the router is owed. Sent only
 * once the startup gate is open (no load can exist before), on each change.
 */
let sentHold: boolean | null = null;

/**
 * A hold whose message and its one resend both failed is sent again on a
 * short timer too, not only at the next input (c3d3f review, finding 5): an
 * idle reloaded page must not leave the old page's raise in Rust. A few tries,
 * each sending `holding()` as it is then (so a raise during a Take or a
 * Session, never a lower); any message that gets through ends them.
 */
const HOLD_RETRY_MS = 2_000;
const HOLD_RETRY_TRIES = 3;
let holdRetryTimer: ReturnType<typeof setTimeout> | null = null;
let holdRetriesLeft = HOLD_RETRY_TRIES;

function stopHoldRetry(): void {
  if (holdRetryTimer !== null) clearTimeout(holdRetryTimer);
  holdRetryTimer = null;
}

function scheduleHoldRetry(): void {
  if (holdRetryTimer !== null || holdRetriesLeft <= 0) return;
  holdRetriesLeft -= 1;
  holdRetryTimer = setTimeout(() => {
    holdRetryTimer = null;
    if (sentHold === null) syncHold(false);
  }, HOLD_RETRY_MS);
}

function syncHold(retry = true): void {
  if (!gateOpen || IS_MOBILE) return;
  const held = holding();
  if (held === sentHold) return;
  sentHold = held;
  // Numbered, so Rust applies the latest even if two arrive out of order;
  // a failed one is sent again once, with a new number (re-read L2).
  const seq = newHoldSeq();
  void setCoachHold(held, seq)
    .then(() => {
      // Got through: no timer retry is owed, unless a newer message failed
      // since (then `sentHold` is null and its retry stands).
      if (sentHold === held) {
        stopHoldRetry();
        holdRetriesLeft = HOLD_RETRY_TRIES;
      }
      // Lowering the hold is when Rust warms a cold router: ask what it
      // holds now, so its row leaves "warming" (leg c3d3b).
      if (!held && resident && residentTier === ROUTER_TIER && residentRoleCaps.routerCold) void refreshRole();
    })
    .catch(() => {
      if (sentHold !== held) return;
      sentHold = null;
      if (retry) syncHold(false);
      else scheduleHoldRetry();
    });
}

/** Ask Rust for the resident model's role again (a cold router warming). */
async function refreshRole(): Promise<void> {
  try {
    const caps = await getCoachCapabilities();
    if (resident && caps.modelResident) noteRole(caps);
  } catch {
    // Still as last known.
  }
  emit();
}

// ── Reading ──────────────────────────────────────────────────────────

/** True while a load is running. */
export function coachLoadPending(): boolean {
  return inFlight !== null;
}

/** True when a model is resident and nothing has unloaded it since. */
export function coachResident(): boolean {
  return resident;
}

/**
 * What the resident model is, as Rust last said (`modelRole`,
 * `routerCatalogue`). Empty reads as a stock model (`residentRole`).
 */
let residentRoleCaps: Partial<Pick<CoachCapabilities, "modelRole" | "routerCatalogue" | "routerCold">> = {};

function noteRole(caps: Partial<Pick<CoachCapabilities, "modelRole" | "routerCatalogue" | "routerCold">>): void {
  residentRoleCaps = { modelRole: caps.modelRole ?? null, routerCatalogue: caps.routerCatalogue ?? null, routerCold: caps.routerCold ?? false };
}

/**
 * True when a model is resident that may do this (`modelMay`, leg c3d3a): a
 * stock model may do everything, the router only Ask's choice. The tips,
 * drill lines and reports read this rather than `coachResident()`, so with
 * the router resident they behave exactly as with Off.
 */
export function coachResidentMay(use: ModelUse): boolean {
  if (!resident) return false;
  return modelMay(use, { modelResident: true, ...residentRoleCaps });
}

/** A resident model that may reword the coach's own lines (tips, drill lines): never the router. */
export function coachMayReword(): boolean {
  return coachResidentMay({ kind: "generate", gen: "tip" });
}

export function getCoachModelSnapshot(): CoachModelSnapshot {
  return snapshot;
}

export function subscribeCoachModel(listener: () => void): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

// ── Inputs ───────────────────────────────────────────────────────────

/**
 * The player's choice: the restored `coachBrainTier`, a pick in the
 * selector, or Settings' tier buttons. A new pick clears a remembered
 * failure: picking is a press, and a press may try again.
 */
export function setCoachModelChoice(next: CoachChoice): void {
  const wasKnown = choiceKnown;
  choiceKnown = true;
  if (next === choice && wasKnown) return;
  choice = next;
  failure = null;
  // A pick is a press: a startup probe that failed is asked again.
  if (probeFailed) void probe();
  reconcile();
}

/**
 * The saved choice, read at startup (`useCoachDownload`); `undefined` when
 * nothing was saved or it could not be read. Either way the choice is now
 * known, and only from here may a reconcile unload anything.
 */
export function restoreCoachModelChoice(saved: CoachChoice | undefined): void {
  choiceKnown = true;
  // "router" is kept whatever this build offers: it is honoured only while
  // the router is offered and whole on disk (`loadable`), and otherwise runs
  // as Off without the stored value being rewritten.
  if ((saved === "off" || saved === "standard" || saved === "full" || saved === ROUTER_TIER) && saved !== choice) {
    choice = saved;
    failure = null;
  }
  reconcile();
}

/** What is on disk and how big the machine is (`useCoachDownload`). */
export function setCoachModelDisk(status: ModelStatus | null, memoryMb: number | null): void {
  disk = status;
  systemMemoryMb = memoryMb && memoryMb > 0 ? memoryMb : null;
  reconcile();
}

/** The click is running: no load starts until it stops. */
export function setCoachTakeRunning(running: boolean): void {
  if (running === takeRunning) return;
  takeRunning = running;
  syncHold();
  // The click stopping is a moment to ask again after a failed probe.
  if (!running && probeFailed) void probe();
  reconcile();
}

/**
 * After first paint, once the app is idle: ask Rust what this build can do
 * and whether a model is already resident (a reloaded webview keeps the
 * Rust side's), then load the chosen model if it may be.
 */
export async function openCoachStartupGate(): Promise<void> {
  if (gateOpen || IS_MOBILE) return;
  gateOpen = true;
  syncHold();
  await probe();
}

/**
 * The startup probe. A throw leaves the build's abilities unknown and the
 * chosen row "failed" with Retry; Retry, a pick or the click stopping asks
 * again. Never in a loop: only those presses and moments call it.
 */
async function probe(): Promise<void> {
  if (probing) return;
  probing = true;
  try {
    const [caps, loaded] = await Promise.all([getCoachCapabilities(), isCoachLoaded()]);
    llmCompiled = caps.llmCompiled;
    probeFailed = false;
    if (loaded && !resident && !inFlight) {
      resident = true;
      if (caps.modelRole === "router") {
        // The router, by Rust's own word (warm-read F5): never a stock tier
        // guessed from the disk, so a stock choice is not "current" and the
        // next reconcile loads it.
        residentTier = ROUTER_TIER;
      } else {
        // With one tier on disk, that is what Rust holds. With both, which
        // one is not known: left unknown, the next reconcile asks for the
        // chosen one, which Rust does nothing for when it already holds it.
        const onDisk = tiersOnDisk(disk);
        residentTier = onDisk.length === 1 ? onDisk[0] : null;
      }
      residentStamp = residentTier ? stampFor(residentTier) : null;
      modelName = caps.modelName;
      noteRole(caps);
    }
  } catch {
    probeFailed = true;
  }
  probing = false;
  reconcile();
}

/** Retry after a failure: the player's press. Still waits for a Take. */
export function retryCoachModel(): void {
  failure = null;
  if (probeFailed) {
    void probe();
    return;
  }
  reconcile();
}

// ── Downloads (the player's press only) ──────────────────────────────

/** Where the download stands (`useCoachDownload`, which runs it). */
export function setCoachModelDownload(next: CoachModelDownload | null): void {
  download = next;
  emit();
}

/** `useCoachDownload` hands over its start and pause; returns the undo. */
export function registerCoachDownloadPort(port: DownloadPort): () => void {
  downloadPort = port;
  return () => {
    if (downloadPort === port) downloadPort = null;
  };
}

/**
 * The selector's Download (or Resume) press. Refused, returning false, when
 * the row may not offer one: a download already running, the tier on disk,
 * not enough room, a machine or build that cannot run the model.
 */
export function startCoachModelDownload(tier: ModelTier): boolean {
  const row = snapshot.rows.find((r) => r.tier === tier);
  if (!downloadPort || !row?.canDownload) return false;
  downloadPort.start(tier);
  return true;
}

/** Pause: Rust stops curl and keeps the bytes; Resume picks them up. */
export function pauseCoachModelDownload(): void {
  if (download?.phase === "running") downloadPort?.pause();
}

/**
 * Cancel: stop `tier`'s download, running or paused, and remove the bytes
 * fetched so far. Refused (false) when the row has nothing to cancel.
 */
export function cancelCoachModelDownload(tier: ModelTier): boolean {
  const own = snapshot.rows.find((r) => r.tier === tier)?.download;
  if (!downloadPort || !own || (own.phase !== "running" && own.phase !== "paused")) return false;
  downloadPort.cancel(tier);
  return true;
}

// ── The router (leg c3d3b): its download and Remove, the player's press only ──

/** The router's download, from `useCoachDownload`'s event listeners. */
export function setCoachRouterDownload(next: CoachRouterDownload | null): void {
  routerDownload = next;
  emit();
}

/**
 * Whether the router's download is running. A stock download is refused
 * while it is (`useCoachDownload.handleStartDownload`), from every screen,
 * as the selector's rows already refuse one (review finding 1).
 */
export function coachRouterDownloadRunning(): boolean {
  return routerDownload?.phase === "running";
}

/**
 * False for a router download event older than the transfer this app last
 * started (it is dropped); notes its number otherwise. Events without a
 * number (an older backend) are taken, as the stock tiers' are.
 */
export function routerDownloadEventCurrent(generation: number | undefined): boolean {
  if (typeof generation !== "number") return true;
  if (generation < routerGenFloor) return false;
  routerGenSeen = Math.max(routerGenSeen, generation);
  return true;
}

/**
 * The router row's Download (or Resume) press. Refused, returning false,
 * when its row offers none (not offered, on disk, a download of any model
 * running, no room, a build that cannot run it).
 */
export function startCoachRouterDownload(): boolean {
  const r = snapshot.router;
  if (!r?.canDownload) return false;
  const kept = r.status.partialBytes;
  routerDownload = {
    phase: "running",
    stage: "transfer",
    fraction: kept > 0 ? Math.min(1, kept / r.status.downloadBytes) : null,
    downloadedBytes: kept > 0 ? kept : null,
    totalBytes: r.status.downloadBytes,
    error: null,
    code: null,
  };
  emit();
  // Anything numbered before this start is stale from here on, even before
  // Rust answers with this transfer's own number (which is above them all).
  routerGenFloor = routerGenSeen + 1;
  void startRouterDownload(r.status.url).then((generation) => {
    if (typeof generation !== "number") return;
    routerGenSeen = Math.max(routerGenSeen, generation);
    routerGenFloor = Math.max(routerGenFloor, generation);
  }, (e: unknown) => {
    routerDownload = { ...(routerDownload ?? { stage: "transfer", fraction: null, downloadedBytes: null, totalBytes: null }), phase: "failed", error: String(e), code: null };
    emit();
  });
  return true;
}

/** Pause the router's download: Rust keeps the bytes; Resume picks them up. */
export function pauseCoachRouterDownload(): boolean {
  const r = snapshot.router;
  if (!r || r.download?.phase !== "running") return false;
  void pauseRouterDownload(r.status.url).catch(() => {});
  return true;
}

/** Discard the router's download, running or paused: its bytes are removed. */
export function cancelCoachRouterDownload(): boolean {
  const r = snapshot.router;
  const phase = r?.download?.phase;
  if (!r || (phase !== "running" && phase !== "paused")) return false;
  void discardRouterDownload(r.status.url)
    .catch(() => {})
    .then(() => refreshDisk());
  return true;
}

/**
 * The router row's Remove: Rust unloads it first when it is the resident
 * model (up to `ROUTER_UNLOAD_BUSY_MS`; the row reads "unloading"), then
 * removes its file. The stored choice is left as it is (with no file the
 * router choice runs as Off). Resolves when done; false when there was
 * nothing to remove or Rust refused.
 */
export async function removeCoachRouter(): Promise<boolean> {
  const r = snapshot.router;
  if (!r || removingRouter || r.download?.phase === "running") return false;
  removingRouter = true;
  emit();
  let ok = true;
  try {
    await removeRouter();
    if (residentTier === ROUTER_TIER) {
      resident = false;
      residentTier = null;
      residentStamp = null;
      modelName = null;
      residentRoleCaps = {};
    }
  } catch {
    ok = false;
  }
  removingRouter = false;
  routerDownload = null;
  await refreshDisk();
  return ok;
}

/** Ask Rust what is on disk now (after a discard or a Remove). */
async function refreshDisk(): Promise<void> {
  try {
    disk = await getModelStatus();
  } catch {
    // Keep what was known.
  }
  reconcile();
}

// ── The machine ──────────────────────────────────────────────────────

/** Which weights `tier` has on disk; new weights for it change this. */
function stampFor(tier: LoadTier): string {
  if (tier === ROUTER_TIER) {
    const r = disk?.router;
    return r?.onDisk ? `${ROUTER_TIER}:${r.downloadBytes}:${r.catalogueVersion}` : "none";
  }
  const t = tierOnDisk(disk, tier);
  return t ? `${tier}:${t.sizeBytes}:${t.family ?? ""}` : "none";
}

function recommended(tier: ModelTier): boolean {
  // Unknown is not "too small" (Rust's own rule, `models::recommendations`).
  if (!disk) return true;
  return tier === "full" ? disk.studioRecommended : disk.standardRecommended;
}

/**
 * This tier's download as the row shows it: the one running (or stopped)
 * in this session, else a paused one Rust kept on disk from before (a pause
 * survives a restart, so its bytes and Resume do too).
 */
function downloadOf(tier: ModelTier, onDisk: boolean, downloadBytes: number): CoachModelDownload | null {
  if (download?.tier === tier) return download;
  const kept = onDisk ? 0 : partialBytes(disk, tier);
  if (kept <= 0) return null;
  return {
    tier,
    phase: "paused",
    stage: "brain",
    fraction: Math.min(1, kept / downloadBytes),
    downloadedBytes: kept,
    totalBytes: downloadBytes,
    error: null,
    code: null,
  };
}

function rowFor(tier: ModelTier, name: string, downloadBytes: number): CoachModelRow {
  const t = tierOnDisk(disk, tier);
  const onDisk = t !== null;
  const sizeBytes = t ? t.sizeBytes || downloadBytes : downloadBytes;
  const own = downloadOf(tier, onDisk, downloadBytes);
  const space = onDisk
    ? null
    : downloadSpace(Math.max(0, downloadBytes - partialBytes(disk, tier)), disk?.freeBytes);
  const row = (state: CoachModelRowState, why: CoachModelWhy | null = null): CoachModelRow => ({
    tier,
    name,
    state,
    why,
    sizeBytes,
    download: own,
    // Rust runs one download at a time, so nothing is offered while one
    // runs; a paused, failed or cancelled one of this tier is taken up by
    // the same press. Only into this tier's own empty place on disk, and
    // only when it fits.
    canDownload:
      state === "notDownloaded" &&
      why === null &&
      disk !== null &&
      download?.phase !== "running" &&
      routerDownload?.phase !== "running" &&
      space?.state !== "short",
    space,
    lowMemory: !recommended(tier),
  });
  if (IS_MOBILE) return row("notOnThisDevice", "phone");
  if (llmCompiled === false) return row("notOnThisDevice", "noLlm");
  if (!t) return row("notDownloaded", unplacedBrain(disk) ? "unplaced" : null);
  if (t.updateRecommended) return row("notDownloaded", "update");
  if (resident && residentTier === tier && inFlightTier === null) return row("ready");
  if (inFlightTier === tier) return row("loading");
  if (failure?.tier === tier && failure.stamp === stampFor(tier)) return row("failed");
  // The startup probe failed: this build's abilities are unknown, so the
  // chosen model cannot be waiting for anything. It says so, with Retry.
  if (probeFailed && llmCompiled === null && choice === tier) return row("failed");
  return row(choice === tier ? "waiting" : "onDisk");
}

function buildSnapshot(): CoachModelSnapshot {
  const rows = COACH_MODEL_TIERS.map((t) => rowFor(t.tier, t.name, t.downloadBytes));
  const chosen = rows.find((r) => r.tier === choice);
  const state: CoachModelState = !chosen
    ? "off"
    : chosen.state === "onDisk"
      ? "waiting"
      : chosen.state;
  const residentRow = resident ? rows.find((r) => r.tier === residentTier) : undefined;
  const router = routerSnapshot();
  const routerBytes = resident && residentTier === ROUTER_TIER && disk?.router ? disk.router.downloadBytes : null;
  return {
    choice: choice === ROUTER_TIER ? "off" : choice,
    router,
    state,
    rows,
    cloud: null,
    failure: state === "failed" ? (failure?.reason ?? null) : null,
    residentBytes: residentRow ? residentRow.sizeBytes : routerBytes,
    systemMemoryMb,
    modelName: resident ? modelName : null,
    download,
  };
}

/** The router's row, or null while this build does not offer it. */
function routerSnapshot(): CoachRouterSnapshot | null {
  const status = disk?.router ?? null;
  if (!status) return null;
  const chosen = choice === ROUTER_TIER;
  const isResident = resident && residentTier === ROUTER_TIER;
  const own: CoachRouterDownload | null =
    routerDownload ??
    (!status.onDisk && status.partialBytes > 0
      ? {
          phase: "paused",
          stage: "transfer",
          fraction: Math.min(1, status.partialBytes / status.downloadBytes),
          downloadedBytes: status.partialBytes,
          totalBytes: status.downloadBytes,
          error: null,
          code: null,
        }
      : null);
  const space = status.onDisk
    ? null
    : downloadSpace(Math.max(0, status.downloadBytes - status.partialBytes), disk?.freeBytes);
  const failedHere = failure?.tier === ROUTER_TIER && failure.stamp === stampFor(ROUTER_TIER);
  let state: CoachRouterState;
  if (IS_MOBILE || llmCompiled === false) state = "notOnThisDevice";
  else if (removingRouter || (unloading && unloadingTier === ROUTER_TIER)) state = "unloading";
  else if (!status.onDisk) state = "notDownloaded";
  else if (inFlightTier === ROUTER_TIER) state = "loading";
  else if (isResident && inFlightTier === null) state = residentRoleCaps.routerCold ? "warming" : "ready";
  else if (failedHere) state = "failed";
  else if (probeFailed && llmCompiled === null && chosen) state = "failed";
  else state = chosen ? "waiting" : "onDisk";
  return {
    chosen,
    state,
    held: holding(),
    status,
    download: own,
    canDownload:
      state === "notDownloaded" &&
      download?.phase !== "running" &&
      routerDownload?.phase !== "running" &&
      space?.state !== "short",
    space,
    failure: state === "failed" ? (failure?.tier === ROUTER_TIER ? failure.reason : null) : null,
  };
}

function emit(): void {
  snapshot = buildSnapshot();
  for (const listener of [...listeners]) listener();
}

/** May `tier` be loaded at all (not: may it be loaded now)? */
function loadable(tier: LoadTier): boolean {
  if (tier === ROUTER_TIER) {
    // Offered (Rust lists it only then) and whole on disk; nothing else.
    return !IS_MOBILE && llmCompiled === true && disk?.router?.onDisk === true;
  }
  const t = tierOnDisk(disk, tier);
  return !IS_MOBILE && llmCompiled === true && t !== null && !t.updateRecommended;
}

/**
 * Bring residency in line with the choice. Every input ends here, and so
 * does every load and unload when it returns, so a pick during a load, Off
 * during a load or a download landing mid-load is settled by the same code.
 */
function reconcile(): void {
  // A hold whose message never got through (both tries failed, as the first
  // one after a webview reload can) is sent again here, on the next probe or
  // input, until one does (warm read, F6): a reloaded page's first lower is
  // what retires the old page's raise in Rust. Nothing is in flight while
  // `sentHold` is null, so this never sends twice at once, and nothing a send
  // does on its way back calls `reconcile`.
  if (sentHold === null) syncHold();
  if (asking) {
    // An input while Rust is being asked is settled when the answer comes,
    // even if the answer is another throw.
    inputWhileAsking = true;
    emit();
    return;
  }
  if (IS_MOBILE || inFlight || unloading || probing || removingRouter) {
    emit();
    return;
  }
  const want = choice === "off" ? null : choice;
  const stamp = want ? stampFor(want) : "none";
  const failedHere = want !== null && failure?.tier === want && failure.stamp === stamp;

  if (residentUnknown) {
    // Rust may or may not hold a model. Off unloads either way (harmless if
    // nothing is there); anything else asks first.
    if (want === null && choiceKnown) {
      void unload();
      return;
    }
    void askResident();
    return;
  }

  if (resident) {
    // The role counts as much as the tier (warm-read F5): the router is never
    // the current model for a stock choice, nor a stock model for the router.
    const roleMatches = (residentRoleCaps.modelRole === "router") === (want === ROUTER_TIER);
    const current = want !== null && residentTier === want && residentStamp === stamp && roleMatches;
    // The router resident in a language it is not offered in: nothing asks
    // it there, so it does not hold the memory. It went in under another
    // language (the player switched, or it loaded before the stored language
    // was read at startup); it loads again once the language is its own.
    if (current && want === ROUTER_TIER && choiceKnown && !routerLangHere()) {
      void unload();
      return;
    }
    // Until the saved choice is read, "off" is only the default: nothing is
    // unloaded for it. Until the disk is read, only Off unloads.
    if (!current && choiceKnown) {
      if (want === null || (disk !== null && !loadable(want))) {
        void unload();
        return;
      }
      // The router chosen in a language it does not work in: nothing would
      // ask it, so it is not loaded, and a stock model goes as with Off. It
      // stays chosen and loads once the app's language is one of its own.
      if (want === ROUTER_TIER && !routerLangHere()) {
        void unload();
        return;
      }
      // The router loads only once it is known to be offered and whole.
      if (want === ROUTER_TIER && !loadable(want)) {
        emit();
        return;
      }
      // Another model, or new weights for this one: Rust swaps them on its
      // own thread. Not while a Take or a Session runs, and not twice after a failure.
      if (gateOpen && !holding() && !failedHere) {
        void load(want, stamp);
        return;
      }
    }
    emit();
    return;
  }

  if (want !== null && gateOpen && !holding() && !failedHere && loadable(want) && (want !== ROUTER_TIER || routerLangHere())) {
    void load(want, stamp);
    return;
  }
  emit();
}

/** Whether the router works in the app's language (`ROUTER_LANGS`). */
function routerLangHere(): boolean {
  return routerLangOn(i18n.language ?? "en");
}

// A language change settles the router's residency: it loads once the app
// speaks one of its languages. Nothing happens unless the router is chosen,
// so a stock or Off player's loader never moves for it.
i18n.on("languageChanged", () => {
  if (choice === ROUTER_TIER) reconcile();
});

async function load(tier: LoadTier, stamp: string): Promise<void> {
  inFlightTier = tier;
  inFlight = workerJob("load", loadCoachModel(tier)).catch(() => false);
  emit();
  let ok = await inFlight;
  let reason: string | null = null;
  let stillResident: boolean | null = ok ? true : null;
  // What was asked for; Rust says otherwise only if it holds another.
  let roleCaps: Partial<Pick<CoachCapabilities, "modelRole" | "routerCatalogue" | "routerCold">> =
    tier === ROUTER_TIER ? { modelRole: "router" } : { modelRole: "stock" };
  try {
    const caps = await getCoachCapabilities();
    stillResident = caps.modelResident;
    modelName = caps.modelName;
    reason = caps.loadError;
    if (caps.modelRole !== undefined) roleCaps = caps;
  } catch {
    // Keep what the load itself said; after a failure that is nothing.
  }
  noteRole(roleCaps);
  inFlight = null;
  inFlightTier = null;
  if (ok && (roleCaps.modelRole === "router") !== (tier === ROUTER_TIER)) {
    // Rust says it holds the other kind of model than the one asked for: a
    // failure of this load, remembered (so never a loop), with the resident
    // model named by its role (warm-read F5).
    ok = false;
    stillResident = true;
    reason = reason ?? "another model is resident";
  }
  if (ok) {
    resident = true;
    residentTier = tier;
    residentStamp = stamp;
    failure = null;
  } else {
    // A refusal may leave the previous model in place, or none at all; Rust
    // knows which. If it could not be asked, nobody knows: the next
    // reconcile asks again before it decides anything.
    if (stillResident === null) {
      residentUnknown = true;
    } else {
      resident = stillResident;
      if (!resident) {
        residentTier = null;
        residentStamp = null;
      } else if (roleCaps.modelRole === "router" && residentTier !== ROUTER_TIER) {
        // What is resident is named by its role, never by the last guess.
        residentTier = ROUTER_TIER;
        residentStamp = stampFor(ROUTER_TIER);
      } else if (roleCaps.modelRole !== "router" && residentTier === ROUTER_TIER) {
        residentTier = null;
        residentStamp = null;
      }
    }
    failure = { tier, stamp, reason };
  }
  reconcile();
}

/**
 * Residency was lost track of (a failed load, then a failed question):
 * ask Rust. If that throws too, it stays unknown until the next input,
 * never in a loop.
 */
async function askResident(): Promise<void> {
  asking = true;
  inputWhileAsking = false;
  emit();
  let answer: boolean | null = null;
  try {
    answer = await isCoachLoaded();
  } catch {
    // Still unknown.
  }
  asking = false;
  if (answer === null) {
    // No loop: only an input that arrived meanwhile is settled now (Off
    // unloads regardless; anything else asks once more).
    if (inputWhileAsking) {
      inputWhileAsking = false;
      reconcile();
    } else {
      emit();
    }
    return;
  }
  residentUnknown = false;
  resident = answer;
  // Which weights it holds is not known: not "current" for any choice, so
  // the next decision reloads (a no-op in Rust for the same file) or unloads.
  residentTier = null;
  residentStamp = null;
  reconcile();
}

async function unload(): Promise<void> {
  residentUnknown = false;
  unloadingTier = residentTier;
  resident = false;
  residentTier = null;
  residentStamp = null;
  modelName = null;
  residentRoleCaps = {};
  unloading = true;
  emit();
  try {
    await workerJob("unload", unloadCoachModel());
  } catch {
    // Nothing to unload, or the backend is already gone. Either way the
    // frontend's view is "not resident", which is what matters here.
  }
  unloading = false;
  unloadingTier = null;
  // A pick made while Rust was unloading is settled now, in order.
  reconcile();
}

/** Test seam — drops all module state without touching the backend. */
export function __resetCoachLoaderForTests(): void {
  choice = "off";
  disk = null;
  systemMemoryMb = null;
  llmCompiled = null;
  gateOpen = false;
  takeRunning = false;
  inFlight = null;
  inFlightTier = null;
  resident = false;
  residentTier = null;
  residentStamp = null;
  modelName = null;
  residentRoleCaps = {};
  failure = null;
  unloading = false;
  unloadingTier = null;
  removingRouter = false;
  download = null;
  routerDownload = null;
  routerGenSeen = 0;
  routerGenFloor = 0;
  downloadPort = null;
  choiceKnown = false;
  probeFailed = false;
  probing = false;
  residentUnknown = false;
  sentHold = null;
  stopHoldRetry();
  holdRetriesLeft = HOLD_RETRY_TRIES;
  asking = false;
  inputWhileAsking = false;
  setCoachSessionBusy(false);
  listeners.clear();
  snapshot = buildSnapshot();
}
