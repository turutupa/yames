/**
 * The model-off sentence rules (leg w3-askoff): the complaints, the bare
 * start, "what next", Today's "what should I do" and "how do I get better",
 * and the near-misses that must stay with the cards or get nothing.
 */
import { describe, expect, it } from "vitest";
import { COMMAND_TABLES, commandTableFor } from "./commandTable";
import { matchCard } from "./match";
import { matchOffRule, isStartVerbAlone, type OffFacts, type OffRule } from "./offRules";

const READY: OffFacts = { place: "sessionReady", tempoSettable: true };
const TODAY: OffFacts = { place: "today", tempoSettable: false };

const POSITIVE: ReadonlyArray<[string, OffRule["kind"], ("slower" | "faster")?]> = [
  ["this is too fast", "tempo", "slower"],
  ["too fast", "tempo", "slower"],
  ["its too fast for me", "tempo", "slower"],
  ["it's way too fast", "tempo", "slower"],
  ["This is too fast!", "tempo", "slower"],
  ["slow it down", "tempo", "slower"],
  ["can you slow it down", "tempo", "slower"],
  ["could you slow it down please", "tempo", "slower"],
  ["how do I slow it down", "tempo", "slower"],
  ["too slow", "tempo", "faster"],
  ["this is too slow", "tempo", "faster"],
  ["speed it up", "tempo", "faster"],
  ["can you speed it up", "tempo", "faster"],
  ["start", "start"],
  ["start the take", "start"],
  ["start take", "start"],
  ["go", "start"],
  ["lets go", "start"],
  ["let's go", "start"],
  ["begin", "start"],
  ["play", "start"],
  ["ok start", "start"],
  ["what next", "next"],
  ["what now", "next"],
  ["next?", "next"],
  ["what do I do now", "next"],
  ["now what", "next"],
  ["what should I do", "begin"],
  ["what should I learn", "begin"],
  ["what should I practice today", "begin"],
  ["what should i practise", "begin"],
  ["where do I start", "begin"],
  ["where should I begin", "begin"],
  ["what do I do first", "begin"],
  ["how do I get faster", "try"],
  ["how do I get better at this", "try"],
  ["how can I improve this", "try"],
  ["how can i improve", "try"],
  ["how do i play this better", "try"],
  ["why did I fail", "whyFail"],
  ["why did I fail that", "whyFail"],
  ["what went wrong", "whyFail"],
  ["loop the bars i messed up", "loopSlipped"],
  ["loop where I slipped", "loopSlipped"],
  ["go back to 70", "backTo"],
  ["back to 70 bpm", "backTo"],
  ["back to today", "backTo"],
  ["go back to the paths", "backTo"],
];

const NEAR_MISS: readonly string[] = [
  "is 60 bpm too slow?",
  "why so fast",
  "why is it so slow",
  "I was too fast yesterday",
  "was I too fast?",
  "was that too fast",
  "can you loop it later",
  "start recording",
  "start?",
  "go?",
  "I started yesterday",
  "play the G chord",
  "play alternate picking",
  "start alternate picking",
  "don't start",
  "go to progress",
  "go back",
  "back to work",
  "I went back to 70 yesterday",
  "why did I start",
  "loop it later",
  "slower",
  "faster",
  "60 bpm",
  "any tips",
  "what should I try",
  "what's next",
  "what do i do next",
  "my fingers hurt",
  "how do I play a barre chord",
  "how fast should I play",
  "what is a triad",
  "thanks",
];

describe("matchOffRule", () => {
  it.each(POSITIVE)("%s → %s", (text, kind, direction) => {
    const rule = matchOffRule(text, READY);
    expect(rule?.kind).toBe(kind);
    if (direction) expect(rule).toMatchObject({ direction, offer: true });
  });

  it.each(NEAR_MISS)("%s → nothing", (text) => {
    expect(matchOffRule(text, READY)).toBeNull();
    expect(matchOffRule(text, TODAY)).toBeNull();
  });

  it("\"back to\" names a tempo or a screen", () => {
    expect(matchOffRule("go back to 70", READY)).toEqual({ kind: "backTo", bpm: 70 });
    expect(matchOffRule("back to Today", READY)).toEqual({ kind: "backTo", screen: "today" });
    expect(matchOffRule("back to progress", READY)).toEqual({ kind: "backTo", screen: "progress" });
  });

  it("a complaint offers the tempo change only where the tempo can be set", () => {
    expect(matchOffRule("this is too fast", TODAY)).toEqual({ kind: "tempo", direction: "slower", offer: false });
    expect(matchOffRule("too slow", { place: "sessionResult", tempoSettable: true })).toEqual({ kind: "tempo", direction: "faster", offer: true });
  });

  it("takes none of the forms the cards already answer (PLAN_NEXT, TRY)", () => {
    for (const [text] of POSITIVE) expect(matchCard(text), text).toBeNull();
  });
});

describe("isStartVerbAlone", () => {
  it("is each table's own start verb typed alone, in every language", () => {
    for (const [lng, table] of Object.entries(COMMAND_TABLES)) {
      for (const verb of table.verbs.start) expect(isStartVerbAlone(verb, table), `${lng} ${verb}`).toBe(true);
    }
  });

  it("polite words and punctuation around it are fine", () => {
    expect(isStartVerbAlone("start please", commandTableFor("en"))).toBe(true);
    expect(isStartVerbAlone("Start!", commandTableFor("en"))).toBe(true);
    expect(isStartVerbAlone("bitte starten", commandTableFor("de"))).toBe(true);
    expect(isStartVerbAlone("开始！", commandTableFor("zh-CN"))).toBe(true);
    expect(isStartVerbAlone("スタート。", commandTableFor("ja"))).toBe(true);
  });

  it("never a verb with something after it, or another language's verb", () => {
    expect(isStartVerbAlone("start recording", commandTableFor("en"))).toBe(false);
    expect(isStartVerbAlone("play the G chord", commandTableFor("en"))).toBe(false);
    expect(isStartVerbAlone("starte die Aufnahme", commandTableFor("de"))).toBe(false);
    expect(isStartVerbAlone("开始录音", commandTableFor("zh-CN"))).toBe(false);
    expect(isStartVerbAlone("start", commandTableFor("ja"))).toBe(false);
    expect(isStartVerbAlone("start", null)).toBe(false);
    // A question is never the bare start.
    expect(isStartVerbAlone("start?", commandTableFor("en"))).toBe(false);
    expect(isStartVerbAlone("开始？", commandTableFor("zh-CN"))).toBe(false);
  });
});
