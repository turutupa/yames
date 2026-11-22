/**
 * The authored advice set's data (leg adv1): shape, ids, length, and the
 * rules every entry keeps (README.md) as far as words can be tested. The
 * lookup and the wiring are adv2's; the other languages adv3's.
 */
import { describe, expect, it } from "vitest";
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
import fixtures from "./fixtures/en.json";

const ENTRIES = en.entries as Record<string, { asks: string[]; answer: string }>;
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
  it("has between sixty and eighty entries, ids unique and shaped topic.name", () => {
    expect(IDS.length).toBeGreaterThanOrEqual(60);
    expect(IDS.length).toBeLessThanOrEqual(80);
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
      expect(asks.length).toBeLessThanOrEqual(6);
      for (const ask of asks) {
        expect(ask.trim()).toBe(ask);
        expect(ask.length).toBeGreaterThan(5);
        expect(ask, "an ask is typed as a player types it: no full stop").not.toMatch(/[.]$/);
      }
      expect(new Set(asks).size).toBe(asks.length);
      expect(typeof answer).toBe("string");
      expect(words(answer), `${id}: ${words(answer)} words`).toBeLessThanOrEqual(60);
      expect(sentences(answer), id).toBeGreaterThanOrEqual(2);
      expect(sentences(answer), id).toBeLessThanOrEqual(4);
      expect(answer, "ends as a sentence").toMatch(/[.]$/);
      expect(answer, "no digits: nothing reads as a measurement").not.toMatch(/\p{N}/u);
    });
  }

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
  it("no entry holds a banned word, in its answer or its asks", () => {
    const hits: string[] = [];
    for (const id of ADVICE_IDS) {
      const { asks, answer } = ENTRIES[id];
      for (const text of [answer, ...asks]) {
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

describe("the fixtures for the lookup's floor (adv2)", () => {
  const questions = fixtures.questions as { q: string; expect: string[] }[];
  const none = fixtures.none as string[];

  it("hold enough of both", () => {
    expect(fixtures.lng).toBe("en");
    expect(questions.length).toBeGreaterThanOrEqual(40);
    expect(none.length).toBeGreaterThanOrEqual(40);
  });

  it("expect only entries that exist, and never quote an entry's own ask (they are held out)", () => {
    const asks = new Set(ADVICE_IDS.flatMap((id) => ENTRIES[id].asks));
    for (const { q, expect: ids } of questions) {
      expect(ids.length, q).toBeGreaterThan(0);
      for (const id of ids) expect(IDS, `${q} → ${id}`).toContain(id);
      expect(asks.has(q), q).toBe(false);
    }
    for (const q of none) expect(asks.has(q), q).toBe(false);
  });
});

describe("the switch", () => {
  it("ships off, and the seam turns it on and back", () => {
    expect(ADVICE_OFFERED).toBe(false);
    expect(adviceOffered()).toBe(false);
    __setAdviceOfferedForTests(true);
    expect(adviceOffered()).toBe(true);
    __setAdviceOfferedForTests(null);
    expect(adviceOffered()).toBe(false);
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
