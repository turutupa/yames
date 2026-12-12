/** A phone's Appearance has no Zoom row: the phone layouts must not change. */
import "../../test/mobileFlag";
import { render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import "../../i18n";
import { AppearanceSettingsSection } from "./AppearanceSettingsSection";

describe("Appearance on a phone", () => {
  it("has no Zoom row", () => {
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
    expect(screen.queryByTestId("setting-zoom")).toBeNull();
    expect(screen.getByTestId("setting-neck3d")).toBeTruthy();
  });
});
