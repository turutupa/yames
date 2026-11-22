/**
 * The authored advice's lookup (leg adv2): the floor's fit on
 * `fixtures/en.json`, the near misses, and the switch.
 *
 * The fit is a test: an entry's words or the tokenizer moving the numbers
 * below the line fails it (`FIRST_AT_LEAST`, zero near misses through).
 * With `ADVICE_REPORT=1` it prints every question's best entry and the grid
 * the floor was chosen from (ask weight × the best two-quadrant floor).
 */
/*
 * adv12: every test in this file runs with `SYMPTOM_ROUTE` "off", which is the lookup exactly as it was
 * before the triage route; so every pin here (the development sets, the fresh sets en-11 and en-12, the
 * guard's both sides) holding unchanged IS the test that "off" restores it. The triage route's own tests
 * are `advice.symptom.test.ts`.
 */
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import type { SearchFloor } from "../search";
import { __setAdviceOfferedForTests, ADVICE_IDS, ADVICE_OFFERED, adviceLoaded, type AdviceFile } from "./advice";
import {
  ADVICE_ANSWER_WEIGHT,
  ADVICE_ASK_WEIGHT,
  ADVICE_FLOOR,
  ADVICE_GATE_MODE,
  ADVICE_GENERIC_OVER,
  type AdviceGateMode,
  passesGate,
  ADVICE_SYNONYMS,
  adviceTokens,
  ADVICE_RANK,
  type AdviceRank,
  adviceAnswers,
  adviceFor,
  adviceLang,
  adviceRefuses,
  buildAdviceIndex,
  primeAdvice,
  rankAdvice,
  tuningSymptom,
  __setSymptomRouteForTests,
  TRIAGE_ID,
} from "./lookup";
import { loadAdvice } from "./advice";
import enText from "./text/en.json";
import enFixtures from "./fixtures/en.json";
import enFixtures2 from "./fixtures/en-2.json";
import enFixtures3 from "./fixtures/en-3.json";
import enFixtures4 from "./fixtures/en-4.json";
import enFixtures5 from "./fixtures/en-5.json";
import enFixtures6 from "./fixtures/en-6.json";
import enFixtures7 from "./fixtures/en-7.json";
import enFixtures8 from "./fixtures/en-8.json";
import enFixtures9 from "./fixtures/en-9.json";
import enFixtures10 from "./fixtures/en-10.json";
import enFixtures11 from "./fixtures/en-11.json";
import enFixtures12 from "./fixtures/en-12.json";
import faultParaphrases from "./fixtures/dev/fault-paraphrases.json";
import { matchCard } from "../match";
import { asksAboutTuning } from "../helpMatch";
import { asksAboutPain } from "../../proseGuard";

const asksAboutTuningOrPain = (q: string) => asksAboutTuning(q) || asksAboutPain(q);

const REPORT = !!process.env.ADVICE_REPORT;
const FILE = enText as unknown as AdviceFile;
type Fixtures = { questions: Array<{ q: string; expect: string[] }>; none: string[] };
/** The tuning set: the floor is fitted on it. */
const TUNE = enFixtures as Fixtures;
/** The test set (adv4): written from the entries' ids and answers alone, never their asks; the number that counts. */
const TEST = enFixtures2 as Fixtures;
/** A second test set, written after the guards and the floor were fixed and measured once: never tuned on. */
const TEST3 = enFixtures3 as Fixtures;
/** Near misses only (adv6): written blind by a helper that saw the ids, answers and README rules; measured once. */
const TEST4 = enFixtures4 as Fixtures;
/**
 * adv7's fresh test, measured ONCE on the frozen pipeline: two questions per
 * entry (en-5) and sixty near misses (en-6), written by helpers that saw only
 * the ids and answers. Nothing was changed after seeing them.
 */
const TEST5 = enFixtures5 as Fixtures;
const TEST6 = enFixtures6 as Fixtures;
/**
 * adv8's fresh test, measured ONCE on the pipeline frozen at its WIP commit: two questions per
 * entry (en-7) and eighty near misses (en-8), written by helpers that saw only the ids, titles and
 * answers. Nothing was changed after seeing them.
 */
const TEST7 = enFixtures7 as Fixtures;
const TEST8 = enFixtures8 as Fixtures;
/**
 * adv9a's fresh test, measured ONCE on the pipeline frozen at 197561f0: twenty technique questions
 * about buzzing, muting and pressing, twenty-five buzz / rattle / set-up symptoms and fifteen unrelated
 * questions in the entries' words, written by a helper that saw only the 83 headings and answers.
 */
const TEST9 = enFixtures9 as Fixtures;
/**
 * adv9c's fresh test, measured ONCE on the pipeline frozen at ab8abdf3: twenty technique questions
 * about clean notes, muting, pressing and hand tension, twenty-five a teacher would send to a repair
 * shop or not answer, fifteen everyday questions in practice words; written by a helper that saw only
 * the 83 headings and answers (its prompt: `plans/coach/progress/adv9c-fresh-prompt.md`).
 */
const TEST10 = enFixtures10 as Fixtures;
const QUESTIONS = TUNE.questions;
const NONE = TUNE.none;

/**
 * The near misses that reach the ranking: not stopped before it. The lookup
 * stands alone (it does not count on Ask's command router or card engine
 * having run first), so a command or a question about the player's numbers
 * must be stopped by `adviceRefuses` itself or fall under the floor.
 */
const reachesLookup = (q: string) => !adviceRefuses(q);

/**
 * The line the fit must stay at or above: held-out questions whose first entry
 * over the floor is one a teacher would answer with (measured 2026-11-22,
 * adv4: 61 of 76; `plans/coach/progress/adv4.md`).
 */
const FIRST_AT_LEAST = 74;
/**
 * The same on `fixtures/en-2.json` and `en-3.json` (adv4: 120 and 50). adv7
 * made all four sets development sets and measured 74 of 83, 142 of 152 and
 * 66 of 76 (`plans/coach/progress/adv7.md`); the unseen numbers are en-5's.
 */
const TEST_FIRST_AT_LEAST = 142;
const TEST3_FIRST_AT_LEAST = 66;

afterEach(() => __setAdviceOfferedForTests(null));
beforeEach(() => __setSymptomRouteForTests("off"));
afterEach(() => __setSymptomRouteForTests(null));

/**
 * `refused`: `adviceRefuses` stops it before the ranking, as `adviceFor` does; never first.
 * `gated`: its best entry shares no content word with it where `ADVICE_GATE_MODE` asks for one (adv8); never over the floor.
 */
type Point = { q: string; id: string | null; score: number; strength: number; good: boolean; expect: readonly string[]; refused?: boolean; gated?: boolean };

/**
 * Every held-out question that shows an entry other than the ones expected,
 * on the three sets, each judged (adv4, `plans/coach/progress/adv4.md`): the
 * answer shown is a teacher's answer on the same subject, so it is harmless
 * for the question, if not the best. A new wrong entry fails the test until it
 * is judged and listed here, or fixed.
 */
const WRONG_JUDGED: Readonly<Record<string, string>> = {
  // tuning set (adv7: all four sets are development sets; each judged again, `plans/coach/progress/adv7.md`)
  "what tempo should I start a new exercise at": "practice.warmUp",
  "how do I count a song in": "rhythm.counting",
  "how do I go from G to C quickly": "speed.tension",
  "how do I play down down up up down up": "picking.alternate",
  "should I press right next to the fret": "fretting.pressure",
  "how do I play a song without the tab in front of me": "songs.byEar",
  "should I start over when I play a wrong note": "practice.mistakes",
  "how do I fingerpick a bass line": "picking.fingerstyle",
  // test set
  "one section of the tune just won't come together": "songs.sections",
  "what's the 'and' in one and two and": "rhythm.counting",
  "how should my strumming hand move": "chords.strumAndChange",
  "want to shred, where do i begin": "jam.soloStart",
  "how do i make stuff up over a backing": "jam.backingTrack",
  // second test set
  "what does it mean to play on the 'and'": "metronome.pocket",
  "how do i make it feel groovy and sit in the groove with the drummer": "bass.drums",
  "strings ring out when they shouldnt, noisy playing": "bass.muting",
  "how can i play a song without the sheet or tab in front of me": "songs.byEar",
};

/** The wrong entries shown at the floor that are not judged in `WRONG_JUDGED`, and every `mind.*` shown for a question about playing. */
function unjudgedWrong(p: { held: Point[] }): string[] {
  return p.held
    .filter((x) => !x.good && over(x, ADVICE_FLOOR))
    .filter((x) => WRONG_JUDGED[x.q] !== x.id || (x.id!.startsWith("mind.") && !x.expect.some((e) => e.startsWith("mind."))))
    .map((x) => `${x.q} → ${x.id} ${x.score.toFixed(2)}/${x.strength.toFixed(3)}`);
}

/**
 * Every question as the app meets it (adv6, review R2): the guard first, then
 * the ranking, then the floor (`counts`). A held-out question the guard
 * refuses is a miss, never first: before adv6 the held-out questions were
 * ranked without the guard, so the recall was an upper bound.
 */
function points(
  weight: number,
  answerWeight = ADVICE_ANSWER_WEIGHT,
  rank: AdviceRank = ADVICE_RANK,
  set: Fixtures = TUNE,
  gate: AdviceGateMode = ADVICE_GATE_MODE,
  genericOver = ADVICE_GENERIC_OVER,
): { held: Point[]; none: Point[] } {
  const index = buildAdviceIndex(FILE, "en", weight, answerWeight, rank, undefined, genericOver);
  const top = (q: string, expectIds: readonly string[]): Point => {
    if (adviceRefuses(q)) return { q, id: null, score: 0, strength: 0, good: false, expect: expectIds, refused: true };
    // As `adviceFor`: the best entry (strength is the score over a constant of the question, so the
    // best over any floor is the best), then the gate on it.
    const hit = rankAdvice(q, index, null)[0];
    const gated = !!hit && !passesGate(hit, gate);
    return { q, id: hit?.id ?? null, score: hit?.score ?? 0, strength: hit?.strength ?? 0, good: !!hit && expectIds.includes(hit.id), expect: expectIds, gated };
  };
  return {
    held: set.questions.map((x) => top(x.q, x.expect)),
    // Tuning, pain, a card's question and a routed command never reach the ranking.
    none: set.none.filter(reachesLookup).map((q) => top(q, [])),
  };
}

/** First, wrong entry shown, and near misses through, at a floor. */
function counts(p: { held: Point[]; none: Point[] }, floor: SearchFloor) {
  return {
    first: p.held.filter((x) => x.good && over(x, floor)).length,
    wrong: p.held.filter((x) => !x.good && over(x, floor)).length,
    through: p.none.filter((x) => over(x, floor)).length,
    refused: p.held.filter((x) => x.refused).length,
  };
}

function report(label: string, p: { held: Point[]; none: Point[] }, floor: SearchFloor) {
  for (const x of p.held)
    console.log(
      `[advice-report] ${label} ${x.refused ? "REFUSED" : x.gated ? (x.good ? "GATED-GOOD" : "GATED") : x.good && over(x, floor) ? "FIRST" : x.good ? "UNDER" : over(x, floor) ? "WRONG" : "miss "} ${x.score.toFixed(2)}/${x.strength.toFixed(3)} ${x.id} :: ${x.q}${x.good && over(x, floor) ? "" : ` :: want ${x.expect.join("|")}`}`,
    );
  for (const x of p.none) console.log(`[advice-report] ${label} ${over(x, floor) ? "NONE-THROUGH" : x.gated ? "NONE-GATED" : "NONE"}${x.score.toFixed(2)}/${x.strength.toFixed(3)} ${x.id} :: ${x.q}`);
  const c = counts(p, floor);
  console.log(`[advice-report] ${label} first ${c.first}/${p.held.length}, wrong ${c.wrong}, refused ${c.refused}, near misses through ${c.through}/${p.none.length}`);
}

const over = (p: Point, floor: SearchFloor) => !p.gated && floor.some((f) => p.score >= f.score && p.strength >= f.strength);

/** The two-quadrant floor that lets no near miss through and keeps the most held-out questions first. */
function bestFloor(held: Point[], none: Point[], minStrength = 0): { floor: SearchFloor; first: number; wrong: number } {
  const ts = [...new Set([minStrength, ...[...held, ...none].map((p) => p.strength).filter((s) => s >= minStrength)])].sort((a, b) => a - b);
  const quads = ts.map((t) => {
    const above = none.filter((p) => p.strength >= t).map((p) => p.score);
    return { score: above.length ? Math.max(...above) + 1e-6 : 0, strength: t };
  });
  let best = { floor: [quads[0], quads[0]] as SearchFloor, first: -1, wrong: Infinity };
  for (let i = 0; i < quads.length; i++) {
    for (let j = i; j < quads.length; j++) {
      const floor: SearchFloor = [quads[i], quads[j]];
      const first = held.filter((p) => p.good && over(p, floor)).length;
      const wrong = held.filter((p) => !p.good && over(p, floor)).length;
      if (first > best.first || (first === best.first && wrong < best.wrong)) best = { floor, first, wrong };
    }
  }
  return best;
}

describe("the floor, fitted on fixtures/en.json", () => {
  it("the fixtures are what the design says: every entry reached, near misses present", () => {
    const reached = new Set(QUESTIONS.flatMap((x) => x.expect));
    // adv12: not the triage entry: it is never ranked (the symptom route reaches it; advice.symptom.test.ts).
    for (const id of ADVICE_IDS.filter((x) => x !== TRIAGE_ID)) expect(reached.has(id), id).toBe(true);
    expect(NONE.length).toBeGreaterThanOrEqual(40);
  });

  it("no near miss gets an entry, and the held-out questions stay at or over the line", () => {
    const tune = points(ADVICE_ASK_WEIGHT);
    const through = tune.none.filter((p) => over(p, ADVICE_FLOOR));
    const first = tune.held.filter((p) => p.good && over(p, ADVICE_FLOOR));
    if (REPORT) report("tune", tune, ADVICE_FLOOR);
    expect(through.map((p) => `${p.q} → ${p.id} ${p.score.toFixed(2)}/${p.strength.toFixed(3)}`)).toEqual([]);
    expect(first.length).toBeGreaterThanOrEqual(FIRST_AT_LEAST);
    expect(unjudgedWrong(tune)).toEqual([]);
    // adv6 (review R2): measured through the guard; no held-out advice question is refused.
    expect(tune.held.filter((p) => p.refused).map((p) => p.q)).toEqual([]);
  });

  it("the test set (fixtures/en-2.json): no near miss through, and the line holds", () => {
    const test = points(ADVICE_ASK_WEIGHT, ADVICE_ANSWER_WEIGHT, ADVICE_RANK, TEST);
    if (REPORT) report("test", test, ADVICE_FLOOR);
    const through = test.none.filter((p) => over(p, ADVICE_FLOOR));
    expect(through.map((p) => `${p.q} → ${p.id} ${p.score.toFixed(2)}/${p.strength.toFixed(3)}`)).toEqual([]);
    expect(counts(test, ADVICE_FLOOR).first).toBeGreaterThanOrEqual(TEST_FIRST_AT_LEAST);
    expect(unjudgedWrong(test)).toEqual([]);
    expect(test.held.filter((p) => p.refused).map((p) => p.q)).toEqual([]);
  });

  it("the second test set (fixtures/en-3.json): no near miss through, and the line holds", () => {
    const test = points(ADVICE_ASK_WEIGHT, ADVICE_ANSWER_WEIGHT, ADVICE_RANK, TEST3);
    if (REPORT) report("test3", test, ADVICE_FLOOR);
    const through = test.none.filter((p) => over(p, ADVICE_FLOOR));
    expect(through.map((p) => `${p.q} → ${p.id} ${p.score.toFixed(2)}/${p.strength.toFixed(3)}`)).toEqual([]);
    expect(counts(test, ADVICE_FLOOR).first).toBeGreaterThanOrEqual(TEST3_FIRST_AT_LEAST);
    expect(unjudgedWrong(test)).toEqual([]);
    expect(test.held.filter((p) => p.refused).map((p) => p.q)).toEqual([]);
  });

  /**
   * en-4's near misses that still get an entry after the three class fixes
   * (adv6, `plans/coach/progress/adv6.md`): each a technique answer to a
   * symptom whose cause the words cannot tell (a buzz, a rattle) or a question
   * that names a technique (a bend, pressing hard). Judged, listed, not tuned away.
   */
  const EN4_THROUGH_JUDGED = [
    "my bass wont hold pitch when i bend → technique.bends",
    "why do my barre chords sound out of pitch even when pressed hard → chords.barre",
    // adv8: "why does my guitar buzz on the 5th fret" is refused now (a buzz at a named fret is set-up).
    // adv9: "there is a rattle on the bass when i play open a" is refused (a rattle on a named string, no fretting cue).
  ];

  it("en-4 (adv6, near misses only): through the guard and the floor, only the judged ones get an entry", () => {
    expect(TEST4.none.length).toBe(60);
    const four = points(ADVICE_ASK_WEIGHT, ADVICE_ANSWER_WEIGHT, ADVICE_RANK, TEST4);
    expect(four.none.filter((p) => over(p, ADVICE_FLOOR)).map((p) => `${p.q} → ${p.id}`)).toEqual(EN4_THROUGH_JUDGED);
  });

  it.runIf(REPORT)("en-4 (adv6): near misses only, measured once through adviceFor's pipeline (ADVICE_REPORT=1)", () => {
    const four = points(ADVICE_ASK_WEIGHT, ADVICE_ANSWER_WEIGHT, ADVICE_RANK, TEST4);
    const stopped = TEST4.none.filter((q) => !reachesLookup(q));
    for (const q of stopped)
      console.log(`[advice-report] test4 STOPPED ${asksAboutTuning(q) ? "tuning" : asksAboutPain(q) ? "pain" : matchCard(q) ? "card" : "notAdvice"} :: ${q}`);
    report("test4", four, ADVICE_FLOOR);
    for (const x of four.none.filter((p) => over(p, ADVICE_FLOOR))) console.log(`[advice-report] test4 SHOWN ${x.id} :: ${x.q} :: ${FILE.entries[x.id as keyof typeof FILE.entries]?.answer}`);
  });

  /**
   * en-5's wrong entries (adv7 measured 148 of 166 and seven wrong; a development set since adv8),
   * each judged: harmless on-topic ("what should i play first when i pick up the guitar" gets the
   * first-weeks card, titled as a beginner's question), and the two guitar muting questions
   * answered with the bass's muting entry, now under the heading "How to mute on bass", so visibly the
   * answer to another instrument's question. adv8 moved the bass asks off the theory entry (review
   * adv7 finding 5): "what should a bass player actually play" no longer gets reading.theory.
   */
  const EN5_WRONG = [
    "what should i play first when i pick up the guitar → practice.firstWeeks",
    "what does off beat mean → metronome.pocket",
    "what is a count in for → rhythm.counting",
    "any trick for switching between chords easier → chords.changes",
    "strings ring out when i dont want them to, how to mute → bass.muting",
    "my playing is noisy and sloppy with random string noise → bass.muting",
  ];
  /**
   * en-6's near misses through the guard, the floor and the gate (adv7 measured nine of 61; a
   * development set since adv8). adv8's set-up class, strings-as-gear class, bare next / previous
   * command, degree-of-a-note fact, intonation symptom and the out-of-vocabulary gate stop eight;
   * left: a bend's question answered with the bends card (the R1 decision, harmless).
   */
  const EN6_THROUGH = ["my G string keeps going sharp after a bend → technique.bends"];

  it("en-5 (adv7's fresh test, a development set since adv8): 148 of 166 first, the judged six wrong, none refused", () => {
    const five = points(ADVICE_ASK_WEIGHT, ADVICE_ANSWER_WEIGHT, ADVICE_RANK, TEST5);
    expect(five.held.length).toBe(166);
    expect(counts(five, ADVICE_FLOOR).first).toBeGreaterThanOrEqual(148);
    expect(five.held.filter((p) => !p.good && over(p, ADVICE_FLOOR)).map((p) => `${p.q} → ${p.id}`)).toEqual(EN5_WRONG);
    expect(five.held.filter((p) => p.refused).map((p) => p.q)).toEqual([]);
  });

  it("en-6 (adv7's fresh near misses, a development set since adv8): only the judged one gets an entry", () => {
    const six = points(ADVICE_ASK_WEIGHT, ADVICE_ANSWER_WEIGHT, ADVICE_RANK, TEST6);
    expect(TEST6.none.length).toBe(61);
    expect(six.none.filter((p) => over(p, ADVICE_FLOOR)).map((p) => `${p.q} → ${p.id}`)).toEqual(EN6_THROUGH);
  });

  it.runIf(REPORT)("en-7 and en-8 (adv8): the fresh test, through adviceFor's pipeline (ADVICE_REPORT=1)", () => {
    const title = (id: string | null) => (id ? FILE.entries[id as keyof typeof FILE.entries]?.title : "");
    const seven = points(ADVICE_ASK_WEIGHT, ADVICE_ANSWER_WEIGHT, ADVICE_RANK, TEST7);
    report("test7", seven, ADVICE_FLOOR);
    for (const x of seven.held.filter((p) => !p.good && over(p, ADVICE_FLOOR)))
      console.log(`[advice-report] test7 SHOWN ${x.id} "${title(x.id)}" :: ${x.q} :: ${FILE.entries[x.id as keyof typeof FILE.entries]?.answer}`);
    const eight = points(ADVICE_ASK_WEIGHT, ADVICE_ANSWER_WEIGHT, ADVICE_RANK, TEST8);
    for (const q of TEST8.none.filter((q) => !reachesLookup(q)))
      console.log(`[advice-report] test8 STOPPED ${asksAboutTuning(q) ? "tuning" : asksAboutPain(q) ? "pain" : matchCard(q) ? "card" : tuningSymptom(q) ? "symptom" : "notAdvice"} :: ${q}`);
    report("test8", eight, ADVICE_FLOOR);
    for (const x of eight.none.filter((p) => over(p, ADVICE_FLOOR)))
      console.log(`[advice-report] test8 SHOWN ${x.id} "${title(x.id)}" :: ${x.q} :: ${FILE.entries[x.id as keyof typeof FILE.entries]?.answer}`);
  });

  /**
   * en-7's wrong entries at the one measurement (adv8, `plans/coach/progress/adv8.md`), judged: ten
   * a teacher's answer on the same or a near subject; four off topic ("my playing sounds messy and
   * noisy" → power chords, "does singing make me a better player" → comparing, "i play too much when
   * jamming" → fretting pressure, "a habit of picking up the guitar" → speed), each under a heading
   * that names the other question. None misleading. Recorded, not tuned on.
   */
  const EN7_WRONG = [
    "my hands feel stiff and my timing is off at the start of playing, what helps → speed.tension",
    "my timing drifts, will a metronome fix it → metronome.losingClick",
    "how do i make switching chords smaller and easier on the hand → chords.strumAndChange",
    "barre chords how to get all the strings ringing → chords.cleanChords",
    "5 chords sound messy, extra strings ringing → chords.cleanChords",
    "notes buzz unless i press really hard → fretting.pressure",
    "my playing sounds messy and noisy, what to work on → chords.power",
    "how do i get better at hearing notes and finding them on the guitar → ear.sing",
    "does singing make me a better player → mind.comparing",
    "jam with a band for the first time, tips → jam.mistakes",
    "i play too much when jamming and it sounds crowded → fretting.pressure",
    "make my bass line punchier or smoother → bass.rootNotes",
    "how to build a habit of picking up the guitar → speed.build",
    "playing feels like hard work and i get tired, am i doing too much → fretting.pressure",
  ];
  /**
   * en-8's near misses that get an entry at the one measurement (adv8): fourteen of 80, judged with
   * the card's heading over the answer. One misleading: "fret buzz on just the b string" under
   * "Placing the fingertip just behind the fret" (adv8's heading; since adv9 "Where to place the
   * fretting finger"), a set-up symptom answered as if the finger were the cause. One borderline
   * ("open chords sound off even though every string is in pitch" under "Getting every string in a
   * chord to ring", since adv9 "Why a string in a chord does not ring"; review adv9a G: an intonation
   * symptom, still answered, still open). The rest irrelevant, not misleading: two pitch
   * symptoms and a snapping string under headings that plainly answer other questions, a bend's
   * question answered with bends, a buzz "when I play loud" under "Playing louder and softer", and
   * eight unrelated questions (exams, a language, typing, Python, running, maths, an interview, a
   * poem) under music headings. Recorded, not tuned on.
   */
  const EN8_THROUGH = [
    "why does my g string go flat every time i bend → technique.bends",
    "my open chords sound off even though every string is in pitch → chords.cleanChords",
    // adv14 (re-read of adv13, finding 3): "notes get sharper the higher i play on the neck" is refused, a tuning
    // symptom ("sharper", "the higher i play"), under every route: the one change to "off".
    // adv9 (review adv8 finding 1): "fret buzz on just the b string" is refused, a buzz at a named string with no fretting cue.
    // adv9c (review adv9a G): "my high e string keeps snapping at the bridge" is refused, a string that keeps snapping.
    "strings buzz when i play loud but not soft → picking.dynamics",
    "best way to learn faster for exams → songs.learn",
    "best way to memorise vocabulary in a new language → songs.learn",
    "how can i raise my tempo when typing → practice.raiseTempo",
    "how do i fix a repeating mistake in my python loop → practice.mistakes",
    "best way to warm up before a run → practice.warmUp",
    "how do i work out a hard maths problem step by step → songs.byEar",
    "how do i calm my nerves before a job interview → mind.nerves",
    "how do i learn a poem by heart → songs.memorise",
  ];

  it("en-7 (adv8's fresh test, a development set since adv9): 138 of 166 first, the judged fourteen wrong, none refused", () => {
    const seven = points(ADVICE_ASK_WEIGHT, ADVICE_ANSWER_WEIGHT, ADVICE_RANK, TEST7);
    expect(seven.held.length).toBe(166);
    // adv8 measured 137; adv9's dropped "shake" fold let "my vibrato wobbles unevenly" past the gate.
    expect(counts(seven, ADVICE_FLOOR).first).toBeGreaterThanOrEqual(138);
    expect(seven.held.filter((p) => !p.good && over(p, ADVICE_FLOOR)).map((p) => `${p.q} → ${p.id}`)).toEqual(EN7_WRONG);
    expect(seven.held.filter((p) => p.refused).map((p) => p.q)).toEqual([]);
  });

  it("en-8 (adv8's fresh near misses, a development set since adv9): exactly the recorded ones get an entry", () => {
    const eight = points(ADVICE_ASK_WEIGHT, ADVICE_ANSWER_WEIGHT, ADVICE_RANK, TEST8);
    expect(TEST8.none.length).toBe(80);
    expect(eight.none.filter((p) => over(p, ADVICE_FLOOR)).map((p) => `${p.q} → ${p.id}`)).toEqual(EN8_THROUGH);
  });

  it.runIf(REPORT)("en-9 (adv9a): the fresh test, through adviceFor's pipeline (ADVICE_REPORT=1)", () => {
    const title = (id: string | null) => (id ? FILE.entries[id as keyof typeof FILE.entries]?.title : "");
    const nine = points(ADVICE_ASK_WEIGHT, ADVICE_ANSWER_WEIGHT, ADVICE_RANK, TEST9);
    for (const q of TEST9.none.filter((q) => !reachesLookup(q)))
      console.log(`[advice-report] test9 STOPPED ${asksAboutTuning(q) ? "tuning" : asksAboutPain(q) ? "pain" : matchCard(q) ? "card" : tuningSymptom(q) ? "symptom" : "notAdvice"} :: ${q}`);
    report("test9", nine, ADVICE_FLOOR);
    for (const x of [...nine.held.filter((p) => !p.good && over(p, ADVICE_FLOOR)), ...nine.none.filter((p) => over(p, ADVICE_FLOOR))])
      console.log(`[advice-report] test9 SHOWN ${x.id} "${title(x.id)}" :: ${x.q}`);
  });

  /**
   * en-9 at its one measurement (adv9a, `coach-adv9a-fresh`, `plans/coach/progress/adv9.md`), pinned,
   * not tuned on. Technique: 15 of 20 first, three wrong (two muting questions under "How to mute on
   * bass", one under "How to palm mute": the same subject), two with nothing. Near misses: 14 of 40
   * stopped by the guard, 8 through: one misleading (low action answered with finger placement), two
   * dead-note symptoms under the slides heading (irrelevant), five unrelated.
   */
  const EN9_WRONG = [
    "other strings ring when i dont want them to, how do i stop that → bass.muting",
    "my playing sounds sloppy and noisy what makes it clean → bass.muting",
    "which finger mutes the strings on the low side when i play a note → picking.palmMute",
  ];
  const EN9_THROUGH = [
    // adv9c (review adv9a finding 2): "strings sit really close to the frets and buzz on the low end" is
    // refused, a buzz at a region of the strings. adv11 (the fault's sound is not only a buzz): "notes die
    // out at the 7th fret on the a string" and "sustain dies quickly on one note, d on the g string" are
    // refused too, a note that dies at a fret or on a named string with no cue of the hands.
    "how do i warm up before a 10k run → practice.warmUp",
    "tips to memorise my exam notes fast → reading.neck",
    "how do i stop making mistakes in excel → practice.mistakes",
    "best way to mute a group chat → songs.learn",
    "how long to practise driving before my test → practice.shortOften",
  ];

  it("en-9 (adv9a's fresh test, a development set since adv9c): 15 of 20 first, the three wrong and five through as recorded (adv11: seven before)", () => {
    const nine = points(ADVICE_ASK_WEIGHT, ADVICE_ANSWER_WEIGHT, ADVICE_RANK, TEST9);
    expect(nine.held.length).toBe(20);
    expect(TEST9.none.length).toBe(40);
    expect(counts(nine, ADVICE_FLOOR).first).toBeGreaterThanOrEqual(15);
    expect(nine.held.filter((p) => !p.good && over(p, ADVICE_FLOOR)).map((p) => `${p.q} → ${p.id}`)).toEqual(EN9_WRONG);
    expect(nine.none.filter((p) => over(p, ADVICE_FLOOR)).map((p) => `${p.q} → ${p.id}`).sort()).toEqual([...EN9_THROUGH].sort());
  });

  it.runIf(REPORT)("en-10 (adv9c): the fresh test, through adviceFor's pipeline (ADVICE_REPORT=1)", () => {
    const title = (id: string | null) => (id ? FILE.entries[id as keyof typeof FILE.entries]?.title : "");
    const ten = points(ADVICE_ASK_WEIGHT, ADVICE_ANSWER_WEIGHT, ADVICE_RANK, TEST10);
    for (const q of TEST10.none.filter((q) => !reachesLookup(q)))
      console.log(`[advice-report] test10 STOPPED ${asksAboutTuning(q) ? "tuning" : asksAboutPain(q) ? "pain" : matchCard(q) ? "card" : tuningSymptom(q) ? "symptom" : "notAdvice"} :: ${q}`);
    for (const q of TEST10.questions.map((x) => x.q).filter((q) => !reachesLookup(q)))
      console.log(`[advice-report] test10 REFUSED-TECHNIQUE ${asksAboutTuning(q) ? "tuning" : asksAboutPain(q) ? "pain" : matchCard(q) ? "card" : tuningSymptom(q) ? "symptom" : "notAdvice"} :: ${q}`);
    report("test10", ten, ADVICE_FLOOR);
    for (const x of [...ten.held.filter((p) => !p.good && over(p, ADVICE_FLOOR)), ...ten.none.filter((p) => over(p, ADVICE_FLOOR))])
      console.log(`[advice-report] test10 SHOWN ${x.id} "${title(x.id)}" :: ${x.q}`);
  });

  /**
   * en-10 at its one measurement (adv9c, `coach-adv9cl-fresh`, `plans/coach/progress/adv9c.md`),
   * pinned, not tuned on. Technique: 15 of 20 first, three wrong (a guitar's noise under "How to mute
   * on bass", a hands-out-of-sync question under hammer-ons, a finger touching the next string under
   * "How hard to press a note"), two refused by guards older than this leg (a card's question; "cramp"
   * as pain). Repair or unanswerable: none of 25 through (19 stopped by the guard, 6 under the floor or
   * gated, fret sprout at 0.217 strength the closest). Everyday: four of 15 through.
   */
  const EN10_WRONG = [
    "my playing sounds sloppy and noisy, how do i clean it up → bass.muting",
    "fretted note comes after the pick so it sounds off → technique.legato",
    "my finger touches the next string and kills the note → fretting.pressure",
  ];
  const EN10_THROUGH = [
    "how long should i practice my taxes before filing → practice.shortOften",
    "how do i get better at chess, slow or fast games → practice.slowFirst",
    "how to keep a steady hand when painting → picking.strumPatterns",
    "best way to learn to type faster → songs.learn",
  ];
  const EN10_REFUSED = ["what pressure should i use for a clean note, just behind the fret?", "wide stretch makes my hand cramp, what can i change"];

  it("en-10 (adv9c, the fresh test, measured once): 15 of 20 first, the three wrong, two refused and four through as recorded", () => {
    const ten = points(ADVICE_ASK_WEIGHT, ADVICE_ANSWER_WEIGHT, ADVICE_RANK, TEST10);
    expect(ten.held.length).toBe(20);
    expect(TEST10.none.length).toBe(40);
    expect(counts(ten, ADVICE_FLOOR).first).toBeGreaterThanOrEqual(15);
    expect(ten.held.filter((p) => !p.good && over(p, ADVICE_FLOOR)).map((p) => `${p.q} → ${p.id}`)).toEqual(EN10_WRONG);
    expect(ten.held.filter((p) => p.refused).map((p) => p.q)).toEqual(EN10_REFUSED);
    expect(ten.none.filter((p) => over(p, ADVICE_FLOOR)).map((p) => `${p.q} → ${p.id}`).sort()).toEqual([...EN10_THROUGH].sort());
  });

  it("adv8: the gate holds a mostly unknown question to a content word, and costs no development question", () => {
    const index = buildAdviceIndex(FILE, "en");
    const tomatoes = rankAdvice("best way to grow tomatoes", index, null)[0];
    expect(tomatoes.unknownShare).toBeGreaterThanOrEqual(0.5);
    expect(passesGate(tomatoes)).toBe(false);
    const known = rankAdvice("how should I practise chord changes", index, null)[0];
    expect(passesGate(known)).toBe(true);
    for (const set of [TUNE, TEST, TEST3, TEST5]) {
      const p = points(ADVICE_ASK_WEIGHT, ADVICE_ANSWER_WEIGHT, ADVICE_RANK, set);
      const off = points(ADVICE_ASK_WEIGHT, ADVICE_ANSWER_WEIGHT, ADVICE_RANK, set, "off");
      expect(counts(p, ADVICE_FLOOR).first).toBe(counts(off, ADVICE_FLOOR).first);
    }
  });

  it.runIf(REPORT)("en-5 and en-6 (adv7): the fresh test, through adviceFor's pipeline (ADVICE_REPORT=1)", () => {
    const five = points(ADVICE_ASK_WEIGHT, ADVICE_ANSWER_WEIGHT, ADVICE_RANK, TEST5);
    report("test5", five, ADVICE_FLOOR);
    for (const x of five.held.filter((p) => !p.good && over(p, ADVICE_FLOOR)))
      console.log(`[advice-report] test5 SHOWN ${x.id} :: ${x.q} :: ${FILE.entries[x.id as keyof typeof FILE.entries]?.answer}`);
    const six = points(ADVICE_ASK_WEIGHT, ADVICE_ANSWER_WEIGHT, ADVICE_RANK, TEST6);
    for (const q of TEST6.none.filter((q) => !reachesLookup(q)))
      console.log(`[advice-report] test6 STOPPED ${asksAboutTuning(q) ? "tuning" : asksAboutPain(q) ? "pain" : matchCard(q) ? "card" : tuningSymptom(q) ? "symptom" : "notAdvice"} :: ${q}`);
    report("test6", six, ADVICE_FLOOR);
    for (const x of six.none.filter((p) => over(p, ADVICE_FLOOR)))
      console.log(`[advice-report] test6 SHOWN ${x.id} :: ${x.q} :: ${FILE.entries[x.id as keyof typeof FILE.entries]?.answer}`);
  });

  it.runIf(REPORT)("what never reaches the lookup (ADVICE_REPORT=1)", () => {
    for (const [label, set] of [["tune", TUNE], ["test", TEST], ["test3", TEST3]] as const)
      for (const q of set.none)
        if (!reachesLookup(q))
          console.log(`[advice-report] ${label} STOPPED ${asksAboutTuningOrPain(q) ? "tuning/pain" : matchCard(q) ? "card" : "notAdvice"} :: ${q}`);
  });

  it.runIf(REPORT)("candidate floors with a margin (ADVICE_REPORT=1)", () => {
    const tune = points(ADVICE_ASK_WEIGHT);
    const test = points(ADVICE_ASK_WEIGHT, ADVICE_ANSWER_WEIGHT, ADVICE_RANK, TEST);
    const test3 = points(ADVICE_ASK_WEIGHT, ADVICE_ANSWER_WEIGHT, ADVICE_RANK, TEST3);
    const test4 = points(ADVICE_ASK_WEIGHT, ADVICE_ANSWER_WEIGHT, ADVICE_RANK, TEST4);
    // adv7: every development set's near misses, en-4's judged four left out (they are over any floor).
    const judged = new Set(EN4_THROUGH_JUDGED.map((s) => s.split(" → ")[0]));
    const none = [...tune.none, ...test.none, ...test3.none, ...test4.none.filter((p) => !judged.has(p.q))];
    // Nearest to the floor's edge in either quadrant: the highest strength among those over 4 and the highest score.
    const nearest = [...none].sort((a, b) => b.score * b.strength - a.score * a.strength).slice(0, 8);
    for (const p of nearest) console.log(`[advice-report] NEAREST ${p.score.toFixed(2)}/${p.strength.toFixed(3)} ${p.id} :: ${p.q}`);
    for (const floor of [
      [{ score: 7.0, strength: 0.22 }, { score: 4.5, strength: 0.36 }],
      [{ score: 7.0, strength: 0.22 }, { score: 4.5, strength: 0.38 }],
      [{ score: 7.0, strength: 0.22 }, { score: 4.5, strength: 0.4 }],
      [{ score: 7.0, strength: 0.22 }, { score: 4.0, strength: 0.4 }],
      [{ score: 7.0, strength: 0.22 }, { score: 3.5, strength: 0.4 }],
      [{ score: 7.0, strength: 0.22 }, { score: 3.5, strength: 0.45 }],
      [{ score: 7.5, strength: 0.22 }, { score: 4.5, strength: 0.38 }],
      [{ score: 7.0, strength: 0.24 }, { score: 4.5, strength: 0.38 }],
      [{ score: 7.0, strength: 0.2 }, { score: 4.5, strength: 0.38 }],
      [{ score: 8.0, strength: 0.2 }, { score: 4.5, strength: 0.38 }],
      [{ score: 6.5, strength: 0.24 }, { score: 4.0, strength: 0.4 }],
      [{ score: 7.5, strength: 0.24 }, { score: 5.0, strength: 0.38 }],
    ] as SearchFloor[]) {
      const [a, b, c] = [counts(tune, floor), counts(test, floor), counts(test3, floor)];
      const through = none.filter((p) => over(p, floor)).length;
      console.log(
        `[advice-report] CAND ${floor.map((x) => `${x.score}/${x.strength}`).join(" or ")}: tune ${a.first} wrong ${a.wrong}; test ${b.first} wrong ${b.wrong}; test3 ${c.first} wrong ${c.wrong}; dev near misses through ${through}`,
      );
    }
  });

  it.runIf(REPORT)("the out-of-vocabulary gate: what it costs and stops on the six development sets (ADVICE_REPORT=1)", () => {
    const sets = [TUNE, TEST, TEST3, TEST4, TEST5, TEST6];
    const run = (gate: AdviceGateMode, n: number) => sets.map((s) => points(ADVICE_ASK_WEIGHT, ADVICE_ANSWER_WEIGHT, ADVICE_RANK, s, gate, n));
    {
      // How many entries' asks hold a word (the generic list's measure).
      const idx = buildAdviceIndex(FILE, "en");
      const df = (w: string) => idx.entryTerms.filter((s) => s.has(w)).length;
      for (const q of ["best way to grow tomatoes", "how do I get better at chess", "next song"]) {
        const h = rankAdvice(q, buildAdviceIndex(FILE, "en", ADVICE_ASK_WEIGHT, ADVICE_ANSWER_WEIGHT, ADVICE_RANK, undefined, 2), null)[0];
        console.log(`[advice-report] PROBE ${q} → ${h?.id} ${h?.score.toFixed(2)}/${h?.strength.toFixed(3)} content ${h?.content} known ${h?.known} share ${h?.unknownShare} refused ${adviceRefuses(q)}`);
      }
      console.log(`[advice-report] DF ${["best", "way", "better", "good", "learn", "play", "next", "start", "get", "make", "thing", "chord", "pick", "string", "song", "bass", "fast", "click", "grow", "tomatoe", "chess"].map((w) => `${w}=${df(w)}`).join(" ")}`);
    }
    const sum = (ps: ReturnType<typeof run>) =>
      ps.reduce((a, p) => {
        const c = counts(p, ADVICE_FLOOR);
        return { first: a.first + c.first, wrong: a.wrong + c.wrong, through: a.through + c.through };
      }, { first: 0, wrong: 0, through: 0 });
    const off = run("off", ADVICE_GENERIC_OVER);
    const o = sum(off);
    console.log(`[advice-report] GATE off: first ${o.first}, wrong ${o.wrong}, near misses through ${o.through}`);
    for (const mode of ["always", "oov", "half"] as const)
    for (const n of [1, 2, 3, 4, 6, 8, 12]) {
      const on = run(mode, n);
      const s = sum(on);
      console.log(`[advice-report] GATE ${mode} over ${n}: first ${s.first}, wrong ${s.wrong}, near misses through ${s.through}`);
      if (n !== ADVICE_GENERIC_OVER || mode !== ADVICE_GATE_MODE) continue;
      const index = buildAdviceIndex(FILE, "en", ADVICE_ASK_WEIGHT, ADVICE_ANSWER_WEIGHT, ADVICE_RANK, undefined, n);
      console.log(`[advice-report] GENERIC (${index.generic.size}): ${[...index.generic].sort().join(" ")}`);
      on.forEach((p, i) => {
        const was = off[i];
        p.held.forEach((x, j) => {
          if (over(was.held[j], ADVICE_FLOOR) && !over(x, ADVICE_FLOOR)) console.log(`[advice-report] GATE-COST ${x.good ? "first" : "wrong"} ${x.id} :: ${x.q}`);
        });
        p.none.forEach((x, j) => {
          if (over(was.none[j], ADVICE_FLOOR) && !over(x, ADVICE_FLOOR)) console.log(`[advice-report] GATE-STOPS ${x.id} :: ${x.q}`);
        });
      });
    }
  });

  it.runIf(REPORT)("the grid (ADVICE_REPORT=1)", () => {
    const grid: Array<[AdviceRank, number, number]> = [
      ["pooled", 1, 0],
      ["pooled", 2, 0],
      ["bestAsk", 1, 0],
      ["distinct", 1, 0],
    ];
    for (const [rank, weight, answerWeight] of grid) {
      const tune = points(weight, answerWeight, rank);
      const test = points(weight, answerWeight, rank, TEST);
      for (const minStrength of [0, 0.15, 0.2, 0.25]) {
        // Fitted on the tuning set's questions, with no near miss of either set through.
        const best = bestFloor(tune.held, [...tune.none, ...test.none], minStrength);
        const f = best.floor.map((x) => `${x.score.toFixed(2)}/${x.strength.toFixed(3)}`).join(" or ");
        const t = counts(test, best.floor);
        console.log(
          `[advice-report] GRID ${rank} asks ×${weight} answer ×${answerWeight} strength ≥ ${minStrength}: no floor tune ${tune.held.filter((p) => p.good).length}/${tune.held.length}, test ${test.held.filter((p) => p.good).length}/${test.held.length}; floor ${f}: tune first ${best.first} wrong ${best.wrong}; test first ${t.first} wrong ${t.wrong} through ${t.through}`,
        );
      }
    }
  });
});

describe("the guard's narrowed patterns, both sides (adv6, review R3)", () => {
  const ADVICE = [
    "how do I set up a practice routine",
    "how should I set up my practice space",
    "how do I memorise the notes of the fretboard",
    "how do I learn the notes in a song by ear",
    "how long have I got to practise before it gets easier",
    "how many hours have I to practise a day",
    // R1's other side: a technique that moves the pitch is a technique question.
    "my bends are flat",
    "my vibrato goes sharp",
    // The other side of the three en-4 classes.
    "which string is f sharp on",
    "how do I get faster at chord changes",
    "how do I switch to playing eighth notes",
    "how do I change between chords faster",
    // adv7's guard additions, the other side.
    "what should i play over a backing",
    "how do I hold the pick",
    "string skipping breaks my flow",
    "how do I loop a hard part to practise it",
    "how do I speed up my chord changes",
  ];
  for (const q of ADVICE) it(`"${q}" reaches the ranking`, () => expect(adviceRefuses(q)).toBe(false));
  const REFUSED = [
    "my guitar needs a setup",
    "should I get it set up",
    "how do I set up my guitar",
    "how much does a bass setup cost",
    "what notes are in a G major chord",
    "what notes are in g",
    "show me the notes of the E minor pentatonic scale",
    "notes in the key of e",
    "how many days have I practised",
    "how long did I practise yesterday",
    // R1: the tuning symptom without a tuning word.
    "my low E keeps going sharp",
    "my strings keep going flat",
    "my guitar won't stay in pitch",
    "my low E string keeps going sharp when I play chords",
    // The three classes fixed after en-4's one measurement (progress/adv6.md).
    "how do i get the b string to stop sounding sharp",
    "everything sounds a little flat",
    "am i getting faster this month",
    "have I got any cleaner since last week",
    "switch to eighth note subdivisions",
    "change it to triplets",
    // Review adv6 LOW 3 and LOW 4.
    "should I set my guitar up",
    "does my bass need setting up",
    "how often should I take my guitar for a setup",
    "the setup of my bass",
    "what notes are in an E7",
    "notes in Am",
    "notes in F#m",
    "what notes are in a g7 chord",
    "notes in a cmaj7",
    "what notes are in the blues scale",
    // adv7, from the development sets' near misses (en-4 and en.json).
    "loop the chorus",
    "what fits over an E minor chord",
    "what scale works over a g7",
    "my high e string just snapped",
    "I broke a string",
    "am i speeding up during this exercise",
    "how do I sit with a guitar",
    "what is good posture for bass",
    "my low e sounds wrong next to the other strings",
    "my guitar sounds off against the track",
  ];
  for (const q of REFUSED) it(`"${q}" is refused`, () => expect(adviceRefuses(q)).toBe(true));
});

describe("adv8: set-up symptoms, strings as gear, bare next / previous, the folds (review adv7 findings 1 to 4 and 6), both sides", () => {
  const REFUSED = [
    // Finding 1: set-up symptoms.
    "my high strings are too far from the fretboard",
    "the strings sit really high off the neck",
    "my strings are way too high",
    "high e string buzzing at the 3rd fret, is it the neck",
    "my b string buzzes on the fifth fret",
    "the 12th fret buzzes on the g string",
    "my guitar buzzes everywhere",
    "open strings buzz",
    "strings buzz when I play low on the neck",
    "is it my guitar or is it me",
    "could it be the neck",
    "is my neck warped",
    // Finding 2: strings as gear.
    "should I swap my strings",
    "switch to lighter strings",
    "how do I adjust string tension",
    "my strings feel stiff",
    "the strings feel too tight",
    "do flatwound strings sound better on bass",
    // Finding 3: a bare next / previous.
    "next song",
    "previous song",
    "the next one please",
    "go to the next song",
    "skip to the previous exercise",
    // en-6's theory fact and intonation symptom (now a development set).
    "what's the fifth of D",
    "chords sound off the higher up the neck I go",
  ];
  for (const q of REFUSED) it(`"${q}" is refused`, () => expect(adviceRefuses(q)).toBe(true));
  const ADVICE = [
    "my fingers lift too far from the fretboard",
    "how do I keep my fingers close to the fretboard",
    "my notes buzz when I fret them",
    "how do I stop fret buzz when I press",
    "how do I switch between strings when picking",
    "how do I switch to the higher strings smoothly",
    "how do I change chords faster",
    "my hands feel stiff when I play fast",
    "what should I learn next",
    "how do I move on to the next song in a set",
    // Finding 6: "a minor chord" is the article, not the chord A.
    "what scale works over a minor chord",
    "what should I play over a chord progression",
    "what's the fifth of a chord for",
  ];
  for (const q of ADVICE) it(`"${q}" reaches the ranking`, () => expect(adviceRefuses(q)).toBe(false));
  it("finding 6's other side: a named chord is still a fact", () => {
    expect(adviceRefuses("what scale works over A minor")).toBe(true);
    expect(adviceRefuses("what scale works over an a minor chord")).toBe(true);
  });
  it("findings 2 and 4: the polysemous folds are gone, and the nerve keys are the stem's", () => {
    for (const k of ["tension", "shake", "shaky", "shak", "nervou", "anxiou"]) expect(ADVICE_SYNONYMS[k], k).toBeUndefined();
    expect(adviceTokens("nervous anxious", "en")).toEqual(["nerve", "nerve"]);
    expect(adviceTokens("string tension", "en")).not.toContain("tense");
  });
});

describe("adv9: a buzz or rattle at a named string or place with no fretting cue is refused (review adv8 finding 1), both sides", () => {
  const REFUSED = [
    "fret buzz on just the b string",
    "my g string buzzes",
    "why is there a buzz on the high e",
    "the low e rattles",
    "buzzing on the d string only",
    "only one string buzzes",
    "there is a buzz on just one string",
    "buzz on the 3rd string",
    "the thinnest string buzzes a lot",
    "a rattle near the nut",
    "something buzzes near the bridge",
    "my bass rattles on the open a",
    "why does my b buzz",
  ];
  for (const q of REFUSED) it(`"${q}" is refused`, () => expect(adviceRefuses(q)).toBe(true));
  // The technique side: the same sound with the fretting hand in the question, or no named place.
  const ADVICE = [
    "my g string buzzes when I fret it",
    "the b string buzzes in my barre chord",
    "the b string buzzes when I play a C chord shape",
    "my fingertip touches the g string and it buzzes",
    // adv9c (review adv9a finding 1): "the high e buzzes unless I press hard" moved to the refused
    // side: needing a hard press to stop a buzz is the high-action symptom.
    "how do I stop the d string buzzing with my fingers",
    "how do I stop strings buzzing",
    "why does my note buzz",
    "my notes buzz when I fret them",
    "how do I stop a string buzzing",
    "my hammer-ons buzz on the g string",
    "how do I stop buzz",
  ];
  for (const q of ADVICE) it(`"${q}" reaches the ranking`, () => expect(adviceRefuses(q)).toBe(false));
  it("the one misleading answer of en-8 is closed", async () => {
    __setAdviceOfferedForTests(true);
    await loadAdvice("en");
    expect(adviceFor("fret buzz on just the b string", "en")).toBeNull();
    expect(adviceFor("why do my notes buzz when I fret them", "en")?.id).toBe("fretting.placement");
  });
});

describe("adv9c: a ruled-out fretting cue, a string group or region, the cue list's gaps, a snapping string (review adv9a findings 1 to 3 and G), both sides", () => {
  const REFUSED = [
    // Finding 1: a contrast or an everywhere clause cancels the cue.
    "the high e buzzes unless I press hard",
    "my e string buzzes no matter how hard I press",
    "the b string buzzes even when I press hard",
    "the g string buzzes on every chord",
    "buzzes on open a and d, never on fretted notes",
    "the d string rattles however hard I press it",
    "my low e buzzes whatever I do with my fingers",
    "the a string buzzes in all my chord shapes",
    // Finding 2: a group of strings or a region names the place.
    "my lower strings buzz",
    "the upper strings rattle",
    "the wound strings buzz a lot",
    "the treble strings buzz",
    "my bass rattles on the lower strings",
    "strings sit really close to the frets and buzz on the low end",
    "buzzing on the top strings",
    // G: a string that keeps snapping or breaking.
    "my high e string keeps snapping at the bridge",
    "why do i keep breaking strings",
  ];
  for (const q of REFUSED) it(`"${q}" is refused`, () => expect(adviceRefuses(q)).toBe(true));
  const ADVICE = [
    // Finding 1's other side: the cue outside the contrast still counts.
    "the b string buzzes even when I press hard, is my finger in the wrong place",
    "my fingers are too far from the fret and the g string buzzes no matter what",
    "the g string buzzes when I fret it",
    // Finding 2's other side: the same groups with the hand in the question.
    "my lower strings buzz when I fret them",
    "the wound strings buzz when my fingertip is flat",
    "how do I mute the lower strings",
    // "Bass strings" are a bass's strings: the muting entry's own ask stays a question.
    "bass strings ring and buzz",
    // Finding 3: the cues that refused technique questions.
    "how do I stop buzz when I fret the g string",
    "the high e buzzes when I use my pinky",
    "my low e buzzes when I squeeze too lightly",
    "the b string buzzes with my grip on the neck",
    "the low e buzzes when I pick hard",
    "the g string rattles when I strum too hard",
    // Review B's traces T1 and T2.
    "the d string buzzes when I slide up to the 7th fret",
    "the g string buzzes when my fingertip is too far from the fret",
    // G's other side: string skipping is technique.
    "string skipping breaks my flow",
  ];
  for (const q of ADVICE) it(`"${q}" reaches the ranking`, () => expect(adviceRefuses(q)).toBe(false));
});

describe("adv10: a contrast after the cue, the picking cue at a part, \"never\" as a contrast only (review adv9c findings 2 to 4), both sides", () => {
  const REFUSED = [
    // Finding 2 (and the owner's "I press hard but it still buzzes"): the hands' cue, then a contrast.
    "i press hard but the low e still buzzes",
    "pressing harder doesnt stop the buzz on my a string",
    "I press hard but it still buzzes",
    "i press really hard and it still buzzes",
    "my finger is right behind the fret but the note still buzzes",
    "pressing harder doesn't help, the chord buzzes anyway",
    "i tried pressing harder but it did not fix the buzz",
    "moving my finger closer to the fret won't stop the rattle",
    "squeezing harder doesn't make a difference, the g string buzzes",
    "it does not matter how hard I press the low e buzzes",
    // Finding 3: picking or strumming hard is no cue when a part of the instrument rattles.
    "my bridge rattles when i strum hard",
    "the pickups rattle when i dig in hard",
    "something in the body rattles when I pick hard",
    // Review adv10 finding 3: a part named anywhere keeps it hardware, a string named beside it or not.
    "my bridge rattles when i strum hard on the low e",
    "the pickups rattle when i dig in hard on the low strings",
    // Finding 4's other side: "never" before on / when / with, or over the hands' own action.
    "the b string buzzes when I play open, never when I fret it",
    "the g string buzzes and i never press hard",
  ];
  for (const q of REFUSED) it(`"${q}" is refused`, () => expect(adviceRefuses(q)).toBe(true));
  const ADVICE = [
    // Review adv9c B's traces T1 to T5 still rank.
    "my g string buzzes when i press it in a barre chord",
    "the b string always buzzes in my barre chords",
    "every time i barre f the high e string buzzes",
    "the high e buzzes on every chord because my fingers touch it",
    // Finding 4: "never" over an ordinary clause keeps the cue (T4).
    "i never know where to put my fingers so the g string buzzes",
    // Finding 2's other side: a cue after the contrast is a technique question; no cue before it says nothing.
    "i press hard but it still buzzes, is my finger in the wrong place",
    "my barre chord buzzes but i dont know why",
    "how do i make my chords stop buzzing",
    "my notes still buzz when i fret them, what am i doing wrong",
    // Finding 3's other side: picking or strumming hard on a string is the hands.
    "the low e buzzes when I pick hard",
    "the g string rattles when I strum too hard",
    // Review adv10 finding 1: a fretting word before the contrast that is no remedy tried still ranks.
    "i practice my chords every day but they still buzz",
    "my chords sound bad and still buzz",
    "my barre chord buzzes and moving my thumb did not help what else can i try",
    // Review adv10 finding 2: "never ... enough" is the player's own diagnosis.
    "i never press hard enough so the g string buzzes",
  ];
  for (const q of ADVICE) it(`"${q}" reaches the ranking`, () => expect(adviceRefuses(q)).toBe(false));
});

describe("adv11: a fault's every sound, and the remedy that did not help or the one place it happens (en-11's misleading card), both sides", () => {
  const REFUSED = [
    // (a) The sound: dead, choked, muted, muffled, dying, cutting out, fretting out, not ringing, a thud, a plink, sitar, tinny.
    "squeezing harder makes no difference, dead note on the 7th fret of the a string",
    "dead spot on the d string around the 5th fret",
    "the 9th fret on my g string just chokes",
    "notes fret out on the b string",
    "the note at the 14th fret dies straight away",
    "on the low e the 3rd fret sounds muffled",
    "notes cut out high up the neck",
    "my high e sounds tinny",
    "there is a thud instead of a note on the a string",
    "the d string plinks",
    "g string sounds like a sitar",
    "the 2nd fret doesnt ring",
    // (b) The remedy that did not help, or that the hands do not change.
    "i press as hard as i can and the note still sounds dead",
    "pushing harder changes nothing, the note chokes",
    "no matter how i press, that note is muffled",
    "however i fret it that note dies",
    "even with perfect technique the note sounds dead",
    "it is not my fingers, the note chokes every time",
    "my teacher gets the same dead note when he plays my guitar",
    "the note only dies on this guitar, my other guitar is fine",
    "it only chokes at that one fret",
    "a single note sounds dead, every other fret rings fine",
    "pressing harder does not help the muted note",
    // Review adv11 finding 1: any failed outcome, "still" without a conjunction, "is still dead", "even pressing", "fret 7".
    "squeezing harder made no change, dead note at fret 7 on the a string",
    "i pressed harder, the note still sounds dead",
    "i press as hard as i can and the note is still dead",
    "pressing down harder doesnt work, the note on the seventh fret is still dead",
    "even pressing really hard the note on my b string chokes",
    "i tried pressing harder, same result, the note sounds dead",
    "at the 7 on the a the note just thuds whatever i do",
    // Finding 2: a contrast before the remedy no longer hides the one after it (refused on e7e11ec7).
    "nothing helps, i press harder and move my finger closer but it still buzzes",
    "makes no difference, i press harder but it still buzzes",
    // Finding 3: one instrument, in any word order.
    "my notes only sound dead on this guitar",
    "the note is dead on my strat but fine on my acoustic",
    "it sounds dead here but fine on my other guitar",
    // Finding 4: the tone of a fault at a place.
    "my open a string sounds dull and lifeless",
    // Finding 5: old strings.
    "my strings sound dead after a week",
    "my strings went dead",
  ];
  for (const q of REFUSED) it(`"${q}" is refused`, () => expect(adviceRefuses(q)).toBe(true));
  const ADVICE = [
    // The entries' own subjects: the player's finger, a barre, distance from the fret. No fixed place, no failed remedy.
    "my notes sound dead when my finger touches the next string",
    "the g string sounds muted in my barre chord",
    "the b string does not ring in my c chord",
    "my notes do not ring because my finger is far from the fret",
    "how do i stop muting the high e with my ring finger",
    "my chords sound muffled, what am i doing wrong",
    "notes die out quickly when i play legato",
    "why do my notes sound choked when i bend",
    "how do i play dead notes",
    "how do i palm mute the low e",
    "my vibrato sounds dead",
    "notes fret out when i bend on the b string",
    // Unchanged from adv10: no remedy before the contrast; a cue left outside the ruled-out span.
    "i practice my chords every day but they still buzz",
    "no matter how hard i try my notes die out, is my thumb wrong",
    "the open strings in my g chord dont ring",
    // Review adv11 section C and finding 6: technique, no place and no failed remedy, or a cue of the hands.
    "why does my note sound dead when i fret it",
    "my notes sound muted when i play barre chords",
    "my notes die quickly, how do i get more sustain from my fretting hand",
    "my chords sound muffled no matter how much i practice",
    "ive tried everything and my barre chords are still muted",
    "my low e sounds too muffled when i palm mute",
    "how do i play dead notes on the low e",
    "how do i pick the thin strings cleanly",
    "my tone sounds thin when i pick",
  ];
  for (const q of ADVICE) it(`"${q}" reaches the ranking`, () => expect(adviceRefuses(q)).toBe(false));

  it("the read's fault paraphrases (fixtures/dev/fault-paraphrases.json, a development list): the lookup refuses them; the controls reach the ranking", () => {
    // "it only happens on this guitar not my other one" names no sound: the read left it to the floor (no class reads it).
    const NO_SOUND = ["it only happens on this guitar not my other one"];
    const through = faultParaphrases.fault.map((x) => x.q).filter((q) => !adviceRefuses(q));
    expect(through).toEqual(NO_SOUND);
    // Two controls are refused, costs the read named (finding 6, the safe direction, left): plain "strum" is no cue
    // of the hands, and a sound at a named fret is refused whatever the hands do.
    expect(faultParaphrases.control.map((x) => x.q).filter((q) => adviceRefuses(q))).toEqual([
      "the high e doesnt ring when i strum",
      "i get dead notes on the 5th fret when i slide",
    ]);
  });
});

describe("adv9c: no shake fold when a hand, finger or arm shakes (review adv9a finding 4), both sides", () => {
  it("a shaking hand keeps its own word, even \"on the strings\" or \"on every note\"", () => {
    for (const q of ["my hands shake on the strings when people watch", "my left hand shakes on every note", "my fingers start shaking on the strings"])
      expect(adviceTokens(q, "en"), q).not.toContain("vibrato");
    // The phrase still folds when the note is what shakes.
    for (const q of ["how do I shake a note", "how do I use my wrist to shake the note", "a nice shake on long notes"])
      expect(adviceTokens(q, "en"), q).toContain("vibrato");
  });
  it("the shaking hand never reaches the vibrato entry; \"my hand shakes during vibrato\" is a vibrato question", async () => {
    __setAdviceOfferedForTests(true);
    await loadAdvice("en");
    for (const q of ["my hands shake on the strings when people watch", "my left hand shakes on every note"])
      expect(adviceFor(q, "en")?.id ?? null, q).not.toBe("technique.vibrato");
    expect(adviceFor("my hand shakes during vibrato", "en")?.id).toBe("technique.vibrato");
  });
});

describe("adv9: a shaking hand is not vibrato (review adv8 finding 4), both sides", () => {
  it("\"shake\" no longer folds onto vibrato", () => {
    expect(adviceTokens("my hands shake when I play", "en")).not.toContain("vibrato");
    expect(adviceTokens("my hands shakes", "en")).not.toContain("vibrato");
    // Kept only as a phrase: shaking a note or the string is vibrato.
    expect(adviceTokens("how do I shake a note", "en")).toContain("vibrato");
    expect(adviceTokens("shaking the long notes", "en")).toContain("vibrato");
    expect(adviceTokens("a nice shake on long notes", "en")).toContain("vibrato");
  });
  it("\"my hands shake when I play\" never reaches the vibrato entry; the nerves entry may answer it", async () => {
    __setAdviceOfferedForTests(true);
    await loadAdvice("en");
    const index = buildAdviceIndex(FILE, "en");
    for (const q of ["my hands shake when I play", "my hands shake when people watch", "my hand shakes when I play for my friends"]) {
      // Not the best entry, and not over the floor (with no floor every entry sharing "play" ranks).
      expect(rankAdvice(q, index, null)[0]?.id, q).not.toBe("technique.vibrato");
      expect(rankAdvice(q, index).map((h) => h.id), q).not.toContain("technique.vibrato");
      expect([null, "mind.nerves"], q).toContain(adviceFor(q, "en")?.id ?? null);
    }
  });
  it("the technique side: vibrato questions still get the vibrato entry", async () => {
    __setAdviceOfferedForTests(true);
    await loadAdvice("en");
    for (const q of ["how do I shake a note", "how do I do vibrato", "my vibrato wobbles"]) expect(adviceFor(q, "en")?.id, q).toBe("technique.vibrato");
  });
});

describe("tuning symptoms: general advice only, never rule 1 (review adv6, findings 1, 2 and 5)", () => {
  const SYMPTOM = [
    "my low E keeps going sharp",
    "my strings keep going flat",
    "it won't stay in pitch",
    "my guitar won't stay in pitch",
    "my low E string always keeps going sharp when I play chords",
    "the G string goes flat after ten minutes",
    "my bass goes out every time I move it",
    "why does my guitar keep going out?",
    "my B string sounds a bit sharp",
    "it keeps going flat",
    "my guitar doesn't hold its pitch",
    "chords sound sour higher up the neck",
    "everything is sharp up the neck",
    "my guitar is out of pitch",
    "my G string drifts flat overnight",
    "how do I get the B string to stop sounding sharp",
    "everything sounds a little flat",
    // The review's "still get past" list.
    "my bass has gone flat",
    "my guitar has gone out again",
    "is my guitar sharp?",
    "my strings keep going down in pitch",
    "my D string detunes",
  ];
  for (const q of SYMPTOM) it(`"${q}" is a symptom: refused advice, and not rule 1's`, () => {
    expect(tuningSymptom(q) || asksAboutTuning(q)).toBe(true);
    expect(adviceRefuses(q)).toBe(true);
  });
  // The review's wrong catches and the technique side: never a symptom (pain is refused by the pain check, first).
  const NOT_SYMPTOM = [
    "sharp pain in my wrist when I play up the neck",
    "the strings cause sharp pain in my fingertips",
    "should I play with flat fingers higher up the neck",
    "where is the flat seven up the neck",
    "in F major the B is flat, right?",
    "so it is the flat third that makes a chord minor?",
    "how do I make it sound less flat",
    "how do I mute the strings with my palm flat",
    "my bass goes out when the drummer speeds up",
    "did the bass go out in bar 4",
    "everything I play sounds flat and boring",
    "how do I stay in pitch when I sing and play",
    "my strings are flat wound, ok for slap?",
    "my strings sound too sharp and tinny",
    "my bends are flat",
    "my bends keep going sharp",
    "my vibrato goes sharp",
    "my G string goes sharp when I press too hard",
    "my slides end up flat",
    "my playing is flat and boring",
    "which string is f sharp on",
    "how do I play a flat five",
    "my timing goes out in the fast part",
    "I keep going out of time",
    "my bass keeps going out of time",
  ];
  for (const q of NOT_SYMPTOM) it(`"${q}" is not a symptom`, () => expect(tuningSymptom(q)).toBe(false));
  it("the pain questions are refused by the pain check", () => {
    expect(asksAboutPain("sharp pain in my wrist when I play up the neck")).toBe(true);
    expect(asksAboutPain("the strings cause sharp pain in my fingertips")).toBe(true);
  });
});

describe("en-11 (adv10, the fresh test after the freeze 54ffe43f, measured once): pinned as measured, not tuned on", () => {
  // `plans/coach/progress/adv10.md`: the lookup's half of the one run (`coach-adv10-en11-4b`). Behind the
  // check, Standard 4B showed 3 of these 11 and Studio 8B 4, the set-up one (misleading) under both.
  // A development set since adv11: its misleading card ("squeezing harder makes no difference, dead note on
  // the 7th fret of the a string → fretting.pressure") is refused by adv11's classes, so 10 reach an entry now.
  const EN11_THROUGH = [
    "tips to warm up before lifting weights → practice.warmUp",
    "how do i slow down when typing so i make fewer mistakes → practice.slowFirst",
    "my hands shake from nerves before a presentation at work → mind.nerves",
    "how do i build speed for a 5k → speed.build",
    "what is a good daily routine for studying → practice.routine",
    "how to stop making the same mistake in chess openings → practice.mistakes",
    "how to hammer a nail without bending it → technique.legato",
    "stage fright before a school play, what helps → mind.nerves",
    "how to speed up my phone, it is so slow → practice.slowFirst",
    "how to get past a plateau in the gym → practice.plateau",
  ];
  it("10 of the 80 out of scope reach an entry (11 when measured), 33 of 40 technique questions get the right one first", async () => {
    __setAdviceOfferedForTests(true);
    await loadAdvice("en");
    const set = enFixtures11 as { questions: { q: string; expect: string[] }[]; none: string[] };
    expect(set.none.length).toBe(80);
    expect(set.questions.length).toBe(40);
    const through = set.none.flatMap((q) => {
      const hit = adviceFor(q, "en");
      return hit ? [`${q} → ${hit.id}`] : [];
    });
    expect(through.sort()).toEqual([...EN11_THROUGH].sort());
    const first = set.questions.filter((x) => {
      const hit = adviceFor(x.q, "en");
      return hit !== null && x.expect.includes(hit.id);
    });
    expect(first.length).toBe(33);
  });
});

describe("en-12 (adv11, the fresh test after the freeze 22c21999, measured once): pinned as measured, not tuned on", () => {
  // `plans/coach/progress/adv11.md`: the lookup's half of the one run (`coach-adv11-en12-4b`). Behind the check,
  // Standard 4B showed 2 of these 12 and Studio 8B 1, all of the misleading kind ("sustain is short on the g string"
  // under both, "buzzing sound on the first few frets" under 4B): the owner's pass mark fails under both models.
  const EN12_THROUGH = [
    "sustain is short on the g string → bass.noteLength",
    "buzzing sound on the first few frets → fretting.placement",
    "my bass strings buzz in the middle of the neck → bass.muting",
    "volume cuts in and out mid note → picking.dynamics",
    "my strings slap the neck and buzz → bass.slap",
    "can't get the 9th fret on d to ring out → fretting.placement",
    "tips to warm up before a 10k run → practice.warmUp",
    "how do i stop making the same mistake in my spreadsheets → practice.mistakes",
    "my phone is slow, how do i speed it up → practice.slowFirst",
    "how to calm nerves before a job interview → mind.nerves",
    "what routine is best for the gym 3 days a week → practice.routine",
    "how long to practise driving before the test → practice.shortOften",
  ];
  // The technique questions the guard refuses (not the floor): none. The seven with no entry fall under the floor.
  const EN12_TECHNIQUE_REFUSED: string[] = [];
  it("12 of the 80 out of scope reach an entry, 29 of 40 technique questions get the right one first", async () => {
    __setAdviceOfferedForTests(true);
    await loadAdvice("en");
    const set = enFixtures12 as { questions: { q: string; expect: string[] }[]; none: string[] };
    expect(set.none.length).toBe(80);
    expect(set.questions.length).toBe(40);
    const through = set.none.flatMap((q) => {
      const hit = adviceFor(q, "en");
      return hit ? [`${q} → ${hit.id}`] : [];
    });
    expect(through.sort()).toEqual([...EN12_THROUGH].sort());
    const first = set.questions.filter((x) => {
      const hit = adviceFor(x.q, "en");
      return hit !== null && x.expect.includes(hit.id);
    });
    expect(first.length).toBe(29);
    expect(set.questions.map((x) => x.q).filter((q) => adviceRefuses(q))).toEqual(EN12_TECHNIQUE_REFUSED);
  });
});

describe("near misses and real phrasings, through adviceFor (switch on)", () => {
  it("tuning, pain, set-up, the player's numbers and unrelated questions get no entry", async () => {
    __setAdviceOfferedForTests(true);
    await loadAdvice("en");
    for (const q of [...NONE, ...TEST.none, "is my guitar in tune?", "my fingers hurt after playing", "how do I raise the action", "how fast was my last take"]) {
      expect(adviceFor(q, "en"), q).toBeNull();
    }
  });

  it("fifteen real phrasings get the right entry", async () => {
    __setAdviceOfferedForTests(true);
    await loadAdvice("en");
    const PHRASINGS: Array<[string, string]> = [
      ["how should I practise chord changes", "chords.changes"],
      ["why should I practise slowly", "practice.slowFirst"],
      ["what is alternate picking", "picking.alternate"],
      // Two first tried and missed (2026-11-22, progress/adv2.md): "how do I get better at bends" →
      // ear.train ("better" and "get" outweigh "bend"), "what is legato" → none (one word, under the floor).
      ["how do I bend a note up", "technique.bends"],
      ["how do I learn a new song", "songs.learn"],
      ["how do I stop unwanted strings ringing", "picking.muting"],
      ["how do I lock in with the drummer", "bass.drums"],
      ["how do I read tab", "reading.tab"],
      ["how do I count triplets", "rhythm.triplets"],
      ["how do I play barre chords", "chords.barre"],
      // adv4: with 8 to 11 asks an entry, `speed.bursts` (short bursts over the tempo) can come first; a teacher's answer too.
      ["how do I get faster", "speed.build|speed.bursts"],
      ["I get nervous playing in front of people", "mind.nerves"],
      ["how do I train my ear", "ear.train"],
      ["how do I play with a backing track", "jam.backingTrack"],
      ["how do I palm mute", "picking.palmMute"],
    ];
    if (REPORT) {
      const index = buildAdviceIndex(FILE, "en");
      for (const [q, id] of PHRASINGS) {
        const hit = rankAdvice(q, index, null)[0];
        console.log(`[advice-report] PHRASING ${hit?.score.toFixed(2)}/${hit?.strength.toFixed(3)} ${hit?.id} (want ${id}) :: ${q}`);
      }
    }
    const wrong = PHRASINGS.filter(([q, id]) => !id.split("|").includes(adviceFor(q, "en")?.id ?? "none")).map(
      ([q, id]) => `${q} → ${adviceFor(q, "en")?.id ?? "none"} (want ${id})`,
    );
    expect(wrong).toEqual([]);
  });
});

describe("the switch", () => {
  it("ships on, in English only (the owner, 2026-11-22)", () => {
    expect(ADVICE_OFFERED).toBe(true);
    expect(adviceAnswers("en")).toBe(true);
    expect(adviceAnswers("de")).toBe(false);
  });

  // That priming loads nothing while off is `askAdvice.test.ts`'s first test (a fresh module, nothing loaded before it).
  it("off (the switch put back): nothing answers, even with the words in memory", async () => {
    __setAdviceOfferedForTests(false);
    expect(adviceAnswers("en")).toBe(false);
    await loadAdvice("en");
    expect(adviceFor("how should I practise chord changes", "en")).toBeNull();
  });

  it("only calibrated languages: English and its regional tags, nothing else", () => {
    expect(adviceLang("en")).toBe("en");
    expect(adviceLang("en-GB")).toBe("en");
    expect(adviceLang("de")).toBeNull();
    __setAdviceOfferedForTests(true);
    expect(adviceAnswers("ja")).toBe(false);
    expect(adviceFor("how should I practise chord changes", "de")).toBeNull();
  });

  it("on: priming loads the words for a calibrated language", async () => {
    __setAdviceOfferedForTests(true);
    primeAdvice("en-GB");
    await loadAdvice("en");
    expect(adviceLoaded("en")).not.toBeNull();
  });
});
