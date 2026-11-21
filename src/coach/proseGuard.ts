/**
 * The guard on the model's general advice (DESIGN 5.4 guardrails 1, 2, 6;
 * leg c3c). The model may write prose only as labelled general advice, and
 * the prose may state no fact: no digit, no note or chord name, nothing about
 * the player's playing, nothing about tuning, never "the bar". The prompt asks
 * for that (`prosePrompt.ts`); this file is what holds it, deterministically,
 * after the model has spoken, as `rephraseGuard.ts` does for a rephrase.
 *
 * False positives are acceptable (a good answer is dropped and the rule-made
 * answer stands); false negatives are not. So every check is wide: the whole
 * text is checked, not only the sentences kept, and anything this file cannot
 * read (another script, markup, a link) is a rejection.
 */
import { bannedClaimsIn } from "../paths/honesty";

export type ProseVerdict = { ok: true; text: string } | { ok: false; why: ProseRejection };

export type ProseRejection =
  | "empty"
  | "digit"
  | "numberWord"
  | "noteName"
  | "bannedClaim"
  | "aboutPlayer"
  | "theBar"
  | "tuning"
  | "markup"
  | "aboutApp"
  | "notEnglish"
  | "tooLong";

/** The most sentences shown (the prose prompt asks for at most three). */
export const PROSE_MAX_SENTENCES = 3;
/** Past this the text is not three short sentences, whatever it says. */
const PROSE_MAX_CHARS = 600;

/** Any decimal digit, in any script. */
const DIGIT = /\p{Nd}/u;

/**
 * Numbers spelt out, from three up ("one string at a time" and "two hands"
 * are advice; "sixty", "a hundred", "three weeks" are the start of a claim),
 * and the units a number would carry.
 */
const NUMBER_WORD =
  /\b(?:zero|three|four|five|six|seven|eight|nine|ten|eleven|twelve|thirteen|fourteen|fifteen|sixteen|seventeen|eighteen|nineteen|twenty|thirty|forty|fifty|sixty|seventy|eighty|ninety|hundred|hundreds|thousand|thousands|dozen|dozens|half|quarter|bpm|percent|per ?cent|hz|hertz|cents|ms|milliseconds?)\b|%/i;

/** A Roman-numeral degree ("the IV chord"). "I" alone is the pronoun. */
const ROMAN = /(?<![\p{L}])(?:II|III|IV|V|VI|VII|ii|iii|iv|vi|vii)(?![\p{L}])/u;

/**
 * Words after "a" that make it a note rather than the article: "a minor"
 * is A minor, "a C" is the note. The brief's list, their plurals, and the
 * modes and qualities a note name stands in front of.
 */
const MUSICAL_AFTER_A = new Set([
  "minor",
  "major",
  "flat",
  "flats",
  "sharp",
  "sharps",
  "string",
  "strings",
  "chord",
  "chords",
  "note",
  "notes",
  "natural",
  "key",
  "maj",
  "min",
  "dim",
  "aug",
  "sus",
  "diminished",
  "augmented",
  "suspended",
  "seventh",
  "sevenths",
  "ninth",
  "pentatonic",
  "blues",
  "dorian",
  "phrygian",
  "lydian",
  "mixolydian",
  "aeolian",
  "locrian",
  "ionian",
  "power",
  "root",
  "triad",
  "triads",
  "arpeggio",
  "arpeggios",
  "octave",
  "octaves",
  "shape",
  "shapes",
  "position",
  "pedal",
  "drone",
  "bass",
]);

/** A letter A-G with an optional accidental, and (capital only) a chord quality or a slash bass. */
const NOTE_LOWER = /^[a-g](?:[#♯♭]|b)?$/;
const NOTE_UPPER = /^[A-G](?:[#♯♭b])?(?:(?:maj|min|m|M|dim|aug|sus|add|°|ø|\+|-|\/)[\p{L}#♯♭°ø+\-/]*)?$/u;
/** "Cs and Gs": a plural note. "As" is the word, unless mid-sentence. */
const NOTE_PLURAL = /^[A-G]s$/;

/** Punctuation that may wrap a word; never "#", which is part of a note. */
const WRAP = /^[("'“‘[{]+|[)"'”’\]},.;:!?…]+$/gu;

type Word = { raw: string; core: string; sentenceStart: boolean };

function wordsOf(text: string): Word[] {
  const out: Word[] = [];
  let sentenceStart = true;
  for (const raw of text.split(/\s+/)) {
    if (!raw) continue;
    let core = raw.replace(WRAP, "");
    core = core.replace(/['’]s$/u, "");
    out.push({ raw, core, sentenceStart });
    sentenceStart = /[.!?…]["'”’)]*$/u.test(raw);
  }
  return out;
}

/** Whether a word of the text names a note or a chord. Wide by design (see the file's head). */
export function namesANote(text: string): boolean {
  const words = wordsOf(text);
  for (let i = 0; i < words.length; i++) {
    const { core, sentenceStart } = words[i];
    if (core.length === 0) continue;
    // Parts of a hyphenated or slashed word: "C-sharp" and "E-string" are notes.
    const parts = core.split(/(?<=[\p{L}])[-–/](?=[\p{L}])/u);
    const head = parts.length > 1 ? parts[0] : core;
    if (head === "a" || head === "A") {
      if (parts.length > 1) return true; // "A-string", "a-minor"
      // The article is capital only at a sentence's start: "the key of A is" is the note.
      if (head === "A" && !sentenceStart) return true;
      // "the key of a", "in a and": after "key of" it is the note.
      if (words[i - 1]?.core.toLowerCase() === "of" && /^keys?$/i.test(words[i - 2]?.core ?? "")) return true;
      const next = words[i + 1];
      if (!next || words[i].raw !== words[i].core) return true; // "in A." ends on the note
      const after = next.core;
      if (!/^\p{Ll}/u.test(after)) return true; // "a C", "A Minor", "a #"
      if (MUSICAL_AFTER_A.has(after.toLowerCase())) return true;
      continue;
    }
    // "am" is the verb next to "I" ("I am", "am I"); otherwise A minor.
    if (/^am$/i.test(head)) {
      const prev = words[i - 1]?.core;
      const next = words[i + 1]?.core;
      if (prev === "I" || next === "I") continue;
      return true;
    }
    if (NOTE_LOWER.test(head) || NOTE_UPPER.test(head)) return true;
    if (NOTE_PLURAL.test(head) && !(head === "As" && sentenceStart)) return true;
  }
  return false;
}

/** "the bar" meaning the threshold, or a bar of music: either way not said (the pass mark, by rule). */
const THE_BAR = /\b(?:the|that|this|a|your|high|low)\s+bar\b|\bbar\s+(?:is|was|set|for)\b|\bpass mark\b/i;

/** Any form of tune / tuning, and the words next to it (owner decision 9: the app has no tuner). */
const TUNING = /\b(?:de|re|mis)?tun(?:e|es|ed|ing|ings|er|ers|eful)\b|\bintonation\b|\bout of pitch\b/i;

/**
 * A claim about the player: what they did, how they sound or are doing.
 * The model has heard nothing; the app shows what it measured itself.
 */
const ABOUT_PLAYER: readonly RegExp[] = [
  // "If you're tired, rest" is advice; "you're rushing" is a claim. The state words decide.
  /\byou(?:'re|’re| are| were|'ve been|’ve been| have been)\s+(?:\w+ly\s+)?(?:rushing|dragging|ahead|behind|late|early|off|doing|getting better|improving|struggling|sloppy|tense|good|great|clean|close|playing (?:too|well|badly|great|fine|cleanly|in time|out of time))\b/i,
  /\byou\s+(?:seem|seemed|sound|sounded|look|looked|appear|appeared)\b/i,
  /\byou\s+(?:\w+ly\s+)?(?:played|did|rushed|dragged|missed|nailed|improved|scored|struggled|sped up|slowed down)\b/i,
  /\byour\s+(?:last|recent|latest|previous)\b/i,
  /\byour\s+(?:timing|tempo|playing|take|takes|score|scores|grade|grades|result|results|accuracy|progress|session|sessions|run|runs)\s+(?:is|was|were|are|has|have|looks?|sounds?|seems?|improved|got|shows?)\b/i,
  /\b(?:it|that)\s+(?:sounds|looks|seems)\s+like\s+you\b/i,
  /\b(?:sounds|looks|seems)\s+like\s+you\b/i,
  /\bI\s+(?:noticed|heard|saw|can tell|could tell|see|hear|think you)\b/i,
  /\b(?:well done|great job|good job|nice work|you've got this)\b/i,
];

/**
 * The app itself: general advice knows nothing of its screens or settings (the
 * prose run had "adjust the tempo settings in Yames" and "use the app's
 * features"); the app's own help and tools answer about the app.
 */
const ABOUT_APP = /\b(?:yames|the app|this app|app's|apps?\b|settings?|menu|button|screen)\b/i;

/** Markup and links, which Ask shows as the characters they are. */
const MARKUP = /[*`_<>[\]{}|\\~^=]|https?:|www\.|^\s*[-•]\s/mu;

/** A letter that is not Latin: an answer in another script cannot be read for note names. */
const NOT_LATIN = /(?=\p{L})\P{Script=Latin}/u;

/** The sentences of a text: each ends on . ! ? or … (and a closing quote), or is the text's last piece. */
export function sentencesOf(text: string): string[] {
  const out: string[] = [];
  const re = /[^.!?…]+(?:[.!?…]+["'”’)]*|$)/gu;
  for (const m of text.matchAll(re)) {
    const s = m[0].trim();
    if (s) out.push(s);
  }
  return out;
}

/**
 * Whether `text`, a prose answer the model finished (`answered`; a
 * `truncated` one never comes here), may be shown as general advice; and the
 * text to show: its first three whole sentences.
 */
export function proseOk(text: string | null | undefined): ProseVerdict {
  const said = (text ?? "").replace(/\s+/g, " ").trim();
  if (!said || !/\p{L}/u.test(said)) return { ok: false, why: "empty" };
  if (said.length > PROSE_MAX_CHARS) return { ok: false, why: "tooLong" };
  if (NOT_LATIN.test(said)) return { ok: false, why: "notEnglish" };
  if (DIGIT.test(said)) return { ok: false, why: "digit" };
  if (MARKUP.test(text ?? "")) return { ok: false, why: "markup" };
  if (NUMBER_WORD.test(said) || ROMAN.test(said)) return { ok: false, why: "numberWord" };
  if (TUNING.test(said)) return { ok: false, why: "tuning" };
  if (THE_BAR.test(said)) return { ok: false, why: "theBar" };
  if (namesANote(said)) return { ok: false, why: "noteName" };
  if (bannedClaimsIn(said, true).length > 0) return { ok: false, why: "bannedClaim" };
  if (ABOUT_PLAYER.some((re) => re.test(said))) return { ok: false, why: "aboutPlayer" };
  if (ABOUT_APP.test(said)) return { ok: false, why: "aboutApp" };
  // Each sentence starts with a capital (the 4B model wrote some in lower case).
  const kept = sentencesOf(said)
    .slice(0, PROSE_MAX_SENTENCES)
    .map((s) => s.charAt(0).toUpperCase() + s.slice(1))
    .join(" ");
  if (!kept) return { ok: false, why: "empty" };
  // A capital can make a letter a note ("e.g. a" cut at its stops gives "G."): read what is shown again.
  if (namesANote(kept)) return { ok: false, why: "noteName" };
  return { ok: true, text: kept };
}

/**
 * A typed English question that names pain (guardrail 4): never sent to the
 * model; the answer is one fixed sentence. Tiredness and soreness after a long
 * Session are not pain ("tired", "sore" go to the model as advice).
 */
const PAIN =
  /\b(?:pain|pains|painful|painfully|hurt|hurts|hurting|ache|aches|ached|aching|achy|(?:head|back|wrist|finger|hand|arm|neck|shoulder|thumb|elbow)aches?|numb|numbness|numbed|numbing|tingle|tingles|tingled|tingling|tingly|pins and needles|injury|injuries|injured|tendinitis|tendonitis|tendon|carpal|rsi|cramp|cramps|cramping|swollen|swelling|sprain|sprained)\b/i;

export function asksAboutPain(text: string): boolean {
  return PAIN.test(text);
}
