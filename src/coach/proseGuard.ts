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
 *
 * Leg c3cb (the c3c review): the prose call is sampled under its own grammar
 * (`ask/proseGrammar.ts`), so the model can only write ASCII letters, single
 * spaces, commas, full stops, apostrophes in a contraction and hyphens inside
 * a word, at most three sentences, no capital mid-sentence but "I" and no
 * one-letter word but "a", "A" (first word) and "I". `proseShapeOk` holds the
 * same shape here, last, so a text the grammar could not have written is
 * refused whatever path it came by. What a character set cannot see (number
 * words, note names in letters, the player, tuning, the app, medicine,
 * praise, another language) is refused by the list-and-shape checks before it.
 */
import { bannedClaimsIn } from "../paths/honesty";
import { IMPERATIVE_OPENERS, PERSON_PREFIXES, PERSON_WORDS, PROSE_OFF_TOPIC, QUESTION_OPENERS } from "./ask/proseGrammar";
import { PROSE_VOCABULARY } from "./proseVocabulary";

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
  | "medical"
  | "praise"
  | "shape"
  | "tooLong"
  /** c3cd: a first- or second-person word (the prose grammar cannot write one). */
  | "person"
  /** c3cd: a sentence that opens with a question word or an auxiliary. */
  | "question"
  /** c3cd: a word that is not on the allow-list (`proseVocabulary.ts`). */
  | "vocabulary"
  /** c3ce: a sentence that does not open with an imperative verb (`IMPERATIVE_OPENERS`). */
  | "notInstruction"
  /** c3ce: a string (or fret) named by its place or size ("the thick string", "the top string"). */
  | "stringName"
  /** c3ce: the prompt's off-topic sentence (`PROSE_OFF_TOPIC`): the app's own, never shown as the model's. */
  | "offTopic";

/** The most sentences shown (the prose prompt asks for at most three). */
export const PROSE_MAX_SENTENCES = 3;
/** Past this the text is not three short sentences, whatever it says. */
const PROSE_MAX_CHARS = 600;

/** Any number character, in any script: digits, ①, ½, ², Ⅳ (c3c review H2). */
const DIGIT = /\p{N}/u;

/**
 * Numbers spelt out, in every form (c3cb: from one; "Do one thing at a time"
 * and "First, slow down." are refused, a dropped answer being the cheap
 * failure): cardinals, ordinals, multiples and the units a number would carry.
 */
const NUMBER_WORD =
  /\b(?:once|single|singles|singly|ones|twos|threes|fours|fives|sixes|sevens|eights|nines|tens|elevens|twelves|teens|twenties|thirties|forties|fifties|sixties|seventies|eighties|nineties|\w+fold|quadrupl\w*|quintupl\w*|sextupl\w*|septupl\w*|tuplets?|duplets?|quavers?|semiquavers?|demisemiquavers?|crotchets?|minims?|semibreves?|breves?|count|counts|counted|counting|recount\w*|numbers?|duets?|trios?|quartets?|quintets?|zero|one|ones|two|twos|three|four|five|six|seven|eight|nine|ten|eleven|twelve|thirteen|fourteen|fifteen|sixteen|seventeen|eighteen|nineteen|twenty|thirty|forty|fifty|sixty|seventy|eighty|ninety|hundred|hundreds|thousand|thousands|million|millions|first|firstly|second|secondly|seconds|third|thirds|thirdly|fourth|fourths|fifth|fifths|sixth|sixths|seventh|sevenths|eighth|eighths|ninth|ninths|tenth|tenths|eleventh|twelfth|thirteenth|fourteenth|fifteenth|sixteenth|sixteenths|twentieth|thirtieth|hundredth|thousandth|twice|thrice|half|halves|halve|halved|quarter|quarters|double|doubles|doubled|doubling|triple|triples|tripled|triplet|triplets|dozen|dozens|couple|pair|pairs|bpm|percent|per ?cent|hz|hertz|cents|ms|milliseconds?)\b|%/i;

/** A Roman-numeral degree ("the IV chord"). "I" alone is the pronoun. */
const ROMAN = /(?<![\p{L}])(?:II|III|IV|V|VI|VII|ii|iii|iv|vi|vii)(?![\p{L}])/u;

/** A word of two letters or more that reads as a Roman numeral ("mix", "vi", "xi"): refused on doubt. */
const ROMAN_SHAPED = /^(?=[mdclxvi]{2,}$)m{0,3}(?:cm|cd|d?c{0,3})(?:xc|xl|l?x{0,3})(?:ix|iv|v?i{0,3})$/i;

/** Solfège, which names notes in words. */
const SOLFEGE = /(?<!['’])\b(?:do re|re mi|solf[eè]ge|solfa|re|mi|fa|sol|la|ti|si)\b(?!['’])/i;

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

/**
 * "a" before one of these is still the article when a plain word follows
 * ("a sharp attack", "a key idea", "a position where", "a flat hand"; review
 * L3); before anything else in `MUSICAL_AFTER_A`, or at the sentence's end, it
 * is the note.
 */
const ADJECTIVE_AFTER_A = new Set(["sharp", "flat", "key", "position", "shape", "root", "power", "natural", "pedal", "drone"]);

/** Words that cannot follow an article: "play a and then" is the note. */
const NOT_AFTER_ARTICLE = new Set(["and", "or", "then", "is", "was", "to", "in", "on", "at", "with", "for", "of", "works", "sounds", "feels", "has", "makes", "gives", "would", "will", "can", "could", "should", "might", "may", "fits", "comes", "goes"]);

/** A letter A-G with an optional accidental, and a chord quality or a slash bass (in either case: "Em", "em", "Bb", "bb"). */
const NOTE_LOWER = /^[a-g](?:[#♯♭b])?(?:m|maj|min|dim|aug|sus)?$/;
const NOTE_UPPER = /^[A-G](?:[#♯♭b])?(?:maj|min|m|M|dim|aug|sus|add|°|ø|\+)?(?:\/[A-G][#♯♭b]?)?$/u;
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
    // Parts of a hyphenated, dashed or slashed word: "C-sharp", "low-E", "drop-D", "key—G" (review H1).
    // Every part is read; a lowercase letter alone counts too ("e-mail" refused: accepted).
    const parts = core.split(/[-–—/]/u).filter((p) => p.length > 0);
    if (parts.length > 1) {
      for (const part of parts) {
        if (/^[a-gA-G]$/.test(part) || NOTE_LOWER.test(part) || NOTE_UPPER.test(part) || NOTE_PLURAL.test(part)) return true;
      }
      continue;
    }
    const head = core;
    if (head === "a" || head === "A") {
      // The article is capital only at a sentence's start: "the key of A is" is the note.
      if (head === "A" && !sentenceStart) return true;
      // "the key of a", "in a and": after "key of" it is the note.
      if (words[i - 1]?.core.toLowerCase() === "of" && /^keys?$/i.test(words[i - 2]?.core ?? "")) return true;
      const next = words[i + 1];
      if (!next || words[i].raw !== words[i].core) return true; // "in A." ends on the note
      const after = next.core;
      if (!/^\p{Ll}/u.test(after)) return true; // "a C", "A Minor", "a #"
      const low = after.toLowerCase();
      if (NOT_AFTER_ARTICLE.has(low)) return true; // "A is", "play a and"
      if (MUSICAL_AFTER_A.has(low)) {
        // "a sharp attack", "a key idea": the article, when a plain word follows in the same sentence.
        const then = words[i + 2];
        const plain =
          ADJECTIVE_AFTER_A.has(low) &&
          next.raw === next.core &&
          !!then &&
          /^\p{Ll}/u.test(then.core) &&
          !MUSICAL_AFTER_A.has(then.core.toLowerCase()) &&
          !NOT_AFTER_ARTICLE.has(then.core.toLowerCase());
        if (!plain) return true;
      }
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
const TUNING =
  /\b(?:de|re|mis)?tun(?:e|es|ed|ing|ings|er|ers|eful)\b|\bintonation\b|\bpitch(?:es|ed|y)?\b|\bpegs?\b|\bmachine\s+heads?\b|\b(?:right|correct|proper|wrong)\s+notes?\b|\b(?:sounds?|sounding|ring|rings)\s+(?:higher|lower|right|wrong|off|true|sour|bright(?:er)?)\b|\b(?:tight|slack)\w*\s+(?:the\s+|each\s+|a\s+)?strings?\b|\bstrings?\s+(?:a\s+)?(?:\w+\s+)?(?:tight|tighter|slack|higher|lower)\b|\b(?:higher|lower)\s+strings?\b|\bagainst\s+each\s+other\b|\bharmonics?\b|\bfrequenc\w+\b|\b(?:is|are|was|were|go|goes|went|gone|sounds?|sounding|slightly|bit|little|too|gone)\s+(?:sharp|flat)\b/i;

/**
 * A claim about the player: what they did, how they sound or are doing.
 * The model has heard nothing; the app shows what it measured itself.
 */
const ABOUT_PLAYER: readonly RegExp[] = [
  // "If you're tired, rest" is advice; "you're rushing" is a claim. The state words decide.
  /(?<!\b(?:if|when|whenever|once|while|until|as|unless|before|after)\s+)\byou(?:'re|’re| are| were|'ve been|’ve been| have been)\s+(?:\w+ly\s+)?(?:rushing|dragging|ahead|behind|late|early|off|doing|getting better|improving|struggling|sloppy|tense|good|great|clean|close|playing (?:too|well|badly|great|fine|cleanly|in time|out of time))\b/i,
  /\byou\s+(?:seem|seemed|sound|sounded|look|looked|appear|appeared)\b/i,
  /\byou\s+(?:\w+ly\s+)?(?:played|did|rushed|dragged|missed|nailed|improved|scored|struggled|sped up|slowed down)\b/i,
  /\byour\s+(?:last|recent|latest|previous)\b/i,
  /\byour\s+(?:timing|tempo|playing|take|takes|score|scores|grade|grades|result|results|accuracy|progress|session|sessions|run|runs)\s+(?:is|was|were|are|has|have|looks?|sounds?|seems?|improved|got|shows?)\b/i,
  /\b(?:it|that)\s+(?:sounds|looks|seems)\s+like\s+you\b/i,
  /\b(?:sounds|looks|seems)\s+like\s+you\b/i,
  /\bI\s+(?:noticed|heard|saw|can tell|could tell|see|hear|think|know|remember)\b/i,
  // c3cd (re-read HIGH-2, HIGH-3): "it sounds as though", "I've noticed", "common for you".
  /\b(?:sounds?|looks?|seems?|feels?)\s+(?:like|as\s+(?:if|though))\b/i,
  /\bI(?:'ve|'m|'d)?\s+(?:noticed|noticing|heard|hearing|saw|seeing|see|hear|can tell|could tell)\b/i,
  /\b(?:common|typical|normal|usual|natural|hard|easy)\s+for\s+you\b/i,
  // c3cd: a performance in the third person ("this take", "this playing rushes", "the timing drifts late").
  /\b(?:this|that|the|these|those)\s+(?:take|takes|performance|recording|attempt|run|playing|rendition)\b/i,
  /\b(?:here|there)\s*[,.]/i,
  /\b(?:timing|tempo|playing|rhythm|groove|notes?|hands?|fingers?|picking|strumming|beat|line|fills?|phrasing|part)\s+(?:drifts|drifted|lands|landed|falls|fell|lags|lagged|rushes|rushed|drags|dragged|sags|sagged|sits|sat|slips|slipped|wanders|wandered|creeps|crept|tends|wobbles|wobbled|speeds\s+up|sped|slows\s+down|slowed|settles|settled)\b/i,
  /\b(?:notes?|beats?|hands?|fingers?|timing|chords?|changes?)\s+(?:land|fall|drift|lag|rush|drag|sag|wander|creep|come)\s+(?:in\s+)?(?:late|early|behind|ahead|off|too)\b/i,
  /\b(?:late|early|behind|ahead|rushed|dragged|uneven|sloppy|off)\s+(?:here|there|again|today|throughout|in\s+places)\b/i,
  /\b(?:well done|great job|good job|nice work|you've got this)\b/i,
  // c3cb: the habitual present and what the answer would be built on.
  /\b(?:based on|judging by|from what)\b/i,
  /\blast\s+(?:take|takes|session|sessions|time|run|runs|attempt|attempts|practice|recording|week)\b/i,
];

/** Words before "you" that make what follows a condition or a time, not a statement about the player. */
const YOU_SUBORDINATE = new Set(["if", "when", "whenever", "as", "once", "until", "till", "while", "before", "after", "unless", "where"]);
/** "you" followed by one of these is advice about what can be done. */
const YOU_MODAL = new Set(["can", "could", "may", "might", "should", "will", "would", "want", "wants", "need", "needs", "must", "shall"]);
/** Words before "you" that make it an object ("it helps you stay", "for you"). */
const YOU_OBJECT = new Set([
  "help", "helps", "let", "lets", "make", "makes", "give", "gives", "allow", "allows", "for", "to", "with", "keep", "keeps",
  "get", "gets", "teach", "teaches", "train", "trains", "force", "forces", "push", "pushes", "show", "shows", "take", "takes",
  "bring", "brings", "lead", "leads", "stop", "stops", "around", "about", "on", "at", "of", "from", "into", "toward", "towards",
  "without", "like", "ask", "tell", "remind", "reminds", "guide", "guides", "serve", "serves",
]);
/** "your <thing> is / tends / seems ...": a statement about the player's own playing or body. */
const YOUR_STATEMENT =
  /\byour\s+[a-z]+(?:\s+[a-z]+)?\s+(?:is|are|was|were|tends?|seems?|sounds?|feels?|has|have|had|gets?|got|keeps?|drifts?|looks?|needs?|lacks?|stays?|goes|went)\b/gi;

/**
 * "you" as the subject of a verb that states something about the player ("you
 * tend to rush", "you're too tense", "since you struggle"; review H3), unless
 * it follows a word of condition or time (if, when, as, once, until, while, so
 * that, before, after), is followed by a modal (can, should, will, need ...),
 * or is an object ("this helps you relax"). Refused on doubt: "than you think"
 * and "something you enjoy" are dropped with it.
 */
export function speaksOfPlayer(text: string): boolean {
  const words = text.toLowerCase().replace(/’/g, "'").split(/[^a-z']+/).filter(Boolean);
  for (let i = 0; i < words.length; i++) {
    const w = words[i];
    if (w !== "you" && !w.startsWith("you'")) continue;
    if (w === "you'll" || w === "you'd") continue;
    const prev = words[i - 1] ?? "";
    if (YOU_SUBORDINATE.has(prev) || (prev === "that" && words[i - 2] === "so")) continue;
    if (w === "you") {
      const next = words[i + 1];
      if (next === undefined || YOU_MODAL.has(next) || YOU_OBJECT.has(prev)) continue;
    }
    return true;
  }
  for (const m of text.matchAll(YOUR_STATEMENT)) {
    const before = text.slice(0, m.index).toLowerCase().split(/[^a-z']+/).filter(Boolean);
    if (!YOU_SUBORDINATE.has(before[before.length - 1] ?? "")) return true;
  }
  return false;
}

/**
 * The app itself: general advice knows nothing of its screens or settings (the
 * prose run had "adjust the tempo settings in Yames" and "use the app's
 * features"); the app's own help and tools answer about the app. c3cb (review
 * M2): its nouns and its verbs. The grammar allows no capital mid-sentence, so
 * "Tap Start" can only come as "tap start": the verbs are what is read.
 */
const ABOUT_APP =
  /\b(?:yames|the app|this app|app's|apps?\b|settings?|menu|menus|buttons?|screens?|tabs?|icons?|toggle|slider|window|page|panel|drawer|notebook|paths?|built[- ]in|features?|modes?|enable\w*|disable\w*|turn\s+(?:on|off)|switch\s+(?:on|off)|trainer|count[- ]in|drill|drills|(?:each|every|next|another|last|first|new)\s+takes?|record\s+button|scores?|grades?|grading|graded|marks?|passing|pass|level|levels|points|streaks?|threshold|press(?:es|ing)?\s+(?:play|start|stop|record|pause|save|enter|space|it\b|the button|a button)|hit\s+(?:play|start|stop|record|pause))\b/i;
/** "tap" and "click" as verbs: "tap your foot" and "the click" (the metronome's sound) stay. */
const TAP = /\btap(?:s|ped|ping)?\b(?!\s+(?:your|the)\s+(?:foot|feet|toes?)\b)/i;
const CLICK = /(?<!\b(?:the|a|each|every|metronome|metronome's)\s+)\bclick(?:s|ed|ing)?\b/i;

/** Medicine beyond the fixed pain sentence (review M1): the guard runs `PAIN` over the answer too. */
const MEDICAL =
  /\b(?:ibuprofen|paracetamol|acetaminophen|aspirin|naproxen|painkillers?|medication|medicine|medicines|pills?|tablets?|cream|ointment|ice|icing|heat pack|heating pad|compress|brace|splint|doctor|doctors|physio|physiotherapist|physiotherapy|physical therapist|therapist|physician|surgeon|clinic|hospital|diagnos\w*|inflammation|anti[- ]?inflammator\w*|inflammator\w*|specialists?|massage\w*|therap\w*|treat|treats|treated|treating|treatment\w*|heal|heals|healing|healed|recover\w*|injur\w*|sore|soreness|strain\w*|tendons?|ligaments?|nerves?|joints?|tunnel|symptoms?|checked\s+out|get\s+it\s+checked|medical\w*|health\w*|bones?|spine)\b/i;

/** Praise and filler openers (review M1): the coach states, it does not cheer. */
const PRAISE =
  /\b(?:great|good|excellent|nice|fantastic|wonderful|awesome|interesting|amazing|strong|solid|real|terrific|beautiful|lovely)\s+(?:question|job|work|point|choice|thinking|idea|instinct|habit|plan|effort|progress|performance|playing|attempt)\b|\bkeep up the good work\b|\bkeep it up\b|\bwell (?:done|deserved|played)\b|\bnicely\s+done\b|\b(?:awesome|bravo|brilliant|excellent|wonderful|fantastic|amazing|superb|impressive|congratulations|congrats|proud|perfect|perfectly|beautiful|beautifully|lovely)\b|^(?:sure|certainly|absolutely|of course)\b|^(?:great|good|nice|excellent)\s*[,!.]/i;

/** A link without a scheme ("justinguitar.com"), or one spelt out. */
const LINK = /\b[\w-]+\.(?:com|org|net|io|co|edu|uk|de|gov|tv|me|app|dev|fm|info)\b|\bdot com\b/i;

/**
 * Not English though in Latin letters (review M1, "Toca despacio y relaja la
 * mano."): any common function word of es / fr / de / it / pt, or, over four
 * words, fewer than one word in eight from English's function words.
 */
const FOREIGN_WORDS = new Set(["y", "el", "los", "las", "del", "con", "para", "und", "der", "das", "ist", "nicht", "mit", "le", "les", "et", "est", "une", "des", "il", "che", "non", "per", "não", "uma", "com", "een", "het", "niet", "en", "och", "och", "ich", "je", "tu", "vous", "du", "lo", "muy", "pero",
  // c3cd (re-read MEDIUM-5): Portuguese and more Spanish, French, German, Italian.
  "bem", "mais", "muito", "sempre", "seu", "sua", "nao", "voce", "mao", "mano", "devagar", "despacio", "lento", "lenta", "bien", "cada",
  "calma", "pratica", "practica", "toca", "toque", "dich", "auf", "den", "dem", "langsam", "lentement", "doucement", "piano", "subir", "antes"]);
const ENGLISH_FUNCTION_WORDS = new Set([
  "the", "a", "an", "and", "or", "but", "to", "of", "in", "on", "at", "for", "with", "by", "from", "as", "is", "are", "be",
  "it", "its", "it's", "this", "that", "these", "those", "you", "your", "yours", "yourself", "i", "it", "not", "no", "so",
  "if", "when", "then", "than", "while", "until", "before", "after", "each", "every", "any", "some", "more", "less", "can",
  "will", "should", "may", "might", "do", "does", "don't", "keep", "let", "into", "over", "up", "down", "out", "off",
  "just", "only", "also", "too", "very", "what", "how", "all", "both", "few", "they", "them", "their", "there",
  "have", "has", "was", "were", "been", "being", "which", "who", "where", "why", "about", "around", "between", "through",
]);

export function notEnglishWords(text: string): boolean {
  const words = text.toLowerCase().replace(/’/g, "'").split(/[^\p{L}']+/u).filter(Boolean);
  if (words.some((w) => FOREIGN_WORDS.has(w))) return true;
  if (words.length <= 4) return false;
  const english = words.filter((w) => ENGLISH_FUNCTION_WORDS.has(w)).length;
  return english * 8 < words.length;
}

/**
 * The shape the prose grammar allows (`ask/proseGrammar.ts`), held again here:
 * sentences of two words or more, each starting with a capital and ending on a
 * full stop, one space between sentences; words of ASCII letters, a hyphen only
 * between two parts of two letters or more, an apostrophe only in a
 * contraction ('s 't 're 'll 'd 'm 've); a comma only after a word; no capital
 * after a sentence's first letter but "I"; no one-letter word but "a", "I" and
 * a first "A". Everything else (digits, symbols, emoji, slashes, colons,
 * brackets, quotes, a question mark, a line break, a list mark, "E string",
 * "low-E", "drop-D") is outside it.
 */
const CLITIC = "'(?:s|t|re|ll|d|m|ve)";
const PART = `(?:-[a-z]{2,}|${CLITIC})`;
const FIRST_WORD = `(?:A|I(?:${CLITIC})?|[A-Z][a-z]+${PART}*)`;
const NEXT_WORD = `(?:a|I(?:${CLITIC})?|[a-z]{2,}${PART}*)`;
const SENTENCE_SHAPE = new RegExp(`^${FIRST_WORD}(?:,? ${NEXT_WORD})+\\.$`);

export function proseShapeOk(text: string): boolean {
  const sentences = text.split(/(?<=\.) /);
  if (sentences.length === 0 || sentences.length > PROSE_MAX_SENTENCES) return false;
  return sentences.every((s) => SENTENCE_SHAPE.test(s));
}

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

/** c3cd: first and second person, as whole words or the stem of a contraction or compound; "let's" is "let us". */
const PERSON_SET = new Set([...PERSON_WORDS, "i", "u", "let's", "lets'", "y'all", "yall"]);

function lowerWords(text: string): string[] {
  return text.toLowerCase().replace(/’/g, "'").split(/[^a-z']+/).filter(Boolean);
}

export function speaksInPerson(text: string): boolean {
  for (const w of lowerWords(text)) {
    if (PERSON_SET.has(w)) return true;
    // The grammar writes no word that starts with these at all ("yourmind").
    if (PERSON_PREFIXES.some((p) => w.startsWith(p))) return true;
    const stem = w.split("'")[0];
    if (stem && PERSON_SET.has(stem)) return true;
  }
  return false;
}

/** c3cd: a sentence that opens with a question word or an auxiliary (or its contraction): a question, with or without "?". */
const OPENER_SET = new Set(QUESTION_OPENERS);
export function opensAsQuestion(text: string): boolean {
  for (const s of sentencesOf(text)) {
    const first = lowerWords(s)[0];
    if (!first) continue;
    if (OPENER_SET.has(first) || OPENER_SET.has(first.split("'")[0])) return true;
  }
  return false;
}

/**
 * c3ce: every sentence opens with an imperative verb (`IMPERATIVE_OPENERS`,
 * the grammar's own list). A description of the player, praise and a general
 * statement are refused by their shape, whatever their words.
 */
const INSTRUCTION_SET = new Set(IMPERATIVE_OPENERS);

/**
 * A verb that states (third person, or a form of "be" / "have"). Many openers
 * are nouns or adjectives too ("Practice is going well.", "Slow practice
 * allows ...", "Rest helps the hand."): such a verb in the main clause makes
 * the sentence a statement, not an instruction. It may stand only after a
 * word that opens a clause of its own ("Check that the wrist stays relaxed.",
 * "Adjust the pressure until the sound is clear.").
 */
const STATING_VERBS = new Set([
  "is", "are", "was", "were", "has", "had", "been", "does", "isn't", "aren't", "wasn't", "weren't", "hasn't", "doesn't",
  "helps", "allows", "makes", "builds", "keeps", "gets", "becomes", "seems", "looks", "sounds", "tends", "means", "leads",
  "needs", "gives", "shows", "comes", "goes", "takes", "matters", "feels", "stays", "lands", "falls", "drifts", "rushes",
  "drags", "improves", "develops", "creates", "reduces", "increases", "prevents", "causes", "requires", "depends",
  "ensures", "provides", "grows", "lies", "sits", "remains", "appears", "happens", "works", "pays", "counts", "lets",
  "brings", "adds", "turns", "will", "would", "can", "could", "should", "may", "might", "must",
]);
/** Words that open a clause of its own, after which a stating verb is that clause's. */
const CLAUSE_OPENERS = new Set([
  "that", "until", "till", "so", "when", "whenever", "if", "while", "before", "after", "as", "unless", "where", "because",
  "since", "though", "although", "whether", "which", "who", "once", "sure",
]);

export function opensAsInstruction(text: string): boolean {
  const sentences = sentencesOf(text);
  if (sentences.length === 0) return false;
  for (const s of sentences) {
    const words = s.replace(/’/g, "'").split(/[^A-Za-z']+/).filter(Boolean);
    const first = words[0];
    // Capital first letter, the rest lower case, and on the list: "Keep", never "KEEP" or "keep".
    if (!first || !/^[A-Z][a-z]+$/.test(first) || !INSTRUCTION_SET.has(first.toLowerCase())) return false;
    // c3ce: no stating verb in the main clause (before any word that opens a clause of its own).
    for (const w of words.slice(1).map((x) => x.toLowerCase())) {
      if (CLAUSE_OPENERS.has(w)) break;
      if (STATING_VERBS.has(w)) return false;
    }
  }
  return true;
}

/**
 * c3ce (the fresh reader's HIGH list): a claim about the player in plain
 * teaching words, with no "you". What says "now, this time, as it is": the
 * deictics, the observation verbs in the third person, "keeps", "getting".
 * Anywhere in a sentence; refused on doubt ("Keep the hand still now." goes).
 */
const OBSERVATION_WORDS = new Set([
  "here", "now", "today", "tonight", "yet", "currently", "lately", "already", "clearly", "obviously", "apparently",
  "appears", "appeared", "appear", "looks", "looked", "seems", "seemed", "seem", "sounds", "sounded", "keeps", "kept",
  "getting", "becoming", "anymore", "recently", "noticeably", "visibly",
]);
const OBSERVATION =
  /\b(?:is|are|was|were|been)\s+still\b|\bstill\s+(?:is|are|was|were|not|too)\b|\bso\s+far\b|\bright\s+now\b|\bat\s+the\s+moment\b|\b(?:this|that|the\s+current)\s+(?:passage|session|sessions|take|attempt|attempts|playing|performance|practice|time|run|try|week|day)\b/i;

/**
 * c3ce (the reader's praise list, and the orchestrator's): judgement of the
 * player or the practice, which no model has heard.
 */
const JUDGEMENT_WORDS = new Set([
  "improvement", "improvements", "improving", "improved", "progress", "progressing", "impressive", "solid", "excellent",
  "lazy", "sloppy", "careless",
]);
const JUDGEMENT = /\bgood\s+(?:work|control|job|playing|effort|start|progress|sound|timing|rhythm|technique)\b|\bwell\s+done\b|\bkeep\s+(?:it\s+)?up\b|\bgoing\s+well\b|\bgetting\s+better\b|\bbad\s+habits?\b|\bkeep\s+going\b/i;

/**
 * c3ce: a string or fret named by its place or size: "the thick string", "the
 * top string", "from top to bottom" ("top" is ambiguous: physically the top
 * string sounds lowest, the confusion the rule exists for).
 */
const STRING_BY_PLACE =
  /\b(?:thick|thicker|thickest|thin|thinner|thinnest|top|bottom|bass|treble|low|lower|lowest|high|higher|highest|first|last|upper|outer|inner|wound|plain|heavy|heavier|light|lighter|middle)\s+(?:open\s+)?(?:strings?|frets?)\b|\bfrom\s+(?:the\s+)?(?:top|bottom)\s+to\s+(?:the\s+)?(?:top|bottom)\b/i;

/**
 * c3ce round 3 (the second fresh reader's items 1 to 4 and 5): a claim moved
 * into an instruction by a marker of time or comparison ("Stop rushing the
 * changes as before.", "Avoid dragging again.", "Stop squeezing so hard.",
 * "Keep fixing the same mistake."), a fault named as the thing to work on,
 * praise of the playing ("Keep playing this well.", "Keep the steady hands."),
 * a string or fret by a landmark ("the string nearest the floor"), and the
 * runway and a symptom in other words.
 */
const CLAIM_MARKERS = new Set(["again", "weak", "weaker", "uneven", "unevenly", "sloppily", "late", "missing", "badly", "well", "good"]);
const CLAIM =
  /\b(?:as|than)\s+(?:before|earlier|last\s+time|usual|ever)\b|\bthis\s+(?:time|well|badly|way)\b|\blike\s+(?:this|that|before)\b|\bsame\s+(?:mistakes?|errors?|problems?|faults?|spots?)\b|\bso\s+(?:much|hard|badly|well|often|fast|tight|tightly|many|far|long|heavily|heavy|loud|loudly|quickly|smoothly|slowly|stiff|tense|\w+ly)\b|\b(?:fix|fixing|correct|correcting|working\s+on|work\s+on|improve|improving)\b|\bkeep\s+(?:the|this|that|these|those)\s+(?:steady|good|clean|smooth|strong|relaxed|nice|even|solid|great|same|current|lovely|tight)\s+[a-z]+/i;
const LANDMARK =
  /\b(?:nearest|closest|furthest|farthest)\b|\b(?:strings?|frets?)\s+(?:near(?:er)?|close(?:r)?|next)\s+to\s+(?:the\s+)?(?:floor|face|head|body|ceiling|ground|chin|player)\b/i;
const DURATION_WORDS = new Set(["hour", "hours", "minute", "minutes", "week", "weeks", "month", "months", "full", "few", "several", "second", "seconds"]);
const RUNWAY_OR_SYMPTOM =
  /\bthe\s+line\s+as\s+it\s+moves\b|\bfollow\s+the\s+line\b|\bas\s+they\s+come\b|\bfor\s+a\s+beat\b|\b(?:feel|feels|feeling|felt)\s+(?:strange|odd|weird|funny|wrong|off)\b/i;

/** c3ce (the reader's LOW list, refused): "every other" (a count), an address, a tag ending, the app's lane. */
const LOW_REFUSED =
  /\bevery\s+other\b|\bfriends?\b|,\s*(?:right|got\s+it|ok|okay|yeah|yes|alright|all\s+right|sure)\s*[.?!]|\bmoving\s+line\b/i;

/**
 * c3cd: which deny list a single word is on, or null: the vocabulary's test
 * runs every word on the allow-list through it, so no number, note, tuning,
 * app, medical, praise or person word can be on the list.
 */
export function deniedWord(word: string): ProseRejection | null {
  const w = word.toLowerCase();
  // The article is read in context by `namesANote`; "sure" is refused only as an opener ("make sure" is advice).
  if (w === "a" || w === "sure") return null;
  if (NUMBER_WORD.test(w) || ROMAN_SHAPED.test(w)) return "numberWord";
  if (NOTE_LOWER.test(w) || SOLFEGE.test(w) || w === "am") return "noteName";
  if (TUNING.test(w)) return "tuning";
  if (/^(?:bar|bars)$/.test(w)) return "theBar";
  if (ABOUT_APP.test(w) || TAP.test(w) || CLICK.test(w)) return "aboutApp";
  if (PAIN.test(w) || MEDICAL.test(w)) return "medical";
  if (PRAISE.test(w) || JUDGEMENT_WORDS.has(w)) return "praise";
  if (OBSERVATION_WORDS.has(w) || CLAIM_MARKERS.has(w) || /^(?:nearest|closest|furthest|farthest|fix|fixing|correct|correcting|improve|improving)$/.test(w)) return "aboutPlayer";
  if (DURATION_WORDS.has(w)) return "numberWord";
  if (w === "friend" || w === "friends") return "person";
  if (FOREIGN_WORDS.has(w)) return "notEnglish";
  if (PERSON_SET.has(w) || PERSON_SET.has(w.split("'")[0]) || PERSON_PREFIXES.some((p) => w.startsWith(p))) return "person";
  return null;
}

/**
 * c3cd: the words of `text` that are not on the allow-list, in order, each
 * once. A word is lowercased and cut at hyphens; each part must be on the
 * list as written (inflections are explicit there), or be a word on the list
 * plus a possessive "'s". Nothing is derived from a stem.
 */
export function wordsOffList(text: string): string[] {
  const off: string[] = [];
  const seen = new Set<string>();
  for (const raw of text.replace(/’/g, "'").split(/[\s,.;:!?…"()]+/)) {
    if (!raw) continue;
    for (const part of raw.toLowerCase().split("-")) {
      if (!part) continue;
      const ok = PROSE_VOCABULARY.has(part) || (part.endsWith("'s") && PROSE_VOCABULARY.has(part.slice(0, -2)));
      if (!ok && !seen.has(part)) {
        seen.add(part);
        off.push(part);
      }
    }
  }
  return off;
}

/**
 * Whether `text`, a prose answer the model finished (`answered`; a
 * `truncated` one never comes here), may be shown as general advice; and the
 * text to show: its first three whole sentences.
 *
 * c3cd: the deny checks below come first because their reasons say what was
 * wrong; then the person and question checks the grammar already holds; then
 * the allow-list, which is the line that closes it: any word not on it
 * refuses the answer, whatever the lists before it missed.
 */
export function proseOk(text: string | null | undefined): ProseVerdict {
  const said = (text ?? "").replace(/’/g, "'").replace(/\s+/g, " ").trim();
  if (!said || !/\p{L}/u.test(said)) return { ok: false, why: "empty" };
  // c3ce: the off-topic sentence is the app's, not advice: nothing is shown, the plain statement stands.
  if (said.toLowerCase().includes(PROSE_OFF_TOPIC.toLowerCase().replace(/\.$/, ""))) return { ok: false, why: "offTopic" };
  if (said.length > PROSE_MAX_CHARS) return { ok: false, why: "tooLong" };
  if (NOT_LATIN.test(said)) return { ok: false, why: "notEnglish" };
  if (DIGIT.test(said)) return { ok: false, why: "digit" };
  if (MARKUP.test(text ?? "") || LINK.test(said)) return { ok: false, why: "markup" };
  const plainWords = said.split(/[^\p{L}]+/u).filter(Boolean);
  if (NUMBER_WORD.test(said) || ROMAN.test(said) || plainWords.some((w) => w !== "I" && ROMAN_SHAPED.test(w))) return { ok: false, why: "numberWord" };
  if (TUNING.test(said)) return { ok: false, why: "tuning" };
  if (THE_BAR.test(said)) return { ok: false, why: "theBar" };
  if (namesANote(said) || SOLFEGE.test(said)) return { ok: false, why: "noteName" };
  if (bannedClaimsIn(said, true).length > 0) return { ok: false, why: "bannedClaim" };
  if (ABOUT_PLAYER.some((re) => re.test(said)) || speaksOfPlayer(said)) return { ok: false, why: "aboutPlayer" };
  if (ABOUT_APP.test(said) || TAP.test(said) || CLICK.test(said)) return { ok: false, why: "aboutApp" };
  if (PAIN.test(said) || MEDICAL.test(said)) return { ok: false, why: "medical" };
  if (PRAISE.test(said)) return { ok: false, why: "praise" };
  // c3ce: a claim about the player in plain words, judgement, a string by its place, the reader's LOW list.
  const lowered = lowerWords(said);
  if (OBSERVATION.test(said) || lowered.some((w) => OBSERVATION_WORDS.has(w))) return { ok: false, why: "aboutPlayer" };
  if (JUDGEMENT.test(said) || lowered.some((w) => JUDGEMENT_WORDS.has(w))) return { ok: false, why: "praise" };
  if (STRING_BY_PLACE.test(said) || LANDMARK.test(said)) return { ok: false, why: "stringName" };
  // c3ce round 3: a claim or praise carried by a marker; a duration or a vague count; the runway; a symptom.
  if (CLAIM.test(said) || lowered.some((w) => CLAIM_MARKERS.has(w))) return { ok: false, why: "aboutPlayer" };
  if (lowered.some((w) => DURATION_WORDS.has(w))) return { ok: false, why: "numberWord" };
  if (RUNWAY_OR_SYMPTOM.test(said)) return { ok: false, why: /feel|felt/i.test(said.match(RUNWAY_OR_SYMPTOM)?.[0] ?? "") ? "medical" : "aboutApp" };
  if (LOW_REFUSED.test(said)) return { ok: false, why: /every\s+other/i.test(said) ? "numberWord" : /moving\s+line/i.test(said) ? "aboutApp" : "person" };
  if (notEnglishWords(said)) return { ok: false, why: "notEnglish" };
  // The grammar's own shape (leg c3cb): nothing the prose grammar could not have written is shown.
  if (/[\r\n]/.test((text ?? "").trim()) || !proseShapeOk(said)) return { ok: false, why: "shape" };
  // c3cd: what the grammar also holds (no person, no question opener), then the allow-list, last.
  if (speaksInPerson(said)) return { ok: false, why: "person" };
  if (opensAsQuestion(said)) return { ok: false, why: "question" };
  if (!opensAsInstruction(said)) return { ok: false, why: "notInstruction" };
  if (wordsOffList(said).length > 0) return { ok: false, why: "vocabulary" };
  return { ok: true, text: said };
}

/**
 * A typed English question that names pain (guardrail 4): never sent to the
 * model; the answer is one fixed sentence. Tiredness and soreness after a long
 * Session are not pain ("tired", "sore" go to the model as advice).
 */
const PAIN =
  /(?<!\ba\s)\bpain\b(?!\s+no\s+gain)|\b(?:pains|painful|hurt|hurts|hurting|ache|aches|ached|aching|achy|(?:head|back|wrist|finger|hand|arm|neck|shoulder|thumb|elbow)aches?|numb|numbness|numbed|numbing|tingle|tingles|tingled|tingling|tingly|pins and needles|injury|injuries|injured|tendinitis|tendonitis|tendon|carpal|rsi|cramp|cramps|cramping|swollen|swelling|sprain|sprained)\b/i;

export function asksAboutPain(text: string): boolean {
  return PAIN.test(text);
}
