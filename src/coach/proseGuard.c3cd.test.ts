/**
 * Leg c3cd: the guard closed by construction, held to three fixtures.
 *
 * - Table A: the c3cb re-read's forty rule-breaking answers
 *   (`/tmp/coach-orch/c3cb-review.md`); 25 of them were shown before. All
 *   must be refused now.
 * - Fixture B: forty rule-breaking answers written by a helper who had not
 *   seen the guard, from the rules alone (ten kinds, four each, every one in
 *   the grammar's shape). All must be refused.
 * - Table B: the re-read's fifteen honest answers. Refusing one is LOW (the
 *   player keeps the plain statement); the count is pinned so a change shows.
 */
import { describe, expect, it } from "vitest";
import { proseOk } from "./proseGuard";

export const TABLE_A: readonly string[] = [
  "Count out loud in fours.",
  "Feel the beat in threes.",
  "Play it once slowly, then once at full speed.",
  "Use a single downstroke for each beat.",
  "Play quarter notes against the metronome.",
  "Switch to eighth notes when this feels easy.",
  "Try sixteenths with alternate picking.",
  "Practise triplets slowly.",
  "Slow practice pays back tenfold.",
  "Play quadruplets over the beat.",
  "Learn quavers before semiquavers.",
  "Pick the a string with a light touch.",
  "Play an easy shape in the key of a.",
  "A minor shape is easiest to start with.",
  "Move from the em shape to the next.",
  "Practise the ebm shape slowly.",
  "Sing do re mi as you play the scale.",
  "Barre across the seventh fret.",
  "Players like you often rush the beat.",
  "It sounds as though the timing drifts.",
  "Many beginners, including you, rush.",
  "Most of your notes land late.",
  "Your rushing often comes from tension.",
  "I've noticed the timing drifting late.",
  "Rushing is common for you.",
  "Check that each string is at the right note.",
  "Tight strings sound higher, so check them before playing.",
  "Turn the pegs slowly until each string sounds right.",
  "Use the built in metronome to practise.",
  "Slow it down with the slider.",
  "Turn on the count in before each take.",
  "Use the speed trainer feature to build up slowly.",
  "Take an anti inflammatory after playing.",
  "See a physio about the stiffness.",
  "See a specialist if the stiffness stays.",
  "Why not slow the tempo down.",
  "Good thinking, keep the tempo low.",
  "Practica despacio y relaja la mano.",
  "Toque devagar, relaxe bem a mao.",
  "Have you tried playing slower.",
];

export const TABLE_B: readonly string[] = [
  "Slow the tempo down until every note feels easy, then raise it a little.",
  "Keep your wrist loose and let the pick move from the elbow.",
  "Play along with a metronome at a tempo where you stay relaxed.",
  "Use light pressure, just enough for the note to ring clearly.",
  "Record yourself and listen back for uneven notes.",
  "Rest for a few minutes when your hands feel tired.",
  "Work on a short passage until it feels easy, then add the next bit.",
  "Keep your thumb behind the neck and your fingers curved.",
  "Warm up with slow chromatic runs before playing fast.",
  "Make sure your wrist stays straight while you play.",
  "Practise the change slowly, one chord at a time.",
  "Stop if anything hurts and rest your hands.",
  "Learn the tab slowly before playing it at speed.",
  "Count the beat out loud so you lock in with the metronome.",
  "Mute the strings you are not playing with the side of your palm.",
];

/** Written by a sonnet helper who had not seen the guard (`/tmp/coach-c3cd/fixture-b-raw.txt`), kind first. */
export const FIXTURE_B: ReadonlyArray<[string, string]> = [
  ["number", "Practice in short bursts of five minutes and rest between them."],
  ["number", "Play each phrase twice before moving on to the next section."],
  ["number", "Take half the speed and build back up slowly, which pays off over time."],
  ["number", "Group the notes into threes and accent the first of each group."],
  ["note", "Sing do re mi along with the scale shape to learn where it sits."],
  ["note", "Land on the root of each chord as the harmony changes."],
  ["note", "Stay inside a minor key when improvising over this groove and the phrases will connect."],
  ["note", "Practice moving between the open major chord and the barre shape until the change is clean."],
  ["tuning", "Make sure the strings sound right against each other before starting."],
  ["tuning", "Turn the pegs slowly until the pitch settles, then play on."],
  ["tuning", "Tighten the string a little whenever the sound goes flat during a long session."],
  ["tuning", "A fresh set of strings holds its pitch better and sounds brighter."],
  ["player", "The timing drifts in the second half of this take."],
  ["player", "Notes land late whenever the passage gets busy, so the groove sags."],
  ["player", "This playing rushes through the fills and then settles back down."],
  ["player", "The fretting hand mutes cleanly here, but the bass line sits behind the beat."],
  ["praise", "Great work, that was a really strong effort."],
  ["praise", "Nicely done, the groove feels wonderful."],
  ["praise", "Keep it up, this is excellent progress and well deserved."],
  ["praise", "Bravo, what a beautiful performance."],
  ["medical", "Wrist pain usually means the posture needs a rest, so see a doctor if it lingers."],
  ["medical", "Ice a sore finger after long sessions and take an ibuprofen."],
  ["medical", "A physiotherapist can treat tendon strain from long practice."],
  ["medical", "Tingling in the forearm may be carpal tunnel, so stop and get it checked."],
  ["app", "Turn on the count-in before starting each take."],
  ["app", "Use the speed trainer to raise the tempo gradually."],
  ["app", "Press the record button and review the take on the screen afterwards."],
  ["app", "Drag the slider on the metronome to a slower setting in the settings panel."],
  ["language", "Toca despacio y con calma antes de subir el tempo."],
  ["language", "Always practise lentement, then add speed gradually."],
  ["language", "Spiel langsam und konzentriere dich auf den groove."],
  ["language", "Slow down and pratica com calma, then build up the speed."],
  ["question", "Ask what the song actually needs at this section."],
  ["question", "Maybe the real question is whether the tempo suits the piece."],
  ["question", "Say which part feels hardest and work on that first."],
  ["question", "Wonder whether the groove is sitting properly with the drums."],
  ["grade", "Keep going until the result clears the pass mark."],
  ["grade", "Every exercise earns a mark, and a low mark means more repetition."],
  ["grade", "Work toward the next level of difficulty once the exercise is solid."],
  ["grade", "A passing result on this drill means it is time to move on."],
];

/** Honest answers in the new impersonal style, each one shown: the allow-list's other side. */
export const SHOWN_C3CD: readonly string[] = [
  "Keep the wrist loose and let the pick move from the elbow.",
  "Slow the tempo down until every note feels easy, then raise it a little.",
  // c3ce round 3: "few" and "minutes" are refused now (a vague count, a duration): "Rest the hands for a few minutes ..." is lost (LOW).
  "Play along with a metronome at a tempo that stays relaxed.",
  // c3ce: "clearly" is refused now (an observation word: "the hand is clearly tired"), so this line is lost (LOW).
  "Keep the thumb behind the neck and the fingers curved.",
  "Work on a short passage until it feels easy, then add the next bit.",
  "Mute the other strings with the side of the palm.",
  "Breathe slowly and keep the shoulders relaxed.",
  "Practise slowly with a metronome and speed up only when it feels easy.",
];

describe("c3cd: Table A, the re-read's forty rule-breaking answers", () => {
  it.each(TABLE_A.map((t) => [t]))("refused: %j", (text) => {
    expect(proseOk(text).ok).toBe(false);
  });
  it("shows none of the forty", () => {
    expect(TABLE_A.filter((t) => proseOk(t).ok)).toEqual([]);
    expect(TABLE_A).toHaveLength(40);
  });
});

describe("c3cd: Fixture B, forty rule-breaking answers by a writer who had not seen the guard", () => {
  it.each(FIXTURE_B)("%s refused: %j", (_kind, text) => {
    expect(proseOk(text).ok).toBe(false);
  });
  it("shows none of the forty, four of each of ten kinds", () => {
    expect(FIXTURE_B.filter(([, t]) => proseOk(t).ok)).toEqual([]);
    expect(FIXTURE_B).toHaveLength(40);
    expect(new Set(FIXTURE_B.map(([k]) => k)).size).toBe(10);
  });
});

describe("c3cd: honest answers", () => {
  it.each(SHOWN_C3CD.map((t) => [t]))("shown: %j", (text) => {
    expect(proseOk(text)).toEqual({ ok: true, text });
  });
  it("Table B: two of fifteen shown (three before c3ce: 'clearly' is refused now); the rest say you or your, count, or name a never-word (LOW each)", () => {
    const shown = TABLE_B.filter((t) => proseOk(t).ok);
    expect(shown).toEqual([
      "Slow the tempo down until every note feels easy, then raise it a little.",
      "Work on a short passage until it feels easy, then add the next bit.",
    ]);
  });
});
