/**
 * W5 — Audio input (ONBOARDING_PLAN §3 W5, decision 3).
 *
 * Pick the input, then prove it works. The step deliberately owns no audio of
 * its own: it drives the app's single `useEvaluation` through the wizard env
 * (`env.evaluation`), exactly as W3 drives the single `useMidi` — so the device
 * chosen here is the one Settings, the coach card, W6's take and W7's summary
 * row all see, and only one stream is ever open.
 *
 * The gate is the honest part. "Next" stays off until the meter has actually
 * seen signal above the noise floor for a full second, because the whole point
 * of W6 is that it cannot be faked: an input that has never made a number move
 * has no business being called "set up". "Skip, I'll set this up later" is
 * always there, in the footer — the metronome works without any of this.
 * The setup itself is `InputSetupBody`, shared with the header's input sheet.
 */
import { useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import { useWizardEnv } from "../WizardContext";
import { InputSetupBody } from "../InputSetupBody";
import type { WizardStepProps } from "./types";

export { SIGNAL_HOLD_MS, NOTHING_HEARD_MS, deviceForMode, type InputMode } from "../InputSetupBody";

/**
 * W5 opens on a question (owner, 2026-11-18: "some folks may not wanna opt in
 * input detection"): "Should Yames listen to your playing and grade it?", with
 * two equal answers. Yes sets the input up, as below; No skips all of it,
 * opens no stream and asks for no microphone, and Sessions play ungraded.
 * Choosing is selection only; Next commits the answer.
 */
export function AudioInputStep(props: WizardStepProps) {
  const { t } = useTranslation();
  const { learning, setMachineContext, setStepCommit, setNextEnabled, setFooter, evaluation, instrument, instrumentChosen } =
    useWizardEnv();
  const kept = learning.grading;
  // A re-run starts on the answer that is live today; "ask" has none yet.
  const [answer, setAnswer] = useState<"yes" | "no" | null>(
    kept === "on" ? "yes" : kept === "off" ? "no" : null,
  );
  const [proven, setProven] = useState(false);
  const setGrading = learning.setGrading;

  useEffect(() => {
    if (answer === "no") {
      setNextEnabled(true);
      setStepCommit(() => {
        setGrading?.("off");
        setMachineContext({ inputConfigured: false });
      });
    } else if (answer === "yes") {
      setNextEnabled(proven);
      setStepCommit(
        proven
          ? () => {
              setGrading?.("on");
              setMachineContext({ inputConfigured: true });
            }
          : null,
      );
    } else {
      setNextEnabled(false);
      setStepCommit(null);
    }
  }, [answer, proven, setGrading, setMachineContext, setNextEnabled, setStepCommit]);

  // "Skip, I'll set this up later" sits in the footer beside the Next it
  // explains, while the answer is Yes (w3-setup D: it was a row of its own
  // in the body, which made the step scroll at 1440x900).
  const skipLabel = t("onboarding.audioInput.skip");
  useEffect(() => {
    setFooter(answer === "yes" ? { skip: { label: skipLabel, testId: "audio-input-skip" } } : null);
  }, [answer, skipLabel, setFooter]);

  return (
    <div className="onboarding-step">
      <h2 className="onboarding-step-title" id="onboarding-title">
        {t("onboarding.audioInput.ask.title")}
      </h2>
      <p className="onboarding-step-subtitle">{t("onboarding.audioInput.ask.subtitle")}</p>
      {/* Once answered, the two answers show their names only, the chosen one
          with the instrument card's check (w3-setup D): the descriptions were
          read to choose, and the input's setup needs the room. */}
      <div
        className={`onboarding-input-modes onboarding-grading-choice${answer ? " answered" : ""}`}
        role="radiogroup"
        aria-labelledby="onboarding-title"
      >
        <button
          type="button"
          role="radio"
          className={`onboarding-input-mode${answer === "yes" ? " selected" : ""}`}
          aria-checked={answer === "yes"}
          onClick={() => setAnswer("yes")}
          data-testid="audio-input-grade-yes"
        >
          {answer && <AnswerCheck />}
          <b>{t("onboarding.audioInput.ask.yes")}</b>
          {!answer && <span>{t("onboarding.audioInput.ask.yesDesc")}</span>}
        </button>
        <button
          type="button"
          role="radio"
          className={`onboarding-input-mode${answer === "no" ? " selected" : ""}`}
          aria-checked={answer === "no"}
          onClick={() => {
            setAnswer("no");
            setProven(false);
          }}
          data-testid="audio-input-grade-no"
        >
          {answer && <AnswerCheck />}
          <b>{t("onboarding.audioInput.ask.no")}</b>
          {!answer && <span>{t("onboarding.audioInput.ask.noDesc")}</span>}
        </button>
      </div>
      {answer === "no" && (
        <p className="onboarding-input-note" role="status" data-testid="audio-input-grade-no-note">
          {t("onboarding.audioInput.ask.noNote")}
        </p>
      )}
      {answer === "yes" && (
        <InputSetupBody
          evaluation={evaluation}
          instrument={instrument}
          instrumentChosen={instrumentChosen}
          isActive={props.isActive}
          onProven={setProven}
          compact
        />
      )}
    </div>
  );
}

/** The chosen answer's check (instrument-picker.css's badge, drawn the same way). */
function AnswerCheck() {
  return (
    <span className="onboarding-input-mode-check" aria-hidden="true">
      <svg viewBox="0 0 16 16" width="12" height="12" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
        <path d="M3.5 8.5l3 3 6-7" />
      </svg>
    </span>
  );
}

