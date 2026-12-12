/**
 * The player's say over the 3D neck, and what the stage learned on its own.
 *
 * - `stage.neck3d`: the player's opt-in to the 3D neck ("Realistic neck",
 *   Settings > Appearance). Absent, or "off", or a value this build does not
 *   know: the flat SVG neck. "on" (written since wave 3) or "auto" (written by
 *   older builds, and only ever by a player switching the row off and on
 *   again, since absent was the 3D default then): the 3D neck where the
 *   machine can draw it. The flat neck is the default since 2026-12-09: the
 *   owner and two reviewers found it easier to read during a Take (w3-neck).
 * - `stage.forceFlat`: set by the frame-time guard (`speed.ts`) when this
 *   machine drew the neck too slowly for a GPU on two launches in a row
 *   (`stage.slowStrikes` counts them; a fast probe resets it). One slow probe
 *   only flattens that session: a busy moment must not take the 3D neck away
 *   for good (card #97). Settings offers to try again.
 *
 * - `stage.takeFps`: absent, or a number of frames a second that a Take is
 *   drawn at whatever the machine's hints say, or `"display"` for the 3D neck
 *   to follow the display during a Take on this machine (`takeRate.ts`). No
 *   switch in Settings yet: it is how the e2e probe measures a rate, and a
 *   way out on a machine the hints misjudge.
 *
 * All live in the settings store. The stage waits for them (`ready`) before
 * it picks a backend, so a flat machine never shows a 3D frame first.
 */
import { useSyncExternalStore } from "react";
import { storeLoad, storeSave } from "../ipc";
import { setTakeFpsOverride } from "./takeRate";
import { hasHardwareDirect3D } from "./webgl";

/** "on": the player asked for the 3D neck. "off": they did not (the default). */
export type Neck3dMode = "on" | "off";
export type StagePrefs = { readonly neck3d: Neck3dMode; readonly forceFlat: boolean };

/** A stored `stage.neck3d` as a mode: only an explicit opt-in is the 3D neck. */
export function readNeck3d(stored: unknown): Neck3dMode {
  return stored === "on" || stored === "auto" ? "on" : "off";
}

export const NECK3D_KEY = "stage.neck3d";
export const FORCE_FLAT_KEY = "stage.forceFlat";
export const TAKE_FPS_KEY = "stage.takeFps";
export const SLOW_STRIKES_KEY = "stage.slowStrikes";
/**
 * Set once the old Direct3D verdicts below were forgotten on this machine.
 * After that, a flat neck stored there is a new verdict (the step-down's, or
 * the probe's), and it is kept.
 */
export const D3D_RETRY_DONE_KEY = "stage.d3dRetryDone";
/** Slow probes on separate launches before the flat neck is remembered. */
export const STRIKES_TO_REMEMBER = 2;
let strikes = 0;

let prefs: StagePrefs = { neck3d: "off", forceFlat: false };
let loading: Promise<void> | null = null;
/** The store has answered (or failed to): `prefs` is the player's, not the defaults. */
let loaded = false;
const listeners = new Set<() => void>();

function set(patch: Partial<StagePrefs>) {
  prefs = { ...prefs, ...patch };
  listeners.forEach((fn) => fn());
}

/** Load once from the store; resolves (never rejects) when the prefs are known. */
export function stagePrefsReady(): Promise<void> {
  if (!loading) {
    loading = Promise.all([
      storeLoad<string>(NECK3D_KEY),
      storeLoad<boolean>(FORCE_FLAT_KEY),
      storeLoad<number | string>(TAKE_FPS_KEY).catch(() => null),
      storeLoad<number>(SLOW_STRIKES_KEY).catch(() => null),
      storeLoad<boolean>(D3D_RETRY_DONE_KEY).catch(() => null),
    ])
      .then(([mode, flat, fps, s, retried]) => {
        setTakeFpsOverride(fps);
        strikes = typeof s === "number" && Number.isFinite(s) ? s : 0;
        // The old readback guard could remember a slow transfer on Windows
        // hardware. Forget only that automatic decision on affected adapters,
        // once: what is stored after that is a new verdict (review fw-neckperf F2).
        const d3d = hasHardwareDirect3D() && retried !== true;
        const retry = (flat === true || strikes > 0) && d3d;
        if (d3d) void storeSave(D3D_RETRY_DONE_KEY, true).catch(() => {});
        if (retry) {
          noteFastProbe();
          if (flat === true) void storeSave(FORCE_FLAT_KEY, false).catch(() => {});
        }
        loaded = true;
        set({ neck3d: readNeck3d(mode), forceFlat: flat === true && !retry });
      })
      .catch(() => {
        /* no store (a browser, a test), or it failed: the defaults, the flat neck. Nothing is written. */
        loaded = true;
        set({});
      });
  }
  return loading;
}

/** Whether the store has answered: until then the stage does not decide between flat and 3D. */
export function stagePrefsLoaded(): boolean {
  return loaded;
}

export function getStagePrefs(): StagePrefs {
  return prefs;
}

export function subscribeStagePrefs(fn: () => void): () => void {
  listeners.add(fn);
  return () => listeners.delete(fn);
}

/** True when the stage must draw the flat neck: the player did not ask for 3D, or this machine is too slow for it. */
export function wantsFlat(p: StagePrefs = prefs): boolean {
  return p.neck3d !== "on" || p.forceFlat;
}

export function setNeck3d(mode: Neck3dMode): void {
  set({ neck3d: mode });
  void storeSave(NECK3D_KEY, mode).catch(() => {});
}

/** The guard found a software renderer (true), or the player asked to try 3D again (false). */
export function setForceFlat(on: boolean): void {
  set({ forceFlat: on });
  void storeSave(FORCE_FLAT_KEY, on).catch(() => {});
}

/**
 * The frame-time guard judged this launch too slow (the probe, or the quality
 * step-down with nothing left to give). Flat for this session; remembered
 * only once it has happened on `STRIKES_TO_REMEMBER` launches in a row.
 */
export function noteSlowProbe(): { remembered: boolean } {
  strikes += 1;
  void storeSave(SLOW_STRIKES_KEY, strikes).catch(() => {});
  const remembered = strikes >= STRIKES_TO_REMEMBER;
  if (remembered) setForceFlat(true);
  else set({ forceFlat: true });
  return { remembered };
}

/** The guard judged this launch fast enough: the count starts again. */
export function noteFastProbe(): void {
  if (strikes === 0) return;
  strikes = 0;
  void storeSave(SLOW_STRIKES_KEY, 0).catch(() => {});
}

export function useStagePrefs(): StagePrefs {
  return useSyncExternalStore(subscribeStagePrefs, getStagePrefs);
}

/** For tests: back to the defaults, not loaded. */
export function resetStagePrefsForTest(p: Partial<StagePrefs> = {}): void {
  prefs = { neck3d: "off", forceFlat: false, ...p };
  strikes = 0;
  loading = null;
  loaded = false;
  listeners.clear();
}
