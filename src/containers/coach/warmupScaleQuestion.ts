import { spellScale } from "../../paths/theory";

const openingQuestion = /^(?:please )?(?:name|list|give me|show me|what are) the first (?:three|3) (?:ascending )?(?:notes|pitches) (?:of|in|for) /;
const warmupContext = / (?:for (?:my |a |the )?)?(?:guitar )?warm ?up$/;
const namedScale = /^(?:(?:a|an|the|my) )?([a-g])([#b]?)(?: (sharp|flat))? (major|minor|natural minor)(?: scale)?$/;

/** Match a whole warm-up question so commands and broader theory questions keep their usual routing. */
export function matchWarmupScaleQuestion(text: string): string[] | null {
  const question = text.trim().toLowerCase()
    .replace(/[-‐‑]/g, " ").replace(/\s+/g, " ")
    .replace(/[.?!] reply with the three note names only[.!]?$/, "")
    .replace(/[.?!]$/, "");
  const request = openingQuestion.exec(question);
  if (!request) return null;
  const subject = question.slice(request[0].length);
  const context = warmupContext.exec(subject);
  if (!context) return null;
  const key = subject.slice(0, context.index).replace(/♭/g, "b").replace(/♯/g, "#");
  const match = namedScale.exec(key);
  if (!match) return null;
  const [, letter, symbol, word, mode] = match;
  if (symbol && word) return null;
  const accidental = word === "sharp" ? "#" : word === "flat" ? "b" : symbol;
  return spellScale(letter.toUpperCase() + accidental, mode === "major" ? "major" : "naturalMinor").slice(0, 3);
}
