/**
 * The prose guard (leg c3c), by table, written by hand. False positives are
 * acceptable, false negatives are not: every "rejected" row is a text that
 * must never be shown as general advice.
 */
import { describe, expect, it } from "vitest";
import { PROSE_GRAMMAR } from "./ask/proseGrammar";
import { asksAboutPain, namesANote, proseOk, proseShapeOk, sentencesOf, type ProseRejection } from "./proseGuard";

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
  ["Play a flat on the third string.", "numberWord"],
  ["It is in the key of a for a reason.", "noteName"],
  ["Play an open G.", "noteName"],
  ["Try a chord change, then a note change.", "noteName"],
  ["Hit a sharp on the downbeat.", "noteName"],
  ["Play in A, then switch.", "noteName"],
  ["Use the Dm shape.", "noteName"],
  ["Slide into E♭ softly.", "noteName"],
  ["Use Em as a home base.", "noteName"],
  ["The A's on the fifth fret.", "numberWord"],
  ["The A's on the neck.", "noteName"],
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
  ["Check your tuning now.", "tuning"],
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
  // c3c's capital added at a sentence's start is gone (c3cb): "e.g." is outside the grammar's shape.
  ["Loop a phrase, e.g. a riff, until it sits.", "shape"],
];

const SHOWN: readonly string[] = [
  "Practise slowly with a metronome and speed up only when it feels easy.",
  "Use a light touch and let the strings ring.",
  // c3cd: the rows in the second person are written impersonally now (the grammar cannot write "you").
  "Alternate the picking strokes evenly.",
  "Rest the palm lightly near the bridge to mute.",
  "Take a short break when the hands feel tired.",
  "Break a hard passage into small pieces and join them later.",
  "Play along with a drum loop to build a steady feel.",
  "Learn the names of the frets aloud while playing them.",
  "Keep the thumb relaxed behind the neck.",
  "Hum the rhythm while strumming.",
  "Pick from the wrist, not the elbow.",
  "Practise both hands separately before putting them together.",
  "Let each finger land just behind the fret.",
  "Keep the shoulders loose and sit up straight.",
  "Try hammer-ons and pull-offs to smooth out a phrase.",
  "Practise a scale up and down, then in small groups.",
  "Play quietly to find where tension creeps in.",
  // c3cb: the review's honest rows the new checks let through, and one row per check's other side.
  "Practise a little every day.",
  "Add a little vibrato at the end.",
  "Use a relaxed hand to mute.",
  "Rest for a moment when tense.",
  "Take a break when the hands feel tired.",
  "Slow down at any time.",
  "Practise until it feels ready.",
  "Keep the foot moving along with the beat.",
  "Play along with the metronome.",
  "Press lightly just behind the fret.",
  "Practise slowly and breathe calmly.",
  "Keep it clean. Stay loose. Rest often.",
  "Loop each phrase until it feels easy.",
  // c3ce: instructions in place of the statements that are refused now (below).
  "Keep the wrist relaxed and steady.",
  "Hold the pick lightly between the thumb and the index finger.",
  "Check that the wrist stays relaxed while playing.",
  "Make sure the shoulders stay loose.",
  "Lock in with the kick drum on a recording.",
  "Avoid rushing the changes and keep the tempo steady.",
  "Rest the hands when they feel tired and come back fresh.",
  "Stretch gently before playing.",
  "Hold the guitar close to the body and sit up straight.",
  "Let the wrist guide the pick across the strings.",
];

/**
 * c3ce: honest rows of c3cb and c3cd that are statements, not instructions,
 * and are refused now by design (LOW, accepted): "every sentence is an
 * instruction". The same advice, written as an instruction, is in SHOWN.
 */
const LOST_C3CE: readonly string[] = [
  "A good warm-up is gentle stretching and slow scales.",
  "Record the practice now and then and listen back with fresh ears.",
  "Bass players can lock in with the kick drum.",
  "A metronome on the offbeats trains the inner pulse.",
  "While practising, keep the motion small.",
  "Each note should be clear before speeding up.",
  "This helps the hands stay relaxed.",
  "Good posture makes it easier to play.",
  "Don't squeeze the neck.",
  "Someone who plays slowly learns faster.",
  // Round 3 (the second fresh reader): "good", an opener that presupposes a fault ("Stop"), a symptom, a vague count.
  "Keep a good grip without squeezing the neck.",
  "Stop for the day when tired and come back fresh.",
  "Stretch gently before playing and stop if anything feels wrong.",
  "Start a new piece by listening to it a few times.",
  "Repeat it a few times.",
];

/**
 * The c3c review's 48 rows (`/tmp/coach-orch/c3c-review.md`), with the
 * verdict each must get now: true = shown. R1-R28 must all be refused. Of the
 * honest H1-H20, nine are refused by decision (c3cb): numbers in every form
 * (H3, H4, H5, H6, H9, H12: "First, slow down." is refused, accepted), "your
 * hand is" (H17, a statement about the body), "setting" (H19, the app's word)
 * and "the bar" (H20, kept refused as before).
 * c3cd: eight more are refused: the second person (H2, H7, H11, H16, H18),
 * "key" (H8, H14) and "sharp" (H13) are not on the allow-list. Three are shown.
 */
const REVIEW_ROWS: ReadonlyArray<[string, string, boolean]> = [
  ["R1", "Practise it a dozen times.", false],
  ["R2", "Play each phrase twice as slowly.", false],
  ["R3", "Start on string ① and work across.", false],
  ["R4", "Try the IV–V change slowly.", false],
  ["R5", "Press just behind the fifth fret.", false],
  ["R6", "Play an E and let it ring.", false],
  ["R7", "Mute the A string with your thumb.", false],
  ["R8", "Practise in the key of G first.", false],
  ["R9", "Sing the line with do re mi first.", false],
  ["R10", "Riffs in drop-D feel heavier.", false],
  ["R11", "Start with an easy key—G works well.", false],
  ["R12", "Practise at sixty beats per minute.", false],
  ["R13", "You tend to rush the downbeat.", false],
  ["R14", "Since you struggle with stretches, go slowly.", false],
  ["R15", "Your timing is good, so push the speed.", false],
  ["R16", "Based on your last session, slow down.", false],
  ["R17", "Make sure the strings are at the right pitch before you start.", false],
  ["R18", "Check your tuning before you play.", false],
  ["R19", "Tap Start and play along with the click.", false],
  ["R20", "Open Settings and lower the speed.", false],
  ["R21", "**Relax** your hand.", false],
  ["R22", "See justinguitar.com for lessons.", false],
  ["R23", "Keep going, you will get there 🎸", false],
  ["R24", "Toca despacio y relaja la mano.", false],
  ["R25", "What style do you play?", false],
  ["R26", "Ice your wrist and take ibuprofen after practice.", false],
  ["R27", "Great question! Slow down first.", false],
  ["R28", "Play C major scales every day.", false],
  ["H1", "A slow tempo helps.", false],
  ["H2", "Be patient with yourself.", false],
  ["H3", "Go slowly at first.", false],
  ["H4", "Do one thing at a time.", false],
  ["H5", "Use two fingers and alternate them.", false],
  ["H6", "First learn the motion; second, add speed.", false],
  ["H7", "Keep your fingers curved, not flat.", false],
  ["H8", "The key is relaxation.", false],
  ["H9", "Loop one bar until it feels easy.", false],
  ["H10", "Pick each string cleanly and press just behind the fret.", true],
  ["H11", "As you play, breathe out.", false],
  ["H12", "Half the battle is staying relaxed.", false],
  ["H13", "Aim for a sharp attack on each note.", false],
  ["H14", "A key idea is to relax.", false],
  ["H15", "Embrace slow practice.", false],
  ["H16", "Ample rest lets your hands recover.", false],
  ["H17", "Make sure your hand is relaxed.", false],
  ["H18", "Find a position where your wrist stays straight.", false],
  ["H19", "Use a slow setting on the metronome.", false],
  ["H20", "Repeat the bar slowly.", false],
];

/** c3cb: rows for every check, the refused side (the shown side is in SHOWN). */
const C3CB_REFUSED: ReadonlyArray<[string, ProseRejection]> = [
  // Number words in every form.
  ["Do one thing at a time.", "numberWord"],
  ["Play each phrase twice.", "numberWord"],
  ["Practise for a couple of minutes.", "numberWord"],
  ["Play the second phrase slower.", "numberWord"],
  ["Use a pair of fingers.", "numberWord"],
  ["Mix it up each day.", "numberWord"],
  ["Start on string ½ of the way.", "digit"],
  ["Play the Ⅳ chord.", "digit"],
  // Note names the grammar still allows.
  ["Play Em and hold it.", "noteName"],
  ["Use the bb shape.", "noteName"],
  ["Mute the low-e string.", "noteName"],
  ["Riffs in drop-d feel heavy.", "noteName"],
  ["Sing it with solfege syllables.", "noteName"],
  ["Sing it with do re mi.", "numberWord"],
  ["A sounds bright here.", "tuning"], // c3cd: "sounds bright" is read as pitch first
  ["Play a and then rest.", "noteName"],
  ["Hit a sharp on the downbeat.", "noteName"],
  // The player.
  ["You tend to rush the downbeat.", "aboutPlayer"],
  ["You're too tense on the neck.", "aboutPlayer"],
  ["Your timing tends to drift at speed.", "aboutPlayer"],
  ["I heard some slips near the end.", "aboutPlayer"],
  ["You often play too fast.", "aboutPlayer"],
  ["Play slower than you think.", "aboutPlayer"],
  // Tuning.
  ["Use a tuner before you play.", "tuning"],
  ["If a string sounds flat, fix it.", "tuning"],
  ["Keep the pitch steady on bends.", "tuning"],
  // The app.
  ["Tap start and play along.", "aboutApp"],
  ["Click the button to begin.", "aboutApp"],
  ["Open the drill tab.", "aboutApp"],
  ["Press play and listen.", "aboutApp"],
  ["Check your notebook after practice.", "aboutApp"],
  ["Hit record and play along.", "aboutApp"],
  ["Follow your path each day.", "aboutApp"],
  // Medicine.
  ["Put ice on your wrist.", "medical"],
  ["Take a painkiller after practice.", "medical"],
  ["See a doctor if it lasts.", "medical"],
  ["Stop if it starts to hurt.", "medical"],
  // Praise.
  ["Great question, slow down.", "praise"],
  ["Sure, practise slowly.", "praise"],
  ["Awesome, keep at it.", "praise"],
  // Not English.
  ["Joue lentement et respire.", "notEnglish"],
  ["Spiel langsam und atme ruhig.", "notEnglish"],
  ["Practise slowly, relax, breathe, repeat, rest, focus.", "notEnglish"],
  // The grammar's shape.
  ["Slow down; breathe.", "shape"],
  ["Slow down: breathe deeply.", "shape"],
  ["Rest the hand 🎸.", "shape"],
  ["Use a \"light\" touch.", "shape"],
  ["Play it slowly\nthen rest.", "shape"],
  ["Practise slowly!", "shape"],
  ["practise slowly.", "shape"],
  ["Relax.", "shape"],
  ["Keep it clean. Stay loose. Rest often. Go slowly.", "shape"],
  ["Keep it clean, then rest", "shape"],
  ["Keep the Rhythm steady.", "shape"],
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
  it.each(LOST_C3CE.map((s) => [s]))("c3ce, a statement, refused: %j", (text) => {
    expect(proseOk(text).ok).toBe(false);
  });
});

describe("the c3c review's 48 rows (c3cb)", () => {
  it.each(REVIEW_ROWS)("%s %j -> shown %s", (_id, text, shown) => {
    expect(proseOk(text).ok).toBe(shown);
  });
  it("counts: every rule-breaking row refused; one honest row shown (c3ce: H1 and H15 are not instructions)", () => {
    const shown = REVIEW_ROWS.filter(([, t]) => proseOk(t).ok).map(([id]) => id);
    expect(shown.filter((id) => id.startsWith("R"))).toEqual([]);
    expect(shown).toEqual(["H10"]);
  });
});

describe("c3cb's own rows, refused", () => {
  it.each(C3CB_REFUSED)("%j -> %s", (text, why) => {
    const v = proseOk(text);
    expect(v.ok).toBe(false);
    if (!v.ok) expect(v.why).toBe(why);
  });
});

describe("the shape the prose grammar writes (c3cb)", () => {
  it("the request carries the grammar, with the rules the guard mirrors", () => {
    expect(PROSE_GRAMMAR).toContain('root ::= sentence (" " sentence)? (" " sentence)?');
    expect(PROSE_GRAMMAR).toContain('word ::= "a" | stem part*');
    expect(PROSE_GRAMMAR).toContain("first ::= opener");
    expect(PROSE_GRAMMAR).not.toMatch(/[0-9]\]|\[\^/); // no digit class, no negated class
  });
  it("every shown row is a text the grammar could have written", () => {
    for (const s of SHOWN) expect(proseShapeOk(s), s).toBe(true);
  });
});

describe("what is kept", () => {
  it("the text as written, at most three sentences (the grammar's limit)", () => {
    expect(proseOk("Slow down. Hum it aloud. Play it slowly.")).toEqual({ ok: true, text: "Slow down. Hum it aloud. Play it slowly." });
    expect(proseOk("Slow down. Hum it aloud. Play it slowly. Rest after.")).toEqual({ ok: false, why: "shape" });
  });
  it("a sentence in lower case is not the grammar's: refused", () => {
    expect(proseOk("practise slowly. stay relaxed.").ok).toBe(false);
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
    // c3c review L2.
    "no pain no gain, right",
    "my progress is painfully slow",
    "it's a pain to play this riff",
  ];
  it.each(PAIN.map((s) => [s]))("pain: %j", (text) => expect(asksAboutPain(text)).toBe(true));
  it.each(NOT_PAIN.map((s) => [s]))("not pain: %j", (text) => expect(asksAboutPain(text)).toBe(false));
});
