/**
 * The authored advice's lookup (leg adv2; design in `plans/coach/progress/adv1.md`
 * sections 3 to 5).
 *
 * The help search's own machinery (`search.ts`: `tokenize`, BM25, the
 * `SearchFloor` shape), not a second ranker: each entry is one document, its
 * `asks` counted `ADVICE_ASK_WEIGHT` times (as a Step's title is) and its
 * answer once. Below `ADVICE_FLOOR` the answer is none, and Ask says what it
 * says today. A question `asksAboutTuning` or `asksAboutPain` catches never
 * reaches the ranking.
 *
 * **Dark.** Every function here answers null while `adviceOffered()` is false,
 * and reads no entry text: `adviceFor` only looks at a file already loaded,
 * and only `primeAdvice` loads one, which does nothing while the switch is off.
 *
 * Pure apart from the loader's cache: no React, no store, no i18n.
 */
import { asksAboutTuning } from "../helpMatch";
import { matchCard, normalizeQuestion } from "../match";
import { asksAboutPain } from "../../proseGuard";
import { BM25_K1, bm25, collection, idfOf, tokenize, type Collection, type SearchFloor } from "../search";
import { ADVICE_IDS, ADVICE_LANGS, adviceLoaded, adviceOffered, loadAdvice, ADV12_EXTRA_PRONE_IDS, SYMPTOM_PRONE_IDS, type AdviceFile, type AdviceId } from "./advice";

/**
 * How many times an entry's `asks` count in its document; the answer counts
 * once. Chosen with the floor on `fixtures/en.json` (`advice.lookup.test.ts`,
 * ADVICE_REPORT=1; the grid is in `plans/coach/progress/adv2.md`).
 */
export const ADVICE_ASK_WEIGHT = 1;
/**
 * How many times its answer counts. The design said once; the grid says not
 * at all: an answer's own words ("the minor pentatonic" in `jam.soloStart`)
 * pulled theory and set-up questions over any floor that kept them out, and
 * with the answer in, the best floor kept 26 of 76 first against 44 without.
 */
export const ADVICE_ANSWER_WEIGHT = 0;

/**
 * Below it the answer is none. Two ways over it, as `SEARCH_FLOOR`: a strong
 * score with some strength, or a fair score with more of the question's weight
 * matched; both need strength, so one shared word never carries a question.
 * adv4: fitted on `fixtures/en.json` with no near miss of it or of
 * `fixtures/en-2.json` through (5.98/0.230 or 3.30/0.336 at the edge), then
 * moved away from the nearest near misses ("my low E keeps going sharp"
 * 6.42/0.213, "how do I record my screen" 5.98/0.335) to a margin, at the cost
 * of one question on the test set (`plans/coach/progress/adv4.md`).
 * adv7: refitted on all four development sets' near misses (en.json to
 * en-4.json); the second way's strength raised from 0.36 to 0.40, away from
 * "how do I record my screen" (6.37/0.349), and its score lowered from 4.5
 * to 3.5, halfway to "what time is it" (2.57/0.798), so a short question
 * whose words are all an entry's ("how do I get faster", 4.39/0.793) passes
 * (`plans/coach/progress/adv7.md`).
 */
export const ADVICE_FLOOR: SearchFloor = [
  { score: 7.0, strength: 0.22 },
  { score: 3.5, strength: 0.4 },
];

/**
 * Words players use for the same thing, folded to one term in English (adv7),
 * after `search.ts`'s own stem and only inside this lookup (the app's search
 * is untouched). Both spellings, the comparative and adverb of a handful of
 * playing adjectives, and a few colloquial words for one technique. Applied
 * to the asks and to the question alike, so it adds no word to either: it
 * only lets "wobble" meet "vibrato" and "practising" meet "practice".
 * Keys are stemmed tokens (`stem("practising")` is "practis").
 */
export const ADVICE_SYNONYMS: Readonly<Record<string, string>> = {
  // British and American spellings, and the stem's two forms of one word.
  practis: "practice",
  practise: "practice",
  practic: "practice",
  memoriz: "memorise",
  memorize: "memorise",
  memoris: "memorise",
  chang: "change",
  // The comparative and the adverb of the adjectives players type about their playing.
  faster: "fast",
  fastest: "fast",
  quick: "fast",
  quicker: "fast",
  quickly: "fast",
  slower: "slow",
  slowly: "slow",
  cleaner: "clean",
  cleanly: "clean",
  smoother: "smooth",
  smoothly: "smooth",
  evenly: "even",
  quieter: "quiet",
  quietly: "quiet",
  softer: "soft",
  softly: "soft",
  louder: "loud",
  loudly: "loud",
  tighter: "tight",
  // One technique, several words. adv8 (review adv7 finding 2): not "shak" / "shaky", which
  // fold a hand that shakes or a shaky timing onto vibrato; not "tension", which folds string
  // tension (gear) onto a relaxed grip. adv9 (review adv8 finding 4): not "shake" either, which
  // folded "my hands shake when I play" onto vibrato; only the phrase "shake a note / the string"
  // folds (`SHAKE_A_NOTE`, below).
  wobble: "vibrato",
  wobbl: "vibrato",
  wobbly: "vibrato",
  switch: "change",
  swap: "change",
  transition: "change",
  film: "record",
  video: "record",
  sesh: "session",
  stiff: "tense",
  // The stem keeps a word ending in "us" whole (`search.ts`), so these are the keys (adv8, review adv7 finding 4).
  nervous: "nerve",
  anxious: "nerve",
  anxiety: "nerve",
  flub: "mistake",
  fingerpick: "fingerstyle",
  plectrum: "pick",
  groovy: "groove",
  improv: "improvise",
  improvis: "improvise",
  improvisation: "improvise",
  tablature: "tab",
};

/** Whether the lookup folds `ADVICE_SYNONYMS` (adv7's measured choice; the report's grid compares both). */
export const ADVICE_FOLD = true;

const SHAKE_A_NOTE = /\bshak(e|es|ing) ((on|to|into|in) )?((a|the|my|each|every|that|this) )?(\w+ )?(note|string)s?\b/gi;
/** A hand, finger, arm or the player as the subject of "shake": nerves or tiredness, not vibrato. */
const BODY_SHAKES = /\b(hands?|fingers?|arms?|wrists?|thumbs?|legs?|knees?|body|voice)( (?!to\b)\w+){0,2} (shake|shakes|shaking|shook|start shaking|starts shaking)\b/i;

/** The lookup's terms: `search.ts`'s `tokenize`, then, in English, `ADVICE_SYNONYMS`. */
export function adviceTokens(text: string, lng: string, asDocument = false, fold = ADVICE_FOLD): string[] {
  // adv9 (review adv8 finding 4): "shake" is vibrato only as "shake a note / the string", folded as a
  // phrase before the words are split, so a hand that shakes keeps its own word (the nerves entry's).
  // adv9c (review adv9a finding 4): never when a hand, finger or arm is what shakes ("my left hand
  // shakes on every note", "my hands shake on the strings when people watch").
  const foldShake = fold && lng === "en" && !BODY_SHAKES.test(text);
  const tokens = tokenize(foldShake ? text.replace(SHAKE_A_NOTE, "vibrato") : text, lng, asDocument);
  return fold && lng === "en" ? tokens.map((t) => ADVICE_SYNONYMS[t] ?? t) : tokens;
}

/** The language of `lng` the lookup answers in, or null: only `ADVICE_LANGS` (calibrated on their own fixtures). */
export function adviceLang(lng: string): string | null {
  if (ADVICE_LANGS.includes(lng)) return lng;
  const base = lng.split("-")[0];
  return ADVICE_LANGS.includes(base) ? base : null;
}

/** Whether Ask may answer from the authored set in `lng`: the switch on and the language calibrated. */
export function adviceAnswers(lng: string): boolean {
  return adviceOffered() && adviceLang(lng) !== null;
}

/**
 * Load the words for `lng` ahead of the first question (the app starting and
 * its language changing, in `MainWindow`; Ask's panel mounting, again), so the
 * synchronous answer chain finds them (adv5: priming only on the panel's mount
 * let the first question race the load, review adv2 finding 4). Does nothing, and loads nothing,
 * while the switch is off or the language is not calibrated.
 */
export function primeAdvice(lng: string): void {
  if (!adviceAnswers(lng)) return;
  void loadAdvice(adviceLang(lng)!).catch(() => {});
}

// ---------------------------------------------------------------------------
// The index and the ranking
// ---------------------------------------------------------------------------

/**
 * How an entry is ranked. "pooled": the entry is one document of all its asks
 * (adv2). "bestAsk": every ask is a document of its own, and an entry scores
 * what its best single ask scores, so one ask matching in full outranks three
 * matching in part, and an entry's ask count does not dilute it. "distinct":
 * pooled, with each word counted once per entry.
 */
export type AdviceRank = "pooled" | "bestAsk" | "distinct";
export const ADVICE_RANK: AdviceRank = "pooled";

export type AdviceIndex = {
  lng: string;
  ids: AdviceId[];
  docs: Collection;
  /** Every ask its own document (the "bestAsk" ranking), and the entry (an index into `ids`) each belongs to. */
  askDocs: Collection;
  askOwner: number[];
  rank: AdviceRank;
  /** Whether `ADVICE_SYNONYMS` folds the terms (the question is folded as the asks were). */
  fold: boolean;
  /** The generic terms: in the asks of more than `ADVICE_GENERIC_OVER` entries ("best", "way", "play"). */
  generic: ReadonlySet<string>;
  /** Each entry's own terms (an index into `ids`): its asks' and its title's, folded. */
  entryTerms: ReadonlyArray<ReadonlySet<string>>;
  /** Every term of every entry's asks and title: a question's word outside it is out of vocabulary. */
  vocab: ReadonlySet<string>;
  /** adv12: each entry's asks and title, one term set each (an index into `ids`), for `closeRestatement`. */
  phrasings: ReadonlyArray<ReadonlyArray<ReadonlySet<string>>>;
};

/**
 * One entry found: its id, its BM25 and its strength (as `SearchHit.strength`),
 * whether the question shares a content word with it, whether every word of the
 * question is in the set's vocabulary, and what share of them is not (the gate).
 */
export type AdviceHit = { id: AdviceId; score: number; strength: number; content: boolean; known: boolean; unknownShare: number };

/**
 * The out-of-vocabulary gate (adv8, review adv7 F2): an entry is shown only
 * when the question shares at least one CONTENT word with that entry's asks or
 * title, a term that is not generic (`ADVICE_GATE_MODE` says which questions
 * are held to it). "Best way to grow tomatoes" reached `songs.learn` on "best"
 * and "way" alone; neither is content, so it gets none.
 *
 * A term in the asks of more than this many entries is generic: it says how a
 * player asks, not what about ("best", "way", "better", "play", "get"). Read
 * off the asks themselves, never written by hand from a fixture; the value
 * chosen on the development sets (`plans/coach/progress/adv8.md`). Measured:
 * "best" is in three entries' asks and "way" in four, while "chord", "pick",
 * "string" and "song" are in nine to seventeen, so no threshold makes "best way"
 * generic without making the subject words generic too. Held to every question
 * the gate cost 37 of 430 firsts at six and 262 at one. Held only to a question
 * of which half the words or more are unknown to the set ("half"), a content
 * word is one only the winning entry has (one), and it costs nothing.
 */
export const ADVICE_GENERIC_OVER = 1;
/**
 * Which questions must pass the content test (adv8, measured on the six
 * development sets, `plans/coach/progress/adv8.md`): "always" every question;
 * "oov" only one holding a word no entry's asks or title hold; "half" only one
 * of which at least half the words are such ("best way to grow tomatoes":
 * "grow" and "tomatoes"); "off" none.
 */
export type AdviceGateMode = "off" | "always" | "oov" | "half";
export const ADVICE_GATE_MODE: AdviceGateMode = "half";

export function buildAdviceIndex(
  file: AdviceFile,
  lng: string,
  askWeight = ADVICE_ASK_WEIGHT,
  answerWeight = ADVICE_ANSWER_WEIGHT,
  rank: AdviceRank = ADVICE_RANK,
  fold = ADVICE_FOLD,
  genericOver = ADVICE_GENERIC_OVER,
): AdviceIndex {
  const ids: AdviceId[] = [];
  const docs: string[][] = [];
  const askDocs: string[][] = [];
  const askOwner: number[] = [];
  const entryTerms: Set<string>[] = [];
  const phrasings: Set<string>[][] = [];
  const entriesWith = new Map<string, number>();
  for (const id of ADVICE_IDS) {
    const text = file.entries[id];
    // adv12: the triage entry is never ranked: a question reaches it only through the symptom route.
    if (!text || id === TRIAGE_ID) continue;
    const words: string[] = [];
    const asks = text.asks.map((a) => adviceTokens(a, lng, true, fold));
    const askTerms = new Set(asks.flat());
    for (const t of askTerms) entriesWith.set(t, (entriesWith.get(t) ?? 0) + 1);
    entryTerms.push(new Set([...askTerms, ...(text.title ? adviceTokens(text.title, lng, true, fold) : [])]));
    phrasings.push([...asks.map((a) => new Set(a)), ...(text.title ? [new Set(adviceTokens(text.title, lng, true, fold))] : [])]);
    for (let i = 0; i < askWeight; i++) for (const a of asks) words.push(...a);
    const answer = adviceTokens(text.answer, lng, true, fold);
    for (let i = 0; i < answerWeight; i++) words.push(...answer);
    for (const a of asks) {
      askDocs.push(a);
      askOwner.push(ids.length);
    }
    ids.push(id);
    // "distinct": each word once per entry, so a word its asks repeat ("players" three times in
    // `mind.comparing`) weighs no more than a word one ask says.
    docs.push(rank === "distinct" ? [...new Set(words)] : words);
  }
  const generic = new Set([...entriesWith].filter(([, n]) => n > genericOver).map(([t]) => t));
  const vocab = new Set(entryTerms.flatMap((s) => [...s]));
  return { lng, ids, docs: collection(docs), askDocs: collection(askDocs), askOwner, rank, fold, generic, entryTerms, vocab, phrasings };
}

/** The gate's test: whether `terms` (the question's) hold a content word of entry `doc` (an index into `ids`). */
function sharesContent(terms: readonly string[], index: AdviceIndex, doc: number): boolean {
  const own = index.entryTerms[doc];
  return terms.some((t) => !index.generic.has(t) && own.has(t));
}

/**
 * Whether the gate lets `hit` through, by `mode` (`ADVICE_GATE_MODE`): "off"
 * always; "always" only when the question shares a content word with the
 * entry; "oov" when every word of the question is in the set's vocabulary or
 * it shares a content word; "half" (the shipped mode) when less than half the
 * question's words are outside the vocabulary or it shares a content word, so
 * only a mostly unknown question ("best way to grow tomatoes") must share a
 * content word with the entry it would get. Its measured cost on a fresh set
 * is in `plans/coach/progress/adv9.md`.
 */
export function passesGate(hit: AdviceHit, mode: AdviceGateMode = ADVICE_GATE_MODE): boolean {
  switch (mode) {
    case "off":
      return true;
    case "always":
      return hit.content;
    case "oov":
      return hit.known || hit.content;
    case "half":
      return hit.unknownShare < 0.5 || hit.content;
  }
}

const CACHE = new WeakMap<AdviceFile, AdviceIndex>();

function indexFor(file: AdviceFile, lng: string): AdviceIndex {
  let index = CACHE.get(file);
  if (!index) CACHE.set(file, (index = buildAdviceIndex(file, lng)));
  return index;
}

/** The entries nearest `query`, best first; with `floor` null, every entry that shares a word (the calibration run). */
export function rankAdvice(query: string, index: AdviceIndex, floor: SearchFloor | null = ADVICE_FLOOR): AdviceHit[] {
  const terms = [...new Set(adviceTokens(query, index.lng, false, index.fold))];
  if (terms.length === 0 || index.ids.length === 0) return [];
  const docs = index.rank === "bestAsk" ? index.askDocs : index.docs;
  const n = docs.lengths.length;
  // What the whole question says, in the collection's idf; a word no document has counts in full.
  const said = terms.reduce((sum, t) => sum + idfOf(n, docs.postings.get(t)?.docs.length ?? 0), 0);
  let { scores } = bm25(docs, terms);
  if (index.rank === "bestAsk") {
    const best = new Map<number, number>();
    for (const [ask, score] of scores) {
      const entry = index.askOwner[ask];
      if (score > (best.get(entry) ?? 0)) best.set(entry, score);
    }
    scores = best;
  }
  const hits: AdviceHit[] = [];
  const unknownShare = terms.filter((t) => !index.vocab.has(t)).length / terms.length;
  const known = unknownShare === 0;
  for (const [doc, score] of scores) {
    const strength = said > 0 ? score / (said * (BM25_K1 + 1)) : 0;
    if (floor && !floor.some((f) => score >= f.score && strength >= f.strength)) continue;
    hits.push({ id: index.ids[doc], score, strength, content: sharesContent(terms, index, doc), known, unknownShare });
  }
  hits.sort((a, b) => b.score - a.score || ADVICE_IDS.indexOf(a.id) - ADVICE_IDS.indexOf(b.id));
  return hits;
}

/**
 * The questions no entry may answer whatever it scores: tuning (the owner's
 * rule), pain (a fixed sentence), and a question a fact card answers
 * (`matchCard`: the player's own Take, progress or pass mark, a Path, a term).
 * The card engine runs before the advice engine in Ask's chain anyway; asking
 * here too keeps the lookup safe wherever it is called from (adv4: "am I
 * improving at my chord changes" scored 12.3 for `chords.strumAndChange` once
 * the entries had more asks).
 */
export function adviceRefuses(text: string): boolean {
  return asksAboutTuning(text) || asksAboutPain(text) || matchCard(text) !== null || tuningSymptom(text) || notAdvice(text);
}

/** No technique that moves the pitch, and no pain, named anywhere: "my bends are flat" is a bending question. */
const NO_TECHNIQUE =
  "^(?!.*\\b(bend|bends|bending|bent|vibrato|slide|slides|sliding|slid|press|presses|pressing|pressed|squeez\\w*|grip\\w*|pain|pains|painful|hurts?|hurting)\\b)";
/** A string or the instrument, named as such. */
const STRONG = "strings?|guitars?|bass|instrument|(my|the|that|this) [a-g] string|(low|high|top|bottom) [a-g]( string)?";
/** A subject that says less ("it", "my g"): only with a verb of drifting. */
const WEAK = "it|(my|the) [a-g]";
const DRIFT = "keeps? going|keeps? getting|kept going|goes|go|going|went|gone|drifts?|drifting|drifted|slips?|slipping|slipped|creeps?|creeping|drops?|dropped|dropping";
const ADVERB = "(always|still|just|constantly|really|slowly|all|already) ";
/** Not a note's name ("f sharp"), an interval, a technique or the tone ("flat wound", "flat fingers", "flat and boring"). */
const SHARP_FLAT =
  "(?<!\\b[a-g] )(sharp|flat)(er|ter)?\\b(?! (pick|wound|fingers?|hand|palm|wrist|third|fifth|five|seventh|seven|nine|ninth|\\d|and (tinny|thin|bright|dull|boring|lifeless|harsh)))";

/**
 * A tuning symptom without a tuning word (adv6, review R1): a string or the
 * instrument going or sounding sharp or flat, going out, not staying in pitch,
 * sour up the neck, detuning. General advice only, so such a question gets no
 * entry and the honest line: `asksAboutTuning` (Ask's rule 1, for every
 * player with the switch off) is left exactly as on `coach` (review adv6,
 * findings 1 and 2). `adviceRefuses` asks about pain before it.
 */
const TUNING_SYMPTOM: readonly RegExp[] = [
  `${NO_TECHNIQUE}.*\\b(${STRONG}) (${ADVERB})?((has|have|had) )?(${DRIFT}|gets?|getting|got|ends up|sounds?|sounding|seems?|is|are|was|were)( \\w+)?( \\w+)? ${SHARP_FLAT}`,
  `${NO_TECHNIQUE}.*\\b(${WEAK}) (${ADVERB})?((has|have|had) )?(${DRIFT})( \\w+)? ${SHARP_FLAT}`,
  `${NO_TECHNIQUE}^(is|are) (my|the) (${STRONG}) (\\w+ )?${SHARP_FLAT}`,
  `${NO_TECHNIQUE}.*\\b(${STRONG}) (${ADVERB})?((has|have|had) )?(keeps? |kept )?(go|goes|going|went|gone|drifts?|drifting|drifted|slips?|slipping|slipped)( \\w+)? out( of pitch)?( (again|overnight|quickly|so quickly|so fast|all the time|constantly|every \\w+|after \\w+)\\b.*)?$`,
  `${NO_TECHNIQUE}.*\\b(${STRONG}|it)( \\w+)? ((will|does|do|can) not |never |not |just |always )?(stay|stays|hold|holds|keep|keeps)( \\w+){0,2} (in |at |on )?pitch\\b`,
  `${NO_TECHNIQUE}.*\\bout of pitch\\b`,
  `${NO_TECHNIQUE}.*\\b(${DRIFT}) (down|up) in pitch\\b`,
  `${NO_TECHNIQUE}.*\\b(detunes|detuning)\\b`,
  `${NO_TECHNIQUE}.*\\b(${STRONG}|everything|chords?|notes?)( \\w+){0,2} (sounds?|sound|sounding|is|are|go|goes|gets?|get|play|plays)( \\w+)? (${SHARP_FLAT}|sour\\b).*\\b(up the neck|higher up|high up|higher frets?|at the (12th|twelfth) fret|the higher (i|you|we) (go|play|get|move)|(further|farther) up)\\b`,
  // adv8 (en-6, now a development set): "chords sound off the higher up the neck I go".
  `${NO_TECHNIQUE}.*\\b(${STRONG}|everything|chords?|notes?)( \\w+){0,2} (sounds?|sound|sounding|is|are|go|goes|gets?|get)( \\w+)? (off|wrong|weird|odd|sour|worse)\\b.*\\b(up the neck|higher up|high up|higher frets?|at the (12th|twelfth) fret)\\b`,
  // en-4's class (adv6): a string or everything, a verb, sharp or flat ("the b string to stop sounding sharp").
  `${NO_TECHNIQUE}.*\\b(strings?|everything)( \\w+){0,2} (sounds?|sound|sounding|is|are|seems?|goes|go|going|gets?|getting|keeps?)( \\w+){0,2} ${SHARP_FLAT}`,
  // adv7 (en-4, now a development set; review adv6's "sounds off against the track"): a string or the
  // instrument sounding wrong or off beside the other strings, the track or another instrument.
  `${NO_TECHNIQUE}.*\\b(${STRONG}|everything|it)( \\w+){0,2} (sounds?|sound|sounding|is|are|seems?) (\\w+ )?(wrong|off|weird|odd|sour|out)( \\w+)? (next to|against|compared to|compared with|beside|with) (the |my |a )?(other strings?|rest|track|backing|backing track|recording|song|piano|keyboard|other guitar|guitar|bass)\\b`,
].map((s) => new RegExp(s));

export function tuningSymptom(text: string): boolean {
  const s = normalizeQuestion(text).replace(/\?/g, "").trim();
  return TUNING_SYMPTOM.some((re) => re.test(s));
}

/**
 * adv9 (review adv8 finding 1, en-8's "fret buzz on just the b string"): a buzz or a rattle
 * located on a NAMED string or at a named place on the instrument, with nothing in the question
 * about the fretting hand, is a symptom whose cause the words cannot tell (set-up as often as
 * technique), so it gets no entry. A class, not a sentence: the three parts are read separately.
 *
 * - The sound: buzz, buzzing, buzzy, a rattle, rattling.
 * - The place: a string by name ("the b string", "my low e", "the open a", "the 3rd string",
 *   "the thinnest string"), one string alone ("just one string", "a single string"), or a part of
 *   the instrument (the nut, the bridge, the saddle, the pickups, the body, the headstock, the
 *   tuners). "A string" is the article, not the A string: only "the / my / that / this / just /
 *   only / open / low / high a string" names it. A named fret, the open strings and the neck's
 *   regions are the patterns above.
 * - No fretting-action cue anywhere: press, fret it / them / a note, fretting, a finger or
 *   fingertip, a barre, a chord or its shape, the hand, the thumb, pressure, a hammer-on,
 *   pull-off, slide or bend. With one ("my g string buzzes when I fret it", "the b string buzzes in
 *   my barre chord") it is a technique question and reaches the ranking.
 */
/**
 * adv11 (en-11's misleading card, "squeezing harder makes no difference, dead note on the 7th fret of
 * the a string"): a fault at a place does not only buzz. The class's SOUND is every way a note fails
 * there: a buzz or rattle, a dead, choked, muted or muffled note, a note that dies, cuts out or frets
 * out, that does not ring or sustain, a thud, a plink, a sitar-like or tinny sound. The set-up classes
 * (`BUZZ_AT_A_PLACE`, `BUZZ_DESPITE`, `HANDS_RULED_OUT` and the fret patterns) read this; a cue of the
 * player's hands still makes it a technique question where it did before ("my g string sounds dead in
 * my c chord" ranks). Not "mute" or "muting" (the techniques), not "palm muted", not "dead notes" as the
 * percussive technique unless a place or a failed remedy is named with them.
 */
const FAULT_SOUND =
  // Review adv11: "is still dead", "went completely dead"; the tone of a fault ("sounds dull", "is thin", "lifeless"),
  // as a phrase only ("the thin strings" is a place, not a sound); "play dead notes" is the technique.
  "\\b(buzz\\w*|rattl\\w*|(?<!\\b(play|plays|playing|played) )dead (notes?|spots?|frets?|sounds?|sounding)|deadens?|(is|are|was|were|goes|go|went|gone|sounds?|sounding|comes? out|came out)( \\w+){0,2}? dead" +
  "|(is|are|was|were|sounds?|sounding|comes? out|came out)( \\w+){0,2}? (dull|thin)|lifeless|chok(e|es|ed|ing)|(?<!\\bpalm )muted|muffl\\w*|thud\\w*|plink\\w*|plunk\\w*|clunk\\w*|clank\\w*|sitar\\w*|tinny" +
  "|(die|dies|died|dying|cuts?|cutting|fret|frets|fretted|fretting|fizzles?|fizzled) (out|off|away)|dies|(does|do|did|will|would|can) not (\\w+ )?(ring|rings|sustain|sustains)|not ringing|no sustain)\\b";
const NAMED_STRING =
  "\\b((the|my|that|this|just|only|open|low|high) [a-g]|[b-g]|low|high|top|bottom|thickest|thinnest|lowest|highest|first|second|third|fourth|fifth|sixth|[1-6](st|nd|rd|th)) strings?\\b" +
  "|\\b(low|high|open) [a-g]\\b|\\b(the|my) [b-g]\\b(?! (chord|major|minor|note|scale|shape|sharp|flat))" +
  "|\\b(just|only) (one|a single|the one) strings?\\b|\\b(one|a single|the same) string (buzz\\w*|rattl\\w*)" +
  // adv9c (review adv9a finding 2, en-9's "buzz on the low end"): a group of strings or a region of
  // them names a place as much as one string does.
  // Not "bass strings": the strings of a bass ("bass strings ring and buzz" is the muting entry's ask).
  "|\\b(lower|upper|wound|unwound|plain|treble|thick|thicker|thin|thinner|heavy|heavier|light|lighter|bottom two|top two|bottom three|top three) strings\\b" +
  "|\\bthe (low|high|top|bottom|bass|treble) (end|side)\\b";
const NAMED_PLACE = "\\b(nut|bridge|saddle|pickups?|body|headstock|tuners|tuning pegs?|machine heads?)\\b";
// adv9c (review adv9a finding 3): "when i fret the g string", the pinky, a squeeze or grip, and
// picking or strumming hard are the hands too.
const FRET_HAND_CUE =
  "\\b(press\\w*|fret (it|them|that|this|a note|the note|notes)|(i|we|you|to|when|while|and) fret (a|an|the|my|this|that|each|every)|fretted|fretting|fingers?|fingertips?|fingering|pinky|pinkie|squeez\\w*|grip\\w*|barre\\w*|bar chords?|chords?|shapes?|hands?|thumb|pressure|hammer\\w*|pull ?offs?|slid\\w*|bend\\w*|palm mut\\w*|mute|mutes|muting)\\b";
const PICK_CUE =
  "\\b(pick|picks|picking|picked|strum|strums|strumming|strummed|dig|digs|digging) (in |it |them |the strings? )?(too |really |very |so |a bit )?(hard|harder|lightly|softly|soft|light)\\b";
const FRETTING_CUE = `${FRET_HAND_CUE}|${PICK_CUE}`;
/**
 * adv9c (review adv9a finding 1): a fretting cue that the question itself rules out is no cue. A
 * contrast ("even when I press", "no matter how hard I press", "unless I press hard", "never on
 * fretted notes", "however hard I press", "whatever I do with my fingers") cancels what follows it
 * up to the end of its clause, and a cue that holds everywhere ("on every chord", "in all my chord
 * shapes", "always") locates nothing. What is left is read for a cue; the sound and the place are
 * read on the whole question.
 */
const CLAUSE_END = "(?=\\b(and|but|so|or|is|are|was|were|why|how|what|should|could|would|because)\\b|$)";
const CUE_CANCELLED: readonly RegExp[] = [
  // To the end of the clause: the question has lost its commas by now (`normalizeQuestion`), so the
  // clause ends at a conjunction or a question's verb ("even when I press hard, is my finger ...").
  // adv10: "it does not matter how hard I press" is "no matter how hard I press".
  new RegExp(`\\b(no matter (how|what|where|which)|(does|do|did) not matter (how|what|where|which)|regardless|even (when|if|though|with|after|while|\\w+ing)|unless|however (hard|much|firmly|lightly|i)|whatever|whichever|not when|not even|not on)\\b.*?${CLAUSE_END}`, "g"),
  /\b(on |in |with |for |across )?(every|each|all( of)?( the| my)?|any|always)( \w+)? (chords?|shapes?|notes?|frets?|fretted notes?|fingers?|fingerings?)\b/g,
  /\b(always|every time|all the time)\b/g,
];
/**
 * adv10 (review adv9c finding 4): "never" rules a cue out only as a contrast ("never on fretted
 * notes", "never when I fret it", "never with a capo") or when what it negates is the hands' own
 * action ("I never press hard"). "I never know where to put my fingers so the g string buzzes"
 * keeps its cue.
 */
const NEVER_SPAN = new RegExp(`\\bnever\\b.*?${CLAUSE_END}`, "g");
const NEVER_CONTRAST = /^never (on|when|with|in|for)\b/;
const CUE_VERB = /\b(press\w*|fret|frets|fretted|fretting|squeez\w*|grip\w*|barre\w*|pick|picks|picking|picked|strum\w*|dig|digs|digging|mut\w*|bend\w*|slid\w*|hammer\w*)\b/;
function cuesLeft(s: string): string {
  // adv11: "the note frets out" is the sound, not the hands.
  const left = CUE_CANCELLED.reduce((t, re) => t.replace(re, " "), s.replace(/\bfret(s|ted|ting)? (out|off)\b/g, " "));
  // Review adv10 finding 2: "I never press hard enough" is the player's own diagnosis, not a contrast.
  return left.replace(NEVER_SPAN, (span) => (NEVER_CONTRAST.test(span) || (CUE_VERB.test(span) && !/\benough\b/.test(span)) ? " " : span));
}
/**
 * adv10 (review adv9c finding 3): picking or strumming hard is a cue only when the place is a
 * string ("the low e buzzes when I pick hard"); a part of the instrument that rattles when the
 * player strums hard ("my bridge rattles when I strum hard") is hardware.
 */
function fretCue(s: string): boolean {
  const left = cuesLeft(s);
  // Review adv10 finding 3: a part named anywhere ("my bridge rattles when I strum hard on the low e") keeps it hardware.
  const atAString = new RegExp(NAMED_STRING).test(s) && !new RegExp(NAMED_PLACE).test(s);
  return new RegExp(atAString ? FRETTING_CUE : FRET_HAND_CUE).test(left);
}
const BUZZ_PLACE = new RegExp(`^(?=.*${FAULT_SOUND})(?=.*(${NAMED_STRING}|${NAMED_PLACE}))`);
const BUZZ_AT_A_PLACE = { test: (s: string) => BUZZ_PLACE.test(s) && !fretCue(s) };
/**
 * adv10 (review adv9c finding 2, the owner's "I press hard but it still buzzes"): a contrast AFTER
 * a remedy the player tried (`REMEDY_TRIED`) cancels it. "I press hard but the low e still buzzes", "pressing harder does not
 * stop the buzz on my a string", "I moved my finger closer and it still rattles": the player has
 * done what the entry would say and the buzz stayed, which is the set-up's, so no entry, named
 * place or not. The contrast: but / yet / and ... still ... buzz or rattle, or does not / did not /
 * will not (help / stop / fix / change / matter / make a difference). A cue after the contrast
 * ("... but it still buzzes, is my finger in the wrong place") is still a technique question.
 */
/**
 * Review adv10 finding 1: only a remedy the entries would give, tried and failed, points to the set-up:
 * pressing, squeezing, gripping or pushing (harder), a finger moved closer or right behind the fret, in
 * the right place. "I practise my chords every day but they still buzz" names no remedy and ranks.
 */
const REMEDY_TRIED = /\b(press\w*|squeez\w*|grip\w*|push\w*|harder|firmer|firmly|closer|behind the fret|moved? my fingers?|moving my fingers?|right place|right spot)\b/;
/**
 * adv11: the contrast also reads every way of saying the remedy changed nothing ("makes no difference",
 * "changes nothing", "nothing helps"), and the sound after "still" is the whole `FAULT_SOUND`.
 */
// Review adv11 finding 1: "still" needs no conjunction before it ("i pressed harder, the note still sounds dead"),
// and every failed outcome counts ("no change", "same result", "still the same", "does not work").
const DESPITE = new RegExp(
  `\\bstill( \\w+){0,2}? (${FAULT_SOUND}|dead\\b|dull\\b|lifeless\\b)` +
    "|\\b(does|do|did|will|would|can|is|are|has|have) not( even| really| seem to| seems to)? (help|helps|stop|stops|fix|fixes|change|changes|matter|matters|make (a|any) difference|do anything|work|works|improve|improves)\\b" +
    "|\\b(makes?|made|making) (no|zero|little|not much) (difference|change)\\b|\\bno (difference|change|improvement|luck|better)\\b" +
    "|\\bsame (result|results|thing|problem|sound|issue)\\b|\\bstill the same\\b" +
    "|\\b(changes?|changed|helps?|helped|fixes|fixed|does|did) (nothing|zero|squat)\\b|\\bnothing (changes|changed|helps|helped|works|worked|fixes it|fixed it)\\b",
  "g",
);
const BUZZ_DESPITE = {
  test: (s: string): boolean => {
    if (!new RegExp(FAULT_SOUND).test(s)) return false;
    // Review adv11 finding 2: every contrast, not only the first ("nothing helps, i press harder ... but it still buzzes").
    for (const m of s.matchAll(DESPITE)) {
      const head = s.slice(0, m.index);
      const tail = s.slice((m.index ?? 0) + m[0].length);
      // After the contrast a chord or a shape is where it buzzes ("the chord buzzes anyway"), not a cue.
      const asked = cuesLeft(tail).replace(/\b(chords?|shapes?)\b/g, " ");
      if (REMEDY_TRIED.test(head) && !new RegExp(FRETTING_CUE).test(asked)) return true;
    }
    return false;
  },
};
/**
 * adv11, the class's second half: a failed note (`FAULT_SOUND`) that the question says the player's
 * hands do not change, or that it pins to one place on one instrument, is the instrument's: no entry.
 *
 * - `ONE_INSTRUMENT`, whatever else the question says: only on this guitar, my other guitar is fine,
 *   my teacher gets the same on it, only at that one fret or spot, every other fret or the rest of the
 *   neck is fine. Not "every other string" (one string dead in a chord is the chord's entry).
 * - `HANDS_NO_EFFECT`: no matter / however / whatever / regardless of how or where the player presses,
 *   places or holds; even with good technique; it is not my fingers. A cue of the hands left outside
 *   that span (`cuesLeft`; a chord or a shape is where it happens, not a cue) keeps it a technique
 *   question, as `BUZZ_DESPITE` does.
 */
const ONE_INSTRUMENT = new RegExp(
  // Review adv11 finding 3: not bound to one word order ("my notes only sound dead on this guitar", "fine on my
  // other guitar", "dead on my strat but fine on my acoustic").
  "\\b(only|just)( \\w+){0,3}? (on|with|in) (this|that|my|one|the one|one particular) (\\w+ )?(guitar|bass|instrument|one)\\b" +
    "|\\b(my )?(other|another|second|old|spare|friends?|teachers?) (\\w+ )?(guitar|bass)s? (is|are|sounds?|plays?|rings?|does not|do not|has no|works?)\\b" +
    "|\\b(on|with) (my |the |a )?(other|another|old|spare|friends|teachers|second|different) (\\w+ )?(guitar|bass|one|instrument)\\b" +
    "|\\b(fine|ok|okay|clean|perfect|good|normal|great) (on|with) (my |the |this |a )?(\\w+ )?(strat|stratocaster|tele|telecaster|les paul|sg|acoustic|electric|classical|ibanez|squier|gibson|fender|epiphone|yamaha|p bass|j bass|guitar|bass)\\b" +
    "|\\b(teacher|friend|someone else|somebody else|other people|a pro|tech|anyone else|everyone|brother|sister|dad|mom)( \\w+){0,6} (gets?|got|has|had|hears?|heard|does|did)( \\w+){0,3} (the same|same thing|same problem|it too|it as well|it also)\\b" +
    "|\\b(only|just)( \\w+){0,2}? (on|at|around|in) (that|this|one|the one|a single|a certain|one particular|this one|that one) (\\w+ )?(fret|spot|place)\\b|\\b(that|this|one) (fret|spot) only\\b" +
    "|\\b(every|all the|all) other (frets?|spots?)( \\w+){0,3} (fine|ok|okay|clean|clear|rings?|ringing|good|normal)\\b" +
    "|\\b(the )?rest of the (neck|frets?|fretboard)( \\w+){0,3} (fine|ok|okay|clean|clear|rings?|ringing|good|normal)\\b",
);
const HANDS_NO_EFFECT = new RegExp(
  "\\b(no matter (how|what|where|which)|(does|do|did) not matter (how|what|where|which)|(makes?|made) (no|zero|little) difference (how|what|where|which)|regardless of|whatever|however)( \\w+){0,4}? (do|try|tried|press\\w*|squeez\\w*|push\\w*|grip\\w*|fret|fretting|hold\\w*|plac\\w*|put|position\\w*|fingers?|fingering|hands?|technique|hard|harder|firmly)\\b" +
    "|\\beven (with|using) (\\w+ )?(perfect|good|proper|correct|clean|great|the right|textbook|careful|decent|solid) (technique|fingering|placement|finger placement|pressure|form|fretting)\\b" +
    "|\\b(it is not|its not|isnt|is not|not) (my|the) (technique|fingers?|hands?|fretting|playing)\\b",
);
const HANDS_RULED_OUT = {
  test: (s: string): boolean => {
    if (!new RegExp(FAULT_SOUND).test(s)) return false;
    if (ONE_INSTRUMENT.test(s)) return true;
    if (!HANDS_NO_EFFECT.test(s)) return false;
    const left = cuesLeft(s.replace(HANDS_NO_EFFECT_SPAN, " ")).replace(/\b(chords?|shapes?)\b/g, " ");
    return !new RegExp(FRETTING_CUE).test(left);
  },
};
/** The ruling-out phrase to the end of its clause ("no matter how hard i press my finger down"). */
const HANDS_NO_EFFECT_SPAN = new RegExp(`(${HANDS_NO_EFFECT.source}).*?${CLAUSE_END}`, "g");

/**
 * The kinds of question README rule 3 and the design keep out of the set, by
 * the words that name them (adv4). An entry's words can share a question's
 * vocabulary ("frets buzz" is fretting technique and set-up alike), so a
 * question naming one of these gets no entry however it scores. The data test
 * holds that no ask matches any of them.
 */
/**
 * adv17: the set-up refusals, split out of `NOT_ADVICE` (whose union is unchanged) because they are the only
 * refusals a SYMPTOM question may leave for the triage entry (`adviceRoute`): the set-up named (a setup, the
 * action, the truss rod or relief, the nut or saddle, new strings, a string's height). This list is the lifted
 * side, enumerated; every other refusal (`REPAIR_REFUSALS`, `NOT_ADVICE_MORE`, tuning, pain, a card, gear noise)
 * stays a refusal whatever the question says about a sound.
 */
const SET_UP_REFUSALS: readonly { test(s: string): boolean }[] = [
  // Set-up and repair. "Set up" only of the instrument (adv6, review R3: "set up a practice routine" is advice).
  /\b(get|getting|got|have|having|had|need|needs|needed|do|does|doing|did|book) (it |my guitar |my bass |the guitar |the bass |this guitar |this bass )?(a |an )?(pro |proper |professional |new |full )?set ?up\b/,
  /\bset ?up (on )?(my|the|a|an|this|that|your) (guitar|bass|instrument|neck|electric|acoustic)\b|\b(guitar|bass|instrument|neck)s? set ?ups?\b/,
  // Review adv6 LOW 3: the one-word noun always (the advice phrasings say "set up"), "set my guitar up",
  // "needs setting up".
  /\bsetups?\b|\bset (my|the|this|that|your|a) (\w+ )?(guitar|bass|instrument|strat|tele|les paul|p bass|j bass) up\b|\b(need|needs|needed|needing) (\w+ )?setting up\b|\bsetting up (my|the|this|a) (\w+ )?(guitar|bass|instrument)\b/,
  // adv17: the electrical and tuning words of this list moved to `REPAIR_REFUSALS` (never lifted).
  // Review adv17 findings 1 and 3: "gauges" (buying) and "pickup height" (the electrics) are in `REPAIR_REFUSALS`.
  // Review 2 finding 9: "restrung", "restringing" too.
  /\b(action|string height|truss|relief|saddle|nut|luthier|refret|fret (level|dress|job)|restr(ing|ung)\w*|re string\w*|(change|changing|replace|replacing) (my |the )?strings|new strings)\b/,
  // adv8 (review adv7 finding 1, en-6's two misleading answers): the set-up symptoms. The strings
  // sitting too high or too far from the fretboard (the action without the word; the strings are the
  // subject, so "my fingers lift too far from the fretboard" stays a fretting question).
  /\bstrings? (are |is |sit |sits |seem |seems |feel |feels |look |looks )?(\w+ )?(too |very |really |so |quite |way )?(high|far|low) (up )?(off|above|from|over) the (fretboard|fingerboard|frets?|neck)\b/,
  /\bstrings? (are |is |sit |sits |seem |seems |feel |feels )(\w+ )?(too|very|really|so|way) (high|low)$/,
];
/** adv17: the rest of the old set-up and repair word list: tuning (intonation) and the electrics. Never lifted. */
const REPAIR_REFUSALS: readonly { test(s: string): boolean }[] = [/\b(intonation|jack|pots|solder\w*|wiring|crackl\w*|gauges?|pickup height)\b/];
/**
 * Review adv17 finding 6: the set-up named in a REPORT, the only form a symptom question's set-up words are lifted
 * in (enumerated, the safe side): an event the player went through ("after a truss rod tweak", "since i restrung it",
 * "new strings and ...", "i raised the action"), a state of the set-up ("the action feels low"), a place ("at the
 * nut"). A set-up word in any other form keeps the refusal ("which brand of new strings", "how do i adjust the truss
 * rod", "what a relief", "the nut of the problem").
 */
const SET_UP_REPORTS: readonly RegExp[] = [
  // After / since a set-up event.
  /\b(after|since) (a |the |my |i |we |he |she |they |someone )?(\w+ ){0,2}?(setup|set up|truss rod (tweak|adjustment)|restr(ing|ung)\w*|re string\w*|changed (the |my )?strings|new strings)\b/g,
  // The action raised or lowered, then the sound ("i raised the action but ...").
  /\b(i|we|he|she|they) (raised|lowered) (the |my )?action (and|but)\b/g,
  // A state of the set-up, the determiner required (review 2 finding 7: not "my picking action is fine").
  /\b(the|my|guitars) action (is|feels|seems) (\w+ )?(really |super |very |too |so |quite |a bit |pretty )?(low|high|fine|ok|okay|different)\b/g,
  /\b(right )?at the nut( end)?$|\bthe nut end\b/g,
  // New strings, reported ("new strings and ... still", "even with new strings", "new strings last week").
  /\b(new strings (and|but)|new strings (last|this) (week|month)|new strings yesterday|even with new strings|put new strings on( yesterday)?)\b/g,
  // The weather as the event ("since the weather got cold").
  /\bsince the weather (got|turned|changed)( (cold|colder|warm|warmer|dry|drier|humid|damp))?\b/g,
];
/**
 * Review 2 finding 5: after the frames are removed, EVERY remaining word must come from this closed allowlist (the
 * safe side): the sound words, string / fret / chord names and numbers, positions, subjects and function words.
 * Any other word keeps the refusal: a never-topic need not be spelt anywhere to stay refused.
 */
const REPORT_REST_WORD = new RegExp(
  "^(" +
    [
      // The sound.
      "buzz\\w*|rattl\\w*|dead|deaden\\w*|die|dies|died|dying|chok\\w*|muted|muffl\\w*|thin|dull|weak|muddy|tinny|lifeless",
      "thud\\w*|plink\\w*|plunk\\w*|clunk\\w*|clank\\w*|sitar\\w*|fizz\\w*|noise|noisy|ping\\w*|clack\\w*|twang\\w*|zing\\w*|sizzl\\w*",
      "squeak\\w*|squeal\\w*|scratchy|thunk\\w*|quiet|ring|rings|ringing|sustain|short|sound|sounds|sounding|fades?|fading|out|fret|frets|fretted",
      // Strings, frets, chords, their names and numbers, the instrument.
      "[a-g]|strings?|chords?|barre|notes?|neck|open|low|high|higher|lower|top|bottom|wound|plain|bass|guitar|acoustic|electric",
      "\\d+(st|nd|rd|th)?|first|second|third|fourth|fifth|sixth|seventh|eighth|ninth|tenth|eleventh|twelfth|one|two|three|four|five|six",
      // Positions and playing.
      "up|down|on|at|the|past|above|around|near|in|from|when|whenever|i|play|playing|strum|strumming|bend|bending|pick|picking|hard|soft|softly",
      // Subjects and function words.
      "it|everything|my|and|but|now|still|only|a|lot|every|all|some|just|even|more|everywhere|is|are",
    ].join("|") +
    ")$",
);
/**
 * Whether a symptom question's set-up report is lifted to the triage entry at all. OFF (the orchestrator's ruling
 * after adv17's third read, `plans/coach/progress/adv17.md`): three reads each found a new class of never-topic
 * reaching the triage card through the lift (buying, pain, electrics, pitch; then words of the allowlist itself:
 * "the electric is noisy", "the b string sounds lower"). With it off every question that names the set-up is
 * refused as on r2b (and "restrung" / "restringing" are refused too). The frames, the allowlist and their tests
 * are kept for a later round.
 */
export const SET_UP_LIFT: boolean = false;
let liftOverride: boolean | null = null;
/** Tests only: the lift on or off whatever `SET_UP_LIFT` says (null: the constant). */
export function __setSetUpLiftForTests(on: boolean | null): void {
  liftOverride = on;
}
/** Tests only: whether the set-up refusals name the question (`SET_UP_REFUSALS`), on the normalized text. */
export function __namesSetUpForTests(text: string): boolean {
  return SET_UP_REFUSALS.some((re) => re.test(normalizeQuestion(text).replace(/\?/g, "").trim()));
}
/**
 * Never lifted (the read's ruling, findings 1 to 5): an asking frame anywhere (a question about doing or choosing a
 * set-up keeps its refusal), and the body, the electrics, pitch and buying named. The asking frame is the safe side
 * of a report; the four word lists are a backstop behind the closed report frames, not the safe side themselves.
 */
const SET_UP_ASKING = /\?|\b(how|what|which|should|recommend\w*|is it worth|can i|could i|do i|does it need|need to|time to|maybe)\b|\bwill (\w+ ){0,3}fix\b/;
const SET_UP_BACKSTOP = new RegExp(
  [
    "\\b(fingers?|fingertips?|hands?|wrists?|thumbs?|arms?|skin|cuts?|cutting|bleed\\w*|blood|hurts?|hurting|sore|pain\\w*)\\b",
    "\\b(pickups?|jack|output|amp|amps|hum|hums|humming|static|headphones|cables?|knobs?|pots?|wiring|distort\\w*)\\b",
    "\\b(in tune|out of tune|sharp|flat|pitch\\w*|intonation|harmonics?)\\b",
    "\\b(gauges?|brands?|buy\\w*|which strings)\\b",
  ].join("|"),
);
/**
 * Whether a question the set-up refusals name says the set-up only in a report (`SET_UP_REPORTS`) and the rest is a
 * closed symptom clause (`REPORT_REST_WORD`). `raw` is the normalized text with its "?" (an asking frame).
 */
function setUpReport(s: string, raw: string): boolean {
  if (!(liftOverride ?? SET_UP_LIFT)) return false;
  if (SET_UP_ASKING.test(raw) || SET_UP_BACKSTOP.test(s)) return false;
  let rest = s;
  let found = false;
  for (const re of SET_UP_REPORTS) {
    rest = rest.replace(re, () => {
      found = true;
      return " ";
    });
  }
  if (!found || SET_UP_REFUSALS.some((re) => re.test(rest))) return false;
  return rest.split(" ").filter((w) => w !== "").every((w) => REPORT_REST_WORD.test(w));
}
const NOT_ADVICE: readonly { test(s: string): boolean }[] = [...SET_UP_REFUSALS, ...REPAIR_REFUSALS];
/**
 * adv12: the guards that read a SOUND (a buzz, a dead or choked note, strings gone dead) or ask whether the
 * instrument is at fault. Under `SYMPTOM_ROUTE = "triage"` a symptom question (`isSymptomQuestion`) leaves
 * for the triage entry before these run; with the route "off" they refuse it as they did before adv12.
 */
const SET_UP_FAULTS: readonly { test(s: string): boolean }[] = [
  // A buzz at a named fret, everywhere, or on the open strings: the frets or the set-up, not the fingers.
  // adv11: the sound at a named fret or a region of the neck is the whole `FAULT_SOUND` ("a dead note on
  // the 7th fret"); on the open strings it stays a buzz (open strings that do not ring in a chord are the chord's entry).
  new RegExp(`${FAULT_SOUND} (\\w+ ){0,3}(at|on|around|near|past|above|from) (the )?(\\d+(st|nd|rd|th)?|first|second|third|fourth|fifth|sixth|seventh|eighth|ninth|tenth|eleventh|twelfth|\\w+teenth|higher|high|upper|top) frets?\\b`),
  /\bbuzz\w* (\w+ ){0,3}(at|on|around|near|past|above|from) (the )?open frets?\b/,
  // Review adv11 finding 1 (e): a fret named by its number after the word ("fret 7") or alone ("at the 7").
  new RegExp(`${FAULT_SOUND} (\\w+ ){0,3}(at|on|around|near|past|above|from) (the )?(fret (\\d+|one|two|three|four|five|six|seven|eight|nine|ten|eleven|twelve)|(1?\\d|2[0-4]))\\b(?! (bpm|minutes?|mins?|seconds?|secs?|hours?|days?|weeks?|times?|percent))`),
  new RegExp(`\\b(fret (\\d+|one|two|three|four|five|six|seven|eight|nine|ten|eleven|twelve)|(at|on) the (1?\\d|2[0-4]))\\b(?! (bpm|minutes?|mins?|seconds?|secs?|hours?|days?|weeks?|times?|percent))( \\w+){0,5}? ${FAULT_SOUND}`),
  new RegExp(`\\b(\\d+(st|nd|rd|th)|first|second|third|fourth|fifth|sixth|seventh|eighth|ninth|tenth|eleventh|twelfth|\\w+teenth) frets? (\\w+ ){0,2}${FAULT_SOUND}`),
  new RegExp(`${FAULT_SOUND} (\\w+ ){0,4}(low|high|higher|lower|further|far) (up |down )?(on |up |down )?the neck\\b`),
  new RegExp(`${FAULT_SOUND} (\\w+ ){0,4}(everywhere|all over( the (neck|fretboard))?|on (every|all the|all) frets?|up and down the neck)\\b`),
  /\bopen strings? (\w+ ){0,2}buzz\w*|\bbuzz\w* (\w+ ){0,2}open strings?\b/,
  BUZZ_AT_A_PLACE,
  BUZZ_DESPITE,
  HANDS_RULED_OUT,
  // "Is it the neck / the guitar": a question about the instrument's fault.
  /\b(is|could) (it|that|this) (be )?(the|my) (neck|guitar|bass|instrument|frets?|fretboard|bridge|nut|pickups?)\b/,
  /\b(is|could) (the|my) (neck|guitar|bass|frets?|fretboard) (be )?(the problem|the cause|broken|warped|bent|bowed|twisted|faulty|at fault|to blame|damaged)\b|\b(warped|bowed|twisted|bent) neck\b/,
  // Strings that feel or sound dead, old or stiff (adv8; review adv11 finding 5): moved here by adv12, a sound.
  /\bstrings? (feel|feels|are|is|seem|seems|got|get|gets|getting) (\w+ )?(too |so |really |very |a bit |quite )?(stiff|tight|slack|loose|floppy|dead|rusty|old)\b/,
  /^(?!.*\b(chords?|shapes?|barre\w*|fingers?|hands?|strum\w*|fret|fretting)\b).*\bstrings? (sound|sounds|sounding|went|go|goes|gone|have gone) (\w+ )?(really |so |very |completely |totally )?(dead|dull|lifeless|old)\b/,
];
/** The rest of the kinds no entry answers (adv4 on): strings as gear, the body, gear, the player's numbers, commands, theory. */
const NOT_ADVICE_MORE: readonly { test(s: string): boolean }[] = [
  // adv8 (review adv7 finding 2): strings as gear. "Swap" and "switch" too (the fold makes them
  // "change"); a string type or weight wherever it is named; string tension; strings that feel stiff.
  /\b(swap|swapping|switch|switching) (out )?(my|the|all|all the|all my) strings\b|\b(swap|swapping|switch|switching|change|changing|go|going|move|moving) (over )?to (\w+ ){0,2}strings\b(?<!\b(the|higher|lower|high|low|top|bottom|other|next|thicker|thinner) strings)/,
  /(?<!\bthe )\b(lighter|heavier|light gauge|heavy gauge|flat ?wound|round ?wound|nickel|nylon|steel|coated|elixir)( gauge)? strings\b|\bstring (tension|brand|type|material)\b|\btension (of|on) (the |my )?strings\b/,
  // The strings that feel or sound dead or old: in `SET_UP_FAULTS` since adv12. Review adv11 finding 5: "my strings
  // sound dead after a week", "my strings went dead" (old strings); not with a chord or the hands in the question
  // ("some strings go dead when i strum a chord" is the chord's entry).
  // adv7 (en-4, now a development set): a broken string is repair ("my high e string just snapped").
  /\b(strings?) (\w+ )?(just )?(snapped|broke|busted)\b|\b(snapped|broke|broken|busted) (a |my |the )?(\w+ )?strings?\b/,
  // adv9c (review adv9a G, en-8's "my high e string keeps snapping at the bridge"): a string that
  // keeps snapping or breaking, and breaking strings as a habit.
  /\bstrings? (keeps? |kept |always |still )?(snaps|snapping|breaks|breaking)\b|\b(keep|keeps|kept|always|still) (snapping|breaking) (\w+ ){0,2}strings?\b/,
  // The body (pain itself is `asksAboutPain`'s).
  // adv7: posture, how to sit with or hold the instrument ("how do I sit with a guitar").
  /\b(posture|how (do|should|can) i (sit|stand)( with| holding)?|how (do|should|can) i hold) (a |an |the |my )?(guitar|bass|instrument)\b|\bposture\b/,
  /\b(stretches|exercises?) (should i do |to do )?(for|before) (my )?(hands?|wrists?|fingers|arms?|forearms?)\b/,
  /\b(hands?|wrists?|fingers|fingertips|arms?|forearms?|thumbs?|shoulders?|back) (are |is |feel |feels |get |gets )?(sore|aching|ache|aches|numb|tingl\w*|cramp\w*|swollen)\b/,
  /\b(sore|aching|numb) (hands?|wrists?|fingers|fingertips|arms?|thumbs?|shoulders?)\b/,
  // Gear and buying.
  /\b(buy|buying|purchase|upgrade|amp|amps|amplifier|pedals?|cables?|audio interface)\b/,
  /\b(which|what|best) (guitar|bass|strings|picks?|plectrums?|metronome app)\b.*\b(get|buy|use|recommend)\b/,
  /\b(strings|picks|plectrums|brand|brands|model|models)\b.*\b(best|recommend\w*)\b|\b(best|recommended|good) (\w+ )?(strings|picks|plectrums|brand|brands)\b/,
  // The player's own numbers and results: the app measures them; a card or Progress answers.
  /\bmy (\w+ )?(score|scores|grade|grades|result|results|stats|streak|average|accuracy|record)\b/,
  /\bmy (clean|cleanest|best|top|fastest|highest|max|maximum) (\w+ )?(tempo|speed|bpm)\b/,
  /\bhow (did|was|were) (my|that|the|this) (last )?(take|takes|session|run|attempt|go)\b/,
  /\bmy (\w+ )?(take|takes|pass mark)\b/,
  /\bwhat (is|was) my (\w+ )?(tempo|speed|bpm|time|timing)\b/,
  // Not "how long have I got to practise before it gets easier" (adv6, review R3): a question, not a count.
  /\bhow (many|much|long) .*\b(have|did) i\b(?! got to| to )/,
  /\b(did|have) i (pass|passed|practi[cs]ed|improved|get better|got better)\b/,
  /\bhow (did|am|was) i (do|doing|did)\b/,
  // adv6, after en-4's one measurement (the class: whether the player is getting faster, cleaner,
  // worse...; what Progress measures): "am I getting faster this month".
  /^(am|have) i (\w+ )?(getting|got|gotten|becoming|become) (any )?(better|faster|cleaner|tighter|steadier|smoother|quicker|worse|slower|more accurate)\b/,
  /^(am|was|did|were) i (\w+ )?(speeding up|slowing down|sped up|slowed down|rushing|dragging|rush|drag|rushed|dragged|improving|getting better|ahead|behind|early|late|on time|in time|on the beat|off the beat|in the pocket)\b/,
  // A command to the app, not a question about playing.
  // A verb first and something of the app's after it; a bare keyword ask ("mute unused strings") is not one.
  /^(please )?(turn|switch) .*\b(on|off|up|down)$/,
  /^(please )?(start|stop|pause|resume|restart|reset|skip|loop|set|mute|unmute) (the |my |a |this |that |today s |todays )?(metronome|click|session|take|exercise|drill|song|jam|loop|recording|today|count ?in|timer|backing|tempo|bpm|bars?|section|part|step|path)\b/,
  /^(please )?(open|close|show me|go to|take me to) (the |my )?(\w+ )?(page|screen|tab|settings|progress|today|songs|paths|jam|drill|metronome|setlist|menu)\b/,
  /^(please )?(record (me|this|that|it)|count me in|slow it|speed it)\b/,
  // A bare command: verb, object, nothing more ("record a take"; "record a take and listen back" is a question).
  /^(please )?(record|start|stop|play|begin|end|restart|redo|repeat) (a |the |my |this |that |another |the next |next )?(take|metronome|click|session|exercise|drill|song|jam|loop|recording|step|count ?in)( now| please| again)?$/,
  /^(slower|faster|louder|quieter|next|back|undo)$/,
  // adv8 (review adv7 finding 3): a bare "next / previous song", and "go / skip to the next one".
  /^(please )?(the |a )?(next|previous|prev|last|another|other|different) (song|track|tune|one|exercise|step|take|section|part|lesson|path)( please| now)?$/,
  /^(please )?(go|skip|move|jump|switch|change|take me) (on |back |ahead )?(to |onto )?(the |a )?(next|previous|prev|last|another|other|different) (song|track|tune|one|exercise|step|section|part|lesson|path)( please| now)?$/,
  // adv7 (en-4, now a development set): a bare command on a part of a song ("loop the chorus").
  /^(please )?(loop|repeat|play|skip|restart|replay|start) (the |this |that |my )?(next |last |first |second )?(chorus|verse|intro|outro|bridge|solo|riff|section|part|ending)( again| please| now)?$/,
  // adv6, after en-4's one measurement (the class: "switch / change / go to <a setting>", a command):
  // "switch to eighth note subdivisions".
  /^(please )?(switch|change|go|set it|put it) (it )?(back )?(over )?to (\w+ ){0,3}(subdivisions?|eighths?|sixteenths?|triplets?|quarters?|notes|count ?in|tempo|bpm|bars?|click|metronome|beats?|meter|time signature|accent\w*|sound|voice|mode|view)\b/,
  // Theory the app works out, or a fact to look up.
  // adv8 (en-6, now a development set): a degree of a named note ("what's the fifth of D").
  /\bwhat( is|s| s| are)? (the )?(root|second|third|fourth|fifth|sixth|seventh|ninth|octave|relative (major|minor)) (note )?(of|in|above) (a |an )?[a-g]( sharp| flat)?( major| minor| chord| scale| key)?$/,
  // "Notes in / of" only of a key, chord or scale (adv6, review R3: "the notes of the fretboard" is `reading.neck`'s).
  /\b(what|which) key\b|\bkey of [a-g]\b|\b(what|which) chord is (this|that|it)\b|\bchords (are )?(in|of) (the key|[a-g])\b/,
  // adv7: what scale or notes fit over a named chord or key is a fact to look up ("what fits over an E minor chord").
  // adv8 (review adv7 finding 6): "over a minor chord" is the article, not the chord A, and a general question.
  /\bwhat (scales?|notes?|fits|works|goes|sounds good|should i play|do i play|to play|can i play)\b.*\bover (?!a ((major|minor|dominant|seventh|diminished|augmented|sus\w*|power|blues|jazz|simple|basic|single|static|one) )?(chord|chords|progression|key|vamp|groove|drone)\b)(a |an |the )?[a-g]( sharp| flat)?( ?(major|minor|maj\w*|min\w*|m|dim|aug|sus\w*|m?\d+)( chord| key)?| chord| key|$)/,
  // Review adv6 LOW 4: a chord symbol counts ("e7", "am", "f m" for F#m, "cmaj7", "g7 chord"), and "the blues scale".
  /\bnotes (are )?(in|of) (a |an |the |this |that )?([a-g]( sharp| flat)? (major|minor|chord|scale|pentatonic|triad|blues|key|mode|dorian|mixolydian)\b|[a-g]( sharp| flat)?$|[a-g]( sharp| flat)?( ?(m|maj|min|dim|aug|sus|add)\d*|\d+)( chord| scale| arpeggio)?\b|(key|chord|chords|scale|scales|major|minor|pentatonic|triad|triads|arpeggio|mode|blues)\b)/,
];

export function notAdvice(text: string): boolean {
  const s = normalizeQuestion(text).replace(/\?/g, "").trim();
  return NOT_ADVICE.some((re) => re.test(s)) || SET_UP_FAULTS.some((re) => re.test(s)) || NOT_ADVICE_MORE.some((re) => re.test(s));
}

// ---------------------------------------------------------------------------
// adv12: the symptom route
// ---------------------------------------------------------------------------

/**
 * The triage entry: whether a buzz or a dead note is the hands or the instrument. Never ranked
 * (`buildAdviceIndex` leaves it out); shown only for a symptom question, under `SYMPTOM_ROUTE`.
 */
export const TRIAGE_ID: AdviceId = "fretting.handsOrInstrument";

/**
 * adv12 (the orchestrator's design, after en-10, en-11 and en-12 each found a new wording of a symptom
 * answered as if it were surely the hands): a question that reports an unwanted sound gets the triage
 * entry and nothing else, never a pressing / placement / muting entry. "off" restores adv11's lookup
 * exactly (the fault classes refuse what they refused; a test holds every development set to it).
 */
export type SymptomRoute = "triage" | "off";
export const SYMPTOM_ROUTE: SymptomRoute = "triage";
let routeOverride: SymptomRoute | null = null;
/** Tests and the eval only: a route other than `SYMPTOM_ROUTE` (null: the constant). */
export function __setSymptomRouteForTests(route: SymptomRoute | null): void {
  routeOverride = route;
}
export function symptomRoute(): SymptomRoute {
  return routeOverride ?? SYMPTOM_ROUTE;
}

/**
 * adv13 (the orchestrator's design, after adv12's gate cost 206 of 660 right-firsts): what the gate does with
 * a question that may be the instrument's fault. "caveat" keeps the specific entry the ranking put first and
 * shows the instrument caveat above it (`AdviceFile.caveat`); "replace" is adv12's behaviour exactly (the triage
 * entry instead). Only under the route "triage": "off" is adv11's lookup whatever this says.
 */
export type SymptomGate = "caveat" | "replace";
export const SYMPTOM_GATE: SymptomGate = "caveat";
let gateOverride: SymptomGate | null = null;
/** Tests and the eval only: a gate other than `SYMPTOM_GATE` (null: the constant). */
export function __setSymptomGateForTests(gate: SymptomGate | null): void {
  gateOverride = gate;
}
export function symptomGate(): SymptomGate {
  return gateOverride ?? SYMPTOM_GATE;
}

/**
 * The sound: recall first. A symptom word anywhere makes it a symptom question, with or without a
 * place, a string, a fret or a remedy tried. Words that describe a body or a mood as well as a sound
 * ("weak", "thin", "dull", "choke", "dies") count only as a sound: after "sounds" / "comes out", before
 * "note" / "sound" / "tone", or with a note, string or chord as what dies or chokes.
 */
const SYMPTOM_SOUND = new RegExp(
  [
    "\\bbuzz\\w*",
    "\\brattl(e|es|ing|y)\\b",
    "\\bdead (notes?|spots?|frets?|sounds?|sounding|strings?|zones?|tone)\\b",
    "\\bdeaden(s|ed|ing)?\\b",
    "\\b(is|are|was|were|goes|go|going|went|gone|turns?|turned|gets?|got|getting|sounds?|sounding|comes? out|came out|coming out)( \\w+){0,2}? (dead|lifeless|choked|muted|muffled|muddy|tinny)\\b",
    "\\b(sounds?|sounding|comes? out|came out|coming out)( \\w+){0,2}? (dull|thin|weak|plinky|thuddy|clunky|buzzy|nasal|boxy|papery)\\b",
    "\\b(dull|thin|weak|muddy|tinny|lifeless|choked|muffled|plinky|thuddy|clunky|fizzy) (notes?|sounds?|tone)\\b",
    "(?<!\\bpalm )\\bmuted\\b",
    "\\bmuffl\\w*",
    "\\bmuddy\\b",
    "\\btinny\\b|\\blifeless\\b",
    "\\b(notes?|strings?|chords?|bends?|sound|sounds)( \\w+){0,3}? chok(e|es|ed|ing)\\b",
    "\\bthud\\w*|\\bplink\\w*|\\bplunk\\w*|\\bclunk\\w*|\\bclank\\w*|\\bsitar\\w*|\\bfizz\\w*",
    "\\b(notes?|strings?|sound|sustain|it|chords?|bends?|[a-g])( \\w+){0,4}? (die|dies|died|dying|fades?|faded|fading|decays?|cuts? out|cutting out|cuts? off|stops? ringing|stopped ringing|drops? off|dropped off|disappears?)\\b",
    "\\b(die|dies|died|dying|fizzles?|fizzled) (out|off|away)\\b",
    "\\b(fret|frets|fretted|fretting|choke|chokes|choked|choking) out\\b",
    "\\b(does|do|did|will|would|can|is|are|was|were) not (\\w+ )?(ring|rings|ringing|sustain|sustains|sustaining)\\b",
    "\\bnot ringing\\b|\\bnever rings?\\b|\\bno ring\\b",
    "\\b(no|little|short|poor|weak|bad|zero|hardly any|not much|not enough|lack of|lacks?|lacking|lost|losing) (\\w+ )?sustain\\b",
    "\\bsustain (is|was|seems|feels)( \\w+){0,2}? (short|poor|weak|bad|gone|lacking|terrible|awful|low)\\b",
    // Review adv12 finding 2: the vocabulary was closed. (a) Noise nouns and the sounds' own words; "click" and
    // "scratch" only as a sound (the click is the metronome; "from scratch"); a wobble or warble only without vibrato.
    "\\b(noise|noises|noisy|ping|pings|pinging|clack\\w*|clicky|clicking (sound|noise)|clicks? when|twang\\w*|zing\\w*|sizzl\\w*|squeak\\w*|squeal\\w*|scrap(e|es|ed|ing|y)|scratchy|scratching (sound|noise)|thunk\\w*|rattled)\\b",
    "^(?!.*\\bvibrato\\b).*\\b(warbl\\w*|wobbl\\w*)",
    // (b) A string that hits, touches, slaps, catches, rubs or vibrates against the frets.
    "\\b(strings?|it|they|notes?)( \\w+){0,2}? (hit|hits|hitting|touch|touches|touching|slap|slaps|slapping|catch|catches|catching|rub|rubs|rubbing|vibrat\\w*)( on| against| into)? the (frets?|fretboard|fingerboard|next fret|pickups?)\\b",
    // (c) Volume, of a note or a string.
    "\\b(notes?|strings?|it|sound)( \\w+){0,3}? (is|are|sounds?|sounding|comes? out|came out|goes|went|seems?|gets?)( \\w+){0,2}? (quiet|quieter|softer|louder|silent)\\b",
    "\\bbarely (hear|audible)|\\bcan not hear (it|the note|the string|the notes)\\b|\\bnothing comes out\\b|\\b(does|do|did|will) not come out\\b|\\b(notes?|strings?|frets?)( \\w+){0,3}? no sound\\b|\\bno sound (from|on|at) (the|my) (\\w+ )?(string|note|fret)",
    // (d) Duration.
    "\\b(notes?|strings?|it|sound)( \\w+){0,3}? ((do|does|did|will) not (last|hold)|stops? too (soon|quickly|early|fast)|stop (so|really|very) (soon|quickly)|goes quiet|go quiet)\\b",
    // (e) Clarity, of a note, a string or the sound.
    "\\b(notes?|strings?|sound|tone|it)( \\w+){0,2}? (is|are|sounds?|comes? out)( \\w+)? not (clean|clear)\\b|\\bcan not get a (clean|clear) (note|sound|tone)\\b|\\b(notes?|sound|tone|sounds?) (\\w+ )?unclear\\b",
    // adv13: a chord, note or string that will not sound clean ("f barre chord wont sound clean"): a complaint,
    // which the gate showed bare as a close restatement of the barre entry's own words.
    "\\b(will not|wont|would not|does not|doesnt|do not|dont|did not|never|can not|cant)( \\w+)? (sounds?|come out|comes out|ring) (clean|clear|right|properly|true)\\b",
    // (f) A note, string, fret, chord or "it" that sounds any way but a good one (not a timing or feel word),
    // sounds like something, or makes a sound.
    // The adverbs are skipped and are never the word read ("sounds really good" is good).
    "\\b(notes?|strings?|frets?|chords?|it)( \\w+){0,3}? (sounds?|sounding) ((really|very|so|quite|pretty|kind of|kinda|sort of|a bit|a little|super|too|way|just|all|much|more|less|always|still|kind|sort) )*(?!(good|great|fine|ok|okay|clean|clear|right|better|nice|amazing|cool|similar|the|same|rushed|dragging|late|early|robotic|mechanical|boring|stiff|sloppy|choppy|uneven|slow|slower|fast|faster|together|in|on|when|if|to|and|but|with|from|at|for|really|very|so|quite|pretty|kind|kinda|sort|a|super|too|way|just|all|much|more|less|always|still|louder|full|fuller|warm|warmer|bright|brighter|natural|smooth|smoother|tight|tighter|even|steady)\\b)[a-z]+\\b",
    "\\b(notes?|strings?|frets?|it)( \\w+){0,3}? (makes?|making|made) (a|an|this|that|some) (\\w+ )?(sound|noise)\\b",
  ].join("|"),
);
/**
 * Exception (i), intent: the player wants the sound ("how do i palm mute", "how do i play dead notes",
 * "how do i get a muted sound", "how do i stop the strings i am not playing from buzzing", "how do i
 * make a note fade"). These reach the ranking as before.
 */
const INTENT_VETO = "\\b(stop|stops|stopping|fix|fixing|avoid|avoiding|prevent|preventing|rid|eliminate|reduce|less|fewer|without|why|how come|keep getting|keeps? getting|kept getting)\\b";
const SYMPTOM_INTENT = new RegExp(
  [
    "\\bpalm mut\\w*",
    // Review adv12 finding 1: the verb next to its target (an article or one adjective between), never the
    // auxiliary "do", and never with a remedy word anywhere (`INTENT_VETO`: "how do i stop dead notes").
    "^(?!.*" + INTENT_VETO + ").*\\b(how|want|wanna|learn\\w*|teach|ways?|tips?|technique)\\b.*\\b(play|playing|get|getting|make|making|add|adding|use|using|practi[cs]e|produce|create|achieve|perform)(?! rid) (a |an |some |more |that |those |the |these )?(\\w+ )?(dead|ghost|muted|percussive|choked|muffled|thud\\w*|chunky|chuggy|chucked|twang\\w*)\\b",
    // Muting as the thing to learn ("how do i mute strings on bass so it does not ring on"), and too much ring;
    // finding 5: not when what is muted is the fault ("how do i mute the buzz").
    "^(?!.*\\b(buzz\\w*|rattl\\w*|noise|noisy|dead)\\b).*\\b(how|want|wanna|learn\\w*|teach|ways?|tips?)\\b.*\\b(mute|muting|damp|damping|dampen\\w*|silence|silencing)\\b",
    // "Make it sound like the record" is a wish, not a fault.
    "\\b(make|get|want)( \\w+){0,2} (it|them|my \\w+|the \\w+) sounds? (like|more)\\b",
    "\\bring(s|ing)? (in ?to|over|on top of) (each other|one another|the next)\\b|\\bkeeps? ringing\\b|\\bkept ringing\\b",
    // A technique's own weakness is the technique's ("hammer ons and pull offs sound weak", "my slap and pop sounds weak").
    "\\b(hammer\\w*|pull ?offs?|slap\\w*|pop|pops|popping|legato|tapping|taps?)( \\w+){0,3} (sounds?|sounding|are|is|comes? out|came out) (\\w+ )?(weak|thin|quiet|soft)\\b",
    "\\bwhat (is|are|s) (a |an )?(dead|ghost|muted|percussive) (notes?|strums?)\\b",
    "\\b(strings?|notes?) (that )?(i am|i m|im) not (playing|using|fretting|picking)\\b|\\b(unplayed|unused|other|idle|extra|unwanted) strings?\\b|\\bstrings? i (do not|dont) want\\b",
    // Finding 6: only as a how-to ("how do i make a note fade"), not "i have notes that die quickly".
    "\\b(how|want|wanna)\\b.*\\b(make|let) (the |my |a |each )?(notes?|strings?|chords?|it|them|sound) (\\w+ ){0,2}(fade|die|decay|stop|cut off)\\b",
  ].join("|"),
);
/**
 * Exception (iii), a pitch symptom: left to the existing guards (the triage answer says nothing about pitch).
 * Review adv12 finding 3: "sharp" or "flat" as a tone ("flat and lifeless", "a sharp buzz") is no pitch word.
 */
const PITCH_WORDS = /\b(out of tune|in tune|pitch\w*|detun\w*|off key)\b|\b(sharp|flat)(er|ter)?\b(?! (and|buzz\w*|twang\w*|sound\w*|tone|click\w*|noise|rattl\w*|thud\w*|ping))/;
/**
 * Review adv12 finding 4: an electrical noise is the gear's (a hum, a hiss, a ground; a noise that comes and
 * goes as the strings are touched). Under the route "triage" only, before the symptom route, so "off" is adv11's.
 */
// Not "hum the melody" (singing) nor "open strings humming" (ringing, the muting entry's): a hum as a noise only.
const GEAR_NOISE = /\b(a|the|some|this|that|constant|annoying|loud|low|electrical|weird) hum\b|\bhum(s|ming)? (noise|sound|from|when i (touch|let go))|\b(hiss|hissing|hisses|ground|grounded|grounding|ground loop)\b|\b(noise|buzz\w*|hum) (\w+ )?when i (touch|let go of|stop touching|take my hands? off) the strings\b/;
/**
 * Review adv12 finding 7: old strings ("my strings sound dead after a week") are the strings', not a triage.
 */
const OLD_STRINGS = /\bstrings? (\w+ ){0,3}(dead|old|dull|lifeless|rusty)( \w+){0,3}? (after|since|within|in) (a|an|one|two|three|few|couple|\w+) (\w+ )?(week|weeks|month|months|day|days|gigs?)\b/;

/**
 * adv12: whether `normalized` (`normalizeQuestion`'s text) reports an unwanted SOUND of a fretted or open
 * note, string or chord: a buzz, a rattle, a dead / choked / muted / muffled / dull / thin / tinny / weak /
 * muddy note, a note that dies, cuts out, frets out, will not ring or has little sustain, a thud, a plink,
 * a sitar sound, a note or string that sounds bad, wrong or off. Not when the player wants the sound
 * (`SYMPTOM_INTENT`) and not a pitch symptom (`PITCH_WORDS`).
 */
export function isSymptomQuestion(normalized: string): boolean {
  return SYMPTOM_SOUND.test(normalized) && !SYMPTOM_INTENT.test(normalized) && !PITCH_WORDS.test(normalized);
}

/**
 * What the lookup does with a question, in the order the guards run: "refuse" (tuning, pain, a card's
 * question, a tuning symptom, set-up and repair words, gear, the body, the player's numbers, a command, a
 * theory fact: these run FIRST and stay), then "triage" (a symptom question, under the route "triage"),
 * then "refuse" again for the set-up fault classes (`SET_UP_FAULTS`, which a symptom question no longer
 * reaches under "triage"), else "rank".
 */
export type AdviceRoute = "refuse" | "triage" | "rank";
export function adviceRoute(text: string, route: SymptomRoute = symptomRoute()): AdviceRoute {
  if (asksAboutTuning(text) || asksAboutPain(text) || matchCard(text) !== null || tuningSymptom(text)) return "refuse";
  const s = normalizeQuestion(text).replace(/\?/g, "").trim();
  if (REPAIR_REFUSALS.some((re) => re.test(s)) || NOT_ADVICE_MORE.some((re) => re.test(s))) return "refuse";
  // Old strings stay refused (review adv12 finding 7: the strings', not a triage).
  if (route === "triage" && (GEAR_NOISE.test(s) || OLD_STRINGS.test(s))) return "refuse";
  // adv17: a symptom question whose only refusal is the set-up named, and named only in a report (`setUpReport`),
  // goes to the triage entry and only to it (`symptomAnswer`). Any other set-up wording keeps its refusal, as do
  // route "off" and a question with no sound in it.
  if (setUpNamed(s)) return route === "triage" && isSymptomQuestion(s) && setUpReport(s, normalizeQuestion(text)) ? "triage" : "refuse";
  if (route === "triage" && isSymptomQuestion(s)) return "triage";
  return SET_UP_FAULTS.some((re) => re.test(s)) ? "refuse" : "rank";
}

/** adv17: the set-up refusals (`SET_UP_REFUSALS`): the only refusals a symptom question leaves for the triage entry. */
function setUpNamed(s: string): boolean {
  return SET_UP_REFUSALS.some((re) => re.test(s));
}

/**
 * adv12, the destination gate's word test: a term (after `adviceTokens`' stemming and folds) that names a
 * sound or its absence. A question holding one that the entry's own asks and heading do not hold has drifted
 * from the entry's how-to towards a complaint.
 */
const SOUND_TERM = /^(buzz|rattl|dead|chok|mute|muffl|thin|dull|weak|mudd|tinn|nois|quiet|soft|loud|ring|sustain|thud|thunk|plink|plunk|sitar|fizz|clank|clunk|clack|click|squeak|squeal|twang|ping|hollow|harsh|scratch|die|dy|fade|decay|lifeless|warbl|wobbl|sizzl|hum|hiss|clean|clear|sound|tone|cut)/;
/**
 * adv12, the destination gate: whether `query` is a close restatement of one of entry `doc`'s own asks or of
 * its heading. Precision over recall, so: (1) no sound term (`SOUND_TERM`) that the entry's asks and heading
 * lack; and (2) every term of the question is in one ask or the heading, or the question and one ask share
 * at least 0.8 of the larger of the two term sets. Terms are the lookup's own (stop words out, stemmed,
 * folded), so "how hard should i press the strings" and "how hard do i press strings" are one restatement.
 */
export function closeRestatement(query: string, index: AdviceIndex, doc: number): boolean {
  const terms = [...new Set(adviceTokens(query, index.lng, false, index.fold))];
  if (terms.length === 0) return false;
  if (terms.some((t) => SOUND_TERM.test(t) && !index.entryTerms[doc].has(t))) return false;
  return index.phrasings[doc].some((p) => {
    const shared = terms.filter((t) => p.has(t)).length;
    return shared === terms.length || shared / Math.max(terms.length, p.size) >= 0.8;
  });
}

/**
 * adv13, the safe side, enumerated (the orchestrator, after the read's lesson that the complaint words are an open
 * list): a non-symptom question that lands on a prone entry without closely restating it is shown BARE only when it
 * has a plain how-to FORM. Everything else (a statement, "why does ...", a fragment, a how-to with a fix verb) gets
 * the entry under the caveat: a complaint is caught by its form, whatever words it uses for the sound.
 *
 * (a) It opens with an asking frame (the development sets' how-tos, as a class).
 */
// Review adv13 finding 1: METHOD frames only, whose subject is the player and whose verb is an action. A state frame
// ("is it normal that ...", "what is wrong with ...", "should my low e ...", "how long should a note last ...") is
// no how-to.
const ASKING_FRAME = new RegExp(
  "^(" +
    [
      "how (do|can|could|should|would|will|did|might) (i|you|we|one) \\w+",
      "how to \\w+",
      // Re-read adv13 finding 1: the player is the subject ("how long should a note last" is a state question).
      "how (hard|much|far|close|often|long|fast|slow|tight|high|low|loud|soft|firmly|lightly|many)( \\w+)? ((do|does|should|can|could|must|would) (i|you|we|one)|to) \\w+",
      "how (hard|much|far|close|high|low|tight|firmly|lightly)( \\w+)? (do|does|should|can|could|must|would) (my|your) (fingers?|hands?|thumb|wrist|arm|palm) \\w+",
      "where( exactly)?( on the (fret|frets|neck|string|fretboard))? (do|should|can|would) (i|you|we) (put|place|rest|position|hold|keep|anchor|fret|press|start|begin|plant|go)",
      "where( exactly)?( on the (fret|frets|neck|string|fretboard))? should my (finger|fingers|hand|thumb|palm|wrist) (go|sit|rest|be)",
      "how should my (\\w+ )?(hand|hands|arm|wrist|fingers?|thumb|palm) (move|sit|be|look|go|rest)",
      "how (do|does) \\w+( \\w+){0,4} work",
      // Re-read adv13 finding 1: no cause frame ("what is making / causing ..."): a gerund only after "a" / "an".
      "what (is|are) (a|an) \\w+",
      "what (is|are) \\w+ing$",
      "what (is|are) (?!(wrong|up|happening|going|the (reason|problem|matter|cause|issue|deal)|my|it|this|that|\\w+ing)\\b)\\w+",
      "(should|can|could|may|must) (i|you|we) \\w+",
      "when (should|do|can) (i|you|we) \\w+",
      "which \\w+ (should|do|can) (i|you|we) \\w+",
      "is (playing|using|practi[cs]ing|learning|holding|picking|strumming|plucking|fingerpicking) \\w+",
      "do (real|most|pro|good|professional) \\w+ \\w+",
      "any (tips|advice|tricks|exercises?) (for|to|on|about)",
      "tips? (for|to|on|about)",
      "(the )?best (way|ways|method|exercises?) (to|for)",
      "ways? to \\w+",
      "teach me",
      "help me (learn|understand|practi[cs]e|get|play)",
      "explain how",
    ].join("|") +
    ")\\b",
);
/**
 * Review adv13 finding 2: closed classes that make a how-to about the instrument's sound, whatever its frame: an
 * instrument noun as the subject of a sound or duration verb, a result clause ("so it rings", "make the note last"),
 * or one fret or one string named (the caveat's own condition).
 */
// Re-read adv13 finding 5: "sounds" with a timing or feel word ("they sound sloppy", "it sounds boring") is no
// complaint about the instrument; the same words (f) of `SYMPTOM_SOUND` skips, and "off" / "wrong" only with a place.
/** adv14 review finding 4: how a note is played, not whether it sounds ("to sound even", "to ring together"). */
// adv15b (advr finding 1): articulation and timing words only, with one intensifier allowed before them ("to sound
// really even"). Never a quality word (good, better, nice, like, the same, balanced, natural): how GOOD a note sounds
// is the complaint. And never with one fret or string named (`placeResult`).
const MANNER = "((really|more|very|nice and|perfectly) )?(even|evenly|together|smooth|smoothly|in time|connected|legato|staccato|fluid|fluent|tight)\\b";
const RESULT_MAKE =
  "\\bmake (it|them|(my |the )?(notes?|strings?|[b-g] string|(low|high) e( string)?)|the chord) (last|ring|sound|sustain|clean|clear|louder|longer|come through|carry|sing|project)\\b";
const RESULT_GET =
  "\\b(get|make|let) (it|them|(my |the |this |that |each )?(notes?|strings?|[b-g] string|(low|high) e( string)?|(\\w+ )?fret)) to (ring|sound|last|sustain|come out|come through|carry|sing|project)\\b";
const INSTRUMENT_SUBJECT = new RegExp(
  "\\b(it|they|notes?|the note|strings?|the string|frets?|chords?|sound|tone|sustain|[b-g] string|(low|high) e)( (?!to\\b)\\w+){0,2}? " +
    "((sounds?|sounding) ((really|very|so|quite|pretty|kind of|kinda|sort of|a bit|a little|super|too|way|just|all|much|more|less|always|still|kind|sort) )*" +
    "(?!(good|great|fine|ok|okay|clean|clear|right|better|nice|amazing|cool|similar|the|same|rushed|dragging|late|early|robotic|mechanical|boring|stiff|sloppy|choppy|uneven|slow|slower|fast|faster|together|in|on|when|if|to|and|but|with|from|at|for|really|very|so|quite|pretty|kind|kinda|sort|a|super|too|way|just|all|much|more|less|always|still|louder|full|fuller|warm|warmer|bright|brighter|natural|smooth|smoother|tight|tighter|even|steady|off|wrong)\\b)[a-z]+" +
    "|rings?|ringing|lasts?|dies|died|buzz\\w*|rattl\\w*|hits|cuts? out|drops? out|fades?|keeps (dropping|cutting|dying|buzzing|fading)" +
    "|(is|are|gets|goes|seems) (\\w+ )?(weak|weaker|quiet|quieter|dead|short|shorter|dull|thin|muted|muffled|louder|softer|gone))\\b" +
    // A result clause; re-read adv13 finding 2: "make my g string last".
    "|\\bso (that )?(it|they|the notes?|the strings?|notes?)\\b" +
    // adv14 review finding 4: never with a manner word after it ("make my notes sound even" is a technique goal).
    `|${RESULT_MAKE}(?! ${MANNER})` +
    // "how do i get the 7th fret to ring": the same result clause with "to" (not a chord: "chords to sound clean" is a goal).
    `|${RESULT_GET}(?! ${MANNER})`,
);
/** adv15b (advr finding 1): a result clause with one fret or string named is the instrument's, manner word or not. */
const RESULT_CLAUSE = new RegExp(`${RESULT_MAKE}|${RESULT_GET}`);
/**
 * adv14 review finding 2: a note or a string as the grammatical subject of a statement ("how come my notes end so
 * soon", "what is making my notes so short"), outside a method frame, with no timing or feel word in the question
 * (finding 5's side: "my notes are rushed" is a timing question).
 */
// adv15b (advr findings 2 and 7): by POSITION, not by verb. A note or string is the subject when it opens the
// question (one modifier allowed: "bass notes end early", "notes on my guitar end early"), or follows a conjunction,
// a causative ("making my notes so short") or an auxiliary that is not a "where / what (order) / which / how"
// question ("where do the notes go" asks where they are); with a determiner, two words may stand between it and the
// noun ("my bass notes", "the notes i play have no punch"). Any word may follow: the verb is not enumerated. An
// object ("i hit the strings too hard", "i forget the notes") is in none of those positions.
/**
 * The read of adv15b, finding 7: a spacing predicate is the layout the player stretches over ("my strings are hard to
 * reach on the bass", "the notes on the bass are far apart"), not how the instrument plays (the safe side).
 */
const SPACING = " (\\w+ )?(far apart|close together|hard to reach|wide apart|so wide|too wide|spread out|a stretch|a big stretch|a reach|a big reach|too far apart)\\b";
// The read of adv15b, finding 5: chords too, and every quantifier ("every single note", "most of my notes").
const NOTE_NOUN = "(notes?|strings?|chords?|[b-g] string|(low|high) e)";
const NOTE_DET =
  "(my|the|this|these|those|one|a|both|your|every|each|any|all( of)?( my| the)?|some( of)?( my| the)?|most of( my| the)?|half( of)?( my| the)?|none of( my| the)?)";
// Not a modifier of the subject: a pronoun or a function word, a wh-word ("what notes should a bass line use"), a
// note's value or role in the music ("quarter notes", "the same wrong note", "root notes": reading and choosing).
const NOT_A_MODIFIER =
  "(?!(i|you|we|they|he|she|it|my|the|a|and|but|so|what|which|how|quarter|eighth|eighths|half|whole|sixteenth|dotted|wrong|right|same|correct|root|passing|grace|target|ghost|chord|scale|two|three|four|five|six|\\d+|few|many|several|multiple|more|other|different|skipping|crossing|changing|reading|learning|finding|naming|memori\\w+|playing|picking)\\b)";
/** The noun is a compound's first half or a list's first item ("wide string leaps", "quarter notes and eighths"). */
const NOT_THE_HEAD = "(?! (and|or|vs|versus|leaps?|skip\\w*|cross\\w*|changes?|names?|sets?|patterns?|order|positions?|values?|how|what|which)\\b)";
const NOTE_SUBJECT = new RegExp(
  "(^(" + `${NOTE_DET}( ${NOT_A_MODIFIER}\\w+){0,2}? |${NOT_A_MODIFIER}\\w+ )?` +
    "|\\b(and|but|so|when|because|cause|cuz|though|although|that|if|how come|why|making|makes|make|made|keeps?|keeping|letting|lets?) " +
    `(${NOTE_DET}( ${NOT_A_MODIFIER}\\w+){0,2}? )?` +
    "|(?<!\\b(where|what|which|what order|which order|how) )\\b(do|does|did|is|are|was|were|can|will) " +
    `(${NOTE_DET}( ${NOT_A_MODIFIER}\\w+){0,2}? )?` +
    // The read of adv15b, finding 5: anywhere, a determiner and the noun followed at once by a linking verb.
    // The read of adv15b, finding 8: the predicate is captured in a lookahead, so the matches may overlap.
    `)${NOTE_NOUN}\\b${NOT_THE_HEAD}(?=((?: \\w+){1,5}))`,
  "g",
);
/**
 * The reads of adv15b (first read finding 7, second read finding 2): with the beat, the metronome or the timing named
 * anywhere, "early / behind / off (the) beat" about the notes or chords is timing too (`timingClause`); no "click".
 */
const TIMING_CONTEXT = /\b(beat|beats|metronome|timing|tempo|bpm|drummer|drums|groove)\b/;
const TIMED_NOUN = /^(notes?|chords?)$/;
/** A chord shape that is hard for the player's hands: the player's reach, not the instrument. */
const CHORD_DIFFICULTY = /^ (is|are) (\w+ )?(hard|difficult|tricky) (for|to) (my|me)\b/;
const SPACING_RE = new RegExp(SPACING);
/**
 * The read of adv15b, findings 3 and 5: anywhere in the question, a subject followed AT ONCE by a linking verb starts
 * a statement: a note, string or chord (with or without a determiner: "every chord i fret is over", "frets feel
 * weird"), the neck, the frets or the action, or "it / mine / they" ("how do i stop on the note, it goes wonky").
 * Not inside an embedded question or after a verb of knowing ("i dont know where the notes are on the neck").
 */
const ANY_SUBJECT = new RegExp(
  "(?<!\\b(where|what|which|how|whether|if|know|knowing|remember|learn|learning|find|finding|wherever)( \\w+)? )" +
    // Nor a preposition's object ("changes along the neck are clumsy"), a causative's or a question's ("make it feel
    // groovy", "can it get better"), nor a note named by its value or role ("the same wrong note keeps happening").
    "(?<!\\b(make|makes|making|let|lets|help|helps|can|could|will|would|should|does|do|did|is|are|was|wrong|right|same|correct|root|passing|grace|target|ghost|quarter|eighth|half|whole)( (the|my|a|an|this|that|your|its))? )" +
    `\\b(${NOTE_DET} (${NOT_A_MODIFIER}\\w+ ){0,2})?(?<noun>${NOTE_NOUN}|neck|fretboard|frets?|action|it|mine|they)` +
    "(?= (is|are|was|were|feels?|go|goes|went|keeps?|kept|seems?|gets?|got|sounds?)\\b)(?=(?<pred>(?: \\w+){1,5}))",
  "g",
);
/**
 * The second read, finding 3: the notes or the fretboard as a MAP the player learns, never a size word, never the
 * neck, the frets or the action.
 */
// The third read, finding 7: only an intensifier between the verb and the map word; "everywhere" only as "are
// everywhere".
const LAYOUT =
  /^ ((is|are|seems?|feels?) ((so|really|just|pretty|kind of|a bit) )?(confusing|overwhelming|a mystery|a maze|hard to (learn|memori\w+|remember|read|find)|too many)|(is|are) everywhere)\b/;
const MAP_NOUN = /^(notes?|fretboard)$/;
/** The second read, finding 6: what a pronoun's statement may be, enumerated whole (after a / an / the, the nouns). */
const PRONOUN_SAFE =
  /^ (is|are|was) ((a|an|the) (\w+ )?(chord|scale|song|exercise|technique|riff|habit|stretch|reach)s?|an? (good|normal|common|beginner) thing|ok|okay|fine|normal|possible|my (first|second|third) (week|day|month)|in (a|the) (song|tab|key|scale|chord|book|lesson|video))\b/;
/** A preposition's object ("changes along the neck are"): the subject of a run-on only when its verb agrees with it. */
const PREP_BEFORE = /\b(along|on|in|at|up|down|across|over|of|for|with|to|from|near|behind|between)( (the|my|a))? $/;
function agrees(noun: string, predicate: string): boolean {
  const verb = predicate.trim().split(" ")[0];
  if (/^(went|kept|got|was|were)$/.test(verb) || noun === "mine") return true;
  return /^(notes|strings|chords|frets|they)$/.test(noun) === /^(are|feel|go|keep|seem|get|sound)$/.test(verb);
}
/**
 * The third read, finding 3: a timing or feel word vetoes the statement only when the predicate up to the clause's
 * boundary IS the timing phrase ("my notes are rushed in the solo", "they sound sloppy"); "my notes are ahead of the
 * beat and kinda fuzzy" goes on to a second clause, which is read as its own predicate.
 */
const TIMING_WORDS =
  "rush\\w*|dragg?\\w*|late|ahead|uneven\\w*|sloppy|in time|out of time|on time|together|off beat|boring|robotic|mechanical";
const CLAUSE_BOUNDARY = /\b(and|but|because|cause|cuz|when|while|if|should|how|what|can|could|do|does)\b/;
function timingClause(after: string, place: boolean): boolean {
  const b = CLAUSE_BOUNDARY.exec(after);
  const clause = (b ? after.slice(0, b.index) : after).trim();
  // What follows the boundary with no subject of its own is this subject's second predicate ("... ahead of the beat
  // and kinda fuzzy"): no veto then.
  if (b && !/^(and|but|because|cause|cuz|when|while|if) (i|you|we|it|they|he|she|my|the|this|that|there|everything|nothing)\b|^(should|how|what|can|could|do|does)\b/.test(after.slice(b.index))) {
    return false;
  }
  const words = place ? `${TIMING_WORDS}|early|behind|off (the )?beat|off time` : TIMING_WORDS;
  const re = new RegExp(
    `^(is|are|was|were|feels?|seems?|sounds?|sounding|comes?( in| out)?|keeps? being|gets?|go|goes)( (always|a bit|slightly|kinda|kind of|so|too|really|all|pretty|way|just|often))*` +
      ` (${words})( (of|on|with|to|behind) (the )?(beat|metronome|drums|drummer|groove|click|song|band|track))?( (in|on|at|during) (the|my|a) \\w+)?$`,
  );
  return re.test(clause);
}
function noteSubject(s: string): boolean {
  for (const m of s.matchAll(ANY_SUBJECT)) {
    const noun = m.groups?.noun ?? "";
    const predicate = m.groups?.pred ?? "";
    // The second read, finding 5: no agreement test for a subject; a preposition's object is one only when its verb
    // agrees with it ("should my hand move up the neck, feels warped" is a run-on; "changes along the neck are" is not).
    const before = s.slice(0, m.index);
    if (PREP_BEFORE.test(before) && !agrees(noun, predicate)) continue;
    // A gerund's place ("jumping up the neck sounds sloppy"): the subject is the gerund, not the place.
    if (/\b\w+ing (along|on|in|at|up|down|across|over|to|from)( (the|my|a))? $/.test(before)) continue;
    // A feel or timing word about the notes, chords or "they / it" ("they sound sloppy", adv14's finding 5).
    const after = s.slice(m.index + m[0].length);
    if ((TIMED_NOUN.test(noun) || /^(it|they)$/.test(noun)) && timingClause(after, TIMED_NOUN.test(noun) && TIMING_CONTEXT.test(s))) continue;
    if (MAP_NOUN.test(noun) && LAYOUT.test(predicate)) continue;
    if (SPACING_RE.test(predicate)) continue;
    if (/^chords?$/.test(noun) && CHORD_DIFFICULTY.test(predicate)) continue;
    if (/^(it|mine|they)$/.test(noun) && PRONOUN_SAFE.test(predicate)) continue;
    return true;
  }
  for (const m of s.matchAll(NOTE_SUBJECT)) {
    const predicate = m[m.length - 1] ?? "";
    const noun = /(\w+)$/.exec(m[0])?.[1] ?? "";
    if (TIMED_NOUN.test(noun) && timingClause(s.slice(m.index + m[0].length), TIMING_CONTEXT.test(s))) continue;
    // The second read, finding 11: the spacing veto bound to the predicate.
    if (SPACING_RE.test(predicate)) continue;
    if (/^chords?$/.test(noun) && CHORD_DIFFICULTY.test(predicate)) continue;
    return true;
  }
  return false;
}
/**
 * Re-read adv13 finding 4: the instrument itself as the subject ("my guitar feels impossible", "why is my bass so
 * hard to play"), not the player's playing of it. Only outside a method frame (`instrumentComplaint`).
 */
// adv14 review findings 1 and 4: anywhere in the question, one word allowed before the instrument ("i hate how stiff
// my guitar is", "my new guitar is hard to play"), or how hard it is to play ON it ("everything is harder on my new
// guitar"); not "the neck" and not "has" ("the neck is confusing", "my guitar has 22 frets" are the player's).
// adv15b (advr findings 3, 4, 8, 9): the instrument's nouns (plural too, and the common names of one), up to two
// words before it ("my cheap old guitar"), but never a role word ("my rhythm guitar", "my lead guitar" are the
// player's part). It is the subject when an AUXILIARY or a linking verb follows (a closed class of the grammar, not
// of complaints: is, has, does, will, can, feels, sounds ... with one adverb allowed between), or when the question
// is a statement with the instrument after on / with / for ("everything is harder with my new guitar", "playing is a
// nightmare on my old guitar"; not "which is harder on the guitar, sweep or tapping", a comparison of techniques).
// "has" stays; only its enumerated safe objects are the player's ("my guitar has 22 frets", "has a short scale").
const INSTRUMENT_NOUN =
  "(guitars?|bass|basses|instruments?|acoustics?|electrics?|strats?|stratocasters?|teles?|telecasters?|les pauls?|axes?|ukes?|ukuleles?|fenders?|gibsons?|ibanez|yamaha|epiphone|squier|jackson|schecter|prs|martin|taylor)";
const INSTRUMENT_DET = "(my|the|this|that|these|those)( (?!(rhythm|lead|slide|backing)\\b)\\w+){0,2}?";
/** A question that asks (which is harder, is it ok to ..., how do i ...), not a statement about the instrument. */
const NOT_A_STATEMENT = "(which|what|who|whether|is|are|was|does|do|did|can|could|should|would|will|how|when|where)";
const INSTRUMENT_HAS_SAFE = "(has|have) ((\\d+|\\w+) (frets|strings)|a (\\w+ )?(neck|scale|body|bridge|fretboard|headstock|cutaway)\\b)";
const INSTRUMENT_VERB =
  // (The third read, finding 9: the sound verbs too: "my new guitar buzzes".)
  "((just|always|never|still|really|actually|so|too|kind of|now|also) )?(is|are|was|were|has|have|had|does|do|did|can|could|will|would|should|may|might|must|keeps?|gets?|feels?|seems?|sounds?|looks?|plays?|refuses?|wont|cant|buzz\\w*|rattl\\w*|rings?|hums?|dies|fizz\\w*|clanks?)\\b";
/** The words of `INSTRUMENT_VERB`, so the span before it holds none of them (the first verb is the one read). */
const INSTRUMENT_VERB_WORD =
  "(is|are|was|were|has|have|had|does|do|did|can|could|will|would|should|may|might|must|keeps?|gets?|feels?|seems?|sounds?|looks?|plays?|refuses?|wont|cant|buzz\\w*|rattl\\w*|rings?|hums?|dies|fizz\\w*|clanks?)\\b";
const INSTRUMENT_ROLE =
  "(lines?|parts?|notes?|players?|playing|practi\\w+|technique|skills?|teachers?|lessons?|riffs?|solos?|books?|course|routine|class|tabs?|chords?|songs?|music|scales?|exercises?|neck|fretboard|frets|strings|hero|teacher|tutor|channel|video|videos|app)";
const INSTRUMENT_ITSELF = new RegExp(
  `\\b${INSTRUMENT_DET} ${INSTRUMENT_NOUN} (?!${INSTRUMENT_HAS_SAFE})${INSTRUMENT_VERB}` +
    // The reads of adv15b (first read finding 4, second read findings 4 and 9): when the clause OPENS with the
    // instrument, up to seven words of any kind (a relative clause, a place: "the old guitar in the cupboard plays
    // awful", "the bass i got second hand from a shop is awful") may stand before its verb; not a role noun after it
    // ("my guitar teacher says"), and "is a / an <kind or name>" is no statement ("the guitar i use is a yamaha").
    // The third read, finding 2: the determiner optional there ("old guitar from my dad plays terrible"), up to two
    // words before the noun that are not a role, a gerund ("learning guitar is"), a pronoun or a question word.
    `|(^|\\b(and|but|so|because|cause|cuz|now|honestly|though|although|when) )(${INSTRUMENT_DET} |((?!(rhythm|lead|slide|backing|how|what|why|where|when|which|who|i|you|we|is|are|do|does|did|can|should|could|would|will)\\b)(?!\\w+ing\\b)\\w+ ){0,2})${INSTRUMENT_NOUN}\\b(?! ${INSTRUMENT_ROLE}\\b)( (?!${INSTRUMENT_VERB_WORD}|(how|what|why|where|when|which|who)\\b)\\w+){0,7}? (?!${INSTRUMENT_HAS_SAFE})(?!(is|was) (a|an) (\\w+ )?${INSTRUMENT_NOUN}\\b)${INSTRUMENT_VERB}` +
    `|\\b(is|are|does|do|did|was|were) ${INSTRUMENT_DET} ${INSTRUMENT_NOUN}\\b(?! ${INSTRUMENT_ROLE}\\b)` +
    // Bounded to a clause's length (the read of adv15b, finding 9), from a clause's start (the second read, finding 8).
    `|(^|\\b(and|but|so|now|honestly|because) )(?!${NOT_A_STATEMENT}\\b)(\\w+ ){0,8}(is|are|was|feels?|gets?|seems?|becomes?)\\b(?!${SPACING})( \\w+){0,8} (on|with|for) ${INSTRUMENT_DET} ${INSTRUMENT_NOUN}\\b` +
    `|^(?!(which|what|who|whether)\\b)(\\w+ ){0,8}(hard|harder|difficult|impossible|tough|tougher|easier|uncomfortable|stiff|stiffer|awkward)( to (play|fret|press))? (on|with|for) ${INSTRUMENT_DET} ${INSTRUMENT_NOUN}\\b` +
    // "i hate how stiff my strings are" (SET_UP_FAULTS refuses the other order).
    "|\\b(stiff|stiffer|tight|tighter|hard|harder)( \\w+)? (my|the) strings (are|feel|feels)\\b",
);
/** advr finding 8: "bass" is the part, not the instrument, in a mix or a backing track. */
const BASS_THE_PART = /\b(backing track|in the mix|the recording|the band|the track)\b/;
function instrumentItself(s: string): boolean {
  if (!INSTRUMENT_ITSELF.test(s)) return false;
  return !BASS_THE_PART.test(s) || INSTRUMENT_ITSELF.test(s.replace(/\bbass(es)?\b/g, "part"));
}
// Re-read adv13 findings 4 and 6: an ordinal without "fret" ("above the 5th") is a place; "on a string" (the
// article) and a span ("4 frets apart") are not.
const ONE_PLACE =
  /\b(\d+(st|nd|rd|th)|first|second|third|fourth|fifth|sixth|seventh|eighth|ninth|tenth|eleventh|twelfth)( \w+)? frets?\b|\bfrets? \d+\b|\b(the|my|your|open|low|high) [a-g] string\b|\b[b-g] string\b|\b(low|high) e\b|\b(high|upper|top|first few|last few) frets\b|\b(above|past|beyond|below|around|up to|higher than|over) the (\d+(st|nd|rd|th)|fifth|sixth|seventh|eighth|ninth|tenth|eleventh|twelfth)\b(?! (time|times|bar|bars|beat|beats|note|notes|string|strings|chord|chords|position|finger|day|days|week|weeks|lesson|try|attempt|verse|chorus|song|minute|minutes)\b)/;
/** (b) No fix verb: a how-to that asks to stop, fix or get rid of something is a complaint. */
// adv15b: "stop on / at the note" is landing a slide, not stopping a sound (a safe sense, enumerated).
const FIX_VERB = /\b(stop(?! (on|at) (the|a|an|that|this) (exact |right |target |next )?(note|fret|chord|beat)\b)|stops|stopping|fix|fixing|fixed|avoid|avoiding|prevent|preventing|rid|cure|curing|solve|solving|eliminate|without|sort (it |this |that |them )?out|keeps? (\w+ ){0,3}from|kept (\w+ ){0,3}from|why|how come)\b/;
/**
 * adv14 review finding 3: a second clause after the how-to that states something ("how hard do i have to press at the
 * first fret, it is really hard"): the question is then a statement as well, and the method frame does not count.
 */
const SECOND_CLAUSE =
  // advr findings 6 and 9: "it is" not inside an embedded question ("which fret it is on"), not "this is my first
  // week"; the dead "its" / "theyre" forms gone (normalizeQuestion writes them out).
  /\b(but|and|because|though|although|cause) (it|they|nothing|that|this|the \w+|my \w+) (is|are|does|do|did|still|just|always|never|keeps?|feels?|sounds?|seems?|will not|do not|does not|can not)\b|(?<!\b(which|where|what|whether|if|how|when|who)( \w+)? )\b(it is|they are|this is|that is)\b(?! (a|an|the|for|to|ok|okay|fine|normal|possible|best|better|my (first|second|third|fourth|fifth|\d+(st|nd|rd|th)|\w+th))\b)/;
const ONE_PLACE_ALL = new RegExp(ONE_PLACE.source, "g");
/**
 * adv15b (advr finding 5): the safe side of a method frame that names a place. The frame counts only when what
 * follows the last fret or string named is nothing, or one of these tails (a technique's object or a goal);
 * anything else after the place ("..., still awful", "... cuz nothing works", "... mine never sounds right") is a
 * statement, and the place then counts as the non-method rule counts it.
 */
const PLACE_TAIL_SAFE =
  /^((with|using) (my|a|the) \w+( \w+)?|when i (play|fret|bend|slide|pick|strum|pluck|hammer|press|practi[cs]e|change|move)( \w+){0,3}|in (a|the|my) \w+( \w+)?|for (a|the|my) \w+( \w+)?|properly|cleanly|correctly|quickly|accurately|on (the|my|a) (guitar|bass|neck|fretboard)|(on|of) (the|my) ([b-g]|low e|high e|low|high|top|bottom) string|on (guitar|bass))?$/;
function placeTailSafe(s: string): boolean {
  let end = -1;
  for (const m of s.matchAll(ONE_PLACE_ALL)) end = m.index + m[0].length;
  return end < 0 || PLACE_TAIL_SAFE.test(s.slice(end).trim());
}
/**
 * adv15b (the read of adv15b, finding 3, and the orchestrator's ruling): a frame is safe only when the WHOLE question
 * parses as the frame plus a safe TAIL, and what the tail may hold is enumerated: every word after the frame's own
 * words is one of `TAIL_WORDS` (function words, the instrument's and the music's nouns, the player's body and
 * actions, technique names, a handful of manner and goal adverbs), a number or an ordinal. No finite linking verb,
 * no state or verdict word is in the list, so "how hard do i press, the frets feel weird", "do i press harder, still
 * awful", "how hard should i press, everything goes wrong" are statements whatever words they use.
 */
// The second read of adv15b, finding 1: the tail is parsed as a GRAMMAR over closed word classes, not checked as a
// bag of words. Each word gets one class; the class string must parse as
//   [verb phrase] (noun phrase | preposition + noun or verb phrase | manner adverb | to + verb phrase
//                 | when i + verb phrase | which / what + noun phrase | or / and [verb phrase])*
// A noun phrase is [determiner] [up to three modifiers] noun(s): a modifier only BEFORE its noun, from a closed set.
// No predicate word (flat, sharp, short, off-pitch, muted, loose, clean, sound, ring ...) has a class, nor a finite
// linking verb (is, has, have, get, got, feels, goes ...), nor "i" outside "when i <action>", and a verb straight
// after a noun phrase (a finite verb: "the strings bend") does not parse.
const TAIL_CLASSES: Record<string, string> = {
  // H: a technique's noun that is also the player's action ("a slide", "to slide"); G: a gerund that is a technique's
  // name, before a noun or as one ("palm muting", "my picking").
  H: "fret pick slide bend shake mute strum hammer tap slap pop practice practise jam lift stretch shift change switch record warm",
  G: "picking strumming fretting plucking playing muting tapping slapping bending sliding hammering",
  // D: determiners and possessives.
  D: "a an the my your this that these those each every all both any some one another other his her their our its",
  // N: the instrument's, the music's and the body's nouns; object pronouns.
  N:
    "guitar guitars bass basses instrument neck fretboard fret frets string strings note notes chord chords pick plectrum " +
    "picks body headstock bridge nut pickup pickups amp metronome click tab tabs song songs riff riffs solo solos lick " +
    "licks scale scales mode modes arpeggio arpeggios key keys line lines part parts bar bars beat beats rhythm rhythms " +
    "tempo bpm time timing groove pattern patterns shape shapes position positions box boxes octave octaves interval " +
    "intervals root roots melody melodies progression progressions music piece pieces exercise exercises warmup drill " +
    "drills lesson lessons technique techniques style styles genre practice routine session sessions day days week " +
    "weeks minute minutes hour hours beginner beginners teacher band gig gigs stage audience chorus verse intro outro " +
    "hand hands finger fingers thumb thumbs wrist wrists arm arms palm palms pinky fingertip fingertips knuckle " +
    "knuckles elbow shoulder posture vibrato legato staccato dynamics accent accents chops trill trills hammer hammers " +
    "ons offs bends slides fingerstyle fingerpicking speed step steps space player players control purpose memory " +
    "heart ear it them me myself e a b c d f g metal rock blues jazz funk country punk pop folk reggae",
  // M: modifiers, only before a noun.
  M:
    "power barre open top bottom middle lead rhythm alternate economy hybrid tremolo sweep palm ghost double walking " +
    "fingerstyle major minor pentatonic dorian diatonic seventh triad sheet warm left right fretting picking plucking " +
    "strumming index ring bass guitar acoustic electric two three four five six whole half second third fourth fifth " +
    "sixth eighth ninth tenth eleventh twelfth next last exact correct target new same different single string " +
    // The third read, finding 1: no word that can be a predicate about a note or the instrument (high, low, flat,
    // sharp, short, long, loose, heavy, muted, quiet, loud, clean, clear, dead, wrong ...) is in any class, not even
    // as a modifier: "with high strings", "loose frets", "dead strings" state the instrument's fault.
    "unused picked real pro professional classical metal rock blues jazz funk country",
  // F: either a modifier or an adverb.
  F: "first even",
  // V: the player's actions, base and -ing forms.
  V:
    "play playing press pressing hold holding fret fretting place placing put rest resting keep keeping move moving " +
    "shift shifting slide sliding bend bending strum strumming pluck plucking mute muting hammer hammering pull pulling " +
    "tap tapping trill trilling slap slapping pop popping alternate alternating sweep sweeping skip skipping reach " +
    "reaching stretch stretching change changing switch switching learn learning memorise memorize memorising " +
    "memorizing remember read reading count counting improvise improvising jam jamming write writing record recording " +
    "build building improve improving practise practising practicing warm warming start starting started begin " +
    "beginning finish land landing stop stopping anchor anchoring grip gripping squeeze squeezing angle lift lifting " +
    "hover hovering relax relaxing transpose find finding follow following lock locking tune use using do doing hit " +
    "hitting shake shaking pick speed looking",
  // A: manner adverbs.
  A:
    "properly correctly cleanly accurately quickly fast faster slowly slower smoothly evenly together steadily " +
    "consistently loosely lightly firmly gently better well exactly closer further harder hard _time " +
    "enough more less instead close",
  // P: prepositions; R: particles and prepositions that may also stand after a verb.
  // (No "than": "quieter than the open strings" is a comparison of how notes sound; "faster than" is read as "vs".)
  P: "to of on in at for with from into onto over under behind near between across along around about through by without as like during before after vs",
  R: "up down off out",
  T: "",
  W: "when while",
  I: "i",
  O: "or and then",
  Q: "which what",
};
const TAIL_CLASS = new Map<string, string>();
for (const [c, words] of Object.entries(TAIL_CLASSES)) for (const w of words.split(" ").filter(Boolean)) if (!TAIL_CLASS.has(w)) TAIL_CLASS.set(w, c);
TAIL_CLASS.set("to", "T");
/**
 * The tail's parser (the third read, finding 4: LINEAR, one pass, no backtracking). A noun phrase is [determiner]
 * [up to three modifiers] then up to three nouns, or an H / G word heading it after a determiner or a modifier ("a
 * slide", "the 5th fret", "my picking"), so "the strings bend" never parses as one phrase. A verb phrase is
 * verbs, [a particle straight after them: "fly off the strings"], [a noun phrase or a gerund]. Units: a noun phrase
 * (never straight after another: finding 5), a preposition or "to" + noun phrase / gerund / verb phrase, a manner
 * adverb, "when i" + verb phrase, which / what [+ noun phrase], or / and [+ verb phrase]. The tail may open with a
 * verb phrase, a gerund or the frame verb's particle ("how do i bend | up to the note").
 */
function tailNP(c: string, i: number): number {
  let j = i;
  const det = c[j] === "D";
  if (det) j += 1;
  let mods = 0;
  while (mods < 3 && (c[j] === "M" || c[j] === "F" || c[j] === "G")) {
    j += 1;
    mods += 1;
  }
  if (c[j] === "N") {
    let n = 0;
    while (n < 3 && c[j] === "N") {
      j += 1;
      n += 1;
    }
    return j;
  }
  if ((det || mods > 0) && (c[j] === "H" || c[j] === "G")) return j + 1;
  // A gerund modifier was the head after all ("my picking | faster").
  if (mods > 0 && c[j - 1] === "G" && (det || mods > 1)) return j;
  return -1;
}
/** A verb phrase from `i`: the end and whether it ended in a noun phrase, or null. */
function tailVP(c: string, i: number): { end: number; np: boolean } | null {
  let j = i;
  while (c[j] === "V" || c[j] === "H") j += 1;
  if (j === i) return null;
  if (c[j] === "R") j += 1;
  const k = tailNP(c, j);
  if (k > 0) return { end: k, np: true };
  if (c[j] === "G") return { end: j + 1, np: false };
  return { end: j, np: false };
}
function parseTail(c: string): boolean {
  let i = 0;
  let lastNP = false;
  const vp0 = tailVP(c, 0);
  if (vp0) {
    i = vp0.end;
    lastNP = vp0.np;
  } else if (c[0] === "G" || c[0] === "R") i = 1;
  while (i < c.length) {
    const ch = c[i];
    if (ch === "O") {
      const vp = tailVP(c, i + 1);
      i = vp ? vp.end : i + 1;
      lastNP = vp ? vp.np : false;
    } else if (ch === "P" || ch === "T") {
      const k = tailNP(c, i + 1);
      if (k > 0) {
        i = k;
        lastNP = true;
      } else if (c[i + 1] === "G") {
        i += 2;
        lastNP = false;
      } else {
        const vp = tailVP(c, i + 1);
        if (!vp) return false;
        i = vp.end;
        lastNP = vp.np;
      }
    } else if (ch === "A" || ch === "F") {
      i += 1;
      lastNP = false;
    } else if (ch === "W" && c[i + 1] === "I") {
      const vp = tailVP(c, i + 2);
      if (!vp) return false;
      i = vp.end;
      lastNP = vp.np;
    } else if (ch === "Q") {
      const k = tailNP(c, i + 1);
      i = k > 0 ? k : i + 1;
      lastNP = k > 0;
    } else {
      if (lastNP) return false;
      const k = tailNP(c, i);
      if (k < 0) return false;
      i = k;
      lastNP = true;
    }
  }
  return true;
}
/**
 * The third read, finding 4: a tail of more than eight words is never safe (and the parse stays short), counted after
 * the fixed phrases are read as one word and the asides are taken out.
 */
const TAIL_MAX_WORDS = 8;
/** Fixed phrases read as one word before the parse (each a closed form). */
const TAIL_PHRASES: readonly [RegExp, string][] = [
  [/\b(right next to|next to|close to|on top of|in front of)\b/g, "near"],
  // The string's own name (the one place "high" / "low" may stand).
  [/\bthe (high|low) e( string)?\b/g, "the e"],
  // The enumerated technique compounds (a gerund after a noun nowhere else).
  [/\b(palm muting|string skipping|alternate picking|economy picking|hybrid picking|finger picking)\b/g, "technique"],
  // "than" only after faster / slower.
  [/\b(faster|slower) than\b/g, "$1 vs"],
  // The closed time phrase, the one noun phrase that may follow another ("scales every day").
  [/\b(every|each|this|that|one) (time|day|week)\b/g, "_time"],
];
/**
 * Safe asides, each a WHOLE closed clause (the orchestrator's ruling): at the END of the question, the player's
 * handedness, being a beginner, small hands, little time, or the week they are in; inside the frame, "a whole / half
 * step", "not my <body part>", "i am not playing / using", an embedded question's own verb ("where the notes are",
 * "which fret it is on").
 */
const TAIL_ASIDES: readonly RegExp[] = [
  /\bi am (left|right) handed$/,
  /\bi am an? (total |complete )?beginner$/,
  /\bmy hands are (small|big)$/,
  /\bi only have \w+ minutes$/,
  /\b(this|it) is my (first|second|third) (week|day|month)$/,
  /\ba (whole|half) step\b/g,
  /\bnot my (fingers?|hands?|thumb|wrist|arm|elbow|shoulder)\b/g,
  /\bi am not (playing|using)\b/g,
  /\bwhere the notes are\b/g,
  /\bwhich (fret|string|note|finger) it is\b/g,
  // The second half of a technique's name the frame cut ("what is a hammer | on").
  /^(on|ons|off|offs)$/,
];
function safeTail(tail: string): boolean {
  let t = tail.trim();
  for (const [re, to] of TAIL_PHRASES) t = t.replace(re, to);
  for (const re of TAIL_ASIDES) t = t.replace(re, " ").trim();
  const words = t.replace(/\s+/g, " ").trim();
  if (words === "") return true;
  const list = words.split(" ");
  if (list.length > TAIL_MAX_WORDS) return false;
  let classes = "";
  for (const w of list) {
    const c = TAIL_CLASS.get(w) ?? (/^\d+(st|nd|rd|th|s)?$/.test(w) ? "M" : null);
    if (c === null) return false;
    classes += c;
  }
  return parseTail(classes);
}
/** The frame's own words and its tail, or null when no asking frame opens the question. */
function frameTail(s: string): string | null {
  const m = ASKING_FRAME.exec(s);
  return m ? s.slice(m[0].length) : null;
}
/** A method how-to's frame: an asking frame and a safe tail, no fix verb, no second clause, a safe tail after a place. */
function methodFrame(s: string): boolean {
  const tail = frameTail(s);
  return tail !== null && safeTail(tail) && !FIX_VERB.test(s) && !SECOND_CLAUSE.test(s) && placeTailSafe(s);
}/**
 * The instrument's sound in any frame: an instrument-noun subject, a result clause (not with a manner word), or a
 * result clause of any kind with one fret or string named (advr finding 1: "get the b string to sound even").
 */
function instrumentSubject(s: string): boolean {
  return INSTRUMENT_SUBJECT.test(s) || (ONE_PLACE.test(s) && RESULT_CLAUSE.test(s)) || ONE_INSTRUMENT_OF_MINE.test(s);
}
/**
 * adv15b (the adversarial wordings): one particular instrument, described ("on my old guitar", "with this cheap
 * bass"), in any frame: the question is then about that instrument. Only a KIND of instrument is no description
 * (acoustic, electric, bass, classical ...: the safe side, enumerated).
 */
// The read of adv15b, finding 6: ownership, age, size and model words are no description either ("on my new guitar",
// "with my first bass", "on my small guitar"); old, cheap, used, secondhand and the like still are.
const NOT_A_DESCRIPTION = new Set(
  (
    "acoustic electric bass classical nylon steel twelve six seven eight five four left right lead rhythm handed " +
    "new first own starter beginner beginners spare travel small little kids kid full size short scale long " +
    "string dads mums moms brothers sisters friends teachers second main other practice"
  ).split(" "),
);
const ONE_INSTRUMENT_OF_MINE_RE = new RegExp(`\\b(on|with|for) (my|this|that)((?: (?!(guitar|bass)\\b)\\w+){1,2}) ${INSTRUMENT_NOUN}\\b`, "g");
const ONE_INSTRUMENT_OF_MINE = {
  test(s: string): boolean {
    for (const m of s.matchAll(ONE_INSTRUMENT_OF_MINE_RE)) {
      if (m[3].trim().split(" ").some((w) => !NOT_A_DESCRIPTION.has(w) && !/^\d+$/.test(w))) return true;
    }
    return false;
  },
};
/** The form alone: a method frame, no instrument-noun subject or result clause, no fret or string named. */
function howToForm(s: string): boolean {
  return methodFrame(s) && !instrumentSubject(s) && !ONE_PLACE.test(s);
}
/**
 * adv15b, the caveat's share: more of the SAFE side, enumerated as closed forms of a plain how-to that the asking
 * frames do not reach (the development sets' fragments and statements about the player's own hands). Each is
 * anchored at both ends or names only the player's body and action, and counts only under the conditions the method
 * frames keep and one more: no fix verb, no second clause, no instrument subject or result clause, no fret or string
 * named, no instrument or note as a subject, and NO sound term at all (not only none the entry lacks: `plainHowTo`).
 */
const TECHNIQUE =
  "(hammer ons?|hammerons?|pull offs?|pulloffs?|hammer ons? and pull offs?|ghost notes?|slap( and pop)?|slapping|popping|palm mut(e|es|ing)|muting|vibrato|(string )?bends?|(string )?bending|slides?|sliding|legato|fingerstyle|finger ?picking|alternate picking|economy picking|hybrid picking|string skipping|tremolo picking|sweep picking|sweeping|strumming|strum(ming)? patterns?|barre chords?|power chords?|chord changes|arpeggios?|trills?|tapping|double stops?|walking bass( lines?)?|plucking|picking|dynamics)";
const TECHNIQUE_ALL = new RegExp(`\\b${TECHNIQUE}\\b`, "g");
const TECHNIQUE_VERB =`(palm mute|mute|bend|slide|hammer on|pull off|strum|pick|pluck|slap|fingerpick|tap|trill|use vibrato|play ${TECHNIQUE})`;
const BODY = "(fingers?|hands?|thumb|wrist|arm|palm|pinky)";
const SAFE_FORMS: readonly RegExp[] = [
  // A technique and a bare ask: "hammer ons and pull offs how", "ghost notes on bass how".
  new RegExp(
    `^${TECHNIQUE}( and ${TECHNIQUE})?( (on|for|in) (the )?(bass|guitar|acoustic|electric|funk|metal|rock|blues|jazz|beginners?)( (bass|guitar))?)? (how|how to|tips|help|technique|exercises?|basics)( thumb and fingers?)?$`,
  ),
  // "slap and pop technique for bass, thumb and finger".
  new RegExp(`^${TECHNIQUE}( and ${TECHNIQUE})? (technique|basics|tips|exercises?) (on|for) (the )?(bass|guitar)( thumb and fingers?)?$`),
  // Where to start: "where do i even start with fingerstyle".
  new RegExp(
    `^(where|how) (do|should|can|would) (i|you|we|one) ((even|actually|best|really) )?(start|begin)( (with|on|learning|to learn|to play|practi[cs]ing))? ${TECHNIQUE}( (on|for) (the )?(bass|guitar))?$`,
  ),
  // Learning a technique: "learning how to palm mute for metal riffs", "trying to learn sweep picking".
  new RegExp(
    // The read of adv15b, finding 1: the tail enumerated (a style, a genre or a kind of instrument), never free.
    `^(i am )?(learning|trying to learn|want to learn|wanna learn|starting to learn|working on|practi[cs]ing)( how)?( to ${TECHNIQUE_VERB}| ${TECHNIQUE})` +
      "( (on|for|in) (the )?(bass|guitar|acoustic|electric|metal|rock|funk|blues|jazz|country|beginners?)( (riffs?|songs?|solos?|lines?|bass|guitar))?)?$",
  ),
  // Whether the player's own action is too much: "am i squeezing the neck too hard".
  /^am i (pressing|squeezing|gripping|holding|clamping|pushing|digging|fretting|picking|strumming|plucking)( (the|my) (neck|strings|pick|fretboard|fingers))? ((way|much|a bit) )?too (hard|much|tight|tightly|lightly|soft|softly|firmly|deep|deeply)( (on|into) the (strings|neck|fretboard))?$/,
  // Fingers or a pick: "fingers or pick for bass", "fingers or plectrum on bass which is right".
  /^((my )?fingers|finger|(a )?pick|plectrum|thumb) or ((my )?fingers|finger|(a )?pick|plectrum|thumb)( (for|on|with) (the )?bass( guitar)?)?( which is (right|better|best|correct))?$/,
  // The player's hands moving: "my fingers fly off the fretboard when i play fast", "my fingers lift too high".
  /^(my )?((left|right|fretting|picking|plucking) )?(fingers|hands?) (fly|lift|jump|move)( (way|too|so|really))?( (far|high|much))?( (up|off|away))+( (off|from))?( the (strings|neck|fretboard))?( (when i play( fast)?|after (each|every) note))?$/,
  // The two hands not together: "my left and right hand are not together".
  /^(my )?(left and right|two|both) (hand|hands) (are |is )?(not together|out of sync|not in sync|out of time( with each other)?|do not line up|will not line up)$/,
  // Whether a pick on bass is allowed: "is playing bass with a plectrum cheating", "is using a pick on bass ok".
  /^is (playing|using) (bass |guitar )?(with )?(a |the )?(pick|plectrum)( (on|for) (the )?bass)? (ok|okay|cheating|allowed|fine)$/,
  // The player's own hands or fingers not working together: "thumb and fingers wont work together".
  /^(my )?(thumb and fingers?|fingers and thumb|index and middle( fingers?)?|left and right hands?|two hands|hands) (will not|do not|can not|never) work together$/,
  // The player's hand tired, then how much pressure: "hand gets tired fretting, how much pressure do i need".
  new RegExp(`^(my )?${BODY} (gets?|is|are) (tired|exhausted)( (fretting|playing|quickly|fast))? how (much pressure|hard) (do|should) i (need|use|press)$`),
];
/**
 * The player's body in a question's frame, whose TAIL (what follows the frame) holds only `TAIL_WORDS` (the read of
 * adv15b, finding 2: "do i press harder, mine goes plonk", "should my fingers press harder, the frets feel awful" are
 * statements about the sound, whatever words they use).
 */
const SAFE_OPEN_FORMS: readonly RegExp[] = [
  // "should my fingers hover over the strings or lift high".
  new RegExp(`^should my ${BODY} \\w+`),
  // "where does my hand go for palm muting".
  new RegExp(`^where (does|do|should) my ${BODY} (go|sit|rest|be)\\b`),
  // "do i press in the middle of the fret space or near the wire", "do i need to squeeze the neck hard".
  /^do (i|you) (need to |have to )?(press|squeeze|hold|grip|fret|pick|pluck|strum|rest|place|put|anchor|use|lift|keep)\b/,
  // The player's body named, then a method frame: "flying fingers, how do i keep them close".
  new RegExp(`^((?!(my|the|a|i)\\b)\\w+ )?${BODY} (how (do|can|should) i|how to|any tips|tips|help)\\b`),
];
/** The tail after an open body frame, or null. */
function openFormTail(s: string): string | null {
  for (const re of SAFE_OPEN_FORMS) {
    const m = re.exec(s);
    if (m) return s.slice(m[0].length);
  }
  return null;
}
function safeOpenForm(s: string): boolean {
  return SAFE_OPEN_FORMS.some((re) => {
    const m = re.exec(s);
    return m !== null && safeTail(s.slice(m[0].length));
  });
}
function safeForm(s: string): boolean {
  return (
    (SAFE_FORMS.some((re) => re.test(s)) || safeOpenForm(s)) &&
    !FIX_VERB.test(s) &&
    !SECOND_CLAUSE.test(s) &&
    !instrumentSubject(s) &&
    !ONE_PLACE.test(s) &&
    !instrumentItself(s) &&
    !noteSubject(s)
  );
}
/**
 * Review adv13 finding 3: a question that speaks of the instrument's sound (any frame), or that is not a method
 * how-to and names one fret or string or makes the instrument itself the subject, landing on an entry that is not
 * prone, gets the triage card (the caveat does not fit there).
 */
/**
 * A note, string, chord, fret, the neck or the action followed by a predicate word that is not a modifier of a next
 * noun ("notes short every time", "notes flat up high", "the neck loose"): a verbless statement (the orchestrator's
 * closed class of predicate words, ruling on the second read).
 */
const PREDICATE_AFTER_NOUN = new RegExp(
  "\\b(notes?|strings?|chords?|frets?|neck|action)( \\w+)? " +
    "((high|low|flat|sharp|short|long|loose|heavy|muted|quiet|loud|clean|clear|dead|wrong|weird|awful|bad)(?! (notes?|strings?|chords?|frets?|e|sound|tone|parts?|lines?|riffs?)\\b)" +
    "|(off|out|up)(?! (the|a|an|my|of|to|in|on|at)\\b))",
);
/** The third read, finding 1: a predicate word before a part of the instrument states its fault ("with sharp frets"). */
const PREDICATE_BEFORE_PART =
  /\b(high|low|flat|sharp|short|long|loose|heavy|muted|quiet|loud|dead|wrong|old|rusty|worn|bent|warped|rough|stiff|tight|thick|thin)( \w+)? (strings?|frets?|neck|action|nut|bridge|fretboard|body|saddle|pickups?)\b/;
const FRETTING_VERB = /\b(fret|frets|fretting|fretted|press|pressing|squeeze|squeezing|grip|gripping|barre|hold|holding)\b/;
export function instrumentComplaint(text: string): boolean {
  const s = normalizeQuestion(text).replace(/\?/g, "").trim();
  // Re-read adv13 finding 2: an instrument-noun subject or a result clause is the instrument's in ANY frame; a
  // place alone, or the instrument itself as the subject, only outside a method how-to ("how do i find notes on
  // the g string" stays bare).
  if (instrumentSubject(s)) return true;
  // adv14 review findings 1 to 3: the instrument anywhere as the subject, a note or string as the subject of a
  // statement, and a method frame with a second clause counts as no method frame (advr findings 2 to 5: by position).
  if (methodFrame(s)) return false;
  if (ONE_PLACE.test(s) || instrumentItself(s) || noteSubject(s)) return true;
  // The read of adv15b, finding 3 (a verdict with no verb: "how do i fret properly, total mess every time"): a
  // how-to about fretting a note whose tail is not a safe tail is a statement about how the note came out.
  // The third round (the second read's verbless statements on a non-prone entry: "how do i stop on the next chord,
  // notes short every time"): any frame whose tail does not parse, and whose tail names a note, string, chord, fret,
  // the neck or the action, is such a statement too.
  const tail = frameTail(s) ?? openFormTail(s);
  if (tail === null || safeTail(tail)) return false;
  return FRETTING_VERB.test(s.slice(0, s.length - tail.length)) || PREDICATE_AFTER_NOUN.test(tail) || PREDICATE_BEFORE_PART.test(tail);
}
/**
 * Whether `query` is a plain how-to for entry `doc`: (a) a method frame, (b) no fix verb, (b2) no instrument-noun
 * subject, result clause or named fret or string, (c) no sound term (`SOUND_TERM`) that the entry's own asks and
 * heading lack.
 */
export function plainHowTo(query: string, index: AdviceIndex, doc: number): boolean {
  const s = normalizeQuestion(query).replace(/\?/g, "").trim();
  const terms = adviceTokens(query, index.lng, false, index.fold);
  // adv15b: a closed safe form (not an asking frame) admits no sound term at all, outside the technique's own name
  // ("palm mute", "ghost notes" are what the player wants to learn, not how a note sounds).
  if (!howToForm(s)) {
    if (!safeForm(s)) return false;
    const rest = adviceTokens(s.replace(TECHNIQUE_ALL, " "), index.lng, false, index.fold);
    return !rest.some((t) => SOUND_TERM.test(t));
  }
  return !terms.some((t) => SOUND_TERM.test(t) && !index.entryTerms[doc].has(t));
}

/** Review adv13 finding 4: a close restatement is shown bare only when it also has a how-to's form. */
export function bareRestatement(query: string, index: AdviceIndex, doc: number): boolean {
  // adv15b: a close restatement's words are the entry's own asks (`closeRestatement`), so its frame needs no tail
  // grammar; everything else a how-to's form asks of it still holds.
  const s = normalizeQuestion(query).replace(/\?/g, "").trim();
  const form = ASKING_FRAME.test(s) && !FIX_VERB.test(s) && !SECOND_CLAUSE.test(s) && !instrumentSubject(s) && !ONE_PLACE.test(s);
  return form && closeRestatement(query, index, doc);
}

/**
 * adv17 (en-14 to en-16, behind the check: every everyday card shown was `mind.nerves` ("how do i stop being nervous
 * before a presentation" -> "How to prepare to play for other people") or `reading.rhythm` ("how to speed up my
 * reading")). Only those two entries are guarded (`contextAllows`); the check refused every everyday question that
 * reached any other entry, in every run, and guarding the rest cost real learners' answers (the read: 21 of 60).
 * Removes cards only, on the ranking path only.
 */
export const MUSIC_CONTEXT_IDS: readonly AdviceId[] = ["mind.nerves", "reading.rhythm"];
/** `mind.nerves`: a performing context, a closed list (or any word of `MUSIC_CONTEXT`). */
const PERFORMING = new RegExp(
  [
    "\\b(play|plays|playing|played|perform|performs|performing|performed|performance|stage fright|on stage|gigs?|recitals?|open mic|concerts?|lessons?|teacher|audience|in front of|show|going on|auditions?)\\b",
    "\\b(my|our|the|a|school) band\\b",
    "\\b(people|someone|somebody|family|friends|anyone|others|dad|mom|mum|parents|grandma|grandpa|girlfriend|boyfriend)( \\w+){0,2} (listen|listens|listening|watch|watches|watching|hear|hears|hearing)\\b",
    "\\b(listen|listens|listening|watch|watches|watching|hear|hears|hearing) me\\b",
  ].join("|"),
);
/**
 * `mind.nerves`: an everyday occasion. This list is OPEN (a new occasion is a new word), which the read's lesson
 * forbids in a safety gate; it is accepted here alone because the failure it lets through is a harmless card on
 * nerves, the check stands behind it, and the opposite failure (a performing question refused) loses a real
 * player's answer. It is never used to show a card, only to withhold one.
 */
const EVERYDAY_OCCASION =
  /\b(presentations?|presenting|speech|speeches|talk|toast|interviews?|exams?|tests?|meetings?|work|job|office|school|class|lectures?|pitch|date|wedding|match|games?|race|tournament|football|soccer|basketball|tennis|golf|chess|swimming|gym|dance|dancing|acting|theatre|theater|fishing)\b/;
/** `reading.rhythm`: what is read, named ("reading" alone is not enough). */
const READ_OBJECT =
  /\b(rhythms?|note values?|note lengths?|(read|reading|count|counting) (the )?notes|notation|sheet music|tabs?|tablature|bars? (\d+|of music)|(\d+|one|two|four|eight) bars?|beats?|time signatures?|rests|dotted|eighths?|sixteenths?|quarter notes?|triplets?|music)\b/;
/** Whether a guarded entry may be shown for the normalized question `s`. */
function contextAllows(id: AdviceId, s: string): boolean {
  // "school band" and "school concert" are performing, not school (review 2 finding 11).
  if (id === "mind.nerves") return (PERFORMING.test(s) || MUSIC_CONTEXT.test(s)) && !EVERYDAY_OCCASION.test(s.replace(/\bschool (band|concert|recital)\b/g, "$1"));
  if (id === "reading.rhythm") return READ_OBJECT.test(s) || MUSIC_CONTEXT.test(s);
  return true;
}
/**
 * adv17: the words that put a question in music, a closed list (the SAFE side: what counts, never a list of
 * everyday topics to refuse). The instrument and its parts, music and its pieces, the band and the gig, the
 * metronome, and the techniques by name. Not "stage", "perform", "reading", "notes", "practice", "speed",
 * "memory", "nerves", "warm up", "rhythm", "tempo", "record", "play": an everyday question shares those.
 * A word that has an everyday sense too ("solo", "band", "jam", "tab", "bend", "scales", "string") counts only
 * in a musical phrase; "verse", "chorus" and "hit the right note" are left out (a poem, a choir, a speech).
 */
const MUSIC_CONTEXT = new RegExp(
  [
    // The instrument and its parts.
    "\\b(guitars?|guitarists?|bassists?|ukuleles?|ukes?|piano|drums|drummer|les paul)\\b|\\bthe singer\\b",
    // Review 2 finding 12: not a typing keyboard, not surgical instruments.
    "\\b(play|plays|playing|on the|my) keyboard\\b|\\b(play|plays|playing|musical|my|other|an) instruments?\\b",
    // Review finding 8: "bass" only in a musical phrase (not bass fishing).
    "\\bbass (guitars?|players?|lines?|amps?|strings?|notes?|tabs?|riffs?)\\b|\\b(play|plays|playing|played|on|learn|learning) (the |my |a )?bass\\b",
    // A string only after a determiner or an instrument word (not "python strings", "a string of").
    "\\b(the|my|open|low|high|top|bottom|thick|thin|thicker|thinner|guitar|bass|all the|other|wound|plain|[a-g]|two|three|four|five|six) strings?\\b(?! of\\b)",
    "\\b(frets?|fretted|fretboard|fingerboard|headstock|capo|plectrums?|picking hand|fretting hand|strumming hand)\\b",
    // Music and its pieces. Scales only as the player's ("learn scales", "the pentatonic scales").
    "\\b(music|musical|musicians?|songs?|melod(y|ies)|chords?|riffs?|licks?|arpeggios?|pentatonic|soloing|tablature|sheet music|notation|key signature|time signature|lyrics|bass ?lines?)\\b",
    "\\b(major|minor|pentatonic|blues|chromatic|learn|learning|practi[cs]e|practi[cs]ing|play|playing|my|the|some) scales\\b",
    "\\b(play|playing|played|learn|learning|improvis\\w*|write|writing|practi[cs]e|practi[cs]ing) (a |the |my |this |that |some )?(\\w+ )?solos?\\b",
    "\\b(read|reading|learn|learning|guitar|bass) (the |a |some )?tabs?\\b",
    // Singing and the ear.
    "\\b(sing|sings|singing|sang|vocals?|ear training|sight ?read\\w*)\\b",
    "\\b(play|playing|learn\\w*|figur\\w* out|work\\w* out|pick\\w* up) (it |this |that |songs? |a song |a tune |tunes |riffs? |parts? |melod\\w+ )?by ear\\b",
    // The band, the gig, the stage of a musician. Not "gig job / gig work / gig economy".
    "\\b(in|with|join|joining|for) (a |the |my |our )?band\\b|\\b(my|our|the) band\\b|\\bband (practice|mates?|rehearsal)\\b|\\bbandmates?\\b",
    "\\bgigs?\\b(?! (job|jobs|work|worker|workers|economy|app|apps))|\\b(gigging|open mic|recitals?|concerts?|setlist|busk\\w*|jamming|jam sessions?|jam (along|with|over))\\b",
    // The metronome.
    "\\b(metronome|click track|bpm|beats per minute)\\b",
    // The techniques, by name.
    "\\b(palm mut\\w*|hammer ?ons?|pull ?offs?|vibrato|legato|staccato|alternate picking|economy picking|sweep picking|fingerpick\\w*|fingerstyle|strum\\w*|barre|power chords?|ghost notes?|syncopation|off beats?)\\b",
    "\\b(beat|click|note) subdivisions?\\b|\\bsubdivi\\w* (of )?the (beat|click)\\b",
    "\\b(bend|bends|bending|slide|slides|sliding) (a |the |my |each |every )?(\\w+ )?(notes?|strings?)\\b",
    // Note values, a wrong note played, notes on the neck, a tune or a jam as the thing played.
    "\\b((quarter|eighth|sixteenth|half|whole|dotted) notes?|eighths|sixteenths|note (values|lengths))\\b",
    "\\bwrong notes?\\b|\\b(notes?|frets?|positions?|shapes?) (are |is )?(on|up|along|across) the neck\\b",
    "\\b(a|the|this|that|new|whole) tunes?\\b|\\b(a|the|this|that|our|my) jam\\b",
    // The player's playing, as a noun, and playing for listeners.
    "\\b(my|your|the|our) playing\\b|\\bplay(ing)? (for|in front of) (my |the |other |some |a few )?(people|friends|family|others|an audience|audience|listeners)\\b",
    // A strumming pattern written out ("down down up up down up"); the metronome's click as the thing to play to.
    "\\b(down|up)( (down|up)){2,}\\b|\\b(with|to|off|lose|losing|lost|follow|following) (a |the )?click\\b",
    // Playing faster or slower, with no object between ("how do i play faster"); shredding; noodling.
    "\\bplay(ing)? (way |much |a lot |a bit |really |so )?(fast|faster|quicker|slow|slower|cleaner)\\b|\\b(shred|shredding|noodl\\w*)\\b",
    // Notes fluffed or hit, and the ear trained.
    // Not "hit the right note" (an idiom of any speech).
    "\\b(mess\\w* up|fluff\\w*|flub\\w*|botch\\w*|play|playing|played) (a |the |the same |some |any |few )?(wrong |right |high |low )?notes?\\b|\\b(train|training|trained) (my |your |the |an )?ears?\\b",
  ].join("|"),
);
/** adv17: whether the question itself names music (`MUSIC_CONTEXT`). */
export function musicContext(text: string): boolean {
  return MUSIC_CONTEXT.test(normalizeQuestion(text).replace(/\?/g, "").trim());
}

/** The triage entry's answer, or null when the language has none. */
function triageAnswer(file: AdviceFile): AdviceAnswer | null {
  const triage = file.entries[TRIAGE_ID];
  if (!triage || typeof triage.answer !== "string" || triage.answer.trim() === "") return null;
  const t = typeof triage.title === "string" && triage.title.trim() !== "" ? triage.title.trim() : undefined;
  return t ? { id: TRIAGE_ID, answer: triage.answer, title: t } : { id: TRIAGE_ID, answer: triage.answer };
}

/**
 * What Ask shows for an authored entry: its id, its title (the card's heading) and its words; and, under the
 * gate "caveat" (adv13), the instrument caveat shown above the words (`AdviceFile.caveat`).
 */
export type AdviceAnswer = { id: AdviceId; answer: string; title?: string; caveat?: string };

/** An entry's answer, or null when the language has no words for it. */
function entryAnswer(file: AdviceFile, id: AdviceId): AdviceAnswer | null {
  const entry = file.entries[id];
  const answer = entry?.answer;
  if (typeof answer !== "string" || answer.trim() === "") return null;
  const title = typeof entry.title === "string" && entry.title.trim() !== "" ? entry.title.trim() : undefined;
  return title ? { id, answer, title } : { id, answer };
}

/**
 * adv13: entry `id` under the instrument caveat. The triage entry never carries it (it says it already). A
 * language without the caveat's sentence gets the triage entry (or nothing), never the entry bare.
 */
function withCaveat(file: AdviceFile, id: AdviceId): AdviceAnswer | null {
  if (id === TRIAGE_ID) return triageAnswer(file);
  const caveat = typeof file.caveat === "string" ? file.caveat.trim() : "";
  if (caveat === "") return triageAnswer(file);
  const entry = entryAnswer(file, id);
  return entry ? { ...entry, caveat } : null;
}

/**
 * adv13, a symptom question under the gate "caveat": the entry the ranking puts first, under the caveat, when
 * it is one a faulty instrument can be mistaken for (`SYMPTOM_PRONE_IDS`); else the triage entry: no entry over
 * the floor or through the content gate, a set-up fault class (`SET_UP_FAULTS`, the guard the question would
 * have met under "off"), or a top entry that is not prone (a symptom never gets a bare card).
 */
function symptomAnswer(text: string, file: AdviceFile, lang: string): AdviceAnswer | null {
  const s = normalizeQuestion(text).replace(/\?/g, "").trim();
  // adv17: a symptom question that names the set-up gets the triage entry and never any other entry.
  if (SET_UP_FAULTS.some((re) => re.test(s)) || setUpNamed(s)) return triageAnswer(file);
  const index = indexFor(file, lang);
  const hit = rankAdvice(text, index)[0];
  if (!hit || !passesGate(hit) || !SYMPTOM_PRONE_IDS.includes(hit.id)) return triageAnswer(file);
  return withCaveat(file, hit.id);
}

/**
 * The entry for a typed question, or null: the switch off, a language not
 * calibrated, the words not loaded yet, a tuning or pain question, nothing
 * over the floor, or a best entry that shares no content word with the
 * question where `ADVICE_GATE_MODE` asks for one. Synchronous; reads only a file `primeAdvice` already loaded.
 */
export function adviceFor(text: string, lng: string): AdviceAnswer | null {
  if (!adviceOffered() || text.trim() === "") return null;
  const lang = adviceLang(lng);
  if (!lang) return null;
  const file = adviceLoaded(lang);
  if (!file) return null;
  const route = adviceRoute(text);
  if (route === "refuse") return null;
  // A symptom question: adv12 ("replace") gives the triage entry with no floor, no gate, no ranking; adv13
  // ("caveat") gives the prone entry the ranking puts first under the caveat, else the triage entry.
  if (route === "triage") return symptomGate() === "replace" ? triageAnswer(file) : symptomAnswer(text, file, lang);
  const index = indexFor(file, lang);
  const hit = rankAdvice(text, index)[0];
  if (!hit || !passesGate(hit)) return null;
  // adv17: an entry an everyday question can share is shown only when the question names music.
  if (MUSIC_CONTEXT_IDS.includes(hit.id) && !contextAllows(hit.id, normalizeQuestion(text).replace(/\?/g, "").trim())) return null;
  // adv12, the destination gate (part of the route: never under "off"): a top entry that a faulty instrument
  // could be mistaken for is shown bare only for a close restatement of its own how-to; otherwise, under
  // "caveat", that entry under the caveat (adv13), and under "replace" the triage entry (adv12).
  if (symptomRoute() === "triage" && symptomGate() === "replace") {
    // adv12 exactly: its prone list (with the technician's seven) and the triage entry.
    const adv12Prone = [...SYMPTOM_PRONE_IDS.filter((id) => id !== "technique.syncHands"), ...ADV12_EXTRA_PRONE_IDS];
    if (adv12Prone.includes(hit.id) && !closeRestatement(text, index, index.ids.indexOf(hit.id))) {
      return triageAnswer(file);
    }
  } else if (symptomRoute() === "triage" && SYMPTOM_PRONE_IDS.includes(hit.id)) {
    // adv13: the caveat unless the question is a close restatement or has a plain how-to form (the relay: the
    // caveat must stay rare on plain how-tos, and a complaint must not come back bare through open wording).
    const doc = index.ids.indexOf(hit.id);
    if (!bareRestatement(text, index, doc) && !plainHowTo(text, index, doc)) return withCaveat(file, hit.id);
  } else if (symptomRoute() === "triage" && instrumentComplaint(text)) {
    // Review adv13 finding 3: a complaint about the instrument's sound or one fret or string, on an entry that
    // is not prone, is never that entry bare.
    return triageAnswer(file);
  }
  return entryAnswer(file, hit.id);
}
