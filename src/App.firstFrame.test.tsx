/**
 * Card #161: the hidden main window is shown once the backend's theme is
 * painted, so a fresh install's first frame is Ember, not Mono. Its own file:
 * "a theme was painted" happens once per window (module graph).
 */
import { describe, expect, it } from "vitest";
import { render, screen, waitFor } from "@testing-library/react";
import App from "./App";
import { getThemeById } from "./themes";
import { DEFAULT_TEST_STATE, mockInvoke, setInvokeResponse } from "./test/mocks";

const bg = () => document.documentElement.style.getPropertyValue("--bg-primary");

describe("App's first frame", () => {
  it("shows the window only once the backend's theme is painted", async () => {
    document.documentElement.style.removeProperty("--bg-primary");
    let bgAtShow: string | null = null;
    setInvokeResponse("get_state", () => ({ ...DEFAULT_TEST_STATE, theme: "ember" }));
    setInvokeResponse("app_ready", () => {
      bgAtShow = bg();
      return null;
    });
    render(<App />);
    await waitFor(() => expect(mockInvoke.mock.calls.some(([c]) => c === "app_ready")).toBe(true));
    expect(bgAtShow).toBe(getThemeById("ember").vars["--bg-primary"]);
    expect(await screen.findByTestId("today")).toBeInTheDocument();
  });
});
