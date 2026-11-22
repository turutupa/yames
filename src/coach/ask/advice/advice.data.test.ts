/**
 * The authored advice set's data (leg adv1): shape, ids, length, and the
 * rules every entry keeps (README.md) as far as words can be tested. The
 * lookup and the wiring are adv2's; the other languages adv3's.
 */
import { describe, expect, it } from "vitest";
import { readdirSync, readFileSync } from "node:fs";
import { join, relative, resolve } from "node:path";
import {
  ADVICE,
  ADVICE_IDS,
  ADVICE_LANGS,
  ADVICE_OFFERED,
  ADVICE_TOPICS,
  __setAdviceOfferedForTests,
  adviceLoaded,
  adviceOffered,
  loadAdvice,
  topicOf,
  type AdviceId,
} from "./advice";
import en from "./text/en.json";
import { adviceRefuses, adviceRoute, isSymptomQuestion, TRIAGE_ID } from "./lookup";
import { normalizeQuestion } from "../match";
import fixturesTune from "./fixtures/en.json";
import fixturesTest from "./fixtures/en-2.json";

type Fixtures = { lng: string; questions: { q: string; expect: string[] }[]; none: string[] };
const fixtures = fixturesTune as Fixtures;
const fixtures2 = fixturesTest as Fixtures;

const ENTRIES = en.entries as Record<string, { title?: string; asks: string[]; answer: string }>;
const IDS: readonly string[] = ADVICE_IDS;

const words = (text: string) => text.trim().split(/\s+/).filter(Boolean).length;
const sentences = (text: string) => text.split(/(?<=[.?])\s+(?=[A-Z])/).filter((s) => s.trim() !== "").length;

/**
 * Words no entry may hold, in its answer or its asks (README rules 1 to 4).
 * "You" in a general instruction cannot be told from a claim by a pattern;
 * the readers judge that. These are the hard words.
 */
const BANNED: ReadonlyArray<[RegExp, string]> = [
  [/\bagain\b/i, "again: implies something about this player"],
  [/\bstill\b/i, "still: implies something about this player"],
  [/\bsince you/i, "since you: a claim behind a reason"],
  [/\byou(?:'ve| have) been\b/i, "you have been: a claim"],
  [/\byou (?:tend|usually|always|never|often)\b/i, "a habit attributed to the player"],
  [/\byour (?:playing|takes?|timing|tempo|clean tempo|changes|hands?|fingers|habits?|problem|mistakes?|progress|sound|technique|tension)\b/i, "the player's own playing named as a fact"],
  [/\btun/i, "tuning: the app has no tuner (owner's rule)"],
  [/saddle/i, "set-up"],
  [/truss/i, "set-up"],
  [/\baction\b/i, "set-up (string height)"],
  [/\bintonation\b/i, "set-up"],
  [/\bgauge/i, "strings' gauge as a fix"],
  [/\bnew strings\b|\bchange (?:the|your) strings\b/i, "gear as a fix"],
  [/\bbuy\b|\bpurchase\b|\bupgrade\b/i, "gear shopping"],
  [/stretch your|\bstretching\b|\bwarm up your (?:hands|fingers|wrists)\b/i, "body advice"],
  [/\binjur|\btendon|\btendin|\bcarpal|\bposture\b|\bmassage\b/i, "health advice"],
  [/\b(?:the|that|this|your|high|low) bar\b|\braise the bar\b/i, "the pass mark, never the bar"],
  [/!/, "no exclamation marks"],
];

/** "Hurt" and "pain" only in the one sentence that sends the player to someone qualified. */
const HURT = /\bhurts?\b|\bpain\b/i;
const QUALIFIED = /see someone qualified/i;

describe("the advice set's ids and entries", () => {
  it("has between sixty and ninety entries, ids unique and shaped topic.name", () => {
    expect(IDS.length).toBeGreaterThanOrEqual(60);
    // adv7: eighty-three (seven English-only entries added).
    expect(IDS.length).toBeLessThanOrEqual(90);
    expect(new Set(IDS).size).toBe(IDS.length);
    for (const id of IDS) expect(id, id).toMatch(/^[a-z]+\.[a-z][A-Za-z]+$/);
  });

  it("names every id's topic, and every topic has an entry", () => {
    for (const entry of ADVICE) {
      expect(ADVICE_TOPICS, entry.id).toContain(entry.topic);
      expect(entry.topic).toBe(topicOf(entry.id));
    }
    for (const topic of ADVICE_TOPICS) expect(ADVICE.some((e) => e.topic === topic), topic).toBe(true);
    expect(ADVICE.map((e) => e.id)).toEqual([...ADVICE_IDS]);
  });

  it("points `see` only at other entries that exist", () => {
    for (const entry of ADVICE) {
      for (const other of entry.see ?? []) {
        expect(IDS, `${entry.id} → ${other}`).toContain(other);
        expect(other).not.toBe(entry.id);
      }
    }
  });

  it("has English words for exactly the ids, in order", () => {
    expect(en.lng).toBe("en");
    expect(Object.keys(ENTRIES)).toEqual([...ADVICE_IDS]);
  });
});

describe("each English entry's shape", () => {
  for (const id of ADVICE_IDS) {
    it(id, () => {
      const { asks, answer } = ENTRIES[id];
      expect(Array.isArray(asks)).toBe(true);
      expect(asks.length).toBeGreaterThanOrEqual(2);
      // adv7: up to fourteen (8 to 14 in English since then).
      expect(asks.length).toBeLessThanOrEqual(14);
      for (const ask of asks) {
        expect(ask.trim()).toBe(ask);
        expect(ask.length).toBeGreaterThan(5);
        expect(ask, "an ask is typed as a player types it: no full stop").not.toMatch(/[.]$/);
      }
      expect(new Set(asks).size).toBe(asks.length);
      expect(typeof answer).toBe("string");
      // adv12: the triage entry says how to tell the hands from the instrument and what to try: 90 to 130 words.
      const triage = id === TRIAGE_ID;
      expect(words(answer), `${id}: ${words(answer)} words`).toBeLessThanOrEqual(triage ? 130 : 60);
      if (triage) expect(words(answer), `${id}: ${words(answer)} words`).toBeGreaterThanOrEqual(90);
      expect(sentences(answer), id).toBeGreaterThanOrEqual(2);
      expect(sentences(answer), id).toBeLessThanOrEqual(triage ? 6 : 4);
      expect(answer, "ends as a sentence").toMatch(/[.]$/);
      expect(answer, "no digits: nothing reads as a measurement").not.toMatch(/\p{N}/u);
    });
  }

  it("every entry has a title (adv8): the question it answers, short, general, never about this player", () => {
    const bad: string[] = [];
    const seen = new Set<string>();
    for (const id of ADVICE_IDS) {
      const title = ENTRIES[id].title;
      if (typeof title !== "string" || title.trim() !== title || title === "") {
        bad.push(`${id}: no title`);
        continue;
      }
      // adv9 (review adv8 B): 56 at most, and phrased as the question it answers, never as a remedy
      // or an instruction ("Where to place the fretting finger", not "Placing the fingertip just behind
      // the fret"), so under a symptom it reads as the answer to another question, not a prescription.
      if (title.length > 56) bad.push(`${id}: ${title.length} characters`);
      if (!/^(How|Why|What|When|Where|Which|Whether)\b/.test(title)) bad.push(`${id}: not phrased as a question`);
      if (/[.?!:;,]$/.test(title)) bad.push(`${id}: ends in punctuation`);
      if (/\p{N}/u.test(title)) bad.push(`${id}: a digit`);
      if (!/^\p{Lu}/u.test(title)) bad.push(`${id}: not capitalised`);
      if (/\b(you|your|yours|i|my|me|mine)\b/i.test(title)) bad.push(`${id}: speaks of the player`);
      // adv9c (review adv9a finding 6): a "Why" heading that assumes its remedy ("Why practise slowly
      // first", "Why a relaxed grip allows more speed") still reads as an instruction under a symptom.
      // A "Why" names the thing that happens ("Why a string in a chord does not ring"), not a verb to
      // follow or a remedy's benefit.
      if (/^Why (practise|practice|play|use|keep|listen|sing|record|slow|short|a relaxed|relax)\b|^Why\b.*\b(works? best|helps?|allows?|is better|first)$/i.test(title))
        bad.push(`${id}: a "Why" that prescribes`);
      if (HURT.test(title)) bad.push(`${id}: pain`);
      if (seen.has(title.toLowerCase())) bad.push(`${id}: a title twice`);
      seen.add(title.toLowerCase());
    }
    expect(bad).toEqual([]);
  });

  it("no ask reads as a question no entry may answer (adviceRefuses: tuning, pain, a card's question, set-up, gear, the player's numbers, a command, a theory fact)", () => {
    // adv8: nor does a title.
    // adv12: not the triage entry, which is never ranked; its asks are symptom questions (the test below).
    const refused = ADVICE_IDS.filter((id) => id !== TRIAGE_ID).flatMap((id) => [...ENTRIES[id].asks, ENTRIES[id].title ?? ""].filter((a) => a && adviceRefuses(a)).map((a) => `${id}: ${a}`));
    expect(refused).toEqual([]);
  });

  it("adv12: the triage entry's asks are symptom questions, and the route sends each of them to it", () => {
    for (const ask of ENTRIES[TRIAGE_ID].asks) {
      expect(isSymptomQuestion(normalizeQuestion(ask)), ask).toBe(true);
      expect(adviceRoute(ask, "triage"), ask).toBe("triage");
    }
  });

  it("no two entries share an ask", () => {
    const seen = new Map<string, string>();
    const twice: string[] = [];
    for (const id of ADVICE_IDS) {
      for (const ask of ENTRIES[id].asks) {
        const was = seen.get(ask);
        if (was) twice.push(`${ask} (${was}, ${id})`);
        seen.set(ask, id);
      }
    }
    expect(twice).toEqual([]);
  });
});

describe("the rules as words", () => {
  it("no entry holds a banned word, in its answer, its asks or its title", () => {
    const hits: string[] = [];
    for (const id of ADVICE_IDS) {
      const { asks, answer, title } = ENTRIES[id];
      for (const text of [answer, ...asks, ...(title ? [title] : [])]) {
        for (const [re, why] of BANNED) if (re.test(text)) hits.push(`${id}: ${why}: ${text}`);
      }
    }
    expect(hits).toEqual([]);
  });

  it("speaks of hurting only to send the player to someone qualified", () => {
    const hits: string[] = [];
    for (const id of ADVICE_IDS) {
      const { asks, answer } = ENTRIES[id];
      if (HURT.test(answer) && !QUALIFIED.test(answer)) hits.push(id);
      // A question about pain never reaches an entry: `asksAboutPain` answers it first.
      if (asks.some((a) => HURT.test(a))) hits.push(`${id} (an ask)`);
    }
    expect(hits).toEqual([]);
  });

  it("the banned list catches what it is for", () => {
    const caught = (text: string) => BANNED.some(([re]) => re.test(text));
    for (const bad of [
      "Play it again slower.",
      "You still rush the change.",
      "Since you pull ahead, slow down.",
      "Your timing drifts in the second bar.",
      "Check your tuning first.",
      "Lower the action at the saddle.",
      "Adjust the truss rod.",
      "Stretch your fingers before playing.",
      "Raise the bar each week.",
      "Great job!",
    ]) {
      expect(caught(bad), bad).toBe(true);
    }
    expect(caught("Loop a bar or two and add a note before and after.")).toBe(false);
  });
});

// The tuning set (adv2) and the test set (adv4, written from the ids and answers alone).
describe.each([
  ["fixtures/en.json", fixtures],
  ["fixtures/en-2.json", fixtures2],
])("the fixtures for the lookup's floor: %s", (_name, file) => {
  const questions = file.questions;
  const none = file.none;

  it("hold enough of both", () => {
    expect(file.lng).toBe("en");
    expect(questions.length).toBeGreaterThanOrEqual(40);
    expect(none.length).toBeGreaterThanOrEqual(40);
  });

  it("expect only entries that exist, and never quote an entry's own ask (they are held out)", () => {
    const plain = (s: string) => s.toLowerCase().replace(/[^a-z0-9 ]/g, "").replace(/\s+/g, " ").trim();
    const asks = new Set(ADVICE_IDS.flatMap((id) => ENTRIES[id].asks.map(plain)));
    for (const { q, expect: ids } of questions) {
      expect(ids.length, q).toBeGreaterThan(0);
      for (const id of ids) expect(IDS, `${q} → ${id}`).toContain(id);
      expect(asks.has(plain(q)), q).toBe(false);
    }
    for (const q of none) expect(asks.has(plain(q)), q).toBe(false);
  });
});

describe("the switch", () => {
  it("ships on (the owner, 2026-11-22), and the seam turns it off and back", () => {
    expect(ADVICE_OFFERED).toBe(true);
    expect(adviceOffered()).toBe(true);
    __setAdviceOfferedForTests(false);
    expect(adviceOffered()).toBe(false);
    __setAdviceOfferedForTests(null);
    expect(adviceOffered()).toBe(true);
  });

  it("the test seam is used only by tests and the screenshot harness (src/shots/), so nothing in the app can turn the switch on", () => {
    // Vitest runs from the checkout's root.
    const src = resolve(process.cwd(), "src");
    const walk = (dir: string): string[] =>
      readdirSync(dir, { withFileTypes: true }).flatMap((d) => (d.isDirectory() ? walk(join(dir, d.name)) : /\.(ts|tsx)$/.test(d.name) ? [join(dir, d.name)] : []));
    const users = walk(src)
      .filter((f) => !/\.test\.tsx?$/.test(f) && !f.startsWith(join(src, "shots")) && !f.endsWith(join("advice", "advice.ts")))
      .filter((f) => readFileSync(f, "utf8").includes("__setAdviceOfferedForTests"))
      .map((f) => relative(src, f));
    expect(users).toEqual([]);
  });

  it("answers in English only until another language has passing fixtures", () => {
    expect(ADVICE_LANGS).toEqual(["en"]);
  });

  it("loads a language's words only when asked, and none for a language without a file", async () => {
    expect(adviceLoaded("en")).toBeNull();
    const file = await loadAdvice("en");
    expect(file?.entries["practice.slowFirst" as AdviceId].answer).toBe(ENTRIES["practice.slowFirst"].answer);
    expect(adviceLoaded("en")).toBe(file);
    expect(await loadAdvice("xx")).toBeNull();
  });
});
