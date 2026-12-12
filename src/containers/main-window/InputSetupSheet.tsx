/**
 * The header's input sheet (w3-setup F1, 2026-12-11; mocks
 * fw-shots/w3-setup/mocks/f-input-*.png, NOTES-EF.md F1).
 *
 * The header's "Input off" chip (Today, Paths, Progress) used to open Settings
 * scrolled to Devices, in a page some 6,500 px tall. It opens this instead: a
 * short sheet with the wizard's own input setup (`InputSetupBody`): how the
 * guitar reaches the computer, the device, the level meter and the gate. A
 * centred dialog on a computer, a bottom sheet on a phone.
 *
 * What it changes: only the device and channel, which `selectDevice` and
 * `selectChannel` save the moment they are picked, as Settings and the wizard
 * do. Done only closes. It does not turn grading on (a player who said No in
 * the wizard is told, in the existing line, that Sessions play ungraded).
 *
 * The stream: the meter needs it, so the sheet turns it on when it opens, and
 * when it closes hands back whatever was there before. It never forces it off,
 * since the Metronome's Listen may have had it on.
 */
import { useEffect, useRef } from "react";
import { useTranslation } from "react-i18next";
import { InputSetupBody } from "../onboarding/InputSetupBody";
import type { WizardEvaluationEnv } from "../onboarding/WizardContext";
import type { GradingChoice } from "../../session/grading";
import { IS_MOBILE } from "../../platform";
import "../../styles/onboarding.css";
import "../../styles/input-sheet.css";

export type InputSetupSheetProps = {
  open: boolean;
  onClose: () => void;
  /** MainWindow's evaluation hook, narrowed as for the wizard (`wizardEvaluation`). */
  evaluation: WizardEvaluationEnv;
  instrument: string;
  instrumentChosen: boolean;
  /** Whether Sessions grade the player; "off" adds the existing ungraded line. */
  grading?: GradingChoice;
  /** Settings › Devices, for everything else (output, Recalibrate, the full test). */
  onOpenAudioSettings: () => void;
};

export function InputSetupSheet(props: InputSetupSheetProps) {
  if (!props.open) return null;
  return <OpenSheet {...props} />;
}

function OpenSheet({
  onClose,
  evaluation,
  instrument,
  instrumentChosen,
  grading,
  onOpenAudioSettings,
}: InputSetupSheetProps) {
  const { t } = useTranslation();
  const dialogRef = useRef<HTMLDivElement>(null);

  // The evaluation object is rebuilt on every spectrum event; its callback
  // is read through a ref so the effect below runs once per opening.
  const setListeningRef = useRef(evaluation.setListening);
  setListeningRef.current = evaluation.setListening;
  const wasListening = useRef(evaluation.listening);
  useEffect(() => {
    const before = wasListening.current;
    void setListeningRef.current(true);
    return () => {
      // Hand back what was there: off if it was off, untouched if it was on.
      if (!before) void setListeningRef.current(false);
    };
  }, []);

  // Escape closes, as Done does, and goes no further (no app hotkey behind it).
  const onCloseRef = useRef(onClose);
  onCloseRef.current = onClose;
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== "Escape") return;
      e.preventDefault();
      e.stopPropagation();
      onCloseRef.current();
    };
    document.addEventListener("keydown", onKey, true);
    return () => document.removeEventListener("keydown", onKey, true);
  }, []);

  // Focus moves into the sheet, and back to where it was (the chip) on close.
  useEffect(() => {
    const restore = document.activeElement as HTMLElement | null;
    dialogRef.current?.focus({ preventScroll: true });
    return () => restore?.focus?.({ preventScroll: true });
  }, []);

  const openSettings = () => {
    onClose();
    onOpenAudioSettings();
  };

  return (
    <div
      className="input-sheet-scrim"
      data-mobile={IS_MOBILE ? "" : undefined}
      data-testid="input-sheet-scrim"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        ref={dialogRef}
        className={`input-sheet${IS_MOBILE ? " bottom" : ""}`}
        role="dialog"
        aria-modal="true"
        aria-labelledby="input-sheet-title"
        tabIndex={-1}
        data-testid="input-sheet"
      >
        {IS_MOBILE && <span className="input-sheet-grab" aria-hidden="true" />}
        <div className="input-sheet-body">
          <div className="input-sheet-head">
            <h2 className="input-sheet-title" id="input-sheet-title">
              {t("onboarding.audioInput.title")}
            </h2>
            <button
              type="button"
              className="input-sheet-close"
              aria-label={t("sheet.close")}
              onClick={onClose}
              data-testid="input-sheet-close"
            >
              <svg viewBox="0 0 16 16" width="14" height="14" aria-hidden="true">
                <path d="M3.5 3.5l9 9M12.5 3.5l-9 9" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" />
              </svg>
            </button>
          </div>
          <InputSetupBody
            evaluation={evaluation}
            instrument={instrument}
            instrumentChosen={instrumentChosen}
            isActive
            onProven={noop}
            showTitle={false}
            showGuidance={false}
            ownsStream={false}
            inSheet
          />
          {grading === "off" && (
            <p className="input-sheet-gradeoff" data-testid="input-sheet-gradeoff">
              {t("onboarding.audioInput.ask.noNote")}
            </p>
          )}
        </div>
        <div className="input-sheet-foot">
          <button type="button" className="input-sheet-settings" onClick={openSettings} data-testid="input-sheet-settings">
            {t("audioError.openSettings")}
          </button>
          <button type="button" className="input-sheet-done" onClick={onClose} data-testid="input-sheet-done">
            {t("transport.inputDone")}
          </button>
        </div>
      </div>
    </div>
  );
}

function noop() {}
