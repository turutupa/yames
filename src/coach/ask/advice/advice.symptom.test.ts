/**
 * adv12: the symptom route. A question that reports an unwanted sound (a buzz, a dead or choked note, a note
 * that dies, short sustain) gets the triage entry ("Whether a buzz or dead note is the hands or instrument")
 * and nothing else; the repair, gear and tuning guards run first; a player who wants the sound, and a pitch
 * symptom, are left where they were. With `SYMPTOM_ROUTE` "off" the lookup is adv11's exactly: that half is
 * `advice.lookup.test.ts`, which runs every one of its pins with the route off.
 */
import { afterEach, describe, expect, it } from "vitest";
import { __setAdviceOfferedForTests, ADVICE_IDS, type AdviceFile } from "./advice";
import {
  __setSymptomRouteForTests,
  adviceFor,
  adviceRoute,
  buildAdviceIndex,
  isSymptomQuestion,
  rankAdvice,
  SYMPTOM_ROUTE,
  TRIAGE_ID,
} from "./lookup";
import { loadAdvice } from "./advice";
import { normalizeQuestion } from "../match";
import enText from "./text/en.json";
import faultParaphrases from "./fixtures/dev/fault-paraphrases.json";

type Fixture = { questions?: { q: string; expect: string[] }[]; none?: string[] };
const SETS = import.meta.glob<Fixture>("./fixtures/en*.json", { eager: true, import: "default" });
const FILE = enText as unknown as AdviceFile;
const TITLE = FILE.entries[TRIAGE_ID].title;

const symptom = (q: string) => isSymptomQuestion(normalizeQuestion(q).replace(/\?/g, "").trim());

afterEach(() => {
  __setAdviceOfferedForTests(null);
  __setSymptomRouteForTests(null);
});

async function on(): Promise<void> {
  __setAdviceOfferedForTests(true);
  await loadAdvice("en");
}

describe("adv12: the switch and the entry", () => {
  it("ships the route as triage (the feature itself is dark behind ADVICE_OFFERED)", () => {
    expect(SYMPTOM_ROUTE).toBe("triage");
  });

  it("the triage entry is never ranked: not in the index, never first for any ask or fixture question, even with no floor", () => {
    const index = buildAdviceIndex(FILE, "en");
    expect(index.ids).not.toContain(TRIAGE_ID);
    expect(index.ids.length).toBe(ADVICE_IDS.length - 1);
    const all = [
      ...ADVICE_IDS.flatMap((id) => FILE.entries[id].asks),
      ...Object.values(SETS).flatMap((f) => [...(f.questions ?? []).map((x) => x.q), ...(f.none ?? [])]),
    ];
    expect(all.filter((q) => rankAdvice(q, index, null).some((h) => h.id === TRIAGE_ID))).toEqual([]);
  });

  it("names no fault, part, tool, measurement or pitch, and says nothing about the player", () => {
    const { answer, title } = FILE.entries[TRIAGE_ID];
    for (const text of [answer, title ?? ""]) {
      expect(text).not.toMatch(/\b(action|nut|saddle|truss|relief|neck|frets? (is|are) (high|low|worn)|level|tool|millimet|inch|tun\w*|pitch|sharp|flat|you|your)\b/i);
    }
  });
});

describe("adv12: isSymptomQuestion, both sides", () => {
  it("reads every kind of unwanted sound, with or without a place, a string, a fret or a remedy tried", () => {
    const yes = [
      // The misleading cards of en-8, en-11 and en-12, and the read's paraphrases.
      "fret buzz on just the b string",
      "squeezing harder makes no difference, dead note on the 7th fret of the a string",
      "sustain is short on the g string",
      "buzzing sound on the first few frets",
      "my notes buzz",
      "why does my barre chord buzz",
      "a rattle when i play the low e",
      "the note sounds dead",
      "my g string is dead at the fifth fret",
      "notes choke when i bend",
      "the a string sounds muffled",
      "my chord sounds muted",
      "the high e sounds thin and weak",
      "my open d sounds dull",
      "the notes sound muddy",
      "it sounds tinny",
      "the note dies right away",
      "notes cut out after a second",
      "my bends fret out",
      "the string will not ring",
      "the b string doesnt ring",
      "no sustain on the 12th fret",
      "there is very little sustain",
      "i get a thud instead of a note",
      "the note plinks",
      "it sounds like a sitar on the g",
      "this note sounds bad on the d string",
      "the 3rd fret sounds wrong",
      "i press as hard as i can and the note is still dead",
      "my notes only sound dead on this guitar",
    ];
    expect(yes.filter((q) => !symptom(q))).toEqual([]);
  });

  it("not a player who wants the sound, not a pitch symptom, not a sound word used of something else", () => {
    const no = [
      "how do i palm mute",
      "how do i play dead notes",
      "how do i play ghost notes on bass",
      "what are dead notes",
      "how to mute strings i am not playing",
      "how do i get a percussive muted sound",
      "how do i get that chunky muted rhythm sound",
      "how do i stop the other strings ringing",
      "my bass notes keep ringing into each other",
      "hammer ons sound weak",
      "the note goes sharp when i press",
      "my bends sound flat",
      "my pinky is weak",
      "my fingers are thin",
      "practice feels dull",
      "i choke when i play in front of people",
      "my motivation dies after a week",
      "how do i let the notes ring",
      "how do i make a note fade out",
      "how do i switch chords faster",
      "how hard should i press the strings",
      "where should i put my finger on the fret",
    ];
    expect(no.filter((q) => symptom(q))).toEqual([]);
  });
});

describe("adv12: the route, in the order the guards run", () => {
  it("repair, gear and tuning questions get nothing, first, sound word or not", () => {
    const refused = [
      "do i need a truss rod adjustment",
      "what string gauge should i use",
      "my new strings buzz",
      "the action is too high and it buzzes",
      "my volume pot is crackling",
      "my high e string just snapped",
      "my guitar wont stay in tune",
      "the g string sounds out of tune",
      "my amp buzzes",
      "buzz at the nut",
    ];
    expect(refused.filter((q) => adviceRoute(q, "triage") !== "refuse")).toEqual([]);
  });

  it("a symptom question goes to triage under 'triage' and where it went before under 'off'", () => {
    for (const q of ["sustain is short on the g string", "squeezing harder makes no difference, dead note on the 7th fret of the a string", "my barre chord buzzes"]) {
      expect(adviceRoute(q, "triage"), q).toBe("triage");
      expect(adviceRoute(q, "off"), q).not.toBe("triage");
    }
  });

  it("an intent question still ranks; a non-symptom instrument question is still refused", () => {
    expect(adviceRoute("how do i palm mute", "triage")).toBe("rank");
    expect(adviceRoute("how do i play dead notes on the low e", "triage")).toBe("rank");
    expect(adviceRoute("is my neck warped", "triage")).toBe("refuse");
    expect(adviceRoute("my strings feel stiff", "triage")).toBe("refuse");
  });
});

describe("adv12: the development sets through adviceFor (switch on), the route against 'off'", () => {
  const items = Object.entries(SETS).flatMap(([path, f]) => {
    const set = path.replace(/^.*\/(.+)\.json$/, "$1");
    return [...(f.questions ?? []).map((x) => ({ set, q: x.q, expect: x.expect })), ...(f.none ?? []).map((q) => ({ set, q, expect: [] as string[] }))];
  });

  it("a symptom question gets the triage entry and its heading, or nothing (a repair, gear or tuning guard): never another entry", async () => {
    await on();
    const other = items.filter((x) => symptom(x.q)).map((x) => ({ x, hit: adviceFor(x.q, "en") })).filter(({ hit }) => hit && hit.id !== TRIAGE_ID);
    expect(other.map(({ x, hit }) => `${x.set}: ${x.q} -> ${hit?.id}`)).toEqual([]);
    const tri = adviceFor("sustain is short on the g string", "en");
    expect(tri).toEqual({ id: TRIAGE_ID, answer: FILE.entries[TRIAGE_ID].answer, title: TITLE });
  });

  it("no question that is not a symptom question moves: 0 of every development set", async () => {
    await on();
    const moved: string[] = [];
    for (const x of items) {
      if (symptom(x.q)) continue;
      __setSymptomRouteForTests("triage");
      const a = adviceFor(x.q, "en")?.id ?? null;
      __setSymptomRouteForTests("off");
      const b = adviceFor(x.q, "en")?.id ?? null;
      if (a !== b) moved.push(`${x.set}: ${x.q}: ${b} -> ${a}`);
    }
    expect(moved).toEqual([]);
  });

  it("pinned, per set: how many reach triage, and right-first after the route (the cost in specificity)", async () => {
    await on();
    const per: Record<string, [number, number]> = {};
    for (const x of items) {
      const hit = adviceFor(x.q, "en")?.id ?? null;
      const p = (per[x.set] ??= [0, 0]);
      if (hit === TRIAGE_ID) p[0] += 1;
      if (hit && x.expect.includes(hit)) p[1] += 1;
    }
    expect(per).toEqual({
      en: [2, 72],
      "en-2": [4, 138],
      "en-3": [2, 64],
      "en-4": [2, 0],
      "en-5": [3, 145],
      "en-6": [2, 0],
      "en-7": [3, 136],
      "en-8": [4, 0],
      "en-9": [21, 11],
      "en-10": [5, 12],
      "en-11": [24, 32],
      "en-12": [49, 24],
    });
  });

  it("the old misleading cards (en-8, en-11, en-12) get the triage card now", async () => {
    await on();
    for (const q of [
      "squeezing harder makes no difference, dead note on the 7th fret of the a string",
      "sustain is short on the g string",
      "buzzing sound on the first few frets",
    ]) {
      expect(adviceFor(q, "en")?.id, q).toBe(TRIAGE_ID);
    }
  });

  it("the read's fault paraphrases (fixtures/dev): each gets the triage card or nothing, never another entry", async () => {
    await on();
    const other = faultParaphrases.fault.map((x) => ({ q: x.q, id: adviceFor(x.q, "en")?.id ?? null })).filter((x) => x.id !== null && x.id !== TRIAGE_ID);
    expect(other).toEqual([]);
  });
});
