/**
 * Today's "Remove from today" on a YOUR EXERCISE row (w3-polish2, card #179
 * item 8): the same write My exercises' "Take off today" makes, and its Undo,
 * from the row itself. Nothing new is stored and the planner is not touched:
 * the key leaves `myExercises.today` (`chosenToday.ts`) and the plan rebuilds
 * from the store as it does after the press in My exercises. The exercise
 * itself stays on the list.
 *
 * Undo belongs to the day of its press, as My exercises' does (t2eb, review
 * L4): after midnight there is nothing to put back.
 */
import type { PlanStep } from "../../session/planner";
import type { ChosenPart } from "../../session/chosenToday";
import { updateChosenToday, withKeyAt, withoutKey } from "../../session/chosenToday";
import { dayKey } from "../../session/swap";

/** A press that went through: the key, where it stood, and the day it was pressed on. */
export type MineRemoved = { key: string; at: number; day: string };

/** The recipe key of a YOUR EXERCISE row, or null for any other row. */
export function mineKeyOf(step: PlanStep, parts: readonly ChosenPart[] | undefined): string | null {
  if (step.kind !== "exercise" || step.context?.code !== "chosenToday") return null;
  return (parts ?? []).find((p) => p.exercise.id === step.exerciseId)?.key ?? null;
}

/**
 * Take `key` off today. "failed": the store could not be read or written,
 * nothing changed. "unchanged": the key was already gone (a stale row, taken
 * off by another write first), so there is nothing to receipt or undo.
 */
export async function removeMine(key: string, now: number): Promise<MineRemoved | "failed" | "unchanged"> {
  let at = -1;
  const result = await updateChosenToday((keys) => {
    at = keys.indexOf(key);
    return withoutKey(keys, key);
  }, now);
  if (result !== "saved" && result !== "unchanged") return "failed";
  // Final panel (tech #1): never offer an Undo that would add a key today never had.
  if (at === -1) return "unchanged";
  return { key, at, day: dayKey(now) };
}

/**
 * Put it back where it stood. "gone": the day has turned since the press, so
 * there is nothing to undo; "failed": the store refused, nothing changed.
 */
export async function undoMine(removed: MineRemoved, now: number): Promise<"saved" | "gone" | "failed"> {
  if (dayKey(now) !== removed.day) return "gone";
  const result = await updateChosenToday((keys) => withKeyAt(keys, removed.key, removed.at), now);
  return result === "saved" || result === "unchanged" ? "saved" : "failed";
}
