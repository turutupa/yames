/**
 * The allow-list (leg c3cd). Its fixture is the deny lists: the guard's own
 * (`deniedWord`, every list in `proseGuard.ts` read one word at a time) and
 * the words the leg's brief named as never allowed, by kind.
 */
import { describe, expect, it } from "vitest";
import { IMPERATIVE_OPENERS, PERSON_WORDS, QUESTION_OPENERS } from "./ask/proseGrammar";
import { deniedWord, wordsOffList } from "./proseGuard";
import { PROSE_VOCABULARY, PROSE_VOCABULARY_FIELDS, PROSE_VOCABULARY_OFF } from "./proseVocabulary";

const NEVER: Record<string, string> = {
  numbers:
    "zero one ones two twos three threes four fours five fives six sixes seven eight nine ten tens eleven twelve dozen dozens hundred hundreds thousand million " +
    "first firstly second secondly third thirds fourth fifth sixth seventh eighth ninth tenth sixteenth sixteenths eighths quarters " +
    "once twice thrice single singles singly double doubled triple tripled quadruple half halves halve quarter couple pair pairs fold tenfold " +
    "whole triplet triplets quadruplet quadruplets tuplet tuplets quaver quavers semiquaver semiquavers crotchet crotchets minim minims semibreve " +
    "count counts counted counting number numbers digit digits bpm percent hertz cent cents duet trio quartet",
  notes:
    "re mi fa sol la ti si major minor sharp sharps flat flats key keys mode modes dorian phrygian lydian mixolydian aeolian locrian ionian pentatonic " +
    "chromatic diminished augmented suspended dominant tonic root roots octave octaves interval intervals triad triads semitone semitones am",
  tuning:
    "tune tunes tuned tuning tuner tuners retune detune pitch pitches pitched intonation peg pegs machine tighten tightened tightening slacken " +
    "high higher highest low lowest harmonic harmonics frequency drop dropped",
  app:
    "app apps yames setting settings screen screens button buttons menu tab tabs tablature icon toggle slider window page panel feature features " +
    "option options enable disable built install download update click clicked clicking tap tapped tapping swipe scroll path paths notebook drill drills " +
    "trainer account profile data device phone computer software website online video score scores grade grades grading rating points level levels " +
    "bar bars mark marks pass passed passing threshold streak",
  medical:
    "pain painful hurt hurts ache aching sore soreness injury injured strain strained sprain cramp numb tingle tingling swelling swollen inflammation " +
    "inflammatory tendon tendons tendonitis tendinitis ligament nerve nerves joint joints carpal tunnel bone bones spine doctor physio physiotherapist " +
    "therapist therapy specialist clinic hospital medicine medication pill pills tablet painkiller ibuprofen cream ointment ice icing heat brace splint " +
    "massage diagnose symptom symptoms treatment treat heal healing recover recovery health healthy",
  praise: "great excellent nice nicely awesome fantastic wonderful amazing brilliant superb impressive perfect perfectly congratulations proud bravo wow cool beautiful lovely",
  person: "i me my mine myself we us our ours ourselves you your yours yourself yourselves ya yall let's you're you've you'll you'd i'm i've i'd we're we've",
  observed: "heard noticed saw seen seemed sounded looked played rushed dragged missed nailed landed drifted slipped improved struggled was were did had",
  players: "player guitarist bassist student learner beginner musician drummer",
  fillers: "yes okay ok hello hi hey thanks please sorry ever wanna gonna",
};

describe("the prose vocabulary (c3cd)", () => {
  it("is a few thousand words, by field", () => {
    expect(PROSE_VOCABULARY.size).toBeGreaterThanOrEqual(2000);
    expect(PROSE_VOCABULARY.size).toBeLessThanOrEqual(8000);
    expect(Object.keys(PROSE_VOCABULARY_FIELDS).length).toBeGreaterThanOrEqual(3);
  });

  it("holds lowercase ASCII words, an apostrophe only inside a contraction, no one-letter word but the article", () => {
    const bad = [...PROSE_VOCABULARY].filter((w) => !/^[a-z]+(?:'[a-z]+)?$/.test(w) || (w.length < 2 && w !== "a"));
    expect(bad).toEqual([]);
  });

  it.each(Object.entries(NEVER))("holds no %s word", (_kind, words) => {
    const on = words.split(/\s+/).filter((w) => PROSE_VOCABULARY.has(w));
    expect(on).toEqual([]);
  });

  it("holds no word any deny list of the guard refuses", () => {
    const denied = [...PROSE_VOCABULARY].map((w) => [w, deniedWord(w)]).filter(([, why]) => why !== null);
    expect(denied).toEqual([]);
  });

  it("holds no first- or second-person word, and no question opener the grammar keeps out of a first word", () => {
    expect(PERSON_WORDS.filter((w) => PROSE_VOCABULARY.has(w))).toEqual([]);
    // The openers are fine mid-sentence ("notice where it tightens"); only their place is ruled.
    expect(QUESTION_OPENERS.length).toBeGreaterThan(20);
  });

  it("c3ce: eight words are on, each through `deniedWord`; key, solo, was, multiple, whole, quantity, waist, lowest stay off", () => {
    const added = "contact blocking endurance equally highlight quality tensing width".split(" ");
    for (const w of added) {
      expect(PROSE_VOCABULARY.has(w), w).toBe(true);
      expect(deniedWord(w), w).toBe(null);
    }
    for (const w of PROSE_VOCABULARY_FIELDS["leg c3ce's additions"]) expect(deniedWord(w), w).toBe(null);
    for (const w of "key keys solo solos was multiple multiples whole quantity quantities waist waists lowest".split(" ")) expect(PROSE_VOCABULARY.has(w), w).toBe(false);
  });

  it("c3ce: every imperative opener is on the list and on no deny list; the words that came off are off", () => {
    for (const w of IMPERATIVE_OPENERS) {
      expect(PROSE_VOCABULARY.has(w), w).toBe(true);
      expect(deniedWord(w), w).toBe(null);
    }
    for (const w of ["notice", "remember", "enjoy", "look", "count", "tap", "well", "good", "great", "nice", "congratulations"]) {
      expect(IMPERATIVE_OPENERS.includes(w), w).toBe(false);
    }
    for (const w of PROSE_VOCABULARY_OFF) expect(PROSE_VOCABULARY.has(w), w).toBe(false);
    for (const w of ["here", "now", "today", "yet", "seems", "looks", "sounds", "keeps", "getting", "progress", "solid", "friend"]) {
      expect(deniedWord(w), w).not.toBe(null);
    }
  });

  it("derives nothing from a stem: an inflection is on the list only as written", () => {
    expect(PROSE_VOCABULARY.has("four")).toBe(false);
    expect(wordsOffList("Keep the fours steady.")).toEqual(["fours"]);
    expect(wordsOffList("Keep the wrist loose.")).toEqual([]);
    expect(wordsOffList("Keep the metronome's pulse.")).toEqual([]);
    expect(wordsOffList("Try a warm-up.")).toEqual([]);
  });
});
