/**
 * The Path/Step pointer (leg w3-askoff), against the real packs: questions a
 * player types about a topic a Path teaches (phrased from the Paths' own
 * titles, not the off-eval set's lines, which stay the held-out measure), the
 * near-misses that must get no pointer, every Path's own title in all fifteen
 * languages, and the "Also" rules.
 */
import { beforeAll, describe, expect, it } from "vitest";
import type { PathDoc } from "../../paths/format";
import { loadAllPacks } from "../../session/packs";
import { ALSO_SHARE, matchPointer, matchPointers, notesOfQuery, notesOfText, pointerIndexFor, queryTerms, topicExample } from "./pointer";

const LNGS = ["en", "de", "es", "fr", "it", "ja", "ko", "nl", "pl", "pt-BR", "ru", "tr", "vi", "zh-CN", "zh-TW"] as const;

/** [question, the Path (or Paths that are as right), the Step's number where one is clearly the place]. */
const POSITIVE: ReadonlyArray<[string, string | string[], number?]> = [
  ["what is a triad", "triads", 1],
  ["how do i play a g chord", "first-chords", 4],
  ["how do I play an E minor chord", "first-chords", 1],
  ["how do I play a C chord", "first-chords", 3],
  ["teach me the D chord", "first-chords", 5],
  ["bar chords", "first-chords", 11],
  ["how do I strum", "first-chords"],
  ["strumming patterns", "first-chords", 7],
  ["offbeat strumming", "first-chords", 8],
  ["what is the gallop", "metal-rhythm", 5],
  ["reverse gallop", "metal-rhythm", 6],
  ["what is a chug", "metal-rhythm", 1],
  ["palm muting", "metal-rhythm"],
  ["power chords", "metal-rhythm", 2],
  ["fifth chords", "metal-rhythm", 2],
  ["what is tremolo picking", "metal-rhythm", 10],
  ["what is a pedal tone riff", "metal-rhythm", 11],
  ["how do I sweep pick", "sweep-picking"],
  ["what are inversions", "sweep-picking", 9],
  ["what are modes", "scales-and-modes"],
  ["what is dorian", "scales-and-modes", 13],
  ["what is mixolydian", "scales-and-modes", 14],
  ["what is the harmonic minor scale", "scales-and-modes", 8],
  ["what is the relative minor", "scales-and-modes", 5],
  ["teach me the major scale", "scales-and-modes", 1],
  ["how do I learn the notes on the neck", "know-the-neck"],
  ["what are the notes on the low e string", "know-the-neck", 1],
  ["how do I play a 12 bar blues", ["blues-pentatonics", "first-chords"]],
  ["how do I play the blues", "blues-pentatonics"],
  ["what's the blues scale", "blues-pentatonics", 7],
  ["how do I land my bends", "blues-pentatonics", 10],
  ["penta box", "blues-pentatonics", 1],
  ["what are guide tones", "blues-pentatonics", 22],
  ["how do I play the minor blues", "blues-pentatonics", 12],
  ["how to play sixths", "blues-pentatonics", 21],
  ["what is a call and response", ["blues-pentatonics", "classic-rock"]],
  ["how do I play double stops", "classic-rock", 8],
  ["how do I do string skipping", "shred", 9],
  ["what is economy picking", "shred", 10],
  ["speed bursts", ["alternate-picking", "shred"]],
  ["three notes per string", ["legato", "shred", "alternate-picking"]],
  ["how do I play funk", "funk-lines"],
  ["what is the pocket", "funk-lines", 13],
  ["what are arpeggios", "arpeggios-over-changes"],
  ["what is legato", "legato"],
  ["how do I do hammer-ons", "legato", 1],
  ["pull offs", "legato", 2],
  ["how does tapping work", "tapping"],
  ["how do I play rests", "rhythm-foundations", 3],
  ["what is a diminished chord", "triads", 17],
  ["what is the key of F", "chords-in-a-key", 6],
  ["how do I play in the key of E minor", "chords-in-a-key", 14],
];

/** Lines that must get NO pointer: about the player, the app, the Take, or nothing the Paths teach. */
const NEAR_MISS: readonly string[] = [
  "why is 90 slow?",
  "my fingers hurt",
  "my wrist hurts",
  "my hand is tired",
  "which guitar should I buy",
  "what strings should I buy",
  "what amp should I get",
  "how do I restring my guitar",
  "is my timing ok",
  "thanks",
  "thank you",
  "ok",
  "cool",
  "hello",
  "hi there",
  "good morning",
  "what's the weather",
  "what time is it",
  "tell me a joke",
  "who are you",
  "can you hear me",
  "why did I fail",
  "did I pass",
  "how did I do",
  "was I too fast?",
  "why was I late",
  "what was my score",
  "am i getting better",
  "how long should I practice",
  "how often should i practice",
  "how many minutes today",
  "I started yesterday",
  "I don't want to be graded",
  "turn off grading",
  "start recording",
  "delete my takes",
  "how do I record myself",
  "the click is too loud",
  "when is my next review",
  "set a reminder",
  "how do I change the theme",
  "is the app free",
  "go home",
  "open settings",
  "what next",
  "play it again",
  "undo that",
  "can you loop it later",
  "fingerpicking",
  "is 60 bpm too slow?",
  "skip it",
  "loop bar 4",
  "loop bars 1 to 2",
  "I only have ten minutes",
  "how do I tune the guitar",
  "tuning",
];

/** Near-misses in languages where search's bigrams or prefix stems could meet a title by chance. */
const NEAR_MISS_OTHER: Readonly<Record<string, readonly string[]>> = {
  de: ["Welche Gitarre soll ich kaufen?", "Wie ist das Wetter?", "Danke", "Meine Finger tun weh", "War mein Timing gut?", "Wie lange soll ich üben?", "Kannst du mich hören?"],
  ja: ["天気はどう？", "ありがとう", "指が痛い", "どのギターを買えばいい？", "タイミングは大丈夫？", "どれくらい練習すればいい？", "聞こえますか", "なぜ失敗したの"],
  "zh-CN": ["今天天气怎么样", "谢谢", "我的手指疼", "我应该买哪把吉他", "我的节奏还好吗", "我应该练习多久", "你能听到我吗", "我为什么失败了"],
};

const show = (q: string, paths: readonly PathDoc[], lng = "en") =>
  `${q} -> ${matchPointers(q, paths, lng).map((p) => `${p.pathId}/${p.step ?? "-"} ${p.score.toFixed(1)}`).join("; ") || "none"}`;

describe("the pointer, English", () => {
  let paths: PathDoc[];
  beforeAll(async () => {
    paths = await loadAllPacks("en");
  });

  it(`points ${POSITIVE.length} player questions at the Path (and Step) that teaches them`, () => {
    expect(POSITIVE.length).toBeGreaterThanOrEqual(40);
    const wrong: string[] = [];
    for (const [q, want, step] of POSITIVE) {
      const p = matchPointer(q, paths, "en");
      const ids = typeof want === "string" ? [want] : want;
      if (!p || !ids.includes(p.pathId) || (step !== undefined && p.step !== step)) wrong.push(show(q, paths));
    }
    expect(wrong).toEqual([]);
  });

  it(`gives no pointer for ${NEAR_MISS.length} near-misses`, () => {
    expect(NEAR_MISS.length).toBeGreaterThanOrEqual(40);
    const pointed = NEAR_MISS.filter((q) => matchPointers(q, paths, "en").length > 0).map((q) => show(q, paths));
    expect(pointed).toEqual([]);
  });

  it("quotes the Step's own goal byte for byte, and names the Path and Step", () => {
    const p = matchPointer("what is the gallop", paths, "en")!;
    const path = paths.find((x) => x.id === p.pathId)!;
    const step = path.steps.find((s) => s.order === p.step)!;
    expect(p).toMatchObject({ kind: "step", pathTitle: path.title, stepTitle: step.title, quote: step.goal });
  });

  it("a Path's title matched is the Path, at the Step that introduces it, not a later Step that repeats the word", () => {
    const p = matchPointer("what is a triad", paths, "en")!;
    expect(p.kind).toBe("path");
    expect(p.pathId).toBe("triads");
    expect(p.step).toBe(1);
    // Step 18 "The chords you know are triads" names only what the Path's title already does.
    expect(matchPointers("what is a triad", paths, "en").some((x) => x.pathId === "triads" && x.step === 18)).toBe(false);
  });

  it("a Step whose title adds to its Path's is the Step: chords in the key of G", () => {
    expect(matchPointer("chords in the key of G", paths, "en")).toMatchObject({ kind: "step", pathId: "chords-in-a-key", step: 10 });
  });

  it("an Also passes the floor, scores at least 0.6 of the first, and is never another place in the same Path", () => {
    for (const [q] of POSITIVE) {
      const all = matchPointers(q, paths, "en");
      expect(all.length).toBeLessThanOrEqual(3);
      for (const also of all.slice(1)) expect(also.score).toBeGreaterThanOrEqual(all[0].score * ALSO_SHARE);
      expect(new Set(all.map((p) => p.pathId)).size).toBe(all.length);
    }
  });

  it("nothing for empty text, no packs, or only question words", () => {
    expect(matchPointers("", paths, "en")).toEqual([]);
    expect(matchPointers("what is", paths, "en")).toEqual([]);
    expect(matchPointers("power chords", [], "en")).toEqual([]);
    expect(matchPointers("power chords", null, "en")).toEqual([]);
  });

  it("builds the index once per packs array and language", () => {
    expect(pointerIndexFor(paths, "en")).toBe(pointerIndexFor(paths, "en"));
    expect(pointerIndexFor([...paths], "en")).not.toBe(pointerIndexFor(paths, "en"));
  });

  it("topicExample: the first Path in Paths order, not followed, whose title finds itself", () => {
    const first = paths[0];
    expect(topicExample(paths, [], "en")).toBe(first.title);
    expect(topicExample(paths, [first.id], "en")).toBe(paths[1].title);
    expect(topicExample(paths, paths.map((p) => p.id), "en")).toBeNull();
    expect(topicExample(null, [], "en")).toBeNull();
  });
});

describe("English words the matcher reads", () => {
  it("note names in a question: key of G, a G chord, E minor; never the article", () => {
    expect(notesOfQuery("chords in the key of G")).toEqual(["♪g"]);
    expect(notesOfQuery("how do i play a g chord")).toEqual(["♪g"]);
    expect(notesOfQuery("E minor")).toEqual(["♪e"]);
    expect(notesOfQuery("what is a major scale")).toEqual([]);
    expect(notesOfQuery("how do i bend a string")).toEqual([]);
    expect(notesOfQuery("I'd like to play")).toEqual([]);
  });

  it("note names in the Paths' text: a capital letter, the article A left out", () => {
    expect(notesOfText("The key of G, in full")).toEqual(["♪g"]);
    expect(notesOfText("A and E, and a second set of three chords")).toEqual(["♪a", "♪e"]);
    expect(notesOfText("A tune over the open E")).toEqual(["♪e"]);
    expect(notesOfText("A chord as a line")).toEqual([]);
  });

  it("player words: barre, penta, palm muting, offbeat, hammer-ons; question words and generic words out", () => {
    expect(queryTerms("palm muting", "en").terms).toEqual(expect.arrayContaining(["palm", "mut"]));
    expect(queryTerms("penta box", "en").terms).toContain("pentatonic");
    expect(queryTerms("how do i play off the beat", "en").terms).toEqual(expect.arrayContaining(["between", "beat"]));
    expect(queryTerms("how do hammer ons work", "en").terms).toEqual(["hammer"]);
    expect(queryTerms("how long should I practice", "en").terms).not.toContain("long");
    const { terms, generic } = queryTerms("is 60 bpm too slow", "en");
    expect(terms.every((t) => generic.has(t))).toBe(true);
  });
});

describe.each(LNGS)("the pointer in %s", (lng) => {
  let paths: PathDoc[];
  beforeAll(async () => {
    paths = await loadAllPacks(lng);
  });

  it("every Path's own title typed alone finds that Path first", () => {
    const missed = paths.filter((p) => matchPointer(p.title, paths, lng)?.pathId !== p.id).map((p) => show(p.title, paths, lng));
    expect(missed).toEqual([]);
  });

  it("topicExample is a Path title", () => {
    expect(paths.map((p) => p.title)).toContain(topicExample(paths, [], lng));
  });

  const misses = NEAR_MISS_OTHER[lng];
  if (misses) {
    it(`gives no pointer for ${misses.length} near-misses`, () => {
      expect(misses.filter((q) => matchPointers(q, paths, lng).length > 0).map((q) => show(q, paths, lng))).toEqual([]);
    });
  }
});
