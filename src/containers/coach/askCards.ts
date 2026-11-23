/**
 * Fact cards in Ask's thread (leg c2b1a): a chip press, or typed English the
 * matcher is sure of, asks a card and answers it in the thread. The card is
 * written by the app from what it measured (`src/coach/ask/cards.ts`); this
 * file only puts the player's words and the card into the conversation.
 *
 * `answerCardFor(text)` is the seam for the text box's send path (leg t1b2b's
 * "next answerer", plugged in by c2b1b): it answers and returns the turn's id
 * when the text clearly asks a card, and returns null, writing nothing, when
 * it does not.
 *
 * Nothing here runs during a Take: Ask is not mounted then, so no chip can be
 * pressed and nothing can be typed.
 */
import type { FactCard, CardShape } from "../../coach/ask/cards";
import { IMPROVING_MIN_TAKES, isCard, lastTakeHere, UNGRADED_LINE, ungradedPlayer } from "../../coach/ask/cards";
import { explainScreen, helpCard } from "../../coach/ask/help";
import type { BlockSource } from "../../coach/blocks/resolve";
import type { TakeOutcome } from "../../session/runner";
import { findCard, runFactCard } from "../../coach/ask/intents";
import { matchCard, type CardCall } from "../../coach/ask/match";
import type { CoachContext, CoachScreen } from "../../coach/context";
import { cardChipsFor, type ChipChoice } from "../../coach/ask/suggest";
import type { Line, ToolCall } from "../../coach/tools/types";
import { appendAskTurn, askTurnId, type AskTurn } from "./askStore";
import { askToolContext, runAskCall } from "./askTools";

/**
 * A card turn's body: the card, or the one line that says why there is none.
 *
 * `cites` (leg c2b2b) is the Take a "Measured · Take N" card read, kept so a
 * press on its source line opens THAT Take's review, not another Exercise's
 * Take N. A line's `source` is what its source line says (the app's, absent),
 * and `more` the lines after it (a Step quoted, leg c2b2b).
 */
export type CardBody =
  | (FactCard & { cites?: TakeOutcome })
  | { shape: null; line: FactCard["lines"][number]; source?: BlockSource; more?: FactCard["lines"] };

const NO_TAKE_KEY = "ask.card.notNow.noTake";

/** The card for a call where the player is now, or the one line that says why there is none (a card the model chose too, leg c3b2a). */
export function cardBodyFor(call: ToolCall): CardBody {
  const ctx = askToolContext();
  // The empty state's "What is this screen for?" (leg c2cb): the help set's entry, as `explain_screen` answers it.
  if (call.tool === "explain_screen" && ctx) {
    const out = explainScreen(ctx);
    return out.ok ? helpCard(out.receipt) : { shape: null, line: out.line };
  }
  const out = ctx ? runFactCard(call, ctx) : { line: { key: NO_TAKE_KEY, values: {} } };
  // A chip, or the model's choice, asking a history card with no Take here: when it will answer (finding 11).
  const later = ctx && !isCard(out) && out.line.key === NO_TAKE_KEY ? historyLaterLine(call, ctx) : null;
  if (!isCard(out)) return { shape: null, line: later ?? out.line };
  // A measured card reads the last Take of the Exercise on screen (`lastTakeHere`).
  const cites = out.source.kind === "measured" && ctx ? lastTakeHere(ctx)?.outcome : undefined;
  return cites ? { ...out, cites } : out;
}

/** The player's words as their turn (when there are any), then the card; returns the card turn's id. */
export function writeCard(card: CardBody, said: string): string {
  if (said.trim()) appendAskTurn({ id: askTurnId(), kind: "user", text: said.trim() });
  const id = askTurnId();
  appendAskTurn({ id, kind: "card", card });
  // A card that ends in a drawing or an action (leg c2b2a): the call goes
  // through the runner like a chip's, as its own turn. An action comes back as
  // a proposal the player presses or not; nothing changes here.
  if (card.shape !== null && card.then) runAskCall(card.then, "");
  return id;
}

/** Ask a card by call and answer it in the thread: the player's words, then the card. */
export function askCard(call: ToolCall, said: string): string {
  return writeCard(cardBodyFor(call), said);
}

/**
 * Typed English, after the command router: a card when the matcher is sure,
 * else null and nothing written (the next way of answering takes it).
 * Synchronous, as the send path's slot requires.
 *
 * With no Take of this Exercise to read (Songs, Jam, a Session before its
 * first Take) it is not a card's question either: null, nothing written, and
 * the next answerer (a model that has the song's review) sees it (review
 * c2b1a F6). A chip still answers "no Take yet" in one line: it asked.
 */
export function answerCardFor(text: string): string | null {
  const call = matchCard(text);
  if (!call) return null;
  // Checked before the card runs, grading on or off: with grading off the card
  // answers "you're playing without grading" before it looks for a Take, and
  // that line on Songs, Jam or Today would keep the question from the model
  // (review c2b1c M4).
  const ctx = askToolContext();
  if (!ctx) return null;
  // The Path, plan, theory and term cards read no Take: typed, they answer only
  // with a card; "not here" goes on to the next answerer (leg c2b2a).
  if (findCard(call.tool)?.readsNoTake) {
    const card = cardBodyFor(call);
    return card.shape === null ? null : writeCard(card, text);
  }
  if (!readsSomethingHere(call, ctx)) {
    // "Am I improving?" / "What changed?" where no Take is on screen (Today, Paths, a Session before
    // its first Take): what the answer needs and when there will be one (e2e finding 11), not the
    // generic nothing line. Elsewhere (Songs, Jam, the tools) it goes on to the next answerer.
    const later = historyLaterLine(call, ctx);
    return later ? writeCard({ shape: null, line: later }, text) : null;
  }
  const card = cardBodyFor(call);
  if (card.shape === null && card.line.key === NO_TAKE_KEY) return null;
  return writeCard(card, text);
}

/** The screens where Takes of an Exercise are played or planned: a history question there is the cards' alone. */
const HISTORY_SCREENS: ReadonlySet<CoachScreen> = new Set<CoachScreen>(["today", "paths", "path", "step", "session", "progress"]);

/** The history cards' line for "not yet", by tool. */
const HISTORY_LATER: Readonly<Record<string, string>> = {
  improving: "ask.card.notNow.improvingLater",
  what_changed: "ask.card.notNow.changedLater",
};

/**
 * Leg askrest (e2e finding 11): "am I improving" and "what changed" read the
 * Takes of the Exercise on screen, right after a Take of it (`lastTakeHere`).
 * Where there is none, the one line that says what is missing and when the
 * answer comes: two measured Takes of one Exercise to compare, or
 * `IMPROVING_MIN_TAKES` for the window, asked in a Session after a Take. With
 * grading off the card's own line (nothing measured) says it instead. Null off
 * those two cards and off the screens where Takes of an Exercise live.
 */
export function historyLaterLine(call: CardCall | ToolCall, ctx: CoachContext): Line | null {
  const key = HISTORY_LATER[call.tool];
  if (!key || !HISTORY_SCREENS.has(ctx.screen)) return null;
  if (ungradedPlayer(ctx)) return UNGRADED_LINE;
  // A Take of this very Exercise is there but cannot be read yet (not saved, its notes unknown;
  // review askrest L4): say that, not "ask after a Take".
  const last = ctx.lastTake;
  if (last && ctx.exercise && last.exerciseId === ctx.exercise.id && !lastTakeHere(ctx)) return { key: "ask.card.notNow.notSaved", values: { take: last.takeNumber } };
  return key === HISTORY_LATER.improving ? { key, values: { need: IMPROVING_MIN_TAKES } } : { key, values: {} };
}

/**
 * The cards as the text box's next answerer (t1b2b's slot, `setAskNextAnswerer`;
 * plugged by `AskPanel` while it is mounted, leg c2b1b): after the router,
 * before the model or the plain statement. Synchronous, as the slot requires:
 * `answerCardFor` decides and writes both turns before it returns.
 *
 * English only: the matcher reads English, so in any other language typed
 * text never reaches a card (a German "where did it slip?" goes on to the
 * model); every language reaches the cards by chip. `language` is read at
 * each send, so a change of language in Settings counts at once.
 */
export function typedCardAnswerer(language: () => string): (text: string) => boolean {
  return (text) => isEnglish(language()) && answerCardFor(text) !== null;
}

function isEnglish(language: string): boolean {
  return language === "en" || language.startsWith("en-");
}

/** A card has something to read here: the last Take of the Exercise on screen, or for a metric question, the Exercise. */
function readsSomethingHere(call: CardCall, ctx: CoachContext): boolean {
  if (lastTakeHere(ctx)) return true;
  // What the score is made of reads the Exercise, not a Take (c2b1b).
  if (call.tool === "score_made_of") return ctx.exercise !== undefined;
  const what = call.args.what;
  return call.tool === "why_not_counted" && typeof what === "string" && what !== "take" && ctx.exercise !== undefined;
}

/** The card the thread answered last, so its chip is not offered again at once. */
export function lastCardShape(turns: readonly AskTurn[]): CardShape | null {
  for (let i = turns.length - 1; i >= 0; i -= 1) {
    const turn = turns[i];
    if (turn.kind === "card") return turn.card.shape;
    if (turn.kind !== "user" && turn.kind !== "divider") return null;
  }
  return null;
}

/**
 * In a Session played without grading there is no card about quality to
 * offer: Ask's empty state says so in one line, instead of chips.
 */
export function askUngradedHere(): boolean {
  const ctx = askToolContext();
  return !!ctx && ctx.screen === "session" && ungradedPlayer(ctx);
}

/**
 * At most this many chips in Ask at once, card chips and tool chips together:
 * the tools' own cap (`toolChips.ts` `MAX_CHIPS`, t1b1), so a screen without
 * cards looks as it did and one with them never grows past it (review c2b1a F10).
 */
export const MAX_ASK_CHIPS = 4;

/** The tool chips that fit beside `cards` card chips: the cards go first. */
export function withinChipCap<T>(cards: number, tools: readonly T[]): T[] {
  return tools.slice(0, Math.max(0, MAX_ASK_CHIPS - cards));
}

/** Ask's card chips for where the player is now (none without a context). */
export function askCardChips(place: "askEmpty" | "askAbove", turns: readonly AskTurn[]): Array<ChipChoice & { kind: "card" }> {
  const ctx = askToolContext();
  if (!ctx) return [];
  try {
    return cardChipsFor(ctx, place, lastCardShape(turns)).filter((c): c is ChipChoice & { kind: "card" } => c.kind === "card");
  } catch {
    return [];
  }
}
