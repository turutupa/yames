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
import type { BrainTier, ModelTier } from "../../../types";
import { onWorkerModelChange } from "../../workerActivity";
import { residentRole, type RoleCaps } from "../routerModel";
import { RELEVANCE_TRIAGE_PREFIX, TRIAGE_CHECK_ID } from "./relevanceTriage";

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

/**
 * Ships `"required"` (the owner, 2026-11-22): no card without a loaded model's yes. With
 * `ADVICE_OFFERED` false it changes nothing: no entry is ever found.
 */
export const ADVICE_CHECK: AdviceCheck = "required";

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
 * yeses; `en-4`, `en-6` for the noes); none is a copy or a near copy of a
 * question in the fresh sets `en-7` to `en-10` (a test says so). Leg adv9c-c
 * replaced six examples that were near copies (review adv9b L1), so this
 * prompt is not the one adv9b measured: the en-10 run is the one that counts.
 * adv11 tried two changes and took both out (the relay's rule: more than two
 * more right answers lost over the development sets for either model): three
 * examples of the set-up fault class (Standard lost ten more), and fresh
 * replacements for the three examples that are near copies of en-11 questions
 * (Standard lost three more). The prefix is byte-equal to e7e11ec7's; three of
 * its examples are near copies of en-11 questions ("there is a rattle on the
 * bass when i play open a", "the open strings sound fine but the 12th fret
 * notes are off", "crackling noise when I turn the volume knob"), so en-11,
 * a development set now, is no clean measure of the check (progress/adv11.md).
 */
export const RELEVANCE_PREFIX = `TASK: A guitar or bass player typed a question. The app found one short help entry for it, shown by its heading. Decide whether that entry answers the question.

Reply yes when reading the entry would help the player with what they asked. The words may differ: a question about the entry's subject is a yes, and so is a complaint about their own playing, practice or feelings that the entry's subject deals with (a chord that buzzes when they fret it, bends that miss the note, coming in early, no motivation, feeling too old or not talented).

Reply no when:
- the question is not about playing music or practising an instrument, even when it shares words with the heading;
- the question blames or asks about the instrument rather than the playing: tuning that will not hold, notes out of pitch however they are played, intonation, broken strings, the neck, the frets, string height, gear, amps or repairs;
- the entry is about another technique or another problem than the one asked about.

Reply with one word: yes or no.

EXAMPLES
Entry: How to learn a song
Question: where do i begin with a whole new song
Answer: yes

Entry: How to make a barre chord sound clean
Question: f chord buzzes and my index finger cant hold it
Answer: yes

Entry: Why steady practice matters more than talent
Question: am i too old or not gifted enough to get good
Answer: yes

Entry: How to learn a song
Question: best way to grow tomatoes
Answer: no

Entry: What the strumming hand does during a chord change
Question: i stop strumming whenever i switch chord
Answer: yes

Entry: How to keep time through rests
Question: what time does the pharmacy close
Answer: no

Entry: Where to place the fretting finger
Question: there is a rattle on the bass when i play open a
Answer: no

Entry: Why a string in a chord does not ring
Question: the open strings sound fine but the 12th fret notes are off
Answer: no

Entry: How to prepare to play for other people
Question: how to stop freezing up at a gig
Answer: yes

Entry: How far to bend a note
Question: is it normal that my strings go out of pitch every day
Answer: no

Entry: How to use short bursts to build speed
Question: does playing little fast fragments help my speed
Answer: yes

Entry: How to play louder and softer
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
 * measured latency (progress/adv9b.md): on the DGX's GPU a check took 80 to
 * 200 ms at the median, p90 under 270 ms, the slowest 1.1 s on a busy machine;
 * a check right after a choice turn re-decodes its prefix, about 0.3 s more.
 * Two seconds is several times the slowest seen, and short enough that the
 * working line is not a wait. Past it the card is not shown.
 */
export const RELEVANCE_DEADLINE_MS = 2_000;

/**
 * How long the check waits for the worker's capabilities before it reads them
 * as "no model" (review adv9b L5): a local read that answers in milliseconds;
 * past this, `when-model` shows the card as it is and `required` the honest line.
 */
export const RELEVANCE_CAPS_BACKSTOP_MS = 500;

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
 * The static prefix for an entry (leg adv15a): the triage entry's own
 * (`relevanceTriage.ts`) for the triage entry, `RELEVANCE_PREFIX` for every
 * other entry and for an entry given without its id.
 *
 * English only, like the check itself (`relevanceMay` refuses every other
 * language). The triage prefix's thirteen examples carry the English heading:
 * a language that gets the check needs its own triage prefix (or this function
 * returning the main path for it) before its triage entry is checked (review
 * adv15a finding 7; owed in progress/adv15a.md, "the languages").
 */
export function relevancePrefixFor(entry: { id?: string }): string {
  return entry.id === TRIAGE_CHECK_ID ? RELEVANCE_TRIAGE_PREFIX : RELEVANCE_PREFIX;
}

/**
 * One check: the static prefix (`relevancePrefixFor`), the entry, the player's
 * words, the yes / no grammar. Mode `choice` (greedy, 48 tokens at most) and no
 * catalogue version: a resident router answers `noModel`.
 */
export function relevanceRequest(
  question: string,
  entry: { id?: string; title?: string; answer: string },
  generationId: number,
  deadlineMs: number = RELEVANCE_DEADLINE_MS,
  withAnswer: boolean = RELEVANCE_WITH_ANSWER,
): CoachAskRequest {
  return {
    generationId,
    mode: "choice",
    prefix: relevancePrefixFor(entry),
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

export type RelevanceCaps = RoleCaps & Partial<Pick<CoachCapabilities, "backend" | "tipsUseModel" | "rephraseP50Ms" | "modelDevice">>;

/**
 * The tiers whose model may check an entry (leg adv10): both stock tiers. A
 * tier taken out of this list checks nothing, so under `required` its players
 * get the honest line, never an unchecked card: one line to change if that
 * tier's fresh-set number fails.
 */
export const RELEVANCE_TIERS: readonly ModelTier[] = ["standard", "full"];

/** Whether `tier`'s model may check an entry (`RELEVANCE_TIERS`). */
export function tierMayCheck(tier: BrainTier): boolean {
  return tier !== "off" && RELEVANCE_TIERS.includes(tier);
}

// ---------------------------------------------------------------------------
// The speed gate (leg adv9c-c, review adv9b M1)
// ---------------------------------------------------------------------------

/**
 * `backend` is the compile-time backend: a Vulkan or Metal build that found no
 * usable device (or runs with `YAMES_LLM_GPU_LAYERS=0`) still says "vulkan"
 * while every check runs on the CPU. The frontend cannot see where the layers
 * went, so the check keeps its own record for the app run, as the choice turn
 * does (`choiceMedianMs`), and stops asking for the rest of the run when:
 * - two checks in a row ran out of the full deadline, or
 * - the median of the measured checks (at least `RELEVANCE_MEDIAN_MIN_SAMPLES`)
 *   is above `RELEVANCE_MEDIAN_LIMIT_MS`.
 * Then `when-model` shows the card as the lookup found it and `required` the
 * honest line, and no further check is sent.
 *
 * Leg adv10 (review adv9c finding 1: the record read a busy worker as a slow
 * one, for the whole run):
 * - only answered times feed the median; a timeout never does; an answer
 *   sent or landing while the worker was busy does not either (leg advw: its
 *   time holds the queue), though it still breaks a run of timeouts;
 * - a timeout sent while the worker was busy with something the frontend
 *   started (`workerBusy`: a report, a summary, a tip or drill rephrase, a
 *   load or an unload, in flight or within 15 s) says nothing about speed: it
 *   neither counts toward the run of timeouts nor breaks it;
 * - the record starts again when the resident model may have changed (every
 *   load and unload: a swap, Off, a pick in the selector);
 * - "off" lasts `RELEVANCE_OFF_EXPIRY_MS`, then the record starts again and
 *   the next question is checked (a re-probe).
 */
export const RELEVANCE_TIMEOUTS_IN_A_ROW = 2;
/** Half the deadline: on the DGX's GPU the median was 39 ms (4B) and 63 ms (8B), the slowest 1.1 s on a busy GPU. */
export const RELEVANCE_MEDIAN_LIMIT_MS = 1_000;
export const RELEVANCE_MEDIAN_MIN_SAMPLES = 3;
/** How long a run's "too slow" lasts before the check is tried again. */
export const RELEVANCE_OFF_EXPIRY_MS = 10 * 60_000;
const RELEVANCE_TIMES_KEPT = 20;

let checkTimes: number[] = [];
let timeoutsInARow = 0;
let checkOff = false;
let checkOffAt = 0;
/** Which record this is: a check sent under an older one says nothing about this one (review adv10 finding 4). */
let recordEpoch = 0;

/** A new record: no times, no timeouts, not off. */
function resetRecord(): void {
  checkTimes = [];
  timeoutsInARow = 0;
  checkOff = false;
  checkOffAt = 0;
  recordEpoch += 1;
}

/** The record a check is sent under; pass it back to `noteRelevanceOutcome`. */
export function relevanceRecordEpoch(): number {
  return recordEpoch;
}

// A load or an unload: the model the record measured may not be the resident one any more.
onWorkerModelChange(resetRecord);

/**
 * One check's outcome, for the record. `answered` and `truncated` are times;
 * a `timedOut` at the full deadline on an idle worker counts toward the run of
 * timeouts (one cut short by the model's own turn does not: it had less time;
 * one sent while the worker was `busy` does not: it waited in the queue);
 * everything else (Stop, `noModel`, an error) says nothing about speed. An
 * outcome of a check sent under an older record (`epoch`: a load or an unload
 * came between) is dropped: it measured another model, or a swap.
 */
export function noteRelevanceOutcome(
  status: string,
  totalMs: number | null,
  deadlineMs: number = RELEVANCE_DEADLINE_MS,
  busy: boolean = false,
  epoch: number = recordEpoch,
): void {
  if (epoch !== recordEpoch) return;
  if (status === "answered" || status === "truncated") {
    // Leg advw: a time answered while the worker was busy includes the queue (Studio behind a Chat
    // answered in 1.08 s at the median, advp): it says nothing about the model's speed and does not
    // feed the median. It still breaks a run of timeouts: the model did answer.
    if (!busy && typeof totalMs === "number" && Number.isFinite(totalMs) && totalMs >= 0) {
      checkTimes = [...checkTimes.slice(-(RELEVANCE_TIMES_KEPT - 1)), totalMs];
    }
    timeoutsInARow = 0;
  } else if (status === "timedOut" && deadlineMs >= RELEVANCE_DEADLINE_MS && !busy) {
    timeoutsInARow += 1;
  } else {
    return;
  }
  const wasOff = checkOff;
  if (timeoutsInARow >= RELEVANCE_TIMEOUTS_IN_A_ROW) checkOff = true;
  const median = relevanceMedianMs();
  if (median !== null && median > RELEVANCE_MEDIAN_LIMIT_MS) checkOff = true;
  if (checkOff && !wasOff) checkOffAt = Date.now();
}

/** The median of this run's measured checks, or null below `RELEVANCE_MEDIAN_MIN_SAMPLES`. */
export function relevanceMedianMs(): number | null {
  if (checkTimes.length < RELEVANCE_MEDIAN_MIN_SAMPLES) return null;
  const sorted = [...checkTimes].sort((a, b) => a - b);
  const mid = sorted.length >> 1;
  return sorted.length % 2 === 1 ? sorted[mid] : (sorted[mid - 1] + sorted[mid]) / 2;
}

/**
 * Whether this run has stopped asking: until a load or an unload, or for
 * `RELEVANCE_OFF_EXPIRY_MS`; past that the record starts again (a re-probe).
 */
export function relevanceOff(): boolean {
  if (checkOff && Date.now() - checkOffAt >= RELEVANCE_OFF_EXPIRY_MS) resetRecord();
  return checkOff;
}

/** Whether this run has seen the model answer fast: a check inside the limit, or the worker's measured tip median. */
function provenFast(caps: RelevanceCaps): boolean {
  if (checkTimes.some((ms) => ms <= RELEVANCE_MEDIAN_LIMIT_MS)) return true;
  return typeof caps.rephraseP50Ms === "number" && caps.rephraseP50Ms <= RELEVANCE_DEADLINE_MS;
}

/** Tests only. */
export function __resetRelevanceRecordForTests(): void {
  resetRecord();
}

/**
 * Whether the resident model may be asked: a stock model (the router is no
 * model here), a GPU backend (a CPU build is never asked: its turns were
 * measured too slow for Ask, and its threads cannot be held off the click),
 * the tier not Off, English, and the run's record (above) not against it.
 *
 * "GPU" is the compile-time backend, so two runtime readings stand in for it:
 * the worker's own tip routing (`tipsUseModel` false on a stock model means
 * its measured rephrase median is past the tip budget: CPU in practice), and,
 * while something sounds (`sounding`: the click, a jam's band, a song), no
 * check until this run has seen the model answer fast. A CPU generation's
 * threads cannot be held off the click (`asksUseModel`, clause 5); until a
 * fast answer is seen, a "vulkan" build may be one.
 *
 * Leg cpuchk (the owner's word of 2026-11-22 23:35, item c): before the
 * record, the load's own answer. A GPU build whose model's layers went to the
 * CPU, all or some (`modelDevice` "cpu" or "mixed": llama.cpp found no GPU,
 * or `YAMES_LLM_GPU_LAYERS`), is never asked: on the owner's PC such a model
 * answered inside the record's limit (median 889 ms) while the click's p99
 * jitter rose to 3.96 ms. An older Rust side that does not report it
 * (`undefined`) falls to the readings above, as before.
 *
 * The Take and the hold are the caller's (`askTakeGate`, `askTakeNow`).
 */
export function relevanceMay(caps: RelevanceCaps | null | undefined, tier: BrainTier, english: boolean, sounding: boolean = false): boolean {
  if (!english || !tierMayCheck(tier)) return false;
  if (!caps || !caps.modelResident) return false;
  if (residentRole(caps) !== "stock") return false;
  if (caps.backend === undefined || caps.backend === "none" || caps.backend === "cpu") return false;
  if (caps.modelDevice === "cpu" || caps.modelDevice === "mixed") return false;
  if (relevanceOff() || caps.tipsUseModel === false) return false;
  if (sounding && !provenFast(caps)) return false;
  return true;
}
