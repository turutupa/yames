/**
 * "Hear it" (leg hear1): the one preview of an Exercise the app can play
 * outside a Session, shared by the chip under `make_exercise`'s preview in Ask
 * and the button on a My-exercises row.
 *
 * The playing is `useExerciseHear` (main window, mounted once); this module is
 * only the context and its type, with no `ipc.ts` import, so a component that
 * draws the chip can be tested without an engine. Outside the provider the
 * chip is never offered.
 */
import { createContext, useContext } from "react";
import type { Exercise } from "../../paths/format";

/** What a press plays: the Exercise and the tempo it starts at. */
export type HearSource = { exercise: Exercise; bpm: number };

/** The chip for one Exercise: absent, "Hear it", or "Stop" while it plays. */
export type HearChip = "hear" | "stop" | null;

export type ExerciseHear = {
  /** The chip for this Exercise's key (its recipe key). */
  chipFor: (key: string) => HearChip;
  /**
   * The player's press. Plays `source()` once when nothing sounds and the
   * chip is offered; stops it when it plays. Never starts a second one.
   */
  press: (key: string, source: () => HearSource | null) => void;
  /** The chip for this key left the screen: if it is the one playing, it stops. */
  leave: (key: string) => void;
  /**
   * A chip for this key is on screen; the returned call is its leaving
   * (pol3b, hear1 review L2). Two chips can show one key (Ask's and the My
   * exercises row on Paths): the preview stops only when the LAST of them
   * leaves. Without it a chip calls `leave` as it goes.
   */
  join?: (key: string) => () => void;
};

const NONE: ExerciseHear = { chipFor: () => null, press: () => {}, leave: () => {} };

export const ExerciseHearContext = createContext<ExerciseHear>(NONE);

export function useExerciseHearContext(): ExerciseHear {
  return useContext(ExerciseHearContext);
}
