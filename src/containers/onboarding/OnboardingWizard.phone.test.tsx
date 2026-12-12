/**
 * W7 on a phone (w3-setup D, the panel 2026-12-11). The phone's behaviour is
 * unchanged: the button closes the wizard onto Today and asks for no Session.
 * Only its label changes, to say so: "Go to Today" (it said "Go to my
 * Session"). The lead "Your first Session is waiting on Today." stays.
 */
import { describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen } from "@testing-library/react";

vi.mock("../../platform", async (importOriginal) => ({
  ...(await importOriginal<typeof import("../../platform")>()),
  IS_MOBILE: true,
}));

import { OnboardingWizard } from "./OnboardingWizard";
import type { OnboardingState } from "./onboardingMachine";

const READY: OnboardingState = {
  status: "step",
  stepId: "ready",
  context: { skipped: [], visited: ["welcome", "instrument", "ready"] },
};

function mount(state: OnboardingState, onFinish = vi.fn()) {
  const dispatch = vi.fn();
  const props = {
    dispatch,
    appVersion: "1.0.4",
    instrument: "electric-guitar",
    instrumentChosen: true,
    onInstrumentChange: vi.fn(),
    soundType: "wood",
    themeId: "ember",
    coachTier: "off",
    alwaysOnTop: false,
    onAlwaysOnTopChange: vi.fn(),
    startSoftClick: vi.fn(),
    stopSoftClick: vi.fn(),
    softClickPlaying: false,
    onFinish,
  };
  const view = render(<OnboardingWizard {...props} state={state} />);
  return { ...view, dispatch, props, onFinish };
}

describe("W7 on a phone", () => {
  it("says 'Go to Today', keeps the lead, and closes onto Today without a Session", () => {
    const { dispatch, rerender, props, onFinish } = mount(READY);
    const start = screen.getByTestId("onboarding-ready-start");
    expect(start).toHaveTextContent("Go to Today");
    expect(screen.queryByRole("button", { name: "Start my Session" })).toBeNull();
    expect(screen.getByText("Your first Session is waiting on Today.")).toBeInTheDocument();
    fireEvent.click(start);
    expect(dispatch).toHaveBeenCalledWith({ type: "CLOSE" });
    rerender(<OnboardingWizard {...props} state={{ ...READY, status: "done", outcome: "completed" }} />);
    expect(onFinish).toHaveBeenCalledTimes(1);
    expect(onFinish).toHaveBeenCalledWith("completed");
  });
});
