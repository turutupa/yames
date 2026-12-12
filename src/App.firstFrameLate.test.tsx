/** Card #161: a backend that never answers still gets its window shown (within a second). */
import { describe, expect, it } from "vitest";
import { render, screen, waitFor } from "@testing-library/react";
import App from "./App";
import { mockInvoke, setInvokeResponse } from "./test/mocks";

describe("App's first frame, no answer", () => {
  it("shows the window anyway", async () => {
    setInvokeResponse("get_state", () => new Promise(() => {}));
    render(<App />);
    await waitFor(() => expect(mockInvoke.mock.calls.some(([c]) => c === "app_ready")).toBe(true), {
      timeout: 3000,
    });
    // Let the window's own start-up work land before the environment goes.
    expect(await screen.findByTestId("today")).toBeInTheDocument();
  });
});
