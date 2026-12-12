/**
 * Ask with the coach model Off (leg w3-askoff; DECISIONS.md, rounds 1 and 2).
 *
 * Everything here runs only while `askModelOff(language)`: no model turn is
 * wanted for this language and no prose model is ready. With a model selected
 * nothing here runs and Ask is what it was.
 *
 * Two places, as the tech review set them (round 2, condition 1):
 *
 * - `answerTyped` (askTyped.ts), right after the router's switch and before
 *   the next answerer: the router's tempo and loop calls in a Session
 *   (`answerOffCall`: "slower" and "60 bpm" act at once on a Take's ready
 *   screen; off the ladder, Ask's own proposal to the nearest end; a loop bar
 *   past the Exercise's end, the loop proposal with the fold said), then the
 *   sentence rules (`answerOffRule`: a complaint offers Slower / Faster; a bare
 *   "start" plays the Take; "what next"; Today's "what should I learn"; "how
 *   do I get faster").
 * - `answerAsk`'s non-model branch (useCoachPanel.ts), after the rules and
 *   search said nothing: the looser help matcher, the Path/Step pointer, then
 *   the fallback that says what works (`answerOffAsk`).
 */
import type { TFunction } from "i18next";
import { IS_MOBILE } from "../../platform";
import { getCoachModelSnapshot } from "../../hooks/coachLoader";
import { commandTableFor, type CommandTable } from "../../coach/ask/commandTable";
import { helpCard, helpForScreen, helpKey } from "../../coach/ask/help";
import { matchHelpOff } from "../../coach/ask/helpOff";
import { isStartVerbAlone, matchOffRule, type OffFacts, type OffPlace } from "../../coach/ask/offRules";
import { barAsked, exampleRung, tempoAsked } from "../../coach/ask/offSession";
import { matchPointers, topicExample, type Pointer } from "../../coach/ask/pointer";
import type { CoachContext } from "../../coach/context";
import { line, takeRunning, type ToolCall } from "../../coach/tools/types";
import type { PathDoc } from "../../paths/format";
import { isSubscribed } from "../../session/progress";
import { pathTracks } from "../../session/tracks";
import { loopBars } from "../../session/runner";
import { askCard } from "./askCards";
import { askNothingKey, type AskWhere } from "./askEmpty";
import { modelTurnWanted, proseTurnWanted } from "./askModelTurn";
import { appendAskTurn, appendAskTurnAfterTake, askTurnId } from "./askStore";
import {
  askToolContext,
  askToolHost,
  onAskTakeStart,
  onAskToolView,
  pressChip,
  proposeLocalRung,
  runAskCall,
  runAskCallWithFacts,
  setRungAtOnce,
  writeFactLine,
} from "./askTools";

/** The one predicate (DECISIONS "Scope and gating"): no model turn wanted, and no prose model ready. */
export function askModelOff(language: string): boolean {
  if (modelTurnWanted(language)) return false;
  return !(!IS_MOBILE && getCoachModelSnapshot().state === "ready" && proseTurnWanted(language));
}

function isEnglish(language: string): boolean {
  return language === "en" || language.startsWith("en-");
}

/** Where the player is, as the off rules read it. */
export function offPlace(ctx: CoachContext | null): OffPlace {
  if (!ctx) return "elsewhere";
  if (ctx.screen === "today") return "today";
  if (ctx.screen !== "session" || !ctx.run || !ctx.exercise) return "elsewhere";
  if (ctx.run.phase === "ready") return "sessionReady";
  if (ctx.run.phase === "result") return "sessionResult";
  return "elsewhere";
}

function offFacts(ctx: CoachContext | null): OffFacts {
  const place = offPlace(ctx);
  return { place, tempoSettable: place === "sessionReady" || place === "sessionResult" };
}

// ---------------------------------------------------------------------------
// After the router: its tempo and loop calls in a Session
// ---------------------------------------------------------------------------

/** A number with its unit typed ("60 bpm", "60bpm"): a command; a bare "60" stays a proposal. */
function saidWithUnit(said: string, table: CommandTable): boolean {
  const text = said.normalize("NFKC").toLowerCase();
  return (table.units.bpm ?? []).some((unit) => {
    const u = unit.normalize("NFKC").toLowerCase().replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    return new RegExp(`\\d\\s*${u}`).test(text);
  });
}

/**
 * The router made a call; in a Session, model off, its tempo and loop calls
 * are answered here (true: answered, turns written). Anything else, or
 * anything not good here, is false and the call runs as before.
 */
export function answerOffCall(call: ToolCall, said: string, language: string): boolean {
  if (!askModelOff(language)) return false;
  const ctx = askToolContext();
  const host = askToolHost();
  const place = offPlace(ctx);
  // "slower" where no tempo moves (Today, the Paths, Progress): what a rung is and where Slower moves it, not
  // "not on this screen" (the eval's tempo-slower-today; DECISIONS "Outside a place where tempo can be set").
  if (call.tool === "set_tempo" && ctx && NO_TEMPO_SCREENS.has(ctx.screen)) {
    writeRungHelp(said);
    return true;
  }
  if (!ctx || !host || !ctx.run || !ctx.exercise || (place !== "sessionReady" && place !== "sessionResult")) return false;
  if (takeRunning(ctx)) return false;
  const ready = place === "sessionReady";
  const exercise = ctx.exercise;
  const now = ctx.run.bpm;
  if (call.tool === "set_tempo") {
    const direction = call.args.direction;
    if (direction === "slower" || direction === "faster") {
      // Typed "slower" on the ready screen is the Slower chip's press: at once, with its Undo.
      if (!ready) return false;
      pressChip({ tool: "set_tempo", args: { direction } }, said);
      return true;
    }
    const bpm = typeof call.args.bpm === "number" ? call.args.bpm : Number(call.args.bpm);
    if (!Number.isFinite(bpm)) return false;
    const asked = tempoAsked(exercise, now, bpm);
    if (asked.kind === "off") {
      const fact = line("coachTools.why.notNow.tempoRange", { min: asked.min, max: asked.max });
      if (asked.nearest === now) writeFactLine(fact, said);
      else proposeLocalRung({ from: now, to: asked.nearest, exerciseId: exercise.id }, said, [fact]);
      return true;
    }
    if (asked.kind !== "onLadder" || asked.steps === 0) return false;
    const table = commandTableFor(language);
    const typedCommand = ready && !!table && saidWithUnit(said, table);
    if (Math.abs(asked.steps) === 1) {
      if (!typedCommand) return false;
      pressChip({ tool: "set_tempo", args: { direction: asked.steps < 0 ? "slower" : "faster" } }, said);
      return true;
    }
    const rung = { from: now, to: asked.bpm, exerciseId: exercise.id };
    if (typedCommand && setRungAtOnce(rung, said)) return true;
    // A bare number, or a result screen: Ask's own proposal, one press.
    proposeLocalRung(rung, said);
    return true;
  }
  if (call.tool === "loop_bars") {
    const from = typeof call.args.from === "number" ? call.args.from : Number(call.args.from);
    const to = call.args.to === undefined ? from : Number(call.args.to);
    if (!Number.isInteger(from) || to !== from) return false;
    const bar = barAsked(exercise, from);
    if (bar.kind !== "folds") return false;
    runAskCallWithFacts(call, said, [line("coachTools.why.loopWraps", { count: bar.count, asked: bar.asked, bar: bar.bar })]);
    return true;
  }
  return false;
}

/** The screens with no tempo of their own (the Session's is in the Session; the tools' on their screens). */
const NO_TEMPO_SCREENS: ReadonlySet<string> = new Set(["today", "paths", "path", "step", "progress"]);

/** The tempo help entry, for a tempo asked where none moves. */
function writeRungHelp(said: string): void {
  appendAskTurn({ id: askTurnId(), kind: "user", text: said.trim() });
  appendAskTurn({ id: askTurnId(), kind: "card", card: helpCard(line(helpKey("word.rung"))) });
}

// ---------------------------------------------------------------------------
// After the router: the sentence rules
// ---------------------------------------------------------------------------

/** A typed "start" waiting for its Take to really start: only then is its record written. */
let pendingStart: { said: string; title: string; bpm: number; until: number; off: () => void } | null = null;

/**
 * How long a typed "start" waits for its Take (the input switching on first, then the count-in). A start that
 * has not become a Take by then (the count-in cancelled, the input refused) is forgotten, so a Take started by
 * hand later is never recorded as the typed one.
 */
export const START_WAIT_MS = 15_000;

function clearPendingStart(): void {
  pendingStart?.off();
  pendingStart = null;
}

/** Tests: forget a typed "start" that never became a Take. */
export function __resetAskOffForTests(): void {
  clearPendingStart();
  topicCache.clear();
}

function askedToStart(said: string, ctx: CoachContext): boolean {
  const host = askToolHost();
  const exercise = ctx.exercise;
  if (!host || !exercise || !ctx.run) return false;
  clearPendingStart();
  const record = { said, title: exercise.title, bpm: ctx.run.bpm, until: Date.now() + START_WAIT_MS };
  // The record is written once the Take has really started (DECISIONS "start"), held with
  // everything of Ask until it is over. Bound to this one start: the view or the step moving, a later
  // typed line or the wait running out forgets it (`clearPendingStart`).
  const offView = onAskToolView(() => clearPendingStart());
  const offTake = onAskTakeStart(() => {
    const pending = pendingStart;
    if (!pending) return;
    pendingStart = null;
    pending.off();
    if (Date.now() > pending.until) return;
    appendAskTurnAfterTake({ id: askTurnId(), kind: "user", text: pending.said });
    appendAskTurnAfterTake({
      id: askTurnId(),
      kind: "tool",
      body: { kind: "receipt", receipt: line("coachTools.receipt.playExercise", { title: pending.title, bpm: pending.bpm }), undo: null },
    });
  });
  pendingStart = {
    ...record,
    off: () => {
      offView();
      offTake();
    },
  };
  let done: string;
  try {
    done = host.pressStart();
  } catch {
    done = "failed";
  }
  if (done !== "done") {
    clearPendingStart();
    return false;
  }
  return true;
}

/**
 * The model-off sentence rules (`offRules.ts`), where the player is; true when
 * one answered (its turns written). English, except a bare start verb.
 */
export function answerOffRule(said: string, language: string): boolean {
  // A new sentence: a typed "start" that has not become a Take is forgotten.
  clearPendingStart();
  if (!askModelOff(language)) return false;
  const ctx = askToolContext();
  const facts = offFacts(ctx);
  const table = commandTableFor(language);
  const rule = isEnglish(language) ? matchOffRule(said, facts) : isStartVerbAlone(said, table) ? ({ kind: "start" } as const) : null;
  if (!rule || !ctx) return false;
  switch (rule.kind) {
    case "tempo":
      if (rule.offer) {
        runAskCall({ tool: "set_tempo", args: { direction: rule.direction } }, said);
        return true;
      }
      // Nothing to slow here: what a rung is, and that Slower moves it in a Session.
      writeRungHelp(said);
      return true;
    case "start":
      // Only the bare word, only on a Take's ready screen ("go to X" was the router's).
      return facts.place === "sessionReady" && askedToStart(said.trim(), ctx);
    case "next":
      if (facts.place === "sessionReady" || facts.place === "sessionResult") {
        askCard({ tool: "plan_next", args: {} }, said);
        return true;
      }
      if (facts.place === "today") {
        runAskCall({ tool: "start_today", args: {} }, said);
        return true;
      }
      return false;
    case "begin":
      if (facts.place !== "today") return false;
      runAskCall({ tool: "start_today", args: {} }, said);
      return true;
    case "try":
      if (facts.place !== "sessionReady" && facts.place !== "sessionResult") return false;
      askCard({ tool: "exercise_try", args: {} }, said);
      return true;
    case "whyFail":
      if (facts.place !== "sessionResult") return false;
      askCard({ tool: "pass_mark_distance", args: {} }, said);
      return true;
    case "loopSlipped": {
      // The bars the Session's own loop button offers (`loopOffer` → `loopBars`): the bar or two the last
      // graded Take of this Exercise named.
      if ((facts.place !== "sessionReady" && facts.place !== "sessionResult") || !ctx.run || !ctx.exercise) return false;
      const exercise = ctx.exercise;
      const last = [...ctx.run.outcomes].reverse().find((o) => o.exerciseId === exercise.id);
      const bars = last && last.ungraded === undefined && last.spot ? loopBars(last.spot.patternBars, exercise.bars) : null;
      if (!bars) return false;
      runAskCall({ tool: "loop_bars", args: { from: bars.fromBar, to: bars.toBar } }, said);
      return true;
    }
    case "backTo":
      if ("bpm" in rule) {
        // Only a number with its unit acts at once (DECISIONS "Session"): "back to 70 bpm" does; a bare
        // "back to 70" is the one-press proposal, as the router's own "70" is.
        const call: ToolCall = { tool: "set_tempo", args: { bpm: rule.bpm } };
        if (!answerOffCall(call, said, language)) runAskCall(call, said);
        return true;
      }
      // The way any typed "go to Today" goes: through the runner, at once (a `go` tool).
      runAskCall({ tool: "go_to", args: { screen: rule.screen } }, said);
      return true;
  }
}

// ---------------------------------------------------------------------------
// answerAsk's non-model branch: help, the pointer, the fallback
// ---------------------------------------------------------------------------

/** One pointer as Ask keeps it in a turn. */
export type PointerItem = Pick<Pointer, "kind" | "pathId" | "pathTitle" | "step" | "stepTitle" | "quote">;

/** The Paths in the Paths screen's order (`pathTracks`). */
function screenOrder(paths: readonly PathDoc[]): PathDoc[] {
  return pathTracks(paths).flatMap((t) => t.paths);
}

/** `{{topic}}`, fixed for the app run per language (DECISIONS round 2). */
const topicCache = new Map<string, string | null>();

export function offTopic(paths: readonly PathDoc[], ctx: CoachContext | null, language: string): string | null {
  if (topicCache.has(language)) return topicCache.get(language) ?? null;
  const ordered = screenOrder(paths);
  const progress = ctx?.progress;
  const followed = progress ? ordered.filter((p) => isSubscribed(progress, p.id) && progress.states.some((s) => s.pathId === p.id)).map((p) => p.id) : [];
  // An unfollowed Path that finds itself; else any Path that does; else none (`offPlain`).
  const topic = topicExample(ordered, followed, language) ?? topicExample(ordered, [], language);
  if (paths.length > 0) topicCache.set(language, topic);
  return topic;
}

/** The fallback's words (DECISIONS "Fallback"; the hint under `askNothingKey`'s exact `offer` test). */
export function offFallbackText(t: TFunction, where: AskWhere, ctx: CoachContext | null, paths: readonly PathDoc[], language: string): string {
  const nothing = askNothingKey(where);
  // While the model is loading the existing "getting ready" line stays.
  if (nothing === "ask.reply.gettingReady") return t(nothing);
  const topic = offTopic(paths, ctx, language);
  const place = offPlace(ctx);
  const rung = (place === "sessionReady" || place === "sessionResult") && ctx?.exercise && ctx.run ? exampleRung(ctx.exercise, ctx.run.bpm) : null;
  const first =
    topic === null
      ? t("help.ui.reply.offPlain")
      : rung !== null
        ? t("help.ui.reply.offSession", { topic, bpm: rung })
        : t("help.ui.reply.off", { topic });
  return nothing === "help.ui.reply.local" ? `${first} ${t("help.ui.reply.offModelHint")}` : first;
}

/**
 * The non-model branch's answer, model off, the player's turn already
 * written: the looser help matcher (English), the pointer, or the fallback.
 */
export function answerOffAsk(q: string, t: TFunction, where: AskWhere, language: string): void {
  const ctx = askToolContext();
  const host = askToolHost();
  let paths: readonly PathDoc[] = [];
  try {
    paths = host?.paths() ?? [];
  } catch {
    paths = [];
  }
  if (isEnglish(language)) {
    const id = matchHelpOff(q, { here: ctx ? helpForScreen(ctx) : null });
    if (id) {
      appendAskTurn({ id: askTurnId(), kind: "card", card: helpCard(line(helpKey(id))) });
      return;
    }
  }
  let pointers: Pointer[] = [];
  try {
    pointers = matchPointers(q, paths, language);
  } catch {
    pointers = [];
  }
  if (pointers.length > 0) {
    appendAskTurn({
      id: askTurnId(),
      kind: "pointer",
      pointers: pointers.map(({ kind, pathId, pathTitle, step, stepTitle, quote }) => ({ kind, pathId, pathTitle, step, stepTitle, quote })),
    });
    return;
  }
  appendAskTurn({ id: askTurnId(), kind: "app", text: offFallbackText(t, where, ctx, paths, language), canDo: true });
}

/** What a pointer's button (or an "Also" link) runs: the existing open_step / open_path call. */
export function pointerCall(p: PointerItem): ToolCall {
  return p.step !== undefined ? { tool: "open_step", args: { path: p.pathTitle, step: p.step } } : { tool: "open_path", args: { path: p.pathTitle } };
}
