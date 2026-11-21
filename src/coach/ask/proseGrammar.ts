/**
 * The prose call's own grammar (leg c3cb, the c3c review's guard decision).
 * The worker samples a prose answer under it (`AskRequest.grammar`, c3a's
 * grammar sampler; no Rust change), so the model can write nothing else:
 *
 * - one to three sentences, one space between them; each starts with a
 *   capital and ends on a full stop, with two words or more;
 * - words of ASCII letters only: no digit of any script, no symbol, emoji,
 *   slash, colon, bracket, quote, question or exclamation mark, line break
 *   or list mark;
 * - a hyphen only between parts of two letters or more ("hammer-on", never
 *   "low-E" or "drop-D"), an apostrophe only in a contraction ('s 't 're 'll
 *   'd 'm 've), a comma only after a word;
 * - no capital after a sentence's first letter but the word "I" ("E string",
 *   "Tap Start", "key of G" cannot be written), and no one-letter word but
 *   "a", "I" and a first "A".
 *
 * `proseShapeOk` (proseGuard.ts) holds the same shape after the model, and
 * the list checks there refuse what a character set cannot see. The choice
 * grammar (`grammar.ts`) and its prompt are separate and unchanged: the
 * router's training data is rendered from them.
 *
 * `ws` is not needed: the only whitespace is the single literal space.
 * Small and unambiguous enough for `coach::precheck_grammar`'s bounds.
 */
export const PROSE_GRAMMAR = [
  'root ::= sentence (" " sentence)? (" " sentence)?',
  'sentence ::= first (sep word)+ "."',
  'sep ::= " " | ", "',
  'first ::= "A" | "I" clitic? | [A-Z] [a-z]+ part*',
  'word ::= "a" | "I" clitic? | [a-z] [a-z]+ part*',
  'part ::= "-" [a-z] [a-z]+ | clitic',
  "clitic ::= \"'\" (\"s\" | \"t\" | \"re\" | \"ll\" | \"d\" | \"m\" | \"ve\")",
  "",
].join("\n");
