/**
 * The words a language supplies for typed commands (TOOLS 2.1, the "typed
 * command" row; DESIGN 5.3, engine 1). Leg t1b2a.
 *
 * A table is plain data, one JSON file per language in `./commands/`
 * (`en.json` first; leg t1b2b adds the other fourteen beside it). The router
 * (`router.ts`) reads nothing else, so a language is added by adding a file,
 * never by changing code. The files live here and not in `src/locales/`:
 * i18next's loader globs every JSON file there as a namespace, and both
 * locale tests (`i18n.locales.test.ts`: every language carries every
 * namespace; `i18n.coverage.test.ts`: every English key has a call site)
 * would read these words as strings the app shows, which they are not.
 *
 * Every phrase is written in lower case, the way a player types it. Longer
 * phrases win over shorter ones wherever two could match ("find my edge on"
 * over "find my edge"). `validateCommandTable` is what a test runs over each
 * file: no empty list, no phrase under two verbs, no never-list phrase that
 * is also a verb, and every id one the app knows.
 */
import { NECK_POSITIONS, ROOT_NAMES, SCALE_NAMES } from "../blocks/spec";
import { SAFE_SETTING_KEYS, SETTINGS_SECTIONS } from "../tools/host";
import { GO_TO_SCREENS } from "../tools/go";
import { MAKE_CHORDS, MAKE_SHAPES, MAKE_SUBDIVISIONS } from "../tools/make";
import { NEVER_ITEMS, type NeverItem } from "../../containers/coach/neverList";

/**
 * The verbs. The first six are TOOLS 2.1's (open / go, start / play, slower,
 * faster, loop, show); the rest reach the tools those six do not.
 */
export const VERB_IDS = [
  "open",
  "start",
  "slower",
  "faster",
  "loop",
  "show",
  "follow",
  "load",
  "set",
  "focus",
  "swap",
  "findEdge",
  "testOut",
  "explain",
  "make",
] as const;
export type VerbId = (typeof VERB_IDS)[number];

export const UNIT_IDS = ["bpm", "minutes", "bar", "step", "part", "clicks"] as const;
export type UnitId = (typeof UNIT_IDS)[number];

export const NOUN_IDS = ["tempo", "path", "jam", "preset", "chord", "scale", "exercise", "goal", "session", "mix", "screen"] as const;
export type NounId = (typeof NOUN_IDS)[number];

export const CONNECTOR_IDS = ["to", "at", "of", "for"] as const;
export type ConnectorId = (typeof CONNECTOR_IDS)[number];

export const SWAP_CHOICE_IDS = ["harder", "different", "style"] as const;

type Words = readonly string[];
type WordsOf<K extends string> = Readonly<Record<K, Words>>;

export type CommandTable = {
  /** The locale code (`en`, `zh-CN`, …), as the file is named. */
  language: string;
  /**
   * Written without spaces between words (ja, zh-CN, zh-TW, ko): the router
   * then finds the verb anywhere in the text, and matches every phrase by
   * the characters it contains rather than by whole words.
   */
  noSpaces: boolean;
  /**
   * Optional (leg t1b2b). Written with spaces and the verb last (de and nl
   * infinitives, tr): when no verb leads the text, a verb that ends it is
   * taken ("pfade öffnen", "yolları aç").
   */
  verbFinal?: boolean;
  /**
   * Optional (leg t1b2b). The nth bar or Step written around its number, `#`
   * standing for it ("第#小节", "#小節目", "#번째 마디", "#단계"): for
   * languages that put the counter after the number. Only phrases that can
   * only mean "the nth" belong here, never "three bars". `units.bar` and
   * `units.step` are still read before a number ("bar 3").
   */
  ordinalPlaces?: { bar?: Words; step?: Words };
  /**
   * Optional (pol3c, pol2 item 15). What a play verb names when it names no
   * exercise ("play some music", "play something"): the whole of what follows
   * the verb, fillers off. Such a line is a near-miss, never `play_exercise`.
   */
  vagueThings?: Words;
  verbs: WordsOf<VerbId>;
  /** `go_to`'s screens. */
  screens: WordsOf<(typeof GO_TO_SCREENS)[number]>;
  /**
   * Settings' sections `open_settings` may name. The four the never-list
   * covers (devices, grading, recording) are left out on purpose: asking for
   * them is answered by "that one is yours", whose "show me" opens them.
   */
  sections: Partial<WordsOf<keyof typeof SETTINGS_SECTIONS>>;
  /** The safe settings (`set_setting`'s keys). */
  settingKeys: WordsOf<(typeof SAFE_SETTING_KEYS)[number]>;
  onOff: WordsOf<"on" | "off">;
  units: WordsOf<UnitId>;
  /** Complete click commands with a single count slot, and the locale's spoken counts. */
  clickRate?: { phrases: Words; counts: Readonly<Record<string, number>> };
  nouns: WordsOf<NounId>;
  connectors: WordsOf<ConnectorId>;
  swapChoices: WordsOf<(typeof SWAP_CHOICE_IDS)[number]>;
  /** "the first bar". */
  ordinals: Readonly<Record<string, number>>;
  /** The words after a root letter: "c sharp", "b flat". */
  roots: WordsOf<"sharp" | "flat">;
  /** Scale ids (`SCALE_NAMES`) to the words a player types for them. */
  scales: Partial<WordsOf<string>>;
  /** Neck positions (`NECK_POSITIONS`). */
  positions: Partial<WordsOf<string>>;
  /** The never-list: these words are answered "that one is yours", never with a call. */
  never: WordsOf<NeverItem>;
  /**
   * Optional (leg rules1). The off acts that, with a grades or grading word
   * and nothing else, make a line a request about them: off, stop, skip,
   * "don't want", "grade me" ("turn off grading", "grading off"). Read by the
   * grades rule's shape (a), see `gradesRule`.
   */
  neverActs?: Words;
  /**
   * Optional (leg rules1c, narrowed in rules1e). The change verbs of shape
   * (b): raise, lower, reset, set, change, "give me". Never an "improve" verb
   * ("improve my score" asks for help, in every language).
   */
  neverChange?: Words;
  /**
   * Optional (leg rules1c). "Without" and "no": `before` the word ("sin nota",
   * "без оценки"), `after` it (Turkish "puanlama olmadan", Korean "채점 없이",
   * English "grading off"), in shape (a) only.
   */
  neverWithout?: { before?: Words; after?: Words };
  /**
   * Optional (leg rules1d, shapes since rules1e). The never-list's rule for
   * grades and grading refuses a line only when, after `leads`, the whole of
   * it is (a) an off act (`neverActs`, `neverWithout`) and the word, or (b) a
   * change verb (`neverChange`) and a word not in `ambiguous`; only `fillers`
   * and `mine` between them and only `tail`, polite and filler words around.
   * A word of `ambiguous` (a note of music, sheet music, points, a level)
   * counts in (a) only, with one of `mine` beside it or nothing at all.
   */
  gradesRule?: {
    ambiguous?: Words;
    mine?: Words;
    /** Words that make an ambiguous grades word a note of music ("raise my note a half step"; `neverItem`). */
    music?: Words;
    /** Skipped before the request: a take ("esta toma"), "can you", "let me play". */
    leads?: Words;
    /** What may open a line an act after the word closes: en "turn" ("turn grading off"). */
    openers?: Words;
    /** The words a number for a grade comes with in shape (b): "to", "auf", "にして", "yap". */
    setTo?: Words;
    /** Time and take words that may come before or after the request ("today", "for this take", "anymore"). */
    tail?: Words;
    /** Elided articles and pronouns split off a word's start before matching (fr, it: "l'", "d'"). */
    elision?: Words;
    /** Phrases whose grades word names no grade (vi "điểm yếu", a weak point). */
    not?: Words;
  };
  /**
   * Optional (leg rules1d). Phrases that hold a never-list word and mean
   * something else: the word inside one names no never item (ja "クリックを消"
   * turns the click off, vi "bỏ qua" skips, tr "girişi atla" skips the intro).
   */
  neverNot?: Words;
  /** A text that starts with one of these (contains one, without spaces) is a question, not a command. */
  questions: Words;
  /** A text that contains one of these is about something, not a command ("I", "it", "later", "not"). */
  notCommand: Words;
  /** Taken off either end before anything else ("please", "now"). */
  polite: Words;
  /** Words a command may carry that mean nothing to it ("me", "the", "a bit"). */
  fillers: Words;
  /**
   * Optional (leg t2c). The words of a recipe for `make_exercise`: "a minor
   * pentatonic eighths 5th fret". Roots are `roots`, scales `scales`, a length
   * is a number and `units.bar`. Without this group a language types no recipe.
   */
  recipe?: RecipeWords;
  /**
   * Optional (leg c5a1b). `make_finisher`'s lines, each read as the whole line
   * (after the polite words, the questions, the not-a-command words and the
   * never-list, as every command): `this`, the jam on screen ("make this my
   * finisher"); `named`, a jam by name, `#` standing for the name ("make # my
   * finisher"). A table without it types no finisher.
   */
  finisher?: FinisherWords;
};

/** `make_finisher`'s lines (leg c5a1b). */
export type FinisherWords = { this?: Words; named?: Words };

/** What is wrong with a table's finisher lines (leg c5a1b). */
function finisherProblems(table: CommandTable): string[] {
  const finisher = table.finisher;
  if (finisher === undefined) return [];
  const problems: string[] = [];
  for (const group of ["this", "named"] as const) {
    const words: unknown = finisher[group];
    if (words === undefined) continue;
    if (!Array.isArray(words) || words.length === 0) {
      problems.push(`finisher.${group} is an empty list`);
      continue;
    }
    for (const word of words) {
      if (typeof word !== "string" || phraseKey(word) === "") problems.push(`finisher.${group} has an empty word`);
      else if (word !== phraseKey(word)) problems.push(`finisher.${group}: "${word}" is not written in lower case with single spaces`);
      else if (group === "named" && word.split("#").length !== 2) problems.push(`finisher.named: "${word}" does not have exactly one #`);
      else if (group === "this" && word.includes("#")) problems.push(`finisher.this: "${word}" has a #`);
    }
  }
  return problems;
}

/** `make_exercise`'s recipe words (leg t2c). Ids are `make.ts`'s closed sets. */
export type RecipeWords = {
  /** The shapes: "box", "three notes per string", "arpeggio", "on one string", "chromatic". */
  shapes?: Partial<WordsOf<(typeof MAKE_SHAPES)[number]>>;
  /** An arpeggio's chord after its root: "minor 7", "major". Read only with an arpeggio word. */
  chords?: Partial<WordsOf<(typeof MAKE_CHORDS)[number]>>;
  subdivisions?: Partial<WordsOf<(typeof MAKE_SUBDIVISIONS)[number]>>;
  /** The fret it starts at, `#` standing for the number: "fret #", "# fret", "position #". */
  fret?: Words;
  /** What may follow a number to make it an ordinal, read as the number: "st", "nd", "rd", "th" ("5th"). */
  numberSuffixes?: Words;
  /**
   * A root's letter that is also an article (English "a"; leg t2cb, review t2c
   * finding 1). It is the root only right after a word in `rootAfter` ("an a
   * minor", "in a"), or right before a name in `rootBefore` ("a minor
   * pentatonic" is A's); followed later by another root it is the article; else
   * the key was never said ("make a blues exercise": the tool asks which).
   */
  article?: { words: Words; rootAfter?: Words; rootBefore?: Words };
  /**
   * Leg t2d. A note's name this language writes otherwise than English, read
   * in a recipe only: a word to the app's root (`ROOT_NAMES`; German "h" is
   * B, "fis" F#), or null for a letter that names another note here than in
   * English (German "b" is B flat): a line holding it is not read as a recipe
   * at all, since the key it means cannot be told.
   */
  rootNames?: Readonly<Record<string, string | null>>;
  /**
   * Leg t2dc (review t2d, L1). The words that say "from" before a bar's
   * number ("ab dem 4. Takt", "od 4 taktu", "с 4 такта"): a number after one
   * is the bar to start at, not how many, so the line is not read. Only words
   * that cannot mean "for" or "of": "von 4 Takten" is a length.
   */
  barFrom?: Words;
  /**
   * Leg t2dc. A number and a unit form that can only name one bar, `#` for
   * the number ("# takcie": "w 4 takcie" is in the 4th bar; "# такте"): read
   * in a recipe only, where it leaves the line unread. Not `ordinalPlaces`,
   * which would also change what loop_bars reads.
   */
  barPlace?: Words;
};

const RECIPE_IDS: Readonly<Record<Exclude<keyof RecipeWords, "fret" | "numberSuffixes" | "article" | "rootNames" | "barFrom" | "barPlace">, readonly string[]>> = {
  shapes: MAKE_SHAPES,
  chords: MAKE_CHORDS,
  subdivisions: MAKE_SUBDIVISIONS,
};

/** What is wrong with a table's recipe words (leg t2c). */
function recipeProblems(table: CommandTable): string[] {
  const recipe = table.recipe;
  if (recipe === undefined) return [];
  const problems: string[] = [];
  const check = (where: string, words: unknown) => {
    if (!Array.isArray(words) || words.length === 0) return problems.push(`${where} is an empty list`);
    for (const word of words) {
      if (typeof word !== "string" || phraseKey(word) === "") problems.push(`${where} has an empty word`);
      else if (word !== phraseKey(word)) problems.push(`${where}: "${word}" is not written in lower case with single spaces`);
    }
  };
  for (const [group, ids] of Object.entries(RECIPE_IDS)) {
    const have = (recipe as Record<string, Record<string, unknown> | undefined>)[group];
    if (have === undefined) continue;
    const seen = new Map<string, string>();
    for (const [id, words] of Object.entries(have)) {
      if (!ids.includes(id)) problems.push(`recipe.${group}.${id} is not an id the app knows`);
      check(`recipe.${group}.${id}`, words);
      for (const word of Array.isArray(words) ? words : []) {
        const other = seen.get(phraseKey(String(word)));
        if (other && other !== id) problems.push(`recipe.${group}: "${word}" names both ${other} and ${id}`);
        seen.set(phraseKey(String(word)), id);
      }
    }
  }
  if (recipe.fret !== undefined) {
    check("recipe.fret", recipe.fret);
    for (const word of recipe.fret) {
      if (word.split("#").length !== 2) problems.push(`recipe.fret: "${word}" does not have exactly one #`);
      else if (word.replace("#", "").trim() === "") problems.push(`recipe.fret: "${word}" is only the number`);
    }
  }
  if (recipe.numberSuffixes !== undefined) check("recipe.numberSuffixes", recipe.numberSuffixes);
  if (recipe.article !== undefined) {
    check("recipe.article.words", recipe.article.words);
    for (const word of Array.isArray(recipe.article.words) ? recipe.article.words : []) {
      if (typeof word === "string" && !/^[a-g]$/.test(word)) problems.push(`recipe.article.words: "${word}" is not a root's letter`);
    }
    if (recipe.article.rootAfter !== undefined) check("recipe.article.rootAfter", recipe.article.rootAfter);
    if (recipe.article.rootBefore !== undefined) check("recipe.article.rootBefore", recipe.article.rootBefore);
  }
  if (recipe.rootNames !== undefined) {
    const names = Object.entries(recipe.rootNames);
    if (names.length === 0) problems.push("recipe.rootNames is empty");
    // A note's name that is also a word the table reads otherwise would be read twice (review t2d, L4).
    const others: Array<[string, Words | undefined]> = [
      ["fillers", table.fillers],
      ["notCommand", table.notCommand],
      ...Object.entries(table.connectors).map(([id, words]): [string, Words] => [`connectors.${id}`, words]),
      ...Object.entries(table.verbs).map(([id, words]): [string, Words | undefined] => [`verbs.${id}`, words]),
      ...Object.entries(recipe.shapes ?? {}).map(([id, words]): [string, Words | undefined] => [`recipe.shapes.${id}`, words]),
    ];
    for (const [word, root] of names) {
      if (word !== phraseKey(word) || word.includes(" ")) problems.push(`recipe.rootNames: "${word}" is not one lower-case word`);
      if (root !== null && !ROOT_NAMES.includes(root)) problems.push(`recipe.rootNames.${word}: "${String(root)}" is not a root the app knows`);
      for (const [where, words] of others) {
        if ((words ?? []).some((w) => phraseKey(w).split(" ").includes(word))) problems.push(`recipe.rootNames: "${word}" is also a word of ${where}`);
      }
    }
  }
  if (recipe.barFrom !== undefined) check("recipe.barFrom", recipe.barFrom);
  if (recipe.barPlace !== undefined) {
    check("recipe.barPlace", recipe.barPlace);
    for (const word of recipe.barPlace) if (word.split("#").length !== 2) problems.push(`recipe.barPlace: "${word}" does not have exactly one #`);
  }
  return problems;
}

function lists(table: CommandTable): Array<[string, Words]> {
  const out: Array<[string, Words]> = [];
  const groups = ["verbs", "screens", "sections", "settingKeys", "onOff", "units", "nouns", "connectors", "swapChoices", "roots", "scales", "positions", "never"] as const;
  for (const group of groups) {
    for (const [id, words] of Object.entries(table[group] as Record<string, Words | undefined>)) {
      if (words) out.push([`${group}.${id}`, words]);
    }
  }
  out.push(["questions", table.questions], ["notCommand", table.notCommand], ["polite", table.polite], ["fillers", table.fillers]);
  if (table.neverActs !== undefined) out.push(["neverActs", table.neverActs]);
  if (table.neverChange !== undefined) out.push(["neverChange", table.neverChange]);
  for (const side of ["before", "after"] as const) {
    const words = table.neverWithout?.[side];
    if (words !== undefined) out.push([`neverWithout.${side}`, words]);
  }
  for (const [id, words] of Object.entries(table.gradesRule ?? {})) if (words) out.push([`gradesRule.${id}`, words]);
  if (table.neverNot !== undefined) out.push(["neverNot", table.neverNot]);
  for (const [id, words] of Object.entries(table.ordinalPlaces ?? {})) if (words) out.push([`ordinalPlaces.${id}`, words]);
  if (table.vagueThings !== undefined) out.push(["vagueThings", table.vagueThings]);
  return out;
}

/** The words of a phrase, as the router compares them (lower case, single spaces). */
export function phraseKey(phrase: string): string {
  return phrase.normalize("NFKC").toLowerCase().replace(/\s+/g, " ").trim();
}

/**
 * What is wrong with a table, as sentences for a test's failure message.
 * Empty: the table is good.
 */
export function validateCommandTable(table: CommandTable): string[] {
  const problems: string[] = [];
  if (!table.language) problems.push("no language");
  if (typeof table.noSpaces !== "boolean") problems.push("noSpaces is not a boolean");
  if (table.verbFinal !== undefined && typeof table.verbFinal !== "boolean") problems.push("verbFinal is not a boolean");
  if (table.verbFinal === true && table.noSpaces) problems.push("verbFinal is for a language written with spaces (without them the verb is found anywhere)");
  for (const [id, words] of Object.entries(table.ordinalPlaces ?? {})) {
    if (id !== "bar" && id !== "step") problems.push(`ordinalPlaces.${id} is not bar or step`);
    for (const word of words ?? []) {
      if (typeof word === "string" && word.split("#").length !== 2) problems.push(`ordinalPlaces.${id}: "${word}" does not have exactly one #`);
      else if (typeof word === "string" && word.replace("#", "").trim() === "") problems.push(`ordinalPlaces.${id}: "${word}" is only the number`);
    }
  }

  const known: Record<string, readonly string[]> = {
    verbs: VERB_IDS,
    screens: GO_TO_SCREENS,
    sections: Object.keys(SETTINGS_SECTIONS),
    settingKeys: SAFE_SETTING_KEYS,
    onOff: ["on", "off"],
    units: UNIT_IDS,
    nouns: NOUN_IDS,
    connectors: CONNECTOR_IDS,
    swapChoices: SWAP_CHOICE_IDS,
    roots: ["sharp", "flat"],
    scales: SCALE_NAMES,
    positions: NECK_POSITIONS,
    never: NEVER_ITEMS,
  };
  const required = new Set(["verbs", "screens", "settingKeys", "onOff", "units", "nouns", "connectors", "swapChoices", "roots", "never"]);
  for (const [group, ids] of Object.entries(known)) {
    const have = (table as unknown as Record<string, Record<string, unknown> | undefined>)[group];
    if (!have || typeof have !== "object") {
      problems.push(`${group} is missing`);
      continue;
    }
    for (const id of Object.keys(have)) if (!ids.includes(id)) problems.push(`${group}.${id} is not an id the app knows`);
    if (required.has(group)) for (const id of ids) if (!(id in have)) problems.push(`${group}.${id} is missing`);
  }

  for (const [where, words] of lists(table)) {
    if (!Array.isArray(words) || words.length === 0) {
      problems.push(`${where} is an empty list`);
      continue;
    }
    for (const word of words) {
      if (typeof word !== "string" || phraseKey(word) === "") problems.push(`${where} has an empty word`);
      else if (word !== phraseKey(word)) problems.push(`${where}: "${word}" is not written in lower case with single spaces`);
    }
  }
  // An ambiguous grades word is one of the grades or grading words; anything else in the list would never be read.
  for (const word of table.gradesRule?.ambiguous ?? []) {
    if (![...(table.never.grades ?? []), ...(table.never.grading ?? [])].includes(word)) problems.push(`gradesRule.ambiguous: "${word}" is not one of never.grades or never.grading`);
  }

  // No phrase under two verbs.
  const verbOf = new Map<string, string>();
  for (const id of VERB_IDS) {
    for (const word of table.verbs[id] ?? []) {
      const key = phraseKey(word);
      const other = verbOf.get(key);
      if (other && other !== id) problems.push(`"${word}" is a word of two verbs: ${other} and ${id}`);
      verbOf.set(key, id);
    }
  }
  // No never-list phrase that is also a verb (it would be both refused and run).
  for (const [item, words] of Object.entries(table.never)) {
    for (const word of words) {
      if (verbOf.has(phraseKey(word))) problems.push(`never.${item}: "${word}" is also a verb (${verbOf.get(phraseKey(word))})`);
    }
  }
  // No phrase named by two ids inside one group: the router could not tell them apart.
  for (const group of ["screens", "sections", "settingKeys", "onOff", "units", "scales", "positions", "never", "swapChoices"] as const) {
    const seen = new Map<string, string>();
    for (const [id, words] of Object.entries(table[group] as Record<string, Words | undefined>)) {
      for (const word of words ?? []) {
        const other = seen.get(phraseKey(word));
        if (other && other !== id) problems.push(`${group}: "${word}" names both ${other} and ${id}`);
        seen.set(phraseKey(word), id);
      }
    }
  }
  for (const [word, n] of Object.entries(table.ordinals ?? {})) {
    if (!Number.isInteger(n) || n < 1) problems.push(`ordinals.${word} is not a whole number from 1`);
  }
  problems.push(...recipeProblems(table));
  problems.push(...finisherProblems(table));
  // An article read as one is passed over only as a filler: without it the whole line fails (review t2cb, LOW 5).
  const fillers = new Set((Array.isArray(table.fillers) ? table.fillers : []).map((w) => phraseKey(String(w))));
  const articleWords: unknown = table.recipe?.article?.words;
  for (const word of Array.isArray(articleWords) ? articleWords : []) {
    if (typeof word === "string" && !fillers.has(phraseKey(word))) problems.push(`recipe.article.words: "${word}" is not also in fillers`);
  }
  return problems;
}

// ---------------------------------------------------------------------------
// The tables
// ---------------------------------------------------------------------------

const FILES = import.meta.glob<CommandTable>("./commands/*.json", { eager: true, import: "default" });

/** Every table there is, by language code (the file's name). */
export const COMMAND_TABLES: Readonly<Record<string, CommandTable>> = Object.fromEntries(
  Object.entries(FILES).map(([file, table]) => [file.replace(/^.*\/([^/]+)\.json$/, "$1"), table]),
);

/**
 * The table for a language: an exact code, then its base (`pt-BR` → `pt`),
 * else null. There is no English fallback on purpose: an English command
 * table under a Spanish player would turn English words in their sentences
 * into actions they did not ask for.
 */
export function commandTableFor(language: string): CommandTable | null {
  return COMMAND_TABLES[language] ?? COMMAND_TABLES[language.split("-")[0]] ?? null;
}
