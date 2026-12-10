/** A stable phone build has no beta feed to switch to: no Updates switch (card #156). */
import "../test/mobileFlag"; // MUST be first.

import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, render, screen } from "@testing-library/react";
import { AboutSection } from "../containers/settings/AboutSection";

afterEach(cleanup);

describe("a stable phone build", () => {
  it("has no beta switch", () => {
    render(
      <AboutSection
        appVersion="1.3.0"
        updateStatus="idle"
        latestVersion=""
        onInstallUpdate={vi.fn()}
        onCheckUpdate={vi.fn()}
        onBetaUpdates={vi.fn()}
      />,
    );
    expect(screen.queryByTestId("beta-updates-switch")).toBeNull();
  });
});
