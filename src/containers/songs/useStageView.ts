/**
 * How this player likes to read a tab, held for the screen (W29 item 3).
 *
 * The model and the store are `songs/stageView.ts`; this is the four lines
 * that put it in React. It is read once when Songs opens and written as it
 * changes — a per-player setting, not a per-song one, so nothing here is
 * keyed by a song and nothing is reset when you open another piece.
 */
import { useCallback, useEffect, useState } from "react";
import {
  DEFAULT_STAGE_VIEW,
  loadStageView,
  saveStageView,
  stepBy,
  toFit,
} from "../../songs/stageView";
import type { StageView } from "../../songs/stageView";

export type StageViewControl = {
  view: StageView;
  /** Tab, or tab and the notation staff above it. */
  setNotation: (notation: boolean) => void;
  /** A step bigger or smaller than fit. Stops at the ends. */
  step: (steps: number) => void;
  /** Back to fit (step 0). */
  fit: () => void;
};

export function useStageView(): StageViewControl {
  const [view, setView] = useState<StageView>(DEFAULT_STAGE_VIEW);

  useEffect(() => {
    let cancelled = false;
    void loadStageView().then((stored) => {
      if (!cancelled) setView(stored);
    });
    return () => {
      cancelled = true;
    };
  }, []);

  const setNotation = useCallback(
    (notation: boolean) =>
      setView((current) => {
        if (current.notation === notation) return current;
        const next = { ...current, notation };
        void saveStageView(next).catch(() => {});
        return next;
      }),
    [],
  );

  /** Apply a change to the view and write it, unless it changed nothing. */
  const change = useCallback(
    (to: (current: StageView) => StageView) =>
      setView((current) => {
        const next = to(current);
        // Unchanged at the end of the range, or already fitted: nothing to
        // write and nothing to draw. `stepBy` and `toFit` return the same
        // object then, so this is an identity check.
        if (next === current) return current;
        void saveStageView(next).catch(() => {});
        return next;
      }),
    [],
  );

  const step = useCallback((steps: number) => change((current) => stepBy(current, steps)), [change]);
  const fit = useCallback(() => change(toFit), [change]);

  return { view, setNotation, step, fit };
}
