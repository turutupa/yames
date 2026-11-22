/**
 * The model chooses, for Ask's text box (DESIGN 5.3 engine 4a, 5.5; leg c3b2a).
 *
 * Pure where it can be: the request (`choiceRequest`), what an outcome means
 * (`readChoice`), the speed gate (`asksUseModel`), the per-language switch
 * (`MODEL_LANGS`) and the token budgets. One function talks to the worker,
 * `askModelChoice`; the turn in the thread (the working line, Stop, the
 * cancels) is `containers/coach/askModelTurn.ts`.
 *
 * What the model returns is never run here: a call goes to the runner as the
 * model's (`runCoachTool(…, { via: "model" })`), where every `go` and
 * `confirm` tool is a one-press proposal. Only `answered` is an answer;
 * `truncated`, `deadEnd`, `timedOut`, `cancelled`, `noModel`, a rejection and
 * a parse that fails are `none`, and the rule-made answer stands.
 *
 * **Dark in this build.** `MODEL_LANGS` is empty for both tiers: nothing a
 * player can do turns the model on for Ask. Stock Qwen3 4B and 8B fell short
 * on the held-out set (leg c3b2m: right tool 77% / 80% in the chain against
 * 90%, wrong actions 10.7% / 7.1% against under 2%). A language goes on for a
 * tier only from a measured run: right tool at least 90% (TOOLS 3.5).
 */
import { cancelGeneration, coachAsk, newGenerationId, type CoachAskOutcome, type CoachAskRequest, type CoachCapabilities } from "../../ipc";
import type { BrainTier, ModelTier } from "../../types";
import { getCoachModelSnapshot, type CoachModelSnapshot } from "../../hooks/coachLoader";
import { estimateTokens, type CoachContext } from "../context";
import { COACH_TOOLS, toolCatalogue } from "../tools/registry";
import type { ToolArgs, ToolCall } from "../tools/types";
import { ungradedPlayer } from "./cards";
import { CHOICE_CONTEXT_TOKENS, CHOICE_PREFIX_TOKENS, choiceContext, choicePrefix, type ChoiceFacts, type NamedFacts } from "./choicePrompt";
import { proseOk } from "../proseGuard";
import { EVAL_CARDS } from "./evalCards";
import { choiceGrammar, parseChoice } from "./grammar";
import { proseContext, prosePrefix } from "./prosePrompt";
import { PROSE_GRAMMAR } from "./proseGrammar";
import { modelMay, residentRole, routerCatalogueVersion, routerLangOn, routerLangs } from "./routerModel";

// ---------------------------------------------------------------------------
// The switch
// ---------------------------------------------------------------------------

/**
 * The languages Ask's model is on for, per tier. **Empty**: the model path
 * ships dark. Filled only from measured numbers (leg c3b2b, then c3d's
 * router): a language for a tier when its right tool is at least 90% in the
 * chain, 20 items or more. One line per tier; nothing else changes.
 */
export const MODEL_LANGS: Readonly<Record<ModelTier, readonly string[]>> = {
  standard: [],
  full: [],
};

/** Tests and the shot harness only: a switch other than `MODEL_LANGS`. Never set by the app. */
let langsOverride: Readonly<Record<ModelTier, readonly string[]>> | null = null;

export function __setModelLangsForTests(langs: Readonly<Record<ModelTier, readonly string[]>> | null): void {
  langsOverride = langs;
}

export function modelLangs(): Readonly<Record<ModelTier, readonly string[]>> {
  return langsOverride ?? MODEL_LANGS;
}

/** Whether `lang` (i18next's: "de", "pt-BR", "en-GB") is on for `tier`: the code itself, or its base language. */
export function modelLangOn(tier: BrainTier, lang: string, langs = modelLangs()): boolean {
  if (tier === "off") return false;
  const list = langs[tier];
  if (!list || list.length === 0) return false;
  return list.includes(lang) || list.includes(lang.split("-")[0]);
}

// ---------------------------------------------------------------------------
// Budgets (DESIGN 5.5)
// ---------------------------------------------------------------------------

/** The system text and the tool list. */
export const ASK_PREFIX_TOKENS = CHOICE_PREFIX_TOKENS;
/** Where the player is, and the last exchange with it. Rust refuses more. */
export const ASK_CONTEXT_TOKENS = CHOICE_CONTEXT_TOKENS;
/** The last exchange (the question before this one), at most. */
export const ASK_EXCHANGE_TOKENS = 150;
/** A choice's output, as Rust holds it (`coach::ask`, mode `choice`). */
export const ASK_CHOICE_OUTPUT_TOKENS = 48;
/** One turn, queue and generation together (ROADMAP 3.1). */
export const ASK_DEADLINE_MS = 8_000;

/** The last exchange as one context line, cut at a word to `ASK_EXCHANGE_TOKENS`; null for none. */
export function exchangeLine(previous: string | null | undefined): string | null {
  const said = previous?.replace(/\s+/g, " ").trim();
  if (!said) return null;
  const head = "Before: ";
  if (estimateTokens(head + said) <= ASK_EXCHANGE_TOKENS) return head + said;
  const words = said.split(" ");
  while (words.length > 1 && estimateTokens(`${head}${words.join(" ")}…`) > ASK_EXCHANGE_TOKENS) words.pop();
  const cut = `${head}${words.join(" ")}…`;
  return estimateTokens(cut) <= ASK_EXCHANGE_TOKENS ? cut : null;
}

/**
 * The context the model reads: the facts' lines (`choiceContext`, already
 * within 450) and, when it fits, the last exchange. Over 450 is cut by rule,
 * oldest first: the last exchange goes before any fact about now, then the
 * facts from the end (`choiceContext` leaves out a line that does not fit).
 * Never sent over.
 */
export function fitContext(facts: ChoiceFacts, previous?: string | null): string {
  const now = choiceContext(facts);
  const before = exchangeLine(previous);
  if (!before) return now;
  const both = `${now}\n${before}`;
  return estimateTokens(both) <= ASK_CONTEXT_TOKENS ? both : now;
}

// ---------------------------------------------------------------------------
// The request
// ---------------------------------------------------------------------------

let prefixMemo: { cards: readonly unknown[]; text: string } | null = null;

/** The static head: one string for the app run (the worker's prefix cache keys on it). */
export function askChoicePrefix(): string {
  if (!prefixMemo || prefixMemo.cards !== EVAL_CARDS) prefixMemo = { cards: EVAL_CARDS, text: choicePrefix(toolCatalogue(COACH_TOOLS), EVAL_CARDS) };
  return prefixMemo.text;
}

/**
 * Where the player is, as the choice context states it, from the coach's
 * context and the tools that can run here (`commandFacts(ctx, view).possible`).
 */
export function choiceFactsFrom(
  ctx: CoachContext,
  here: { view: string; possible: Readonly<Record<string, boolean>>; tempo?: number | null },
  lists: {
    jams?: readonly string[];
    presets?: readonly string[];
    followed?: readonly string[];
    /**
     * The saved jams' names by id, read from the same library element (pol5
     * review 2, finding 1: two lists filtered apart could pair an id with
     * another jam's name). The jam on screen counts only when saved
     * (`finisher.ts` `jamOf`); "" for a saved jam with no usable name.
     */
    jamNames?: ReadonlyMap<string, string>;
    /** What the typed words name (`namedFacts`, leg pg1). */
    named?: NamedFacts;
  } = {},
): ChoiceFacts {
  const possible = Object.keys(here.possible).filter((name) => here.possible[name]);
  // Leg pg1: the jam `make_finisher` would take with no name, where it can run.
  // By the library's name, as the runner names it, and none while the stage
  // holds edits not saved, which the runner refuses (pg1 review LOW 2).
  const onScreen = ctx.screen === "jam" ? ctx.jam?.jam : undefined;
  // A saved jam whose library name is unusable keeps the stage's name, as before pol5.
  const library = onScreen ? lists.jamNames?.get(onScreen.id) : undefined;
  const saved = onScreen && library !== undefined && ctx.jam?.unsaved !== true ? library || onScreen.name : null;
  return {
    screen: here.view,
    session: ctx.run && ctx.run.phase !== "idle" ? ctx.run.phase : "none",
    ...(ctx.path ? { path: ctx.path.title } : {}),
    ...(ctx.step ? { step: { order: ctx.step.order, title: ctx.step.title } } : {}),
    ...(ctx.exercise ? { exercise: ctx.exercise.title } : {}),
    ...(ctx.screen === "jam" || ctx.screen === "today" ? { jamLoaded: saved } : {}),
    // Leg pg1: an ungraded run turns the Take cards away as grading off does (`ungradedPlayer`).
    grading: ungradedPlayer(ctx) && ctx.grading !== "off" ? "off" : String(ctx.grading),
    ...(typeof here.tempo === "number" ? { tempo: here.tempo } : {}),
    ...(ctx.plan && ctx.screen === "today" ? { parts: ctx.plan.steps.map((s) => s.title) } : {}),
    ...(lists.followed && lists.followed.length > 0 ? { followed: lists.followed } : {}),
    ...(lists.jams && lists.jams.length > 0 ? { jams: lists.jams } : {}),
    ...(lists.presets && lists.presets.length > 0 ? { presets: lists.presets } : {}),
    possible,
    ...(lists.named ?? {}),
  };
}

/** One choice request: the static prefix, the context within budget, the grammar narrowed to what can run here. */
export function choiceRequest(question: string, facts: ChoiceFacts, generationId: number, previous?: string | null): CoachAskRequest {
  const possible: Record<string, boolean> = {};
  for (const name of facts.possible) possible[name] = true;
  return {
    generationId,
    mode: "choice",
    prefix: askChoicePrefix(),
    context: fitContext(facts, previous),
    question: question.trim(),
    grammar: choiceGrammar(toolCatalogue(COACH_TOOLS), EVAL_CARDS, { possible }),
    deadlineMs: ASK_DEADLINE_MS,
    // What the router checks before it answers (a stock model ignores it).
    catalogueVersion: routerCatalogueVersion(),
  };
}

// ---------------------------------------------------------------------------
// The outcome
// ---------------------------------------------------------------------------

export type ModelChoice =
  | { kind: "call"; call: ToolCall }
  | { kind: "card"; card: string; args: ToolArgs }
  /** A general technique or practice question (leg c3c): at most one prose call follows, English only. */
  | { kind: "advice" }
  | { kind: "none" };

const NONE: ModelChoice = { kind: "none" };

/**
 * What an outcome means. Only `answered` with one object the grammar allows
 * is a call, a card or "advice"; "which" and "yours" from the model are `none`
 * here (the router owns both, and the rule-made answer stands).
 */
export function readChoice(outcome: CoachAskOutcome | null | undefined): ModelChoice {
  if (!outcome || outcome.status !== "answered") return NONE;
  const parsed = parseChoice(outcome.text.trim());
  if (!parsed) return NONE;
  if (parsed.kind === "call") return { kind: "call", call: { tool: parsed.tool, args: parsed.args } };
  if (parsed.kind === "card") return { kind: "card", card: parsed.card, args: parsed.args };
  if (parsed.answer === "advice") return { kind: "advice" };
  return NONE;
}

// ---------------------------------------------------------------------------
// The speed gate
// ---------------------------------------------------------------------------

/** How many of this run's measured turns the median reads. */
const TIMES_KEPT = 20;
let times: number[] = [];

/**
 * A measured choice turn: `answered.totalMs`, or, for a turn that ran out of
 * its 8 s, the deadline and a millisecond (a machine whose every turn times
 * out must not keep a "not measured yet" yes).
 */
export function noteChoiceTime(ms: number): void {
  if (!Number.isFinite(ms) || ms < 0) return;
  times = [...times.slice(-(TIMES_KEPT - 1)), ms];
}

/** The median of this run's measured choice turns, or null before any. */
export function choiceMedianMs(): number | null {
  if (times.length === 0) return null;
  const sorted = [...times].sort((a, b) => a - b);
  const mid = sorted.length >> 1;
  return sorted.length % 2 === 1 ? sorted[mid] : (sorted[mid - 1] + sorted[mid]) / 2;
}

export type GateCaps = Pick<CoachCapabilities, "modelResident" | "backend"> & Partial<Pick<CoachCapabilities, "modelRole" | "routerCatalogue">>;

/**
 * Whether Ask asks the model this turn. One function, every clause:
 *
 * 1. a model is resident (`caps.modelResident`) that may make this choice
 *    (`modelMay`: a stock model, or the router when the catalogue version it
 *    learnt is this app's, leg c3d3a);
 * 2. the brain tier is not Off (a stock model);
 * 3. the language is on for that tier (`MODEL_LANGS`), or, for the router, in
 *    `ROUTER_LANGS` (both empty in this build);
 * 4. this run's median choice turn is within 8 s; before any is measured,
 *    yes on a GPU backend (Metal, Vulkan) and no on `cpu`, as
 *    `should_use_model` decides for tips (judgement call 4);
 * 5. on a `cpu` backend, nothing sounds (`host.sounding()` is null): the
 *    threads of a CPU generation cannot be capped per call in llama-cpp-2
 *    0.1.146, so the model stays off while the click plays (judgement call 5).
 */
export function asksUseModel(
  caps: GateCaps | null | undefined,
  tier: BrainTier,
  lang: string,
  sounding: boolean,
  opts: { medianMs?: number | null; langs?: Readonly<Record<ModelTier, readonly string[]>>; routerLangs?: readonly string[] } = {},
): boolean {
  if (!caps || !caps.modelResident || caps.backend === "none") return false;
  if (!modelMay({ kind: "choice" }, caps)) return false;
  if (residentRole(caps) === "router") {
    if (!routerLangOn(lang, opts.routerLangs ?? routerLangs())) return false;
  } else {
    if (tier === "off") return false;
    if (!modelLangOn(tier, lang, opts.langs ?? modelLangs())) return false;
  }
  const cpu = caps.backend === "cpu";
  const median = opts.medianMs === undefined ? choiceMedianMs() : opts.medianMs;
  if (median === null ? cpu : median > ASK_DEADLINE_MS) return false;
  if (cpu && sounding) return false;
  return true;
}

// ---------------------------------------------------------------------------
// The one call
// ---------------------------------------------------------------------------

const warned = new Set<string>();

/** A `grammar:` rejection is a bug in the grammar: said once per message, never to the player. */
function logGrammar(message: string): void {
  if (warned.has(message)) return;
  warned.add(message);
  console.warn("Ask's choice grammar was refused:", message);
}

export type AskedChoice = { choice: ModelChoice; status: CoachAskOutcome["status"] | "rejected" };

/**
 * Ask the worker for one choice (`coach_ask`, mode `choice`, 8 s), and read
 * the one object back. Times the turn for the gate. Never throws.
 */
export async function askModelChoice(request: CoachAskRequest): Promise<AskedChoice> {
  let outcome: CoachAskOutcome;
  try {
    outcome = await coachAsk(request);
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    if (message.startsWith("grammar:")) logGrammar(message);
    if (message === "coach_ask_timeout") noteChoiceTime(ASK_DEADLINE_MS + 1);
    return { choice: NONE, status: "rejected" };
  }
  if (outcome.status === "answered") noteChoiceTime(outcome.totalMs);
  else if (outcome.status === "timedOut") noteChoiceTime(ASK_DEADLINE_MS + 1);
  return { choice: readChoice(outcome), status: outcome.status };
}

// ---------------------------------------------------------------------------
// Prose: labelled general advice, English first (leg c3c)
// ---------------------------------------------------------------------------

/**
 * "One model call a turn" (DESIGN 5.5) is, since leg c3c, one choice and at
 * most one prose call, inside the same 8 s. A prose call is not started with
 * less than this left: 96 tokens do not fit in less.
 */
export const PROSE_MIN_MS = 1_500;

/**
 * Which loaded model may write Ask's prose (the model's own words, labelled
 * general advice), leg c3ce. The guard closed by construction in c3cd (no
 * rule-breaking text shown on three fixtures); then what got through was read:
 * the Studio model's (Qwen3 8B) advice is plain and sound, the Standard
 * model's (Qwen3 4B) wrong or empty too often to show under the coach's name.
 * So **Studio may, Standard may not** (Studio's entry ships false until a
 * third fresh reader turns it on), and a model this table does not name
 * may not (nothing resident, a load in flight, weights that want an update,
 * the trained router). English only and a GPU backend only stay the other
 * gates' (`proseLang`, `proseUsesModel`, `proseOffered`).
 */
export const PROSE_MODELS: Readonly<Record<ModelTier, boolean>> = {
  standard: false,
  // Turns true only after a third fresh reader's TURN ON; see progress/c3ce.md.
  full: false,
};

/** Tests only: a value other than the table's for every model (null: the table). Never set by the app. */
let proseEnabledOverride: boolean | null = null;
/** Tests only: another table (null: `PROSE_MODELS`). Never set by the app. */
let proseModelsOverride: Readonly<Record<ModelTier, boolean>> | null = null;

export function __setProseEnabledForTests(on: boolean | null): void {
  proseEnabledOverride = on;
}

export function __setProseModelsForTests(table: Readonly<Record<ModelTier, boolean>> | null): void {
  proseModelsOverride = table;
}

/**
 * The model that is loaded and ready, as the loader says (its row "ready":
 * resident, of the current family, no load in flight); null for none.
 */
export function loadedModelTier(snap: Pick<CoachModelSnapshot, "rows"> | null = readLoaderSnapshot()): ModelTier | null {
  return snap?.rows.find((row) => row.state === "ready")?.tier ?? null;
}

function readLoaderSnapshot(): CoachModelSnapshot | null {
  try {
    return getCoachModelSnapshot();
  } catch {
    return null;
  }
}

/**
 * Whether the loaded model may write Ask's prose (`PROSE_MODELS`, or a test's
 * override). `proseUsesModel` and `proseOffered` read this first, so every
 * call and every sentence that promises advice follows the model loaded.
 */
export function proseEnabled(loaded: ModelTier | null = loadedModelTier()): boolean {
  if (proseEnabledOverride !== null) return proseEnabledOverride;
  return loaded !== null && (proseModelsOverride ?? PROSE_MODELS)[loaded] === true;
}

/** The languages prose is written in: English only (owner decision 3; DESIGN 5.5). */
export function proseLang(lang: string): boolean {
  return lang === "en" || lang.startsWith("en-");
}

let proseTimes: number[] = [];

/** A measured prose call (answered `totalMs`; a timed-out one counts as the deadline and a millisecond). */
export function noteProseTime(ms: number): void {
  if (!Number.isFinite(ms) || ms < 0) return;
  proseTimes = [...proseTimes.slice(-(TIMES_KEPT - 1)), ms];
}

function proseMedianMs(): number | null {
  if (proseTimes.length < PROSE_MEDIAN_MIN_SAMPLES) return null;
  const sorted = [...proseTimes].sort((a, b) => a - b);
  const mid = sorted.length >> 1;
  return sorted.length % 2 === 1 ? sorted[mid] : (sorted[mid - 1] + sorted[mid]) / 2;
}

/**
 * Whether a prose call may be made: a model resident, the tier not Off, the
 * language English, this run's prose calls not slower than 8 s at the median,
 * and, on a `cpu` backend, nothing sounding (as `asksUseModel`, clause 5).
 * The Take gates are the caller's (`askTakeGate`, `askTakeNow`).
 */
export function proseUsesModel(caps: GateCaps | null | undefined, tier: BrainTier, lang: string, sounding: boolean, opts: { medianMs?: number | null } = {}): boolean {
  if (!proseEnabled()) return false;
  if (!caps || !caps.modelResident || caps.backend === "none") return false;
  // The router never writes prose (leg c3d3a): with it resident this is Off.
  if (!modelMay({ kind: "prose" }, caps)) return false;
  if (tier === "off") return false;
  if (!proseLang(lang)) return false;
  // c3cb (review M3c): on a CPU build every prose call of the c3c run timed out (40 of 40 at 8 s), so
  // none is made there and nothing on that backend promises one (`proseOffered`).
  if (caps.backend === "cpu") return false;
  const median = opts.medianMs === undefined ? proseMedianMs() : opts.medianMs;
  if (median !== null && median > ASK_DEADLINE_MS) return false;
  void sounding;
  return true;
}

/**
 * The run's prose median, read only from three calls on (review L4: one cold
 * or contended call no longer turns prose off until a restart).
 */
const PROSE_MEDIAN_MIN_SAMPLES = 3;

let lastBackend: GateCaps["backend"] | null = null;

/** The backend last read from the worker's capabilities (Ask reads them once a model is ready). */
export function noteProseBackend(backend: GateCaps["backend"] | null | undefined): void {
  lastBackend = backend ?? null;
}

/**
 * Whether Ask's empty state and footer may say a model adds general advice
 * here (review M3c): English, not a CPU build, and this run's prose calls not
 * measured too slow. Before the backend is known, the model is taken at its
 * word (a shipped build is never "cpu"). Leg c3ce: only for a model that may
 * write prose (`PROSE_MODELS`): the loaded one, or `model` when the caller
 * speaks of another (the model on its way, while it loads).
 */
export function proseOffered(lang: string, model: ModelTier | null = loadedModelTier()): boolean {
  if (!proseEnabled(model)) return false;
  // "none" (no model loaded, or no LLM in the build) is left to the model's own state and `canRunModel`.
  if (!proseLang(lang) || lastBackend === "cpu") return false;
  const median = proseMedianMs();
  return median === null || median <= ASK_DEADLINE_MS;
}

/** One prose request: the static prefix, the passage (if any), the question; the prose grammar (c3cb); the time left. */
export function proseRequest(question: string, passage: string | null, generationId: number, deadlineMs: number): CoachAskRequest {
  return {
    generationId,
    mode: "prose",
    prefix: prosePrefix(),
    context: proseContext(passage),
    question: question.trim(),
    grammar: PROSE_GRAMMAR,
    deadlineMs: Math.max(0, Math.min(ASK_DEADLINE_MS, Math.floor(deadlineMs))),
  };
}

/** What may be shown, if anything: only an `answered` text the guard passes. Truncated, malformed or refused is null. */
export function readProse(outcome: CoachAskOutcome | null | undefined): { text: string } | { why: string } {
  if (!outcome) return { why: "noOutcome" };
  if (outcome.status !== "answered") return { why: outcome.status };
  const verdict = proseOk(outcome.text);
  return verdict.ok ? { text: verdict.text } : { why: verdict.why };
}

/** Ask the worker for one prose answer and read it through the guard. Never throws; null shows nothing. */
export async function askModelProse(request: CoachAskRequest): Promise<string | null> {
  let outcome: CoachAskOutcome;
  try {
    outcome = await coachAsk(request);
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    if (message === "coach_ask_timeout") noteProseTime(ASK_DEADLINE_MS + 1);
    return null;
  }
  if (outcome.status === "answered") noteProseTime(outcome.totalMs);
  else if (outcome.status === "timedOut") noteProseTime(ASK_DEADLINE_MS + 1);
  const read = readProse(outcome);
  return "text" in read ? read.text : null;
}

/** A turn's id, from the worker's counter. */
export function newChoiceId(): number {
  return newGenerationId();
}

/** Stop a turn, queued or running (a failure to reach Rust is not the player's). */
export function cancelChoice(generationId: number): void {
  void cancelGeneration(generationId).catch(() => false);
}

/** Tests only. */
export function __resetModelForTests(): void {
  times = [];
  proseTimes = [];
  lastBackend = null;
  proseEnabledOverride = null;
  proseModelsOverride = null;
  warned.clear();
  langsOverride = null;
  prefixMemo = null;
}
