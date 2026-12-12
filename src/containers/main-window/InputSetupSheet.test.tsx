/**
 * The header's input sheet (w3-setup F1, 2026-12-11). The chip used to open
 * Settings scrolled to Devices; it opens this short sheet instead. The sheet
 * turns the stream on for its meter and, closing, hands back what was there:
 * off when it was off, and never off when it was on (the Metronome's Listen
 * may have had it on). Done, ✕ and Escape close it; "Audio settings" closes it
 * and goes on to Settings › Devices.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { act, fireEvent, render, screen } from "@testing-library/react";
import { InputSetupSheet, type InputSetupSheetProps } from "./InputSetupSheet";
import { InputSetupBody, NOTHING_HEARD_MS } from "../onboarding/InputSetupBody";
import type { WizardEvaluationEnv } from "../onboarding/WizardContext";
import type { AudioInputDevice } from "../../types";

const MIC: AudioInputDevice = { name: "Microphone Array", isDefault: true, isInterface: false, channels: 1 } as AudioInputDevice;

function makeEvaluation(listening: boolean): WizardEvaluationEnv {
  return {
    devices: [MIC],
    selectedDevice: MIC.name,
    selectDevice: vi.fn(),
    selectedChannel: 0,
    selectChannel: vi.fn(),
    listening,
    setListening: vi.fn(),
    spectrum: null,
    lastFeedback: null,
    avgDeviation: 0,
    startError: null,
  };
}

function mount(overrides: Partial<InputSetupSheetProps> = {}, listening = false) {
  const evaluation = makeEvaluation(listening);
  const props: InputSetupSheetProps = {
    open: true,
    onClose: vi.fn(),
    evaluation,
    instrument: "electric-guitar",
    instrumentChosen: true,
    grading: "on",
    onOpenAudioSettings: vi.fn(),
    ...overrides,
  };
  const view = render(<InputSetupSheet {...props} />);
  const close = () => view.rerender(<InputSetupSheet {...props} open={false} />);
  return { ...view, props, evaluation, close };
}

beforeEach(() => {
  vi.useFakeTimers({ shouldAdvanceTime: true });
});
afterEach(() => {
  vi.useRealTimers();
});

describe("InputSetupSheet — the stream", () => {
  it("turns the input on when it opens, for the meter", () => {
    const { evaluation } = mount();
    expect(screen.getByTestId("input-sheet")).toBeInTheDocument();
    expect(evaluation.setListening).toHaveBeenCalledWith(true);
  });

  it("turns it off again on close when it was off before", () => {
    const { evaluation, close } = mount({}, false);
    close();
    expect(screen.queryByTestId("input-sheet")).toBeNull();
    expect(vi.mocked(evaluation.setListening).mock.calls).toEqual([[true], [false]]);
  });

  it("never turns it off on close when it was on before (Listen may be using it)", () => {
    const { evaluation, close } = mount({}, true);
    close();
    expect(evaluation.setListening).not.toHaveBeenCalledWith(false);
  });

  it("opens nothing while it is closed", () => {
    const { evaluation } = mount({ open: false });
    expect(screen.queryByTestId("input-sheet")).toBeNull();
    expect(evaluation.setListening).not.toHaveBeenCalled();
  });
});

describe("InputSetupSheet — closing", () => {
  it.each([
    ["Done", () => fireEvent.click(screen.getByTestId("input-sheet-done"))],
    ["✕", () => fireEvent.click(screen.getByRole("button", { name: "Close" }))],
    ["Escape", () => fireEvent.keyDown(document.body, { key: "Escape" })],
    ["a press on the scrim", () => fireEvent.mouseDown(screen.getByTestId("input-sheet-scrim"))],
  ])("%s closes it", (_name, press) => {
    const { props } = mount();
    press();
    expect(props.onClose).toHaveBeenCalledTimes(1);
  });

  it("Done reads Done, and changes nothing else (no grading, no Settings)", () => {
    const { props } = mount();
    expect(screen.getByTestId("input-sheet-done")).toHaveTextContent("Done");
    fireEvent.click(screen.getByTestId("input-sheet-done"));
    expect(props.onOpenAudioSettings).not.toHaveBeenCalled();
  });

  it("'Audio settings' closes the sheet and opens Settings › Devices", () => {
    const { props } = mount();
    fireEvent.click(screen.getByRole("button", { name: "Audio settings" }));
    expect(props.onClose).toHaveBeenCalledTimes(1);
    expect(props.onOpenAudioSettings).toHaveBeenCalledTimes(1);
  });
});

describe("InputSetupSheet — what it shows", () => {
  it("the title once, the subtitle, the device and the meter with its scale; no guidance, no skip", () => {
    mount();
    expect(screen.getAllByText("How will I hear you?")).toHaveLength(1);
    expect(screen.getByTestId("audio-input-subtitle")).toBeInTheDocument();
    expect(document.querySelector(".input-test-meter-ticks")).not.toBeNull();
    expect(screen.queryByTestId("audio-input-guidance")).toBeNull();
    expect(screen.queryByTestId("audio-input-skip")).toBeNull();
  });

  it("with grading off, says Sessions play without it (the existing line), and offers no button for it", () => {
    mount({ grading: "off" });
    expect(screen.getByTestId("input-sheet-gradeoff")).toHaveTextContent("Sessions will play without grading");
    expect(screen.queryByRole("button", { name: /grade/i })).toBeNull();
  });

  it("nothing heard: the last tip promises no Skip the sheet lacks", () => {
    const { evaluation, rerender, props } = mount({}, true);
    const silent = { ...evaluation, listening: true, spectrum: { bands: new Array(16).fill(0), rms: 0.0005 } };
    rerender(<InputSetupSheet {...props} evaluation={silent} />);
    act(() => {
      vi.advanceTimersByTime(NOTHING_HEARD_MS + 200);
    });
    const trouble = screen.getByTestId("audio-input-trouble");
    expect(trouble).toHaveTextContent("Still nothing? Try another device in the list.");
    expect(trouble).not.toHaveTextContent("or skip");
  });
});

describe("InputSetupBody without `compact` (the sheet's layout)", () => {
  it("shows the subtitle and the meter's dB scale; compact leaves both out", () => {
    const evaluation = makeEvaluation(true);
    const base = { evaluation, instrument: "electric-guitar", instrumentChosen: true, isActive: true, onProven: () => {}, ownsStream: false };
    const { unmount } = render(<InputSetupBody {...base} />);
    expect(screen.getByTestId("audio-input-subtitle")).toHaveTextContent("then play a few notes");
    expect(document.querySelector(".input-test-meter-ticks")).not.toBeNull();
    expect(screen.getByTestId("audio-input-setup")).not.toHaveClass("compact");
    unmount();
    render(<InputSetupBody {...base} compact />);
    expect(screen.queryByTestId("audio-input-subtitle")).toBeNull();
    expect(screen.getByTestId("audio-input-setup")).toHaveClass("compact");
  });
});
