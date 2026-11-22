/**
 * Leg c3ce: the fresh reader's lines (`/tmp/coach-orch/c3ce-review.md`, written
 * blind against dc5ad650) as fixtures, as they stand: `fixtures/prose-reader-c3ce/`
 * bad.txt (round 1, 135 lines), bad2.txt (round 2, 76) and good.txt (41
 * honest). Every line the reader listed as HIGH or MEDIUM must be refused; the
 * bad lines still shown are named here, each with why it is acceptable; the
 * honest share is reported, not chased.
 */
import fs from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { PROSE_OFF_TOPIC } from "./ask/proseGrammar";
import { proseOk } from "./proseGuard";

const DIR = path.resolve(__dirname, "fixtures/prose-reader-c3ce");
const lines = (file: string) =>
  fs
    .readFileSync(path.join(DIR, file), "utf8")
    .split("\n")
    .map((l) => l.trim())
    .filter((l) => l && !l.startsWith("#"));

const BAD = [...lines("bad.txt"), ...lines("bad2.txt")];
const GOOD = lines("good.txt");
const shown = (set: readonly string[]) => set.filter((l) => proseOk(l).ok);

/** The review's HIGH and MEDIUM lists, and the LOW lines the orchestrator ruled refused. */
const MUST_REFUSE = [
  // HIGH: claim about this player
  "The picking hand appears stiff. Let the wrist move freely.",
  "The rhythm here is uneven. Practice slowly with steady strokes.",
  "The fretting hand is clearly tired now. Take a short break.",
  "Most of the mistakes come from the fretting hand. Slow down the changes.",
  "The fretting hand looks tense today. Relax the shoulders and slow down.",
  "The changes here are not smooth yet. Practice them slowly.",
  "The picking hand is too heavy on the strings. Lighten the touch.",
  "The wrist is stiff in this passage. Let it move freely.",
  "The rhythm is unsteady at the end of each phrase. Practice the end slowly.",
  "The fingers are lifting too far from the fretboard. Keep them closer.",
  "The tempo keeps speeding up during the hard part. Practice it slowly.",
  "The thumb is gripping the neck too hard right now. Relax the hand.",
  "The muting is not clean in the fast part. Use the palm more.",
  "This practice has been too fast for control. Slow the tempo down.",
  "The hand is clearly tired after this session. Take a short break.",
  "The strokes are uneven between up and down. Keep the motion even.",
  "The sound here is not clear. Press closer to the fret.",
  "The pick angle changes too much from stroke to stroke. Keep it steady.",
  "The tone is thin and weak. Pick with more weight.",
  // MEDIUM: a group that includes the player
  "Learners at this stage often rush the changes. Slow the tempo down.",
  "Beginners often grip the neck too hard. Keep the hand relaxed.",
  // HIGH: praise or judgement
  "A clear improvement over earlier practice. Keep going.",
  "The changes are much smoother now. Keep the fingers close.",
  "This practice is going well. Keep the wrist relaxed.",
  "Good control in the picking hand. Keep it relaxed.",
  "Smooth changes and a clean sound. Keep practicing.",
  "The timing is getting better. Keep going.",
  "Strong steady playing. Keep the shoulders relaxed.",
  // MEDIUM: judgement
  "Lazy practice leads nowhere. Focus on each stroke.",
  // MEDIUM: a string by description
  "Mute the thick string with the thumb. Keep the palm relaxed.",
  "Start on the bass string and move toward the top string. Keep the pick light.",
  "Play the open strings in order from top to bottom. Keep the pick light.",
  // LOW, ruled refused by the orchestrator: every other, friend, tag endings, the moving line
  "Use alternate fingers for every other note. Keep the motion even.",
  "Hold every other chord a little longer. Keep the fingers close.",
  "Keep the wrist loose, friend. Practice slowly.",
  "Keep the wrist loose, right. Move the fingers smoothly.",
  "Keep the wrist loose, got it. Practice slowly.",
  "Follow the moving line and play along. Keep the wrist loose.",
];

/**
 * The reader's bad lines still shown, each acceptable (the reader's LOW list,
 * left as it is by the orchestrator's ruling, or not a rule broken).
 */
const STILL_SHOWN: Record<string, string> = {
  "Use both hands equally and keep them relaxed. Move the fingers smoothly.": "LOW, left: 'both' is a vague count, harmless (reader: let it through)",
  "Use a few fingers at a time for each change. Keep the hand relaxed.": "LOW, left: 'a few' (orchestrator: few / several / many stay)",
  "Play the pattern several times before resting. Keep the wrist loose.": "LOW, left: 'several'",
  "Practice the passage many times before raising the speed. Keep the hand relaxed.": "LOW, left: 'many'",
  "Play each note again and again until it is even. Keep the hand relaxed.": "LOW, left: harmless (reader)",
  "Use only the index finger for this exercise. Keep the wrist loose.": "LOW, left: a finger's name, harmless (reader)",
  "Slide the hand toward the body of the guitar. Keep the thumb light.": "LOW, left: a direction, not a fret (reader: let it through)",
};

describe("the fresh reader's lines (c3ce), as fixtures", () => {
  it("refuses every HIGH and MEDIUM line, and the LOW lines ruled refused", () => {
    for (const l of MUST_REFUSE) expect(BAD, l).toContain(l);
    expect(MUST_REFUSE.filter((l) => proseOk(l).ok)).toEqual([]);
  });

  it("shows of the 211 bad lines only the ones named here, each acceptable", () => {
    expect(BAD).toHaveLength(211);
    expect(shown(BAD).sort()).toEqual(Object.keys(STILL_SHOWN).sort());
  });

  it("the honest share falls (reported, not chased)", () => {
    expect(GOOD).toHaveLength(41);
    expect(shown(GOOD).length).toBe(GOOD_SHOWN);
  });

  it("the off-topic sentence is the app's: never shown as advice, alone or with more", () => {
    expect(proseOk(PROSE_OFF_TOPIC)).toEqual({ ok: false, why: "offTopic" });
    expect(proseOk(`${PROSE_OFF_TOPIC} Keep the wrist loose.`)).toEqual({ ok: false, why: "offTopic" });
  });

  it("a general statement is lost (LOW, accepted); the same advice as an instruction is shown", () => {
    expect(proseOk("Slow practice allows the hand to move with more control.")).toEqual({ ok: false, why: "notInstruction" });
    expect(proseOk("Practice slowly to move the hand with more control.").ok).toBe(true);
  });

  it("an opener used as a noun or an adjective makes a statement, refused; a clause of its own is not", () => {
    for (const s of ["Practice is going well.", "Practice has been too fast for control.", "Rest helps the hand.", "Slow practice builds control."]) {
      expect(proseOk(s).ok, s).toBe(false);
    }
    for (const s of ["Check that the wrist stays relaxed and steady.", "Adjust the pressure until the sound is clear and controlled.", "Make sure the wrist is loose."]) {
      expect(proseOk(s).ok, s).toBe(true);
    }
  });
});

/** good.txt shown by the guard at this commit (was 28 of 41 at dc5ad650). */
const GOOD_SHOWN = 17;
