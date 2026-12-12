/**
 * The player's zoom (`uiZoom.ts`): the steps, the keys and the wheel, what is
 * kept, and what comes back at start-up. The real `ipc.ts` runs against the
 * mocked Tauri transport, so "the webview was zoomed" is the exact call
 * `getCurrentWebview().setZoom` would make, seen on `mockInvoke`.
 */
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import fs from "node:fs";
import { load } from "@tauri-apps/plugin-store";
import { mockInvoke, setInvokeResponse } from "../test/mocks";
import { installSettings, type FakeStore } from "../test/parity/store";
import {
  applyStoredUiZoom,
  getUiZoom,
  getUiZoomSupported,
  installZoomInput,
  resetUiZoomForTest,
  resetUiZoomSupportForTest,
  setUiZoom,
  subscribeZoomToast,
  takeRunning,
  TAKE_RUNNING,
  type ZoomToastEvent,
  snapZoom,
  stepZoom,
  UI_ZOOM_KEY,
  ZOOM_STEPS,
  zoomKeyAction,
  zoomSupport,
} from "./uiZoom";

const ZOOM_CMD = "plugin:webview|set_webview_zoom";
const zoomCalls = () => mockInvoke.mock.calls.filter(([c]) => c === ZOOM_CMD).map(([, a]) => a);
const flush = () => new Promise((r) => setTimeout(r, 0));

let store: FakeStore;
let uninstall: () => void = () => {};

beforeEach(async () => {
  resetUiZoomForTest();
  resetUiZoomSupportForTest();
  store = await installSettings();
  // The app has answered "this computer can zoom" (the mocks' default), as
  // it has long before the player's first key in the real app.
  await zoomSupport();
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

describe("the toast's feed (ZoomToast.tsx)", () => {
  it("is told of a change by the keys and by the wheel, never of one from Settings", async () => {
    const seen: ZoomToastEvent[] = [];
    const off = subscribeZoomToast((e) => seen.push(e));
    uninstall = installZoomInput(window, false);
    setUiZoom(0.8, "settings");
    setUiZoom(0.9);
    expect(seen).toEqual([]);
    key({ key: "-", code: "Minus", ctrlKey: true });
    wheel({ deltaY: -100, ctrlKey: true });
    off();
    expect(seen.map((e) => e.value)).toEqual([0.8, 0.9]);
    // Each a new event, so the toast restarts its clock.
    expect(seen[1].serial).toBeGreaterThan(seen[0].serial);
  });

  it("a key at an end still says where the zoom is", () => {
    const seen: number[] = [];
    const off = subscribeZoomToast((e) => seen.push(e.value));
    resetUiZoomForTest(1.5);
    uninstall = installZoomInput(window, false);
    key({ key: "=", code: "Equal", ctrlKey: true });
    off();
    expect(seen).toEqual([1.5]);
  });
});

describe("during a Take", () => {
  function takeScreen(phase: string) {
    const page = document.createElement("div");
    page.className = "session-page session-run";
    const body = document.createElement("div");
    body.className = "session-body";
    body.dataset.phase = phase;
    page.appendChild(body);
    document.body.appendChild(page);
    return page;
  }

  it("a Take counting in or running is seen on the page; ready, a result or a loop is not", () => {
    for (const [phase, running] of [["playing", true], ["ready", false], ["result", false], ["looping", false], ["listening", false]] as const) {
      const page = takeScreen(phase);
      expect(takeRunning(), phase).toBe(running);
      page.remove();
    }
    expect(takeRunning()).toBe(false);
  });

  it("the keys and the wheel do nothing to the zoom, and the webview's own zoom does not run either", async () => {
    const page = takeScreen("playing");
    const seen: number[] = [];
    const off = subscribeZoomToast((e) => seen.push(e.value));
    uninstall = installZoomInput(window, false);
    const k = key({ key: "=", code: "Equal", ctrlKey: true });
    const w = wheel({ deltaY: -100, ctrlKey: true });
    await flush();
    expect(k.defaultPrevented).toBe(true);
    expect(w.defaultPrevented).toBe(true);
    expect(zoomCalls()).toEqual([]);
    expect(getUiZoom()).toBe(1);
    expect(seen).toEqual([]);
    // The Take ends: the keys work again.
    page.remove();
    key({ key: "=", code: "Equal", ctrlKey: true });
    await flush();
    off();
    expect(zoomCalls()).toEqual([{ label: "main", value: 1.1 }]);
  });
});

describe("the tech review's fixes", () => {
  it("one webview call at a time, in order: key repeat cannot end on a stale step", async () => {
    const pending: Array<() => void> = [];
    setInvokeResponse(ZOOM_CMD, () => new Promise<void>((r) => pending.push(r)));
    setUiZoom(0.9, "keys");
    setUiZoom(0.8, "keys");
    setUiZoom(0.75, "keys");
    await flush();
    // The first is in flight; the rest wait for it.
    expect(zoomCalls().map((a) => (a as { value: number }).value)).toEqual([0.9]);
    while (pending.length) {
      pending.shift()!();
      await flush();
    }
    expect(zoomCalls().map((a) => (a as { value: number }).value)).toEqual([0.9, 0.8, 0.75]);
  });

  it("a stored zoom that arrives late never overwrites one the player chose meanwhile", async () => {
    store.values.set(UI_ZOOM_KEY, 1.5);
    let release: () => void = () => {};
    const gate = new Promise<void>((r) => (release = r));
    const raw = (await load("settings.json")) as unknown as { get: (k: string) => Promise<unknown> };
    const get = raw.get;
    raw.get = async (k: string) => {
      await gate;
      return get(k);
    };
    const startup = applyStoredUiZoom(10_000);
    setUiZoom(0.8, "keys");
    release();
    await startup;
    await flush();
    expect(getUiZoom()).toBe(0.8);
    expect(zoomCalls().map((a) => (a as { value: number }).value)).toEqual([0.8]);
  });

  it("the wheel zooms with Ctrl only: ⌘ and the wheel scrolls on a Mac, Ctrl+wheel (a pinch) zooms there", async () => {
    uninstall = installZoomInput(window, true);
    const cmdWheel = wheel({ deltaY: -100, metaKey: true });
    await flush();
    expect(cmdWheel.defaultPrevented).toBe(false);
    expect(zoomCalls()).toEqual([]);
    const pinch = wheel({ deltaY: -100, ctrlKey: true });
    await flush();
    expect(pinch.defaultPrevented).toBe(true);
    expect(zoomCalls()).toEqual([{ label: "main", value: 1.1 }]);
  });

  it("a paused Take (a body marked data-paused) lets the zoom through", () => {
    const page = document.createElement("div");
    page.className = "session-page session-run";
    const body = document.createElement("div");
    body.className = "session-body";
    body.dataset.phase = "playing";
    body.setAttribute("data-paused", "");
    page.appendChild(body);
    document.body.appendChild(page);
    expect(takeRunning()).toBe(false);
    body.removeAttribute("data-paused");
    expect(takeRunning()).toBe(true);
    expect(document.querySelector(TAKE_RUNNING)).toBe(body);
    page.remove();
  });
});

describe("a Mac older than macOS 11 (card #178)", () => {
  // Its WKWebView has no `setPageZoom:`: the webview's zoom call would crash
  // the app (src-tauri/src/ui_zoom.rs). Nothing may reach the webview there.
  beforeEach(() => {
    resetUiZoomSupportForTest();
    setInvokeResponse("ui_zoom_supported", false);
    mockInvoke.mockClear();
  });

  it("never calls the webview's zoom: not at start-up, not from Settings, the keys or the wheel", async () => {
    store.values.set(UI_ZOOM_KEY, 1.25);
    await applyStoredUiZoom();
    setUiZoom(0.8, "settings");
    uninstall = installZoomInput(window, true);
    await flush();
    const k = key({ key: "=", code: "Equal", metaKey: true });
    const w = wheel({ deltaY: -100, ctrlKey: true });
    await flush();
    await flush();
    expect(zoomCalls()).toEqual([]);
    expect(getUiZoom()).toBe(1);
    // The keys and the wheel are left to the page, not taken for a zoom that is not there.
    expect(k.defaultPrevented).toBe(false);
    expect(w.defaultPrevented).toBe(false);
    expect(getUiZoomSupported()).toBe(false);
  });

  it("a zoom chosen before the app has answered is never sent to the webview", async () => {
    let answer: (v: boolean) => void = () => {};
    setInvokeResponse("ui_zoom_supported", () => new Promise<boolean>((r) => (answer = r)));
    setUiZoom(1.25, "settings");
    await flush();
    expect(zoomCalls()).toEqual([]);
    answer(false);
    await flush();
    await flush();
    expect(zoomCalls()).toEqual([]);
  });

  it("a failed question is a no, and so is anything but a plain yes", async () => {
    setInvokeResponse("ui_zoom_supported", () => Promise.reject(new Error("no such command")));
    expect(await zoomSupport()).toBe(false);
    resetUiZoomSupportForTest();
    setInvokeResponse("ui_zoom_supported", "true");
    expect(await zoomSupport()).toBe(false);
  });

  it("asks the app once, whatever the number of calls", async () => {
    setInvokeResponse("ui_zoom_supported", true);
    await Promise.all([zoomSupport(), zoomSupport(), applyStoredUiZoom()]);
    setUiZoom(1.1, "settings");
    await flush();
    expect(mockInvoke.mock.calls.filter(([c]) => c === "ui_zoom_supported")).toHaveLength(1);
    expect(zoomCalls()).toEqual([{ label: "main", value: 1.1 }]);
  });
});
