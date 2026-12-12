/**
 * The Path/Step pointer (leg w3-askoff, model off): a typed question matched
 * to the Path or Step that teaches its topic, named with the Step's (or the
 * Path's) own goal quoted as written, so Ask can say "Closest match in your
 * Paths:" and offer to open it. Only existing content: the localized Paths
 * (`loadAllPacks(lng)`, `host.paths()`), nothing written here.
 *
 * Search (`search.ts`) quotes a passage of the player's own Paths and runs
 * first; this runs after it, over every Path, and names a place rather than
 * quoting teaching text. It reuses search's `fold` / `tokenize` / `stem`
 * (fifteen languages, character bigrams for ja / zh / ko).
 *
 * The units are the Paths and their Steps. A Path is its title and its goal;
 * a Step is its title, its Exercises' titles, and its goal, why, payoff and
 * Exercises' purposes. A query word scores its idf times where it lands: a
 * Path's or Step's own title far above an Exercise's title, which is above
 * the teaching text. A Step also scores, at a lower weight, the words of its
 * Path's title ("chords in the key of G": Chords in a Key, Step 10, The key
 * of G, in full).
 *
 * The floor (DECISIONS.md "Pointer answer"): at least one content word that
 * hits a Path or Step title, or two or more that hit the teaching text;
 * otherwise none. Generic guitar words ("guitar", "play", "chord", "string",
 * "fast"...; English, decided from the titles: see `GENERIC_EN`) count only
 * beside a word that is not generic. Stopwords and question words never count.
 *
 * Path or Step: a Step whose title adds nothing to what its Path's title
 * already matched is the Path ("what is a triad": the Triads Path, not Step
 * 18 "The chords you know are triads"). A Path pointer names the Step that
 * introduces the topic: its first Step whose own words carry the matched word
 * (Triads, Step 1: One, three, five), quoting that Step's goal.
 *
 * English only: a small table of player words that are not teaching content
 * (`SYNONYMS_EN`: "barre" / "bar chord", "penta", "palm muting", "offbeat"...),
 * note names ("key of G", "a G chord": `notesOfQuery` / `notesOfText`), more
 * stopwords and question words, and a light `e` stem on top of search's. The
 * other fourteen languages rely on the translated titles and search's
 * stopwords and stems alone.
 *
 * Pure: no React, no store, no i18n. The index is built the first time a
 * language is asked for and kept per packs array (`pointerIndexFor`).
 */
import type { PathDoc } from "../../paths/format";
import { idfOf, tokenize } from "./search";

// ---------------------------------------------------------------------------
// Types
// ---------------------------------------------------------------------------

export type Pointer = {
  /** `step`: a Step's title matched; `path`: the Path's title matched (`step` is then the Step that introduces it), or only its goal. */
  kind: "path" | "step";
  pathId: string;
  pathTitle: string;
  /** The Step's number in its Path (from 1). */
  step?: number;
  stepTitle?: string;
  /** The Step's goal (or, with no Step, the Path's), byte for byte as the pack says it. */
  quote: string;
  score: number;
};

/** How many pointers at most: the first is the card, the rest "Also". */
export const POINTER_LIMIT = 3;
/** An "Also" must score at least this share of the first (DECISIONS.md). */
export const ALSO_SHARE = 0.6;

/** Weights of where a query word lands. */
const W_PATH_TITLE = 3.3;
const W_STEP_TITLE = 3;
/** A Step's Path's title, for the Step. */
const W_CONTEXT = 1.2;
const W_EXERCISE_TITLE = 1;
const W_TEXT = 0.4;
/** The share of a question's content weight a unit must hold. */
const MIN_COVERAGE = 0.5;
/** Below this a match is a stray word or two in the teaching text ("kannst du mich hören"). */
const MIN_SCORE = 4;
/** A generic word ("chord", "string") counts this share of a content word. */
const GENERIC_SHARE = 0.5;

// ---------------------------------------------------------------------------
// English words
// ---------------------------------------------------------------------------

/**
 * Words that ask, not name (beside search's stopwords). "How long" and "how
 * much" are question words, not "Long lines".
 */
const QUESTION_EN = new Set(
  (
    "a i im ive id we us our they them this that these those there here its it's what whats which who whom whose " +
    "about any some anything something tell show teach explain mean means meant please thanks thank hi hello hey " +
    "get got make made want need know like way ways good better best really very just still also so ok okay yes no not " +
    "will would shall may might must have has had having was were am been being did done doing go going gone " +
    "tip tips help idea ideas advice work works working use using thing things lot lots bit little much many more most " +
    "long often say says said try trying should could can cant dont doesnt isnt wont im ill youre without into onto from up down " +
    "at by on off as than then too again ever even all every each other another only"
  ).split(" "),
);

/**
 * Generic guitar and practice words, English: in many titles or about the
 * player's playing rather than a topic. They score, but never on their own
 * pass the floor ("is my timing ok", "why is 90 slow", "play the chord").
 * From the titles' word counts (2026-12-11: "string(s)" 42 of 281 titles,
 * "chord(s)" 38, "note(s)" 19, "one" 21), plus the app's own words.
 */
const GENERIC_EN_WORDS =
  "guitar guitars play playing played player chord chords string strings note notes song songs music " +
  "practice practise practicing learn learning lesson lessons exercise exercises step steps path paths course " +
  "fast faster fastest slow slower slowest speed tempo bpm time timing take takes grade graded grading pass passed fail failed " +
  "record recording score clean mark today one first second hand hands finger fingers sound sounds right wrong correct ok " +
  "hard easy new old start started open close yesterday tomorrow week day minute minutes " +
  // The app and the player's state, not a topic: "go home", "turn off grading", "set a reminder", "my hand is tired".
  "next set turn change changing app home free click loud quiet volume tired hurt pain sore review reminder theme " +
  // Tuning is the help's tuning line ("Tunes on one string" is a tune); a loop and its bars are the Session's.
  "tune tunes tuning tuner loop looping bar bars";

/**
 * Player words to the words the Paths use (English). A phrase on the left is
 * replaced by the words on the right before the question is cut into terms.
 * Only words that are not teaching content of their own: a player's name for
 * something a Path teaches under another.
 */
const SYNONYMS_EN: ReadonlyArray<[RegExp, string]> = [
  [/\bbar(re)? chords?\b/g, "barre chord"],
  [/\bbarr?e\b/g, "barre"],
  [/\bpentas?\b/g, "pentatonic"],
  [/\bpalm[- ]?mut(e|es|ed|ing)\b/g, "palm mute"],
  [/\bfinger[- ]?(style|picking|picked|pick)\b/g, "fingerpicking"],
  [/\b(fifth|5th|5) chords?\b/g, "power chord"],
  [/\bpower ?chords?\b/g, "power chord"],
  [/\bhammer[- ]?ons?\b/g, "hammer"],
  [/\bpull[- ]?offs?\b/g, "pull"],
  [/\b(off[- ]?beats?|off the beats?|upbeats?|up beats?)\b/g, "between the beats"],
  [/\barps?\b/g, "arpeggio"],
  [/\bstrumming\b/g, "strum"],
  [/\b(fast(er|est)?|quicker)\b/g, "speed"],
  [/\b(1 4 5|i iv v|1 iv v)\b/g, "one four five"],
];

/** An order about the thing on screen: "skip this", "loop it", "play that again". */
const THIS_ORDER_EN = /^(please )?(skip|loop|play|start|stop|open|show|repeat|do|redo|restart|replay|slow|speed) (this|it|that)\b/;

/** "A G chord" is G major to a player: the note's letter, then "major". Read on the text as typed (the article "a" is not a chord). */
const BARE_CHORD_EN = /(^|[^'\w])([b-gB-G]|A)(#|b)? chords?\b/g;

/**
 * Note names, English. In a question: "key of G", "G chord", "E minor", "A7",
 * "Bb major" and a capital A–G standing alone. A lower-case "a" is the article
 * unless "key of a"; "e" / "d" right after an apostrophe are contractions.
 */
const NOTE_CTX = "(major|minor|maj|min|m|7|maj7|m7|chord|chords|string|strings|scale|blues|shape|sharp|flat|form)";

export function notesOfQuery(raw: string): string[] {
  const out = new Set<string>();
  const add = (letter: string, mark: string | undefined) => out.add(noteTerm(letter, mark));
  const text = raw.normalize("NFKC").replace(/[‘’ʼ]/g, "'").replace(/♯/g, "#").replace(/♭/g, "b");
  for (const m of text.matchAll(/\bkeys? of ([a-gA-G])(#|b(?![a-z])| sharp| flat)?(?![a-zA-Z])/g)) add(m[1], m[2]);
  for (const m of text.matchAll(new RegExp(`(^|[^'\\w])([a-gA-G])(#|b)?(?:\\s+${NOTE_CTX}|${"(m|7|maj7|m7)"})(?![a-zA-Z])`, "g"))) {
    if (m[2] === "a") continue;
    add(m[2], m[3]);
  }
  for (const m of text.matchAll(/(^|[^'\w])([B-G])(#|b)?(?![\w'])/g)) add(m[2], m[3]);
  // A capital A not at the start: "in A", "A and E".
  for (const m of text.matchAll(/(?<=\S\s+)(A)(#|b)?(?![\w'])/g)) add(m[1], m[2]);
  return [...out];
}

/** Note names in the Paths' own English text: a capital A–G as a word, "A" only where it is not the article. */
export function notesOfText(text: string): string[] {
  const out = new Set<string>();
  const t = text.replace(/♯/g, "#").replace(/♭/g, "b");
  for (const m of t.matchAll(/(^|[^\w'])([A-G])(#|b)?(m7|maj7|m|7|9|6|5)?(?=$|[^\w'])(\s+\S+)?/g)) {
    const letter = m[2];
    const next = (m[5] ?? "").trim().toLowerCase().replace(/[^a-z0-9]/g, "");
    // "A tune over the open E": the article. A note: "A minor", "A and E", "A,", "A7", "in A".
    if (letter === "A" && !m[3] && !m[4] && next !== "" && !/^(major|minor|and|or|string|strings|blues|form|shape|in|to|over|is|at|the)$/.test(next)) {
      const before = t.slice(0, m.index ?? 0).trimEnd().toLowerCase();
      if (!/\b(in|of|on|over|from|to|and|key|than|like)$/.test(before)) continue;
    }
    out.add(noteTerm(letter, m[3]));
  }
  return [...out];
}

function noteTerm(letter: string, mark: string | undefined): string {
  const m = (mark ?? "").trim().toLowerCase();
  const acc = m === "#" || m === "sharp" ? "#" : m === "b" || m === "flat" ? "b" : "";
  return `♪${letter.toLowerCase()}${acc}`;
}

function enStem(t: string): string {
  // Search's stem leaves "change" / "changing" → "change" / "chang", "mute" / "muting" → "mute" / "mut".
  return t.length > 3 && t.endsWith("e") && /^[a-z]+$/.test(t) ? t.slice(0, -1) : t;
}

const GENERIC_EN = new Set(GENERIC_EN_WORDS.split(" ").flatMap((w) => tokenize(w, "en", true).map(enStem)));
const QUESTION_TERMS_EN = new Set([...QUESTION_EN].flatMap((w) => tokenize(w, "en").map(enStem)));

/** The terms of a document's text in `lng`. */
function docTerms(text: string, lng: string, notes = false): string[] {
  if (typeof text !== "string" || text.trim() === "") return [];
  const terms = tokenize(text, lng, true);
  if (lng !== "en") return terms;
  // Note names only where they name the topic (titles, goals): the teaching text is full of them.
  return notes ? [...terms.map(enStem), ...notesOfText(text)] : terms.map(enStem);
}

/** What a question asks about: its content terms, and which are generic. */
export function queryTerms(text: string, lng: string): { terms: string[]; generic: Set<string> } {
  if (lng !== "en") {
    const terms = [...new Set(tokenize(text, lng))];
    return { terms, generic: new Set() };
  }
  // An order about the thing on screen ("skip this", "loop it") names no topic.
  if (lng === "en" && THIS_ORDER_EN.test(text.trim().toLowerCase())) return { terms: [], generic: new Set() };
  const notes = notesOfQuery(text);
  // The barre chord a player means is F, the first one (First Chords, "the way to F"; the Paths teach no other by name).
  if (/\b(barr?e|bar) chords?\b|\bbarre\b/i.test(text)) notes.push(noteTerm("F", undefined));
  let s = text.normalize("NFKC").replace(/[‘’ʼ]/g, "'").replace(BARE_CHORD_EN, "$1$2$3 major chord").toLowerCase();
  // "how long", "how much", "how often", "how many": the question, not "Long lines".
  s = s.replace(/\bhow (long|much|many|often|far|fast|slow|hard)\b/g, " ");
  for (const [re, to] of SYNONYMS_EN) s = s.replace(re, ` ${to} `);
  // Note letters are read above; as words they would be dropped as one letter anyway.
  const words = tokenize(s, "en").map(enStem).filter((t) => !QUESTION_TERMS_EN.has(t));
  const terms = [...new Set([...words, ...notes])];
  // A number is a tempo, a bar or a count, never a topic: "is 60 bpm too slow".
  return { terms, generic: new Set(terms.filter((t) => GENERIC_EN.has(t) || /^\d+$/.test(t))) };
}

// ---------------------------------------------------------------------------
// The index
// ---------------------------------------------------------------------------

type Unit = {
  path: PathDoc;
  /** Index into `path.steps`; -1 for the Path itself. */
  stepAt: number;
  title: Set<string>;
  /** The Step's Path's title (empty for a Path). */
  context: Set<string>;
  exercises: Set<string>;
  text: Set<string>;
  /** Content terms in the title, for how much of the title a question covers. */
  titleSize: number;
};

export type PointerIndex = {
  lng: string;
  units: Unit[];
  /** term → how many units hold it anywhere. */
  df: Map<string, number>;
  /** term → how many units hold it in a title (their own, an Exercise's): the idf of a title hit. */
  titleDf: Map<string, number>;
  paths: readonly PathDoc[];
};

function unitsOf(paths: readonly PathDoc[], lng: string): Unit[] {
  const units: Unit[] = [];
  for (const path of paths) {
    const pathTitle = new Set(docTerms(path.title, lng, true));
    units.push({
      path,
      stepAt: -1,
      title: pathTitle,
      context: new Set(),
      exercises: new Set(),
      text: new Set(docTerms(path.goal, lng, true)),
      titleSize: pathTitle.size,
    });
    path.steps.forEach((step, stepAt) => {
      const title = new Set(docTerms(step.title, lng, true));
      const exercises = new Set(step.exercises.flatMap((ex) => docTerms(ex.title, lng, true)));
      const text = new Set([
        ...docTerms(step.goal, lng, true),
        ...docTerms(step.why, lng),
        ...docTerms(step.payoff, lng),
        ...step.exercises.flatMap((ex) => docTerms(ex.purpose, lng)),
      ]);
      units.push({ path, stepAt, title, context: pathTitle, exercises, text, titleSize: title.size });
    });
  }
  return units;
}

export function buildPointerIndex(paths: readonly PathDoc[], lng: string): PointerIndex {
  const units = unitsOf(paths, lng);
  const df = new Map<string, number>();
  const titleDf = new Map<string, number>();
  for (const u of units) {
    for (const t of new Set([...u.title, ...u.exercises, ...u.text])) df.set(t, (df.get(t) ?? 0) + 1);
    for (const t of new Set([...u.title, ...u.exercises])) titleDf.set(t, (titleDf.get(t) ?? 0) + 1);
  }
  return { lng, units, df, titleDf, paths };
}

const CACHE = new WeakMap<readonly PathDoc[], Map<string, PointerIndex>>();

/** The index for these packs in this language: built the first time it is asked for, kept while the array lives. */
export function pointerIndexFor(paths: readonly PathDoc[], lng: string): PointerIndex {
  let byLng = CACHE.get(paths);
  if (!byLng) CACHE.set(paths, (byLng = new Map()));
  let index = byLng.get(lng);
  if (!index) byLng.set(lng, (index = buildPointerIndex(paths, lng)));
  return index;
}

// ---------------------------------------------------------------------------
// Matching
// ---------------------------------------------------------------------------

type Scored = { unit: Unit; score: number; titleHits: Set<string> };

function scoreUnit(index: PointerIndex, unit: Unit, terms: readonly string[], generic: ReadonlySet<string>): Scored | null {
  const n = index.units.length;
  let score = 0;
  const titleHits = new Set<string>();
  const textHits = new Set<string>();
  for (const t of terms) {
    const idf = idfOf(n, index.df.get(t) ?? 0);
    const titleIdf = idfOf(n, index.titleDf.get(t) ?? 0) * (generic.has(t) ? GENERIC_SHARE : 1);
    const isPath = unit.stepAt < 0;
    if (unit.title.has(t)) {
      score += titleIdf * (isPath ? W_PATH_TITLE : W_STEP_TITLE);
      titleHits.add(t);
      continue;
    }
    let w = 0;
    if (unit.context.has(t)) w = titleIdf * W_CONTEXT;
    else if (unit.exercises.has(t)) w = titleIdf * W_EXERCISE_TITLE;
    else if (unit.text.has(t)) w = idf * W_TEXT * (generic.has(t) ? GENERIC_SHARE : 1);
    if (w > 0) {
      score += w;
      textHits.add(t);
    }
  }
  if (score <= 0) return null;
  const strong = (hits: Set<string>) => [...hits].some((t) => !generic.has(t));
  // The floor: a content word on a title (a Step's Path's title counts as its title), or two in its text.
  const titled = new Set([...titleHits, ...[...textHits].filter((t) => unit.context.has(t))]);
  const passes = (titled.size >= 1 && strong(titled)) || (textHits.size + titleHits.size >= 2 && strong(new Set([...textHits, ...titleHits])) && textHits.size >= 2);
  if (!passes) return null;
  // The question must be mostly about what matched: half its weight (content words, by idf; a word no Path
  // has counts in full). "Meine Finger tun weh" matches "ein Finger wandert" on one word of three.
  let said = 0;
  let matched = 0;
  for (const t of terms) {
    if (generic.has(t)) continue;
    const idf = idfOf(n, index.df.get(t) ?? 0);
    said += idf;
    if (titleHits.has(t) || textHits.has(t)) matched += idf;
  }
  if (said > 0 && matched / said < MIN_COVERAGE) return null;
  if (score < MIN_SCORE) return null;
  // How much of the title the question covers: "Between the beats" over "Strums between the beats".
  if (titleHits.size > 0 && unit.titleSize > 0) score *= 1 + 0.25 * Math.min(1, titleHits.size / unit.titleSize);
  return { unit, score, titleHits };
}

/** The Step that introduces a Path's matched words: the first whose own words hold one, else the first. */
function introducingStep(unit: Unit, hits: ReadonlySet<string>, index: PointerIndex): number {
  const steps = index.units.filter((u) => u.path === unit.path && u.stepAt >= 0);
  const first = steps.find((s) => [...hits].some((t) => s.title.has(t) || s.text.has(t)));
  return (first ?? steps[0])?.stepAt ?? -1;
}

function toPointer(s: Scored, index: PointerIndex): Pointer {
  const { unit } = s;
  const path = unit.path;
  if (unit.stepAt >= 0) {
    const step = path.steps[unit.stepAt];
    return { kind: "step", pathId: path.id, pathTitle: path.title, step: step.order, stepTitle: step.title, quote: step.goal, score: s.score };
  }
  if (s.titleHits.size > 0) {
    const at = introducingStep(unit, s.titleHits, index);
    const step = at >= 0 ? path.steps[at] : undefined;
    if (step) return { kind: "path", pathId: path.id, pathTitle: path.title, step: step.order, stepTitle: step.title, quote: step.goal, score: s.score };
  }
  return { kind: "path", pathId: path.id, pathTitle: path.title, quote: path.goal, score: s.score };
}

export type PointerOptions = {
  /** Defaults to `POINTER_LIMIT`. */
  limit?: number;
};

/**
 * Up to three pointers for `text` over every Path in `paths` (already in
 * `lng`), best first: the first is the card, the rest "Also" (each over the
 * floor and at least `ALSO_SHARE` of the first; one per Path, so never a Step
 * with its own Path). Empty: none.
 */
export function matchPointers(text: string, paths: readonly PathDoc[] | null | undefined, lng: string, opts: PointerOptions = {}): Pointer[] {
  if (!paths || paths.length === 0 || typeof text !== "string" || text.trim() === "") return [];
  const index = pointerIndexFor(paths, lng);
  const { terms, generic } = queryTerms(text, lng);
  if (terms.length === 0) return [];
  const scored: Scored[] = [];
  for (const unit of index.units) {
    const s = scoreUnit(index, unit, terms, generic);
    if (s) scored.push(s);
  }
  // A Step whose title adds nothing to what its Path's title matched is the Path.
  const pathHits = new Map<string, Set<string>>();
  for (const s of scored) if (s.unit.stepAt < 0) pathHits.set(s.unit.path.id, s.titleHits);
  const kept = scored.filter((s) => {
    if (s.unit.stepAt < 0) return true;
    const ofPath = pathHits.get(s.unit.path.id);
    if (!ofPath || ofPath.size === 0) return true;
    return [...s.titleHits].some((t) => !ofPath.has(t));
  });
  // Ties: the earlier Step (a Path, at -1, before its Steps); the sort is stable, so then Paths order.
  kept.sort((a, b) => b.score - a.score || a.unit.stepAt - b.unit.stepAt);
  const out: Pointer[] = [];
  const seenPaths = new Set<string>();
  const limit = opts.limit ?? POINTER_LIMIT;
  for (const s of kept) {
    if (out.length >= limit) break;
    if (seenPaths.has(s.unit.path.id)) continue;
    if (out.length > 0 && s.score < out[0].score * ALSO_SHARE) break;
    seenPaths.add(s.unit.path.id);
    out.push(toPointer(s, index));
  }
  return out;
}

/** The first pointer, or null. */
export function matchPointer(text: string, paths: readonly PathDoc[] | null | undefined, lng: string): Pointer | null {
  return matchPointers(text, paths, lng, { limit: 1 })[0] ?? null;
}

/**
 * The fallback's `{{topic}}` (DECISIONS.md "Fallback"): the first Path title,
 * in Paths order, of a Path the player does not follow, that the matcher
 * matches to itself (its own title typed alone returns that Path first).
 * Null when none does.
 */
export function topicExample(paths: readonly PathDoc[] | null | undefined, followedIds: Iterable<string>, lng: string): string | null {
  if (!paths) return null;
  const followed = new Set(followedIds);
  for (const path of paths) {
    if (followed.has(path.id)) continue;
    if (matchPointer(path.title, paths, lng)?.pathId === path.id) return path.title;
  }
  return null;
}
