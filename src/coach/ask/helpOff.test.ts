/**
 * The looser English help matcher, model off (leg w3-askoff): questions the
 * strict matcher (`helpMatch.ts`) leaves, near-misses that must stay with the
 * cards, the router or the pointer, and every entry reachable.
 */
import { describe, expect, it } from "vitest";
import { HELP, type HelpId } from "./help";
import { matchHelp } from "./helpMatch";
import { matchHelpOff } from "./helpOff";

const POSITIVE: ReadonlyArray<[string, HelpId]> = [
  ["what is a path", "screen.paths"],
  ["what are paths", "screen.paths"],
  ["what is a course", "screen.paths"],
  ["how do I choose a path", "screen.paths"],
  ["how long is today", "screen.today"],
  ["how many minutes is today", "screen.today"],
  ["how do I change the tempo", "word.rung"],
  ["how can I set the speed", "word.rung"],
  ["how do i slow it down", "word.rung"],
  ["what are the slower and faster buttons", "word.rung"],
  ["what is the tempo ladder", "word.rung"],
  ["what's a rung?", "word.rung"],
  ["what is an attempt", "word.take"],
  ["what does a take mean", "word.take"],
  ["how do I pass", "word.passMark"],
  ["what do I need to pass", "word.passMark"],
  ["how does the metronome work", "screen.metronome"],
  ["what does the metronome do", "screen.metronome"],
  ["how do I use the drill screen", "screen.drill"],
  ["what is a backing track", "screen.jam"],
  ["can I load a guitar pro file", "screen.songs"],
  ["where are the settings", "screen.settings"],
  ["what is the coach model", "screen.modelSelector"],
  ["how do I subscribe to a path", "screen.path"],
  ["what is find my edge", "screen.step"],
  ["what are technique notes", "screen.step"],
  ["how do I see my stats", "screen.progress"],
  ["what is the notebook for", "word.notebook"],
  ["how does the count in work", "word.countIn"],
  ["why do exercises come back", "word.review"],
  ["what is spaced repetition", "word.review"],
  ["how do I turn off grading", "word.grading"],
  ["what does unfair mean", "word.notFair"],
  ["how do i skip ahead", "word.testOut"],
  ["what are variations", "word.variant"],
  ["what is a warm up for", "word.warmUp"],
  ["what is looping", "word.loop"],
  ["how do I make my own exercises", "word.myExercises"],
  ["what are tool runs", "word.toolRuns"],
  ["what is a benchmark", "word.benchmark"],
  ["why is it parked", "word.parked"],
  ["what is clean speed", "word.cleanTempo"],
  ["what is the ask panel", "screen.ask"],
  ["what is a setlist", "screen.setlist"],
  ["what is a level", "word.level"],
  ["what are steps", "word.step"],
  ["what is listen mode", "word.listen"],
  ["what is the tools tab for", "screen.tools"],
  ["what is the session recap", "screen.sessionRecap"],
  ["what is the result screen", "screen.sessionResult"],
  ["what is watch mode", "screen.sessionReady"],
  ["what is a timed block", "screen.sessionTimed"],
];

const NEAR_MISS: readonly string[] = [
  "what does 85% even mean",
  "why did I fail",
  "did I pass",
  "was I too fast?",
  "what is my clean tempo",
  "why was my take graded so low",
  "what is bpm",
  "how do i play off the beat",
  "what are the steps to play a barre chord",
  "how do I play with the band",
  "how do I play songs faster",
  "what should I practice today",
  "how do I loop bar 2 in this song",
  "metronome",
  "slower",
  "open progress",
  "the click is too loud",
  "thanks",
  "my fingers hurt",
  "what is a triad",
  "how do I tune my guitar",
  "what is the difference between paths and steps",
  "which guitar should i buy",
  "is 60 bpm too slow?",
];

describe("matchHelpOff", () => {
  it.each(POSITIVE)("%s → %s", (text, id) => {
    expect(matchHelpOff(text)).toBe(id);
  });

  it("takes what the strict matcher leaves (most of the table)", () => {
    const left = POSITIVE.filter(([text]) => matchHelp(text) === null);
    expect(left.length).toBeGreaterThanOrEqual(25);
  });

  it.each(NEAR_MISS)("%s → nothing", (text) => {
    expect(matchHelpOff(text)).toBeNull();
  });

  it("this screen is the screen on view, and nothing without one", () => {
    expect(matchHelpOff("what does this screen do", { here: "screen.sessionResult" })).toBe("screen.sessionResult");
    expect(matchHelpOff("what is this page", { here: "screen.path" })).toBe("screen.path");
    expect(matchHelpOff("where am i?", { here: "screen.today" })).toBe("screen.today");
    expect(matchHelpOff("what is this page")).toBeNull();
  });

  it("every help entry is reachable", () => {
    const reached = new Set(POSITIVE.map(([, id]) => id));
    // The running Take's screen: Ask is closed during a Take, so only "this screen" (its names are too common alone).
    const byHere: HelpId[] = ["screen.sessionTake"];
    for (const id of byHere) {
      if (!reached.has(id)) expect(matchHelpOff("what does this screen do", { here: id })).toBe(id);
    }
    expect(HELP.every((e) => reached.has(e.id) || byHere.includes(e.id))).toBe(true);
  });
});
