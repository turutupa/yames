/**
 * The triage entry's own check (leg adv15a): which prefix a request carries,
 * the main prefix left byte for byte as it was, and where the new prefix's
 * examples may come from (the development sets `en-2` to `en-10`, none a near
 * copy of a question in `en-11` to `en-14`).
 */
import { createHash } from "node:crypto";
import { describe, expect, it } from "vitest";
import { askChoicePrefix } from "../model";
import { routerCatalogueVersion } from "../routerModel";
import { RELEVANCE_DEADLINE_MS, RELEVANCE_GRAMMAR, RELEVANCE_PREFIX, relevancePrefixFor, relevanceRequest } from "./relevance";
import { RELEVANCE_TRIAGE_PREFIX, TRIAGE_CHECK_ID } from "./relevanceTriage";
import { TRIAGE_ID } from "./lookup";
import en from "./text/en.json";

type Fixture = { questions?: { q: string }[]; none?: string[] };
const DEV = import.meta.glob<Fixture>("./fixtures/en-{2,3,4,5,6,7,8,9,10}.json", { eager: true, import: "default" });
const LATER = import.meta.glob<Fixture>("./fixtures/en-{11,12,13,14}.json", { eager: true, import: "default" });
const questionsOf = (files: Record<string, Fixture>): string[] =>
  Object.values(files).flatMap((f) => [...(f.questions ?? []).map((x) => x.q), ...(f.none ?? [])].map((q) => q.trim().toLowerCase()));

/** The near-copy rule of `relevance.test.ts` (review adv9b L1), the same words. */
const STOP = new Set(
  "a an the i me my we you your it its is am are was be to of in on at for and or but so do does did how what why when where which who can should would could will just very really too not no with from that this there than then up out about get got have has keep keeps best way".split(" "),
);
const words = (s: string) =>
  s
    .toLowerCase()
    .split(/[^a-z0-9]+/)
    .filter(Boolean)
    .map((w) => (w.length > 3 && w.endsWith("s") ? w.slice(0, -1) : w));
const contentWords = (s: string) => new Set(words(s).filter((w) => !STOP.has(w)));
function trigrams(s: string): Set<string> {
  const w = words(s);
  const out = new Set<string>();
  for (let i = 0; i + 2 < w.length; i++) {
    const three = w.slice(i, i + 3);
    if (three.filter((x) => !STOP.has(x)).length >= 2) out.add(three.join(" "));
  }
  return out;
}
function nearCopy(a: string, b: string): boolean {
  const A = contentWords(a);
  const B = contentWords(b);
  if (A.size === 0 || B.size === 0) return a.trim().toLowerCase() === b.trim().toLowerCase();
  const shared = [...A].filter((w) => B.has(w)).length;
  const ratio = shared / Math.min(A.size, B.size);
  const gb = trigrams(b);
  const gram = [...trigrams(a)].some((g) => gb.has(g));
  return (gram && ratio >= 0.5) || (shared >= 3 && ratio >= 0.75);
}

/** The triage entry's heading as the English text has it (review adv15a finding 8: not a second copy). */
const TRIAGE_TITLE = (en.entries as Record<string, { title?: string }>)[TRIAGE_ID]?.title ?? "";
const ENTRY = { title: TRIAGE_TITLE, answer: "Play the note alone. More." };

describe("which prefix a check carries", () => {
  it("the triage entry: its own prefix; same mode, grammar, deadline and no catalogue version", () => {
    expect(TRIAGE_CHECK_ID).toBe(TRIAGE_ID);
    const r = relevanceRequest(" bass e string   rattles ", { id: TRIAGE_ID, ...ENTRY }, 3, 1_500);
    expect(r).toEqual({
      generationId: 3,
      mode: "choice",
      prefix: RELEVANCE_TRIAGE_PREFIX,
      context: `Entry: ${ENTRY.title}`,
      question: "bass e string rattles",
      grammar: RELEVANCE_GRAMMAR,
      deadlineMs: 1_500,
      catalogueVersion: null,
    });
    expect(relevanceRequest("q", { id: TRIAGE_ID, ...ENTRY }, 1).deadlineMs).toBe(RELEVANCE_DEADLINE_MS);
  });

  it("every other entry, and an entry given without its id: RELEVANCE_PREFIX", () => {
    expect(relevancePrefixFor({ id: "fretting.pressure" })).toBe(RELEVANCE_PREFIX);
    expect(relevancePrefixFor({})).toBe(RELEVANCE_PREFIX);
    expect(relevanceRequest("q", ENTRY, 1).prefix).toBe(RELEVANCE_PREFIX);
    expect(relevanceRequest("q", { id: "chords.barre", ...ENTRY }, 1).prefix).toBe(RELEVANCE_PREFIX);
  });

  it("RELEVANCE_PREFIX is byte-equal to the one measured since e7e11ec7 (changing it cost Standard right answers twice, adv11)", () => {
    expect(RELEVANCE_PREFIX.length).toBe(2322);
    expect(createHash("sha256").update(RELEVANCE_PREFIX).digest("hex")).toBe("ebc7653826d754ea57d3324e8d989dd664fe21ff72ecccd9c96637c17f42516e");
  });

  it("RELEVANCE_TRIAGE_PREFIX is byte-equal to the text approved and measured at adv15a (review finding 9: a pin, not only shape checks)", () => {
    expect(RELEVANCE_TRIAGE_PREFIX.length).toBe(2744);
    expect(createHash("sha256").update(RELEVANCE_TRIAGE_PREFIX).digest("hex")).toBe("3ca6b9c98149372cc38ad44bdad401ec84e1287692b76ba512fcda15446627e1");
  });

  it("neither prefix is the choice prompt's, and the router's catalogue version has not moved", () => {
    expect(RELEVANCE_TRIAGE_PREFIX).not.toBe(askChoicePrefix());
    expect(RELEVANCE_TRIAGE_PREFIX).not.toBe(RELEVANCE_PREFIX);
    expect(routerCatalogueVersion()).toBe("cv1-f62e7d931c557043");
  });
});

describe("the triage prefix", () => {
  const examples = [...RELEVANCE_TRIAGE_PREFIX.matchAll(/^Question: (.+)$/gm)].map((m) => m[1].trim().toLowerCase());
  const answers = [...RELEVANCE_TRIAGE_PREFIX.matchAll(/^Answer: (.+)$/gm)].map((m) => m[1].trim());
  const entries = [...RELEVANCE_TRIAGE_PREFIX.matchAll(/^Entry: (.+)$/gm)].map((m) => m[1].trim());

  it("says no to tuning, electronics and gear, strings, what is not about an instrument, and plain how-tos", () => {
    const noBlock = RELEVANCE_TRIAGE_PREFIX.slice(RELEVANCE_TRIAGE_PREFIX.indexOf("Reply no when:"), RELEVANCE_TRIAGE_PREFIX.indexOf("Reply with one word"));
    for (const w of ["tuning", "intonation", "electronics", "crackle", "hum", "volume", "pickup", "cable", "amp", "strings to buy", "not about a guitar or bass at all", "how to play something"]) {
      expect(noBlock, w).toContain(w);
    }
  });

  it("every example is the triage entry's heading, answered with one of the two words, both answers present", () => {
    expect(TRIAGE_TITLE.length).toBeGreaterThan(0);
    expect(examples.length).toBeGreaterThanOrEqual(10);
    expect(entries.length).toBe(examples.length);
    expect(new Set(entries)).toEqual(new Set([ENTRY.title]));
    expect(answers.length).toBe(examples.length);
    for (const a of answers) expect(["yes", "no"]).toContain(a);
    expect(answers.filter((a) => a === "yes").length).toBeGreaterThanOrEqual(4);
    expect(answers.filter((a) => a === "no").length).toBeGreaterThanOrEqual(4);
  });

  it("every example question is taken word for word from a development set en-2 to en-10", () => {
    const dev = new Set(questionsOf(DEV));
    expect(dev.size).toBeGreaterThan(300);
    for (const q of examples) expect(dev.has(q), q).toBe(true);
  });

  it("none is a copy or a near copy of a question in en-11 to en-14", () => {
    const later = questionsOf(LATER);
    expect(later.length).toBe(480);
    for (const q of examples) {
      const near = later.filter((f) => f === q || nearCopy(q, f));
      expect(near, q).toEqual([]);
    }
  });
});
