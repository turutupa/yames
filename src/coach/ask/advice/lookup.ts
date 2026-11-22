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
 * score with some strength, or a fair score with most of the question's weight
 * matched. Set on `fixtures/en.json`: the pair that lets none of the 42 near
 * misses through and keeps the most of the 76 held-out questions first
 * (`advice.lookup.test.ts`; the numbers are in `plans/coach/progress/adv2.md`).
 */
export const ADVICE_FLOOR: SearchFloor = [
  { score: 5.6, strength: 0 },
  { score: 4.5, strength: 0.345 },
];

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
 * Load the words for `lng` ahead of the first question (Ask's panel mounting),
 * so the synchronous answer chain finds them. Does nothing, and loads nothing,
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
 * matching in part, and an entry's ask count does not dilute it.
 */
export type AdviceRank = "pooled" | "bestAsk";
export const ADVICE_RANK: AdviceRank = "pooled";

export type AdviceIndex = {
  lng: string;
  ids: AdviceId[];
  docs: Collection;
  /** Every ask its own document (the "bestAsk" ranking), and the entry (an index into `ids`) each belongs to. */
  askDocs: Collection;
  askOwner: number[];
  rank: AdviceRank;
};

/** One entry found: its id, its BM25 and its strength (as `SearchHit.strength`). */
export type AdviceHit = { id: AdviceId; score: number; strength: number };

export function buildAdviceIndex(
  file: AdviceFile,
  lng: string,
  askWeight = ADVICE_ASK_WEIGHT,
  answerWeight = ADVICE_ANSWER_WEIGHT,
  rank: AdviceRank = ADVICE_RANK,
): AdviceIndex {
  const ids: AdviceId[] = [];
  const docs: string[][] = [];
  const askDocs: string[][] = [];
  const askOwner: number[] = [];
  for (const id of ADVICE_IDS) {
    const text = file.entries[id];
    if (!text) continue;
    const words: string[] = [];
    const asks = text.asks.map((a) => tokenize(a, lng, true));
    for (let i = 0; i < askWeight; i++) for (const a of asks) words.push(...a);
    const answer = tokenize(text.answer, lng, true);
    for (let i = 0; i < answerWeight; i++) words.push(...answer);
    for (const a of asks) {
      askDocs.push(a);
      askOwner.push(ids.length);
    }
    ids.push(id);
    docs.push(words);
  }
  return { lng, ids, docs: collection(docs), askDocs: collection(askDocs), askOwner, rank };
}

const CACHE = new WeakMap<AdviceFile, AdviceIndex>();

function indexFor(file: AdviceFile, lng: string): AdviceIndex {
  let index = CACHE.get(file);
  if (!index) CACHE.set(file, (index = buildAdviceIndex(file, lng)));
  return index;
}

/** The entries nearest `query`, best first; with `floor` null, every entry that shares a word (the calibration run). */
export function rankAdvice(query: string, index: AdviceIndex, floor: SearchFloor | null = ADVICE_FLOOR): AdviceHit[] {
  const terms = [...new Set(tokenize(query, index.lng))];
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

/** The questions no entry may answer whatever it scores: tuning (the owner's rule) and pain (a fixed sentence). */
export function adviceRefuses(text: string): boolean {
  return asksAboutTuning(text) || asksAboutPain(text);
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
