/**
 * The "Hear it" chip (leg hear1, mock 17): plays one pass of an Exercise when
 * pressed, says "Stop" while it plays. Absent (never disabled) whenever the
 * app cannot play it now (`useExerciseHear`). If it goes from the screen while
 * its Exercise plays (Ask closed, the row gone), the preview stops with it.
 */
import { useEffect, useRef } from "react";
import { useTranslation } from "react-i18next";
import { useExerciseHearContext, type HearSource } from "./exerciseHear";

export function HearItChip({
  hearKey,
  source,
  className,
  testId,
}: {
  /** The Exercise's recipe key. */
  hearKey: string;
  source: () => HearSource | null;
  className: string;
  testId: string;
}) {
  const { t } = useTranslation();
  const hear = useExerciseHearContext();
  const chip = hear.chipFor(hearKey);
  const latest = useRef({ hear, hearKey });
  latest.current = { hear, hearKey };
  // Counted per key where the hook can (`join`): another chip still showing
  // this Exercise keeps its preview playing (hear1 review L2, pol3b).
  const join = hear.join;
  useEffect(() => (join ? join(hearKey) : undefined), [join, hearKey]);
  useEffect(
    () => () => {
      const { hear: h, hearKey: k } = latest.current;
      if (!h.join) h.leave(k);
    },
    [],
  );
  if (chip === null) return null;
  return (
    <button
      type="button"
      className={className}
      aria-pressed={chip === "stop"}
      // One press is one press: the second click of a double click, and a held
      // Enter's repeats, are not a second one (they would stop what just began).
      onClick={(event) => {
        if (event.detail > 1) return;
        hear.press(hearKey, source);
      }}
      onKeyDown={(event) => {
        if ((event.key === "Enter" || event.key === " ") && event.repeat) event.preventDefault();
      }}
      data-testid={testId}
      data-hear={chip}
    >
      {chip === "stop" ? t("coachTools.make.hearStop") : t("coachTools.make.hearIt")}
    </button>
  );
}
