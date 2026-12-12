/** Settings > Appearance: the "Realistic neck: Off / On" row (stage3d/prefs.ts). */
import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import "../../i18n";
import { storeSave } from "../../ipc";
import { getStagePrefs, resetStagePrefsForTest, setForceFlat } from "../../stage3d/prefs";
import { AppearanceSettingsSection } from "./AppearanceSettingsSection";

vi.mock("../../ipc", () => ({
  storeLoad: vi.fn(() => Promise.resolve(undefined)),
  storeSave: vi.fn(() => Promise.resolve()),
  uiZoomSupported: vi.fn(() => Promise.resolve(true)),
}));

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
  return screen.getByTestId("setting-neck3d");
}

afterEach(() => {
  cleanup();
  resetStagePrefsForTest();
  vi.mocked(storeSave).mockClear();
});

describe("the Realistic neck setting (the 3D neck, an opt-in since w3-neck)", () => {
  it("is off for a player who never chose, says why, and saves an opt-in as on", async () => {
    const row = mount();
    await act(async () => {});
    expect(row.textContent).toContain("Realistic neck");
    expect(row.textContent).toContain("Draws the neck in 3D. The flat neck is easier to read.");
    // At full strength: the shared hint's 0.6 opacity is 4.0:1 on Ivory's card (w3-neck mocks).
    expect(screen.getByTestId("neck3d-hint").style.opacity).toBe("1");
    expect(screen.getByRole("button", { name: "Off", pressed: true })).toBeTruthy();
    expect(storeSave).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole("button", { name: "On", pressed: false }));
    expect(getStagePrefs().neck3d).toBe("on");
    expect(storeSave).toHaveBeenCalledWith("stage.neck3d", "on");
    expect(screen.getByRole("button", { name: "On", pressed: true })).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Off", pressed: false }));
    expect(storeSave).toHaveBeenLastCalledWith("stage.neck3d", "off");
  });

  it("says when the machine was too slow for a player who opted in, and Try 3D again clears it", () => {
    resetStagePrefsForTest({ neck3d: "on", forceFlat: true });
    const row = mount();
    expect(row.textContent).toContain("too slowly");
    fireEvent.click(screen.getByTestId("neck3d-retry"));
    expect(getStagePrefs().forceFlat).toBe(false);
    expect(storeSave).toHaveBeenCalledWith("stage.forceFlat", false);
    expect(screen.queryByTestId("neck3d-retry")).toBeNull();
    act(() => setForceFlat(true));
    expect(screen.getByTestId("neck3d-retry")).toBeTruthy();
  });

  it("offers no retry to a player who never asked for the 3D neck, even on a machine judged slow", () => {
    resetStagePrefsForTest({ forceFlat: true });
    const row = mount();
    expect(row.textContent).not.toContain("too slowly");
    expect(screen.queryByTestId("neck3d-retry")).toBeNull();
  });
});
