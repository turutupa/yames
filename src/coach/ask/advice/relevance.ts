/**
 * The relevance check in front of the authored general-advice card (leg adv9b,
 * review adv8 F(2)): when a stock model is loaded, it is asked one yes / no
 * question, "does this entry answer this question?", before the card the
 * lookup found is shown. A yes shows the card; a no, a timeout at the
 * deadline, `noModel`, an error or an answer that is neither word shows the
 * honest "nothing for that" line instead.
 *
 * A prompt and a grammar of its own. The frozen choice prompt
 * (`choicePrompt.ts`), its grammar and the tool registry are not read or
 * touched here, and `routerCatalogueVersion()` does not move: the request is
 * sent with no catalogue version, so a resident router refuses it in Rust
 * (`model_may`) as well as here (`relevanceMay`).
 *
 * Pure: the request, the reading, the gate and the plan. The call is
 * `relevanceCall.ts`; the turn in the thread is `askModelTurn.ts`.
 *
 * **Dark.** Nothing here runs while `ADVICE_OFFERED` is false: the lookup
 * finds no entry, so there is nothing to check.
 */
import type { CoachAskOutcome, CoachAskRequest, CoachCapabilities } from "../../../ipc";
import type { BrainTier } from "../../../types";
import { residentRole, type RoleCaps } from "../routerModel";

// ---------------------------------------------------------------------------
// The owner's switch
// ---------------------------------------------------------------------------

/**
 * What a loaded model has to say before an advice card is shown:
 * - `"off"`: nothing; the card as the lookup finds it;
 * - `"when-model"`: a stock model resident and allowed → the check; none (a
 *   phone, Off, a load in flight, the router, a CPU build) → the card as it is;
 * - `"required"`: no card without a model's yes.
 */
export type AdviceCheck = "off" | "when-model" | "required";

/** Ships `"when-model"`. With `ADVICE_OFFERED` false it changes nothing: no entry is ever found. */
export const ADVICE_CHECK: AdviceCheck = "when-model";

let checkOverride: AdviceCheck | null = null;

/** Tests only: a mode other than `ADVICE_CHECK` (null: the constant). Never set by the app. */
export function __setAdviceCheckForTests(mode: AdviceCheck | null): void {
  checkOverride = mode;
}

export function adviceCheck(): AdviceCheck {
  return checkOverride ?? ADVICE_CHECK;
}

/** What happens to an entry the lookup found: shown at once, checked first, or not shown. */
export type AdvicePlan = "card" | "check" | "nothing";

export function advicePlan(mode: AdviceCheck, modelAllowed: boolean): AdvicePlan {
  if (mode === "off") return "card";
  if (modelAllowed) return "check";
  return mode === "required" ? "nothing" : "card";
}

// ---------------------------------------------------------------------------
// The prompt
// ---------------------------------------------------------------------------

/**
 * The static head (Rust keeps one decoded prefix between turns). Every
 * example's question is taken from a development set (`en-2`, `en-3` for the
 * yeses; `en-4`, `en-6` for the noes); none comes from the fresh sets `en-7`,
 * `en-8` or `en-9` (a test says so).
 */
export const RELEVANCE_PREFIX = `TASK: A guitar or bass player typed a question. The app found one short help entry for it, shown by its heading. Decide whether that entry answers the question.

Reply yes when the question asks how to play, practise or improve the very thing the heading names, in any words.

Reply no when:
- the question is not about playing music or practising an instrument, even when it shares words with the heading;
- the question is about the instrument rather than the playing: tuning or notes going out of pitch, intonation, strings breaking, the neck, the frets, string height, a buzz or a rattle that is not about how a note is fretted, gear, amps or repairs;
- the heading names another technique or another problem than the one asked about.

Reply with one word: yes or no.

EXAMPLES
Entry: How to learn a song
Question: where do i begin with a whole new song
Answer: yes

Entry: How to learn a song
Question: best way to grow tomatoes
Answer: no

Entry: How to practise chord changes
Question: switching from g to c is so slow for me
Answer: yes

Entry: Keeping time through rests
Question: what time does the pharmacy close
Answer: no

Entry: Placing the fingertip just behind the fret
Question: why does my guitar buzz on the 5th fret when i play slowly
Answer: no

Entry: Getting every string in a chord to ring
Question: why do my barre chords sound out of pitch even when pressed hard
Answer: no

Entry: Handling nerves when playing for others
Question: how to stop freezing up at a gig
Answer: yes

Entry: Bending up to a target note
Question: my G string keeps going sharp after a bend
Answer: no

Entry: Building speed with short bursts
Question: does playing little fast fragments help my speed
Answer: yes

Entry: Playing louder and softer
Question: crackling noise when I turn the volume knob
Answer: no`;

/** The answer's two words, and nothing else. */
export const RELEVANCE_GRAMMAR = 'root ::= "yes" | "no"';

/**
 * Whether the context carries the entry's first sentence beside its heading.
 * Measured on the development sets (progress/adv9b.md); the heading alone won.
 */
export const RELEVANCE_WITH_ANSWER = false;

/**
 * The check's budget in Rust, queue and generation together, chosen from the
 * measured latency (progress/adv9b.md). Past it the card is not shown.
 */
export const RELEVANCE_DEADLINE_MS = 3_000;

/** Below this much time left in a model turn, no check is started (the card is not shown). */
export const RELEVANCE_MIN_MS = 300;

/** The entry's first sentence, for the variant that carries it. */
export function firstSentence(answer: string): string {
  const text = answer.replace(/\s+/g, " ").trim();
  const end = text.search(/[.!?](\s|$)/);
  return end >= 0 ? text.slice(0, end + 1) : text;
}

/** The turn's own lines: the entry's heading (and, in the variant, its first sentence). */
export function relevanceContext(heading: string, answer?: string | null, withAnswer: boolean = RELEVANCE_WITH_ANSWER): string {
  const head = `Entry: ${heading.replace(/\s+/g, " ").trim()}`;
  if (!withAnswer || !answer) return head;
  return `${head}\nIt begins: ${firstSentence(answer)}`;
}

/** The heading the check reads: the entry's title, else its first sentence. */
export function relevanceHeading(entry: { title?: string; answer: string }): string {
  const title = entry.title?.trim();
  return title ? title : firstSentence(entry.answer);
}

/**
 * One check: the static prefix, the entry, the player's words, the yes / no
 * grammar. Mode `choice` (greedy, 48 tokens at most) and no catalogue version:
 * a resident router answers `noModel`.
 */
export function relevanceRequest(
  question: string,
  entry: { title?: string; answer: string },
  generationId: number,
  deadlineMs: number = RELEVANCE_DEADLINE_MS,
  withAnswer: boolean = RELEVANCE_WITH_ANSWER,
): CoachAskRequest {
  return {
    generationId,
    mode: "choice",
    prefix: RELEVANCE_PREFIX,
    context: relevanceContext(relevanceHeading(entry), entry.answer, withAnswer),
    question: question.replace(/\s+/g, " ").trim(),
    grammar: RELEVANCE_GRAMMAR,
    deadlineMs: Math.max(0, Math.floor(deadlineMs)),
    catalogueVersion: null,
  };
}

// ---------------------------------------------------------------------------
// The answer
// ---------------------------------------------------------------------------

/** What the model said: only an `answered` "yes" is a yes; an `answered` "no" is a no; anything else is none. */
export type RelevanceVerdict = "yes" | "no" | "none";

export function readRelevanceText(text: string | null | undefined): RelevanceVerdict {
  if (typeof text !== "string") return "none";
  const word = text.trim().toLowerCase();
  if (word === "yes") return "yes";
  if (word === "no") return "no";
  return "none";
}

export function readRelevance(outcome: CoachAskOutcome | null | undefined): RelevanceVerdict {
  if (!outcome || outcome.status !== "answered") return "none";
  return readRelevanceText(outcome.text);
}

// ---------------------------------------------------------------------------
// The gate
// ---------------------------------------------------------------------------

export type RelevanceCaps = RoleCaps & Partial<Pick<CoachCapabilities, "backend">>;

/**
 * Whether the resident model may be asked: a stock model (the router is no
 * model here), a GPU backend (a CPU build is never asked: its turns were
 * measured too slow for Ask, and its threads cannot be held off the click),
 * the tier not Off, English. The Take and the hold are the caller's
 * (`askTakeGate`, `askTakeNow`).
 */
export function relevanceMay(caps: RelevanceCaps | null | undefined, tier: BrainTier, english: boolean): boolean {
  if (!english || tier === "off") return false;
  if (!caps || !caps.modelResident) return false;
  if (residentRole(caps) !== "stock") return false;
  return caps.backend !== undefined && caps.backend !== "none" && caps.backend !== "cpu";
}
