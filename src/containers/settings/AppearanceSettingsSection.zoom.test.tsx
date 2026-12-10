/**
 * Settings > Appearance: the "Zoom" row (`settings/uiZoom.ts`). One segmented
 * control of the eight steps, a radiogroup with exactly one checked; the keys
 * said under the hint; a click keeps the row under the pointer and never
 * shows the zoom toast (the control already shows the value).
 */
import { act, cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import "../../i18n";
import { mockInvoke } from "../../test/mocks";
import { installSettings, type FakeStore } from "../../test/parity/store";
import { getUiZoom, resetUiZoomForTest, subscribeZoomToast, UI_ZOOM_KEY } from "../../settings/uiZoom";
import * as anchor from "../../settings/zoomAnchor";
import { AppearanceSettingsSection } from "./AppearanceSettingsSection";

const zoomValues = () =>
  mockInvoke.mock.calls
    .filter(([c]) => c === "plugin:webview|set_webview_zoom")
    .map(([, a]) => (a as { label: string; value: number }).value);

function mount() {
  render(
    <AppearanceSettingsSection
      themeId="default"
      setTheme={vi.fn()}
      viewTransitions="smooth"
      setViewTransitions={vi.fn()}
      animationStyle="fade"
      setAnimationStyle={vi.fn()}
    />,
  );
  return screen.getByTestId("setting-zoom");
}

const group = () => screen.getByRole("radiogroup", { name: "Zoom" });
const radios = () => within(group()).getAllByRole("radio");
const checked = () => radios().filter((r) => r.getAttribute("aria-checked") === "true");

let store: FakeStore;
beforeEach(async () => {
  resetUiZoomForTest();
  store = await installSettings();
});
afterEach(cleanup);

describe("the Zoom row", () => {
  it("is one radiogroup of the eight steps, 100% checked, and nothing else to press", () => {
    const row = mount();
    expect(row.textContent).toContain("Zoom");
    expect(radios().map((r) => r.textContent)).toEqual(["67%", "75%", "80%", "90%", "100%", "110%", "125%", "150%"]);
    expect(checked().map((r) => r.textContent)).toEqual(["100%"]);
    // No stepper, no Reset, no "is the default" line.
    expect(row.querySelectorAll("button").length).toBe(8);
    expect(row.textContent).not.toMatch(/Reset|default/);
    // Only the checked one is in the tab order.
    expect(radios().map((r) => r.tabIndex)).toEqual([-1, -1, -1, -1, 0, -1, -1, -1]);
  });

  it("says the keys, with Ctrl off a Mac", () => {
    mount();
    const keys = screen.getByTestId("zoom-keys");
    expect(keys.textContent).toBe("Ctrl + / Ctrl − or Ctrl + mouse wheel, anywhere in Yames. Ctrl 0 goes back to 100%.");
    expect([...keys.querySelectorAll("kbd")].map((k) => k.textContent)).toEqual(["Ctrl +", "Ctrl −", "Ctrl", "Ctrl 0"]);
  });

  it("a click zooms the window to that step in one go, keeps it, and checks only it", async () => {
    mount();
    fireEvent.click(within(group()).getByRole("radio", { name: "80%" }));
    expect(checked().map((r) => r.textContent)).toEqual(["80%"]);
    fireEvent.click(within(group()).getByRole("radio", { name: "125%" }));
    await new Promise((r) => setTimeout(r, 0));
    expect(getUiZoom()).toBe(1.25);
    expect(zoomValues()).toEqual([0.8, 1.25]);
    expect(store.values.get(UI_ZOOM_KEY)).toBe(1.25);
    expect(checked().map((r) => r.textContent)).toEqual(["125%"]);
  });

  it("the arrow keys move the choice, Home and End go to the ends", () => {
    mount();
    const g = group();
    fireEvent.keyDown(g, { key: "ArrowLeft" });
    expect(getUiZoom()).toBe(0.9);
    fireEvent.keyDown(g, { key: "ArrowRight" });
    fireEvent.keyDown(g, { key: "ArrowDown" });
    expect(getUiZoom()).toBe(1.1);
    fireEvent.keyDown(g, { key: "End" });
    expect(getUiZoom()).toBe(1.5);
    fireEvent.keyDown(g, { key: "ArrowRight" });
    expect(getUiZoom()).toBe(1.5);
    fireEvent.keyDown(g, { key: "Home" });
    expect(getUiZoom()).toBe(0.67);
    expect(checked().map((r) => r.textContent)).toEqual(["67%"]);
    expect(document.activeElement).toBe(checked()[0]);
  });

  it("follows the keys: a zoom set elsewhere is the one checked here", () => {
    mount();
    act(() => resetUiZoomForTest(1.25));
    expect(checked().map((r) => r.textContent)).toEqual(["125%"]);
  });

  it("never shows the zoom toast", () => {
    const seen: number[] = [];
    const off = subscribeZoomToast((e) => seen.push(e.value));
    mount();
    fireEvent.click(within(group()).getByRole("radio", { name: "80%" }));
    fireEvent.keyDown(group(), { key: "ArrowRight" });
    off();
    expect(seen).toEqual([]);
  });

  it("re-anchors the row from the zoom it had to the one clicked, and not for the step already on", () => {
    const keep = vi.spyOn(anchor, "keepUnderPointer").mockReturnValue(() => {});
    const row = mount();
    fireEvent.click(within(group()).getByRole("radio", { name: "100%" }));
    expect(keep).not.toHaveBeenCalled();
    fireEvent.click(within(group()).getByRole("radio", { name: "80%" }));
    expect(keep).toHaveBeenCalledWith(row, 1, 0.8);
    keep.mockRestore();
  });
});
