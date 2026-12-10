/**
 * The zoom toast (`ZoomToast.tsx`): "80% · Ctrl 0 back to 100%" after a zoom
 * by the keys or the wheel, one at a time, gone after 1.6 s, never for a
 * change made in Settings, and clear of the tour offer.
 */
import { act, cleanup, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import "../i18n";
import { installSettings } from "../test/parity/store";
import { installZoomInput, resetUiZoomForTest, setUiZoom } from "./uiZoom";
import { ZOOM_TOAST_MS, ZoomToast, zoomMod } from "./ZoomToast";

let uninstall: () => void = () => {};
beforeEach(async () => {
  vi.useFakeTimers();
  resetUiZoomForTest();
  await installSettings();
  uninstall = installZoomInput(window, false);
});
afterEach(() => {
  uninstall();
  cleanup();
  vi.useRealTimers();
  document.body.innerHTML = "";
});

const press = (key: string, code: string) =>
  act(() => {
    window.dispatchEvent(new KeyboardEvent("keydown", { key, code, ctrlKey: true, cancelable: true, bubbles: true }));
  });

describe("the zoom toast", () => {
  it("says the zoom and the way back after a key, politely, without taking the pointer", () => {
    render(<ZoomToast />);
    expect(screen.queryByTestId("zoom-toast")).toBeNull();
    press("-", "Minus");
    const toast = screen.getByTestId("zoom-toast");
    expect(toast.textContent).toBe("90%Ctrl 0 back to 100%");
    expect(toast.getAttribute("aria-hidden")).toBe("true");
    expect(toast.querySelector("kbd")?.textContent).toBe("Ctrl 0");
    expect(toast.className).toBe("zoom-toast");
  });

  it("is announced through one live region that stays mounted and changes its words", () => {
    render(<ZoomToast />);
    const live = screen.getByTestId("zoom-toast-live");
    expect(live.getAttribute("aria-live")).toBe("polite");
    expect(live.textContent).toBe("");
    press("-", "Minus");
    expect(screen.getByTestId("zoom-toast-live")).toBe(live);
    expect(live.textContent).toBe("90% · Ctrl 0 back to 100%");
    press("-", "Minus");
    expect(screen.getByTestId("zoom-toast-live")).toBe(live);
    expect(live.textContent).toBe("80% · Ctrl 0 back to 100%");
    act(() => vi.advanceTimersByTime(ZOOM_TOAST_MS));
    expect(screen.getByTestId("zoom-toast-live")).toBe(live);
  });

  it("one at a time: a new step replaces it and restarts its 1.6 s", () => {
    render(<ZoomToast />);
    press("-", "Minus");
    act(() => vi.advanceTimersByTime(ZOOM_TOAST_MS - 200));
    press("-", "Minus");
    expect(screen.getAllByTestId("zoom-toast")).toHaveLength(1);
    expect(screen.getByTestId("zoom-toast").textContent).toMatch(/^80%/);
    act(() => vi.advanceTimersByTime(ZOOM_TOAST_MS - 100));
    expect(screen.queryByTestId("zoom-toast")).not.toBeNull();
    act(() => vi.advanceTimersByTime(100));
    expect(screen.queryByTestId("zoom-toast")).toBeNull();
  });

  it("after Ctrl+wheel too", () => {
    render(<ZoomToast />);
    act(() => {
      const e = new WheelEvent("wheel", { deltaY: -100, cancelable: true, bubbles: true });
      Object.defineProperty(e, "ctrlKey", { value: true });
      window.dispatchEvent(e);
    });
    expect(screen.getByTestId("zoom-toast").textContent).toMatch(/^110%/);
  });

  it("never for a change made in Settings", () => {
    render(<ZoomToast />);
    act(() => setUiZoom(0.8, "settings"));
    act(() => setUiZoom(1.25));
    expect(screen.queryByTestId("zoom-toast")).toBeNull();
  });

  it("sits under the page header, and under the tour offer when that reaches lower", () => {
    render(<ZoomToast />);
    press("-", "Minus");
    expect(screen.getByTestId("zoom-toast").style.top).toBe("108px");
    const offer = document.createElement("div");
    offer.className = "tour-offer";
    // An offer reaching further down than usual (a wrapped line): the toast goes under it.
    offer.getBoundingClientRect = () => ({ top: 44, bottom: 120, height: 76, left: 600, right: 900, width: 300, x: 600, y: 44, toJSON: () => ({}) }) as DOMRect;
    document.body.appendChild(offer);
    press("-", "Minus");
    expect(screen.getByTestId("zoom-toast").style.top).toBe("128px");
  });

  it("⌘ on a Mac", () => {
    expect(zoomMod(true)).toBe("⌘");
    expect(zoomMod(false)).toBe("Ctrl");
  });
});
