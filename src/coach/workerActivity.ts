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

function mark(): void {
  lastMark = Date.now();
}

/**
 * Marks `promise` as work on the worker and returns it unchanged (the same
 * resolution, the same rejection). A load or an unload also tells the
 * listeners of `onWorkerModelChange`: the resident model may be another one.
 */
export function workerJob<T>(kind: WorkerJobKind, promise: Promise<T>): Promise<T> {
  // A test double that returns nothing is passed through untouched.
  if (!promise || typeof (promise as { then?: unknown }).then !== "function") return promise;
  inFlight += 1;
  mark();
  if (kind === "load" || kind === "unload") for (const listener of [...modelListeners]) listener();
  const settle = (): void => {
    inFlight = Math.max(0, inFlight - 1);
    mark();
  };
  promise.then(settle, settle);
  return promise;
}

/** Whether something the frontend started holds the worker now, or did within the window. */
export function workerBusy(now: number = Date.now()): boolean {
  return inFlight > 0 || now - lastMark < WORKER_BUSY_WINDOW_MS;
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
}
