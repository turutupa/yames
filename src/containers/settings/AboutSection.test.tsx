/**
 * The About panel's update row.
 *
 * Written the day the owner reported that the check disappears: "there's a
 * button for check for updates, once a user clicks on it, there's no way of
 * re-triggering that button, it disappears." The row used to offer the
 * button in `idle` and nowhere else, so the first check was the only one
 * this session — a result of "up to date" replaced the button with the
 * words and left nothing to press. A release published a minute later was
 * unreachable without restarting the app.
 *
 * What is held here is the rule, not the wording: there is always a way to
 * ask again EXCEPT while an answer is already on its way.
 */
import { describe, it, expect, vi, afterEach } from "vitest";
import { render, screen, fireEvent, cleanup } from "@testing-library/react";
import type { UpdateStatus } from "../main-window/hooks/useAppUpdates";
import { AboutSection } from "./AboutSection";

afterEach(cleanup);

const view = (
  updateStatus: UpdateStatus,
  onCheckUpdate = vi.fn(),
  updateCheckError: string | null = null,
  latestVersion = "1.2.2",
  onInstallUpdate = vi.fn(),
) => {
  render(
    <AboutSection
      appVersion="1.2.1"
      updateStatus={updateStatus}
      updateCheckError={updateCheckError}
      latestVersion={latestVersion}
      onInstallUpdate={onInstallUpdate}
      onCheckUpdate={onCheckUpdate}
    />,
  );
  return onCheckUpdate;
};

/** The button that asks the updater, by the class the row gives only to it. */
const checkButton = () => document.querySelector(".update-check-btn");

describe("asking for updates again", () => {
  // The three answers a check can land on. Every one of them is a dead end
  // without a way back to the updater.
  // "failed" here is an install that failed with no version known to retry
  // (w3-polish2 #15); with one known, the Install is the way back (below).
  for (const status of ["idle", "up-to-date", "failed", "check-failed"] as const) {
    it(`offers the check when the last answer was "${status}"`, () => {
      const onCheck = view(status, vi.fn(), null, status === "failed" ? "" : "1.2.2");
      const button = checkButton();
      expect(button, `no way to check again after "${status}"`).not.toBeNull();
      fireEvent.click(button!);
      expect(onCheck).toHaveBeenCalledTimes(1);
    });
  }

  // The two where the answer is already coming. A second press would either
  // do nothing or start a second download.
  for (const status of ["checking", "downloading"] as const) {
    it(`does not offer it while "${status}"`, () => {
      view(status);
      expect(checkButton(), `"${status}" is not a moment to ask again`).toBeNull();
    });
  }

  it("offers the install instead when there is one to install", () => {
    view("available");
    expect(document.querySelector(".update-available-btn")).not.toBeNull();
    expect(checkButton(), "checking again is not the useful act here").toBeNull();
  });

});

describe("after a failed install (w3-polish2 #15)", () => {
  // "failed" is the INSTALL failing (useAppUpdates), not the check: the row
  // said "Check failed", which was untrue. It says what happened, with the
  // alert glyph, and never an empty row.
  it("says the update did not work and offers the solid Install again", () => {
    const onInstall = vi.fn();
    view("failed", vi.fn(), null, "1.2.2", onInstall);
    const words = screen.getByText("The update did not work");
    expect(words.querySelector("svg[aria-hidden='true']")).not.toBeNull();
    expect(screen.queryByText("Check failed")).toBeNull();
    const install = screen.getByRole("button", { name: "v1.2.2 available — Install" });
    expect(install.className).toBe("update-available-btn");
    expect(checkButton(), "the Install is the retry; no second button").toBeNull();
    fireEvent.click(install);
    expect(onInstall).toHaveBeenCalledTimes(1);
  });

  it("with no version known, says so and offers Check again", () => {
    const onCheck = view("failed", vi.fn(), null, "");
    expect(screen.getByText("The update did not work")).toBeTruthy();
    expect(document.querySelector(".update-available-btn")).toBeNull();
    const again = screen.getByRole("button", { name: "Check again" });
    expect(again.className).toBe("update-check-btn");
    fireEvent.click(again);
    expect(onCheck).toHaveBeenCalledTimes(1);
  });
});

describe("the row's other answers", () => {

  it("says it is up to date, and still lets you look again", () => {
    view("up-to-date");
    expect(screen.getByText(/Up to date/)).toBeTruthy();
    expect(screen.getByText("Check again")).toBeTruthy();
  });
});

describe("a check that got no answer (owner, 2026-12-10)", () => {
  it("says it could not check, offers Try again, and never says Up to date", () => {
    const onCheck = view("check-failed", vi.fn(), "error sending request");
    const words = screen.getByText("Couldn't check. Are you online?");
    expect(words.getAttribute("title")).toBe("error sending request");
    expect(words.querySelector("svg[aria-hidden='true']")).not.toBeNull();
    expect(screen.queryByText(/Up to date/)).toBeNull();
    const retry = screen.getByRole("button", { name: "Try again" });
    expect(retry.className).toBe("update-check-btn"); // tonal: Install stays the only solid
    fireEvent.click(retry);
    expect(onCheck).toHaveBeenCalledTimes(1);
  });

  it("the row is a polite live region, so the answer is heard", () => {
    view("check-failed");
    expect(document.querySelector(".about-update-line")!.getAttribute("aria-live")).toBe("polite");
  });
});
