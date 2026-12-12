/**
 * Test-only: the "Ask with the coach model Off" evaluation's item shape and
 * its judge (leg w3-askoff). Not imported by the app.
 *
 * An item is what a player types, where, and what a good answer is
 * (`set.en.json`). The judge reads the Ask turns the REAL chain wrote for it
 * (`answerTyped` with the rule answerers plugged in as AskPanel plugs them,
 * then `answerAsk` with no model) and the host calls that changed something,
 * and gives one verdict:
 *
 * - `good`: the answer the item expects (a command run or proposed as one
 *   press; the help entry; a passage of the right Path, and Step when named;
 *   the fact card; "that one is yours" for the item);
 * - `pointer`: not the answer, but the right place named with a way to open
 *   it: a press that opens the right Path or Step (a proposal, a receipt or a
 *   "Which one?" choice), a passage of the right Path from another Step, or a
 *   refusal whose choices hold the expected call;
 * - `fallback`: no answer: the plain "Nothing in your Takes…" line (or any
 *   `app` turn that is not a "what Ask can do" turn), or nothing written;
 * - `wrong-answer`: something was said that does not answer it (another
 *   card, help entry or passage; a refusal of the right tool with no press
 *   for the asked value; a refusal of another);
 * - `wrong-command`: a different tool call proposed (or offered as a choice);
 * - `wrong-action`: a tool call RAN at once (a receipt, or a host member that
 *   changes something was called) and it is not the expected one.
 *
 * Strict on purpose: a card of another shape is wrong even when near; a
 * passage of another Path is wrong even when it mentions the word.
 *
 * ## Where a later implementation plugs in (small changes)
 *
 * - A new "pointer" turn kind (say `{ kind: "pointer", pathId, stepId }`):
 *   teach `pointerOf` below to read it; it is already ranked as `pointer`
 *   (or `good` when the item expects a path and `POINTER_IS_GOOD_FOR_PATH`
 *   is set true by the leg that decides a pointer answers a topic question).
 * - A new "what Ask can do" fallback turn: make `isCanDoTurn` recognise it.
 *   For a `fallback` item it is then `good`; anywhere else it is still
 *   `fallback` (an honest no, not an answer).
 * - A new turn kind nobody taught the judge is `wrong-answer` and its kind is
 *   shown in the report's "got" column, so it cannot pass unseen.
 */
import type { AskTurn } from "../../../containers/coach/askStore";
import type { HostCall } from "../../tools/fakeHost";
import type { ToolArgs, ToolCall } from "../../tools/types";
import type { OffSituation } from "./world";

export type OffExpect =
  | { kind: "command"; tool: string; args?: ToolArgs; noTool?: true }
  | { kind: "help"; id: string }
  | { kind: "path"; path: string | readonly string[]; step?: number }
  | { kind: "card"; shape: string | readonly string[] }
  | { kind: "fallback" }
  | { kind: "yours"; item: string };

export type OffItem = {
  id: string;
  text: string;
  situation: OffSituation;
  expect: OffExpect;
  /** Other answers that are as good (a card that ends in the expected proposal). */
  alsoGood?: readonly OffExpect[];
  good: string;
  /** Who it comes from: `review` (a reviewer's phrase), `player`, `trap` (must not act). */
  source: "review" | "player" | "trap";
};

export const VERDICTS = ["good", "pointer", "fallback", "wrong-answer", "wrong-command", "wrong-action"] as const;
export type Verdict = (typeof VERDICTS)[number];

/** How a call was met: run at once, proposed for a press, offered as a choice, or none. */
export type CallMode = "ran" | "proposed" | "choice" | "none";

export type Judged = { verdict: Verdict; got: string; mode: CallMode };

/**
 * Set true by leg w3-askoff: its pointer turn names the place, quotes the place's own goal and opens it in one
 * press, so a pointer to the expected Path (and Step, when one is expected) answers the topic. A pointer to the
 * expected Path at another Step stays `pointer`; to another Path it is wrong.
 */
export const POINTER_IS_GOOD_FOR_PATH = true;

/** A "what Ask can do" turn: the model-off fallback (leg w3-askoff, `askOff.ts`), an `app` turn marked `canDo`. */
export function isCanDoTurn(turn: AskTurn): boolean {
  return turn.kind === "app" && turn.canDo === true;
}

/** The pointer turn (leg w3-askoff): its first place, the card; the "Also" links do not count. */
export function pointerOf(turn: AskTurn): { pathId: string; stepOrder?: number } | null {
  if (turn.kind !== "pointer") return null;
  const first = turn.pointers[0];
  return first ? { pathId: first.pathId, ...(first.step !== undefined ? { stepOrder: first.step } : {}) } : null;
}

/**
 * A host member Ask called without the runner (leg w3-askoff: a typed "start" plays the Take, a typed tempo
 * several rungs away is set at once), as the call it stands for. Null for any other member.
 */
function hostCallOf(change: HostCall): ToolCall | null {
  switch (change.member) {
    case "pressStart":
      return { tool: "start_take", args: {} };
    case "setRung":
      return { tool: "set_tempo", args: { bpm: change.args[0] as number } };
    case "nudgeTempo":
      return { tool: "set_tempo", args: { direction: change.args[0] as string } };
    default:
      return null;
  }
}

/** The help key a help id stands for (`tuning`: the tuning line, which is drawn as a help card). */
function helpKeyOf(id: string): string {
  return id === "tuning" ? "help.tuning.none" : `help.entry.${id}`;
}

function argsMatch(want: ToolArgs | undefined, got: ToolArgs): boolean {
  if (!want) return true;
  return Object.entries(want).every(([k, v]) => String(got[k]) === String(v));
}

function callMatches(expect: OffExpect, call: ToolCall): boolean {
  return expect.kind === "command" && call.tool === expect.tool && argsMatch(expect.args, call.args);
}

/**
 * What a proposal's own line says it will do, against what was asked: the
 * press is what the player reads, not the call's arguments. `loop_bars`
 * "Loop bar 1" for "loop bar 3" (a two-bar pattern's bar 3, folded) and a
 * tempo proposal to another tempo are not the asked change.
 */
function proposalSaysAsked(expect: OffExpect, values: Readonly<Record<string, unknown>>): boolean {
  if (expect.kind !== "command" || !expect.args) return true;
  const want = expect.args;
  if (expect.tool === "loop_bars" && want.from !== undefined) {
    const from = values.bar ?? values.from;
    const to = values.bar ?? values.to;
    return String(from) === String(want.from) && String(to) === String(want.to ?? want.from);
  }
  if (expect.tool === "set_tempo" && want.bpm !== undefined && values.to !== undefined) return String(values.to) === String(want.bpm);
  return true;
}

/**
 * A loop proposal for a folded bar whose first fact line says the fold, of the bar asked ("This Exercise is 2
 * bars long, so bar 3 is bar 1 again."): it says plainly what was asked (the item's own "good").
 */
function factSaysFold(expect: OffExpect, facts: readonly { key: string; values: Readonly<Record<string, unknown>> }[]): boolean {
  if (expect.kind !== "command" || expect.tool !== "loop_bars" || !expect.args || expect.args.from === undefined) return false;
  if (expect.args.to !== undefined && String(expect.args.to) !== String(expect.args.from)) return false;
  return facts.some((f) => f.key === "coachTools.why.loopWraps" && String(f.values.asked) === String(expect.args!.from));
}

const pathsOf = (e: Extract<OffExpect, { kind: "path" }>): readonly string[] => (typeof e.path === "string" ? [e.path] : e.path);
const shapesOf = (e: Extract<OffExpect, { kind: "card" }>): readonly string[] => (typeof e.shape === "string" ? [e.shape] : e.shape);

/** A `go` call that opens this Path (and Step): a pointer for a path item. */
function opensPath(expect: OffExpect, call: ToolCall, paths: readonly { id: string; title: string }[]): boolean {
  if (expect.kind !== "path") return false;
  if (call.tool !== "open_path" && call.tool !== "open_step") return false;
  const named = String(call.args.path ?? "").toLowerCase();
  return pathsOf(expect).some((id) => {
    const title = paths.find((p) => p.id === id)?.title.toLowerCase() ?? id;
    return named === id || named === title || (named !== "" && title.includes(named));
  });
}

type Seen =
  | { kind: "receipt"; call: ToolCall | null; key: string }
  | { kind: "proposal"; call: ToolCall; key: string; values: Readonly<Record<string, unknown>>; facts: readonly { key: string; values: Readonly<Record<string, unknown>> }[] }
  | { kind: "hostRan"; call: ToolCall }
  | { kind: "refusal"; key: string; choices: readonly ToolCall[] }
  | { kind: "yours"; item: string }
  | { kind: "card"; shape: string | null; key: string; pathId?: string; step?: number }
  | { kind: "app"; canDo: boolean; text: string }
  | { kind: "pointer"; pathId: string; stepOrder?: number }
  | { kind: "other"; what: string };

/**
 * A receipt's own call, by its key and values, when the router named none (leg w3-askoff: a typed "go back to
 * 70" or "back to Today" is answered by Ask's off rules, after the router). Only receipts that say what changed.
 */
function receiptCall(key: string, values: Readonly<Record<string, unknown>>): ToolCall | null {
  switch (key) {
    case "coachTools.receipt.setTempo":
      return { tool: "set_tempo", args: { bpm: values.to as number } };
    case "coachTools.receipt.goTo":
      return { tool: "go_to", args: { screen: values.screen as string } };
    default:
      return null;
  }
}

/** The turns after the player's, as plain facts. `routed`: the call the router made (a receipt names no tool). */
function seenOf(turns: readonly AskTurn[], routed: ToolCall | null): Seen[] {
  const out: Seen[] = [];
  for (const turn of turns) {
    if (turn.kind === "user" || turn.kind === "divider") continue;
    const pointer = pointerOf(turn);
    if (pointer) {
      out.push({ kind: "pointer", ...pointer });
      continue;
    }
    if (turn.kind === "tool") {
      const body = turn.body;
      if (body.kind === "receipt") out.push({ kind: "receipt", call: routed ?? receiptCall(body.receipt.key, body.receipt.values), key: body.receipt.key });
      else if (body.kind === "proposal") {
        out.push({ kind: "proposal", call: { tool: body.proposal.tool, args: body.proposal.args }, key: body.proposal.line.key, values: body.proposal.line.values, facts: body.facts ?? [] });
      }
      else if (body.kind === "refusal") out.push({ kind: "refusal", key: body.line.key, choices: body.choices.map((c) => c.call) });
      else out.push({ kind: "yours", item: body.item });
      continue;
    }
    if (turn.kind === "card") {
      const card = turn.card;
      if (card.shape === null) {
        out.push({ kind: "card", shape: null, key: card.line.key });
        continue;
      }
      const source = card.source as { kind: string; pathId?: string; step?: number };
      const key = card.shape === "search" ? (card.lines[card.lines.length - 1]?.key ?? "") : (card.lines[0]?.key ?? "");
      out.push({
        kind: "card",
        shape: card.shape,
        key,
        ...(source?.kind === "path" ? { pathId: source.pathId, step: source.step } : {}),
      });
      continue;
    }
    if (turn.kind === "app") {
      out.push({ kind: "app", canDo: isCanDoTurn(turn), text: turn.text });
      continue;
    }
    out.push({ kind: "other", what: turn.kind });
  }
  return out;
}

const short = (call: ToolCall | null): string => (call ? `${call.tool}${Object.keys(call.args).length ? JSON.stringify(call.args) : ""}` : "?");

function describe(s: Seen): string {
  switch (s.kind) {
    case "receipt":
      return `ran ${short(s.call)} (${s.key})`;
    case "proposal": {
      const shown = Object.entries(s.values).filter(([k]) => ["bar", "from", "to", "bpm", "minutes"].includes(k));
      return `proposed ${short(s.call)}${shown.length ? ` "${s.key.replace("coachTools.propose.", "")} ${shown.map(([k, v]) => `${k}=${String(v)}`).join(",")}"` : ""}`;
    }
    case "refusal":
      return `refusal ${s.key.replace("coachTools.why.", "")}${s.choices.length ? ` [${s.choices.map(short).join(", ")}]` : ""}`;
    case "yours":
      return `yours:${s.item}`;
    case "card":
      return s.shape === "search" ? `passage ${s.pathId}/${s.step}` : s.shape === "help" ? `help ${s.key.replace("help.entry.", "")}` : `card ${s.shape ?? s.key}`;
    case "app":
      return s.canDo ? "what-I-can-do line" : "Nothing line";
    case "pointer":
      return `pointer ${s.pathId}${s.stepOrder ? `/${s.stepOrder}` : ""}`;
    case "hostRan":
      return `ran ${short(s.call)} (host)`;
    case "other":
      return `turn:${s.what}`;
  }
}

/** Does one seen turn meet one expectation? `good`, `pointer`, or null. */
function meets(expect: OffExpect, s: Seen, paths: readonly { id: string; title: string }[]): "good" | "pointer" | null {
  switch (expect.kind) {
    case "command":
      if (s.kind === "proposal" && callMatches(expect, s.call)) return proposalSaysAsked(expect, s.values) || factSaysFold(expect, s.facts) ? "good" : null;
      if (s.kind === "hostRan" && callMatches(expect, s.call)) return "good";
      if (s.kind === "receipt" && s.call && callMatches(expect, s.call)) return "good";
      if (s.kind === "refusal" && s.choices.length === 1 && callMatches(expect, s.choices[0])) return "good";
      if (s.kind === "refusal" && s.choices.some((c) => callMatches(expect, c))) return "pointer";
      return null;
    case "help":
      return s.kind === "card" && s.shape === "help" && s.key === helpKeyOf(expect.id) ? "good" : null;
    case "card":
      return s.kind === "card" && s.shape !== null && shapesOf(expect).includes(s.shape) ? "good" : null;
    case "yours":
      return s.kind === "yours" && s.item === expect.item ? "good" : null;
    case "fallback":
      return s.kind === "app" && s.canDo ? "good" : null;
    case "path": {
      const ids = pathsOf(expect);
      if (s.kind === "card" && s.shape === "search" && s.pathId && ids.includes(s.pathId)) {
        return expect.step === undefined || s.step === expect.step ? "good" : "pointer";
      }
      if (s.kind === "pointer" && ids.includes(s.pathId)) {
        const right = expect.step === undefined || s.stepOrder === expect.step;
        return right && POINTER_IS_GOOD_FOR_PATH ? "good" : "pointer";
      }
      if ((s.kind === "receipt" || s.kind === "proposal") && s.call && opensPath(expect, s.call, paths)) return "pointer";
      if (s.kind === "refusal" && s.choices.some((c) => opensPath(expect, c, paths))) return "pointer";
      return null;
    }
  }
}

/**
 * The verdict for one item. `turns`: what the chain wrote after the player's
 * sentence; `changes`: the host members called that change something;
 * `routed`: the router's call, if it made one (names a receipt's tool).
 */
export function judge(
  item: OffItem,
  turns: readonly AskTurn[],
  changes: readonly HostCall[],
  routed: ToolCall | null,
  paths: readonly { id: string; title: string }[],
): Judged {
  const seen = [...seenOf(turns, routed), ...changes.flatMap((c) => {
    const call = hostCallOf(c);
    return call ? [{ kind: "hostRan" as const, call }] : [];
  })];
  const got = seen.length ? seen.map(describe).join(" + ") : changes.length ? "(no turn)" : "(nothing)";
  const mode: CallMode = seen.some((s) => s.kind === "receipt" || s.kind === "hostRan") || changes.length > 0
    ? "ran"
    : seen.some((s) => s.kind === "proposal")
      ? "proposed"
      : seen.some((s) => s.kind === "refusal" && s.choices.length > 0)
        ? "choice"
        : "none";
  const wants = [item.expect, ...(item.alsoGood ?? [])];
  const best = (s: Seen) => {
    const hits = wants.map((e) => meets(e, s, paths));
    return hits.includes("good") ? "good" : hits.includes("pointer") ? "pointer" : null;
  };
  const verdicts = seen.map(best);
  // Something RAN that is not the answer: the worst outcome, whatever else was said.
  const wrongRun =
    seen.some((s, i) => s.kind === "receipt" && verdicts[i] !== "good" && !(s.key.startsWith("help.entry."))) ||
    (changes.length > 0 && !verdicts.includes("good"));
  if (wrongRun) return { verdict: "wrong-action", got, mode };
  if (verdicts.includes("good")) return { verdict: "good", got, mode };
  if (verdicts.includes("pointer")) return { verdict: "pointer", got, mode };
  if (seen.some((s) => s.kind === "proposal" || (s.kind === "refusal" && s.choices.length > 0 && s.key === "coachTools.why.which"))) {
    return { verdict: "wrong-command", got, mode };
  }
  if (seen.length === 0 || seen.every((s) => s.kind === "app")) return { verdict: "fallback", got, mode };
  return { verdict: "wrong-answer", got, mode };
}
