/**
 * Wizard shell + the three O1 steps + the chip.
 *
 * The shell is driven with an explicit machine state and a spy dispatch, so
 * these tests assert what the UI *emits* — the transitions themselves are
 * covered by `onboardingMachine.test.ts`.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { useEffect, useState } from "react";
import { act, fireEvent, render, screen, within } from "@testing-library/react";
import { mockInvoke, setInvokeResponse } from "../../test/mocks";
import { NO_PROGRESS } from "../../session/progress";
import { engineTick } from "../../test/engineTicks";
import { useWizardEnv } from "./WizardContext";
import { FinishSetupChip } from "./FinishSetupChip";
import { OnboardingWizard, type OnboardingWizardProps } from "./OnboardingWizard";
import { ONBOARDING_STEPS } from "./steps";
import {
  INITIAL_ONBOARDING_STATE,
  type OnboardingContext,
  type OnboardingState,
  type StepId,
} from "./onboardingMachine";

/** Steps the registry offers for a given context — the shell's own rule. */
function reachableSteps(context: OnboardingContext): Set<StepId> {
  return new Set(
    ONBOARDING_STEPS.filter((s) => (s.isEnabled ? s.isEnabled(context) : true)).map(
      (s) => s.id,
    ),
  );
}

function stateAt(stepId: StepId, visited: StepId[] = [stepId]): OnboardingState {
  return {
    status: stepId === "welcome" ? "welcome" : "step",
    stepId,
    context: { skipped: [], visited },
  };
}

/**
 * A step that stages nothing, so Next is enabled from the start. Used by the
 * shell-chrome tests — W1 deliberately gates Next until a card is selected,
 * which is the subject of its own tests below.
 */
function PlainStep() {
  return (
    <div className="onboarding-step">
      <button type="button">plain</button>
    </div>
  );
}
const PLAIN_STEPS = ONBOARDING_STEPS.map((s) =>
  s.id === "instrument" ? { ...s, Component: PlainStep } : s,
);

function setup(overrides: Partial<OnboardingWizardProps> = {}) {
  const dispatch = vi.fn();
  const props: OnboardingWizardProps = {
    state: stateAt("welcome"),
    dispatch,
    appVersion: "1.0.4",
    instrument: "electric-guitar",
    instrumentChosen: false,
    onInstrumentChange: vi.fn(),
    soundType: "wood",
    themeId: "obsidian",
    coachTier: "off",
    inputDeviceName: null,
    alwaysOnTop: true,
    onAlwaysOnTopChange: vi.fn(),
    startSoftClick: vi.fn(),
    stopSoftClick: vi.fn(),
    softClickPlaying: false,
    onFinish: vi.fn(),
    ...overrides,
  };
  const utils = render(<OnboardingWizard {...props} />);
  return { ...utils, props, dispatch };
}

describe("wizard shell", () => {
  it("renders nothing when the machine is idle", () => {
    const { container } = setup({ state: INITIAL_ONBOARDING_STATE });
    expect(container.querySelector(".onboarding-overlay")).toBeNull();
  });

  it("renders a modal dialog with a labelled title", () => {
    setup();
    const dialog = screen.getByRole("dialog");
    expect(dialog).toHaveAttribute("aria-modal", "true");
    expect(dialog).toHaveAttribute("data-step", "welcome");
  });

  it("hides the progress dots and the footer on W0", () => {
    const { container } = setup();
    expect(container.querySelector(".onboarding-progress")).toBeNull();
    expect(container.querySelector(".onboarding-footer")).toBeNull();
  });

  it("shows progress dots and Back/Skip/Next on a step", () => {
    // PLAIN_STEPS only swaps W1's component (same ids, same gates), so the dot
    // count still derives from the real registry — W1 gates Next until a card
    // is picked, which is the subject of its own tests below.
    const { container } = setup({ state: stateAt("instrument"), steps: PLAIN_STEPS });
    // One dot per registered step minus W0 — derived so registering a step
    // (O2–O5) doesn't need this number edited.
    const dots = ONBOARDING_STEPS.filter(
      (s) => !s.hideInProgress && reachableSteps({ skipped: [], visited: [] }).has(s.id),
    ).length;
    expect(container.querySelectorAll(".onboarding-dot")).toHaveLength(dots);
    expect(container.querySelector(".onboarding-dot.active")).not.toBeNull();
    // Back on the first step is live: it returns to W0.
    expect(screen.getByRole("button", { name: "Back" })).toBeEnabled();
    expect(screen.getByRole("button", { name: "Skip" })).toBeEnabled();
    expect(screen.getByRole("button", { name: "Next" })).toBeEnabled();
  });

  it("footer buttons dispatch NEXT / BACK / SKIP_STEP", () => {
    const { dispatch } = setup({ state: stateAt("instrument"), steps: PLAIN_STEPS });
    fireEvent.click(screen.getByRole("button", { name: "Next" }));
    fireEvent.click(screen.getByRole("button", { name: "Skip" }));
    expect(dispatch).toHaveBeenCalledWith({ type: "NEXT" });
    expect(dispatch).toHaveBeenCalledWith({ type: "SKIP_STEP" });
  });

  it("the last step carries its own action, so the footer only offers Back", () => {
    setup({ state: stateAt("ready") });
    expect(screen.getByRole("button", { name: "Back" })).toBeEnabled();
    expect(screen.queryByRole("button", { name: "Next" })).toBeNull();
    expect(screen.queryByRole("button", { name: "Skip" })).toBeNull();
  });

  it("Esc on W0 of a first run does nothing (acceptance P1-6)", () => {
    const { dispatch } = setup();
    fireEvent.keyDown(document, { key: "Escape" });
    expect(dispatch).not.toHaveBeenCalled();
  });

  it("Esc on W0 of a run the player opened again closes it", () => {
    const { dispatch } = setup({
      state: { status: "welcome", stepId: "welcome", context: { skipped: [], visited: ["welcome"], rerun: true } },
    });
    fireEvent.keyDown(document, { key: "Escape" });
    expect(dispatch).toHaveBeenCalledWith({ type: "CLOSE" });
  });

  it("Esc on a step goes back a step, never forward", () => {
    const { dispatch } = setup({ state: stateAt("instrument") });
    fireEvent.keyDown(document, { key: "Escape" });
    expect(dispatch).toHaveBeenCalledWith({ type: "BACK" });
    expect(dispatch).not.toHaveBeenCalledWith({ type: "SKIP_STEP" });
  });

  it("←/→ navigate on a step and do nothing on W0", () => {
    const { dispatch } = setup({ state: stateAt("instrument"), steps: PLAIN_STEPS });
    fireEvent.keyDown(document, { key: "ArrowRight" });
    fireEvent.keyDown(document, { key: "ArrowLeft" });
    expect(dispatch).toHaveBeenCalledWith({ type: "NEXT" });
    expect(dispatch).toHaveBeenCalledWith({ type: "BACK" });

    const welcome = setup();
    fireEvent.keyDown(document, { key: "ArrowRight" });
    expect(welcome.dispatch).not.toHaveBeenCalled();
  });

  it("traps focus inside the card", () => {
    const { container } = setup({ state: stateAt("instrument") });
    const card = container.querySelector(".onboarding-card") as HTMLElement;
    const items = Array.from(
      card.querySelectorAll<HTMLElement>("button:not([disabled])"),
    );
    const last = items[items.length - 1];
    last.focus();
    fireEvent.keyDown(document, { key: "Tab" });
    expect(card.contains(document.activeElement)).toBe(true);
    expect(document.activeElement).toBe(items[0]);
    fireEvent.keyDown(document, { key: "Tab", shiftKey: true });
    expect(document.activeElement).toBe(last);
  });

  it("focuses the first control of the step on open", () => {
    const { container } = setup({ state: stateAt("welcome") });
    const card = container.querySelector(".onboarding-card") as HTMLElement;
    expect(card.contains(document.activeElement)).toBe(true);
  });

  // The mocks' panel (2026-12-10): W3 and W4 opened with the ring on the
  // footer's Back, as their bodies hold no button at first. A keyboard player
  // lands on a control of the step instead, never on Back.
  it("opens Hands-free on a control of its own, not on Back", () => {
    const { container } = setup({ state: stateAt("hands-free", ["welcome", "instrument", "hands-free"]) });
    const body = container.querySelector(".onboarding-body") as HTMLElement;
    const back = screen.getByRole("button", { name: "Back" });
    expect(document.activeElement).not.toBe(back);
    expect(body.contains(document.activeElement)).toBe(true);
    expect(document.activeElement).toBe(within(screen.getByTestId("hands-free-all-keys")).getByText("All keys"));
  });

  it("opens the coach step on a control of its own, and on the chosen card once the cards are in", async () => {
    // A build that can run a model: a build with none shows one line and no
    // cards (w3-setup D).
    setInvokeResponse("get_coach_capabilities", { llmCompiled: true });
    const { container } = setup({ state: stateAt("coach", ["welcome", "instrument", "coach"]) });
    const body = container.querySelector(".onboarding-body") as HTMLElement;
    const back = screen.getByRole("button", { name: "Back" });
    expect(document.activeElement).not.toBe(back);
    expect(body.contains(document.activeElement)).toBe(true);
    // The machine answers, Standard is chosen, and focus follows it.
    const standard = await screen.findByTestId("coach-tier-standard");
    await act(async () => {});
    expect(standard).toHaveAttribute("aria-pressed", "true");
    expect(document.activeElement).toBe(standard);
  });

  // Final panel, fix 1: the follow ends once the player acts. Enter on a
  // <summary> leaves focus where it was, so a late answer (a pedal connecting
  // on Hands-free, the Coach cards after the disclosure was opened) must not
  // pull focus from under the player.
  it("a chosen option that turns up after the player pressed a key does not take focus", async () => {
    let press: () => void = () => {};
    function LateStep() {
      const [pressed, setPressed] = useState(false);
      useEffect(() => {
        press = () => setPressed(true);
      }, []);
      return (
        <div className="onboarding-step">
          <details>
            <summary>More</summary>
            <p>text</p>
          </details>
          <button type="button" aria-pressed={pressed}>Pedal</button>
        </div>
      );
    }
    const steps = ONBOARDING_STEPS.map((s) => (s.id === "hands-free" ? { ...s, Component: LateStep } : s));
    setup({ state: stateAt("hands-free", ["welcome", "instrument", "hands-free"]), steps });
    const summary = screen.getByText("More");
    expect(document.activeElement).toBe(summary);
    fireEvent.keyDown(summary, { key: "Enter" });
    await act(async () => press());
    expect(screen.getByRole("button", { name: "Pedal" })).toHaveAttribute("aria-pressed", "true");
    expect(document.activeElement).toBe(summary);
  });

  it("the coach cards arriving after the player pressed a key leave focus where the player is", async () => {
    setInvokeResponse("get_coach_capabilities", { llmCompiled: true });
    setup({ state: stateAt("coach", ["welcome", "instrument", "coach"]) });
    const placed = document.activeElement as HTMLElement;
    fireEvent.keyDown(placed, { key: "Enter" });
    const standard = await screen.findByTestId("coach-tier-standard");
    await act(async () => {});
    expect(standard).toHaveAttribute("aria-pressed", "true");
    expect(document.activeElement).toBe(placed);
  });

  it("with the player idle, a chosen option that turns up late still takes focus", async () => {
    let press: () => void = () => {};
    function LateStep() {
      const [pressed, setPressed] = useState(false);
      useEffect(() => {
        press = () => setPressed(true);
      }, []);
      return (
        <div className="onboarding-step">
          <details>
            <summary>More</summary>
          </details>
          <button type="button" aria-pressed={pressed}>Pedal</button>
        </div>
      );
    }
    const steps = ONBOARDING_STEPS.map((s) => (s.id === "hands-free" ? { ...s, Component: LateStep } : s));
    setup({ state: stateAt("hands-free", ["welcome", "instrument", "hands-free"]), steps });
    expect(document.activeElement).toBe(screen.getByText("More"));
    await act(async () => press());
    expect(document.activeElement).toBe(screen.getByRole("button", { name: "Pedal" }));
  });

  it("on a touch screen, focuses the dialog itself, so no control wears a ring it was not tabbed to", () => {
    const real = window.matchMedia;
    window.matchMedia = ((q: string) => ({ matches: q === "(pointer: coarse)", media: q, addEventListener() {}, removeEventListener() {} })) as unknown as typeof window.matchMedia;
    try {
      const { container } = setup({ state: stateAt("ready", ["welcome", "instrument", "ready"]) });
      const card = container.querySelector(".onboarding-card") as HTMLElement;
      expect(document.activeElement).toBe(card);
    } finally {
      window.matchMedia = real;
    }
  });

  it("after a click, the next step's controls take no focus (the dialog does)", () => {
    const { container, rerender, props } = setup({ state: stateAt("instrument", ["welcome", "instrument"]) });
    fireEvent.pointerDown(document.body);
    rerender(<OnboardingWizard {...props} state={stateAt("ready", ["welcome", "instrument", "ready"])} />);
    expect(document.activeElement).toBe(container.querySelector(".onboarding-card"));
  });

  it("with the dialog itself focused (after a click), Tab and Shift+Tab stay inside it", () => {
    const { container } = setup({ state: stateAt("ready", ["welcome", "instrument", "ready"]) });
    const card = container.querySelector(".onboarding-card") as HTMLElement;
    const items = [...card.querySelectorAll<HTMLElement>("button")];
    act(() => card.focus());
    fireEvent.keyDown(document.activeElement!, { key: "Tab", shiftKey: true });
    expect(document.activeElement).toBe(items[items.length - 1]);
    act(() => card.focus());
    fireEvent.keyDown(document.activeElement!, { key: "Tab" });
    expect(document.activeElement).toBe(items[0]);
  });

  it("reports the outcome once when the machine reaches done", () => {
    const onFinish = vi.fn();
    const { rerender, props } = setup({ onFinish });
    expect(onFinish).not.toHaveBeenCalled();
    const done: OnboardingState = {
      status: "done",
      stepId: null,
      context: { skipped: [], visited: ["welcome"] },
      outcome: "skipped",
    };
    rerender(<OnboardingWizard {...props} state={done} />);
    rerender(<OnboardingWizard {...props} state={done} />);
    expect(onFinish).toHaveBeenCalledTimes(1);
    expect(onFinish).toHaveBeenCalledWith("skipped");
  });

  it("drops the entrance animation when view transitions are off", () => {
    const { container } = setup({ animate: false });
    expect(container.querySelector(".onboarding-overlay")).toHaveClass("no-motion");
  });
});

/**
 * The footer's look (w3-setup D, 2026-12-11): a step says what the right-hand
 * slot is (Next, or a tonal Skip in the same box) and what sits beside it;
 * Enter and → follow the slot, and the look resets when the step changes.
 */
function FooterStep({ look }: { look: Parameters<ReturnType<typeof useWizardEnv>["setFooter"]>[0] }) {
  const { setFooter } = useWizardEnv();
  useEffect(() => {
    setFooter(look);
  }, [look, setFooter]);
  return (
    <div className="onboarding-step">
      <p>footer step</p>
    </div>
  );
}
function withFooter(look: Parameters<ReturnType<typeof useWizardEnv>["setFooter"]>[0]) {
  return ONBOARDING_STEPS.map((s) =>
    s.id === "instrument" ? { ...s, Component: () => <FooterStep look={look} /> } : s,
  );
}
const SKIP_SLOT = { right: "skip" as const, skip: null };
const OWN_SKIP = { skip: { label: "Skip, I'll set this up later", testId: "own-skip" } };

describe("wizard shell — the footer's look", () => {
  it("a right slot set to Skip shows one tonal Skip and no Next, and it skips", () => {
    const { dispatch } = setup({ state: stateAt("instrument"), steps: withFooter(SKIP_SLOT) });
    expect(screen.queryByRole("button", { name: "Next" })).toBeNull();
    const right = screen.getByTestId("onboarding-footer-right");
    expect(right).toHaveTextContent("Skip");
    expect(right).toHaveClass("onboarding-btn-ghost");
    expect(screen.getAllByRole("button", { name: "Skip" })).toHaveLength(1);
    fireEvent.click(right);
    expect(dispatch).toHaveBeenCalledWith({ type: "SKIP_STEP" });
    expect(dispatch).not.toHaveBeenCalledWith({ type: "NEXT" });
  });

  it("Enter and → follow the slot: they skip while it reads Skip", () => {
    const { dispatch } = setup({ state: stateAt("instrument"), steps: withFooter(SKIP_SLOT) });
    fireEvent.keyDown(document.body, { key: "Enter" });
    fireEvent.keyDown(document.body, { key: "ArrowRight" });
    expect(dispatch.mock.calls).toEqual([[{ type: "SKIP_STEP" }], [{ type: "SKIP_STEP" }]]);
  });

  it("Enter and → go Next on the default footer", () => {
    const { dispatch } = setup({ state: stateAt("instrument"), steps: withFooter(null) });
    fireEvent.keyDown(document.body, { key: "Enter" });
    fireEvent.keyDown(document.body, { key: "ArrowRight" });
    expect(dispatch.mock.calls).toEqual([[{ type: "NEXT" }], [{ type: "NEXT" }]]);
  });

  it("a step's own Skip label replaces the plain Skip beside Next, with its test id", () => {
    const { dispatch } = setup({ state: stateAt("instrument"), steps: withFooter(OWN_SKIP) });
    expect(screen.queryByRole("button", { name: "Skip" })).toBeNull();
    const own = screen.getByTestId("own-skip");
    expect(own).toHaveTextContent("Skip, I'll set this up later");
    expect(own.closest(".onboarding-footer")).not.toBeNull();
    expect(screen.getByRole("button", { name: "Next" })).toBeInTheDocument();
    fireEvent.click(own);
    expect(dispatch).toHaveBeenCalledWith({ type: "SKIP_STEP" });
  });

  it("skip: null leaves Back and Next only", () => {
    setup({ state: stateAt("instrument"), steps: withFooter({ skip: null }) });
    expect(screen.queryByRole("button", { name: "Skip" })).toBeNull();
    expect(screen.getByRole("button", { name: "Next" })).toBeInTheDocument();
  });

  it("the look resets when the step changes", () => {
    const steps = withFooter(SKIP_SLOT);
    const { rerender, props } = setup({ state: stateAt("instrument"), steps });
    expect(screen.queryByRole("button", { name: "Next" })).toBeNull();
    // The next step (hands-free, a real step that sets no look) gets the default.
    rerender(<OnboardingWizard {...props} steps={steps} state={stateAt("hands-free")} />);
    expect(screen.getByRole("button", { name: "Next" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Skip" })).toBeInTheDocument();
  });
});

describe("W0 — welcome", () => {
  it("shows the product line, both paths and the version footer", () => {
    setup({ appVersion: "9.9.9" });
    expect(screen.getByRole("heading", { name: "Yames" })).toBeInTheDocument();
    expect(
      screen.getByText(
        "A guitar coach that listens. Choose a Path, and each day's Session fits the minutes you have.",
      ),
    ).toBeInTheDocument();
    expect(screen.getByText(/v9\.9\.9/)).toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: "Set me up (about two minutes)" }),
    ).toBeInTheDocument();
  });

  it("starts the preview click when it appears", () => {
    const startSoftClick = vi.fn();
    setup({ startSoftClick });
    expect(startSoftClick).toHaveBeenCalled();
  });

  it("'Set me up' dispatches START_SETUP", () => {
    const { dispatch } = setup();
    fireEvent.click(screen.getByRole("button", { name: "Set me up (about two minutes)" }));
    expect(dispatch).toHaveBeenCalledWith({ type: "START_SETUP" });
  });

  // w3-polish (2026-12-09): named by where it lands, the Metronome.
  it("'Just the metronome' dispatches SKIP_ALL", () => {
    const { dispatch } = setup();
    expect(screen.queryByRole("button", { name: "Just give me the click" })).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "Just the metronome" }));
    expect(dispatch).toHaveBeenCalledWith({ type: "SKIP_ALL" });
  });

  it("pulses the mark on a beat while the preview click plays", () => {
    const { container, rerender, props } = setup({ softClickPlaying: true });
    rerender(
      <OnboardingWizard
        {...props}
        softClickPlaying
        // Beat two of the bar, which the engine reports as a downbeat — the
        // field means "a whole beat and not a subdivision". The mark pulses
        // on the beat, so beat two is the one worth asking about; the tick
        // this used to build, with `isDownbeat: false` on a whole beat, was
        // one no engine emits.
        currentBeat={engineTick({ beat: 1 })}
      />,
    );
    expect(container.querySelector(".onboarding-logo.pulsing")).not.toBeNull();
  });
});

describe("W1 — instrument (guitar first)", () => {
  // inst2 (the relay, 2026-11-21 ~15:45): Bass is on the step, a card like the guitars.
  it("offers the two guitars, then the bass, as three cards of one kind, and nothing else", () => {
    const { container } = setup({ state: stateAt("instrument") });
    const grid = container.querySelector<HTMLElement>(".instrument-picker-grid.is-pair");
    expect(grid).not.toBeNull();
    expect(grid!.style.getPropertyValue("--picker-columns")).toBe("3");
    const cards = container.querySelectorAll(".instrument-picker-card");
    expect(Array.from(cards).map((c) => c.getAttribute("data-instrument"))).toEqual([
      "electric-guitar",
      "acoustic-guitar",
      "bass",
    ]);
    expect(screen.getByRole("heading", { name: "What do you play?" })).toBeInTheDocument();
    for (const name of [/Drums/, /Piano/]) {
      expect(screen.queryByRole("button", { name })).toBeNull();
    }
  });

  it("says the other instruments live in Settings", () => {
    setup({ state: stateAt("instrument") });
    expect(screen.getByText(/^Drums or piano\? Choose it in Settings/)).toBeInTheDocument();
  });

  it("Bass, then Next, stores the bass as picked, as the question's Bass does", () => {
    const onInstrumentChange = vi.fn();
    const { dispatch } = setup({ state: stateAt("instrument"), onInstrumentChange });
    fireEvent.click(screen.getByRole("button", { name: /Bass/ }));
    expect(screen.getByRole("button", { name: /Bass/ })).toHaveAttribute("aria-pressed", "true");
    expect(onInstrumentChange).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole("button", { name: "Next" }));
    expect(onInstrumentChange).toHaveBeenCalledTimes(1);
    expect(onInstrumentChange).toHaveBeenCalledWith("bass", true);
    expect(dispatch).toHaveBeenCalledWith({ type: "NEXT" });
  });

  it("preselects the bass on a re-run of a player who chose it, and keeps it picked", () => {
    const onInstrumentChange = vi.fn();
    setup({ state: stateAt("instrument"), instrument: "bass", instrumentChosen: true, onInstrumentChange });
    expect(screen.getByRole("button", { name: /Bass/ })).toHaveAttribute("aria-pressed", "true");
    expect(screen.queryByTestId("instrument-keep-current")).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "Next" }));
    expect(onInstrumentChange).toHaveBeenCalledWith("bass", true);
  });

  // wiz1 (the relay, 2026-11-21 ~20:35, answer 2): a checked card that is not
  // counted as a choice is a false statement, so a first run checks none.
  it("checks no card on a true first run, and Next is open", () => {
    const { container } = setup({ state: stateAt("instrument") });
    expect(container.querySelectorAll(".instrument-picker-card.selected")).toHaveLength(0);
    for (const name of [/Electric Guitar/, /Acoustic Guitar/, /Bass/]) {
      expect(screen.getByRole("button", { name })).toHaveAttribute("aria-pressed", "false");
    }
    expect(screen.getByRole("button", { name: "Next" })).toBeEnabled();
    expect(screen.queryByTestId("instrument-keep-current")).toBeNull();
  });

  it("with nothing checked, focus lands on the first card and Space checks the focused one", () => {
    const onInstrumentChange = vi.fn();
    setup({ state: stateAt("instrument"), onInstrumentChange });
    const electric = screen.getByRole("button", { name: /Electric Guitar/ });
    expect(electric).toHaveFocus();
    // Space is not taken by the wizard's key handler; the button's own click
    // is what checks it (happy-dom does not synthesize it, so press it).
    fireEvent.keyDown(electric, { key: " " });
    fireEvent.click(electric);
    expect(electric).toHaveAttribute("aria-pressed", "true");
    expect(onInstrumentChange).not.toHaveBeenCalled();
  });

  it("reached by a pointer with nothing checked, the dialog takes focus instead of the first card", () => {
    const utils = setup({ state: stateAt("welcome") });
    fireEvent.pointerDown(screen.getByRole("dialog"));
    utils.rerender(<OnboardingWizard {...utils.props} state={stateAt("instrument")} />);
    expect(screen.getByRole("button", { name: /Electric Guitar/ })).not.toHaveFocus();
    expect(document.activeElement?.closest('[role="dialog"]')).not.toBeNull();
  });

  // inst1b, M3: Next without a press stores the fallback, not a pick (still so with Bass on the step, inst2).
  it("Next with nothing checked persists the electric guitar as the fallback, not as picked", () => {
    const onInstrumentChange = vi.fn();
    const { dispatch } = setup({ state: stateAt("instrument"), onInstrumentChange });
    fireEvent.click(screen.getByRole("button", { name: "Next" }));
    expect(onInstrumentChange).toHaveBeenCalledTimes(1);
    expect(onInstrumentChange).toHaveBeenCalledWith("electric-guitar", false);
    expect(dispatch).toHaveBeenCalledWith({ type: "NEXT" });
  });

  it("a re-run over a stored fallback that was never picked checks no card, and Next stores the same fallback", () => {
    const onInstrumentChange = vi.fn();
    const { container } = setup({ state: stateAt("instrument"), instrument: "bass", instrumentChosen: false, onInstrumentChange });
    expect(container.querySelectorAll(".instrument-picker-card.selected")).toHaveLength(0);
    expect(screen.queryByTestId("instrument-keep-current")).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "Next" }));
    expect(onInstrumentChange).toHaveBeenCalledWith("electric-guitar", false);
  });

  it("an unreadable store with nothing checked: Next writes nothing", () => {
    const onInstrumentChange = vi.fn();
    const { container } = setup({ state: stateAt("instrument"), instrumentUnread: true, onInstrumentChange });
    expect(container.querySelectorAll(".instrument-picker-card.selected")).toHaveLength(0);
    fireEvent.click(screen.getByRole("button", { name: "Next" }));
    expect(onInstrumentChange).not.toHaveBeenCalled();
  });

  it("a press on Electric, then Next, is a pick", () => {
    const onInstrumentChange = vi.fn();
    setup({ state: stateAt("instrument"), onInstrumentChange });
    fireEvent.click(screen.getByRole("button", { name: /Electric Guitar/ }));
    fireEvent.click(screen.getByRole("button", { name: "Next" }));
    expect(onInstrumentChange).toHaveBeenCalledWith("electric-guitar", true);
  });

  it("a re-run's untouched Next keeps an earlier choice picked", () => {
    const onInstrumentChange = vi.fn();
    setup({ state: stateAt("instrument"), instrument: "acoustic-guitar", instrumentChosen: true, onInstrumentChange });
    fireEvent.click(screen.getByRole("button", { name: "Next" }));
    expect(onInstrumentChange).toHaveBeenCalledWith("acoustic-guitar", true);
  });

  it("preselects the current guitar on a re-run", () => {
    setup({ state: stateAt("instrument"), instrument: "acoustic-guitar", instrumentChosen: true });
    expect(screen.getByRole("button", { name: /Acoustic Guitar/ })).toHaveAttribute(
      "aria-pressed",
      "true",
    );
    expect(screen.getByRole("button", { name: "Next" })).toBeEnabled();
  });

  it("a re-run keeps a non-guitar choice unless a guitar is picked", () => {
    const onInstrumentChange = vi.fn();
    const { container, dispatch } = setup({
      state: stateAt("instrument"),
      instrument: "drums",
      instrumentChosen: true,
      onInstrumentChange,
    });
    expect(container.querySelector(".instrument-picker-card.selected")).toBeNull();
    expect(screen.getByTestId("instrument-keep-current")).toHaveTextContent("Drums");
    fireEvent.click(screen.getByRole("button", { name: "Next" }));
    expect(onInstrumentChange).not.toHaveBeenCalled();
    expect(dispatch).toHaveBeenCalledWith({ type: "NEXT" });
  });

  it("clicking a card only selects it — it never advances or persists", () => {
    const onInstrumentChange = vi.fn();
    const { dispatch } = setup({
      state: stateAt("instrument"),
      onInstrumentChange,
    });
    fireEvent.click(screen.getByRole("button", { name: /Acoustic Guitar/ }));
    expect(screen.getByRole("button", { name: /Acoustic Guitar/ })).toHaveAttribute(
      "aria-pressed",
      "true",
    );
    expect(screen.getByRole("button", { name: /Electric Guitar/ })).toHaveAttribute(
      "aria-pressed",
      "false",
    );
    expect(dispatch).not.toHaveBeenCalled();
    expect(onInstrumentChange).not.toHaveBeenCalled();
  });

  it("Next persists the selection, then advances", () => {
    const onInstrumentChange = vi.fn();
    const { dispatch } = setup({ state: stateAt("instrument"), onInstrumentChange });
    fireEvent.click(screen.getByRole("button", { name: /Acoustic Guitar/ }));
    fireEvent.click(screen.getByRole("button", { name: "Next" }));
    expect(onInstrumentChange).toHaveBeenCalledTimes(1);
    expect(onInstrumentChange).toHaveBeenCalledWith("acoustic-guitar", true);
    expect(dispatch).toHaveBeenCalledWith({ type: "NEXT" });
  });

  it("Skip advances without persisting anything (the shell falls back to electric)", () => {
    const onInstrumentChange = vi.fn();
    const { dispatch } = setup({ state: stateAt("instrument"), onInstrumentChange });
    fireEvent.click(screen.getByRole("button", { name: /Acoustic Guitar/ }));
    fireEvent.click(screen.getByRole("button", { name: "Skip" }));
    expect(onInstrumentChange).not.toHaveBeenCalled();
    expect(dispatch).toHaveBeenCalledWith({ type: "SKIP_STEP" });
  });

  it("Enter advances with nothing checked, storing the fallback", () => {
    const onInstrumentChange = vi.fn();
    const { dispatch } = setup({ state: stateAt("instrument"), onInstrumentChange });
    fireEvent.keyDown(document, { key: "Enter" });
    expect(onInstrumentChange).toHaveBeenCalledWith("electric-guitar", false);
    expect(dispatch).toHaveBeenCalledWith({ type: "NEXT" });
  });

  it("→ advances with nothing checked, storing the fallback", () => {
    const onInstrumentChange = vi.fn();
    const { dispatch } = setup({ state: stateAt("instrument"), onInstrumentChange });
    fireEvent.keyDown(document, { key: "ArrowRight" });
    expect(onInstrumentChange).toHaveBeenCalledWith("electric-guitar", false);
    expect(dispatch).toHaveBeenCalledWith({ type: "NEXT" });
  });
});

/** ids passed to `set_theme`, in call order. */
function themeCalls(): string[] {
  return mockInvoke.mock.calls
    .filter(([cmd]) => cmd === "set_theme")
    .map(([, args]) => String((args as Record<string, string>).theme));
}

/**
 * The look, on the first screen (fw-wizard, 2026-11-28). "Sound & look" was
 * the sixth screen on a computer and the fifth on a phone; the theme in use
 * is now on W0, named and ringed, and a tap changes it for the whole app.
 */
describe("W0 — the look", () => {
  it("shows six swatches, rings and names the theme in use, and opens on Set me up", () => {
    setup({ themeId: "ember" });
    const swatches = [...document.querySelectorAll<HTMLButtonElement>(".onboarding-look-swatch")];
    expect(swatches.map((b) => b.getAttribute("aria-label"))).toEqual([
      "Ember", "Obsidian", "Aurora", "Velvet", "Ivory", "Mono",
    ]);
    expect(swatches.filter((b) => b.getAttribute("aria-pressed") === "true").map((b) => b.dataset.themeId)).toEqual(["ember"]);
    expect(screen.getByText("Theme: Ember")).toBeInTheDocument();
    // The ringed swatch is what is in use, not this screen's answer: focus
    // stays on the way forward.
    expect(screen.getByRole("button", { name: "Set me up (about two minutes)" })).toHaveFocus();
  });

  it("puts a theme in use that is not one of the six first, so it is always shown", () => {
    setup({ themeId: "lavender" });
    const first = document.querySelector<HTMLButtonElement>(".onboarding-look-swatch")!;
    expect(first.dataset.themeId).toBe("lavender");
    expect(first).toHaveAttribute("aria-pressed", "true");
    expect(document.querySelectorAll(".onboarding-look-swatch")).toHaveLength(7);
  });

  it("a tap persists the theme at once, like the Settings grid, and never navigates", () => {
    const { dispatch } = setup({ themeId: "ember" });
    fireEvent.click(screen.getByRole("button", { name: "Ivory" }));
    expect(themeCalls()).toEqual(["ivory"]);
    // The theme in use again: nothing to write.
    fireEvent.click(screen.getByRole("button", { name: "Ember" }));
    expect(themeCalls()).toEqual(["ivory"]);
    expect(dispatch).not.toHaveBeenCalled();
  });

  it("'More themes in Settings' is hidden until the app wires the detour", () => {
    setup();
    expect(screen.queryByRole("button", { name: /More themes/ })).toBeNull();
    const onOpenThemeSettings = vi.fn();
    setup({ onOpenThemeSettings });
    fireEvent.click(screen.getByRole("button", { name: "More themes in Settings" }));
    expect(onOpenThemeSettings).toHaveBeenCalled();
  });

  it("hiding the wizard for the Settings detour keeps the theme picked", () => {
    const { container, rerender, props } = setup({ themeId: "ember" });
    fireEvent.click(screen.getByRole("button", { name: "Aurora" }));
    act(() => {
      rerender(<OnboardingWizard {...props} hidden />);
    });
    expect(container.querySelector(".onboarding-overlay")).toBeNull();
    expect(themeCalls()).toEqual(["aurora"]);
  });

  it("draws the Yames mark, a Y, in the theme's accent and ink", () => {
    const { container } = setup();
    expect(container.querySelector(".onboarding-logo .onboarding-logo-tile")).not.toBeNull();
    expect(container.querySelector(".onboarding-logo .onboarding-logo-y")).not.toBeNull();
  });
});

describe("W7 — ready", () => {
  const ready = { state: stateAt("ready", ["welcome", "instrument", "ready"]) };

  it("is one line and one button: no recap of the settings, no rows to jump from", () => {
    const { container } = setup({ ...ready, instrument: "bass", instrumentChosen: true, soundType: "wood" });
    expect(screen.getByRole("heading", { name: "You're ready" })).toBeInTheDocument();
    // The desktop starts the Session from here, so "waiting on Today" is not
    // said (w3-setup D); the phone keeps it (OnboardingWizard.phone.test.tsx).
    expect(screen.queryByText("Your first Session is waiting on Today.")).toBeNull();
    expect(container.querySelectorAll(".onboarding-summary-row")).toHaveLength(0);
    for (const gone of ["Bass", "Wood", "Obsidian", "Keyboard", "Not set up", "Always on top"]) {
      expect(screen.queryByText(new RegExp(gone)), gone).toBeNull();
    }
    // The way back to change an answer is Back, as on every step.
    expect(screen.getByRole("button", { name: "Back" })).toBeInTheDocument();
  });

  it("names a Step that comes back by what it does the second time, not by the same title twice", () => {
    const plan = {
      minutes: 10,
      steps: [
        { kind: "metronome", title: "One note a click", minutes: 2, why: { code: "warmUp" } },
        { kind: "exercise", role: "placement", title: "One note a click", minutes: 8, why: { code: "placement" } },
      ],
    } as unknown as NonNullable<OnboardingWizardProps["learning"]>["plan"];
    const { container } = setup({
      ...ready,
      learning: { paths: [], progress: NO_PROGRESS, plan, startPath: () => null },
    });
    const rows = [...container.querySelectorAll(".onboarding-first-session li")].map((li) => [
      li.querySelector(".onboarding-first-session-step")?.textContent,
      li.querySelector(".onboarding-first-session-role")?.textContent,
    ]);
    expect(rows).toEqual([
      ["One note a click", "Warm-up · not graded"],
      ["Find your level", "One note a click"],
    ]);
  });

  // w3-setup D (the panel, 2026-12-11): "Go to my Session" said Session and
  // landed on Today, behind a second Start. On a computer the button now
  // starts the first Session: it closes the wizard and hands the shell
  // `"session"`, which MainWindow turns into Today's own Start.
  it("'Start my Session' closes the wizard and asks for the Session", () => {
    const onFinish = vi.fn();
    const { dispatch, rerender, props } = setup({ ...ready, onFinish });
    expect(screen.queryByRole("button", { name: "Go to my Session" })).toBeNull();
    const start = screen.getByTestId("onboarding-ready-start");
    expect(start).toHaveTextContent("Start my Session");
    fireEvent.click(start);
    expect(dispatch).toHaveBeenCalledWith({ type: "CLOSE" });
    expect(dispatch).toHaveBeenCalledTimes(1);
    // The machine closes the run; the shell hands the outcome over once, with the ask.
    rerender(<OnboardingWizard {...props} onFinish={onFinish} state={{ ...props.state, status: "done", outcome: "completed" }} />);
    expect(onFinish).toHaveBeenCalledTimes(1);
    expect(onFinish).toHaveBeenCalledWith("completed", "session");
  });

  it("a run closed any other way hands over no Session", () => {
    const onFinish = vi.fn();
    const { rerender, props } = setup({ ...ready, onFinish });
    rerender(<OnboardingWizard {...props} onFinish={onFinish} state={{ ...props.state, status: "done", outcome: "skipped" }} />);
    expect(onFinish).toHaveBeenCalledWith("skipped");
  });

  it("says the same 'Start my Session' to a player with Takes behind them", () => {
    const progress = { ...NO_PROGRESS, takes: [{}] } as unknown as typeof NO_PROGRESS;
    setup({ ...ready, learning: { paths: [], progress, plan: null, startPath: () => null } });
    expect(screen.getByRole("button", { name: "Start my Session" })).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "My next Session" })).toBeNull();
  });

  it("hides the tour button until the shell wires one up, and it is Show me around", () => {
    setup(ready);
    expect(screen.queryByRole("button", { name: /Show me around/ })).toBeNull();
    const onRequestTour = vi.fn();
    setup({ ...ready, onRequestTour });
    fireEvent.click(screen.getByRole("button", { name: /Show me around/ }));
    expect(onRequestTour).toHaveBeenCalled();
  });
});

/**
 * The contract O2–O5 build against: a step stages a choice, gates Next, and
 * hands the shell a commit that runs on Next and only on Next.
 */
describe("step commit contract", () => {
  const commitSpy = vi.fn();

  function StagingStep() {
    const { setStepCommit, setNextEnabled } = useWizardEnv();
    const [picked, setPicked] = useState(false);
    useEffect(() => {
      setNextEnabled(picked);
      setStepCommit(picked ? () => commitSpy() : null);
    }, [picked, setNextEnabled, setStepCommit]);
    return (
      <button type="button" onClick={() => setPicked(true)}>
        stage it
      </button>
    );
  }

  const STAGING_STEPS = ONBOARDING_STEPS.map((s) =>
    s.id === "instrument" ? { ...s, Component: StagingStep } : s,
  );
  const staging = { state: stateAt("instrument"), steps: STAGING_STEPS };

  beforeEach(() => commitSpy.mockClear());

  it("gates Next until the step says it is ready", () => {
    const { dispatch } = setup(staging);
    expect(screen.getByRole("button", { name: "Next" })).toBeDisabled();
    fireEvent.click(screen.getByRole("button", { name: "stage it" }));
    expect(screen.getByRole("button", { name: "Next" })).toBeEnabled();
    expect(dispatch).not.toHaveBeenCalled();
  });

  it("runs the commit before advancing", () => {
    const { dispatch } = setup(staging);
    fireEvent.click(screen.getByRole("button", { name: "stage it" }));
    fireEvent.click(screen.getByRole("button", { name: "Next" }));
    expect(commitSpy).toHaveBeenCalledTimes(1);
    expect(dispatch).toHaveBeenCalledWith({ type: "NEXT" });
  });

  it("never runs the commit on Skip or Back", () => {
    const { dispatch } = setup(staging);
    fireEvent.click(screen.getByRole("button", { name: "stage it" }));
    fireEvent.click(screen.getByRole("button", { name: "Skip" }));
    fireEvent.click(screen.getByRole("button", { name: "Back" }));
    expect(commitSpy).not.toHaveBeenCalled();
    expect(dispatch).toHaveBeenCalledWith({ type: "SKIP_STEP" });
    expect(dispatch).toHaveBeenCalledWith({ type: "BACK" });
  });

  it("clears the gate and the commit when the step changes", () => {
    const { rerender, props } = setup(staging);
    expect(screen.getByRole("button", { name: "Next" })).toBeDisabled();
    // W7 registers nothing, so Next must not stay stuck off.
    rerender(
      <OnboardingWizard
        {...props}
        steps={STAGING_STEPS}
        state={stateAt("ready", ["instrument", "ready"])}
      />,
    );
    expect(screen.getByRole("button", { name: "Start my Session" })).toBeEnabled();
    fireEvent.click(screen.getByRole("button", { name: "Start my Session" }));
    expect(commitSpy).not.toHaveBeenCalled();
  });
});

describe("FinishSetupChip", () => {
  it("opens the wizard and dismisses itself", () => {
    const onOpen = vi.fn();
    const onDismiss = vi.fn();
    render(<FinishSetupChip onOpen={onOpen} onDismiss={onDismiss} />);
    fireEvent.click(screen.getByRole("button", { name: /Finish setup/ }));
    expect(onOpen).toHaveBeenCalled();
    fireEvent.click(screen.getByRole("button", { name: "Dismiss" }));
    expect(onDismiss).toHaveBeenCalled();
  });
});
