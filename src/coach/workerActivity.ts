/**
 * What the frontend itself started on the model's one worker thread, and when
 * (leg adv10, review adv9c finding 1). Rust's `coach_ask` deadline covers the
 * time a job waits in the worker's queue as well as its run, and a timed-out
 * outcome does not say which it was (no IPC change, no Rust change here). So
 * the relevance check's run record asks this instead: was the worker busy
 * with something the frontend started (a report, a summary, a tip or drill
 * rephrase, a load or an unload) when the check was sent? A timeout then is a
 * queue, not a slow model, and is not counted.
 *
 * Only the start and the settle of each call are kept, never what it said.
 * A frontend timeout does not stop the Rust job (`coachGenerate` races a
 * timer), and a load is followed by its warm-up, so "busy" also covers a
 * window after the call settled.
 */

/** What may hold the worker: a generation by kind, or a model load or unload. */
export type WorkerJobKind = "tip" | "drill" | "greeting" | "report" | "summary" | "chat" | "load" | "unload";

/** How long after a job started, or settled, the worker still counts as busy with it. */
export const WORKER_BUSY_WINDOW_MS = 15_000;

let inFlight = 0;
let lastMark = Number.NEGATIVE_INFINITY;
const modelListeners = new Set<() => void>();

/**
 * Leg advw: what holds the worker NOW, by kind, until it lets go: every
 * `workerJob` until its promise settles, and every Rust call `workerCall`
 * wraps until Rust itself returns. The second matters because a frontend
 * timeout settles `coachGenerate`'s promise while Rust is still generating
 * (a report past its 8 s): the worker is held until the command returns.
 * No window here: an Ask turn waits for this, not for the record's 15 s.
 */
const holds = new Map<number, WorkerJobKind>();
let nextHold = 0;
const freeListeners = new Set<() => void>();

function mark(): void {
  lastMark = Date.now();
}

function hold(kind: WorkerJobKind, promise: Promise<unknown>): void {
  nextHold += 1;
  const id = nextHold;
  holds.set(id, kind);
  const release = (): void => {
    if (!holds.delete(id) || holds.size > 0) return;
    for (const listener of [...freeListeners]) listener();
  };
  promise.then(release, release);
}

function isPromise(value: unknown): value is Promise<unknown> {
  return !!value && typeof (value as { then?: unknown }).then === "function";
}

/**
 * Marks `promise` as work on the worker and returns it unchanged (the same
 * resolution, the same rejection). A load or an unload also tells the
 * listeners of `onWorkerModelChange`: the resident model may be another one.
 */
export function workerJob<T>(kind: WorkerJobKind, promise: Promise<T>): Promise<T> {
  // A test double that returns nothing is passed through untouched.
  if (!isPromise(promise)) return promise;
  inFlight += 1;
  mark();
  if (kind === "load" || kind === "unload") for (const listener of [...modelListeners]) listener();
  const settle = (): void => {
    inFlight = Math.max(0, inFlight - 1);
    mark();
  };
  promise.then(settle, settle);
  hold(kind, promise);
  return promise;
}

/**
 * Marks a Rust command's own promise (`invoke`, before any frontend timer is
 * raced against it) as holding the worker until Rust returns; returns it
 * unchanged. `coachGenerate` passes its call here.
 */
export function workerCall<T>(kind: WorkerJobKind, call: Promise<T>): Promise<T> {
  if (!isPromise(call)) return call;
  hold(kind, call);
  return call;
}

/** Whether something the frontend started holds the worker now, or did within the window. */
export function workerBusy(now: number = Date.now()): boolean {
  return inFlight > 0 || holds.size > 0 || now - lastMark < WORKER_BUSY_WINDOW_MS;
}

/** What a waiting Ask turn tells the player the worker is doing. */
export type WorkerHolder = "report" | "other";

/**
 * Leg advw: what holds the worker now, or null when nothing the frontend
 * started does. A report or a session summary reads "report" (the player
 * just stopped and is reading it); anything else "other".
 */
export function workerHeld(): WorkerHolder | null {
  if (holds.size === 0) return null;
  for (const kind of holds.values()) if (kind === "report" || kind === "summary") return "report";
  return "other";
}

/** Called once each time the last hold lets go (`workerHeld` turns null). */
export function onWorkerFree(listener: () => void): () => void {
  freeListeners.add(listener);
  return () => {
    freeListeners.delete(listener);
  };
}

/** Called at the start of every model load or unload (`workerJob` "load" / "unload"). */
export function onWorkerModelChange(listener: () => void): () => void {
  modelListeners.add(listener);
  return () => {
    modelListeners.delete(listener);
  };
}

/** Tests only. */
export function __resetWorkerActivityForTests(): void {
  inFlight = 0;
  lastMark = Number.NEGATIVE_INFINITY;
  holds.clear();
  freeListeners.clear();
}
