import { useEffect, useSyncExternalStore } from "react";
import { storeLoad, storeSave } from "../ipc";

export type WarmupNoteNames = "fixed-do" | null;
type Snapshot = {
  preference: WarmupNoteNames;
  status: "loading" | "ready" | "unavailable";
  saving: boolean;
};

const KEY = "coach.warmupNoteNames";
const listeners = new Set<() => void>();
let snapshot: Snapshot = { preference: null, status: "loading", saving: false };
let loading: Promise<void> | undefined;
let writes = Promise.resolve();
let pending = 0;

function publish(change: Partial<Snapshot>) {
  snapshot = { ...snapshot, ...change };
  for (const listener of listeners) listener();
}

function loadPreference(): Promise<void> {
  loading ??= storeLoad<unknown>(KEY).then(
    (value) => {
      if (value === undefined || value === null || value === "fixed-do") {
        publish({ preference: value ?? null, status: "ready" });
      } else {
        publish({ status: "unavailable" });
      }
    },
    () => {
      // A later Ask request or Notebook visit can retry a transient I/O failure.
      // A successful read of an unfamiliar value stays cached and protected.
      loading = undefined;
      publish({ status: "unavailable" });
    },
  );
  return loading;
}

/** The last confirmed style, including when Ask is opened before the Notebook. */
export async function readWarmupNoteNames(): Promise<WarmupNoteNames> {
  await loadPreference();
  if (snapshot.status !== "ready") throw new Error("Warm-up note names are unavailable");
  return snapshot.preference;
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => { listeners.delete(listener); };
}

const getSnapshot = () => snapshot;

export function useWarmupNoteNames(): Snapshot {
  const value = useSyncExternalStore(subscribe, getSnapshot, getSnapshot);
  useEffect(() => { void loadPreference(); }, []);
  return value;
}

/** Serialize edits from Ask and Notebook; publish the new style after the local file is saved. */
export async function saveWarmupNoteNames(value: WarmupNoteNames): Promise<void> {
  pending += 1;
  if (pending === 1) publish({ saving: true });
  const save = writes.then(async () => {
    const previous = await readWarmupNoteNames();
    if (value === previous) return;
    try {
      await storeSave(KEY, value, { flush: true });
    } catch (error) {
      // A failed flush can leave the new value in Tauri's in-memory store.
      // Restore the confirmed value before another setting's auto-save can retain this edit.
      try {
        await storeSave(KEY, previous);
      } catch {
        publish({ status: "unavailable" });
      }
      throw error;
    }
    publish({ preference: value });
  });
  writes = save.catch(() => {});
  try {
    await save;
  } finally {
    pending -= 1;
    if (pending === 0) publish({ saving: false });
  }
}
