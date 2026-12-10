/** Settings > Appearance: the "Zoom" row (`settings/uiZoom.ts`). */
import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import "../../i18n";
import { mockInvoke } from "../../test/mocks";
import { installSettings, type FakeStore } from "../../test/parity/store";
import { getUiZoom, resetUiZoomForTest, UI_ZOOM_KEY } from "../../settings/uiZoom";
import { AppearanceSettingsSection } from "./AppearanceSettingsSection";

const zoomValues = () =>
  mockInvoke.mock.calls
    .filter(([c]) => c === "plugin:webview|set_webview_zoom")
    .map(([, a]) => (a as { label: string; value: number }));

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

let store: FakeStore;
beforeEach(async () => {
  resetUiZoomForTest();
  store = await installSettings();
});
afterEach(cleanup);

describe("the Zoom row", () => {
  it("is labelled Zoom and shows the zoom as a percent", () => {
    const row = mount();
    expect(row.textContent).toContain("Zoom");
    expect(screen.getByTestId("zoom-value").textContent).toBe("100%");
  });

  it("− and + step the window's zoom, keep it, and Reset goes back to 100%", async () => {
    mount();
    fireEvent.click(screen.getByRole("button", { name: "Zoom out" }));
    fireEvent.click(screen.getByRole("button", { name: "Zoom out" }));
    expect(screen.getByTestId("zoom-value").textContent).toBe("80%");
    fireEvent.click(screen.getByRole("button", { name: "Zoom in" }));
    expect(screen.getByTestId("zoom-value").textContent).toBe("90%");
    await new Promise((r) => setTimeout(r, 0));
    expect(store.values.get(UI_ZOOM_KEY)).toBe(0.9);
    fireEvent.click(screen.getByTestId("zoom-reset"));
    await new Promise((r) => setTimeout(r, 0));
    expect(getUiZoom()).toBe(1);
    expect(zoomValues()).toEqual([
      { label: "main", value: 0.9 },
      { label: "main", value: 0.8 },
      { label: "main", value: 0.9 },
      { label: "main", value: 1 },
    ]);
    expect(store.values.get(UI_ZOOM_KEY)).toBe(1);
  });

  it("follows the keys: a zoom set elsewhere shows here", () => {
    mount();
    act(() => resetUiZoomForTest(1.25));
    expect(screen.getByTestId("zoom-value").textContent).toBe("125%");
  });

  it("cannot go past the ends, and Reset is off at 100%", () => {
    mount();
    expect((screen.getByTestId("zoom-reset") as HTMLButtonElement).disabled).toBe(true);
    act(() => resetUiZoomForTest(1.5));
    expect((screen.getByRole("button", { name: "Zoom in" }) as HTMLButtonElement).disabled).toBe(true);
    act(() => resetUiZoomForTest(0.67));
    expect((screen.getByRole("button", { name: "Zoom out" }) as HTMLButtonElement).disabled).toBe(true);
  });
});
