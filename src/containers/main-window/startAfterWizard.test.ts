import { describe, expect, it } from "vitest";
import { startAfterWizard } from "./startAfterWizard";

describe("startAfterWizard (w3-setup D)", () => {
  it("starts the first Session on an idle Today with a plan", () => {
    expect(startAfterWizard(true, "today", "idle", 4)).toEqual({ clear: true, start: true });
  });
  it("stays on Today with no plan, and forgets the request", () => {
    expect(startAfterWizard(true, "today", "idle", 0)).toEqual({ clear: true, start: false });
  });
  it("forgets the request when a Session is still running, so it cannot start one later", () => {
    expect(startAfterWizard(true, "today", "playing", 4)).toEqual({ clear: true, start: false });
  });
  it("waits while the window is not on Today yet", () => {
    expect(startAfterWizard(true, "session", "playing", 4)).toEqual({ clear: false, start: false });
    expect(startAfterWizard(false, "today", "idle", 4)).toEqual({ clear: false, start: false });
  });
});
