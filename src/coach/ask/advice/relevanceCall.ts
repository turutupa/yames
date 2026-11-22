/**
 * The relevance check's one call to the worker (leg adv9b): `coach_ask` with
 * the check's own prefix and grammar (`relevance.ts`). Never throws: a
 * rejection, the backstop's timeout and every status but an `answered` yes or
 * no read as "none", and the card is not shown.
 */
import { coachAsk, type CoachAskRequest } from "../../../ipc";
import { noteRelevanceOutcome, readRelevance, type RelevanceVerdict } from "./relevance";

export type RelevanceResult = { verdict: RelevanceVerdict; status: string };

/** Also times the check for the run's record (`noteRelevanceOutcome`, leg adv9c-c). */
export async function askRelevance(request: CoachAskRequest): Promise<RelevanceResult> {
  try {
    const outcome = await coachAsk(request);
    const totalMs = outcome.status === "answered" || outcome.status === "truncated" ? outcome.totalMs : null;
    noteRelevanceOutcome(outcome.status, totalMs, request.deadlineMs);
    return { verdict: readRelevance(outcome), status: outcome.status };
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    const status = message === "coach_ask_timeout" ? "timedOut" : "error";
    noteRelevanceOutcome(status, null, request.deadlineMs);
    return { verdict: "none", status };
  }
}
