/**
 * The relevance check's pure half (leg adv9b): the parser, the request, the
 * plan for each mode, the gate, and what the check must never touch (the
 * frozen choice prompt's version) or borrow (an example from a fresh set).
 */
import { beforeEach, describe, expect, it } from "vitest";
import type { CoachAskOutcome } from "../../../ipc";
import { askChoicePrefix } from "../model";
import { routerCatalogueVersion } from "../routerModel";
import {
  __resetRelevanceRecordForTests,
  advicePlan,
  firstSentence,
  noteRelevanceOutcome,
  readRelevance,
  readRelevanceText,
  RELEVANCE_DEADLINE_MS,
  RELEVANCE_GRAMMAR,
  RELEVANCE_MEDIAN_LIMIT_MS,
  RELEVANCE_MEDIAN_MIN_SAMPLES,
  RELEVANCE_PREFIX,
  relevanceContext,
  relevanceMay,
  relevanceMedianMs,
  relevanceOff,
  relevanceRequest,
} from "./relevance";

beforeEach(() => __resetRelevanceRecordForTests());

const FRESH = import.meta.glob<{ questions?: { q: string }[]; none?: string[] }>("./fixtures/en-{7,8,9}.json", { eager: true, import: "default" });

describe("the parser", () => {
  it("only an answered yes or no is a verdict", () => {
    expect(readRelevanceText("yes")).toBe("yes");
    expect(readRelevanceText(" No\n")).toBe("no");
    for (const text of ["", "y", "yes.", "yes, it does", "maybe", "no no", "{\"answer\":\"advice\"}", null, undefined]) {
      expect(readRelevanceText(text as string)).toBe("none");
    }
  });

  it("every status but answered is none", () => {
    const outcomes: CoachAskOutcome[] = [
      { status: "truncated", text: "yes", by: "budget", prefixCached: true, promptMs: 1, totalMs: 2 },
      { status: "deadEnd", why: "x" },
      { status: "cancelled" },
      { status: "timedOut" },
      { status: "noModel" },
    ];
    for (const o of outcomes) expect(readRelevance(o)).toBe("none");
    expect(readRelevance(null)).toBe("none");
    expect(readRelevance({ status: "answered", text: "yes", prefixCached: true, promptMs: 1, totalMs: 2 })).toBe("yes");
  });
});

describe("the request", () => {
  it("its own prefix and grammar, mode choice, no catalogue version, the heading in the context", () => {
    const r = relevanceRequest("  how do I   change chords ", { title: "How to practise chord changes", answer: "Go slowly. Then faster." }, 7);
    expect(r).toEqual({
      generationId: 7,
      mode: "choice",
      prefix: RELEVANCE_PREFIX,
      context: "Entry: How to practise chord changes",
      question: "how do I change chords",
      grammar: RELEVANCE_GRAMMAR,
      deadlineMs: RELEVANCE_DEADLINE_MS,
      catalogueVersion: null,
    });
    expect(r.prefix).not.toBe(askChoicePrefix());
  });

  it("the variant with the answer's first sentence; an entry with no title is read by its first sentence", () => {
    expect(relevanceContext("H", "One thing. Two.", true)).toBe("Entry: H\nIt begins: One thing.");
    expect(relevanceRequest("q", { answer: "First words here. More." }, 1).context).toBe("Entry: First words here.");
    expect(firstSentence("No stop at all")).toBe("No stop at all");
  });

  it("the grammar allows exactly the two words", () => {
    expect(RELEVANCE_GRAMMAR).toBe('root ::= "yes" | "no"');
  });
});

describe("the frozen choice prompt", () => {
  it("routerCatalogueVersion() has not moved", () => {
    expect(routerCatalogueVersion()).toBe("cv1-f62e7d931c557043");
  });
});

describe("the prompt's examples", () => {
  it("none comes from the fresh sets en-7, en-8 or en-9", () => {
    const fresh = new Set<string>();
    for (const file of Object.values(FRESH)) {
      for (const q of file.questions ?? []) fresh.add(q.q.trim().toLowerCase());
      for (const q of file.none ?? []) fresh.add(q.trim().toLowerCase());
    }
    expect(fresh.size).toBeGreaterThan(200);
    const examples = [...RELEVANCE_PREFIX.matchAll(/^Question: (.+)$/gm)].map((m) => m[1].trim().toLowerCase());
    expect(examples.length).toBeGreaterThanOrEqual(8);
    for (const q of examples) expect(fresh.has(q), q).toBe(false);
  });
});

describe("the plan", () => {
  it("off: the card; when-model: the check with a model, the card without; required: the check, or nothing", () => {
    expect(advicePlan("off", true)).toBe("card");
    expect(advicePlan("off", false)).toBe("card");
    expect(advicePlan("when-model", true)).toBe("check");
    expect(advicePlan("when-model", false)).toBe("card");
    expect(advicePlan("required", true)).toBe("check");
    expect(advicePlan("required", false)).toBe("nothing");
  });
});

describe("the run's record (review adv9b M1)", () => {
  const stock = { modelResident: true, backend: "vulkan" as const };

  it("two timeouts at the full deadline in a row: no more checks this run", () => {
    noteRelevanceOutcome("timedOut", null, RELEVANCE_DEADLINE_MS);
    expect(relevanceOff()).toBe(false);
    expect(relevanceMay(stock, "standard", true)).toBe(true);
    noteRelevanceOutcome("timedOut", null, RELEVANCE_DEADLINE_MS);
    expect(relevanceOff()).toBe(true);
    expect(relevanceMay(stock, "standard", true)).toBe(false);
    // Sticky: a fast answer later does not bring it back.
    noteRelevanceOutcome("answered", 40, RELEVANCE_DEADLINE_MS);
    expect(relevanceOff()).toBe(true);
  });

  it("an answer between two timeouts breaks the run; a timeout cut short by the model's turn, Stop or noModel say nothing", () => {
    noteRelevanceOutcome("timedOut", null, RELEVANCE_DEADLINE_MS);
    noteRelevanceOutcome("answered", 50, RELEVANCE_DEADLINE_MS);
    noteRelevanceOutcome("timedOut", null, RELEVANCE_DEADLINE_MS);
    expect(relevanceOff()).toBe(false);
    noteRelevanceOutcome("timedOut", null, 900);
    noteRelevanceOutcome("cancelled", null, RELEVANCE_DEADLINE_MS);
    noteRelevanceOutcome("noModel", null, RELEVANCE_DEADLINE_MS);
    noteRelevanceOutcome("error", null, RELEVANCE_DEADLINE_MS);
    expect(relevanceOff()).toBe(false);
  });

  it(`a median above ${RELEVANCE_MEDIAN_LIMIT_MS} ms once ${RELEVANCE_MEDIAN_MIN_SAMPLES} are measured: no more checks`, () => {
    noteRelevanceOutcome("answered", 1_500, RELEVANCE_DEADLINE_MS);
    noteRelevanceOutcome("answered", 1_400, RELEVANCE_DEADLINE_MS);
    expect(relevanceMedianMs()).toBeNull();
    expect(relevanceOff()).toBe(false);
    noteRelevanceOutcome("answered", 1_300, RELEVANCE_DEADLINE_MS);
    expect(relevanceMedianMs()).toBe(1_400);
    expect(relevanceOff()).toBe(true);
  });

  it("fast checks keep it on", () => {
    for (const ms of [40, 60, 200, 1_100]) noteRelevanceOutcome("answered", ms, RELEVANCE_DEADLINE_MS);
    expect(relevanceMedianMs()).toBe(130);
    expect(relevanceOff()).toBe(false);
  });
});

describe("the gate", () => {
  const stock = { modelResident: true, backend: "vulkan" as const };
  it("a stock model on a GPU backend, a tier, English", () => {
    expect(relevanceMay(stock, "standard", true)).toBe(true);
    expect(relevanceMay({ ...stock, backend: "metal" }, "full", true)).toBe(true);
    expect(relevanceMay({ ...stock, modelRole: "stock" }, "standard", true)).toBe(true);
  });
  it("the router is no model here, whatever its catalogue", () => {
    expect(relevanceMay({ ...stock, modelRole: "router", routerCatalogue: routerCatalogueVersion(), routerCold: false }, "standard", true)).toBe(false);
  });
  it("the worker's measured tip routing says CPU in practice (tipsUseModel false): no", () => {
    expect(relevanceMay({ ...stock, tipsUseModel: false }, "standard", true)).toBe(false);
    expect(relevanceMay({ ...stock, tipsUseModel: true }, "standard", true)).toBe(true);
  });
  it("while something sounds: no until this run has seen the model answer fast", () => {
    expect(relevanceMay(stock, "standard", true, true)).toBe(false);
    expect(relevanceMay({ ...stock, rephraseP50Ms: 3_000 }, "standard", true, true)).toBe(false);
    expect(relevanceMay({ ...stock, rephraseP50Ms: 400 }, "standard", true, true)).toBe(true);
    noteRelevanceOutcome("answered", 60, RELEVANCE_DEADLINE_MS);
    expect(relevanceMay(stock, "standard", true, true)).toBe(true);
  });
  it("nothing resident, a CPU build, no backend, Off, another language: no", () => {
    expect(relevanceMay({ ...stock, modelResident: false }, "standard", true)).toBe(false);
    expect(relevanceMay({ ...stock, backend: "cpu" }, "standard", true)).toBe(false);
    expect(relevanceMay({ ...stock, backend: "none" }, "standard", true)).toBe(false);
    expect(relevanceMay(stock, "off", true)).toBe(false);
    expect(relevanceMay(stock, "standard", false)).toBe(false);
    expect(relevanceMay(null, "standard", true)).toBe(false);
  });
});
