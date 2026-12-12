/**
 * The stored zoom is put back before the main window is shown: `App` waits
 * for it before `app_ready`, so the window never appears at 100% and jumps.
 */
import { describe, expect, it, beforeEach } from "vitest";
import { render, waitFor } from "@testing-library/react";
import App from "../App";
import { mockInvoke } from "../test/mocks";
import { installSettings } from "../test/parity/store";
import { RETURNING_PLAYER } from "../test/parity/tools";
import { resetUiZoomForTest, UI_ZOOM_KEY } from "./uiZoom";

const commands = () => mockInvoke.mock.calls.map(([c]) => c);

beforeEach(() => {
  resetUiZoomForTest();
  window.history.replaceState({}, "", "/");
});

describe("the zoom at start-up", () => {
  it("is applied to the main window before app_ready shows it", async () => {
    await installSettings({ ...RETURNING_PLAYER, [UI_ZOOM_KEY]: 1.25 });
    render(<App />);
    await waitFor(() => expect(commands()).toContain("app_ready"));
    const zoomAt = commands().indexOf("plugin:webview|set_webview_zoom");
    expect(zoomAt).toBeGreaterThanOrEqual(0);
    expect(zoomAt).toBeLessThan(commands().indexOf("app_ready"));
    expect(mockInvoke.mock.calls[zoomAt]?.[1]).toEqual({ label: "main", value: 1.25 });
  });

  it("the main window listens for the keys (MainWindow mounts useUiZoomKeys)", async () => {
    await installSettings(RETURNING_PLAYER);
    render(<App />);
    await waitFor(() => expect(commands()).toContain("app_ready"));
    const e = new KeyboardEvent("keydown", { key: "-", code: "Minus", ctrlKey: true, bubbles: true, cancelable: true });
    document.body.dispatchEvent(e);
    await waitFor(() => expect(commands()).toContain("plugin:webview|set_webview_zoom"));
    expect(e.defaultPrevented).toBe(true);
    const at = commands().indexOf("plugin:webview|set_webview_zoom");
    expect(mockInvoke.mock.calls[at]?.[1]).toEqual({ label: "main", value: 0.9 });
  });

  it("is not touched by the floating widget", async () => {
    window.history.replaceState({}, "", "/?window=floating");
    await installSettings({ ...RETURNING_PLAYER, [UI_ZOOM_KEY]: 1.25 });
    render(<App />);
    await waitFor(() => expect(commands()).toContain("app_ready"));
    expect(commands()).not.toContain("plugin:webview|set_webview_zoom");
  });
});
