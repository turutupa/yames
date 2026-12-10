/** "Get beta updates" on a desktop TEST build: on by default (card #156). */
import "../test/betaFlag"; // MUST be first.

import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, render, screen } from "@testing-library/react";
import { IS_BETA } from "../platform";
import { BETA_UPDATES_DEFAULT, betaUpdatesFrom } from "./updateChannel";
import { AboutSection } from "../containers/settings/AboutSection";

afterEach(cleanup);

describe("a desktop test build", () => {
  it("gets beta updates unless the player turned them off", () => {
    expect(IS_BETA).toBe(true);
    expect(BETA_UPDATES_DEFAULT).toBe(true);
    expect(betaUpdatesFrom(undefined)).toBe(true);
    expect(betaUpdatesFrom(false)).toBe(false);
  });

  it("shows the switch on", () => {
    render(
      <AboutSection
        appVersion="1.3.1-beta.24"
        updateStatus="idle"
        latestVersion=""
        onInstallUpdate={vi.fn()}
        onCheckUpdate={vi.fn()}
        onBetaUpdates={vi.fn()}
      />,
    );
    expect(screen.getByTestId("beta-updates-switch").getAttribute("aria-checked")).toBe("true");
  });
});
