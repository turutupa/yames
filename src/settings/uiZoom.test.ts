/**
 * The player's zoom (`uiZoom.ts`): the steps, the keys and the wheel, what is
 * kept, and what comes back at start-up. The real `ipc.ts` runs against the
 * mocked Tauri transport, so "the webview was zoomed" is the exact call
 * `getCurrentWebview().setZoom` would make, seen on `mockInvoke`.
 */
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import fs from "node:fs";
import { mockInvoke } from "../test/mocks";
import { installSettings, type FakeStore } from "../test/parity/store";
import {
  applyStoredUiZoom,
  getUiZoom,
  installZoomInput,
  resetUiZoomForTest,
  snapZoom,
  stepZoom,
  UI_ZOOM_KEY,
  ZOOM_STEPS,
  zoomKeyAction,
} from "./uiZoom";

const ZOOM_CMD = "plugin:webview|set_webview_zoom";
const zoomCalls = () => mockInvoke.mock.calls.filter(([c]) => c === ZOOM_CMD).map(([, a]) => a);
const flush = () => new Promise((r) => setTimeout(r, 0));

let store: FakeStore;
let uninstall: () => void = () => {};

beforeEach(async () => {
  resetUiZoomForTest();
  store = await installSettings();
});
afterEach(() => {
  uninstall();
  uninstall = () => {};
});

function key(init: KeyboardEventInit, target: EventTarget = window): KeyboardEvent {
  const e = new KeyboardEvent("keydown", { bubbles: true, cancelable: true, ...init });
  target.dispatchEvent(e);
  return e;
}

function wheel(init: WheelEventInit, target: EventTarget = window): WheelEvent {
  const e = new WheelEvent("wheel", { bubbles: true, cancelable: true, ...init });
  // happy-dom's WheelEvent drops the modifier keys from its init.
  for (const k of ["ctrlKey", "metaKey"] as const) {
    if (e[k] !== !!init[k]) Object.defineProperty(e, k, { value: !!init[k] });
  }
  target.dispatchEvent(e);
  return e;
}

describe("the zoom steps", () => {
  it("are the eight the brief names, smallest first", () => {
    expect([...ZOOM_STEPS]).toEqual([0.67, 0.75, 0.8, 0.9, 1, 1.1, 1.25, 1.5]);
  });

  it("step in and out one at a time, and hold at both ends", () => {
    expect(stepZoom(1, 1)).toBe(1.1);
    expect(stepZoom(1, -1)).toBe(0.9);
    expect(stepZoom(0.8, -1)).toBe(0.75);
    expect(stepZoom(1.5, 1)).toBe(1.5);
    expect(stepZoom(0.67, -1)).toBe(0.67);
  });

  it("snap a stored odd value onto the nearest step, and nonsense onto 100%", () => {
    expect(snapZoom(0.93)).toBe(0.9);
    expect(snapZoom(1.2)).toBe(1.25);
    expect(snapZoom(3)).toBe(1.5);
    expect(snapZoom(0.1)).toBe(0.67);
    expect(snapZoom("1.1")).toBe(1);
    expect(snapZoom(Number.NaN)).toBe(1);
    expect(snapZoom(-2)).toBe(1);
    // An odd value steps from where it snaps to.
    expect(stepZoom(1.06, 1)).toBe(1.25);
  });
});

describe("which keys zoom", () => {
  const ctrl = (key: string, code = "") => ({ key, code, ctrlKey: true, metaKey: false, altKey: false });
  const cmd = (key: string, code = "") => ({ key, code, ctrlKey: false, metaKey: true, altKey: false });

  it("Ctrl with = or +, the keypad's + and -, -, and 0, off a Mac", () => {
    expect(zoomKeyAction(ctrl("="), false)).toBe("in");
    expect(zoomKeyAction(ctrl("+"), false)).toBe("in");
    expect(zoomKeyAction(ctrl("+", "NumpadAdd"), false)).toBe("in");
    expect(zoomKeyAction(ctrl("-"), false)).toBe("out");
    expect(zoomKeyAction(ctrl("-", "NumpadSubtract"), false)).toBe("out");
    expect(zoomKeyAction(ctrl("0", "Digit0"), false)).toBe("reset");
    expect(zoomKeyAction(ctrl("Insert", "Numpad0"), false)).toBe("reset");
  });

  it("⌘ on a Mac, where Ctrl alone is not the zoom", () => {
    expect(zoomKeyAction(cmd("="), true)).toBe("in");
    expect(zoomKeyAction(cmd("-"), true)).toBe("out");
    expect(zoomKeyAction(cmd("0"), true)).toBe("reset");
    expect(zoomKeyAction(ctrl("="), true)).toBeNull();
    expect(zoomKeyAction(cmd("="), false)).toBeNull();
  });

  it("nothing without the modifier, with AltGr (Ctrl+Alt), or for other keys", () => {
    expect(zoomKeyAction({ key: "=", code: "Equal", ctrlKey: false, metaKey: false, altKey: false }, false)).toBeNull();
    expect(zoomKeyAction({ key: "0", code: "Digit0", ctrlKey: true, metaKey: false, altKey: true }, false)).toBeNull();
    // Ctrl+1..9 are the rail's tabs.
    expect(zoomKeyAction(ctrl("1", "Digit1"), false)).toBeNull();
    expect(zoomKeyAction(ctrl("9", "Digit9"), false)).toBeNull();
  });
});

describe("the keys and the wheel on the window", () => {
  it("Ctrl+= zooms the main webview to 110%, keeps it, and takes the key", async () => {
    uninstall = installZoomInput(window, false);
    const e = key({ key: "=", code: "Equal", ctrlKey: true });
    await flush();
    expect(e.defaultPrevented).toBe(true);
    expect(zoomCalls()).toEqual([{ label: "main", value: 1.1 }]);
    expect(store.values.get(UI_ZOOM_KEY)).toBe(1.1);
    expect(getUiZoom()).toBe(1.1);
  });

  it("Ctrl+- and the keypad's - step down, Ctrl+0 comes back to 100%", async () => {
    uninstall = installZoomInput(window, false);
    key({ key: "-", code: "Minus", ctrlKey: true });
    key({ key: "-", code: "NumpadSubtract", ctrlKey: true });
    key({ key: "+", code: "NumpadAdd", ctrlKey: true });
    key({ key: "0", code: "Digit0", ctrlKey: true });
    await flush();
    expect(zoomCalls().map((a) => (a as { value: number }).value)).toEqual([0.9, 0.8, 0.9, 1]);
    expect(store.values.get(UI_ZOOM_KEY)).toBe(1);
  });

  it("⌘ on a Mac", async () => {
    uninstall = installZoomInput(window, true);
    const e = key({ key: "=", code: "Equal", metaKey: true });
    await flush();
    expect(e.defaultPrevented).toBe(true);
    expect(zoomCalls()).toEqual([{ label: "main", value: 1.1 }]);
  });

  it("works while typing in a box", async () => {
    uninstall = installZoomInput(window, false);
    const input = document.createElement("input");
    document.body.appendChild(input);
    input.focus();
    key({ key: "-", code: "Minus", ctrlKey: true }, input);
    await flush();
    expect(zoomCalls()).toEqual([{ label: "main", value: 0.9 }]);
    input.remove();
  });

  it("leaves the keys alone without the modifier", async () => {
    uninstall = installZoomInput(window, false);
    const e = key({ key: "=", code: "Equal" });
    key({ key: "-", code: "Minus" });
    key({ key: "0", code: "Digit0" });
    await flush();
    expect(e.defaultPrevented).toBe(false);
    expect(zoomCalls()).toEqual([]);
    expect(store.writes).toEqual([]);
  });

  it("stands aside for a key something nearer already took (a rebinding, the recorder)", async () => {
    uninstall = installZoomInput(window, false);
    const taker = (e: Event) => e.preventDefault();
    document.addEventListener("keydown", taker);
    key({ key: "=", code: "Equal", ctrlKey: true }, document.body);
    document.removeEventListener("keydown", taker);
    await flush();
    expect(zoomCalls()).toEqual([]);
  });

  it("Ctrl+wheel up zooms in, down zooms out, and the webview's own zoom never runs", async () => {
    uninstall = installZoomInput(window, false);
    const up = wheel({ deltaY: -100, ctrlKey: true });
    const down = wheel({ deltaY: 100, ctrlKey: true });
    await flush();
    expect(up.defaultPrevented).toBe(true);
    expect(down.defaultPrevented).toBe(true);
    expect(zoomCalls().map((a) => (a as { value: number }).value)).toEqual([1.1, 1]);
  });

  it("a trackpad's small deltas add up to one step rather than one each", async () => {
    uninstall = installZoomInput(window, false);
    for (let i = 0; i < 4; i++) wheel({ deltaY: -10, ctrlKey: true });
    await flush();
    expect(zoomCalls()).toEqual([]);
    for (let i = 0; i < 2; i++) wheel({ deltaY: -10, ctrlKey: true });
    await flush();
    expect(zoomCalls()).toEqual([{ label: "main", value: 1.1 }]);
  });

  it("a plain wheel scrolls, and the Songs score's own Ctrl+wheel is left to it", async () => {
    uninstall = installZoomInput(window, false);
    const plain = wheel({ deltaY: -100 });
    const score = document.createElement("div");
    document.body.appendChild(score);
    score.addEventListener("wheel", (e) => e.preventDefault());
    wheel({ deltaY: -100, ctrlKey: true }, score);
    score.remove();
    await flush();
    expect(plain.defaultPrevented).toBe(false);
    expect(zoomCalls()).toEqual([]);
  });

  it("is gone once uninstalled", async () => {
    installZoomInput(window, false)();
    key({ key: "=", code: "Equal", ctrlKey: true });
    await flush();
    expect(zoomCalls()).toEqual([]);
  });
});

describe("at start-up", () => {
  it("puts a stored zoom back, snapped onto a step", async () => {
    store = await installSettings({ [UI_ZOOM_KEY]: 0.93 });
    await applyStoredUiZoom();
    expect(zoomCalls()).toEqual([{ label: "main", value: 0.9 }]);
    expect(getUiZoom()).toBe(0.9);
  });

  it("makes no call at all when nothing was stored", async () => {
    await applyStoredUiZoom();
    expect(zoomCalls()).toEqual([]);
    expect(getUiZoom()).toBe(1);
  });

  it("does not wait on a store that never answers", async () => {
    const { load } = await import("@tauri-apps/plugin-store");
    const s = (await load("settings.json")) as unknown as { get: (k: string) => Promise<unknown> };
    s.get = () => new Promise(() => {});
    const t0 = Date.now();
    await applyStoredUiZoom(30);
    expect(Date.now() - t0).toBeLessThan(1000);
  });
});

describe("the call itself", () => {
  it("is what @tauri-apps/api's setZoom sends, so an upgrade that changes it fails here", () => {
    const lib = fs.readFileSync("node_modules/@tauri-apps/api/webview.js", "utf8");
    const body = lib.slice(lib.indexOf("async setZoom("), lib.indexOf("async setZoom(") + 300);
    expect(body).toContain(`invoke('${ZOOM_CMD}'`);
    expect(body).toMatch(/label: this\.label,\s*value: scaleFactor/);
  });

  it("is allowed on the desktop windows and not asked for on a phone", () => {
    const desktop = JSON.parse(fs.readFileSync("src-tauri/capabilities/default.json", "utf8")) as { permissions: string[] };
    const mobile = fs.readFileSync("src-tauri/capabilities/mobile.json", "utf8");
    expect(desktop.permissions).toContain("core:webview:allow-set-webview-zoom");
    expect(mobile).not.toContain("set-webview-zoom");
  });

  it("leaves the webview's own zoom keys off, so the value stays on our steps", () => {
    const conf = fs.readFileSync("src-tauri/tauri.conf.json", "utf8");
    expect(conf).not.toContain("zoomHotkeysEnabled");
  });
});
