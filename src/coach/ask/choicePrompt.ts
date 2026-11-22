/**
 * The prompt for a choice (DESIGN 5.3 engine 4a, 5.5 budgets; leg c3b1a).
 *
 * Two parts, as `coach::ask` takes them:
 *
 * - `choicePrefix(catalogue, cards)`: the static head, the tools and cards
 *   with a line each and the answer's format. **Byte-identical turn to turn**
 *   (nothing in it changes with the time, the screen or a counter), because
 *   the worker keeps it decoded (c3a's prefix cache). At most
 *   `CHOICE_PREFIX_TOKENS` by `estimateTokens`.
 * - `choiceContext(facts)`: where the player is, as plain lines. At most
 *   `CHOICE_CONTEXT_TOKENS` (Rust refuses a context over 450).
 *
 * Rust puts its own `ASK_SYSTEM_PROMPT` before the prefix; the question goes
 * as the player typed it.
 */
import { estimateTokens } from "../context";
import { SAFE_SETTING_KEYS, type SafeSettingKey } from "../tools/host";
import type { PathDoc } from "../../paths/format";
import { exerciseHits, MAX_CHOICES, normalizedTitleMatch, normalizeWords, stepHits, titleMatch, UNSPACED, type ExerciseHit, type StepHit } from "../tools/resolve";
import type { ArgField, ToolCatalogue, ToolSpec } from "../tools/types";
import type { CommandTable } from "./commandTable";
import type { EvalCard } from "./evalCards";
import { ONE_OF } from "./grammar";

/**
 * DESIGN 5.5's 900 for the system text and the intent list, raised to 1100 by
 * leg c3bp: every enum value listed and the values per setting cost about 210
 * estimated tokens, and an example in their place is what the models answered
 * with. The prefix is decoded once and kept (c3a's prefix cache), so a turn
 * pays none of it; the budget still sums under half of the 4,096 window
 * (1100 + 450 + 150 + 48).
 *
 * Leg c3int: the fact cards' section on top, gated on its own at
 * `CHOICE_CARDS_TOKENS` (the seven cards take ~250), so the whole prefix is
 * at most 1400. Worst case of a turn, by `estimateTokens`: ~100 of Rust's
 * system text and ChatML, 1400 prefix, 450 context, ~150 question, 96 answer
 * (a prose one; a choice is 48): ~2,200 of the 4,096 window.
 *
 * Leg c3c: 1150. The "advice" answer's line costs ~22 (the tools and format
 * measured 1125 with it), and the room left is about one more tool's line.
 * The cards' share is unchanged.
 *
 * Leg c5a1b asked for 1120 for the last tool (`make_finisher(jam?): End
 * today's Session on a jam`, 17); with c3c's line both fit in 1150 (legs
 * c3d2bd and ho3 each took 1150 when the two met). The prefix is decoded
 * once and kept, so a turn pays none of it.
 */
export const CHOICE_TOOLS_TOKENS = 1150;
/**
 * The "Cards:" section of the prefix (leg c3int). The seven cards take 245;
 * a one-line card costs ~18, so about three more fit. Past that, every card
 * goes by its id and its hand-written `short` (at most six words).
 *
 * Leg c3d2bd (B12): 320. The 21 cards' short lines had filled the 300, and
 * `suggest_path` read "a Path"; it now reads "which Path to try next". The
 * small router is trained on exactly this text, so a change here is a
 * re-render of its training data.
 */
export const CHOICE_CARDS_TOKENS = 320;
export const CHOICE_PREFIX_TOKENS = CHOICE_TOOLS_TOKENS + CHOICE_CARDS_TOKENS;
/** DESIGN 5.5, and `coach::ASK_CONTEXT_MAX_TOKENS`. */
export const CHOICE_CONTEXT_TOKENS = 450;

/**
 * An enum this short is listed where its argument is; a longer one is listed
 * once, under its own NAME after the tools, and the argument says `=NAME`
 * (leg c3bp: an enum shown by two examples and "…" was answered with the
 * examples, `naturalMinor` for a minor pentatonic). Every value, never some.
 */
const LIST_ENUM_UP_TO = 13;

/**
 * What `set_setting` takes for each key, as the player may say it (leg c3bp:
 * the models answered `language: japanese`). The runner matches the words
 * against what the control offers now (`safeSettingOptions`): these are the
 * values every build offers, by the id the runner reads. The grammar keeps
 * `value` free text, because the runner also takes a theme's or a
 * language's name ("Deutsch") and a partial one.
 */
export const SETTING_VALUES: Readonly<Record<SafeSettingKey, readonly string[]>> = {
  theme: ["mono", "obsidian", "velvet", "neon", "aurora", "ash", "ember", "ivory", "arctic", "sand", "lavender", "prism", "manuscript"],
  language: ["en", "es", "de", "fr", "it", "pt-BR", "nl", "pl", "tr", "ru", "vi", "ja", "ko", "zh-CN", "zh-TW"],
  practiceView: ["neck", "runway", "tab"],
  bandVolume: ["0..150", "auto"],
  countIn: ["on", "off"],
  coachVoice: ["on", "off"],
  coachSuggestions: ["on", "off"],
};

/** A long enum's NAME: its argument's, in capitals. */
const listName = (f: ArgField) => f.name.toUpperCase();

/**
 * One argument, as short as it can be read: `name` (the player's words),
 * `name#` (a number), `name=a|b` (a closed set, every value), `name=NAME` (a
 * long one, listed once below the tools). `?` marks an optional one.
 */
function argText(f: ArgField): string {
  const name = `${f.name}${f.optional ? "?" : ""}`;
  switch (f.type.kind) {
    case "enum":
      return f.type.values.length <= LIST_ENUM_UP_TO ? `${name}=${f.type.values.join("|")}` : `${name}=${listName(f)}`;
    case "integer":
      return `${name}#`;
    case "query":
    case "appId":
      return name;
    case "chordName":
      // Too many to list (every root by every suffix), and an example is what gets answered: the form only.
      return `${name}=ROOT+suffix`;
  }
}

/**
 * An undo's guard (`at` on set_tempo, set_setting, click_subdivision): the
 * app's own undo writes it, never the player. Not shown to the model (leg
 * c3bp, revision 2: shown, it was filled with the number the player asked
 * for, `{"direction":"faster","at":110}` for "up to 110"). The grammar keeps
 * it, as the runner takes it.
 */
export const isUndoGuard = (f: ArgField) => f.optional === true && f.note.includes("undo's guard");

/** A tool's arguments; a ONE_OF group as `a or b` (the grammar takes exactly one of them). */
function argsText(tool: ToolSpec): string {
  const groups = ONE_OF[tool.name] ?? [];
  const out: string[] = [];
  const done = new Set<string>();
  for (const f of tool.args) {
    if (done.has(f.name) || isUndoGuard(f)) continue;
    const group = groups.find((g) => g.includes(f.name));
    if (!group) {
      out.push(argText(f));
      continue;
    }
    const members = tool.args.filter((x) => group.includes(x.name));
    for (const m of members) done.add(m.name);
    out.push(members.map((m) => argText({ name: m.name, type: m.type, note: m.note })).join(" or "));
  }
  return out.join(", ");
}

/** A tool's note, to its first full stop or colon: the line the model reads. */
function shortNote(note: string): string {
  const cut = note.search(/[.:;(]/);
  return (cut > 0 ? note.slice(0, cut) : note).trim();
}

/**
 * The static head. A pure function of the catalogue and the cards.
 *
 * `notes: false` is the eval's "plain prompt" arm (leg c3b2m, TOOLS 3.5 way
 * (b)): each tool and card by its name and arguments only, without its line.
 * The app always sends the default.
 */
export function choicePrefix(
  catalogue: ToolCatalogue,
  cards: readonly EvalCard[],
  opts: { notes?: boolean; settingValues?: Readonly<Record<SafeSettingKey, readonly string[]>> } = {},
): string {
  const notes = opts.notes !== false;
  const settingValues = opts.settingValues ?? SETTING_VALUES;
  const lines: string[] = [
    "Reply with one JSON object for the player's message:",
    '{"tool":NAME,"args":{...}} to do one tool below (names in the player\'s words, numbers as digits; an optional arg? only if the player said it)',
    ...(cards.length > 0 ? ['{"card":ID,"args":{...}} when a card below answers it'] : []),
    '{"answer":"which"} if it could mean two different things, as when a "these words name" line lists two or more',
    '{"answer":"yours"} for recording, deleting, grading, grades, microphone, devices, the model, unfollowing: the player\'s own',
    '{"answer":"advice"} for a general technique or practice question no card or tool answers',
    '{"answer":"none"} for anything else, and for a tool that is not in "Tools here"',
    "",
    "Tools:",
  ];
  const lists = new Map<string, readonly string[]>();
  for (const tool of catalogue.tools) {
    if (tool.audience !== "player") continue;
    for (const f of tool.args) {
      if (f.type.kind !== "enum" || f.type.values.length <= LIST_ENUM_UP_TO) continue;
      const known = lists.get(listName(f));
      if (known && known.join("|") !== f.type.values.join("|")) throw new Error(`choicePrefix: two lists named ${listName(f)}`);
      lists.set(listName(f), f.type.values);
    }
    // set_setting: the keys with the values each takes, rather than the keys alone.
    const keyed = tool.name === "set_setting" && tool.args.some((f) => f.name === "key" && f.type.kind === "enum");
    const args = keyed
      ? tool.args
          .filter((f) => !isUndoGuard(f))
          .map((f) => `${f.name}${f.optional ? "?" : ""}`)
          .join(", ")
      : argsText(tool);
    const signature = `${tool.name}(${args})`;
    lines.push(notes ? `${signature}: ${shortNote(tool.note)}` : signature);
    if (keyed) lines.push(`  key=value: ${SAFE_SETTING_KEYS.map((k) => `${k}=${settingValues[k].join("|")}`).join("; ")}`);
  }
  for (const [name, values] of lists) lines.push(`${name}=${values.join("|")}`);
  if (cards.length > 0) {
    lines.push("", "Cards:");
    lines.push(...cardLines(cards, notes));
  }
  return lines.join("\n");
}

/**
 * The cards' lines within `CHOICE_CARDS_TOKENS`, as the budget's note says:
 * each with its note to the first stop while they fit, else EVERY card with
 * its hand-written `short` (leg c2b2ac: twenty cards did not fit whole, and
 * three words cut from the note gave "Why this part" and "The scales the";
 * the seven Take cards and the thirteen others read alike). A card with no
 * `short` (a test's made-up one) keeps the first three words of its note.
 */
function cardLines(cards: readonly EvalCard[], notes: boolean): string[] {
  const full = cards.map((card) => cardLine(card, notes));
  if (!notes || estimateTokens(full.join("\n")) <= CHOICE_CARDS_TOKENS) return full;
  return cards.map((card) => cardLine(card, notes, true));
}

/**
 * One card in the prefix (leg c3b1b): its id, its arguments as a tool's are
 * written (the `take` every last-Take card carries has one value, "last",
 * and is left out), and its note to the first stop. A card that declares no
 * arguments is its id and note, as before.
 */
function cardLine(card: EvalCard, notes: boolean, brief = false): string {
  const shown = (card.args ?? []).filter((f) => !(f.name === "take" && f.type.kind === "enum" && f.type.values.length === 1));
  const signature = card.args === undefined ? card.id : `${card.id}(${shown.map(argText).join(", ")})`;
  if (!notes) return signature;
  if (brief) return `${signature}: ${card.short ?? card.note.split(/\s+/).slice(0, 3).join(" ")}`;
  return `${signature}: ${card.args === undefined ? card.note : shortNote(card.note)}`;
}

/** What the context says: plain facts, already in the player's language where they are titles. */
export type ChoiceFacts = {
  screen: string;
  /** "none", or the Session's phase. */
  session: string;
  path?: string;
  step?: { order: number; title: string };
  exercise?: string;
  grading: string;
  tempo?: number;
  minutes?: number;
  /** Today's parts, in order. */
  parts?: readonly string[];
  followed?: readonly string[];
  jams?: readonly string[];
  presets?: readonly string[];
  /** The tools that can run here. */
  possible: readonly string[];
  /** The Paths the player's words could name (`namedFacts`): what lets the model ask "which one?". */
  named?: readonly string[];
  /** The Steps and the Exercises the words could name, the same way (leg pg1). */
  namedSteps?: readonly string[];
  namedExercises?: readonly string[];
  /**
   * The saved jam open on the Jam screen (leg pg1: what `make_finisher` with no
   * name chooses). `null`: none (nothing open, or a draft not saved, which the
   * runner treats alike); absent: no line (screens where no tool reads it).
   */
  jamLoaded?: string | null;
};

/** A word shorter than this (in a script with spaces) names no title: "the", "and", "key" sit in too many sentences. */
const NAMING_WORD_MIN = 4;

/**
 * The words the typed-command router reads as the command rather than as a
 * name: verbs, connectors, units, ordinals, swap choices, on / off, and the
 * polite, filler, question and not-a-command words. "swap the first one"
 * names no Path called "First …". Nouns, screens and scales stay: "chords"
 * may well be a title's word.
 */
export function commandWords(table: CommandTable): string[] {
  const groups: Array<Readonly<Record<string, readonly string[] | undefined>>> = [table.verbs, table.connectors, table.units, table.swapChoices, table.onOff];
  const phrases: string[] = [...table.polite, ...table.fillers, ...table.questions, ...table.notCommand, ...Object.keys(table.ordinals)];
  for (const group of groups) for (const words of Object.values(group)) if (words) phrases.push(...words);
  const out = new Set<string>();
  for (const phrase of phrases) for (const word of normalizeWords(phrase).split(" ")) if (word) out.add(word);
  return [...out];
}

/**
 * The titles the player's words could name, by the typed-command router's own
 * matcher (`titleMatch`, leg c3bp): each word of four letters or more, or
 * each two-character run in a script without spaces, against every title;
 * the language's `commandWords` (its command table, when given) never name.
 * The titles fitting the most of those words, at most `MAX_CHOICES`, in the
 * order given; none when nothing fits. "open picking" names Alternate Picking
 * and Sweep Picking; "open alternate picking" only the first.
 */
export function namedTitles(question: string, titles: readonly string[], table: CommandTable | null = null): string[] {
  const command = table ? commandWords(table) : [];
  const spacedCommand = new Set(command);
  const probes = new Set<string>();
  for (const word of normalizeWords(question).split(" ")) {
    if (word.length === 0 || /^\p{N}+$/u.test(word)) continue;
    if (UNSPACED.test(word)) {
      const chars = Array.from(word);
      for (let i = 0; i + 2 <= chars.length; i++) {
        const pair = chars.slice(i, i + 2).join("");
        if (!command.some((w) => w.includes(pair))) probes.add(pair);
      }
    } else if (Array.from(word).length >= NAMING_WORD_MIN && !spacedCommand.has(word)) probes.add(word);
  }
  if (probes.size === 0) return [];
  const hits = titles.map((title) => [...probes].filter((p) => titleMatch(p, title) > 0).length);
  const best = Math.max(0, ...hits);
  if (best === 0) return [];
  return titles.filter((_, i) => hits[i] === best).slice(0, MAX_CHOICES);
}

/** At most this many titles on a "… these words name" line (leg pg1); the rest are counted: "and 3 more". */
export const NAMED_SHOWN = 4;
/** The longest run of typed words put to the matcher as one name (the longest titles run to ten words). */
const NAMED_RUN_WORDS = 14;

type TitleIndex = { titles: string[]; all: string; exactAt: Map<string, number[]>; longest: number };
/**
 * A list's titles through `normalizeWords`, kept per list and per `titleOf`
 * (pg1 review LOW 5: one list read through two readers gets two indexes).
 * `namedFacts` passes module-level readers, so its lists are indexed once.
 */
const titleIndexes = new WeakMap<object, WeakMap<object, TitleIndex>>();
function titleIndex<T>(items: readonly T[], titleOf: (item: T) => string): TitleIndex {
  let byReader = titleIndexes.get(items);
  if (!byReader) {
    byReader = new WeakMap();
    titleIndexes.set(items, byReader);
  }
  const known = byReader.get(titleOf);
  if (known) return known;
  const titles = items.map((item) => normalizeWords(titleOf(item)));
  const exactAt = new Map<string, number[]>();
  titles.forEach((t, i) => exactAt.set(t, [...(exactAt.get(t) ?? []), i]));
  // `all` holds each title with its spaces and without (a script without spaces matches either way).
  // `longest` (UTF-16 units): no run with a part longer than every title can be a title or inside `all`.
  const index = { titles, all: [...titles, ...titles.map((t) => t.replace(/ /g, ""))].join("\n"), exactAt, longest: Math.max(0, ...titles.map((t) => t.length)) };
  byReader.set(titleOf, index);
  return index;
}
const commandWordsOf = new WeakMap<CommandTable, string[]>();
function commandWordsCached(table: CommandTable): string[] {
  const known = commandWordsOf.get(table);
  if (known) return known;
  const words = commandWords(table);
  commandWordsOf.set(table, words);
  return words;
}

/**
 * The titles the player's words could be asking for, by the runner's own
 * matcher (`titleMatches`, which is `matchByTitle` uncut: what open_step,
 * play_exercise, find_edge and open_path resolve a name with; leg pg1). Every
 * run of the typed words is put to it as the name a tool call would carry. A
 * run may name partly (the exact titles, else every title its words start)
 * when, in a script with spaces, it has four letters or more and neither end
 * is a command word (`commandWords`) or a number, or, in a script without
 * spaces, it is two characters or more inside a word and not inside a command
 * word; any other run names only a title it is exactly ("el chug"). The
 * longest run that names anything wins (a tie: the one naming fewer), and
 * what it names is the answer, in the order given. Empty when nothing is named.
 */
export function namedBy<T>(question: string, items: readonly T[], titleOf: (item: T) => string, table: CommandTable | null = null): T[] {
  const command = table ? commandWordsCached(table) : [];
  const spacedCommand = new Set(command);
  const words = normalizeWords(question).split(" ").filter(Boolean);
  const { titles, all, exactAt, longest } = titleIndex(items, titleOf);
  // A run either may name partly (`titleMatches`: the exact titles, else every title its words start)
  // or only as a whole title (its ends are command words or numbers: "el chug", "zwei an einer aus").
  const runs = new Map<string, "any" | "exact">();
  const add = (run: string, how: "any" | "exact") => {
    if (runs.get(run) !== "any") runs.set(run, how);
  };
  // An end of a run that may name partly: not a number, not a command word (in a script without spaces: not inside one).
  const plain = (w: string) => !/^\p{N}+$/u.test(w) && (UNSPACED.test(w) ? !command.some((c) => c.includes(w)) : !spacedCommand.has(w));
  // A word in a script without spaces may begin a run with any of its tails and end one with any of its heads
  // ("放四小节 乐句" names "四小节：乐句"); a word with spaces only whole.
  // A part longer than every title names nothing (`matches` below needs each part inside a title), so
  // those runs are never made: what bounds the work on a long word without spaces, and changes no answer.
  const fits = (part: string) => part.length <= longest;
  const tails = (w: string) => (UNSPACED.test(w) ? Array.from(w).map((_, a) => Array.from(w).slice(a).join("")) : [w]).filter(fits);
  const heads = (w: string) => (UNSPACED.test(w) ? Array.from(w).map((_, b) => Array.from(w).slice(0, b + 1).join("")) : [w]).filter(fits);
  for (let i = 0; i < words.length; i++) {
    const w = words[i];
    if (UNSPACED.test(w)) {
      const chars = Array.from(w);
      for (let a = 0; a < chars.length; a++) {
        for (let b = a + 2; b <= chars.length; b++) {
          const run = chars.slice(a, b).join("");
          if (!fits(run)) break;
          add(run, plain(run) ? "any" : "exact");
        }
      }
    } else {
      add(w, plain(w) && Array.from(w).length >= NAMING_WORD_MIN ? "any" : "exact");
    }
    for (let j = i + 1; j < Math.min(words.length, i + NAMED_RUN_WORDS); j++) {
      const middle = words.slice(i + 1, j);
      for (const first of tails(w)) {
        for (const last of heads(words[j])) {
          const run = [first, ...middle, last].join(" ");
          const partly = plain(first) && plain(last) && Array.from(run.replace(/ /g, "")).length >= NAMING_WORD_MIN;
          add(run, partly ? "any" : "exact");
        }
      }
    }
  }
  // `titleMatches`, with each title through `normalizeWords` once per list rather than once a run;
  // a run whose words are not all somewhere in the titles' text names nothing, without a scan.
  const matches = (run: string, how: "any" | "exact"): T[] => {
    if (how === "exact") return (exactAt.get(run) ?? []).map((i) => items[i]);
    if (!run.split(" ").every((part) => all.includes(part))) return [];
    const exact: T[] = [];
    const partial: T[] = [];
    titles.forEach((t, i) => {
      const score = normalizedTitleMatch(run, t);
      if (score === 2) exact.push(items[i]);
      else if (score === 1) partial.push(items[i]);
    });
    return exact.length > 0 ? exact : partial;
  };
  const ordered = [...runs].map(([run, how]) => ({ run, how, length: Array.from(run).length })).sort((a, b) => b.length - a.length);
  let best: T[] = [];
  let bestLength = 0;
  for (const { run, how, length } of ordered) {
    if (length < bestLength) break;
    const hit = matches(run, how);
    if (hit.length === 0) continue;
    if (bestLength === 0 || hit.length < best.length) {
      best = hit;
      bestLength = length;
    }
  }
  return best;
}

/**
 * The most of a typed line `namedFacts` puts to the matcher: its first 200
 * characters, then of those its first 40 words. `namedBy`'s runs grow with the
 * square of a word in a script without spaces and with every pair of words, and
 * it runs on the UI thread before a model turn's request is sent, so a pasted
 * paragraph must not reach it whole. The longest line in the training data is
 * 108 characters and 20 words, so no rendered example changes.
 */
export const NAMED_TYPED_CHARS = 200;
export const NAMED_TYPED_WORDS = 40;
export function namedHead(question: string): string {
  const chars = Array.from(question);
  const words = question.split(/\s+/).filter(Boolean);
  if (chars.length <= NAMED_TYPED_CHARS && words.length <= NAMED_TYPED_WORDS) return question;
  return chars.slice(0, NAMED_TYPED_CHARS).join("").split(/\s+/).filter(Boolean).slice(0, NAMED_TYPED_WORDS).join(" ");
}

const hitsOf = new WeakMap<readonly PathDoc[], { steps: StepHit[]; exercises: ExerciseHit[]; stepsOn: Map<string, StepHit[]> }>();
/** `namedFacts`' title readers, one each, so `titleIndex` keeps one index per list. */
const pathTitle = (p: PathDoc) => p.title;
const stepTitle = (h: StepHit) => h.step.title;
const exerciseTitle = (h: ExerciseHit) => h.exercise.title;

/** The three "… these words name" facts (leg pg1). */
export type NamedFacts = Pick<ChoiceFacts, "named" | "namedSteps" | "namedExercises">;

/**
 * What the typed words name among the Paths, the Steps and the Exercises, each
 * in the scope its tools resolve a name in: every Path (open_path); the Steps
 * of the Path open, else of every Path (open_step, test_out: `pathForStep`);
 * every Exercise of every Path, Level warm-ups too (play_exercise, find_edge).
 * One function for the app, the eval and the training data. An Exercise title
 * two Paths share is told apart by its Path, as the runner's choices are.
 */
export function namedFacts(question: string, paths: readonly PathDoc[], table: CommandTable | null, openPathId?: string | null): NamedFacts {
  const open = openPathId ? paths.find((p) => p.id === openPathId) : undefined;
  // The hit lists, kept per Path list (and per open Path) so their titles are indexed once.
  let hits = hitsOf.get(paths);
  if (!hits) {
    hits = { steps: stepHits({ paths }), exercises: exerciseHits({ paths }), stepsOn: new Map() };
    hitsOf.set(paths, hits);
  }
  let stepsOn = open ? hits.stepsOn.get(open.id) : hits.steps;
  if (!stepsOn && open) {
    stepsOn = stepHits({ path: open });
    hits.stepsOn.set(open.id, stepsOn);
  }
  const typed = namedHead(question);
  const named = namedBy(typed, paths, pathTitle, table).map((p) => p.title);
  const steps = namedBy(typed, stepsOn ?? hits.steps, stepTitle, table);
  const exercises = namedBy(typed, hits.exercises, exerciseTitle, table);
  const label = <H extends { path: PathDoc }>(hits: readonly H[], titleOf: (h: H) => string) =>
    hits.map((h) => (hits.filter((o) => titleOf(o) === titleOf(h)).length > 1 ? `${titleOf(h)} (${h.path.title})` : titleOf(h)));
  return {
    ...(named.length > 0 ? { named } : {}),
    ...(steps.length > 0 ? { namedSteps: label(steps, (h) => h.step.title) } : {}),
    ...(exercises.length > 0 ? { namedExercises: label(exercises, (h) => h.exercise.title) } : {}),
  };
}

/** The tools that resolve a Path's, a Step's, an Exercise's name: a "… these words name" line shows only beside one of them. */
const NAMES_PATHS = ["open_path", "set_focus", "follow_path", "open_step", "play_exercise", "find_edge", "test_out"];
const NAMES_STEPS = ["open_step", "test_out"];
const NAMES_EXERCISES = ["play_exercise", "find_edge"];

/** A "… these words name" list: the first `NAMED_SHOWN`, then how many more. */
function namedList(titles: readonly string[]): string {
  const shown = titles.slice(0, NAMED_SHOWN).join("; ");
  return titles.length > NAMED_SHOWN ? `${shown}; and ${titles.length - NAMED_SHOWN} more` : shown;
}

/** The context lines, longest last so a cut loses the least: a line that does not fit is left out. */
export function choiceContext(facts: ChoiceFacts): string {
  const lines: string[] = [`Screen: ${facts.screen}`, `Session: ${facts.session}`];
  if (facts.path) lines.push(`Path: ${facts.path}`);
  if (facts.step) lines.push(`Step ${facts.step.order}: ${facts.step.title}`);
  if (facts.exercise) lines.push(`Exercise: ${facts.exercise}`);
  if (facts.jamLoaded !== undefined) lines.push(`Jam loaded: ${facts.jamLoaded ?? "none"}`);
  lines.push(`Grading: ${facts.grading}`);
  if (facts.tempo !== undefined) lines.push(`Tempo: ${facts.tempo} bpm`);
  if (facts.minutes !== undefined) lines.push(`Today: ${facts.minutes} minutes`);
  lines.push(`Tools here: ${facts.possible.join(", ") || "none"}`);
  // Each only where a tool that resolves that kind of name can run (leg pg1): elsewhere it is noise, and room.
  const can = (...tools: string[]) => tools.some((t) => facts.possible.includes(t));
  if (facts.named && facts.named.length > 0 && can(...NAMES_PATHS)) lines.push(`Paths these words name: ${namedList(facts.named)}`);
  if (facts.namedSteps && facts.namedSteps.length > 0 && can(...NAMES_STEPS)) lines.push(`Steps these words name: ${namedList(facts.namedSteps)}`);
  if (facts.namedExercises && facts.namedExercises.length > 0 && can(...NAMES_EXERCISES)) lines.push(`Exercises these words name: ${namedList(facts.namedExercises)}`);
  const lists: Array<[string, readonly string[] | undefined]> = [
    ["Today's parts", facts.parts],
    ["Followed Paths", facts.followed],
    ["Jams", facts.jams],
    ["Presets", facts.presets],
  ];
  for (const [name, list] of lists) {
    if (list && list.length > 0) lines.push(`${name}: ${list.map((x, i) => (name === "Today's parts" ? `${i + 1}. ${x}` : x)).join("; ")}`);
  }
  const kept: string[] = [];
  for (const l of lines) {
    const next = [...kept, l].join("\n");
    // Leg pg1: a line that does not fit is left out and the shorter ones after it still go (a long
    // "Today's parts" no longer takes the Jams and Presets with it).
    if (estimateTokens(next) > CHOICE_CONTEXT_TOKENS) continue;
    kept.push(l);
  }
  return kept.join("\n");
}
