import { readdirSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import { THEMES } from "../../themes";
import { estimateTokens } from "../context";
import { SAFE_SETTING_KEYS } from "../tools/host";
import { COACH_TOOLS, toolCatalogue } from "../tools/registry";
import { CHOICE_CARDS_TOKENS, CHOICE_CONTEXT_TOKENS, CHOICE_PREFIX_TOKENS, CHOICE_TOOLS_TOKENS, NAMED_TYPED_CHARS, NAMED_TYPED_WORDS, SETTING_VALUES, choiceContext, choicePrefix, isUndoGuard, namedBy, namedFacts, namedHead, namedTitles } from "./choicePrompt";
import { loadAllPacks } from "../../session/packs";
import { commandTableFor } from "./commandTable";
import { EVAL_CARDS } from "./evalCards";
import { EVAL_LANGUAGES, WORLD_THEMES } from "./evalWorld";

const catalogue = () => toolCatalogue(COACH_TOOLS);

describe("choicePrefix", () => {
  it("is byte-identical turn to turn (the worker keeps it decoded)", () => {
    const first = choicePrefix(catalogue(), EVAL_CARDS);
    const realNow = Date.now;
    try {
      Date.now = () => realNow() + 86_400_000;
      expect(choicePrefix(catalogue(), EVAL_CARDS)).toBe(first);
    } finally {
      Date.now = realNow;
    }
    expect(first).not.toMatch(/\d{4}-\d{2}-\d{2}|\d{1,2}:\d{2}/);
  });

  it("lists every player tool and fits its 1150 tokens (c3bp, c3c), the whole prefix 1450 (c3int)", () => {
    const prefix = choicePrefix(catalogue(), EVAL_CARDS);
    for (const tool of catalogue().tools) expect(prefix).toContain(`\n${tool.name}(`);
    expect(prefix).not.toContain("return_to");
    // Leg c3c: "advice" is offered, before "none" (whose "anything else" would otherwise take it).
    expect(prefix).toContain('\n{"answer":"advice"} for a general technique or practice question no card or tool answers\n{"answer":"none"}');
    // The tools and the format. The cards come on top, gated on their own: see below (c3b1b, c3int).
    expect(estimateTokens(prefix.split("\n\nCards:")[0])).toBeLessThanOrEqual(CHOICE_TOOLS_TOKENS);
    expect(estimateTokens(prefix)).toBeLessThanOrEqual(CHOICE_PREFIX_TOKENS);
    expect(CHOICE_PREFIX_TOKENS).toBe(CHOICE_TOOLS_TOKENS + CHOICE_CARDS_TOKENS);
  });

  it("lists each card with its arguments and its note to the first stop (c3b1b)", () => {
    const prefix = choicePrefix(catalogue(), EVAL_CARDS);
    expect(prefix).toContain("\nearly_or_late(premise?=early|late): ");
    expect(prefix).toContain("\nimproving(): ");
    expect(prefix).toMatch(/\nwhy_not_counted\(what\?=take\|pitch\|.*\|feel\): /);
    // The `take` every last-Take card carries has one value: not shown.
    expect(prefix).not.toContain("take?=last");
    const names = choicePrefix(catalogue(), EVAL_CARDS, { notes: false });
    expect(names).toContain("\nearly_or_late(premise?=early|late)\n");
  });

  it("with the real cards, and with a card list as long as 40 one-liners", () => {
    const real = estimateTokens(choicePrefix(catalogue(), EVAL_CARDS));
    const cards = Array.from({ length: 40 }, (_, i) => ({ id: `card_${i}`, note: "What the player's best clean tempo is here." }));
    const prefix = choicePrefix(catalogue(), cards);
    expect(prefix).toContain("card_39: ");
    // The orchestrator's budget (c3int): tools and format 1150 (c3c), the cards' section 320 (c3d2bd),
    // 1470 in all. Rust does not cap the prefix (it is decoded once and kept); past 320, cards go by id
    // and their short line. 40 one-liners are reported, not gated: they would not fit.
    expect(CHOICE_CARDS_TOKENS).toBe(320);
    expect(CHOICE_PREFIX_TOKENS).toBe(1470);
    const tools = estimateTokens(choicePrefix(catalogue(), EVAL_CARDS).split("\n\nCards:")[0]);
    const cardsPart = estimateTokens(choicePrefix(catalogue(), EVAL_CARDS).split("\n\nCards:")[1] ?? "");
    console.info(
      `choice prefix: ${real} tokens in all (tools and format ${tools}, the ${EVAL_CARDS.length} cards ${cardsPart}); ${estimateTokens(prefix)} with 40 one-line cards`,
    );
    expect(cardsPart).toBeLessThanOrEqual(CHOICE_CARDS_TOKENS);
  });

  it("every card is in the prefix, by its hand-written short line: at most six words, no two alike (c2b2ac)", () => {
    const prefix = choicePrefix(catalogue(), EVAL_CARDS);
    for (const c of EVAL_CARDS) expect(prefix).toContain("\n" + c.id);
    const shorts = EVAL_CARDS.map((c) => c.short ?? "");
    for (const s of shorts) {
      expect(s.trim().length, "a card without a short line").toBeGreaterThan(0);
      expect(s.trim().split(/\s+/).length, s).toBeLessThanOrEqual(6);
    }
    expect(new Set(shorts.map((s) => s.toLowerCase())).size).toBe(shorts.length);
    // The cards' notes do not fit their 320: every card goes by its short line, never three words of its note.
    expect(prefix).toMatch(/\nsuggest_path(\(\))?: which Path to try next(\n|$)/);
    for (const c of EVAL_CARDS) expect(prefix).toMatch(new RegExp(`\\n${c.id}(\\([^)]*\\))?: ${c.short}(\\n|$)`));
    expect(prefix).toContain("\nplan_why(): why this part is planned\n");
    expect(prefix).toContain("\nscale_fits(root=ROOT, suffix=SUFFIX): scales that hold a chord\n");
    expect(prefix).not.toContain(": Why this part\n");
    expect(prefix).not.toContain(": The scales the\n");
    expect(estimateTokens(prefix.split("\n\nCards:")[0])).toBeLessThanOrEqual(CHOICE_TOOLS_TOKENS);
    expect(estimateTokens(prefix.split("\n\nCards:")[1] ?? "")).toBeLessThanOrEqual(CHOICE_CARDS_TOKENS);
    expect(estimateTokens(prefix)).toBeLessThanOrEqual(CHOICE_PREFIX_TOKENS);
  });
});

describe("choicePrefix, leg c3bp's fixes", () => {
  const prefix = choicePrefix(catalogue(), EVAL_CARDS);

  it("lists every value of every closed set, never two and a '…'", () => {
    expect(prefix).not.toContain("…");
    expect(prefix).not.toContain("Am7");
    for (const tool of catalogue().tools) {
      for (const f of tool.args) {
        // set_setting's keys are written with their values (the next test).
        if (f.type.kind !== "enum" || (tool.name === "set_setting" && f.name === "key")) continue;
        for (const v of f.type.values) expect(prefix, `${tool.name}.${f.name}=${v}`).toMatch(new RegExp(`[=|]${v.replace(/[#]/g, "\\#")}(?=[|,)\\n;]|$)`, "m"));
      }
    }
    // A long set once, under its name, used by both tools that take it.
    expect(prefix).toContain("show_scale(root=ROOT, scale=SCALE,");
    expect(prefix).toMatch(/^SCALE=major\|naturalMinor\|.*\|minorPentatonic\|/m);
    expect(prefix.match(/^ROOT=/gm)).toHaveLength(1);
  });

  it("says to leave out an optional argument the player did not say, and shows set_tempo's two as one or the other", () => {
    expect(prefix).toContain("an optional arg? only if the player said it");
    expect(prefix).toContain("set_tempo(bpm# or direction=slower|faster): ");
  });

  it("hides the undo's guards (the app's undo writes them, never the player), and only those", () => {
    const guards = catalogue().tools.flatMap((t) => t.args.filter(isUndoGuard).map((f) => `${t.name}.${f.name}`));
    expect(guards.sort()).toEqual(["click_subdivision.at", "set_setting.at", "set_tempo.at"]);
    expect(prefix).toContain("click_subdivision(subdivision#): ");
    expect(prefix).toContain("set_setting(key, value): ");
    // Other `at`s are the player's: a part's number.
    expect(prefix).toContain("start_today(at?#): ");
    expect(prefix).toContain("swap_part(at#, ");
  });

  it("points 'which' and 'none' at the context's own lines", () => {
    expect(prefix).toContain('as when a "these words name" line lists two or more');
    expect(prefix).toContain('for a tool that is not in "Tools here"');
    const context = choiceContext({ screen: "today", session: "none", grading: "on", possible: ["go_to", "open_path"], named: ["A", "B"] });
    expect(context).toContain("Tools here: go_to, open_path");
    expect(context).toContain("Paths these words name: A; B");
  });

  it("gives set_setting the values each key takes, for every safe key", () => {
    const line = prefix.split("\n").find((l) => l.startsWith("  key=value: "))!;
    for (const key of SAFE_SETTING_KEYS) expect(line).toContain(`${key}=${SETTING_VALUES[key].join("|")}`);
    expect(line).toContain("language=en|es|");
    expect(line).not.toMatch(/japanese|english/i);
  });

  it("the settings' values are the app's: its themes, its languages, the eval world's", () => {
    expect([...SETTING_VALUES.theme].sort()).toEqual(THEMES.map((t) => t.id).sort());
    expect([...SETTING_VALUES.theme].sort()).toEqual([...WORLD_THEMES].sort());
    const locales = readdirSync(join(dirname(fileURLToPath(import.meta.url)), "../../locales")).sort();
    expect([...SETTING_VALUES.language].sort()).toEqual(locales);
    expect([...SETTING_VALUES.language].sort()).toEqual([...EVAL_LANGUAGES].sort());
  });

  it("a caller may give its own values; the plain arm keeps the same head", () => {
    const own = choicePrefix(catalogue(), EVAL_CARDS, { settingValues: { ...SETTING_VALUES, language: ["en", "de"] } });
    expect(own).toContain("language=en|de;");
    expect(choicePrefix(catalogue(), EVAL_CARDS, { notes: false }).split("Tools:")[0]).toBe(prefix.split("Tools:")[0]);
  });
});

describe("namedTitles (leg c3bp)", () => {
  const titles = ["Alternate Picking", "Sweep Picking", "First Chords and Strumming", "Chords in a Key", "Know the Neck", "Tapping"];
  const en = commandTableFor("en");

  it("finds the titles the words could name, by the router's matcher", () => {
    expect(namedTitles("open picking", titles, en)).toEqual(["Alternate Picking", "Sweep Picking"]);
    expect(namedTitles("open alternate picking", titles, en)).toEqual(["Alternate Picking"]);
    expect(namedTitles("abre acordes", ["Acordes en una tonalidad", "Primeros acordes y rasgueo", "Tapping"])).toEqual([
      "Acordes en una tonalidad",
      "Primeros acordes y rasgueo",
    ]);
    expect(namedTitles("tap", titles, en)).toEqual([]);
    expect(namedTitles("tapping please", titles, en)).toEqual(["Tapping"]);
  });

  it("a short word or a command's own word names nothing", () => {
    expect(namedTitles("show me the neck and the key", titles, en)).toEqual(["Know the Neck"]);
    expect(namedTitles("swap the first one", titles, en)).toEqual([]);
    expect(namedTitles("swap the first one", titles)).toEqual(["First Chords and Strumming"]);
    expect(namedTitles("set the tempo to 120", titles, en)).toEqual([]);
  });

  it("in a script without spaces, by two-character runs", () => {
    const ja = ["オルタネイト・ピッキング", "スウィープ・ピッキング", "タッピング"];
    expect(namedTitles("ピッキングを開いて", ja, commandTableFor("ja"))).toEqual(["オルタネイト・ピッキング", "スウィープ・ピッキング"]);
    expect(namedTitles("スウィープピッキング", ja, commandTableFor("ja"))).toEqual(["スウィープ・ピッキング"]);
  });

  it("at most MAX_CHOICES", () => {
    const many = Array.from({ length: 10 }, (_, i) => `Picking ${i}`);
    expect(namedTitles("picking", many, en)).toHaveLength(6);
  });
});

describe("namedBy (leg pg1): the runner's matcher over every run of the typed words", () => {
  const en = commandTableFor("en");
  const titles = ["Low E riff", "Lower strings, slowly", "The roll, from the top", "The roll from the top, up one string", "El chug", "Chug against a chord"];
  const by = (q: string, t = titles) => namedBy(q, t, (x) => x, en);

  it("a word several titles start names them all; the whole title names only itself", () => {
    expect(by("play lower please")).toEqual(["Lower strings, slowly"]);
    expect(by("find my edge on the roll, from the top")).toEqual(["The roll, from the top"]);
    expect(by("find my edge on the roll")).toEqual(["The roll, from the top", "The roll from the top, up one string"]);
  });

  it("a run that begins or ends on a command word names only a title it is exactly", () => {
    expect(by("open el chug")).toEqual(["El chug"]);
    expect(by("open the step")).toEqual([]);
    expect(by("set the tempo to 120")).toEqual([]);
  });

  it("in a script without spaces, inside a word and across words", () => {
    const ja = ["オルタネイト・ピッキング", "スウィープ・ピッキング", "タッピング"];
    expect(namedBy("ピッキングを開いて", ja, (x) => x, commandTableFor("ja"))).toEqual(["オルタネイト・ピッキング", "スウィープ・ピッキング"]);
    expect(namedBy("スウィープピッキング", ja, (x) => x, commandTableFor("ja"))).toEqual(["スウィープ・ピッキング"]);
    expect(namedBy("放四小节：乐句", ["四小节：乐句", "四小节十六分音符"], (x) => x, commandTableFor("zh-CN"))).toEqual(["四小节：乐句"]);
  });
});

describe("namedFacts (leg pg1): a long paste is bounded before the matcher sees it", () => {
  const timed = (f: () => unknown) => {
    const t0 = performance.now();
    const out = f();
    return { out, ms: performance.now() - t0 };
  };

  it("a 2,000-character Latin paste and a 500-character CJK paste return quickly; a short line is unchanged", async () => {
    const en = await loadAllPacks("en");
    const zh = await loadAllPacks("zh-CN");
    const enTable = commandTableFor("en");
    const zhTable = commandTableFor("zh-CN");
    namedFacts("warm the indexes", en, enTable);
    namedFacts("暖身", zh, zhTable);
    const sentence = `${en.map((p) => p.title).join(" and ")} please open the roll from the top on one string `;
    const latin = sentence.repeat(Math.ceil(2000 / sentence.length)).slice(0, 2000);
    const cjkWord = zh.map((p) => p.title).join("").replace(/\s/g, "");
    const cjk = cjkWord.repeat(Math.ceil(500 / cjkWord.length)).slice(0, 500);
    const a = timed(() => namedFacts(latin, en, enTable));
    const b = timed(() => namedFacts(cjk, zh, zhTable));
    console.log(`namedFacts: 2,000-char Latin ${a.ms.toFixed(1)} ms, 500-char CJK ${b.ms.toFixed(1)} ms`);
    // Measured on the loaded DGX with the bound: about 100 ms and 40 ms (without it, 132 ms and 2,776 ms).
    expect(a.ms).toBeLessThan(500);
    expect(b.ms).toBeLessThan(250);
    // What a long paste names is what its head names.
    expect(a.out).toEqual(namedFacts(namedHead(latin), en, enTable));
    expect(Array.from(namedHead(latin)).length).toBeLessThanOrEqual(NAMED_TYPED_CHARS);
    expect(namedHead(latin).split(" ").length).toBeLessThanOrEqual(NAMED_TYPED_WORDS);
    // A line inside the bound reaches the matcher as typed.
    const short = `find my edge on ${en[0].title}`;
    expect(namedHead(short)).toBe(short);
    expect(namedFacts(short, en, enTable).named).toEqual(namedBy(short, en, (p) => p.title, enTable).map((p) => p.title));
  });
});

describe("choiceContext", () => {
  const facts = {
    screen: "today",
    session: "none",
    grading: "on",
    minutes: 15,
    parts: ["Quarter notes on one string", "Downstrokes, then alternate", "The box, in A"],
    followed: ["Rhythm Foundations", "Alternate Picking", "Blues and Pentatonics"],
    jams: ["Blues in A", "Funk 90", "Slow rock"],
    presets: ["Warm-up 80", "Triplets 120", "Gallop"],
    possible: ["go_to", "open_path", "start_today", "set_minutes"],
  };

  it("states the facts as plain lines", () => {
    const text = choiceContext(facts);
    expect(text).toContain("Screen: today");
    expect(text).toContain("Today: 15 minutes");
    expect(text).toContain("Today's parts: 1. Quarter notes on one string; 2.");
    expect(text).toContain("Tools here: go_to, open_path, start_today, set_minutes");
  });

  it("names the Paths the words could name right after the tools, and nothing when there are none (leg c3bp)", () => {
    expect(choiceContext({ ...facts, named: [] })).toBe(choiceContext(facts));
    const text = choiceContext({ ...facts, named: ["Alternate Picking", "Sweep Picking"] });
    expect(text).toContain("Tools here: go_to, open_path, start_today, set_minutes\nPaths these words name: Alternate Picking; Sweep Picking\nToday's parts:");
  });

  it("says which saved jam is loaded, or none, after the Exercise; no line where it is not given (leg pg1)", () => {
    expect(choiceContext(facts)).not.toContain("Jam loaded");
    expect(choiceContext({ ...facts, screen: "jam", jamLoaded: "Funk 90" })).toContain("Screen: jam\nSession: none\nJam loaded: Funk 90\nGrading: on");
    expect(choiceContext({ ...facts, jamLoaded: null })).toContain("\nJam loaded: none\n");
  });

  it("names the Steps and the Exercises the words could name after the Paths, four at most and how many more (leg pg1)", () => {
    const possible = [...facts.possible, "open_step", "play_exercise"];
    const text = choiceContext({ ...facts, possible, named: ["A"], namedSteps: ["S1", "S2"], namedExercises: ["E1", "E2", "E3", "E4", "E5", "E6", "E7"] });
    expect(text).toContain("\nPaths these words name: A\nSteps these words name: S1; S2\nExercises these words name: E1; E2; E3; E4; and 3 more\nToday's parts:");
    expect(choiceContext({ ...facts, possible, namedSteps: [], namedExercises: [] })).toBe(choiceContext({ ...facts, possible }));
  });

  it("states a kind of name only beside a tool that resolves it (leg pg1)", () => {
    const text = choiceContext({ ...facts, named: ["A"], namedSteps: ["S1", "S2"], namedExercises: ["E1", "E2"] });
    expect(text).toContain("Paths these words name: A");
    expect(text).not.toContain("Steps these words name");
    expect(text).not.toContain("Exercises these words name");
    expect(choiceContext({ ...facts, possible: ["go_to"], named: ["A"] })).not.toContain("these words name");
  });

  it("never passes the worker's 450 tokens, whatever the titles", () => {
    const long = { ...facts, followed: Array.from({ length: 200 }, (_, i) => `学習パス ${i} 弦をまたぐオルタネイト・ピッキング`) };
    const text = choiceContext(long);
    expect(estimateTokens(text)).toBeLessThanOrEqual(CHOICE_CONTEXT_TOKENS);
    expect(text).toContain("Screen: today");
  });
});
