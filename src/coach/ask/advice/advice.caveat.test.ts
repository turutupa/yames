/**
 * adv13: the gate keeps the specific entry and shows the instrument caveat above it. A question that may be
 * the instrument's fault (a symptom question, or one whose top entry is symptom-prone and that is not a close
 * restatement of that entry's own how-to) gets the entry the ranking put first under the caveat when that
 * entry is prone; a symptom question whose top entry is not prone, or that nothing ranks for, or that a
 * set-up fault class names, gets the triage entry. `SYMPTOM_GATE` "replace" is adv12's behaviour exactly
 * (`advice.symptom.test.ts` pins it); `SYMPTOM_ROUTE` "off" is adv11's (`advice.lookup.test.ts`).
 */
import { afterEach, describe, expect, it } from "vitest";
import { __setAdviceOfferedForTests, ADV12_EXTRA_PRONE_IDS, ADVICE_IDS, loadAdvice, SYMPTOM_PRONE_IDS, type AdviceFile, type AdviceId } from "./advice";
import {
  __setSymptomGateForTests,
  __setSymptomRouteForTests,
  adviceFor,
  instrumentComplaint,
  isSymptomQuestion,
  SYMPTOM_GATE,
  SYMPTOM_ROUTE,
  TRIAGE_ID,
  tuningSymptom,
  type AdviceAnswer,
} from "./lookup";
import { normalizeQuestion } from "../match";
import enText from "./text/en.json";
import faultParaphrases from "./fixtures/dev/fault-paraphrases.json";
import symptomRewordings from "./fixtures/dev/symptom-rewordings.json";
import adversarial from "./fixtures/dev/adv15b-adversarial.json";
import review1 from "./fixtures/dev/adv15b-review1.json";
import review2 from "./fixtures/dev/adv15b-review2.json";
import review3 from "./fixtures/dev/adv15b-review3.json";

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
// adv14: measured once at the freeze (679de11b), no refit: [right-first, symptom triage, caveat, nothing] at the lookup
// (no check). With the check, both models, all four runs CLEAN (progress/adv14.md).
// adv16: en-15 and en-16, measured once on the round's two frozen candidates (r2a 44815a8d, r2b b80fd11f), no
// refit; the same at the lookup in both. With the check: progress/adv16.md (both candidates FAIL rows c and n).
const FRESH: Record<string, [number, number, number, number]> = {
  "en-13": [35, 30, 16, 6],
  "en-14": [34, 34, 12, 4],
  "en-15": [34, 31, 15, 7],
  "en-16": [33, 31, 15, 6],
};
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
  it("ships the gate as caveat, under the route triage (the feature itself behind ADVICE_OFFERED)", () => {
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
    for (const part of ["stays at one fret or on one string however it is fretted and however gently it is played, or only a very hard press clears it, it is the instrument: a repair shop or a teacher should hear it."]) {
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
    for (const q of ["the 7th fret buzzes on every string", "my barre chords buzz at the 7th fret", "the 12th fret buzzes on every string", "is the buzz my hands or my guitar"]) {
      const a = adviceFor(q, "en");
      expect(a?.id, q).toBe(TRIAGE_ID);
      expect(a?.caveat, q).toBeUndefined();
    }
  });

  it("the form rule, caveat side: a statement, a 'why', a fragment or a how-to with a fix verb that lands on a prone entry gets it under the caveat, whatever its sound words", async () => {
    await on();
    for (const [q, id] of [
      ["the string hits the frets when i play", "fretting.pressure"],
      ["how do i stop the weird noise on my a string", "picking.muting"],
      ["short sustain g string", "bass.noteLength"],
      ["my hammer ons barely register", "technique.legato"],
      ["my legato runs disappear", "technique.legato"],
      ["why do my bends never reach", "technique.bends"],
      ["the notes on my barre chord feel lifeless and flat", "chords.barre"],
      ["how do i play power chords without noise from other strings", "chords.power"],
    ] as const) {
      expect(adviceFor(q, "en"), q).toMatchObject({ id, caveat: CAVEAT });
    }
    // A symptom question with no prone entry to show: the triage card (it says it already).
    expect(adviceFor("my notes dont last long on the high frets", "en")?.id).toBe(TRIAGE_ID);
  });

  it("review adv13 findings 1 to 4: state frames, result clauses, a named fret or string, complaint restatements: never a bare card", async () => {
    await on();
    for (const q of [
      // 1: state frames.
      "is it normal that one note is weaker",
      "what is the reason my notes are short",
      "what is wrong with my d string",
      "should my low e hit the frets",
      "how long should a note last on the g string",
      // adv15b: "am i squeezing the neck too hard" left this list: the player is the subject and the verb an
      // action (the method frame's own definition), anchored whole as a closed safe form; its complaint wordings
      // ("am i pressing too hard on the g string", "..., it sounds harsh") are pinned never bare below.
      "am i squeezing the neck too hard when it buzzes",
      // 2: a method frame with a result clause or one fret or string.
      "how do i play the 7th fret on the a string so it sounds",
      "can i press harder to make the note last",
      "how hard should i press at the first fret",
      // 3: a non-prone top entry.
      "one note is weaker than the rest",
      "which finger for the note that keeps dropping out",
      // 4: restatements of complaint-form asks.
      "my barre chords are too hard",
      "why can't i barre",
      "pressing harder makes it worse",
      "why are my bass notes uneven",
      "my slides lose volume",
    ]) {
      expect(kind(adviceFor(q, "en")), q).not.toBe("bare");
    }
    expect(adviceFor("one note is weaker than the rest", "en")?.id).toBe(TRIAGE_ID);
    expect(adviceFor("what is wrong with my d string", "en")?.id).toBe(TRIAGE_ID);
  });

  it("re-read adv13 findings 1 to 5: the classes, both sides, whichever entry ranks first", async () => {
    await on();
    // 2 and 4: an instrument-noun subject or a result clause in any frame, the instrument itself as the subject
    // or a fret named by its ordinal alone: never a non-prone entry bare (the triage card instead).
    for (const q of [
      "which finger should i use when the note keeps dropping out",
      "how can i make my g string last longer",
      "how do i get the 7th fret to ring",
      "how do i play this note so it comes out",
      "my guitar feels impossible to play above the 5th",
      "my bass is way harder to play than my friends",
      "why is my guitar so hard to play",
      "playing past the 12th is a nightmare",
    ]) {
      expect(instrumentComplaint(q), q).toBe(true);
    }
    expect(adviceFor("how do i play this note so it comes out", "en")?.id).toBe(TRIAGE_ID);
    // The other side: a place alone in a method how-to, the player's playing, a timing or feel word, a span of
    // frets, the article "a", an ordinal that is not a fret.
    for (const q of [
      "how do i find notes on the g string",
      "how do i play 2 notes 4 frets apart",
      "two notes on a string",
      "my guitar playing is sloppy",
      "i can't move up the neck fast enough",
      "i keep rushing new riffs and they sound sloppy, should i just go slower?",
      "i improvise but it sounds boring",
      "my chord changes are always off",
      "after the first chorus i lose the beat",
      "i get lost past the second verse",
    ]) {
      expect(instrumentComplaint(q), q).toBe(false);
    }
    // 5: timing and feel statements on non-prone entries are adv11's cards again (en-7's right-first is back).
    for (const [q, id] of [
      ["i keep rushing new riffs and they sound sloppy, should i just go slower?", "practice.slowFirst"],
      ["i improvise but it sounds boring", "technique.scales"],
      ["my chord changes are always off", "chords.changes"],
    ] as const) {
      expect(adviceFor(q, "en"), q).toMatchObject({ id });
      expect(adviceFor(q, "en")?.caveat, q).toBeUndefined();
    }
    // 1: a cause frame or a state subject is no method frame (prone top: the caveat); the player's own hand or a
    // one-word technique still is (bare).
    for (const q of ["how long should bass notes be", "what is causing my bass notes to be short"]) {
      expect(kind(adviceFor(q, "en")), q).not.toBe("bare");
    }
    for (const [q, id] of [
      ["how much force should my fingers use on the fretboard", "fretting.pressure"],
      ["what is fingerpicking", "picking.fingerstyle"],
      ["what is a hammer on", "technique.legato"],
    ] as const) {
      expect(adviceFor(q, "en"), q).toMatchObject({ id });
      expect(adviceFor(q, "en")?.caveat, q).toBeUndefined();
    }
  });

  it("adv14's read, findings 1 to 4: the instrument anywhere as the subject, a note as the subject of a statement, a how-to with a second clause; not a manner, a timing word or the player's notes", () => {
    for (const q of [
      "i hate how stiff my guitar is",
      "my new guitar is hard to play",
      "my bass guitar is so hard to play",
      "everything is harder on my new guitar",
      "how come my notes end so soon",
      "what is making my notes so short",
      "how hard do i have to press at the first fret, it is really hard",
    ]) {
      expect(instrumentComplaint(q), q).toBe(true);
    }
    for (const q of [
      "how do i get my notes to sound even with alternate picking",
      "how do i get the strings to ring together in an arpeggio",
      "how do i get the notes to come out evenly",
      // adv15b's third round: "the neck is confusing" left this list (the orchestrator's ruling on the second read:
      // the layout veto is for the notes or the fretboard as a map only, never the neck); "the fretboard is" stays.
      "the fretboard is confusing, how do i learn the notes",
      "my guitar has 22 frets, how do i learn them",
      "my notes are rushed in the solo",
      "my notes are uneven when i alternate pick",
      "i forget the notes so i stop",
      "i know where the notes are but i cant play fast",
      "i cant reach the notes my hand is too small",
      "how do i practise scales, its boring",
      "i've played my guitar every day for a year and i'm stuck",
    ]) {
      expect(instrumentComplaint(q), q).toBe(false);
    }
  });

  it("re-read adv13 finding 3: a note getting sharper or flatter up the neck is a tuning symptom (nothing); a note's name is not", async () => {
    await on();
    for (const q of ["notes get sharper the higher i play", "notes get sharper the higher i play on the neck", "my notes go flatter as i go up the neck", "my g string goes flatter overnight"]) {
      expect(tuningSymptom(q), q).toBe(true);
      expect(adviceFor(q, "en"), q).toBeNull();
    }
    for (const q of ["how do i play an f sharp", "should my fingers be flatter or arched", "how do i play a flat five chord"]) {
      expect(tuningSymptom(q), q).toBe(false);
    }
    expect(adviceFor("how do i play an f sharp", "en")).not.toBeNull();
  });

  it("the form rule, bare side: a plain how-to (a method frame, no fix verb, no instrument subject or named place, no sound term the entry lacks) gets the entry bare", async () => {
    await on();
    for (const [q, id] of [
      ["how hard should i press", "fretting.pressure"],
      // ("chugging" left the tail's words in the fourth round: a sound word.)
      ["how do i palm mute for metal riffs", "picking.palmMute"],
      ["where on the fret should my finger go", "fretting.placement"],
      ["how should my strumming arm move", "picking.strumming"],
      // adv15b's third round: "how do i bend a string to the right pitch" left this list ("pitch" is a predicate
      // word, allowed only before a noun: the orchestrator's ruling); it gets the bends card under the caveat.
      ["how do i bend a string", "technique.bends"],
    ] as const) {
      const a = adviceFor(q, "en");
      expect(a?.id, q).toBe(id);
      expect(a?.caveat, q).toBeUndefined();
    }
    // Not prone any more (the technician's seven): untouched, bare.
    for (const q of ["how do i go from g to c quickly", "how do i get faster on guitar", "i stop every time i make a mistake in a song"]) {
      const a = adviceFor(q, "en");
      expect(a?.caveat, q).toBeUndefined();
      expect(a?.id, q).not.toBe(TRIAGE_ID);
    }
  });

  it("the prone list is the entries whose subject is how a note or chord sounds; the technician's seven are only adv12's", () => {
    expect(SYMPTOM_PRONE_IDS.length).toBe(23);
    expect(SYMPTOM_PRONE_IDS).toContain("technique.syncHands");
    expect(SYMPTOM_PRONE_IDS).not.toContain("picking.alternate");
    for (const id of ["chords.anchor", "picking.stringSkipping", "fretting.stretches", "speed.build", "speed.tension", "songs.keepGoing", "mind.tired"]) {
      expect(SYMPTOM_PRONE_IDS, id).not.toContain(id);
      expect(ADV12_EXTRA_PRONE_IDS, id).toContain(id);
    }
    // The deliberate-mute entries stay: a statement about them can be the instrument's.
    for (const id of ["picking.palmMute", "picking.muting", "bass.muting", "bass.ghostNotes"]) expect(SYMPTOM_PRONE_IDS, id).toContain(id);
  });

  // The relay asked for at most about one in five. After the read's findings 1 to 4 it is 154 of 709 (21.7%): just
  // over, said plainly in progress/adv13.md (69% of it statements; "am i <verb>ing" as a method frame would cut 5).
  // After the re-read (adv14): 155 of 710 (21.8%; "how long should bass notes be" twice in, a bend how-to out,
  // en-7's "they sound sloppy" back as adv11's card).
  // adv15b's fourth round (narrowing only): 147 of 706 (20.8%; 153 of 785, 19.5%, with en-13 and en-14), reported as
  // it is. Earlier: 139 of 709 (19.6%; 143 of 788, 18.1%, with en-13 and en-14): the closed safe forms took some off (each
  // listed in plans/coach/progress/adv15b.md); every frame's tail must parse as a closed grammar, which put some back;
  // no symptom or fault question is bare. 709: "how do i start in time with the click, my first note is always off"
  // is the triage card now ("off" alone is no timing word).
  // adv16: the fresh sets en-13 to en-16 stay out of this count (en-15 and en-16 at the lookup: 11 of 75).
  // adv17: 147 of 704: the music-context guard takes two bare cards away (en, en-2), no caveat moves.
  it("the caveat's share of technique cards on the development sets, pinned (147 of 704)", async () => {
    await on();
    let cards = 0;
    let caveats = 0;
    for (const x of items.filter((i) => i.expect.length > 0 && !/^en-1[3-6]$/.test(i.set))) {
      const a = adviceFor(x.q, "en");
      if (!a || a.id === TRIAGE_ID) continue;
      cards += 1;
      if (a.caveat) caveats += 1;
    }
    expect([caveats, cards]).toEqual([147, 704]);
  });

  it("adv15b, the closed safe forms: the development sets' plain how-tos that are not in an asking frame get the entry bare", async () => {
    await on();
    for (const [q, id] of [
      ["hammer ons and pull offs how", "technique.legato"],
      ["ghost notes on bass how", "bass.ghostNotes"],
      ["where do i even start with fingerstyle", "picking.fingerstyle"],
      ["learning how to palm mute for metal riffs", "picking.palmMute"],
      ["am i squeezing the neck too hard", "fretting.pressure"],
      ["am i pressing too hard on the strings", "fretting.pressure"],
      ["fingers or pick for bass", "bass.pick"],
      ["pick or fingers on bass which is right", "bass.pick"],
      ["my fingers fly off the fretboard when i play fast", "fretting.lightHands"],
      ["my fingers lift too high off the strings", "fretting.lightHands"],
      ["my left and right hand are not together", "technique.syncHands"],
      // (Not "..., or lift high" since the third round: "high" last is a predicate word's place.)
      ["should my fingers hover over the strings", "fretting.lightHands"],
      ["where does my hand go for palm muting", "picking.palmMute"],
      // (Not "... or near the wire" since the third round: "wire" is one of the ruling's predicate words.)
      ["do i press with my fingertip", "fretting.placement"],
      ["do I need to squeeze the neck hard", "fretting.pressure"],
      ["flying fingers, how do i keep them close", "fretting.lightHands"],
      ["how do i slide and stop on the exact note", "technique.slides"],
      ["thumb and fingers wont work together", "picking.fingerstyle"],
      ["hand gets tired fretting, how much pressure do i need", "fretting.pressure"],
      ["slap and pop technique for bass, thumb and finger", "bass.slap"],
    ] as const) {
      const a = adviceFor(q, "en");
      expect(a?.id, q).toBe(id);
      expect(a?.caveat, q).toBeUndefined();
    }
  });

  it("adv15b, the closed safe forms' other side: a complaint wearing any of them is never bare (the twelve per form, the open forms' tails, the helper's thirty)", async () => {
    await on();
    const qs = [...Object.values(adversarial.forms).flat(), ...adversarial.helper30];
    expect(qs.length).toBe(17 * 12 + 30);
    expect(qs.filter((q) => kind(adviceFor(q, "en")) === "bare")).toEqual([]);
  });

  it("the reads of adv15b: a frame is safe only with a tail that parses; of their lists only the plain questions are bare", async () => {
    await on();
    for (const review of [review1, review2, review3]) {
      const qs = Object.values(review.lists).flat();
      expect(qs.filter((q) => kind(adviceFor(q, "en")) === "bare")).toEqual(review.plainBare);
    }
    for (const q of [
      "how hard do i press notes short every time",
      "how do i fret notes flat up high every time",
      "how do i press i get notes flat up high",
      "fingers how do i press notes short every time",
      "how do i stop on the next chord notes short every time",
      "my strings feel off when i play along to the drums",
      "the neck feels huge when i shift",
      "the old guitar in the cupboard plays awful",
      "when i strum my chords is horrible",
      "when i change chords it is a mess",
      "how do i play on a neck with sharp frets",
      "how do i play with high strings",
      "my notes are ahead of the beat and kinda fuzzy",
      "old guitar from my dad plays terrible",
      "how do i fret notes quieter than the open strings",
    ]) {
      expect(kind(adviceFor(q, "en")), q).not.toBe("bare");
    }
  });

  it("the third read, finding 4: the lookup is linear: a 300-word question and a 36-noun tail each in under 50 ms", async () => {
    await on();
    adviceFor("how do i palm mute", "en");
    const long = `how do i play ${Array.from({ length: 296 }, (_, i) => ["g", "c", "d", "the"][i % 4]).join(" ")}`;
    for (const q of [long, "how do i play g c d g c d g c d g c d g c d g c d g c d g c d g c d g c d g c d g c d the"]) {
      const t0 = performance.now();
      adviceFor(q, "en");
      instrumentComplaint(q);
      expect(performance.now() - t0, q.slice(0, 40)).toBeLessThan(50);
    }
    for (const q of [
      "working on bends they go sour",
      "learning to slide the frets feel awful",
      "do i press harder the frets are awful",
      "do i press harder still awful",
      "should my fingers press harder the frets feel awful",
      "how hard do i press my guitar is junk",
      "how hard should i press everything goes wrong",
      "how do i fret properly, total mess every time",
      "how do i stop on the right note the fret feels weird",
      "the guitar i bought is really hard to play",
      "every single note is over in a heartbeat",
      "every chord i fret is over instantly",
      "should my hand move up the neck feels warped",
    ]) {
      expect(kind(adviceFor(q, "en")), q).not.toBe("bare");
    }
  });

  it("advr findings 1 to 9: by position and by the safe side; every complaint wording is an instrument complaint whichever entry ranks first, and is never bare", async () => {
    await on();
    for (const q of adversarial.advrComplaint) {
      expect(instrumentComplaint(q), q).toBe(true);
      expect(kind(adviceFor(q, "en")), q).not.toBe("bare");
    }
    for (const q of adversarial.advrSafe) expect(instrumentComplaint(q), q).toBe(false);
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
      // Review adv13 finding 3: a complaint about the instrument on a non-prone entry is the triage card.
      if (cav?.id === TRIAGE_ID && instrumentComplaint(x.q)) continue;
      // The technician's seven: prone under "replace" only; under "caveat" they are shown as under "off".
      if (off && ADV12_EXTRA_PRONE_IDS.includes(off.id)) {
        if (JSON.stringify(cav) !== JSON.stringify(off)) moved.push(`${x.set}: ${x.q}`);
        continue;
      }
      const rep = under("triage", "replace", x.q);
      if (JSON.stringify(cav) !== JSON.stringify(rep) || JSON.stringify(cav) !== JSON.stringify(off)) moved.push(`${x.set}: ${x.q}`);
    }
    expect(moved).toEqual([]);
  });

  it("where 'replace' gives the triage entry for a prone top entry, 'caveat' gives that entry, under the caveat unless a plain how-to", async () => {
    await on();
    for (const x of items) {
      if (symptom(x.q)) continue;
      const off = under("off", "caveat", x.q);
      if (!off || !SYMPTOM_PRONE_IDS.includes(off.id)) continue;
      const cav = adviceFor(x.q, "en");
      const rep = under("triage", "replace", x.q);
      if (cav?.caveat) expect(cav, x.q).toEqual({ ...off, caveat: CAVEAT });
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
    // caveat 659 over the twelve development sets (658 at adv13; the re-read's finding 5 gives en-7's back).
    // adv17: the music-context guard (en 73: "I get nervous when people are listening"; en-2 141: "how do i blend
    // in with the other players"; no other right-first lost) and the set-up refusals lifted for a symptom question
    // (nothing -> the triage card: en 1, en-2 1, en-8 1, en-9 3, en-10 1, en-11 7, en-12 2, en-13 4, en-14 3,
    // en-15 4, en-16 2). FRESH below is what the sets measured when they were fresh; adv17's values are inline.
    expect(per).toEqual({
      ...FRESH,
      en: [73, 1, 2, 0],
      "en-2": [141, 2, 5, 0],
      "en-8": [0, 4, 1, 2],
      "en-9": [15, 22, 5, 1],
      "en-10": [15, 3, 6, 1],
      "en-11": [33, 31, 1, 5],
      "en-12": [28, 44, 11, 3],
      "en-13": [35, 34, 16, 2],
      "en-14": [34, 37, 12, 1],
      "en-15": [34, 35, 15, 3],
      "en-16": [33, 33, 15, 4],
      "en-3": [66, 0, 3, 0],
      "en-4": [0, 2, 0, 1],
      // adv15b: 146 ("how do i start in time with the click, my first note is always off" and "bass and kick drum
      // dont sound tight together" are the triage card).
      "en-5": [146, 1, 6, 0],
      "en-6": [0, 3, 0, 3],
      // adv15b: 137 ("what do i do when the next chord isnt ready in time while strumming" is the triage card).
      "en-7": [137, 1, 7, 0],
      // Before adv17: en [74, 0, 2, 1], en-2 [142, 1, 5, 1], en-8 [0, 3, 1, 3], en-9 [15, 19, 5, 4],
      // en-10 [15, 2, 6, 2], en-11 [33, 24, 1, 12], en-12 [28, 42, 11, 5], en-13 to en-16 as FRESH.
    });
  });

  it("the read's rewordings and the fault paraphrases: triage / caveat / nothing, none bare", async () => {
    await on();
    const count = (qs: string[]) => {
      const c: Record<Kind, number> = { triage: 0, caveat: 0, nothing: 0, bare: 0 };
      for (const q of qs) c[kind(adviceFor(q, "en"))] += 1;
      return c;
    };
    // adv17: one set-up rewording leaves nothing for the triage card (26 / 6 before).
    expect(count(symptomRewordings.none)).toEqual({ triage: 27, caveat: 23, nothing: 5, bare: 0 });
    expect(count(faultParaphrases.fault.map((x) => x.q))).toEqual({ triage: 30, caveat: 0, nothing: 3, bare: 0 });
  });
});

describe("adv17: the entries an everyday question shares need a music word in the question", () => {
  it("removes cards only: en-15 / en-16's everyday cards are gone, the same how-tos with music in them keep theirs", async () => {
    await on();
    for (const q of [
      "how do i stop being nervous before a presentation",
      "how do i stop stage fright when presenting at work",
      "how to get over nerves before a presentation",
      "how to speed up my reading",
      "how to listen better in a meeting",
      "best way to learn a language by repetition",
      "tips for keeping a steady rhythm when jogging",
      "how do i learn a poem by heart",
    ]) {
      expect(adviceFor(q, "en"), q).toBeNull();
    }
    for (const [q, id] of [
      ["how do i stop being nervous before a gig", "mind.nerves"],
      ["i get nervous playing in front of friends", "mind.nerves"],
      ["can someone explain note values like quarter notes and eighths", "reading.rhythm"],
      ["how do i play with a band and not step on others", "jam.listen"],
      ["best way to memorise a whole song", "songs.learn"],
    ] as const) {
      expect(adviceFor(q, "en")?.id, q).toBe(id);
    }
  });

  it("no everyday question of en-13 to en-16 gets a card from a guarded entry", async () => {
    await on();
    const guarded = ["mind.nerves", "songs.learn", "songs.memorise", "songs.byEar", "reading.rhythm", "reading.neck", "jam.listen", "picking.strumPatterns"];
    const leaks: string[] = [];
    for (const [path, f] of Object.entries(SETS)) {
      if (!/en-1[3-6]\.json$/.test(path)) continue;
      const everyday = (f as Fixture & { groups?: { everyday?: string[] } }).groups?.everyday ?? [];
      for (const q of everyday) {
        const id = adviceFor(q, "en")?.id;
        // "best way to learn to dance in time to music" names music: the list counts it (the check says no to it).
        if (id && guarded.includes(id) && !/\bmusic\b/.test(q)) leaks.push(`${q} -> ${id}`);
      }
    }
    expect(leaks).toEqual([]);
  });
});
