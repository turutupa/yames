/**
 * W1 — Instrument (ONBOARDING_PLAN §3), guitar first (owner, 2026-11-17).
 *
 * The Paths, the planner and every Session are written for guitar, so the
 * first run offers the two guitars first; then the bass (the relay,
 * 2026-11-21 ~15:45: the app supports bass, so a bass player says so up
 * front), a card of the same kind. A press on it is the same choice as
 * "Guitar or bass?" → Bass: `bass`, marked picked, through the same applier.
 * Drums and piano are still in Settings, and the tools follow them there; the
 * line under the cards says so.
 *
 * Selection is never navigation (see `types.ts`): clicking a card only
 * highlights it. The choice is persisted — through the env's `setInstrument`,
 * which writes the store and pushes the profile to the DSP backend — by the
 * commit the shell runs when the user actually advances.
 *
 * Electric is preselected on a true first run, so Next is open from the start:
 * it used to stay disabled until a click, and with nothing highlighted the
 * owner read the step as stuck. Next without a press on a card stores that
 * electric guitar as the fallback, not as picked (inst1b). Skipping persists nothing and the shell falls
 * back to the same electric guitar (`DEFAULT_INSTRUMENT`). A re-run keeps the
 * live instrument: one of the cards (a guitar, the bass) starts selected, and
 * anything else (a drummer who chose drums in Settings) starts with no card
 * selected and is kept unless a card is pressed.
 */
import { useCallback, useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import { InstrumentPickerGrid } from "../../../components/InstrumentPickerModal";
import { DEFAULT_INSTRUMENT, FIRST_RUN_INSTRUMENTS, isFirstRunInstrument } from "../../../constants/instruments";
import { IS_MOBILE } from "../../../platform";
import { useWizardEnv } from "../WizardContext";
import type { WizardStepProps } from "./types";

export function InstrumentStep(_props: WizardStepProps) {
  const { t } = useTranslation();
  const {
    instrument,
    instrumentChosen,
    instrumentUnread = false,
    setInstrument,
    setStepCommit,
    setNextEnabled,
  } = useWizardEnv();
  const keepsOther = instrumentChosen && !isFirstRunInstrument(instrument);
  // inst1c, M-1: when the stored instrument could not be read, nothing is
  // staged, so Next writes nothing over it; a press saves, as in Settings.
  const unread = instrumentUnread && !instrumentChosen;
  const [staged, setStaged] = useState<string | undefined>(() =>
    unread ? undefined : !instrumentChosen ? DEFAULT_INSTRUMENT : isFirstRunInstrument(instrument) ? instrument : undefined,
  );
  // inst1b, M3: Next on the untouched preselection is not a choice (the
  // electric guitar was put there for the player, not by them), Bass on the
  // step or not. A press on a card in this run is (the preselected one
  // included); a re-run that keeps an earlier choice keeps it picked.
  const [touched, setTouched] = useState(false);
  const pick = useCallback((id: string) => {
    setTouched(true);
    setStaged(id);
  }, []);
  const picked = touched || instrumentChosen;

  useEffect(() => {
    setNextEnabled(true);
    setStepCommit(staged ? () => setInstrument(staged, picked) : null);
  }, [staged, picked, setNextEnabled, setStepCommit, setInstrument]);

  return (
    <div className="onboarding-step onboarding-instrument">
      <h2 className="onboarding-step-title" id="onboarding-title">
        {t("instrumentPicker.title")}
      </h2>
      <p className="onboarding-step-subtitle">
        {t(IS_MOBILE ? "instrumentPicker.subtitleMobile" : "instrumentPicker.subtitle")}
      </p>
      <InstrumentPickerGrid ids={FIRST_RUN_INSTRUMENTS} selectedId={staged} onPick={pick} />
      {keepsOther && !staged && (
        <p className="onboarding-instrument-note" data-testid="instrument-keep-current">
          {t("instrumentPicker.keepCurrent", { instrument: t(`instrument.${instrument}`) })}
        </p>
      )}
      {unread && (
        <p className="onboarding-instrument-note" role="status" data-testid="instrument-unreadable">
          {t("instrumentPicker.unreadable")}
        </p>
      )}
      <p className="onboarding-instrument-note">{t("instrumentPicker.otherInstruments")}</p>
    </div>
  );
}
