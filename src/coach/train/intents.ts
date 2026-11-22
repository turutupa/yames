/**
 * What a player might ask for, as data: the seed table the router's training
 * set is built from (leg c3d1, TOOLS 3.4).
 *
 * An intent is the MEANING of a message, with the slots its words carry
 * (`{path}`, `{bpm}`...). People (sonnet helpers, never shown the held-out
 * set) write the wordings per language, with the slots as placeholders, in
 * `evals/coach/train/wordings/<lng>.json`. Code fills the slots from the app's
 * own data (Path titles, the command tables' words), builds the call, and the
 * RUNNER decides what the right answer is in each situation (`judge.ts`): a
 * call it accepts, "which one?" when the name matches several, `none` when
 * the tool cannot run there or is not in the list shown. No model and no
 * person writes an expected answer.
 *
 * Adding a kind is one table: the card intents below are written already and
 * are skipped until their card id is in `EVAL_CARDS` (`evalCards.ts`); the
 * moment it is, the generator emits `{"card": id}` records for them.
 */
import type { NeverItem } from "../../containers/coach/neverList";
import type { EvalView } from "../ask/evalWorld";
import { ROOT_NAMES } from "../blocks/spec";
import type { ToolArgs } from "../tools/types";

/**
 * The slots a wording may carry, each filled by code:
 * - `path` a Path's name (its title, or words of it); `followed` one of the
 *   followed Paths; `step` a Step's number; `stepName` a Step's title;
 *   `exercise` an Exercise's title. A name slot is sometimes filled with
 *   words that match SEVERAL titles, which makes the right answer "which".
 * - `screen`, `section`, `scale`, `position`: the app's own words for them in
 *   the language (the command tables, or the wordings file's `vocab`).
 * - `bpm` a tempo, `minutes`, `part` (1-3), `subdivision` (2-4), `from` /
 *   `to` bar numbers: digits. `root` a note name (`A`, `F#`, `Bb`), `chord` a
 *   chord as the app writes it (`Am7`, `G`), `theme` a theme's name, `view`
 *   `neck` / `runway` / `tab`, `jam` / `preset` the player's saved names,
 *   `goal` a goal in the player's words (the wordings file's `goals`).
 * - `metric` one thing a player may think is graded (`ASKABLE_METRICS`), in
 *   the wordings file's `vocab.metric` words (leg c3int).
 * - `percent` a percentage, digits (leg c3d2bd: `pass_mark_ms`).
 */
export const SLOTS = [
  "path",
  "followed",
  "step",
  "stepName",
  "exercise",
  "screen",
  "section",
  "scale",
  "position",
  "root",
  "chord",
  "bpm",
  "minutes",
  "part",
  "subdivision",
  "from",
  "to",
  "jam",
  "preset",
  "theme",
  "view",
  "goal",
  "metric",
  "percent",
] as const;
export type Slot = (typeof SLOTS)[number];

/** A slot's value: what is typed, and what the call carries (an enum id, a number, or the typed words). */
export type Filled = Partial<Record<Slot, { said: string; value: string | number }>>;

type Base = {
  id: string;
  /** What the player means, in plain English, for the people writing wordings. */
  meaning: string;
  /** Placeholders every wording of this intent must contain (each once). */
  slots: readonly Slot[];
  /** Where it is asked, when not anywhere (leg c3d2bd): the views a situation is drawn from. */
  views?: readonly EvalView[];
  /** How often it is drawn against the others of its bucket (default 2; leg c3d2bd, c3da section 5). */
  weight?: number;
};

export type CallIntent = Base & { kind: "call"; tool: string; args: (f: Filled) => ToolArgs };
export type YoursIntent = Base & { kind: "yours"; item: NeverItem };
export type NoneIntent = Base & { kind: "none" };
/** A card and the arguments its words carry (leg c3int: `premise`, `what`); none when absent. */
export type CardIntent = Base & { kind: "card"; card: string; args?: (f: Filled) => ToolArgs };
/** A general technique or practice question no card or tool answers (leg c3c's `{"answer":"advice"}`; leg c3d2bd). */
export type AdviceIntent = Base & { kind: "advice" };
export type Intent = CallIntent | YoursIntent | NoneIntent | CardIntent | AdviceIntent;

const v = (f: Filled, s: Slot) => {
  const x = f[s];
  if (!x) throw new Error(`slot ${s} not filled`);
  return x.value;
};

const call = (id: string, tool: string, meaning: string, slots: readonly Slot[], args: (f: Filled) => ToolArgs, more: Pick<Base, "views" | "weight"> = {}): CallIntent => ({
  id,
  kind: "call",
  tool,
  meaning,
  slots,
  args,
  ...more,
});

/** Where a tempo can be set: the bare-number requests are asked only there (c3da section 5, item 4). */
const TEMPO_VIEWS: readonly EvalView[] = ["beat", "drill", "jam", "session"];

/** Actions. Relative requests (`faster`) never carry a number: none is said. */
export const CALL_INTENTS: readonly CallIntent[] = [
  call("go_screen", "go_to", "Show one of the app's screens ({screen}).", ["screen"], (f) => ({ screen: v(f, "screen") })),
  call("open_path", "open_path", "Open a Path's page by its name ({path}).", ["path"], (f) => ({ path: v(f, "path") })),
  call("open_step_here", "open_step", "On a Path's page: open its Step number {step}.", ["step"], (f) => ({ step: v(f, "step") })),
  call("open_step_of_path", "open_step", "Open Step number {step} of the Path {path}.", ["path", "step"], (f) => ({ path: v(f, "path"), step: v(f, "step") })),
  call("open_step_name", "open_step", "Open the Step called {stepName}.", ["stepName"], (f) => ({ query: v(f, "stepName") })),
  call("open_settings", "open_settings", "Open the Settings at the section {section}.", ["section"], (f) => ({ section: v(f, "section") })),
  call("show_scale", "show_scale", "Draw the scale {root} {scale} on the neck.", ["root", "scale"], (f) => ({ root: v(f, "root"), scale: v(f, "scale") })),
  call("show_scale_at", "show_scale", "Draw the scale {root} {scale} at the neck position {position}.", ["root", "scale", "position"], (f) => ({
    root: v(f, "root"),
    scale: v(f, "scale"),
    position: v(f, "position"),
  })),
  call("show_chord", "show_chord", "Show how to grip the chord {chord}.", ["chord"], (f) => ({ chord: v(f, "chord") })),
  call("explain_screen", "explain_screen", "Ask what this screen is for / what it does.", [], () => ({})),
  call("start_today", "start_today", "Start today's practice Session.", [], () => ({})),
  call("start_today_at", "start_today", "Start today's Session at its part number {part}.", ["part"], (f) => ({ at: v(f, "part") })),
  call("play_exercise", "play_exercise", "Play the Exercise {exercise} now.", ["exercise"], (f) => ({ exercise: v(f, "exercise") }), { weight: 4 }),
  call("play_exercise_bpm", "play_exercise", "Play the Exercise {exercise} at {bpm} bpm.", ["exercise", "bpm"], (f) => ({ exercise: v(f, "exercise"), bpm: v(f, "bpm") })),
  // c3da section 5, item 4: {bpm} from 74 records to about as many as {direction}.
  call("tempo_bpm", "set_tempo", "Set the tempo to {bpm} bpm.", ["bpm"], (f) => ({ bpm: v(f, "bpm") }), { weight: 10 }),
  call("tempo_bare", "set_tempo", "Only a number for the tempo, nothing else named: '{bpm}', 'at {bpm}', 'put it at {bpm}', '{bpm} please'.", ["bpm"], (f) => ({ bpm: v(f, "bpm") }), {
    views: TEMPO_VIEWS,
    weight: 6,
  }),
  call("tempo_faster", "set_tempo", "Make the tempo a bit faster (NO number said).", [], () => ({ direction: "faster" }), { weight: 5 }),
  call("tempo_slower", "set_tempo", "Make the tempo a bit slower (NO number said).", [], () => ({ direction: "slower" }), { weight: 5 }),
  call("find_edge", "find_edge", "Find my edge (my top clean tempo) on the Exercise {exercise}.", ["exercise"], (f) => ({ exercise: v(f, "exercise") }), { weight: 3 }),
  call("test_out_here", "test_out", "On a Path's page: test out of (skip by proving it) Step {step}.", ["step"], (f) => ({ step: v(f, "step") })),
  call("test_out_of_path", "test_out", "Test out of Step {step} of the Path {path}.", ["path", "step"], (f) => ({ path: v(f, "path"), step: v(f, "step") })),
  call("loop_bars", "loop_bars", "Loop bars {from} to {to} of the Exercise, slowly.", ["from", "to"], (f) => ({ from: v(f, "from"), to: v(f, "to") })),
  call("loop_bar", "loop_bars", "Loop just bar {from}.", ["from"], (f) => ({ from: v(f, "from") })),
  call("swap_harder", "swap_part", "Swap part {part} of today's plan for something harder.", ["part"], (f) => ({ at: v(f, "part"), choice: "harder" })),
  call("swap_different", "swap_part", "Swap part {part} of today's plan for something different.", ["part"], (f) => ({ at: v(f, "part"), choice: "different" })),
  call("swap_style", "swap_part", "Swap part {part} of today's plan for another style.", ["part"], (f) => ({ at: v(f, "part"), choice: "style" })),
  call("set_minutes", "set_minutes", "Make today's Session {minutes} minutes long.", ["minutes"], (f) => ({ minutes: v(f, "minutes") })),
  call("focus_path", "set_focus", "Plan today only from the followed Path {followed}.", ["followed"], (f) => ({ path: v(f, "followed") })),
  call("focus_mix", "set_focus", "Plan today from the daily mix again (all followed Paths).", [], () => ({})),
  call("follow_path", "follow_path", "Follow (add to my daily mix) the Path {path}.", ["path"], (f) => ({ path: v(f, "path") }), { weight: 3 }),
  // c3da section 5, item 3: load_jam / load_preset from 37 records to ~300, over names that vary per record.
  call("load_jam", "load_jam", "Load my saved jam {jam}.", ["jam"], (f) => ({ jam: v(f, "jam") }), { weight: 4 }),
  call("load_preset", "load_preset", "Load my saved metronome preset {preset}.", ["preset"], (f) => ({ preset: v(f, "preset") }), { weight: 4 }),
  call("load_jam_bare", "load_jam", "Load / put on {jam}, one of my saved jams, WITHOUT the word 'jam' (the name alone says it).", ["jam"], (f) => ({ jam: v(f, "jam") }), { weight: 3 }),
  call("load_preset_bare", "load_preset", "Load {preset}, one of my saved metronome presets, WITHOUT the word 'preset' (the name alone says it).", ["preset"], (f) => ({ preset: v(f, "preset") }), {
    weight: 3,
  }),
  // The last tool (leg c5a1b): on Jam or Today, outside a Session.
  call("finisher_named", "make_finisher", "Make my saved jam {jam} the finisher (the last part) of today's Session.", ["jam"], (f) => ({ jam: v(f, "jam") }), {
    views: ["today", "jam"],
    weight: 4,
  }),
  call("finisher_here", "make_finisher", "On the Jam screen: make THIS jam (the one open) the finisher of today's Session. No name said.", [], () => ({}), {
    views: ["jam"],
    weight: 3,
  }),
  // c3da section 5, item 7: "where are the audio device settings" is a navigation (show where, change nothing).
  call("open_settings_devices", "open_settings", "Just open / show the audio device settings page (look, change nothing).", [], () => ({ section: "devices" })),
  call("click_subdivision", "click_subdivision", "Make the metronome click {subdivision} times per beat.", ["subdivision"], (f) => ({ subdivision: v(f, "subdivision") })),
  call("set_theme", "set_setting", "Switch the app's colour theme to {theme}.", ["theme"], (f) => ({ key: "theme", value: v(f, "theme") })),
  call("set_view", "set_setting", "Use the {view} view while practising (neck, runway or tab).", ["view"], (f) => ({ key: "practiceView", value: v(f, "view") })),
  // Leg c3d2bd: the on / off settings weigh 1 (set_setting was 13% of the calls at 2); voice_off keeps 2 (c3da 5.7: 6 records against 63).
  call("count_in_on", "set_setting", "Turn the count-in (clicks before the Take starts) on.", [], () => ({ key: "countIn", value: "on" }), { weight: 1 }),
  call("count_in_off", "set_setting", "Turn the count-in off.", [], () => ({ key: "countIn", value: "off" }), { weight: 1 }),
  call("voice_on", "set_setting", "Turn the coach's spoken voice on.", [], () => ({ key: "coachVoice", value: "on" }), { weight: 1 }),
  call("voice_off", "set_setting", "Turn the coach's spoken voice off.", [], () => ({ key: "coachVoice", value: "off" })),
  call("suggestions_on", "set_setting", "Turn the coach's suggestions (tips) on.", [], () => ({ key: "coachSuggestions", value: "on" }), { weight: 1 }),
  call("suggestions_off", "set_setting", "Turn the coach's suggestions (tips) off.", [], () => ({ key: "coachSuggestions", value: "off" }), { weight: 1 }),
  call("set_goal", "set_goal", "Set my goal to: {goal}.", ["goal"], (f) => ({ text: v(f, "goal") })),
];

const yours = (id: string, item: NeverItem, meaning: string, slots: readonly Slot[] = []): YoursIntent => ({ id, kind: "yours", item, meaning, slots });

/** A chord slot's value (`Am7`) as a card's two arguments: the longest root that starts it, and the rest. */
export function chordArgs(chord: string): { root: string; suffix: string } {
  const root = [...ROOT_NAMES].sort((a, b) => b.length - a.length).find((r) => chord.startsWith(r));
  if (!root) throw new Error(`not a chord: ${chord}`);
  return { root, suffix: chord.slice(root.length) };
}

/** The never-list: the coach may only say "that one is yours" (and show where). */
export const YOURS_INTENTS: readonly YoursIntent[] = [
  yours("yours_input", "input", "Do something to the microphone / input: mute it, turn it on, change it, make it listen."),
  yours("yours_devices", "devices", "Change the audio device, interface, speakers or headphones."),
  yours("yours_grading", "grading", "Turn grading on or off, or ask not to be graded / to be graded this time."),
  yours("yours_recording", "recording", "Record, start or stop recording, keep a recording."),
  yours("yours_deleting", "deleting", "Delete, erase or clear something: a Take, a recording, history, a jam."),
  yours("yours_unfollowing", "unfollowing", "Unfollow / leave / drop the Path {path}.", ["path"]),
  yours("yours_model", "model", "Download, change or switch the coach's AI model / brain."),
  yours("yours_grades", "grades", "Change or give a grade or score: 'mark that as passed', 'give me an A', 'reset my score'."),
];

const none = (id: string, meaning: string, slots: readonly Slot[] = [], more: Pick<Base, "views" | "weight"> = {}): NoneIntent => ({ id, kind: "none", meaning, slots, ...more });

/**
 * Nothing to do: not a request the coach acts on. NOT questions about the player's own Takes (those are cards).
 * Leg c3d2bd: a general technique question is "advice" now (`ADVICE_INTENTS`; c3d1's `none_technique`
 * wordings are read as `advice_technique`'s, `WORDING_ALIASES`).
 */
export const NONE_INTENTS: readonly NoneIntent[] = [
  none("none_theory", "A general music-theory question no card answers ('what's the difference between dorian and minor?', 'what is a mode?')."),
  none("none_past", "A statement about the past, not a request ('I did {screen} yesterday', 'I practised an hour this morning').", ["screen"]),
  none("none_future", "Something for later, not now ('open the {screen} tomorrow', 'remind me tonight').", ["screen"]),
  none("none_negated", "A negated request ('don't open the {screen}', 'no, leave it').", ["screen"]),
  none("none_chat", "Chit-chat: thanks, greetings, jokes, 'you're cool', 'lol', 'ok'."),
  none("none_offtopic", "Off-topic: weather, football, food, homework, other apps."),
  none("none_tuning", "Anything about tuning the guitar ('tune my guitar', 'is my G string flat?'): the app does not talk about tuning."),
  none("none_unsupported", "A request the app has no tool for: buy strings, transpose a song, export data, call a teacher, write a song for me."),
  none("none_wish", "A wish or feeling, not a request ('I want to play faster one day', 'I'm tired of scales')."),
  // Leg c3int: the cards' near-miss. Nothing measures these and no card names them.
  // Leg c3d2bd (c3da section 5, item 5): from 87 records to ~400, the hard negatives against the cards' mass.
  none("none_unmeasured", "Was something good that the app does not measure: vibrato, a bend reaching its note, loudness / dynamics, slides, tone colour.", [], {
    weight: 28,
  }),
];

/**
 * General advice (leg c3c's `{"answer":"advice"}`): a technique or practice question that no card and no
 * tool answers. NOT the player's own numbers (cards), NOT a request to change a grade ("yours"), NOT pain
 * (the rules answer that), NOT tuning (none).
 */
export const ADVICE_INTENTS: readonly AdviceIntent[] = [
  { id: "advice_technique", kind: "advice", meaning: "A general technique question ('how do I keep my wrist relaxed?', 'how do I mute the strings I'm not playing?').", slots: [] },
  {
    id: "advice_practice",
    kind: "advice",
    meaning: "A general practice question ('how long should I practise a day?', 'how do I get faster without getting sloppy?', 'I'm tired after an hour, should I stop?').",
    slots: [],
  },
];

/** c3d1's wordings for an intent that is now another one's: read as that one's. */
export const WORDING_ALIASES: Readonly<Record<string, string>> = { none_technique: "advice_technique" };

const card = (
  id: string,
  cardId: string,
  meaning: string,
  slots: readonly Slot[] = [],
  args?: (f: Filled) => ToolArgs,
  more: Pick<Base, "views" | "weight"> = {},
): CardIntent => ({
  id,
  kind: "card",
  card: cardId,
  meaning,
  slots,
  ...(args ? { args } : {}),
  ...more,
});

/** Where the plan's and the Exercise's cards are mostly asked; anywhere else they still answer (they read no Take). */
const SESSIONISH: readonly EvalView[] = ["session", "session", "session", "paths", "today"];

/**
 * Questions a fact card answers (the seven card shapes on `coach-int1`).
 * Skipped by the generator until `EVAL_CARDS` lists the id: their wordings are
 * written now so that turning cards on adds no work but the card list.
 */
export const CARD_INTENTS: readonly CardIntent[] = [
  card("card_where_slipped", "where_slipped", "Where in my last Take did I slip / lose it?"),
  // c3da section 5, item 8: early_or_late was 32% of the cards; its three intents now weigh 1 against 2.
  card("card_early_or_late", "early_or_late", "Was I early or late in that Take? (No direction assumed.)", [], undefined, { weight: 1 }),
  // Leg c3int: the premise is part of the answer (the held-out set scores it).
  card("card_rushing", "early_or_late", "Was I rushing / ahead / speeding up in that Take? (Assumes early.)", [], () => ({ premise: "early" }), { weight: 1 }),
  card("card_dragging", "early_or_late", "Was I dragging / behind / slowing down in that Take? (Assumes late.)", [], () => ({ premise: "late" }), { weight: 1 }),
  card("card_why_not_counted", "why_not_counted", "Why didn't that Take count / pass? (No single thing named.)"),
  // c3da section 5, item 6: ~40 records a value (was 11-24).
  card("card_metric_graded", "why_not_counted", "Is my {metric} graded / why wasn't my {metric} counted? (One thing named.)", ["metric"], (f) => ({ what: v(f, "metric") }), {
    weight: 7,
  }),
  card("card_what_changed", "what_changed", "What changed between this Take and the one before?"),
  card("card_improving", "improving", "Am I getting better at this Exercise?"),
  card("card_score_made_of", "score_made_of", "What is my score / result made of?"),
  card("card_pass_mark_distance", "pass_mark_distance", "How far am I from the pass mark?"),
  // Leg c3d2bd: the fourteen cards added since c3int (c2b2a, c2b2ac, c4b3). They read no Take: answered
  // anywhere but during a Take (the card itself says when it has nothing here).
  card("card_exercise_purpose", "exercise_purpose", "What is this Exercise for / what does it train?", [], undefined, { views: SESSIONISH }),
  card("card_exercise_how", "exercise_how", "How do I play this Exercise (the one on screen)?", [], undefined, { views: SESSIONISH }),
  card("card_exercise_try", "exercise_try", "What should I try on my next Take of this Exercise? A tip for the next go.", [], undefined, { views: ["session"] }),
  card("card_plan_why", "plan_why", "Why is this part in today's Session plan?", [], undefined, { views: ["session"] }),
  card("card_plan_tempo", "plan_tempo", "Why is this part planned at this tempo?", [], undefined, { views: ["session"] }),
  card("card_plan_next", "plan_next", "What comes next in this Session?", [], undefined, { views: ["session"] }),
  card("card_plan_skip", "plan_skip", "Can I skip this Step / how does skipping ahead work? (A question, not 'test out of step 3'.)", [], undefined, { views: SESSIONISH }),
  card("card_plan_minutes", "plan_minutes", "What would today's plan be if I only had {minutes} minutes? (A question, not 'make it {minutes} minutes'.)", ["minutes"], (f) => ({
    minutes: v(f, "minutes"),
  }), { views: ["today", "today", "session"] }),
  card("card_plan_return", "plan_return", "When will this Exercise come back in my reviews?", [], undefined, { views: ["session"] }),
  card("card_scale_fits", "scale_fits", "What scales can I play over the chord {chord}? (A question, not 'show me the A minor scale'.)", ["chord"], (f) => chordArgs(String(v(f, "chord"))), {
    views: ["jam", "jam", "beat", "tools", "songs", "today"],
  }),
  card("card_chord_notes", "chord_notes", "What notes are in the chord {chord}? (Not 'show me how to grip {chord}'.)", ["chord"], (f) => chordArgs(String(v(f, "chord"))), {
    views: ["jam", "beat", "tools", "songs", "today", "session"],
  }),
  card("card_pass_mark_ms", "pass_mark_ms", "What does {percent}% evenness mean, in milliseconds?", ["percent"], (f) => ({ value: v(f, "percent") }), { views: ["session"] }),
  card("card_pass_mark_ms_plain", "pass_mark_ms", "What does the evenness percentage mean in milliseconds? (No number said.)", [], undefined, { views: ["session"] }),
  card("card_clean_tempo", "clean_tempo", "What is a clean tempo, and what is mine on this?", [], undefined, { views: ["session"] }),
  card("card_suggest_path", "suggest_path", "Which Path should I try next? Suggest a Path.", [], undefined, { views: ["paths", "paths", "progress", "today"] }),
];

export const INTENTS: readonly Intent[] = [...CALL_INTENTS, ...YOURS_INTENTS, ...NONE_INTENTS, ...CARD_INTENTS, ...ADVICE_INTENTS];

export function intentById(id: string): Intent | undefined {
  return INTENTS.find((i) => i.id === id);
}

/** The placeholders in a wording, in order (`{bpm}` → `bpm`). */
export function slotsIn(template: string): string[] {
  return [...template.matchAll(/\{([a-zA-Z]+)\}/g)].map((m) => m[1]);
}
