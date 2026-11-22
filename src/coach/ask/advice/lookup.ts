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
import { ADVICE_IDS, ADVICE_LANGS, adviceLoaded, adviceOffered, loadAdvice, type AdviceFile, type AdviceId } from "./advice";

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
  // One technique, several words.
  shake: "vibrato",
  shak: "vibrato",
  shaky: "vibrato",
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
  tension: "tense",
  nervou: "nerve",
  anxiou: "nerve",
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

/** The lookup's terms: `search.ts`'s `tokenize`, then, in English, `ADVICE_SYNONYMS`. */
export function adviceTokens(text: string, lng: string, asDocument = false, fold = ADVICE_FOLD): string[] {
  const tokens = tokenize(text, lng, asDocument);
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
};

/** One entry found: its id, its BM25 and its strength (as `SearchHit.strength`). */
export type AdviceHit = { id: AdviceId; score: number; strength: number };

export function buildAdviceIndex(
  file: AdviceFile,
  lng: string,
  askWeight = ADVICE_ASK_WEIGHT,
  answerWeight = ADVICE_ANSWER_WEIGHT,
  rank: AdviceRank = ADVICE_RANK,
  fold = ADVICE_FOLD,
): AdviceIndex {
  const ids: AdviceId[] = [];
  const docs: string[][] = [];
  const askDocs: string[][] = [];
  const askOwner: number[] = [];
  for (const id of ADVICE_IDS) {
    const text = file.entries[id];
    if (!text) continue;
    const words: string[] = [];
    const asks = text.asks.map((a) => adviceTokens(a, lng, true, fold));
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
  return { lng, ids, docs: collection(docs), askDocs: collection(askDocs), askOwner, rank, fold };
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
  for (const [doc, score] of scores) {
    const strength = said > 0 ? score / (said * (BM25_K1 + 1)) : 0;
    if (floor && !floor.some((f) => score >= f.score && strength >= f.strength)) continue;
    hits.push({ id: index.ids[doc], score, strength });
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
  "(?<!\\b[a-g] )(sharp|flat)\\b(?! (pick|wound|fingers?|hand|palm|wrist|third|fifth|five|seventh|seven|nine|ninth|\\d|and (tinny|thin|bright|dull|boring|lifeless|harsh)))";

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
  `${NO_TECHNIQUE}.*\\b(${STRONG}|everything|chords?|notes?)( \\w+){0,2} (sounds?|sound|sounding|is|are|go|goes|gets?|get|play|plays)( \\w+)? (${SHARP_FLAT}|sour\\b).*\\b(up the neck|higher up|high up|higher frets?|at the (12th|twelfth) fret)\\b`,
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
 * The kinds of question README rule 3 and the design keep out of the set, by
 * the words that name them (adv4). An entry's words can share a question's
 * vocabulary ("frets buzz" is fretting technique and set-up alike), so a
 * question naming one of these gets no entry however it scores. The data test
 * holds that no ask matches any of them.
 */
const NOT_ADVICE: readonly RegExp[] = [
  // Set-up and repair. "Set up" only of the instrument (adv6, review R3: "set up a practice routine" is advice).
  /\b(get|getting|got|have|having|had|need|needs|needed|do|does|doing|did|book) (it |my guitar |my bass |the guitar |the bass |this guitar |this bass )?(a |an )?(pro |proper |professional |new |full )?set ?up\b/,
  /\bset ?up (on )?(my|the|a|an|this|that|your) (guitar|bass|instrument|neck|electric|acoustic)\b|\b(guitar|bass|instrument|neck)s? set ?ups?\b/,
  // Review adv6 LOW 3: the one-word noun always (the advice phrasings say "set up"), "set my guitar up",
  // "needs setting up".
  /\bsetups?\b|\bset (my|the|this|that|your|a) (\w+ )?(guitar|bass|instrument|strat|tele|les paul|p bass|j bass) up\b|\b(need|needs|needed|needing) (\w+ )?setting up\b|\bsetting up (my|the|this|a) (\w+ )?(guitar|bass|instrument)\b/,
  /\b(action|string height|truss|relief|saddle|nut|intonation|luthier|refret|fret (level|dress|job)|restring|re string|(change|changing|replace|replacing) (my |the )?strings|new strings|gauges?|pickup height|jack|pots|solder\w*|wiring|crackl\w*)\b/,
  // adv7 (en-4, now a development set): a broken string is repair ("my high e string just snapped").
  /\b(strings?) (\w+ )?(just )?(snapped|broke|busted)\b|\b(snapped|broke|broken|busted) (a |my |the )?(\w+ )?strings?\b/,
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
  // adv7 (en-4, now a development set): a bare command on a part of a song ("loop the chorus").
  /^(please )?(loop|repeat|play|skip|restart|replay|start) (the |this |that |my )?(next |last |first |second )?(chorus|verse|intro|outro|bridge|solo|riff|section|part|ending)( again| please| now)?$/,
  // adv6, after en-4's one measurement (the class: "switch / change / go to <a setting>", a command):
  // "switch to eighth note subdivisions".
  /^(please )?(switch|change|go|set it|put it) (it )?(back )?(over )?to (\w+ ){0,3}(subdivisions?|eighths?|sixteenths?|triplets?|quarters?|notes|count ?in|tempo|bpm|bars?|click|metronome|beats?|meter|time signature|accent\w*|sound|voice|mode|view)\b/,
  // Theory the app works out, or a fact to look up.
  // "Notes in / of" only of a key, chord or scale (adv6, review R3: "the notes of the fretboard" is `reading.neck`'s).
  /\b(what|which) key\b|\bkey of [a-g]\b|\b(what|which) chord is (this|that|it)\b|\bchords (are )?(in|of) (the key|[a-g])\b/,
  // adv7: what scale or notes fit over a named chord or key is a fact to look up ("what fits over an E minor chord").
  /\bwhat (scales?|notes?|fits|works|goes|sounds good|should i play|do i play|to play|can i play)\b.*\bover (a |an |the )?[a-g]( sharp| flat)?( ?(major|minor|maj\w*|min\w*|m|dim|aug|sus\w*|m?\d+)( chord| key)?| chord| key|$)/,
  // Review adv6 LOW 4: a chord symbol counts ("e7", "am", "f m" for F#m, "cmaj7", "g7 chord"), and "the blues scale".
  /\bnotes (are )?(in|of) (a |an |the |this |that )?([a-g]( sharp| flat)? (major|minor|chord|scale|pentatonic|triad|blues|key|mode|dorian|mixolydian)\b|[a-g]( sharp| flat)?$|[a-g]( sharp| flat)?( ?(m|maj|min|dim|aug|sus|add)\d*|\d+)( chord| scale| arpeggio)?\b|(key|chord|chords|scale|scales|major|minor|pentatonic|triad|triads|arpeggio|mode|blues)\b)/,
];

export function notAdvice(text: string): boolean {
  const s = normalizeQuestion(text).replace(/\?/g, "").trim();
  return NOT_ADVICE.some((re) => re.test(s));
}

/** What Ask shows for an authored entry: its id and its words. */
export type AdviceAnswer = { id: AdviceId; answer: string };

/**
 * The entry for a typed question, or null: the switch off, a language not
 * calibrated, the words not loaded yet, a tuning or pain question, or nothing
 * over the floor. Synchronous; reads only a file `primeAdvice` already loaded.
 */
export function adviceFor(text: string, lng: string): AdviceAnswer | null {
  if (!adviceOffered() || text.trim() === "") return null;
  const lang = adviceLang(lng);
  if (!lang) return null;
  const file = adviceLoaded(lang);
  if (!file) return null;
  if (adviceRefuses(text)) return null;
  const hit = rankAdvice(text, indexFor(file, lang))[0];
  if (!hit) return null;
  const answer = file.entries[hit.id]?.answer;
  return typeof answer === "string" && answer.trim() !== "" ? { id: hit.id, answer } : null;
}
