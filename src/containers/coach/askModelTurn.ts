/**
 * The model's turn in Ask's thread (DESIGN 5.3 engine 4a, 5.5, mock 11; leg
 * c3b2a). The answer chain (`answerTyped`) comes here last, after the router
 * and every synchronous answerer said nothing, and only when the model is on
 * for the player's language and tier (`modelTurnWanted`: never in this build,
 * `MODEL_LANGS` is empty).
 *
 * What the player sees: their words and the plain statement at once; then,
 * when the speed gate says yes (`asksUseModel`), "Looking for more… Stop"
 * while the model chooses; then what it chose under the plain
 * statement (a card, or a `read` tool's receipt, at once; a `go` or `confirm`
 * call as a one-press proposal labelled as the model's reading), or nothing.
 *
 * A turn in flight is cancelled (`cancel_generation`) and its result dropped
 * when: a Take or a count-in starts (`takeStarted` on the coach bus, and the
 * host's `noteAskTake`), a jam take's recording starts (`noteAskJamTake`),
 * the panel unmounts, the player sends anything else, or Stop is pressed.
 * None starts while a Take or a jam take runs.
 *
 * Leg c3c: when the model chooses "advice" (English only), the same turn makes
 * at most one prose call with what is left of its 8 s, and its answer, only if
 * `proseOk` passes it, replaces the working line as a `coach` turn, which Ask
 * labels "General advice · not from your playing". `answerWithProse` is the
 * same prose step where the choice is dark but a model is ready. A pain
 * question never reaches the model (`asksAboutPain`): one fixed sentence.
 */
import i18n from "../../i18n";
import { subscribe as subscribeCoach } from "../../coach/bus";
import {
  ASK_DEADLINE_MS,
  askModelChoice,
  askModelProse,
  asksUseModel,
  cancelChoice,
  choiceFactsFrom,
  choiceRequest,
  modelLangOn,
  newChoiceId,
  noteProseBackend,
  PROSE_MIN_MS,
  proseEnabled,
  proseLang,
  proseOffered,
  proseRequest,
  proseUsesModel,
  type GateCaps,
  type ModelChoice,
} from "../../coach/ask/model";
import { routerLangOn } from "../../coach/ask/routerModel";
import { namedFacts, type NamedFacts } from "../../coach/ask/choicePrompt";
import { commandTableFor } from "../../coach/ask/commandTable";
import { asksAboutPain } from "../../coach/proseGuard";
import { findAdviceEntry, findSearch, isEnglish, type FoundAdvice } from "./askAnswerers";
import { adviceAnswers } from "../../coach/ask/advice/lookup";
import {
  adviceCheck,
  advicePlan,
  RELEVANCE_CAPS_BACKSTOP_MS,
  RELEVANCE_DEADLINE_MS,
  RELEVANCE_MIN_MS,
  relevanceMay,
  relevanceOff,
  relevanceRequest,
  type AdviceCheck,
} from "../../coach/ask/advice/relevance";
import { askRelevance } from "../../coach/ask/advice/relevanceCall";
import { askNothingKey } from "./askEmpty";
import type { CoachToolHost } from "../../coach/tools/host";
import { getCoachModelSnapshot } from "../../hooks/coachLoader";
import { getCoachCapabilities } from "../../ipc";
import { IS_MOBILE } from "../../platform";
import { cardBodyFor } from "./askCards";
import { answeredByTool } from "./askContext";
import { appendAskTurn, askTakeGate, askTurnId, getAskState, restTurn, settleAskTurn, type AskTurn } from "./askStore";
import { askCommandFacts, askTakeNow, askToolContext, askToolHost, modelCallBody, onAskTakeStart } from "./askTools";
import { onWorkerFree, onWorkerModelChange, workerHeld, workerHeldByModelChange } from "../../coach/workerActivity";

type Live = {
  token: number;
  generationId: number | null;
  workingId: string | null;
  off: Array<() => void>;
  /** What the working line becomes when the turn is stopped; null: it goes (leg adv9b: the check's honest line). */
  onStop: ((id: string) => AskTurn) | null;
  /** Leg advw: the working line says the turn is waiting for the worker. */
  waitingShown?: boolean;
};

/**
 * Leg advw: a model turn asked while the worker is held by something the app
 * started (`workerHeld`: a report after a Stop, a summary, a tip or drill
 * line) waits for it instead of timing out behind it in Rust's queue. After
 * `ASK_WAIT_LINE_MS` the working line says it is finishing something else
 * first (one line whatever holds the worker); when the
 * worker lets go the turn runs with its usual budgets, counted from then.
 */
export const ASK_WAIT_LINE_MS = 2_000;

/**
 * How long a turn waits for the worker before the honest line, as before the
 * wait. Measured on the DGX's GPU (progress/advw.md, `coach-eval --generate
 * report`, a busy machine): a report held the worker 1.05 s at the median and
 * 1.3 s at most on Standard, 1.5 s and 1.7 s on Studio (about 55 tokens); a
 * report that runs to its 256-token cap is about 4.3 s and 6.4 s at the same
 * rate. 15 s covers a report and a session summary back to back at that cap on
 * Studio, and is the app's own longest budget for a generation
 * (`COACH_GENERATE_TIMEOUT_MS.summary`).
 */
export const ASK_WAIT_MAX_MS = 15_000;

let live: Live | null = null;
let tokens = 0;

/** Whether a typed line that nothing else answered goes to the model's turn: on for this language and tier. */
export function modelTurnWanted(language: string): boolean {
  if (IS_MOBILE) return false;
  const snap = getCoachModelSnapshot();
  // The router chosen (leg c3d3bu): the stock choice then reads "off", so the
  // router's own languages decide; `asksUseModel` still asks only a router that
  // is resident, warm and of this app's catalogue. A router that will not answer
  // (not on disk, failed, unloading) leaves the line to the rules, exactly as
  // with Off: the search step and `sendAsk` run (review c3d3bu H1).
  if (snap.router?.chosen) return routerLangOn(language) && routerTurnState(snap.router.state) !== null;
  return modelLangOn(snap.choice, language);
}

/**
 * The router's state as the model's turn reads it: "ready" asks it; any other
 * state is no model turn, and the rules answer as with no helper. Not the
 * stock model's getting-ready line: the helper only helps Ask choose, and
 * "waiting" lasts a whole Take or Session (and a held warm-up as long), so
 * "Ask again in a moment" would not be true (review router M2).
 */
function routerTurnState(state: string): "ready" | null {
  return state === "ready" ? "ready" : null;
}

/** The state that decides the turn: the router's while it is chosen (the stock state then reads "off"), else the stock choice's. */
function turnModelState(): string {
  const snap = getCoachModelSnapshot();
  if (snap.router?.chosen) return routerTurnState(snap.router.state) ?? "off";
  return snap.state;
}

/** Whether a model turn is in flight (tests, and the panel's Stop). */
export function modelTurnLive(): boolean {
  return live !== null;
}

/**
 * Stop the turn in flight, if any: cancelled in Rust, its working line gone,
 * and whatever it returns later dropped. Safe to call at any time.
 */
export function stopModelTurn(): void {
  const was = live;
  if (!was) return;
  live = null;
  for (const off of was.off) off();
  if (was.generationId !== null) cancelChoice(was.generationId);
  if (was.workingId !== null) settleAskTurn(was.workingId, was.onStop ? was.onStop(was.workingId) : "gone");
  // An advice check stopped before its working line was added (its capabilities read, review adv9b
  // L4): the question still gets its honest line.
  else if (was.onStop) appendAskTurn(was.onStop(askTurnId()));
}

/**
 * The player's last line for the model's `Before:`, skipping one a tool or a
 * card answered (a chip's words, a typed command): the model sees no tool
 * turns, so it would read a request the app already carried out (review
 * c3b2a M1). One rule with the old chat's prompt: `answeredByTool`.
 */
function lastUserText(): string | null {
  const turns = getAskState().turns;
  for (let i = turns.length - 1; i >= 0; i -= 1) {
    const turn = turns[i];
    if (turn.kind === "user" && !answeredByTool(turns, i)) return turn.text;
  }
  return null;
}

/**
 * The model's turn for `said`: the player's words and the plain statement at
 * once, then (async) the model, when the gate says yes.
 */
export function answerWithModel(said: string, language: string): void {
  stopModelTurn();
  const previous = lastUserText();
  appendAskTurn({ id: askTurnId(), kind: "user", text: said });
  if (answeredPain(said, language)) return;
  // The rule-made answer at once: the Path's passage when search finds one, else the plain statement.
  // The passage ends the turn only when the model says none (leg c3c).
  const found = findSearch(said, language);
  if (found) appendAskTurn({ id: askTurnId(), kind: "card", card: found.card });
  else appendAskTurn({ id: askTurnId(), kind: "app", text: i18n.t("ask.model.plain") });
  const model = turnModelState();
  if (model === "loading" || model === "waiting") {
    // The fact, not a promise (review c3b2a L2): nothing asks again when it is ready.
    appendAskTurn({ id: askTurnId(), kind: "app", text: i18n.t("ask.reply.gettingReady") });
    return;
  }
  if (model !== "ready" || askTakeGate() || askTakeNow()) return;
  // A Take, a count-in or a jam take starting stops it, panel open or not.
  const turn = startTurn();
  void choose(turn, said, language, previous, found?.passage ?? null);
}

/**
 * A pain question in English (guardrail 4): the fixed sentence, labelled as
 * general advice, and no model. Only on the model's paths: with the selector
 * on Off the turn is what it was.
 */
function answeredPain(said: string, language: string): boolean {
  if (!proseLang(language) || !asksAboutPain(said)) return false;
  // The app's own fixed sentence, not the model's (review c3c L1): an `app` turn, so no source line
  // says "written by the model on this computer". A rest answer (e2e finding 10): no chip follows it.
  appendAskTurn(restTurn(i18n.t("ask.model.pain")));
  return true;
}

/** Whether a model is ready for prose in this language: what `answerAsk` asks before handing a line here. */
export function proseTurnWanted(language: string): boolean {
  if (IS_MOBILE || !proseLang(language)) return false;
  const snap = getCoachModelSnapshot();
  return snap.state === "ready" && snap.choice !== "off";
}

/**
 * The prose turn where the model does not choose for this language (the
 * choice ships dark: `MODEL_LANGS`) but a model is ready, English only: the
 * player's words, the plain statement at once, then (gate yes) "Looking for
 * more… Stop" and at most one prose call, its answer shown as general advice
 * only when `proseOk` passes it. The same cancels as a choice.
 */
export function answerWithProse(said: string, language: string): void {
  stopModelTurn();
  appendAskTurn({ id: askTurnId(), kind: "user", text: said });
  if (answeredPain(said, language)) return;
  appendAskTurn({ id: askTurnId(), kind: "app", text: i18n.t("ask.model.plain") });
  // Leg c3ce: prose only from a model that may write it (`PROSE_MODELS`: Studio); else the plain statement ends the turn.
  if (!proseEnabled()) return;
  if (getCoachModelSnapshot().state !== "ready" || askTakeGate() || askTakeNow()) return;
  const turn = startTurn();
  void (async () => {
    let started = Date.now();
    let caps: GateCaps | null = null;
    try {
      caps = await getCoachCapabilities();
    } catch {
      caps = null;
    }
    if (live !== turn) return;
    noteProseBackend(caps?.backend);
    if (!proseUsesModel(caps, getCoachModelSnapshot().choice, language, sounding(askToolHost())) || askTakeGate() || askTakeNow()) {
      stopModelTurn();
      return;
    }
    turn.workingId = askTurnId();
    appendAskTurn({ id: turn.workingId, kind: "model" });
    // Leg advw: behind a report the turn waits for the worker; its 8 s count from when it is free.
    const waited = await waitForWorker(turn);
    if (!waited.ok) {
      finish(turn, null);
      return;
    }
    if (waited.modelChanged) {
      // Review advw finding 4: another model, or none, since the gate said yes: ask it again.
      caps = await readCaps();
      if (live !== turn) return;
      noteProseBackend(caps?.backend);
      if (!proseUsesModel(caps, getCoachModelSnapshot().choice, language, sounding(askToolHost())) || askTakeGate() || askTakeNow()) {
        stopModelTurn();
        return;
      }
    }
    started = Date.now();
    const text = await prose(turn, said, null, ASK_DEADLINE_MS - (Date.now() - started));
    finish(turn, text);
  })();
}

/**
 * Whether a model could check an advice entry now, as far as the frontend
 * knows without asking Rust (leg adv9b): a computer, English, a stock tier
 * chosen and ready, no Take, count-in or jam take. The worker's capabilities
 * (`relevanceMay`: a stock model resident, not the router, a GPU backend) are
 * read when the check starts. A run whose checks proved too slow
 * (`relevanceOff`, leg adv9c-c) asks no more.
 */
export function relevanceWanted(language: string): boolean {
  if (IS_MOBILE || !isEnglish(language) || relevanceOff()) return false;
  const snap = getCoachModelSnapshot();
  if (snap.state !== "ready" || snap.choice === "off") return false;
  return !askTakeGate() && !askTakeNow();
}

/**
 * The line the chain ends on when nothing answered (`answerAsk`'s): the plain
 * statement where a model is ready, else the line for where the player is.
 */
export function nothingLine(language: string): string {
  const snap = getCoachModelSnapshot();
  if (!IS_MOBILE && snap.state === "ready" && proseTurnWanted(language)) return i18n.t("ask.model.plain");
  return i18n.t(
    askNothingKey({
      mobile: IS_MOBILE,
      model: snap.state,
      english: isEnglish(language),
      canRunModel: !snap.rows.some((r) => r.why === "noLlm"),
      prose: proseOffered(language),
    }),
  );
}

/**
 * An advice entry the lookup found, checked by the loaded model before it is
 * shown (leg adv9b, `ADVICE_CHECK`): the player's words and "Looking for more…
 * Stop" at once; then the card on a yes, and the honest line on a no, a
 * timeout, `noModel`, an error, an answer that is neither word, Stop, or a
 * new question. With no model that may be asked after all (the router
 * resident, a CPU build, nothing resident), `mode` decides: the card as it is
 * (`when-model`) or the honest line (`required`).
 *
 * Leg adv9c-c: the capabilities are read first, inside a short backstop (L5),
 * and the working line is added only when a check will be sent (L4); a
 * language change mid-check stops the turn, and its honest line is the new
 * language's, never the English card (L3).
 */
export function answerAdviceChecked(said: string, language: string, found: FoundAdvice, mode: AdviceCheck = adviceCheck()): void {
  stopModelTurn();
  appendAskTurn({ id: askTurnId(), kind: "user", text: said });
  const turn = startTurn();
  let lang = language;
  const nothing = (id: string): AskTurn => ({ id, kind: "app", text: nothingLine(lang) });
  // Stop or a new question, with or without the working line: the honest line (`stopModelTurn`).
  turn.onStop = nothing;
  const onLanguage = (next: string): void => {
    if (live !== turn || next === lang) return;
    lang = next;
    stopModelTurn();
  };
  i18n.on("languageChanged", onLanguage);
  turn.off.push(() => i18n.off("languageChanged", onLanguage));
  const settle = (show: boolean): void => {
    if (live !== turn) return;
    live = null;
    for (const off of turn.off) off();
    const shown = (id: string): AskTurn => (show ? { id, kind: "card", card: found.card } : nothing(id));
    if (turn.workingId !== null) settleAskTurn(turn.workingId, shown(turn.workingId));
    else appendAskTurn(shown(askTurnId()));
  };
  void (async () => {
    const caps = await capabilitiesWithin(RELEVANCE_CAPS_BACKSTOP_MS);
    if (live !== turn) return;
    const tier = getCoachModelSnapshot().choice;
    if (!relevanceMay(caps, tier, isEnglish(lang), sounding(askToolHost())) || askTakeGate() || askTakeNow()) {
      settle(advicePlan(mode, false) === "card");
      return;
    }
    turn.workingId = askTurnId();
    appendAskTurn({ id: turn.workingId, kind: "model" });
    // Leg advw: behind a report the check waits for the worker, then gets its whole 2 s; past
    // `ASK_WAIT_MAX_MS` the honest line, as a timeout gave before the wait.
    const waited = await waitForWorker(turn);
    if (!waited.ok) {
      settle(false);
      return;
    }
    if (waited.modelChanged) {
      // Review advw finding 4: another model, or none, since the gate said yes: ask it again. A no
      // ends it as the same no before the wait does (`advicePlan`: the honest line under "required");
      // a Take ends it as a Stop does.
      const again = await capabilitiesWithin(RELEVANCE_CAPS_BACKSTOP_MS);
      if (live !== turn) return;
      if (askTakeGate() || askTakeNow()) {
        stopModelTurn();
        return;
      }
      if (!relevanceMay(again, getCoachModelSnapshot().choice, isEnglish(lang), sounding(askToolHost()))) {
        settle(advicePlan(mode, false) === "card");
        return;
      }
    }
    const request = relevanceRequest(said, found.entry, newChoiceId());
    turn.generationId = request.generationId;
    const { verdict } = await askRelevance(request);
    settle(verdict === "yes");
  })();
}

type Capabilities = Awaited<ReturnType<typeof getCoachCapabilities>>;

/** The worker's capabilities, or null when the read fails (the choice and prose turns' read). */
async function readCaps(): Promise<GateCaps | null> {
  try {
    return await getCoachCapabilities();
  } catch {
    return null;
  }
}

/** The worker's capabilities, or null when the read fails or takes longer than `ms` (review adv9b L5). */
async function capabilitiesWithin(ms: number): Promise<Capabilities | null> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    return await Promise.race([
      getCoachCapabilities().catch(() => null),
      new Promise<null>((resolve) => {
        timer = setTimeout(() => resolve(null), ms);
      }),
    ]);
  } catch {
    return null;
  } finally {
    if (timer !== undefined) clearTimeout(timer);
  }
}

/** A live turn, cancelled by a Take, a count-in or a jam take starting, panel open or not. */
function startTurn(): Live {
  tokens += 1;
  const turn: Live = { token: tokens, generationId: null, workingId: null, off: [], onStop: null };
  live = turn;
  turn.off.push(
    subscribeCoach((event) => {
      if (event.type === "takeStarted") stopModelTurn();
    }),
    onAskTakeStart(() => stopModelTurn()),
  );
  return turn;
}

/**
 * Leg advw: wait until nothing the app started holds the worker. `ok` when it
 * is free and the turn is still live (no Take, count-in or jam take): the
 * caller then runs with its usual budgets counted from now, and when
 * `modelChanged` (a load or an unload came during the wait) reads the
 * capabilities and runs its gate again first. Not `ok` when the
 * turn was stopped or superseded (Stop, another send, a Take: `stopModelTurn`
 * already settled its line) or the wait ran out (`ASK_WAIT_MAX_MS`: the
 * caller ends the turn as a timeout ended it before the wait).
 *
 * Nothing here commits while a Take runs: a Take stops the turn, which ends
 * the wait and clears both timers at once (`turn.off`); the line's timer and
 * the free listener check the Take gates before they touch the thread, and
 * `settleAskTurn` itself holds any change while a Take runs.
 */
type Waited = { ok: boolean; modelChanged: boolean };

function waitForWorker(turn: Live): Promise<Waited> {
  if (!workerHeld()) return Promise.resolve({ ok: live === turn, modelChanged: false });
  return new Promise<Waited>((resolve) => {
    let done = false;
    // A load or an unload already holding the worker started before the listener below (second read, finding 3).
    let modelChanged = workerHeldByModelChange();
    let lineTimer: ReturnType<typeof setTimeout> | undefined;
    let maxTimer: ReturnType<typeof setTimeout> | undefined;
    let freeTimer: ReturnType<typeof setTimeout> | undefined;
    const offs: Array<() => void> = [];
    const taken = (): boolean => askTakeGate() || askTakeNow();
    const end = (ok: boolean): void => {
      if (done) return;
      done = true;
      clearTimeout(lineTimer);
      clearTimeout(maxTimer);
      clearTimeout(freeTimer);
      for (const off of offs) off();
      resolve({ ok, modelChanged });
    };
    // Idempotent: safe to leave in `turn.off` once the wait is over.
    turn.off.push(() => end(false));
    // Review advw finding 4: a load or an unload during the wait; the caller reads the gate again.
    offs.push(onWorkerModelChange(() => (modelChanged = true)));
    offs.push(
      onWorkerFree(() => {
        // Review advw finding 5: one macrotask later, in case another job took the worker in the
        // same tick (a summary started as the note settled): then keep waiting, same deadline.
        clearTimeout(freeTimer);
        freeTimer = setTimeout(() => {
          freeTimer = undefined;
          if (live !== turn || taken()) {
            end(false);
            return;
          }
          if (workerHeld()) return;
          if (turn.waitingShown && turn.workingId !== null) {
            // The worker let go: back to "Looking for more…" while the turn itself runs.
            turn.waitingShown = false;
            settleAskTurn(turn.workingId, { id: turn.workingId, kind: "model" });
          }
          end(true);
        }, 0);
      }),
    );
    lineTimer = setTimeout(() => {
      lineTimer = undefined;
      if (live !== turn || turn.workingId === null || !workerHeld() || taken()) return;
      turn.waitingShown = true;
      settleAskTurn(turn.workingId, { id: turn.workingId, kind: "model", waiting: true });
    }, ASK_WAIT_LINE_MS);
    maxTimer = setTimeout(() => end(false), ASK_WAIT_MAX_MS);
  });
}

/**
 * The one prose call of a turn, with what is left of its 8 s. Null when there
 * is too little time, a Take gate says no, the call is superseded, or the
 * guard refuses what came back.
 */
async function prose(turn: Live, said: string, passage: string | null, leftMs: number): Promise<string | null> {
  if (leftMs < PROSE_MIN_MS || live !== turn || askTakeGate() || askTakeNow()) return null;
  const request = proseRequest(said, passage, newChoiceId(), leftMs);
  turn.generationId = request.generationId;
  const text = await askModelProse(request);
  return live === turn ? text : null;
}

/** The turn ends: the working line becomes the general advice, or goes. Dropped when superseded. */
function finish(turn: Live, text: string | null): void {
  if (live !== turn) return;
  live = null;
  for (const off of turn.off) off();
  if (turn.workingId !== null) settleAskTurn(turn.workingId, text ? { id: turn.workingId, kind: "coach", text } : "gone");
}

function sounding(host: CoachToolHost | null): boolean {
  if (!host) return true;
  try {
    return host.sounding() !== null;
  } catch {
    return true;
  }
}

function names(read: () => unknown): string[] {
  try {
    const list = read();
    return Array.isArray(list) ? list.map((x: { name?: unknown }) => (typeof x?.name === "string" ? x.name : "")).filter(Boolean) : [];
  } catch {
    return [];
  }
}

/** One read of a list, or none when it throws. */
function once(read: () => unknown): unknown {
  try {
    return read();
  } catch {
    return [];
  }
}

/** Each saved jam's name by its id, from the same element (pol5 review 2, finding 1). */
function namesById(list: unknown): Map<string, string> {
  const out = new Map<string, string>();
  if (!Array.isArray(list)) return out;
  for (const x of list as { id?: unknown; name?: unknown }[]) {
    if (typeof x?.id === "string" && x.id) out.set(x.id, typeof x.name === "string" ? x.name : "");
  }
  return out;
}

/**
 * What the typed words name among the Paths, Steps and Exercises (leg pg1),
 * in the scope the runner resolves each in (`pathForStep`: the Path open, else
 * every Path). The same `namedFacts` the eval and the training data use.
 */
function namedHere(said: string, language: string, host: CoachToolHost, ctx: NonNullable<ReturnType<typeof askToolContext>>): NamedFacts {
  try {
    const openPath = host.pathsAt().pathId ?? ctx.path?.id ?? null;
    return namedFacts(said, host.paths(), commandTableFor(language), openPath);
  } catch {
    return {};
  }
}

async function choose(turn: Live, said: string, language: string, previous: string | null, passage: string | null): Promise<void> {
  let started = Date.now();
  let caps: GateCaps | null = null;
  try {
    caps = await getCoachCapabilities();
  } catch {
    caps = null;
  }
  if (live !== turn) return;
  const host = askToolHost();
  const ctx = askToolContext();
  const facts = askCommandFacts();
  let tier = getCoachModelSnapshot().choice;
  if (!host || !ctx || !facts || !asksUseModel(caps, tier, language, sounding(host)) || askTakeGate() || askTakeNow()) {
    stopModelTurn();
    return;
  }
  let tempo: number | null = null;
  try {
    const now = facts.tempo ? host.tempo() : null;
    tempo = typeof now === "number" ? now : null;
  } catch {
    tempo = null;
  }
  const jams = once(() => host.jams());
  const request = choiceRequest(
    said,
    choiceFactsFrom(
      ctx,
      { view: facts.view, possible: facts.possible, tempo },
      { jams: names(() => jams), jamNames: namesById(jams), presets: names(() => host.presets()), named: namedHere(said, language, host, ctx) },
    ),
    newChoiceId(),
    previous,
  );
  turn.workingId = askTurnId();
  appendAskTurn({ id: turn.workingId, kind: "model" });
  // Leg advw: behind a report the turn waits for the worker (the facts above are the ones the
  // question was asked about); its 8 s, the choice's and the check's, count from when it is free.
  const waited = await waitForWorker(turn);
  if (!waited.ok) {
    finish(turn, null);
    return;
  }
  if (waited.modelChanged) {
    // Review advw finding 4: another model, or none, since the gate said yes: read it again (the
    // request itself does not depend on the model); a no ends the turn as a Stop ends it.
    caps = await readCaps();
    if (live !== turn) return;
    tier = getCoachModelSnapshot().choice;
    if (!asksUseModel(caps, tier, language, sounding(askToolHost())) || askTakeGate() || askTakeNow()) {
      stopModelTurn();
      return;
    }
  }
  started = Date.now();
  turn.generationId = request.generationId;
  const { choice } = await askModelChoice(request);
  // Superseded (another send, Stop, a Take, the panel gone): dropped. Its working line went with the cancel.
  if (live !== turn) return;
  if (choice.kind === "advice" && adviceAnswers(language)) {
    // Dark (leg adv2, `ADVICE_OFFERED`): the authored entry the same lookup finds on the player's own
    // words, never the model's words and no prose call. No entry: the working line goes and the
    // rule-made answer above it stands.
    // Leg adv9b: the entry is checked by the model first (`ADVICE_CHECK`), with what is left of the
    // turn's 8 s; anything but a yes, and the working line goes as it does for no entry.
    const found = findAdviceEntry(said, language);
    const plan = found ? advicePlan(adviceCheck(), relevanceMay(caps, tier, isEnglish(language), sounding(host))) : "nothing";
    let show = plan === "card";
    if (found && plan === "check") {
      const left = Math.min(RELEVANCE_DEADLINE_MS, ASK_DEADLINE_MS - (Date.now() - started));
      if (left >= RELEVANCE_MIN_MS && !askTakeGate() && !askTakeNow()) {
        const request = relevanceRequest(said, found.entry, newChoiceId(), left);
        turn.generationId = request.generationId;
        show = (await askRelevance(request)).verdict === "yes";
        if (live !== turn) return;
      }
    }
    live = null;
    for (const off of turn.off) off();
    settleAskTurn(turn.workingId, found && show ? { id: turn.workingId, kind: "card", card: found.card } : "gone");
    return;
  }
  if (choice.kind === "advice") {
    // One choice and at most one prose call, inside the same 8 s (leg c3c). English only; the
    // working line stays through both, and its Stop stops whichever runs. With a model that may not
    // write prose (leg c3ce, `PROSE_MODELS`) "advice" is read as "none": `proseUsesModel` says no and the working line goes.
    const ok = proseLang(language) && proseUsesModel(caps, tier, language, sounding(host));
    finish(turn, ok ? await prose(turn, said, passage, ASK_DEADLINE_MS - (Date.now() - started)) : null);
    return;
  }
  live = null;
  for (const off of turn.off) off();
  settleAskTurn(turn.workingId, turnFor(turn.workingId, choice) ?? "gone");
}

/** What the model chose, as the turn that replaces the working line; null adds nothing. */
function turnFor(id: string, choice: ModelChoice): AskTurn | null {
  try {
    if (choice.kind === "call") {
      const body = modelCallBody(choice.call);
      return body ? { id, kind: "tool", body } : null;
    }
    if (choice.kind === "card") {
      if (!askToolContext()) return null;
      return { id, kind: "card", card: cardBodyFor({ tool: choice.card, args: choice.args }) };
    }
  } catch {
    return null;
  }
  return null;
}

/** Tests only. */
export function __resetModelTurnForTests(): void {
  if (live) for (const off of live.off) off();
  live = null;
}
