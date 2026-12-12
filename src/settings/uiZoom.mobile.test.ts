/** On a phone the zoom is not there: no keys, no wheel, no call, nothing stored. */
import "../test/mobileFlag";
import { describe, expect, it } from "vitest";
import { mockInvoke } from "../test/mocks";
import { installSettings } from "../test/parity/store";
import { applyStoredUiZoom, installZoomInput, setUiZoom, UI_ZOOM_KEY } from "./uiZoom";

describe("the zoom on a phone", () => {
  it("is inert", async () => {
    const store = await installSettings({ [UI_ZOOM_KEY]: 1.25 });
    const uninstall = installZoomInput(window, false);
    const e = new KeyboardEvent("keydown", { key: "=", code: "Equal", ctrlKey: true, cancelable: true });
    window.dispatchEvent(e);
    const w = new WheelEvent("wheel", { deltaY: -100, ctrlKey: true, cancelable: true });
    Object.defineProperty(w, "ctrlKey", { value: true }); // happy-dom drops it
    window.dispatchEvent(w);
    setUiZoom(1.5);
    await applyStoredUiZoom();
    await new Promise((r) => setTimeout(r, 0));
    uninstall();
    expect(e.defaultPrevented).toBe(false);
    expect(w.defaultPrevented).toBe(false);
    expect(mockInvoke.mock.calls.filter(([c]) => String(c).startsWith("plugin:webview"))).toEqual([]);
    expect(store.writes).toEqual([]);
  });
});
