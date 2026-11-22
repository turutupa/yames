/**
 * The row an open proposal is about (pol4, brief 12; mock 16, note 5: "the
 * page marks the row the proposal points at"). Ask's `play_exercise` and
 * `find_edge` proposals carry a display-only `target`; while one is open
 * (not pressed, not "Not now", not expired) the Step page marks that
 * Exercise's row. Read from Ask's store, so nothing else holds it.
 */
import { useSyncExternalStore } from "react";
import { getAskState, subscribeAsk, type AskState } from "./askStore";

/** Whether an open proposal in this state points at this Exercise, while the panel shows it. */
export function isProposalTarget(state: AskState, pathId: string, exerciseId: string): boolean {
  if (!state.open) return false;
  return state.turns.some(
    (turn) =>
      turn.kind === "tool" &&
      turn.body.kind === "proposal" &&
      turn.body.state === "open" &&
      turn.body.proposal.target?.pathId === pathId &&
      turn.body.proposal.target?.exerciseId === exerciseId,
  );
}

/** The same, kept current in a component: re-renders only when the answer changes. */
export function useIsProposalTarget(pathId: string, exerciseId: string): boolean {
  const read = () => isProposalTarget(getAskState(), pathId, exerciseId);
  return useSyncExternalStore(subscribeAsk, read, read);
}
