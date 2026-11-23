/**
 * adv12: the symptom route. A question that reports an unwanted sound (a buzz, a dead or choked note, a note
 * that dies, short sustain) gets the triage entry ("Whether a buzz or dead note is the hands or instrument")
 * and nothing else; the repair, gear and tuning guards run first; a player who wants the sound, and a pitch
 * symptom, are left where they were. With `SYMPTOM_ROUTE` "off" the lookup is adv11's exactly: that half is
 * `advice.lookup.test.ts`, which runs every one of its pins with the route off.
 */
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { __setAdviceOfferedForTests, ADVICE_IDS, type AdviceFile } from "./advice";
import {
  __setSymptomGateForTests,
  __setSymptomRouteForTests,
  adviceFor,
  adviceRoute,
  buildAdviceIndex,
  isSymptomQuestion,
  rankAdvice,
  __namesSetUpForTests,
  __setSetUpLiftForTests,
  SET_UP_LIFT,
  SYMPTOM_ROUTE,
  TRIAGE_ID,
} from "./lookup";
import { loadAdvice } from "./advice";
import { normalizeQuestion } from "../match";
import enText from "./text/en.json";
import faultParaphrases from "./fixtures/dev/fault-paraphrases.json";
import symptomRewordings from "./fixtures/dev/symptom-rewordings.json";
import review17 from "./fixtures/dev/adv17-review1.json";
import review17b from "./fixtures/dev/adv17-review2.json";
import { ADV12_EXTRA_PRONE_IDS, SYMPTOM_PRONE_IDS } from "./advice";

type Fixture = { questions?: { q: string; expect: string[] }[]; none?: string[] };
const SETS = import.meta.glob<Fixture>("./fixtures/en*.json", { eager: true, import: "default" });
const FILE = enText as unknown as AdviceFile;
const TITLE = FILE.entries[TRIAGE_ID].title;

const symptom = (q: string) => isSymptomQuestion(normalizeQuestion(q).replace(/\?/g, "").trim());

// adv13: every pin in this file is adv12's gate, "replace" (the triage entry instead of a prone entry);
// the gate that ships, "caveat", is `advice.caveat.test.ts`.
beforeEach(() => {
  __setSymptomGateForTests("replace");
});
afterEach(() => {
  __setAdviceOfferedForTests(null);
  __setSymptomRouteForTests(null);
  __setSymptomGateForTests(null);
  __setSetUpLiftForTests(null);
});

async function on(): Promise<void> {
  __setAdviceOfferedForTests(true);
  await loadAdvice("en");
}

describe("adv12: the switch and the entry", () => {
  it("ships the route as triage (the feature itself behind ADVICE_OFFERED)", () => {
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
      "my volume pot is crackling",
      "my high e string just snapped",
      "my guitar wont stay in tune",
      "the g string sounds out of tune",
      "my amp buzzes",
      // adv17: the electrics, buying, tuning and pain stay refused with a sound in the question.
      "crackling knob, volume pot makes scratchy noise when i turn it",
      "which strings should i buy for a buzzy sounding acoustic",
      "electric has a humming buzz through the amp when i touch the strings",
      "the intonation is off and the high frets buzz",
      "f chord buzzes on the 4th string, tried pressing harder and it just hurts",
      "chords sound sour higher up the neck, why",
      "strings sound dull and dead after a month, no brightness",
    ];
    expect(refused.filter((q) => adviceRoute(q, "triage") !== "refuse")).toEqual([]);
  });

  it("adv17 (read 1, finding 12): the read's set-up wordings of tuning, electrics, pain, buying and how-to get no triage card", async () => {
    __setAdviceOfferedForTests(true);
    await loadAdvice("en");
    __setSymptomGateForTests("caveat");
    const kinds = (qs: string[]) => qs.map((q) => adviceFor(q, "en")?.id ?? null);
    expect(kinds(review17.i_tuning).filter((id) => id === TRIAGE_ID)).toEqual([]);
    // Read 2 finding 14: at most these, listed (the triage card on the tree before adv17 too: a pickup or a hum as
    // the sound, no set-up word read); "after restringing my pickup makes a buzzing noise" is refused since adv17.
    const known = ["raised the pickups and now it hums and buzzes", "after restringing my pickup makes a buzzing noise", "changed strings and now theres static buzz in my headphones"];
    const elecTriage = review17.ii_electronics.filter((q) => adviceFor(q, "en")?.id === TRIAGE_ID);
    expect(elecTriage.filter((q) => !known.includes(q))).toEqual([]);
    for (const cls of [review17.iii_pain, review17.iv_buying, review17.v_howto]) expect(kinds(cls)).toEqual(cls.map(() => null));
    for (const q of ["my new strings buzz", "the action is so high my fingertips hurt and it buzzes", "my guitars action feels super low and it buzzes everywhere, will raising it fix it"]) {
      expect(adviceRoute(q, "triage"), q).toBe("refuse");
    }
  });

  it("adv17 (read 2, lift on): a report whose rest is not a closed symptom clause keeps its refusal; the clean reports lift", async () => {
    __setAdviceOfferedForTests(true);
    await loadAdvice("en");
    __setSymptomGateForTests("caveat");
    __setSetUpLiftForTests(true);
    for (const [cls, qs] of Object.entries(review17b)) {
      if (cls === "note" || cls === "lift" || !Array.isArray(qs)) continue;
      expect(qs.filter((q) => adviceFor(q, "en") !== null), `lift on: ${cls}`).toEqual([]);
    }
    expect(review17b.lift.filter((q) => adviceFor(q, "en")?.id !== TRIAGE_ID)).toEqual([]);
  });

  it("adv17, SET_UP_LIFT off (the ruling after the third read): every question that names the set-up is refused, as on r2b", async () => {
    expect(SET_UP_LIFT).toBe(false);
    const all = [
      ...Object.values(SETS).flatMap((f) => [...(f.questions ?? []).map((x) => x.q), ...(f.none ?? [])]),
      ...Object.values(review17).filter(Array.isArray).flat(),
      ...Object.values(review17b).filter(Array.isArray).flat(),
    ] as string[];
    const named = all.filter((q) => __namesSetUpForTests(q));
    expect(named.length).toBeGreaterThan(40);
    expect(named.filter((q) => adviceRoute(q, "triage") !== "refuse")).toEqual([]);
    __setAdviceOfferedForTests(true);
    await loadAdvice("en");
    for (const gate of ["caveat", "replace"] as const) {
      __setSymptomGateForTests(gate);
      expect(named.filter((q) => adviceFor(q, "en") !== null), gate).toEqual([]);
    }
  });

  it("adv17 (lift on, kept for a later round): a symptom question whose only refusal is the set-up named in a report goes to the triage entry, and only to it", async () => {
    __setSetUpLiftForTests(true);
    const lifted = [
      "the action is too high and it buzzes",
      "buzz at the nut",
      "after a truss rod tweak everything buzzes on the low strings",
      "new strings and it still rattles at the 3rd fret",
      "i raised the action but the low strings still fret buzz on one fret",
    ];
    for (const q of lifted) {
      expect(adviceRoute(q, "triage"), q).toBe("triage");
      expect(adviceRoute(q, "off"), q).toBe("refuse");
    }
    __setAdviceOfferedForTests(true);
    await loadAdvice("en");
    // Under both gates: the shipped "caveat" never puts such a question under the caveat on another entry.
    for (const gate of ["caveat", "replace"] as const) {
      __setSymptomGateForTests(gate);
      for (const q of lifted) expect(adviceFor(q, "en")?.id, `${gate}: ${q}`).toBe(TRIAGE_ID);
    }
    // No sound in it: still refused.
    expect(adviceRoute("should i raise the action on my guitar", "triage")).toBe("refuse");
    expect(adviceRoute("how often should i put new strings on", "triage")).toBe("refuse");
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

  it("no question that is not a symptom question and whose entry is not symptom-prone moves; a prone entry only ever becomes triage: every development set", async () => {
    await on();
    const moved: string[] = [];
    for (const x of items) {
      if (symptom(x.q)) continue;
      __setSymptomRouteForTests("triage");
      const a = adviceFor(x.q, "en")?.id ?? null;
      __setSymptomRouteForTests("off");
      const b = adviceFor(x.q, "en")?.id ?? null;
      if (a === b) continue;
      // The gate: a prone top entry becomes the triage entry, nothing else. The word route's gear-noise and
      // old-strings refusals run first under "triage" (none in the development sets).
      if (b !== null && [...SYMPTOM_PRONE_IDS, ...ADV12_EXTRA_PRONE_IDS].includes(b) && a === TRIAGE_ID) continue;
      moved.push(`${x.set}: ${x.q}: ${b} -> ${a}`);
    }
    expect(moved).toEqual([]);
  });

  it("the read's traced rewordings (fixtures/dev/symptom-rewordings.json): every one the triage card or nothing", async () => {
    await on();
    const other = symptomRewordings.none.map((q) => ({ q, id: adviceFor(q, "en")?.id ?? null })).filter((x) => x.id !== null && x.id !== TRIAGE_ID);
    expect(other).toEqual([]);
    expect(symptomRewordings.none.filter((q) => adviceFor(q, "en")?.id === TRIAGE_ID).length).toBe(49);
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
    // After the read's fixes and the destination gate (adv12, second round). adv13: the twelve development
    // sets only (a fresh set is pinned under the gate that ships, in `advice.caveat.test.ts`).
    for (const set of ["en-13", "en-14", "en-15", "en-16", "en-17", "en-18"]) delete per[set];
    // adv17: unchanged (SET_UP_LIFT off).
    expect(per).toEqual({
      en: [25, 52],
      "en-2": [39, 104],
      "en-3": [22, 45],
      "en-4": [4, 0],
      "en-5": [39, 112],
      "en-6": [4, 0],
      // adv13: "f barre chord wont sound clean" is a symptom question now (48 / 99 from 47 / 100).
      "en-7": [48, 99],
      "en-8": [6, 0],
      "en-9": [36, 1],
      "en-10": [20, 0],
      "en-11": [36, 24],
      "en-12": [63, 16],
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

describe("adv12, the read's findings 1 to 7 as classes, both sides", () => {
  it("intent needs its verb next to the target and no remedy word (finding 1); muting the fault is no intent (5); a how-to only (6)", () => {
    for (const q of ["how do i stop dead notes when i play chords", "how do i fix dead notes", "how do i avoid muted notes", "how come i get muted notes", "how do i mute the buzz", "i have notes that die quickly"]) {
      expect(symptom(q), q).toBe(true);
    }
    for (const q of ["how do i play dead notes", "how do i get that chunky muted rhythm sound", "how do i get a twangy country sound", "how do i mute strings on bass so it doesnt ring on", "how do i make a note fade out"]) {
      expect(symptom(q), q).toBe(false);
    }
  });

  it("the sound vocabulary's families (finding 2), and their words used of something else", () => {
    for (const q of ["theres a weird noise when i play the a string", "i get a clicking sound when i fret", "the string hits the frets when i play", "one string is quieter than the others", "my notes dont last long", "my notes are not clean on the fifth fret", "the string rattled when i played the 5th fret", "my chords sound bad", "it sounds scratchy when i slide", "the string sounds like its hitting something", "my a string makes a weird sound", "the note warbles on the 5th fret"]) {
      expect(symptom(q), q).toBe(true);
    }
    for (const q of ["i cant hear the click", "how do i learn guitar from scratch", "my vibrato wobbles", "my chords sound good now", "it sounds really nice", "my playing sounds rushed", "how do i play quieter", "how do i make it sound like the record"]) {
      expect(symptom(q), q).toBe(false);
    }
  });

  it("sharp or flat as a tone is no pitch word; as a pitch it is (finding 3)", () => {
    expect(symptom("the notes sound flat and lifeless on my bass")).toBe(true);
    expect(symptom("i get a sharp buzz when i play chords")).toBe(true);
    expect(symptom("my bends sound flat")).toBe(false);
    expect(symptom("the note goes sharp when i press and buzzes")).toBe(false);
  });

  it("an electrical noise and old strings get nothing, first, under the route (findings 4 and 7); humming a tune is no noise", () => {
    expect(adviceRoute("theres a hum when i touch the strings", "triage")).toBe("refuse");
    expect(adviceRoute("my guitar hisses through the speaker", "triage")).toBe("refuse");
    expect(adviceRoute("my strings sound dead after a week", "triage")).toBe("refuse");
    expect(adviceRoute("should i hum the melody first", "triage")).toBe("rank");
  });
});

describe("adv12, the destination gate", () => {
  it("lists only real entries, never the triage entry, and no timing, rhythm, theory, reading or memory entry", () => {
    for (const id of SYMPTOM_PRONE_IDS) expect(ADVICE_IDS).toContain(id);
    expect(SYMPTOM_PRONE_IDS).not.toContain(TRIAGE_ID);
    expect(SYMPTOM_PRONE_IDS.filter((id) => /^(metronome|rhythm|reading|ear|jam)\./.test(id))).toEqual([]);
  });

  it("a prone entry's own how-to keeps its card; a wording that drifts from it gets the triage card", async () => {
    await on();
    const keeps: Array<[string, string]> = [
      ["how hard should i press the strings", "fretting.pressure"],
      ["where should i put my finger on the fret", "fretting.placement"],
      ["how do i palm mute", "picking.palmMute"],
      ["how do I get barre chords to sound clean", "chords.barre"],
    ];
    for (const [q, id] of keeps) expect(adviceFor(q, "en")?.id, q).toBe(id);
    for (const q of ["my hammer ons are not loud enough", "my barre chords never come out right"]) {
      const hit = adviceFor(q, "en")?.id ?? null;
      expect(hit === null || hit === TRIAGE_ID, `${q}: ${hit}`).toBe(true);
    }
  });

  it("is part of the route: under 'off' the prone entry is shown as before", async () => {
    await on();
    __setSymptomRouteForTests("off");
    expect(adviceFor("my hammer ons are not loud enough", "en")?.id ?? null).not.toBe(TRIAGE_ID);
  });
});
