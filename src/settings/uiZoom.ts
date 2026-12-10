/**
 * How big everything in the main window is drawn: the player's zoom, on this
 * computer (owner, wave 3: "on my 32-inch monitor it was too zoomed in ...
 * also allowing the user to zoom in and zoom out, obviously").
 *
 * The mechanism is the webview's own zoom (`setWebviewZoom` in `ipc.ts`), not
 * CSS. Most sizes in `src/styles` are px, so scaling the root font-size would
 * scale only part of the screen, and CSS `zoom` on the root leaves vw, vh and
 * the media queries where they were, so the fixed bars and the 100vh layouts
 * would overflow. The webview's zoom is a browser's zoom: the CSS viewport
 * grows or shrinks, the media queries answer to it, and `devicePixelRatio`
 * follows so canvases stay sharp.
 *
 * - The steps are fixed (`ZOOM_STEPS`): the keys, the wheel and Settings all
 *   move along them, and a stored value off the list is snapped onto it.
 * - It is kept per device in the settings store under `uiZoom` (a factor,
 *   0.9 for 90%), and put back at start-up before the window is shown
 *   (`App.tsx` waits for it before `app_ready`).
 * - The keys are fixed window shortcuts, not rows in `HOTKEYS`: they need
 *   three keys for one action (=, + and the keypad's +), must work while a
 *   box has the caret (the hotkey handler stands aside there), and must never
 *   become OS-wide global shortcuts or footswitch targets. A key the player
 *   rebound to one of these combos still wins: the listener here runs last
 *   and leaves alone a key something else already took (`defaultPrevented`),
 *   which is also how the binding recorder keeps them.
 * - A phone has none of it (`IS_MOBILE`): no keys, no wheel, no Settings row,
 *   no call to the webview.
 */
import { useEffect, useSyncExternalStore } from "react";
import { IS_MAC } from "../hotkeys";
import { setWebviewZoom, storeLoad, storeSave } from "../ipc";
import { IS_MOBILE } from "../platform";

export const UI_ZOOM_KEY = "uiZoom";

/** Every zoom the app offers, smallest first. 1 is 100%. */
export const ZOOM_STEPS = [0.67, 0.75, 0.8, 0.9, 1, 1.1, 1.25, 1.5] as const;

export const MIN_ZOOM = ZOOM_STEPS[0];
export const MAX_ZOOM = ZOOM_STEPS[ZOOM_STEPS.length - 1];

/** The step nearest to `value`; 1 for anything that is not a positive number. */
export function snapZoom(value: unknown): number {
  if (typeof value !== "number" || !Number.isFinite(value) || value <= 0) return 1;
  let best: number = ZOOM_STEPS[0];
  for (const step of ZOOM_STEPS) {
    if (Math.abs(step - value) < Math.abs(best - value)) best = step;
  }
  return best;
}

/** One step bigger (`1`) or smaller (`-1`) than `current`, held at the ends. */
export function stepZoom(current: number, dir: 1 | -1): number {
  const at = ZOOM_STEPS.indexOf(snapZoom(current) as (typeof ZOOM_STEPS)[number]);
  const next = Math.min(ZOOM_STEPS.length - 1, Math.max(0, at + dir));
  return ZOOM_STEPS[next];
}

// ── The current zoom, shared by the keys and Settings ───────────────────

let zoom = 1;
const listeners = new Set<() => void>();

export function getUiZoom(): number {
  return zoom;
}

export function subscribeUiZoom(fn: () => void): () => void {
  listeners.add(fn);
  return () => listeners.delete(fn);
}

export function useUiZoom(): number {
  return useSyncExternalStore(subscribeUiZoom, getUiZoom, getUiZoom);
}

/** Zoom the main window to `value` (snapped to a step), and keep it. */
export function setUiZoom(value: number): void {
  if (IS_MOBILE) return;
  const next = snapZoom(value);
  if (next !== zoom) {
    zoom = next;
    listeners.forEach((fn) => fn());
  }
  void setWebviewZoom(next).catch(() => {});
  void storeSave(UI_ZOOM_KEY, next).catch(() => {});
}

export function zoomIn(): void {
  setUiZoom(stepZoom(zoom, 1));
}

export function zoomOut(): void {
  setUiZoom(stepZoom(zoom, -1));
}

export function resetZoom(): void {
  setUiZoom(1);
}

/**
 * At start-up, before the window is shown: put the stored zoom back. Nothing
 * stored means 100% and no call at all. Never rejects, and gives up waiting
 * after `capMs` so a slow store cannot hold the window back.
 */
export async function applyStoredUiZoom(capMs = 400): Promise<void> {
  if (IS_MOBILE) return;
  const work = (async () => {
    const stored = await storeLoad<number>(UI_ZOOM_KEY);
    if (stored === undefined || stored === null) return;
    const value = snapZoom(stored);
    if (value !== zoom) {
      zoom = value;
      listeners.forEach((fn) => fn());
    }
    await setWebviewZoom(value);
  })().catch(() => {});
  await Promise.race([work, new Promise<void>((r) => setTimeout(r, capMs))]);
}

/** For tests: back to 100% with nobody listening to a stale value. */
export function resetUiZoomForTest(value = 1): void {
  zoom = value;
  listeners.forEach((fn) => fn());
}

// ── The keys and the wheel ───────────────────────────────────────────────

export type ZoomKeyAction = "in" | "out" | "reset";

type ZoomKeyEvent = Pick<KeyboardEvent, "key" | "code" | "ctrlKey" | "metaKey" | "altKey">;

/**
 * What a key press means to the zoom, or null. Ctrl (⌘ on a Mac) with `=` or
 * `+` (either row, or the keypad) is bigger, with `-` smaller, with `0` back
 * to 100%. Alt is left out on purpose: AltGr on a Windows keyboard reports
 * Ctrl+Alt, and AltGr+0 types a character on some layouts.
 */
export function zoomKeyAction(e: ZoomKeyEvent, mac: boolean = IS_MAC): ZoomKeyAction | null {
  const mod = mac ? e.metaKey : e.ctrlKey;
  if (!mod || e.altKey) return null;
  if (e.code === "NumpadAdd" || e.key === "=" || e.key === "+") return "in";
  if (e.code === "NumpadSubtract" || e.key === "-" || e.key === "_") return "out";
  if (e.code === "Numpad0" || e.code === "Digit0" || e.key === "0") return "reset";
  return null;
}

const ACT: Record<ZoomKeyAction, () => void> = { in: zoomIn, out: zoomOut, reset: resetZoom };

/** How much wheel makes one step: one notch of a mouse wheel is 100 px. */
const WHEEL_STEP_PX = 50;

/**
 * Install the zoom's keys and Ctrl+wheel on `target` (the window). Returns
 * the uninstall. Exported for tests; the app uses `useUiZoomKeys`.
 *
 * Both listeners are on the window in the bubble phase, so anything nearer
 * the event decides first: the binding recorder, a key the player bound to
 * one of these combos, and the Songs tab's Ctrl+wheel, which makes the
 * score bigger rather than the app. Each of those `preventDefault`s, and a
 * prevented event is theirs.
 */
export function installZoomInput(target: Window = window, mac: boolean = IS_MAC): () => void {
  if (IS_MOBILE) return () => {};
  const onKey = (e: KeyboardEvent) => {
    if (e.defaultPrevented) return;
    const action = zoomKeyAction(e, mac);
    if (!action) return;
    e.preventDefault();
    ACT[action]();
  };
  let acc = 0;
  let lastWheel = 0;
  const onWheel = (e: WheelEvent) => {
    if (!(mac ? e.metaKey || e.ctrlKey : e.ctrlKey)) return;
    if (e.defaultPrevented) return;
    // Always, so the webview's own zoom never applies on top of ours.
    e.preventDefault();
    if (e.deltaY === 0) return;
    const now = e.timeStamp || Date.now();
    if (now - lastWheel > 400 || Math.sign(acc) !== Math.sign(e.deltaY)) acc = 0;
    lastWheel = now;
    // Lines and pages are a notch each; pixels add up to one (a trackpad
    // sends many small ones, which must not run through every step at once).
    acc += e.deltaMode === 0 ? e.deltaY : Math.sign(e.deltaY) * WHEEL_STEP_PX;
    if (Math.abs(acc) < WHEEL_STEP_PX) return;
    acc = 0;
    if (e.deltaY < 0) zoomIn();
    else zoomOut();
  };
  target.addEventListener("keydown", onKey);
  target.addEventListener("wheel", onWheel, { passive: false });
  return () => {
    target.removeEventListener("keydown", onKey);
    target.removeEventListener("wheel", onWheel);
  };
}

/** The main window's zoom keys. Called as `if (!IS_MOBILE) useUiZoomKeys()`. */
export function useUiZoomKeys(): void {
  useEffect(() => installZoomInput(window), []);
}
