/**
 * W1 — Instrument (ONBOARDING_PLAN §3), guitar first (owner, 2026-11-17).
 *
 * The Paths, the planner and every Session are written for guitar, so the
 * first run offers the two guitars first; then the bass (the relay,
 * 2026-11-21 ~15:45: the app supports bass, so a bass player says so up
 * front), a card of the same kind. Each card is the same choice as the
 * coach's "What do you play?" answer of that name (inst3): the instrument,
 * marked picked, through the same applier.
 * Drums and piano are still in Settings, and the tools follow them there; the
 * line under the cards says so.
 *
 * Selection is never navigation (see `types.ts`): clicking a card only
 * highlights it. The choice is persisted — through the env's `setInstrument`,
 * which writes the store and pushes the profile to the DSP backend — by the
 * commit the shell runs when the user actually advances.
 *
 * Next is open from the start (it used to stay disabled until a click, and the
 * owner read the step as stuck), but no card is checked on a first run: a
 * checked card that is not counted as a choice was a false statement on
 * screen (the relay, 2026-11-21 ~20:35, answer 2; it used to preselect
 * Electric). Next without a press stores the electric guitar as the fallback,
 * not as picked (inst1b), and nothing calls it a choice. Skipping persists
 * nothing and the shell falls back to the same electric guitar
 * (`DEFAULT_INSTRUMENT`). A re-run after a pick shows the picked card
 * checked; anything else (a drummer who chose drums in Settings) starts with
 * no card checked and is kept unless a card is pressed.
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
  // wiz1 (the relay, 2026-11-21 ~20:35, answer 2): a card is checked only
  // when it states a choice the player made. A first run, or a stored
  // fallback that was never picked, starts with no card checked; a re-run
  // after a pick shows that pick.
  const [staged, setStaged] = useState<string | undefined>(() =>
    instrumentChosen && isFirstRunInstrument(instrument) ? instrument : undefined,
  );
  // inst1b, M3: Next without a press is not a choice. A press on a card in
  // this run is; a re-run that keeps an earlier choice keeps it picked.
  const [touched, setTouched] = useState(false);
  const pick = useCallback((id: string) => {
    setTouched(true);
    setStaged(id);
  }, []);
  const picked = touched || instrumentChosen;
  // Next with nothing checked on a readable, never-picked store writes what
  // the untouched preselection used to: the fallback electric guitar, not
  // picked (inst1b). Unreadable or a kept non-card choice: nothing.
  const fallback = !instrumentChosen && !unread;

  useEffect(() => {
    setNextEnabled(true);
    setStepCommit(
      staged
        ? () => setInstrument(staged, picked)
        : fallback
          ? () => setInstrument(DEFAULT_INSTRUMENT, false)
          : null,
    );
  }, [staged, picked, fallback, setNextEnabled, setStepCommit, setInstrument]);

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
