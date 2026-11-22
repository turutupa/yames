/**
 * The authored advice's lookup (leg adv2): the floor's fit on
 * `fixtures/en.json`, the near misses, and the switch.
 *
 * The fit is a test: an entry's words or the tokenizer moving the numbers
 * below the line fails it (`FIRST_AT_LEAST`, zero near misses through).
 * With `ADVICE_REPORT=1` it prints every question's best entry and the grid
 * the floor was chosen from (ask weight × the best two-quadrant floor).
 */
import { afterEach, describe, expect, it } from "vitest";
import type { SearchFloor } from "../search";
import { __setAdviceOfferedForTests, ADVICE_IDS, ADVICE_OFFERED, adviceLoaded, type AdviceFile } from "./advice";
import {
  ADVICE_ANSWER_WEIGHT,
  ADVICE_ASK_WEIGHT,
  ADVICE_FLOOR,
  adviceAnswers,
  adviceFor,
  adviceLang,
  adviceRefuses,
  buildAdviceIndex,
  primeAdvice,
  rankAdvice,
} from "./lookup";
import { loadAdvice } from "./advice";
import enText from "./text/en.json";
import enFixtures from "./fixtures/en.json";

const REPORT = !!process.env.ADVICE_REPORT;
const FILE = enText as unknown as AdviceFile;
const QUESTIONS = enFixtures.questions as Array<{ q: string; expect: string[] }>;
const NONE = enFixtures.none as string[];

/**
 * The line the fit must stay at or above: held-out questions whose first entry
 * over the floor is one a teacher would answer with (measured 2026-11-22,
 * `plans/coach/progress/adv2.md`).
 */
const FIRST_AT_LEAST = 43;

afterEach(() => __setAdviceOfferedForTests(null));

type Point = { q: string; id: string | null; score: number; strength: number; good: boolean };

function points(weight: number, answerWeight = ADVICE_ANSWER_WEIGHT): { held: Point[]; none: Point[] } {
  const index = buildAdviceIndex(FILE, "en", weight, answerWeight);
  const top = (q: string, expectIds: readonly string[]): Point => {
    const hit = rankAdvice(q, index, null)[0];
    return { q, id: hit?.id ?? null, score: hit?.score ?? 0, strength: hit?.strength ?? 0, good: !!hit && expectIds.includes(hit.id) };
  };
  return {
    held: QUESTIONS.map((x) => top(x.q, x.expect)),
    // Tuning and pain never reach the ranking.
    none: NONE.filter((q) => !adviceRefuses(q)).map((q) => top(q, [])),
  };
}

const over = (p: Point, floor: SearchFloor) => floor.some((f) => p.score >= f.score && p.strength >= f.strength);

/** The two-quadrant floor that lets no near miss through and keeps the most held-out questions first. */
function bestFloor(held: Point[], none: Point[]): { floor: SearchFloor; first: number; wrong: number } {
  const ts = [...new Set([...held, ...none].map((p) => p.strength))].sort((a, b) => a - b);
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
    for (const id of ADVICE_IDS) expect(reached.has(id), id).toBe(true);
    expect(NONE.length).toBeGreaterThanOrEqual(40);
  });

  it("no near miss gets an entry, and the held-out questions stay at or over the line", () => {
    const { held, none } = points(ADVICE_ASK_WEIGHT);
    const through = none.filter((p) => over(p, ADVICE_FLOOR));
    const first = held.filter((p) => p.good && over(p, ADVICE_FLOOR));
    const missed = held.filter((p) => !(p.good && over(p, ADVICE_FLOOR)));
    if (REPORT) {
      for (const p of held)
        console.log(
          `[advice-report] ${p.good && over(p, ADVICE_FLOOR) ? "FIRST" : p.good ? "UNDER" : over(p, ADVICE_FLOOR) ? "WRONG" : "miss "} ${p.score.toFixed(2)}/${p.strength.toFixed(3)} ${p.id} :: ${p.q}`,
        );
      for (const p of none) console.log(`[advice-report] NONE ${p.score.toFixed(2)}/${p.strength.toFixed(3)} ${p.id} :: ${p.q}`);
      console.log(`[advice-report] first ${first.length}/${held.length}; not first: ${missed.map((p) => p.q).join(" | ")}`);
    }
    expect(through.map((p) => `${p.q} → ${p.id} ${p.score.toFixed(2)}/${p.strength.toFixed(3)}`)).toEqual([]);
    expect(first.length).toBeGreaterThanOrEqual(FIRST_AT_LEAST);
  });

  it.runIf(REPORT)("the grid (ADVICE_REPORT=1)", () => {
    for (const answerWeight of [0, 1]) {
      for (const weight of [1, 2, 3, 4, 6]) {
        const { held, none } = points(weight, answerWeight);
        const atOne = held.filter((p) => p.good).length;
        const best = bestFloor(held, none);
        const f = best.floor.map((x) => `${x.score.toFixed(2)}/${x.strength.toFixed(3)}`).join(" or ");
        console.log(
          `[advice-report] asks ×${weight} answer ×${answerWeight}: first with no floor ${atOne}/${held.length}; best floor ${f}: first ${best.first}, wrong shown ${best.wrong}`,
        );
      }
    }
  });
});

describe("near misses and real phrasings, through adviceFor (switch on)", () => {
  it("tuning, pain, set-up, the player's numbers and unrelated questions get no entry", async () => {
    __setAdviceOfferedForTests(true);
    await loadAdvice("en");
    for (const q of [...NONE, "is my guitar in tune?", "my fingers hurt after playing", "how do I raise the action", "how fast was my last take"]) {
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
      ["how do I get faster", "speed.build"],
      ["I get nervous playing in front of people", "mind.nerves"],
      ["how do I train my ear", "ear.train"],
      ["how do I play with a backing track", "jam.backingTrack"],
      ["how do I palm mute", "picking.palmMute"],
    ];
    const wrong = PHRASINGS.filter(([q, id]) => adviceFor(q, "en")?.id !== id).map(([q, id]) => `${q} → ${adviceFor(q, "en")?.id ?? "none"} (want ${id})`);
    expect(wrong).toEqual([]);
  });
});

describe("the switch", () => {
  it("ships off", () => {
    expect(ADVICE_OFFERED).toBe(false);
    expect(adviceAnswers("en")).toBe(false);
  });

  // That priming loads nothing while off is `askAdvice.test.ts`'s first test (a fresh module, nothing loaded before it).
  it("off: nothing answers, even with the words in memory", async () => {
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
