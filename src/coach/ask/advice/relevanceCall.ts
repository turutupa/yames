/**
 * The relevance check's one call to the worker (leg adv9b): `coach_ask` with
 * the check's own prefix and grammar (`relevance.ts`). Never throws: a
 * rejection, the backstop's timeout and every status but an `answered` yes or
 * no read as "none", and the card is not shown.
 */
import { coachAsk, type CoachAskRequest } from "../../../ipc";
import { readRelevance, type RelevanceVerdict } from "./relevance";

export type RelevanceResult = { verdict: RelevanceVerdict; status: string };

export async function askRelevance(request: CoachAskRequest): Promise<RelevanceResult> {
  try {
    const outcome = await coachAsk(request);
    return { verdict: readRelevance(outcome), status: outcome.status };
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    return { verdict: "none", status: message === "coach_ask_timeout" ? "timedOut" : "error" };
  }
}
