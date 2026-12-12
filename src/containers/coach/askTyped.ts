/**
 * What Ask's text box does with a sentence (DESIGN 5.3, the order of
 * attempts; leg t1b2b). One function, `answerTyped`, called by the send and by
 * nothing else: a send is a press, so nothing here runs per beat, and Ask is
 * not mounted during a Take (the router's facts refuse every call there too).
 *
 * 1. The typed-command router (`routeCommand`), in the player's language:
 *    - `call`: the runner, shown as any tool result (`runAskCall`);
 *    - `which`: the refusal turn "Which one?" with the choices, each a full call;
 *    - `yours`: "that one is yours" (`askYours`);
 *    - `none` with `notHere`: the runner says why not here, and changes nothing.
 *    A `go` by a typed name (`typedGo`) is resolved first: naming nothing, the
 *    sentence goes on to 2 and 3; one Path or Step, it opens at once only when
 *    the typed name is the title's whole words, otherwise it is one press
 *    labelled with the resolved title (review t1b2c, findings 1 and 5).
 * 1b. Model off only (`askOff.ts`, leg w3-askoff): the router's tempo and loop
 *    calls in a Session (`answerOffCall`), then the model-off sentence rules
 *    (`answerOffRule`): a complaint, a bare "start", "what next".
 * 2. The next answerer (`setAskNextAnswerer`): today it answers nothing; the
 *    fact cards plug in here (c2b1a's `answerCardFor`, wired by c2b1b).
 * 3. Where the model chooses for this language and tier (`MODEL_LANGS`, leg
 *    c3b2a; empty in this build): the plain statement at once, then the
 *    model's choice under it (`askModelTurn.ts`), the one asynchronous step.
 *    Otherwise what Ask did before commands: the model when one is selected,
 *    otherwise the plain statement (`sendAsk` → the host's answerer).
 *
 * With a model selected the router still runs first: a command is never
 * handed to a model to be described instead of done.
 */
import { commandTableFor } from "../../coach/ask/commandTable";
import { routeCommand } from "../../coach/ask/router";
import { line, type ToolChoice } from "../../coach/tools/types";
import { appendAskTurn, askTurnId, sendAsk } from "./askStore";
import { askCommandFacts, askYours, runAskCall, runTypedCall, typedGo } from "./askTools";
import { answerWithModel, modelTurnWanted, stopModelTurn } from "./askModelTurn";
import { answerOffCall, answerOffRule } from "./askOff";

/**
 * An answerer tried after the router and before the model: true when it
 * answered (and wrote its own turns, the player's among them), false to let
 * the sentence go on to the model or the plain statement.
 *
 * Synchronous, by contract: it decides and writes its turns before it
 * returns. Anything but a boolean (a Promise above all) is taken as "not
 * answered", warned about in dev, and the sentence goes on to the model,
 * so an answerer that went on to write a turn later would give the player
 * two answers to one sentence (review t1b2c, finding 4).
 */
export type AskNextAnswerer = (text: string) => boolean;

const NO_ANSWER: AskNextAnswerer = () => false;
/**
 * The answerers plugged in, in the order they were; the last one answers. A
 * stack, not one slot: with two Ask views mounted (the panel and a sheet), the
 * first one unmounting must not unplug the second's, and the second unmounting
 * must hand the slot back to the first (review c2b1b, item 7).
 */
const plugged: Array<{ fn: AskNextAnswerer }> = [];
const nextAnswerer: AskNextAnswerer = (text) => (plugged.length > 0 ? plugged[plugged.length - 1].fn(text) : NO_ANSWER(text));

/**
 * Plug in the answerer that comes after the router (the last one plugged in
 * answers); the returned function unplugs that one alone, wherever it is in
 * the stack. `fn` must be synchronous and return a boolean (see
 * `AskNextAnswerer`): an async answerer is never waited for, and its answer
 * would follow the model's. `null` unplugs every answerer (a test's reset).
 */
export function setAskNextAnswerer(fn: AskNextAnswerer | null): () => void {
  if (fn === null) {
    plugged.length = 0;
    return () => {};
  }
  const mine = { fn };
  plugged.push(mine);
  return () => {
    const at = plugged.indexOf(mine);
    if (at >= 0) plugged.splice(at, 1);
  };
}

/** What the router made of a sentence, for a test: the turn kind it led to (`model`: the model's turn, leg c3b2a). */
export type TypedOutcome = "call" | "which" | "yours" | "notHere" | "next" | "asked" | "model" | "off";

/**
 * The player sent `text` from Ask's box, in `language` (i18next's). The router
 * first, then the next answerer, then the model or the plain statement.
 */
export function answerTyped(text: string, language: string): TypedOutcome | null {
  const said = text.trim();
  if (!said) return null;
  // A new sentence supersedes the model's turn in flight: cancelled, its answer dropped (leg c3b2a).
  stopModelTurn();
  const table = commandTableFor(language);
  const facts = table ? askCommandFacts() : null;
  if (table && facts) {
    const routed = routeCommand(said, table, facts);
    switch (routed.kind) {
      case "call": {
        // A typed name opens at once only by the title's whole words; a partial one is one press
        // ("go to class" is not Classic Rock; review t1b2c, finding 5).
        const go = typedGo(routed.call);
        if (go?.kind === "none") break;
        if (go?.kind === "one" && !go.whole) return askWhich(said, [go.choice]);
        // Model off, in a Session (leg w3-askoff): a typed tempo acts or offers, a loop bar past the end says it folds.
        if (answerOffCall(routed.call, said, language)) return "off";
        // A name that named nothing: the sentence goes on (review t1b2b, finding 2).
        if (runTypedCall(routed.call, said)) return "call";
        break;
      }
      case "which": {
        // Without spaces a named `go` is always one press; it is resolved first, so a leftover
        // that names nothing goes on, and the chip is the title a press opens (review t1b2c, finding 1).
        const only = routed.choices.length === 1 ? typedGo(routed.choices[0].call) : null;
        if (only?.kind === "none") break;
        if (only?.kind === "one") return askWhich(said, [only.choice]);
        // Several Paths, or a Step number the Path lacks: the runner's choices or its refusal, never a move.
        if (only?.kind === "runner") {
          if (runTypedCall(routed.choices[0].call, said)) return "which";
          break;
        }
        return askWhich(said, routed.choices);
      }
      case "yours":
        askYours(routed.item, said);
        return "yours";
      case "none":
        if (routed.notHere) {
          // Model off (leg w3-askoff): "slower" where no tempo moves is the tempo's help entry.
          if (answerOffCall(routed.notHere, said, language)) return "off";
          // The runner refuses it ("Not on this screen") and changes nothing.
          runAskCall(routed.notHere, said);
          return "notHere";
        }
        break;
    }
  }
  // Model off (leg w3-askoff, DECISIONS round 2): the sentence rules, before the cards and the rest.
  if (answerOffRule(said, language)) return "off";
  // The slot is someone else's code: a throw is not an answer (review t1b2b, finding 5), and neither
  // is anything but a boolean, a Promise above all (review t1b2c, finding 4; see `setAskNextAnswerer`).
  let answered = false;
  try {
    const r: unknown = nextAnswerer(said);
    if (typeof r === "boolean") answered = r;
    else if (import.meta.env.DEV) console.warn("Ask's next answerer must answer synchronously with a boolean; got", typeof r, "(taken as not answered)");
  } catch {
    answered = false;
  }
  if (answered) return "next";
  // The model's choice, where it is on for this language and tier (leg c3b2a; none in this build):
  // the plain statement at once, the model after it. Otherwise what Ask did before.
  if (modelTurnWanted(language)) {
    answerWithModel(said, language);
    return "model";
  }
  sendAsk(said);
  return "asked";
}

/** "Which one?": the player's turn, then the choices, each a full call a press runs. */
function askWhich(said: string, choices: readonly ToolChoice[]): TypedOutcome {
  appendAskTurn({ id: askTurnId(), kind: "user", text: said });
  appendAskTurn({
    id: askTurnId(),
    kind: "tool",
    body: { kind: "refusal", line: line("coachTools.why.which", { query: said }), choices },
  });
  return "which";
}
