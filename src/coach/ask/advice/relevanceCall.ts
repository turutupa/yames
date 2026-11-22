/**
 * The relevance check's one call to the worker (leg adv9b): `coach_ask` with
 * the check's own prefix and grammar (`relevance.ts`). Never throws: a
 * rejection, the backstop's timeout and every status but an `answered` yes or
 * no read as "none", and the card is not shown.
 */
import { coachAsk, type CoachAskRequest } from "../../../ipc";
import { workerBusy } from "../../workerActivity";
import { noteRelevanceOutcome, readRelevance, relevanceRecordEpoch, type RelevanceVerdict } from "./relevance";

export type RelevanceResult = { verdict: RelevanceVerdict; status: string };

/**
 * Also times the check for the run's record (`noteRelevanceOutcome`, leg
 * adv9c-c), with whether the worker was busy with something the frontend
 * started when the check was sent (`workerBusy`, leg adv10): a timeout then is
 * a queue, not a slow model.
 */
export async function askRelevance(request: CoachAskRequest): Promise<RelevanceResult> {
  // Busy when it was sent or when it lands (review adv10 finding 4: a load started meanwhile);
  // an outcome under an older record (a load or an unload came between) is not counted.
  const busyAtSend = workerBusy();
  const epoch = relevanceRecordEpoch();
  try {
    const outcome = await coachAsk(request);
    const totalMs = outcome.status === "answered" || outcome.status === "truncated" ? outcome.totalMs : null;
    noteRelevanceOutcome(outcome.status, totalMs, request.deadlineMs, busyAtSend || workerBusy(), epoch);
    return { verdict: readRelevance(outcome), status: outcome.status };
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    const status = message === "coach_ask_timeout" ? "timedOut" : "error";
    noteRelevanceOutcome(status, null, request.deadlineMs, busyAtSend || workerBusy(), epoch);
    return { verdict: "none", status };
  }
}
