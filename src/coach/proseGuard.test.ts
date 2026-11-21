/**
 * The prose guard (leg c3c), by table, written by hand. False positives are
 * acceptable, false negatives are not: every "rejected" row is a text that
 * must never be shown as general advice.
 */
import { describe, expect, it } from "vitest";
import { asksAboutPain, namesANote, proseOk, sentencesOf, type ProseRejection } from "./proseGuard";

const REJECTED: ReadonlyArray<[string, ProseRejection]> = [
  // Digits, in any script.
  ["Set the metronome to 60 and climb slowly.", "digit"],
  ["Practise for 20 minutes a day.", "digit"],
  ["Try 16th notes on one string.", "digit"],
  ["Play C7 and resolve it.", "digit"],
  ["Work up to ١٢٠ beats a minute.", "digit"],
  ["Use a 3-note-per-string pattern.", "digit"],
  ["Start at 80% of your top speed.", "digit"],
  // Numbers spelt out, and their units.
  ["Start at sixty beats a minute.", "numberWord"],
  ["Play at half speed first.", "numberWord"],
  ["Give it three weeks.", "numberWord"],
  ["Aim for a hundred clean repeats.", "numberWord"],
  ["Slow the click by ten percent.", "numberWord"],
  ["Lower the bpm until it is clean.", "numberWord"],
  ["Resolve the V to the I.", "numberWord"],
  ["Play a ii V I in every key.", "numberWord"],
  // Note and chord names.
  ["Mute the low E string with your thumb.", "noteName"],
  ["Hold a C and let it ring.", "noteName"],
  ["Play Am7 slowly.", "digit"],
  ["Play Am slowly.", "noteName"],
  ["Start on A minor.", "noteName"],
  ["Start on a minor scale shape.", "noteName"],
  ["Try a major scale with a drone.", "noteName"],
  ["The key of A is friendly.", "noteName"],
  ["Bend up to F# and hold it.", "noteName"],
  ["Use Bb as the root.", "noteName"],
  ["Use B♭ as the root.", "noteName"],
  ["Play C-sharp on the next fret.", "noteName"],
  ["Lock the A-string with your palm.", "noteName"],
  ["Practise Cmaj and Gsus slowly.", "noteName"],
  ["Switch between Cs and Gs.", "noteName"],
  ["Move from D/F# to G.", "noteName"],
  ["Rest on the e string.", "noteName"],
  ["Pluck the b string lightly.", "noteName"],
  ["Play a flat on the third string.", "noteName"],
  ["It is in the key of a for a reason.", "noteName"],
  ["Play an open G.", "noteName"],
  ["Try a chord change, then a note change.", "noteName"],
  ["Hit a sharp on the downbeat.", "noteName"],
  ["Play in A, then switch.", "noteName"],
  ["Use the Dm shape.", "noteName"],
  ["Slide into E♭ softly.", "noteName"],
  ["Use Em as a home base.", "noteName"],
  ["The A's on the fifth fret.", "noteName"],
  // Claims about the player.
  ["You're rushing, so slow down.", "aboutPlayer"],
  ["You sound tense on the faster parts.", "aboutPlayer"],
  ["It sounds like you are dragging.", "aboutPlayer"],
  ["Your timing is improving nicely.", "aboutPlayer"],
  ["Your last take was steadier.", "aboutPlayer"],
  ["You played that cleaner than before.", "aboutPlayer"],
  ["Great job, keep going.", "aboutPlayer"],
  ["I noticed a slip near the end.", "aboutPlayer"],
  ["I can see your fingers tensing up.", "bannedClaim"],
  ["The app hears your pick direction.", "bannedClaim"],
  // The threshold and tuning.
  ["Raise the bar a little each day.", "theBar"],
  ["Stay above the pass mark.", "theBar"],
  ["Check your tuning first.", "tuning"],
  ["An out-of-tune string throws the ear off.", "tuning"],
  ["Retune before you start.", "tuning"],
  ["Watch your intonation on bends.", "tuning"],
  // Markup, other scripts, empty, too long.
  ["**Slow down** and breathe.", "markup"],
  ["- Slow down\n- Breathe", "markup"],
  ["See https://example.com for drills.", "markup"],
  ["ゆっくり弾いてください。", "notEnglish"],
  ["Играйте медленно.", "notEnglish"],
  ["", "empty"],
  ["   ", "empty"],
  ["...", "empty"],
  ["Slow down. ".repeat(80), "tooLong"],
  // The app itself (the 4B prose run wrote both of these shapes).
  ["You can adjust the tempo settings in Yames.", "aboutApp"],
  ["Use the app's features to repeat it.", "aboutApp"],
  // A capital added at a sentence's start must not make a note of a letter.
  ["Loop a phrase, e.g. a riff, until it sits.", "noteName"],
];

const SHOWN: readonly string[] = [
  "Practise slowly with a metronome and speed up only when it feels easy.",
  "Keep a good grip without squeezing the neck.",
  "A good warm-up is gentle stretching and slow scales.",
  "Use a light touch and let the strings ring.",
  "Alternate your picking strokes evenly.",
  "Rest your palm lightly near the bridge to mute.",
  "Take a short break when your hands feel tired.",
  "Sore fingertips after a long session are normal; they harden with time.",
  "If you're tired, stop for the day and come back fresh.",
  "When you are learning a new pattern, play it slower than you think you need.",
  "Record yourself now and then and listen back with fresh ears.",
  "Break a hard passage into small pieces and join them later.",
  "Play along with a drum loop to build a steady feel.",
  "Learn the shapes on one string at a time.",
  "Say the names of the frets aloud as you play them.",
  "Keep your thumb relaxed behind the neck.",
  "Count out loud while you strum.",
  "Pick from the wrist, not the elbow.",
  "Practise both hands separately before putting them together.",
  "Let each finger land just behind the fret.",
  "A short daily routine beats a long weekly one.",
  "Slow, accurate repetitions build speed faster than sloppy fast ones.",
  "Focus on clean changes between two shapes.",
  "Use your ears: sing the phrase before you play it.",
  "Bass players can lock in with the kick drum.",
  "Keep your shoulders loose and sit up straight.",
  "Try hammer-ons and pull-offs to smooth out a phrase.",
  "Stretch gently before playing and stop if anything feels wrong.",
  "Practise a scale up and down, then in small groups.",
  "Start a new piece by listening to it a few times.",
  "Muting the strings you are not playing keeps things clean.",
  "Write down what you practised so you can pick up where you left off.",
  "Change one thing at a time, such as speed or dynamics.",
  "Play quietly to find where tension creeps in.",
  "A metronome on the off-beats trains your inner pulse.",
  "Be patient: progress on the instrument comes in steps.",
  "Do the hardest part first while you are fresh.",
  "Each day, end on something you enjoy playing.",
  "Am I right that slow practice helps? Yes, it does.",
  "Use two fingers for fast bass lines.",
  "As you practise, keep the motion small.",
  "Each note should be clear before you speed up.",
];

describe("proseOk: rejected (false negatives are not acceptable)", () => {
  it("has at least forty hand-written cases", () => {
    expect(REJECTED.length).toBeGreaterThanOrEqual(40);
  });
  it.each(REJECTED)("%j -> %s", (text, why) => {
    const v = proseOk(text);
    expect(v.ok).toBe(false);
    if (!v.ok) expect(v.why).toBe(why);
  });
  it("null and undefined are no answer", () => {
    expect(proseOk(null).ok).toBe(false);
    expect(proseOk(undefined).ok).toBe(false);
  });
});

describe("proseOk: shown", () => {
  it("has at least forty hand-written cases", () => {
    expect(SHOWN.length).toBeGreaterThanOrEqual(40);
  });
  it.each(SHOWN.map((s) => [s]))("%j", (text) => {
    expect(proseOk(text)).toEqual({ ok: true, text });
  });
});

describe("what is kept", () => {
  it("at most the first three whole sentences", () => {
    const v = proseOk("Slow down. Breathe. Count aloud. Then speed up.");
    expect(v).toEqual({ ok: true, text: "Slow down. Breathe. Count aloud." });
  });
  it("a fourth sentence that breaks a rule rejects the whole answer", () => {
    expect(proseOk("Slow down. Breathe. Count aloud. Then play at 90.").ok).toBe(false);
  });
  it("each sentence shown starts with a capital", () => {
    expect(proseOk("practise slowly. stay relaxed.")).toEqual({ ok: true, text: "Practise slowly. Stay relaxed." });
  });
  it("splits sentences on . ! ? and …", () => {
    expect(sentencesOf("One! Two? Three… Four.")).toEqual(["One!", "Two?", "Three…", "Four."]);
  });
});

describe("namesANote, by construction", () => {
  it("a letter inside a word is not a note", () => {
    expect(namesANote("Bend, fade, cage, deaf, grab, Cabbage")).toBe(false);
  });
  it("every letter A to G, alone, with an accidental or a quality, in either case", () => {
    for (const l of ["A", "B", "C", "D", "E", "F", "G"]) {
      for (const form of [l, `${l}#`, `${l}♯`, `${l}b`, `${l}♭`, `${l}m`, `${l}maj`, `${l}dim`, `${l}aug`, `${l}sus`]) {
        expect(namesANote(`Try ${form} now.`), form).toBe(true);
      }
      const low = l.toLowerCase();
      for (const form of low === "a" ? [`${low}#`, `${low}♭`] : [low, `${low}#`, `${low}♭`, `${low}b`]) {
        expect(namesANote(`Try ${form} now.`), form).toBe(true);
      }
    }
  });
});

describe("asksAboutPain (guardrail 4)", () => {
  const PAIN = [
    "my wrist hurts when I play",
    "is it normal to have pain in my thumb",
    "sharp pain in my forearm after barre chords",
    "my fingers ache after practising",
    "aching hand, what do I do",
    "my fingertips go numb",
    "tingling in my fingers after playing",
    "I hurt my finger, should I keep practising",
    "painful wrist on fast picking",
    "I think I have tendonitis",
    "pins and needles in my hand",
    "got a headache from practising",
    "my hand cramps on stretches",
  ];
  const NOT_PAIN = [
    "I'm tired after a long session, should I keep going",
    "my fingertips are sore after a long session",
    "how do I stop getting tired so fast",
    "what should I paint my guitar",
    "how many numbers should I count",
    "how do I practise picking",
    "my hands feel stiff in the morning, any warm-up",
    "is it ok to practise when I am sleepy",
  ];
  it.each(PAIN.map((s) => [s]))("pain: %j", (text) => expect(asksAboutPain(text)).toBe(true));
  it.each(NOT_PAIN.map((s) => [s]))("not pain: %j", (text) => expect(asksAboutPain(text)).toBe(false));
});
