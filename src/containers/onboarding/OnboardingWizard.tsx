/**
 * The wizard shell (O1) — full-window overlay, one step at a time.
 *
 * The shell owns chrome and keyboard only: progress dots, the Back/Skip/Next
 * footer, the focus trap, ←/→ navigation and Esc semantics (Esc goes back a
 * step; on W0 it closes a wizard the player opened again, and does nothing on
 * a first run, acceptance P1-6). Which steps
 * exist and what they render is the registry's business
 * (`steps/index.ts` + `steps/types.ts`), so O2–O5 never edit this file.
 */
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import type { UseMidiReturn } from "../../hooks/useMidi";
import type { BeatEvent } from "../../types";
import {
  isWizardOpen,
  type OnboardingContext,
  type OnboardingEvent,
  type OnboardingState,
  type StepId,
} from "./onboardingMachine";
import { ONBOARDING_STEPS } from "./steps";
import type { WizardStepDef } from "./steps/types";
import {
  WizardEnvProvider,
  type WizardCoachEnv,
  type WizardEnv,
  type WizardEvaluationEnv,
  type WizardFooterLook,
  type WizardLearningEnv,
} from "./WizardContext";
import { NO_PROGRESS } from "../../session/progress";
import "../../styles/onboarding.css";
import "../../styles/phone-learning.css";
import { IS_MOBILE } from "../../platform";

const FOCUSABLE =
  'button:not([disabled]), [href], input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])';
/**
 * A control a step may open on: anything focusable, and a disclosure's
 * summary (W3's "All keys", W4's "What changes with a model?"), which takes
 * focus but matches none of the above.
 */
const STEP_CONTROL = `${FOCUSABLE}, details > summary`;
/** A step's option that is the one chosen. */
const SELECTED = '[aria-pressed="true"], [aria-checked="true"], [aria-selected="true"], input:checked';

/**
 * Stand-in for the app's MIDI hook when the wizard is rendered outside
 * MainWindow (tests, storybook-style harnesses): no devices, no bindings, and
 * every command a no-op, so W3 renders its "nothing plugged in" path.
 */
const NO_MIDI: UseMidiReturn = {
  devices: [],
  bindings: [],
  connectedDevice: null,
  lastActivity: null,
  learnMode: null,
  pendingConflict: null,
  connect: async () => {},
  disconnect: async () => {},
  refreshDevices: async () => {},
  startLearn: () => {},
  cancelLearn: () => {},
  removeBinding: async () => {},
  acceptConflict: async () => {},
  rejectConflict: () => {},
};

const NO_GAMEPAD_BINDINGS: Record<string, string> = {};

/**
 * Stand-in for the app's coach hook (same role as `NO_MIDI`): no RAM answer,
 * nothing downloaded, and both hand-offs inert. W4 then renders its honest
 * "this build can't run a model" path rather than crashing outside MainWindow.
 */
const NO_COACH: WizardCoachEnv = {
  systemMemoryMb: null,
  modelStatus: null,
  downloading: false,
  downloadFraction: null,
  startDownload: () => {},
  setBrainTier: () => {},
};

/**
 * Stand-in for the app's evaluation hook (same role as `NO_MIDI`/`NO_COACH`):
 * no devices, nothing listening, no feedback. W5 then renders its "no input
 * found" path and W6 can only report that it heard nothing — which is exactly
 * what is true when the wizard runs outside MainWindow.
 */
const NO_EVALUATION: WizardEvaluationEnv = {
  devices: [],
  selectedDevice: undefined,
  selectDevice: () => {},
  selectedChannel: 0,
  selectChannel: () => {},
  listening: false,
  setListening: () => {},
  spectrum: null,
  lastFeedback: null,
  avgDeviation: 0,
};

/**
 * Stand-in for the learning side outside MainWindow: no Paths loaded, so
 * "Where do you start?" says it is loading and W7 has no first Session to show.
 */
const NO_LEARNING: WizardLearningEnv = {
  paths: [],
  progress: NO_PROGRESS,
  plan: null,
  startPath: () => null,
};

export type OnboardingWizardProps = {
  state: OnboardingState;
  dispatch: (event: OnboardingEvent) => void;
  /** Overridable for tests; defaults to the registry. */
  steps?: WizardStepDef[];

  appVersion: string;
  instrument: string;
  instrumentChosen: boolean;
  /** The launch could not read the stored instrument (inst1c, M-1). */
  instrumentUnread?: boolean;
  onInstrumentChange: (id: string, picked: boolean) => void;
  soundType: string;
  themeId: string;
  coachTier: string;
  inputDeviceName?: string | null;
  hasFootswitch?: boolean;
  alwaysOnTop: boolean;
  onAlwaysOnTopChange: (value: boolean) => void;
  /** The app's MIDI hook (W3). Defaults to a device-less stand-in. */
  midi?: UseMidiReturn;
  /** MainWindow's `footBindings` — gamepad/footswitch bindings by action (W3). */
  gamepadBindings?: Record<string, string>;
  /**
   * The app's coach hook (W4): RAM, what is downloaded, and the download
   * hand-off. Defaults to an inert stand-in outside MainWindow.
   */
  coach?: WizardCoachEnv;
  /**
   * The app's evaluation hook (W5/W6): devices, the live spectrum, beat
   * feedback and the shared stream's on/off. Defaults to an inert stand-in
   * outside MainWindow.
   */
  evaluation?: WizardEvaluationEnv;
  /**
   * The learning side ("Where do you start?", W7's first Session): the app's
   * `useSessionRun`, narrowed. Defaults to an empty stand-in outside MainWindow.
   */
  learning?: WizardLearningEnv;

  /** 80 BPM / volume 0.35 preview click, implemented in MainWindow. */
  startSoftClick: () => void;
  /** Stops it and restores the user's previous BPM + volume. */
  stopSoftClick: () => void;
  softClickPlaying: boolean;
  /** Engine beat, for the W0 logo pulse. */
  currentBeat?: BeatEvent | null;

  /**
   * Called once when the wizard closes, with how it ended, and `"session"`
   * when the player pressed W7's "Start my Session" (desktop): the app then
   * starts the first Session instead of stopping on Today.
   */
  onFinish: (outcome: "completed" | "skipped" | "closed", then?: "session") => void;
  /** Wired by O6; the W7 tour button stays hidden until then. */
  onRequestTour?: () => void;
  /** W2's "More themes in Settings" (O2); the link stays hidden until wired. */
  onOpenThemeSettings?: () => void;
  /**
   * Take the overlay off screen without ending the run — the machine keeps its
   * step, so putting it back resumes exactly where the user was. Used by the
   * W2 → Settings → Appearance detour; a step unmounts while hidden, so a step
   * that previews app state must already have committed or rolled it back.
   */
  hidden?: boolean;
  /** `viewTransitions !== "off"` — reduced motion is honoured on top of this. */
  animate?: boolean;
};

export function OnboardingWizard({
  state,
  dispatch,
  steps = ONBOARDING_STEPS,
  appVersion,
  instrument,
  instrumentChosen,
  instrumentUnread = false,
  onInstrumentChange,
  soundType,
  themeId,
  coachTier,
  inputDeviceName,
  hasFootswitch = false,
  alwaysOnTop,
  onAlwaysOnTopChange,
  midi = NO_MIDI,
  gamepadBindings = NO_GAMEPAD_BINDINGS,
  coach = NO_COACH,
  evaluation = NO_EVALUATION,
  learning = NO_LEARNING,
  startSoftClick,
  stopSoftClick,
  softClickPlaying,
  currentBeat,
  onFinish,
  onRequestTour,
  onOpenThemeSettings,
  hidden = false,
  animate = true,
}: OnboardingWizardProps) {
  const { t } = useTranslation();
  const open = isWizardOpen(state) && !hidden;
  const cardRef = useRef<HTMLDivElement>(null);
  const restoreFocusRef = useRef<HTMLElement | null>(null);
  const finishedRef = useRef(false);

  const current = state.stepId;
  const def = useMemo(
    () => steps.find((s) => s.id === current) ?? null,
    [steps, current],
  );

  // Steps that count for the progress dots: enabled, minus W0.
  const dotted = useMemo(
    () =>
      steps.filter(
        (s) =>
          !s.hideInProgress &&
          (s.isEnabled ? s.isEnabled(state.context) : true),
      ),
    [steps, state.context],
  );
  // A step with no dot of its own ("Choose a Path", a detour from "Where do
  // you start?") shows the dot of the step it was entered from.
  const dotIndex = (() => {
    const at = steps.findIndex((s) => s.id === current);
    for (let i = at; i >= 0; i--) {
      const d = dotted.findIndex((s) => s.id === steps[i].id);
      if (d >= 0) return d;
    }
    return -1;
  })();
  const ownDot = dotted.some((s) => s.id === current);
  // Every step a JUMP can actually reach on this run (W7 summary rows).
  const availableSteps = useMemo(
    () =>
      steps
        .filter((s) => (s.isEnabled ? s.isEnabled(state.context) : true))
        .map((s) => s.id),
    [steps, state.context],
  );
  const isWelcome = state.status === "welcome";
  const rerun = !!state.context.rerun;
  // Back on the first step returns to W0 (never a dead end), so it is never
  // disabled — the ← key does the same thing.
  const isLastStep = ownDot && dotIndex === dotted.length - 1;

  // --- Selection is not navigation -----------------------------------------
  // House rule (owner, 2026-09-02): choosing something inside a step only
  // selects it. Advancing is always the user's separate, deliberate act via
  // Next (or Enter). A step stages its choice, tells the shell whether Next
  // is allowed yet, and hands over a commit callback the shell runs *before*
  // it advances — so a misclick costs nothing and Skip never persists.
  const commitRef = useRef<(() => void) | null>(null);
  const [nextEnabled, setNextEnabled] = useState(true);
  // The footer's look for this step (w3-setup D): what the right-hand slot is
  // and what, if anything, sits beside it. Null is the shell's default.
  const [footerLook, setFooterLook] = useState<WizardFooterLook | null>(null);
  // Reset all three when the visible step changes. Done during render (not in
  // an effect) because child effects run before the parent's would, and an
  // effect here would wipe the registration the new step just made.
  const stepRef = useRef(current);
  if (stepRef.current !== current) {
    stepRef.current = current;
    commitRef.current = null;
    if (!nextEnabled) setNextEnabled(true);
    if (footerLook !== null) setFooterLook(null);
  }
  const setFooter = useCallback((look: WizardFooterLook | null) => {
    setFooterLook(look);
  }, []);
  // The right-hand slot reads Skip (tonal) where a step asked for it; Enter
  // and → then skip too, so the key and the button never disagree.
  const rightIsSkip = footerLook?.right === "skip";
  const setStepCommit = useCallback((fn: (() => void) | null) => {
    commitRef.current = fn;
  }, []);

  // --- Navigation helpers passed to steps ---------------------------------
  const onNext = useCallback(() => {
    // Persist the step's result first, then move.
    commitRef.current?.();
    dispatch({ type: "NEXT" });
  }, [dispatch]);
  const onBack = useCallback(() => dispatch({ type: "BACK" }), [dispatch]);
  const onSkip = useCallback(() => dispatch({ type: "SKIP_STEP" }), [dispatch]);
  const skipAll = useCallback(() => dispatch({ type: "SKIP_ALL" }), [dispatch]);
  const startSetup = useCallback(
    () => dispatch({ type: "START_SETUP" }),
    [dispatch],
  );
  // What W7 asked for on the way out ("Start my Session"), read once by the
  // outcome hand-off below.
  const finishThenRef = useRef<"session" | undefined>(undefined);
  const finish = useCallback(
    (then?: "session") => {
      finishThenRef.current = then;
      dispatch({ type: "CLOSE" });
    },
    [dispatch],
  );
  const jumpTo = useCallback(
    (stepId: StepId) => dispatch({ type: "JUMP", stepId }),
    [dispatch],
  );
  const setMachineContext = useCallback(
    (patch: Partial<OnboardingContext>) => dispatch({ type: "SET_CONTEXT", patch }),
    [dispatch],
  );

  // --- Outcome hand-off ----------------------------------------------------
  // One call per run: the shell tells MainWindow how the wizard ended so it
  // can restore audio, apply defaults and land on the metronome.
  useEffect(() => {
    if (state.status !== "done") {
      finishedRef.current = false;
      return;
    }
    if (finishedRef.current) return;
    finishedRef.current = true;
    const then = finishThenRef.current;
    finishThenRef.current = undefined;
    if (then) onFinish(state.outcome ?? "closed", then);
    else onFinish(state.outcome ?? "closed");
  }, [state.status, state.outcome, onFinish]);

  // --- Focus: trap inside the card, restore on close -----------------------
  useEffect(() => {
    if (!open) return;
    restoreFocusRef.current = document.activeElement as HTMLElement | null;
    return () => {
      restoreFocusRef.current?.focus?.();
    };
  }, [open]);

  // wiz1: how the player last moved through the wizard, pointer or keyboard.
  // Chromium draws the keyboard ring on a control focused by script unless the
  // last input was a pointer press *on the element that had focus*; a click on
  // Next that unmounts its step does not count, so it has to be tracked here.
  // A touch screen starts as "pointer": the first screen a phone shows must
  // not open with a ring round its button (2026-11-28, the owner's shots).
  const lastInputRef = useRef<"pointer" | "keyboard">(
    typeof window !== "undefined" && window.matchMedia?.("(pointer: coarse)").matches ? "pointer" : "keyboard",
  );
  useEffect(() => {
    if (!open) return;
    const onPointer = () => {
      lastInputRef.current = "pointer";
    };
    const onKey = () => {
      lastInputRef.current = "keyboard";
    };
    document.addEventListener("pointerdown", onPointer, true);
    document.addEventListener("keydown", onKey, true);
    return () => {
      document.removeEventListener("pointerdown", onPointer, true);
      document.removeEventListener("keydown", onKey, true);
    };
  }, [open]);

  useEffect(() => {
    if (!open) return;
    // Focus the step that just became visible: its chosen option when it has
    // one, else its first control. On the first was a ring on "Click" while
    // "Drum" was the one selected, which read as two choices (acceptance 5,
    // P2-6).
    const card = cardRef.current;
    if (!card) return;
    // W0's pressed swatch is the theme in use, not an answer to this screen:
    // the welcome screen opens on "Set me up", its first control.
    const chosen = isWelcome
      ? undefined
      : [...card.querySelectorAll<HTMLElement>(SELECTED)].find((el) => el.matches(FOCUSABLE));
    // Finding 8: with nothing chosen, the option marked as current (what is in
    // effect, W2) before the first control, so a keyboard or screen-reader
    // player lands on what is in use. After a pointer press the rule below
    // still focuses the card itself.
    const current = chosen ? null : card.querySelector<HTMLElement>(".current[aria-pressed]");
    // The first control is the step's own, never the footer's Back (the
    // mocks' panel, 2026-12-10: W3 and W4 opened with a ring on Back, as
    // their bodies hold no button until a device or the machine's answer
    // turns up). A step with nothing to press in its body opens on the card.
    const body = card.querySelector<HTMLElement>(".onboarding-body") ?? card;
    const first = chosen ?? current ?? body.querySelector<HTMLElement>(STEP_CONTROL);
    // wiz1: with nothing chosen and an option card first (W1 on a first run),
    // a ring on that card after a mouse click reads as "this one is selected".
    // Then the card itself takes focus (tabIndex -1, no ring), and Tab still
    // goes to the first option. A keyboard player keeps the ring on it.
    // After a tap or a click, the step's controls take no focus at all, not
    // only its option cards: a script focus there draws the keyboard ring
    // (a double ring round "Go to Today" and "Back" on a phone, 2026-11-28).
    // Focus rings are for the keyboard; Tab from the card reaches the first
    // control, which then draws its own.
    if (lastInputRef.current === "pointer") {
      card.focus({ preventScroll: true });
      return;
    }
    (first ?? card).focus({ preventScroll: true });
    if (chosen || isWelcome) return;
    // W4's choices arrive after the machine has answered (capabilities are
    // asked for on mount): until then its body holds only the summary. When
    // a chosen option turns up and focus is still where this put it, it
    // moves there, as it would have had the option been there at once.
    // Only while the player has not acted: the first key or pointer press
    // after this ends the follow. Enter on a <summary> leaves focus where it
    // was, so "focus is still here" alone let a late answer (Coach cards
    // after the disclosure was opened, a pedal connecting on Hands-free)
    // pull focus from under the player.
    const placed = document.activeElement;
    const stop = () => {
      observer.disconnect();
      document.removeEventListener("keydown", stop, true);
      document.removeEventListener("pointerdown", stop, true);
    };
    const observer = new MutationObserver(() => {
      const late = [...body.querySelectorAll<HTMLElement>(SELECTED)].find((el) => el.matches(FOCUSABLE));
      if (!late) return;
      stop();
      if (document.activeElement === placed && lastInputRef.current === "keyboard") {
        late.focus({ preventScroll: true });
      }
    });
    observer.observe(body, { subtree: true, childList: true, attributes: true, attributeFilter: ["aria-pressed", "disabled"] });
    document.addEventListener("keydown", stop, true);
    document.addEventListener("pointerdown", stop, true);
    return stop;
  }, [open, current]);

  // --- Keyboard ------------------------------------------------------------
  // Capture phase on `document`: the wizard both handles its own keys and
  // stops app hotkeys (Space = play, etc.) from firing behind the overlay.
  useEffect(() => {
    if (!open) return;
    const handler = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      const tag = target?.tagName;
      const typing = tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT";

      if (e.key === "Tab") {
        const card = cardRef.current;
        if (!card) return;
        const items = Array.from(card.querySelectorAll<HTMLElement>(FOCUSABLE));
        if (items.length === 0) {
          e.preventDefault();
          return;
        }
        const first = items[0];
        const last = items[items.length - 1];
        const active = document.activeElement as HTMLElement | null;
        // The dialog itself holds focus after a tap or click: Tab and
        // Shift+Tab go to its first and last controls, never out of it.
        if (!card.contains(active) || active === card) {
          e.preventDefault();
          (e.shiftKey ? last : first).focus();
          return;
        }
        if (!e.shiftKey && active === last) {
          e.preventDefault();
          first.focus();
        } else if (e.shiftKey && active === first) {
          e.preventDefault();
          last.focus();
        }
        return;
      }

      if (typing) return;

      if (e.key === "Escape") {
        e.preventDefault();
        e.stopPropagation();
        // Esc goes back, never forward (acceptance P1-6): it used to skip the
        // step, so pressing it to get out walked deeper in. On W0 it closes a
        // run the player opened ("Run setup again"), back where they were; a
        // first run has nowhere to go back to, so there it does nothing.
        if (!isWelcome) onBack();
        else if (rerun) finish();
        return;
      }
      if (e.key === "ArrowRight") {
        e.preventDefault();
        e.stopPropagation();
        if (isWelcome) return;
        if (rightIsSkip) onSkip();
        else if (nextEnabled) onNext();
        return;
      }
      if (e.key === "ArrowLeft") {
        e.preventDefault();
        e.stopPropagation();
        if (!isWelcome) onBack();
        return;
      }
      // Enter is the footer's default action: it advances, exactly like the
      // Next button. Space still activates whatever has focus, so a card is
      // selected with Space or a click and never by pressing Enter over it.
      // Enter on a footer button (Back / Skip) keeps that button's meaning.
      if (e.key === "Enter" && !isWelcome) {
        const onFooterButton = !!target?.closest?.(".onboarding-footer button");
        if (!onFooterButton) {
          e.preventDefault();
          e.stopPropagation();
          if (rightIsSkip) onSkip();
          else if (nextEnabled) onNext();
          return;
        }
        return;
      }
      // Everything else stays inside the overlay: no app hotkeys behind it.
      if (e.key === " " || e.key === "Enter") return;
      e.stopPropagation();
    };
    document.addEventListener("keydown", handler, true);
    return () => document.removeEventListener("keydown", handler, true);
  }, [open, isWelcome, rerun, nextEnabled, rightIsSkip, finish, onNext, onBack, onSkip]);

  // --- The body's fade (w3-setup D) ------------------------------------------
  // On a computer the card is a fixed height and the footer never moves, so
  // a step taller than its slot scrolls inside the body. While there is more
  // below, the body's foot fades (`.overflows`), which says so.
  const bodyRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!open) return;
    const body = bodyRef.current;
    if (!body) return;
    const update = () => {
      const more = body.scrollTop + body.clientHeight < body.scrollHeight - 1;
      body.classList.toggle("overflows", more);
    };
    update();
    body.addEventListener("scroll", update, { passive: true });
    const RO = typeof ResizeObserver === "undefined" ? null : ResizeObserver;
    const observer = RO ? new RO(update) : null;
    observer?.observe(body);
    if (body.firstElementChild) observer?.observe(body.firstElementChild);
    return () => {
      body.removeEventListener("scroll", update);
      observer?.disconnect();
    };
  }, [open, current]);

  // --- Step environment ----------------------------------------------------
  // Count main beats only (subdivision 0) so the W0 mark pulses in tempo
  // rather than on every sixteenth.
  const [beatTick, setBeatTick] = useState(0);
  useEffect(() => {
    if (currentBeat && currentBeat.subdivision === 0) setBeatTick((n) => n + 1);
  }, [currentBeat]);
  const env: WizardEnv = useMemo(
    () => ({
      appVersion,
      instrument,
      instrumentChosen,
      instrumentUnread,
      setInstrument: onInstrumentChange,
      soundType,
      themeId,
      coachTier,
      inputDeviceName,
      hasFootswitch,
      alwaysOnTop,
      setAlwaysOnTop: onAlwaysOnTopChange,
      midi,
      gamepadBindings,
      coach,
      evaluation,
      learning,
      startSoftClick,
      stopSoftClick,
      softClickPlaying,
      beatTick,
      machineContext: state.context,
      availableSteps,
      setStepCommit,
      setNextEnabled,
      setFooter,
      jumpTo,
      skipAll,
      startSetup,
      finish,
      onRequestTour,
      openThemeSettings: onOpenThemeSettings,
      setMachineContext,
    }),
    [
      appVersion,
      instrument,
      instrumentChosen,
      instrumentUnread,
      onInstrumentChange,
      soundType,
      themeId,
      coachTier,
      inputDeviceName,
      hasFootswitch,
      alwaysOnTop,
      onAlwaysOnTopChange,
      midi,
      gamepadBindings,
      coach,
      evaluation,
      learning,
      startSoftClick,
      stopSoftClick,
      softClickPlaying,
      beatTick,
      state.context,
      availableSteps,
      setStepCommit,
      setNextEnabled,
      setFooter,
      jumpTo,
      skipAll,
      startSetup,
      finish,
      onRequestTour,
      onOpenThemeSettings,
      setMachineContext,
    ],
  );

  if (!open || !def) return null;
  const StepComponent = def.Component;
  // The extra Skip beside the right-hand slot: the step's own, none, or the
  // shell's default (none on "Where do you start?" and on the input step
  // until it asks for one; none when the slot itself is Skip).
  const defaultSkip = current !== "audio-input" && !current?.startsWith("start");
  const skipButton: { label: string; testId?: string } | null = rightIsSkip
    ? null
    : footerLook?.skip === undefined
      ? defaultSkip
        ? { label: t("onboarding.skip") }
        : null
      : footerLook.skip;

  return (
    <WizardEnvProvider value={env}>
    <div
      className={`onboarding-overlay${animate ? "" : " no-motion"}`}
      // The phone build (M7): phone-learning.css gives the wizard's controls
      // a thumb's height. Build-time constant; never on a desktop.
      data-mobile={IS_MOBILE ? "" : undefined}
      data-testid="onboarding-overlay"
    >
      <div
        ref={cardRef}
        className="onboarding-card"
        role="dialog"
        aria-modal="true"
        aria-labelledby="onboarding-title"
        data-step={current ?? undefined}
        tabIndex={-1}
      >
        {!isWelcome && dotted.length > 1 && (
          <div
            className="onboarding-progress"
            role="group"
            aria-label={t("onboarding.progress", {
              current: dotIndex + 1,
              total: dotted.length,
            })}
          >
            {dotted.map((s, i) => (
              <span
                key={s.id}
                className={`onboarding-dot${i === dotIndex ? " active" : ""}${
                  i < dotIndex ? " done" : ""
                }`}
                aria-hidden="true"
              />
            ))}
          </div>
        )}

        <div className="onboarding-body" ref={bodyRef}>
          <StepComponent
            onNext={onNext}
            onBack={onBack}
            onSkip={onSkip}
            isActive
          />
        </div>

        {/* The brain download W4 started, as a thin line above the footer.
            It lives in the shell rather than in the step so it survives the
            move to W5, W6 and W7 — the wizard never waits for it, and the
            same bytes are the ones the coach card and Settings are watching.
            Purely informational: no cancel, no gate on Next. */}
        {!isWelcome && coach.downloading && (
          <div
            className="onboarding-download"
            role="progressbar"
            aria-valuemin={0}
            aria-valuemax={100}
            aria-valuenow={Math.round((coach.downloadFraction ?? 0) * 100)}
            aria-label={t("onboarding.coach.downloading")}
            data-testid="onboarding-download-bar"
          >
            <div
              className="onboarding-download-fill"
              style={{ width: `${Math.round((coach.downloadFraction ?? 0) * 100)}%` }}
            />
          </div>
        )}

        {!isWelcome && (
          <div className="onboarding-footer">
            <button
              type="button"
              className="onboarding-btn onboarding-btn-ghost"
              onClick={onBack}
            >
              {t("onboarding.back")}
            </button>
            {/* The last step (W7) carries its own primary action, so the
                footer only offers Back there. */}
            {!isLastStep && (
              <>
                {/* "Where do you start?" (its three screens) needs no Skip:
                    with no answer, Next starts where most players do, and a
                    Skip beside it read as a different, unexplained outcome
                    (review panel, 2026-11-28). "How will I hear you?" puts
                    its own "Skip, I'll set this up later" here, through
                    `setFooter`, once the player said yes (w3-setup D: it
                    used to sit in the step's body). */}
                {skipButton && (
                  <button
                    type="button"
                    className="onboarding-btn onboarding-btn-ghost onboarding-skip"
                    onClick={onSkip}
                    data-testid={skipButton.testId}
                  >
                    {skipButton.label}
                  </button>
                )}
                {/* The right-hand slot: one box (min-width) whether it reads
                    Next or Skip, so nothing moves when a step swaps them. */}
                {rightIsSkip ? (
                  <button
                    type="button"
                    className="onboarding-btn onboarding-btn-ghost onboarding-footer-slot"
                    onClick={onSkip}
                    data-testid="onboarding-footer-right"
                  >
                    {t("onboarding.skip")}
                  </button>
                ) : (
                  <button
                    type="button"
                    className="onboarding-btn onboarding-btn-primary onboarding-footer-slot"
                    onClick={onNext}
                    disabled={!nextEnabled}
                    data-testid="onboarding-footer-right"
                  >
                    {t("onboarding.next")}
                  </button>
                )}
              </>
            )}
          </div>
        )}
      </div>
    </div>
    </WizardEnvProvider>
  );
}
