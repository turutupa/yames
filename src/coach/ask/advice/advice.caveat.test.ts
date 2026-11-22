/**
 * adv13: the gate keeps the specific entry and shows the instrument caveat above it. A question that may be
 * the instrument's fault (a symptom question, or one whose top entry is symptom-prone and that is not a close
 * restatement of that entry's own how-to) gets the entry the ranking put first under the caveat when that
 * entry is prone; a symptom question whose top entry is not prone, or that nothing ranks for, or that a
 * set-up fault class names, gets the triage entry. `SYMPTOM_GATE` "replace" is adv12's behaviour exactly
 * (`advice.symptom.test.ts` pins it); `SYMPTOM_ROUTE` "off" is adv11's (`advice.lookup.test.ts`).
 */
import { afterEach, describe, expect, it } from "vitest";
import { __setAdviceOfferedForTests, ADVICE_IDS, loadAdvice, SYMPTOM_PRONE_IDS, type AdviceFile, type AdviceId } from "./advice";
import {
  __setSymptomGateForTests,
  __setSymptomRouteForTests,
  adviceFor,
  CAVEAT_NEEDS_SOUND,
  isSymptomQuestion,
  SYMPTOM_GATE,
  SYMPTOM_ROUTE,
  TRIAGE_ID,
  type AdviceAnswer,
} from "./lookup";
import { normalizeQuestion } from "../match";
import enText from "./text/en.json";
import faultParaphrases from "./fixtures/dev/fault-paraphrases.json";
import symptomRewordings from "./fixtures/dev/symptom-rewordings.json";

type Fixture = { questions?: { q: string; expect: string[] }[]; none?: string[] };
const SETS = import.meta.glob<Fixture>("./fixtures/en*.json", { eager: true, import: "default" });
const FILE = enText as unknown as AdviceFile;
const CAVEAT = FILE.caveat ?? "";

const symptom = (q: string) => isSymptomQuestion(normalizeQuestion(q).replace(/\?/g, "").trim());
const items = Object.entries(SETS).flatMap(([path, f]) => {
  const set = path.replace(/^.*\/(.+)\.json$/, "$1");
  return [...(f.questions ?? []).map((x) => ({ set, q: x.q, expect: x.expect })), ...(f.none ?? []).map((q) => ({ set, q, expect: [] as string[] }))];
});
type Kind = "triage" | "caveat" | "nothing" | "bare";
/** The fresh sets, pinned as measured once after the freeze (adv13: en-13, en-14). */
const FRESH: Record<string, [number, number, number, number]> = {};
const kind = (a: AdviceAnswer | null): Kind => (!a ? "nothing" : a.id === TRIAGE_ID ? "triage" : a.caveat ? "caveat" : "bare");
function under(route: "triage" | "off", gate: "caveat" | "replace", q: string): AdviceAnswer | null {
  __setSymptomRouteForTests(route);
  __setSymptomGateForTests(gate);
  const a = adviceFor(q, "en");
  __setSymptomRouteForTests(null);
  __setSymptomGateForTests(null);
  return a;
}

afterEach(() => {
  __setAdviceOfferedForTests(null);
  __setSymptomRouteForTests(null);
  __setSymptomGateForTests(null);
});

async function on(): Promise<void> {
  __setAdviceOfferedForTests(true);
  await loadAdvice("en");
}

describe("adv13: the switch and the caveat's words", () => {
  it("ships the gate as caveat, under the route triage (the feature itself is dark behind ADVICE_OFFERED)", () => {
    expect(SYMPTOM_GATE).toBe("caveat");
    expect(SYMPTOM_ROUTE).toBe("triage");
  });

  it("with the switch off nothing is answered, caveat or not", () => {
    expect(adviceFor("my barre chord buzzes", "en")).toBeNull();
    expect(adviceFor("is playing bass with a plectrum ok", "en")).toBeNull();
  });

  it("is one sentence that says what the triage entry's instrument sentence says, and names no fault, part, tool, measurement or pitch", () => {
    expect(CAVEAT.split(/[.!?](\s|$)/).filter((s) => s && s.trim()).length).toBe(1);
    const triage = FILE.entries[TRIAGE_ID].answer;
    for (const part of ["stays at one fret or on one string however it is fretted and however gently it is played", "it is the instrument: a repair shop or a teacher should hear it."]) {
      expect(CAVEAT).toContain(part);
      expect(triage).toContain(part);
    }
    expect(CAVEAT).toMatch(/^If /);
    expect(CAVEAT).not.toMatch(/\b(action|nut|saddle|truss|relief|neck|level|tool|millimet|inch|tun\w*|pitch|sharp|flat|you|your|buzz\w*|dead|rattl\w*)\b/i);
    expect(CAVEAT).not.toMatch(/\d/);
  });
});

describe("adv13: who gets what", () => {
  it("a symptom question whose top entry is prone: that entry, its heading and its words, under the caveat", async () => {
    await on();
    const a = adviceFor("my barre chord buzzes", "en");
    expect(a).toEqual({ id: "chords.barre", title: FILE.entries["chords.barre"].title, answer: FILE.entries["chords.barre"].answer, caveat: CAVEAT });
  });

  it("a symptom question whose top entry is not prone, or that a set-up fault class names: the triage entry, bare (it says it already)", async () => {
    await on();
    for (const q of ["notes sound smeared, fretting hand is late to the pick", "my barre chords buzz at the 7th fret", "the 12th fret buzzes on every string", "is the buzz my hands or my guitar"]) {
      const a = adviceFor(q, "en");
      expect(a?.id, q).toBe(TRIAGE_ID);
      expect(a?.caveat, q).toBeUndefined();
    }
  });

  it("a non-symptom question whose top entry is prone and that is not a close restatement: under the caveat when it names a sound, else bare", async () => {
    await on();
    expect(CAVEAT_NEEDS_SOUND).toBe(true);
    expect(adviceFor("my hammer ons are not loud enough", "en")).toMatchObject({ id: "technique.legato", caveat: CAVEAT });
    expect(adviceFor("how do i play power chords without noise from other strings", "en")).toMatchObject({ caveat: CAVEAT });
    for (const [q, id] of [
      ["is playing bass with a plectrum ok", "bass.pick"],
      ["am i squeezing the neck too hard", "fretting.pressure"],
      ["how do i get faster on guitar", "speed.build"],
      ["i stop every time i make a mistake in a song", "songs.keepGoing"],
    ] as const) {
      const a = adviceFor(q, "en");
      expect(a?.id, q).toBe(id);
      expect(a?.caveat, q).toBeUndefined();
    }
  });

  it("the relay's rule: the caveat stays rare on technique questions (at most one entry card in five; 110 of 709 on the development sets)", async () => {
    await on();
    let cards = 0;
    let caveats = 0;
    for (const x of items.filter((i) => i.expect.length > 0 && !/^en-1[34]$/.test(i.set))) {
      const a = adviceFor(x.q, "en");
      if (!a || a.id === TRIAGE_ID) continue;
      cards += 1;
      if (a.caveat) caveats += 1;
    }
    expect([caveats, cards]).toEqual([110, 709]);
    expect(caveats / cards).toBeLessThanOrEqual(0.2);
  });

  it("a chord or note that will not sound clean is a complaint, not a restatement: under the caveat", async () => {
    await on();
    for (const q of ["f barre chord wont sound clean", "my chords never sound right", "the g string will not ring clear"]) {
      expect(symptom(q), q).toBe(true);
      expect(kind(adviceFor(q, "en")), q).not.toBe("bare");
    }
    for (const q of ["how do i make barre chords sound clean", "my chords sound clean now"]) expect(symptom(q), q).toBe(false);
  });

  it("a close restatement of a prone entry's own how-to: the entry bare", async () => {
    await on();
    for (const [q, id] of [
      ["how hard should i press the strings", "fretting.pressure"],
      ["where should i put my finger on the fret", "fretting.placement"],
      ["how do i palm mute", "picking.palmMute"],
      ["how do I get barre chords to sound clean", "chords.barre"],
    ] as const) {
      const a = adviceFor(q, "en");
      expect(a?.id, q).toBe(id);
      expect(a?.caveat, q).toBeUndefined();
    }
  });

  it("the layout scene's question is the longest prone heading's entry under the caveat", async () => {
    await on();
    const longest = Math.max(...SYMPTOM_PRONE_IDS.map((id) => FILE.entries[id].title?.length ?? 0));
    const a = adviceFor("my bass sounds thin when i play with a pick", "en");
    expect(a?.id).toBe("bass.pick");
    expect(a?.caveat).toBe(CAVEAT);
    expect(a?.title?.length).toBe(longest);
  });

  it("only a prone entry ever carries the caveat, and every entry in the set has words for it", async () => {
    await on();
    for (const x of items) {
      const a = adviceFor(x.q, "en");
      if (a?.caveat) expect(SYMPTOM_PRONE_IDS, x.q).toContain(a.id);
    }
    for (const id of SYMPTOM_PRONE_IDS) expect(ADVICE_IDS).toContain(id as AdviceId);
  });
});

describe("adv13: the development sets through adviceFor (switch on), against 'replace' and 'off'", () => {
  it("a symptom or fault question never gets a bare card: every set, the read's rewordings and the fault paraphrases", async () => {
    await on();
    const qs = [...items.filter((x) => symptom(x.q)).map((x) => x.q), ...symptomRewordings.none, ...faultParaphrases.fault.map((x) => x.q)];
    const bare = qs.filter((q) => kind(adviceFor(q, "en")) === "bare");
    expect(bare).toEqual([]);
  });

  it("a question that is neither a symptom question nor one whose top entry is prone: the same as under 'replace' and under 'off'", async () => {
    await on();
    const moved: string[] = [];
    for (const x of items) {
      if (symptom(x.q)) continue;
      const off = under("off", "caveat", x.q);
      if (off && SYMPTOM_PRONE_IDS.includes(off.id)) continue;
      const cav = adviceFor(x.q, "en");
      const rep = under("triage", "replace", x.q);
      if (JSON.stringify(cav) !== JSON.stringify(rep) || JSON.stringify(cav) !== JSON.stringify(off)) moved.push(`${x.set}: ${x.q}`);
    }
    expect(moved).toEqual([]);
  });

  it("where 'replace' gives the triage entry for a prone top entry, 'caveat' gives that entry, under the caveat when the question names a sound", async () => {
    await on();
    for (const x of items) {
      if (symptom(x.q)) continue;
      const off = under("off", "caveat", x.q);
      if (!off || !SYMPTOM_PRONE_IDS.includes(off.id)) continue;
      const cav = adviceFor(x.q, "en");
      const rep = under("triage", "replace", x.q);
      if (rep?.id === TRIAGE_ID && cav?.caveat) expect(cav, x.q).toEqual({ ...off, caveat: CAVEAT });
      else expect(cav, x.q).toEqual(off);
    }
  });

  it("the gate is part of the route: under 'off' no card carries the caveat", async () => {
    await on();
    expect(items.filter((x) => under("off", "caveat", x.q)?.caveat).map((x) => x.q)).toEqual([]);
  });

  it("pinned, per set: right-first under the caveat (route off, replace in the comment), and symptom questions shown triage / caveat / nothing", async () => {
    await on();
    const per: Record<string, [number, number, number, number]> = {};
    for (const x of items) {
      const a = adviceFor(x.q, "en");
      const p = (per[x.set] ??= [0, 0, 0, 0]);
      if (a && x.expect.includes(a.id)) p[0] += 1;
      if (symptom(x.q)) {
        const k = kind(a);
        if (k === "triage") p[1] += 1;
        else if (k === "caveat") p[2] += 1;
        else if (k === "nothing") p[3] += 1;
      }
    }
    // right-first: off (adv11) 660, replace (adv12; 454 before adv13's "will not sound clean" class) 453,
    // caveat 658 over the twelve development sets.
    expect(per).toEqual({
      en: [74, 0, 2, 1],
      "en-2": [141, 2, 4, 1],
      "en-3": [66, 0, 3, 0],
      "en-4": [0, 2, 0, 1],
      "en-5": [148, 1, 6, 0],
      "en-6": [0, 3, 0, 3],
      "en-7": [138, 1, 7, 0],
      "en-8": [0, 3, 1, 3],
      "en-9": [15, 19, 5, 4],
      "en-10": [15, 2, 6, 2],
      "en-11": [33, 24, 1, 12],
      "en-12": [28, 43, 10, 5],
      ...FRESH,
    });
  });

  it("the read's rewordings and the fault paraphrases: triage / caveat / nothing, none bare", async () => {
    await on();
    const count = (qs: string[]) => {
      const c: Record<Kind, number> = { triage: 0, caveat: 0, nothing: 0, bare: 0 };
      for (const q of qs) c[kind(adviceFor(q, "en"))] += 1;
      return c;
    };
    expect(count(symptomRewordings.none)).toEqual({ triage: 28, caveat: 21, nothing: 6, bare: 0 });
    expect(count(faultParaphrases.fault.map((x) => x.q))).toEqual({ triage: 30, caveat: 0, nothing: 3, bare: 0 });
  });
});
