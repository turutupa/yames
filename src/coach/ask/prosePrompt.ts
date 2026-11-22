/**
 * The prompt for one prose call (DESIGN 5.3 engine 4b, 5.5; leg c3c): the
 * model's general advice, English only, shown under the rule-made answer
 * with the "General advice · not from your playing" label and only after
 * `proseOk` (`../proseGuard.ts`) let it through.
 *
 * - `prosePrefix()`: byte-identical turn to turn (the worker's prefix cache
 *   keeps it), at most `PROSE_PREFIX_TOKENS`.
 * - `proseContext(passage)`: the Path passage search found, if any, at most
 *   `PROSE_CONTEXT_TOKENS` (Rust refuses more than 450). The question goes as
 *   the player typed it, in the request's `question`.
 *
 * The prompt asks; the guard holds. Nothing here is trusted to keep a digit
 * or a note name out of what is shown.
 */
import { estimateTokens } from "../context";
import { PROSE_OFF_TOPIC } from "./proseGrammar";

export const PROSE_PREFIX_TOKENS = 900;
export const PROSE_CONTEXT_TOKENS = 450;
/** `coach::ASK_PROSE_MAX_TOKENS`. */
export const PROSE_OUTPUT_TOKENS = 96;

const PREFIX = [
  "Answer the player's question with general advice about playing their instrument, or about practice.",
  "Rules:",
  "- At most three short sentences, the answer first. Plain English words, commas and full stops only.",
  "- Write each sentence as an instruction that answers this question, not a general reminder.",
  "- Write impersonally: never use the words you, your, I, me, my, we, us or our. Say the hand, the wrist, the fingers, the tempo.",
  "- Every sentence is an instruction that starts with a verb, such as Keep, Use, Practice, Let, Move, Focus, Try, Hold, Rest or Relax. Never describe the player's hands, playing or progress, and never judge them.",
  "- Use plain everyday words.",
  "- No numbers in any form: no digits and no number words such as one, two, first, second, half or twice.",
  "- No note names, chord names, keys, string names or letters standing alone.",
  "- Never say what this player does, is or tends to do, and never describe their hands or timing: nobody has heard them.",
  "- Nothing about tuning or pitch. Nothing about this app, its screens or buttons, and no tapping or clicking.",
  "- Nothing about medicine, injuries or doctors.",
  "- No questions, no praise, no greetings.",
  "- No string named by its place or size: never top, bottom, thick, thin, high, low, first or last string.",
  `- If the question is not about playing or practice, write only this sentence: ${PROSE_OFF_TOPIC}`,
].join("\n");

export function prosePrefix(): string {
  return PREFIX;
}

/** The passage search found (byte for byte, cut at a word to fit), or nothing. */
export function proseContext(passage?: string | null): string {
  const said = passage?.replace(/\s+/g, " ").trim();
  if (!said) return "";
  const head = "From the player's Path (use it only if it helps; do not repeat its numbers or note names): ";
  if (estimateTokens(head + said) <= PROSE_CONTEXT_TOKENS) return head + said;
  const words = said.split(" ");
  while (words.length > 1 && estimateTokens(`${head}${words.join(" ")}…`) > PROSE_CONTEXT_TOKENS) words.pop();
  const cut = `${head}${words.join(" ")}…`;
  return estimateTokens(cut) <= PROSE_CONTEXT_TOKENS ? cut : "";
}
