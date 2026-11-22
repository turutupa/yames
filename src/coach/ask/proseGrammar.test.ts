/**
 * The prose grammar (leg c3cd), read by a small GBNF matcher written here for
 * the subset the grammar uses (literals, classes, rule names, groups, `?`
 * `*` `+`): what it can and cannot write, checked on the grammar text itself.
 */
import { describe, expect, it } from "vitest";
import { IMPERATIVE_OPENERS, PERSON_WORDS, PROSE_GRAMMAR, PROSE_OFF_TOPIC, QUESTION_OPENERS } from "./proseGrammar";

type Node =
  | { t: "lit"; s: string }
  | { t: "cls"; re: RegExp }
  | { t: "ref"; name: string }
  | { t: "alt"; alts: Node[][] }
  | { t: "rep"; node: Node; min: number; max: number };

function parseBody(src: string): Node[][] {
  let i = 0;
  const alts = (): Node[][] => {
    const out: Node[][] = [[]];
    while (i < src.length) {
      const c = src[i];
      if (c === " ") i++;
      else if (c === "|") {
        out.push([]);
        i++;
      } else if (c === ")") break;
      else {
        let node: Node;
        if (c === '"') {
          const end = src.indexOf('"', i + 1);
          node = { t: "lit", s: src.slice(i + 1, end) };
          i = end + 1;
        } else if (c === "[") {
          const end = src.indexOf("]", i);
          node = { t: "cls", re: new RegExp(`^${src.slice(i, end + 1)}$`) };
          i = end + 1;
        } else if (c === "(") {
          i++;
          node = { t: "alt", alts: alts() };
          i++; // ")"
        } else {
          const m = /^[a-zA-Z0-9-]+/.exec(src.slice(i))!;
          node = { t: "ref", name: m[0] };
          i += m[0].length;
        }
        const q = src[i];
        if (q === "?" || q === "*" || q === "+") {
          node = { t: "rep", node, min: q === "+" ? 1 : 0, max: q === "?" ? 1 : Infinity };
          i++;
        }
        out[out.length - 1].push(node);
      }
    }
    return out;
  };
  return alts();
}

const RULES = new Map<string, Node[][]>();
for (const line of PROSE_GRAMMAR.split("\n")) {
  const m = /^(\S+) ::= (.*)$/.exec(line);
  if (m) RULES.set(m[1], parseBody(m[2]));
}

/** Every position `node` can end at, starting at `at` in `s`. */
function ends(node: Node, s: string, at: number): Set<number> {
  switch (node.t) {
    case "lit":
      return s.startsWith(node.s, at) ? new Set([at + node.s.length]) : new Set();
    case "cls":
      return at < s.length && node.re.test(s[at]) ? new Set([at + 1]) : new Set();
    case "ref":
      return altEnds(RULES.get(node.name)!, s, at);
    case "alt":
      return altEnds(node.alts, s, at);
    case "rep": {
      let frontier = new Set([at]);
      const all = new Set<number>(node.min === 0 ? [at] : []);
      for (let n = 1; n <= node.max && frontier.size > 0; n++) {
        const next = new Set<number>();
        for (const p of frontier) for (const e of ends(node.node, s, p)) if (e > p) next.add(e);
        if (n >= node.min) for (const e of next) all.add(e);
        frontier = next;
      }
      return all;
    }
  }
}

function altEnds(alts: Node[][], s: string, at: number): Set<number> {
  const out = new Set<number>();
  for (const seq of alts) {
    let cur = new Set([at]);
    for (const n of seq) {
      const next = new Set<number>();
      for (const p of cur) for (const e of ends(n, s, p)) next.add(e);
      cur = next;
    }
    for (const e of cur) out.add(e);
  }
  return out;
}

const writes = (rule: string, s: string) => altEnds(RULES.get(rule)!, s, 0).has(s.length);

describe("the prose grammar (c3cd): closed by construction", () => {
  it("defines every rule it names, within precheck_grammar's size", () => {
    for (const alts of RULES.values()) {
      const refs: string[] = [];
      const walk = (n: Node) => (n.t === "ref" ? refs.push(n.name) : n.t === "alt" ? n.alts.flat().forEach(walk) : n.t === "rep" ? walk(n.node) : undefined);
      alts.flat().forEach(walk);
      for (const r of refs) expect(RULES.has(r), r).toBe(true);
    }
    expect(PROSE_GRAMMAR.length).toBeLessThan(32 * 1024);
    expect(RULES.size).toBeLessThan(400);
  });

  it("cannot write a first- or second-person word, alone or with a clitic or a hyphen", () => {
    for (const w of PERSON_WORDS) {
      expect(writes("word", w), w).toBe(false);
      expect(writes("word", `${w}'re`), w).toBe(false);
      expect(writes("word", `${w}-self`), w).toBe(false);
      const cap = w[0].toUpperCase() + w.slice(1);
      expect(writes("first", cap), cap).toBe(false);
    }
    expect(writes("word", "I")).toBe(false);
    expect(writes("first", "I")).toBe(false);
    expect(writes("first", "I'm")).toBe(false);
    expect(writes("word", "well-you")).toBe(false);
  });

  it("cannot open a sentence with a question word or an auxiliary, or their contractions", () => {
    for (const w of QUESTION_OPENERS) {
      const cap = w[0].toUpperCase() + w.slice(1);
      expect(writes("first", cap), cap).toBe(false);
      expect(writes("first", `${cap}'t`), cap).toBe(false);
    }
    expect(writes("root", "Why not slow the tempo down.")).toBe(false);
    expect(writes("root", "Have you tried playing slower.")).toBe(false);
  });

  it("still writes the words around them, and the same words mid-sentence", () => {
    for (const w of ["the", "yoga", "mines", "useful", "wear", "ours", "outer", "your", "thus", "imagine", "it", "is", "if", "a", "measure", "metronome", "weight", "user"]) {
      expect(writes("word", w), w).toBe(!["your", "ours"].includes(w));
    }
  });

  it("writes no word at all that starts with you or my (the model wrote 'yourmind' when only 'your' was closed)", () => {
    for (const w of ["youth", "young", "yourmind", "yourexterity", "youpractice", "myth", "mystery", "myself"]) {
      expect(writes("word", w), w).toBe(false);
      const cap = w[0].toUpperCase() + w.slice(1);
      expect(writes("first", cap), cap).toBe(false);
    }
    expect(writes("root", "Keep the wrist loose. Slow the tempo down, then raise it a little.")).toBe(true);
  });
});

describe("the prose grammar (c3ce): every sentence is an instruction", () => {
  it("opens a sentence with an imperative opener and nothing else", () => {
    for (const w of IMPERATIVE_OPENERS) expect(writes("first", w[0].toUpperCase() + w.slice(1)), w).toBe(true);
    for (const w of ["A", "The", "This", "Good", "Great", "Well", "Nice", "Notice", "Remember", "Enjoy", "Whatever", "Isolate", "Don't", "Wrist", "Slow-motion", "Keeping", "Keeps", "Strong", "Smooth", "Learners", "Beginners", "General"]) {
      expect(writes("first", w), w).toBe(false);
    }
    expect(writes("root", "Notice where the hand tightens and what helps it relax.")).toBe(false);
    expect(writes("root", "The picking hand appears stiff. Let the wrist move freely.")).toBe(false);
    expect(writes("root", "Good control in the picking hand. Keep it relaxed.")).toBe(false);
    // An opener that is also an adjective or a noun ("Slow practice allows ...") the grammar can write;
    // the guard refuses it (`opensAsInstruction`: a stating verb in the main clause).
    expect(writes("root", "Slow practice allows the hand to move with more control.")).toBe(true);
    expect(writes("root", "Keep the wrist relaxed and steady. Use the same motion for each pick stroke.")).toBe(true);
    expect(writes("root", PROSE_OFF_TOPIC)).toBe(true);
  });
});
