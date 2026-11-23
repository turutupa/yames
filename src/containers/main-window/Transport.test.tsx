import { describe, it, expect, vi, afterEach } from "vitest";
import { render, screen, fireEvent, cleanup } from "@testing-library/react";
import { Transport } from "./Transport";
import { readStylesheet, ruleBlock } from "../../test/readStyles";

const base = {
  isPlaying: false,
  speedRampActive: false,
  isPulsing: false,
  bar: 1,
  elapsedSeconds: 0,
  listening: false,
  hasSignal: false,
  startBpm: 80,
  countIn: false,
  loop: false,
  onToggleCountIn: vi.fn(),
  onToggleLoop: vi.fn(),
  onTogglePlayback: vi.fn(),
  onStartSpeedRamp: vi.fn(),
  onStopSpeedRamp: vi.fn(),
};

/** The play button, whatever it currently says. */
const playButton = () => document.querySelector(".transport-play") as HTMLButtonElement;

afterEach(() => {
  cleanup();
  vi.clearAllMocks();
});

describe("Transport", () => {
  it("starts the click on the metronome and the ramp on the drill", () => {
    const onTogglePlayback = vi.fn();
    const onStartSpeedRamp = vi.fn();

    const { unmount } = render(
      <Transport {...base} view="beat" onTogglePlayback={onTogglePlayback} onStartSpeedRamp={onStartSpeedRamp} />,
    );
    fireEvent.click(screen.getByRole("button"));
    expect(onTogglePlayback).toHaveBeenCalledTimes(1);
    expect(onStartSpeedRamp).not.toHaveBeenCalled();
    unmount();

    render(
      <Transport {...base} view="drill" onTogglePlayback={onTogglePlayback} onStartSpeedRamp={onStartSpeedRamp} />,
    );
    fireEvent.click(screen.getByRole("button"));
    expect(onStartSpeedRamp).toHaveBeenCalledTimes(1);
    expect(onTogglePlayback).toHaveBeenCalledTimes(1); // still just the first one
  });

  it("stops the ramp on the drill, not the click", () => {
    const onStopSpeedRamp = vi.fn();
    const onTogglePlayback = vi.fn();
    render(
      <Transport
        {...base}
        view="drill"
        speedRampActive
        onStopSpeedRamp={onStopSpeedRamp}
        onTogglePlayback={onTogglePlayback}
      />,
    );
    fireEvent.click(screen.getByRole("button"));
    expect(onStopSpeedRamp).toHaveBeenCalledTimes(1);
    expect(onTogglePlayback).not.toHaveBeenCalled();
  });

  it("rests on bar one rather than on a dash", () => {
    // You are always about to play bar one; "—" was a value the counter never
    // actually holds.
    const { rerender } = render(<Transport {...base} view="beat" bar={7} />);
    expect(screen.queryByText("—")).toBeNull();
    expect(screen.getByText("1")).toBeTruthy();
    rerender(<Transport {...base} view="beat" bar={7} isPlaying />);
    expect(screen.getByText("7")).toBeTruthy();
  });

  it("says Start on the drill and Play on the metronome", () => {
    const { unmount } = render(<Transport {...base} view="beat" />);
    expect(playButton().textContent).toContain("Play");
    unmount();

    render(<Transport {...base} view="drill" />);
    expect(playButton().textContent).toContain("Start");
  });

  it("carries the drill's count-in and loop, and nothing of the sort elsewhere", () => {
    // Promoted from the settings form because they are decided in the seconds
    // before pressing Start (S7). They are the drill's settings, not the
    // transport's: it renders what it is handed and calls back.
    const onToggleCountIn = vi.fn();
    const onToggleLoop = vi.fn();
    const { unmount } = render(
      <Transport
        {...base}
        view="drill"
        startBpm={96}
        countIn
        onToggleCountIn={onToggleCountIn}
        onToggleLoop={onToggleLoop}
      />,
    );
    expect(screen.getByText("96")).toBeTruthy();
    expect(screen.getByText("Starts at")).toBeTruthy();

    const [countIn, loop] = screen.getAllByRole("switch");
    expect(countIn.getAttribute("aria-checked")).toBe("true");
    expect(loop.getAttribute("aria-checked")).toBe("false");
    fireEvent.click(loop);
    expect(onToggleLoop).toHaveBeenCalledTimes(1);
    expect(onToggleCountIn).not.toHaveBeenCalled();
    unmount();

    // The metronome keeps the count-in — every mode has one now, in this
    // same place — and loses the ramp's Loop and its starting tempo, which
    // are the drill's alone.
    render(<Transport {...base} view="beat" />);
    const switches = screen.getAllByRole("switch");
    expect(switches).toHaveLength(1);
    expect(switches[0].textContent).toContain("Count-in");
    expect(screen.queryByText("Starts at")).toBeNull();
  });

  it("puts the count-in beside Play in every mode", () => {
    // It was the drill's, in the drill's own block. The metronome had none
    // at all, the setlist kept a beat stepper in the panel above its steps,
    // and the jam's was a dropdown behind the setup drawer — the owner:
    // "I think we should always have this option in the bottom bar, stays
    // consistent across menus and user knows where to find it".
    for (const view of ["beat", "drill", "setlist", "jam"] as const) {
      const onToggleCountIn = vi.fn();
      const { unmount } = render(
        <Transport {...base} view={view} countIn onToggleCountIn={onToggleCountIn} />,
      );
      const countIn = screen
        .getAllByRole("switch")
        .find((s) => (s.textContent ?? "").includes("Count-in"));
      expect(countIn, `no count-in switch on ${view}`).toBeTruthy();
      expect(countIn!.getAttribute("aria-checked")).toBe("true");
      fireEvent.click(countIn!);
      expect(onToggleCountIn, `the ${view} switch did nothing`).toHaveBeenCalledTimes(1);
      unmount();
    }
  });

  it("puts Listen where the coach's sentence was: a switch, off, in words and shape", () => {
    // DESIGN 7. "Coach listens when you press play" was never how the code
    // worked; the switch is the player's press, and it is never on by itself.
    const onToggle = vi.fn();
    const { rerender } = render(<Transport {...base} view="beat" listen={{ on: false, onToggle }} />);
    expect(screen.queryByText("Coach listens when you press play")).toBeNull();
    const listen = screen.getByRole("switch", { name: /Listen/ });
    expect(listen.getAttribute("aria-checked")).toBe("false");
    expect(listen.textContent).toContain("Listen");
    expect(listen.querySelector(".transport-switch-track")).not.toBeNull();
    fireEvent.click(listen);
    expect(onToggle).toHaveBeenCalledTimes(1);

    // On, and the input on: "Listening", the knob across, and the lamp.
    rerender(<Transport {...base} view="drill" listening hasSignal listen={{ on: true, onToggle }} />);
    const on = screen.getByRole("switch", { name: /Listening/ });
    expect(on.getAttribute("aria-checked")).toBe("true");
    expect(on.querySelector(".transport-signal.on")).not.toBeNull();

    // On, but the input did not come on: it says so rather than "Listening".
    rerender(<Transport {...base} view="drill" listen={{ on: true, onToggle }} />);
    expect(screen.getByTestId("transport-listen").textContent).toContain("Input off");
  });

  it("gives Songs the same Listen switch, with the hint that says it ends on leaving Songs (finding 21)", () => {
    const onToggle = vi.fn();
    const { rerender } = render(
      <Transport {...base} view="songs" listen={{ on: false, onToggle, hint: "songs" }} />,
    );
    const listen = screen.getByTestId("transport-listen");
    expect(listen.getAttribute("role")).toBe("switch");
    expect(listen.getAttribute("aria-checked")).toBe("false");
    expect(listen.textContent).toContain("Listen");
    expect(listen.getAttribute("title")).toContain("leave Songs");
    fireEvent.click(listen);
    expect(onToggle).toHaveBeenCalledTimes(1);
    rerender(<Transport {...base} view="songs" listening hasSignal listen={{ on: true, onToggle, hint: "songs" }} />);
    expect(screen.getByTestId("transport-listen").getAttribute("aria-checked")).toBe("true");
    expect(screen.getByTestId("transport-listen").textContent).toContain("Listening");
    // The tools keep their own words.
    rerender(<Transport {...base} view="beat" listen={{ on: false, onToggle }} />);
    expect(screen.getByTestId("transport-listen").getAttribute("title")).toContain("leave the tools");
  });

  it("shows the plain input readout where no switch is given", () => {
    const { container, rerender } = render(<Transport {...base} view="songs" />);
    expect(screen.queryByRole("switch", { name: /Listen/ })).toBeNull();
    expect(container.querySelector(".transport-input")?.textContent).toContain("Input off");
    rerender(<Transport {...base} view="songs" listening hasSignal />);
    expect(container.querySelector(".transport-signal.on")).not.toBeNull();
    expect(screen.getByText("Listening")).toBeTruthy();
  });

  it("formats elapsed time as minutes and seconds", () => {
    render(<Transport {...base} view="beat" elapsedSeconds={252.7} />);
    expect(screen.getByText("4:12")).toBeTruthy();
  });

  it("pads the seconds so the clock does not jitter", () => {
    render(<Transport {...base} view="beat" elapsedSeconds={65} />);
    expect(screen.getByText("1:05")).toBeTruthy();
  });

  it("reports the input as off until the coach is listening", () => {
    const { container, rerender } = render(<Transport {...base} view="beat" />);
    expect(container.querySelector(".transport-input.listening")).toBeNull();
    rerender(<Transport {...base} view="beat" listening />);
    expect(container.querySelector(".transport-input.listening")).not.toBeNull();
  });

  it("shows the stop label while the drill's ramp runs, even though the click is not", () => {
    // The drill's play button follows the ramp, not `isPlaying` — the engine
    // is playing during a ramp either way, and the button must offer to stop
    // the thing the user actually started.
    render(<Transport {...base} view="drill" speedRampActive isPlaying />);
    expect(screen.getByRole("button").textContent).toContain("Stop");
  });
});

describe("Transport — what it sheds, and in what order", () => {
  const css = readStylesheet();
  const at = (px: number) => {
    const head = `@media (max-width: ${px}px) {`;
    const out: string[] = [];
    for (let i = css.indexOf(head); i !== -1; i = css.indexOf(head, i + 1)) {
      const next = css.indexOf("@media", i + head.length);
      out.push(css.slice(i, next === -1 ? css.length : next));
    }
    return out.join("\n");
  };

  it("keeps the input readout (and Listen) at every width, after the context bar drops its chip", () => {
    // The context bar sheds `.context-chip-input` at 959 on the stated
    // grounds that the transport reports the same state. So the transport's
    // readout, which in the tools is the Listen switch, is never shed.
    expect(css).not.toContain(".transport-input {\n    display: none;");
    expect(css).not.toContain(".transport-listen {\n    display: none;");
    expect(at(959)).toContain(".context-chip-input {\n    display: none;");
    // The word may go on a narrow bar, the track never: its place is the state.
    expect(ruleBlock(css, ".transport-listen .transport-switch-track")).toContain("display: block");
  });

  it("never hides the play button, at any width", () => {
    // Finding how to stop is the one thing that must always work.
    expect(css).not.toContain(".transport-play {\n    display: none;");
  });

  it("sheds the readouts before the window reaches its own default size", () => {
    // The bar needed 610px of stage and the window's default 800 gives it
    // 546, so this row used to run off the right edge at the size the app
    // opens at. 779 is where bar and elapsed go, on both screens.
    expect(at(779)).toContain(".transport-readouts {\n    display: none;");
  });

  it("gives the drill's switches back to the form rather than squeezing them", () => {
    // 620-719 is the band where the rail is still 252 wide and the stage is
    // under 470. The switches are the drill's own settings and the settings
    // form never stopped having them, so shedding them costs no capability.
    expect(at(779)).toContain('.transport[data-view="drill"] .transport-drill {\n    display: none;');
  });

  it("lets nothing in the row wrap or squash instead of shedding", () => {
    // A bar that answers a narrow window by folding "STARTS AT" onto a second
    // line has not adapted, it has broken — and it also hides the overflow
    // from anything measuring it, which is how the first pass at these
    // breakpoints came out believing the row fitted when it did not.
    const row = ruleBlock(css, ".transport > *");
    expect(row).toContain("flex-shrink: 0");
    expect(row).toContain("white-space: nowrap");
  });
  it("counts the setlist's steps, and skipping needs beats to land on (U9.7)", () => {
    // "Step 1 of 4" and "next in 5 bars" are the two things a setlist hides
    // that a metronome shows plainly. Skip arms a switch for the next
    // downbeat, so stopped it has nothing to arm.
    const { unmount } = render(
      <Transport
        {...base}
        view="setlist"
        setlistStepNumber={1}
        setlistStepCount={4}
        setlistRemaining={{ kind: "bars", bars: 5 }}
        onSetlistSkip={vi.fn()}
      />,
    );
    expect(screen.getByText("Step 1 of 4")).toBeInTheDocument();
    expect(screen.getByText("Next in 5 bars")).toBeInTheDocument();
    expect(document.querySelector(".transport-skip")).toBeDisabled();
    unmount();

    render(
      <Transport
        {...base}
        view="setlist"
        isPlaying
        setlistStepNumber={2}
        setlistStepCount={4}
        setlistRemaining={{ kind: "manual" }}
        onSetlistSkip={vi.fn()}
      />,
    );
    // A manual gap is not a countdown and must not borrow the shape of one.
    expect(screen.getByText("Next when you say")).toBeInTheDocument();
    expect(document.querySelector(".transport-skip")).not.toBeDisabled();
  });

  it("says nothing about setlists when none is loaded", () => {
    render(<Transport {...base} view="beat" />);
    expect(document.querySelector(".transport-setlist")).toBeNull();
  });

  it("counts the form rather than the run once a jam is playing", () => {
    // On a jam the useful number is not how many bars have gone by, it is
    // which bar of the twelve you are on — so the bar readout becomes
    // "3 / 12" and the chorus gets a readout of its own.
    render(
      <Transport {...base} view="jam" isPlaying bar={27} jamFormBars={12} jamFormBar={2} jamChorus={3} />,
    );
    const readouts = [...document.querySelectorAll(".transport-value")].map((n) => n.textContent);
    expect(readouts[0]).toBe("3 / 12");
    expect(readouts[1]).toBe("3");
    expect(screen.getByText("Chorus")).toBeInTheDocument();
    // And the running total is gone: two bar counts would be two answers to
    // the same question.
    expect(readouts).not.toContain("27");
  });

  it("shows bar one of the form at rest, not a dash and not a zero", () => {
    render(<Transport {...base} view="jam" jamFormBars={12} jamFormBar={7} jamChorus={4} />);
    const readouts = [...document.querySelectorAll(".transport-value")].map((n) => n.textContent);
    expect(readouts[0]).toBe("1 / 12");
    expect(readouts[1]).toBe("1");
  });

  it("leaves the plain bar counter alone on every other tab", () => {
    render(<Transport {...base} view="beat" isPlaying bar={27} />);
    expect(document.querySelector(".transport-value")?.textContent).toBe("27");
    expect(screen.queryByText("Chorus")).toBeNull();
  });
});

/**
 * The recording mark (JAM_MODE §4.4).
 *
 * It is on the transport rather than inside the jam screen because that is
 * where the button that starts it lives: a microphone writing a file must
 * never be invisible.
 *
 * The transport itself does not ask which tab is showing, and these pin that
 * — a component that gated its own mark on the view would be a second opinion
 * about when a take is running. Whether one CAN be running is `useJamTakes`'s
 * question, and its answer is that a take ends when its jam leaves the engine.
 */
describe("the recording mark", () => {
  it("is absent until a take is running", () => {
    render(<Transport {...base} view="jam" />);
    expect(document.querySelector(".transport-recording")).toBeNull();
  });

  it("shows the mark and the elapsed time while one is", () => {
    render(<Transport {...base} view="jam" recording recordedSeconds={247} />);
    const mark = document.querySelector(".transport-recording") as HTMLElement;
    expect(mark).toBeTruthy();
    expect(mark.textContent).toContain("4:07");
    expect(mark.querySelector(".transport-recording-dot")).toBeTruthy();
  });

  it("draws the mark wherever it is told to, without asking about the tab", () => {
    // The transport takes the recording state as a fact and draws it. Which
    // tabs that fact can be true on is decided one level up.
    for (const view of ["beat", "drill", "setlist", "jam"] as const) {
      const { unmount } = render(<Transport {...base} view={view} recording recordedSeconds={5} />);
      expect(document.querySelector(".transport-recording"), view).toBeTruthy();
      unmount();
    }
  });

  it("marks the bar so the row can shed differently while recording", () => {
    render(<Transport {...base} view="jam" recording />);
    expect(document.querySelector(".transport")?.hasAttribute("data-recording")).toBe(true);
  });
});
