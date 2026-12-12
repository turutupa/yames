/**
 * "Get beta updates" on the Android TEST build (card #156). Its updater reads
 * android-beta.json and there is no stable Android feed, which the note says;
 * off, the row that checks and offers the next beta goes.
 */
import "../test/betaMobileFlag"; // MUST be first.

import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { AboutSection } from "../containers/settings/AboutSection";

afterEach(cleanup);

const about = (betaUpdates: boolean) =>
  render(
    <AboutSection
      appVersion="1.3.1-beta.24"
      updateStatus="idle"
      latestVersion=""
      onInstallUpdate={vi.fn()}
      onCheckUpdate={vi.fn()}
      betaUpdates={betaUpdates}
      onBetaUpdates={vi.fn()}
    />,
  );

describe("the Android test build's Updates", () => {
  it("says there is no stable Android feed", () => {
    about(true);
    expect(screen.getByTestId("about-beta-updates-note").textContent).toMatch(/On Android, updates come only as beta builds/);
    expect(screen.getByTestId("about-beta-updates")).toBeInTheDocument();
  });

  it("off: no check, no offer", () => {
    about(false);
    expect(screen.getByTestId("beta-updates-switch").getAttribute("aria-checked")).toBe("false");
    expect(screen.queryByTestId("about-beta-updates")).toBeNull();
    // A quiet line in its place, so the card keeps its height (mocks v3).
    expect(screen.getByTestId("about-beta-updates-off").textContent).toBe("Update checks are off");
    expect(document.querySelector(".update-check-btn")).toBeNull();
  });

  it("while the setting is unread: no live check button, and the switch is locked", () => {
    render(
      <AboutSection
        appVersion="1.3.1-beta.24"
        updateStatus="idle"
        latestVersion=""
        onInstallUpdate={vi.fn()}
        onCheckUpdate={vi.fn()}
        betaUpdates
        betaUpdatesKnown={false}
        onBetaUpdates={vi.fn()}
      />,
    );
    expect(screen.queryByTestId("about-beta-updates")).toBeNull();
    expect(screen.getByTestId("beta-updates-switch").getAttribute("aria-disabled")).toBe("true");
  });

  it("is locked while a build downloads", () => {
    const flip = vi.fn();
    render(
      <AboutSection
        appVersion="1.3.1-beta.24"
        updateStatus="idle"
        latestVersion=""
        androidBeta={{ status: "downloading", version: "1.3.1-beta.25", progress: 0.5, error: null, check: vi.fn(), update: vi.fn() }}
        onInstallUpdate={vi.fn()}
        onCheckUpdate={vi.fn()}
        betaUpdates
        onBetaUpdates={flip}
      />,
    );
    fireEvent.click(screen.getByTestId("beta-updates-switch"));
    expect(flip).not.toHaveBeenCalled();
  });
});
