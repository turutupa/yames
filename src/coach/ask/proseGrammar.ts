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
 * Leg c3cd (closed by construction): advice is impersonal ("Keep the wrist
 * loose."), so the grammar cannot write a first- or second-person word at
 * all (`PERSON_WORDS`: no "I", "you", "your", "we", "my" ..., nor any
 * contraction of them, since a contraction is the same stem plus a clitic),
 * and no sentence may open with a question word or an auxiliary
 * (`QUESTION_OPENERS`: "Why not slow down." and "Have you tried" cannot be
 * written). A word is a stem that is not on the list, by a trie: each rule is
 * "the letters after this prefix", with every forbidden word's last letter
 * leading only to a longer word. Hyphen parts are held the same way.
 *
 * `ws` is not needed: the only whitespace is the single literal space.
 * Small and unambiguous enough for `coach::precheck_grammar`'s bounds.
 */

/** Words the prose may never contain, in any position (lowercase; one-letter "i" cannot be written anyway). */
export const PERSON_WORDS: readonly string[] = [
  "you", "your", "yours", "yourself", "yourselves", "ya", "yall", "ye", "thee", "thou", "thy",
  "me", "my", "mine", "myself", "we", "us", "our", "ours", "ourselves", "im", "ive", "ill", "id", "ur",
];

/** Words no sentence may open with (a question, or an auxiliary that makes one), besides `PERSON_WORDS`. */
export const QUESTION_OPENERS: readonly string[] = [
  "why", "what", "whats", "how", "hows", "when", "where", "wheres", "who", "whos", "whom", "whose", "which",
  "would", "wouldn", "could", "couldn", "should", "shouldn", "can", "cannot", "do", "does", "doesn", "did", "didn",
  "have", "haven", "has", "hasn", "had", "hadn", "is", "isn", "are", "aren", "was", "wasn", "were", "weren", "am",
  "ain", "shall", "shan", "will", "won", "may", "might", "mightn", "must", "mustn", "ever", "wanna", "fancy", "got",
  "anybody", "anyone", "anything", "right", "ok", "okay", "yes", "sure", "huh",
];

/**
 * Prefixes no word may start with at all. Without them the model, wanting
 * "your", wrote "your" and was made to go on ("yourmind", "yourexterity": 7 of
 * 40 answers in the first run, all refused by the allow-list). With them the
 * token " your" cannot be sampled, so the model picks another word. "youth"
 * and "myth" go with them.
 */
export const PERSON_PREFIXES: readonly string[] = ["you", "my"];

type Trie = Map<string, Trie> & { end?: boolean; ban?: boolean };

function trieOf(words: readonly string[], banned: readonly string[] = []): Trie {
  const root: Trie = new Map();
  const add = (w: string): Trie => {
    let at = root;
    for (const ch of w) {
      if (!at.has(ch)) at.set(ch, new Map());
      at = at.get(ch)!;
    }
    return at;
  };
  for (const w of words) add(w).end = true;
  for (const p of banned) {
    const at = add(p);
    at.ban = true;
    at.clear();
  }
  return root;
}

const LETTERS = "abcdefghijklmnopqrstuvwxyz";

/** A character class of the letters not in `taken`, as ranges ("[abd-z]"); `upper` for the capital alphabet. */
function classWithout(taken: ReadonlySet<string>, upper: boolean): string | null {
  const keep = [...LETTERS].filter((c) => !taken.has(c));
  if (keep.length === 0) return null;
  const runs: string[] = [];
  for (let i = 0; i < keep.length; ) {
    let j = i;
    while (j + 1 < keep.length && keep[j + 1].charCodeAt(0) === keep[j].charCodeAt(0) + 1) j++;
    runs.push(j - i >= 2 ? `${keep[i]}-${keep[j]}` : keep.slice(i, j + 1).join(""));
    i = j + 1;
  }
  const body = runs.join("");
  return `[${upper ? body.toUpperCase() : body}]`;
}

/**
 * The rules for "a word of two letters or more, not one of `words`": `name`
 * is the whole word; the first letter from `[A-Z]` when `upper`. Each trie
 * node below the root is a rule `name-<prefix>` for the letters after it.
 */
function stemRules(name: string, words: readonly string[], upper: boolean): string[] {
  const out: string[] = [];
  const walk = (node: Trie, prefix: string, rule: string) => {
    const alts: string[] = [];
    const depth = prefix.length;
    for (const [ch, child] of [...node.entries()].sort(([a], [b]) => a.localeCompare(b))) {
      if (child.ban) continue; // nothing may start with this prefix: no way in, and the class below leaves its letter out

      const childRule = `${name}-${prefix}${ch}`;
      const len = depth + 1;
      // The child prefix is a whole word only if it is long enough and not on the list.
      const optional = len >= 2 && !child.end;
      const lit = depth === 0 && upper ? ch.toUpperCase() : ch;
      alts.push(`"${lit}" ${childRule}${optional ? "?" : ""}`);
      walk(child, prefix + ch, childRule);
    }
    const other = classWithout(new Set(node.keys()), depth === 0 && upper);
    if (other) alts.push(`${other} [a-z]${depth + 1 >= 2 ? "*" : "+"}`);
    out.push(`${rule} ::= ${alts.join(" | ")}`);
  };
  walk(trieOf(words, PERSON_PREFIXES), "", name);
  return out;
}

export const PROSE_GRAMMAR = [
  'root ::= sentence (" " sentence)? (" " sentence)?',
  'sentence ::= first (sep word)+ "."',
  'sep ::= " " | ", "',
  'first ::= "A" | opener part*',
  'word ::= "a" | stem part*',
  'part ::= "-" stem | clitic',
  "clitic ::= \"'\" (\"s\" | \"t\" | \"re\" | \"ll\" | \"d\" | \"m\" | \"ve\")",
  ...stemRules("opener", [...PERSON_WORDS, ...QUESTION_OPENERS], true),
  ...stemRules("stem", PERSON_WORDS, false),
  "",
].join("\n");
