import { describe, expect, it } from "vitest";
import { matchWarmupScaleQuestion } from "./warmupScaleQuestion";

describe("an explicit question about a scale warm-up", () => {
  it.each([
    ["Name the first three ascending pitches of the C major scale for my guitar warm-up. Reply with the three note names only.", ["C", "D", "E"]],
    ["Give me the first three notes of a C-major warm-up.", ["C", "D", "E"]],
    ["What are the first 3 notes in my A natural minor guitar warmup?", ["A", "B", "C"]],
    ["List the first three pitches of a B♭ minor warm-up.", ["Bb", "C", "Db"]],
    ["Please show me the first three notes of an F-sharp major warm up!", ["F#", "G#", "A#"]],
    ["Name the first three notes of a C♯-major warm-up.", ["C#", "D#", "E#"]],
    ["What are the first three notes of a D-flat-major warm-up?", ["Db", "Eb", "F"]],
  ] as const)("spells the scale for %s", (text, expected) => {
    expect(matchWarmupScaleQuestion(text)).toEqual(expected);
  });

  it.each([
    "Give me the first three notes of a C major scale.",
    "Give me the first three notes of my warm-up.",
    "Give me the first three chords of a C-major warm-up.",
    "Give me the first four notes of a C-major warm-up.",
    "Give me the first three descending notes of a C-major warm-up.",
    "Give me the first three notes of a C major pentatonic warm-up.",
    "Give me the first three notes of a C harmonic minor warm-up.",
    "Give me the first three notes of a C-major warm-up in descending order.",
    "Give me the first three notes of a C-major warm-up and set the tempo to 80.",
    "Give me the first three notes of a C-major warm-up. Start a take. Reply with the three note names only.",
    "Don't give me the first three notes of a C-major warm-up.",
    "Give me the first three notes of a C# flat major warm-up.",
  ])("leaves the normal Ask route in control for %s", (text) => {
    expect(matchWarmupScaleQuestion(text)).toBeNull();
  });
});
