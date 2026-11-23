/**
 * The relevance check's pure half (leg adv9b): the parser, the request, the
 * plan for each mode, the gate, and what the check must never touch (the
 * frozen choice prompt's version) or borrow (an example from a fresh set).
 */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { CoachAskOutcome } from "../../../ipc";
import { __resetWorkerActivityForTests, WORKER_BUSY_WINDOW_MS, workerBusy, workerJob } from "../../workerActivity";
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
  RELEVANCE_OFF_EXPIRY_MS,
  RELEVANCE_PREFIX,
  RELEVANCE_TIERS,
  relevanceContext,
  relevanceMay,
  relevanceMedianMs,
  relevanceOff,
  relevanceRecordEpoch,
  relevanceRequest,
  tierMayCheck,
} from "./relevance";

beforeEach(() => __resetRelevanceRecordForTests());

const FRESH = import.meta.glob<{ questions?: { q: string }[]; none?: string[] }>("./fixtures/en-{7,8,9,10}.json", { eager: true, import: "default" });
/** en-12 (adv11's fresh set): measured, then found to hold near copies of the same three examples (reported, nothing changed). */
const EN12 = import.meta.glob<{ questions?: { q: string }[]; none?: string[] }>("./fixtures/en-12.json", { eager: true, import: "default" });
/** en-11 (adv10's fresh set, written after the prompt): three examples turned out near copies of its questions. */
const EN11 = import.meta.glob<{ questions?: { q: string }[]; none?: string[] }>("./fixtures/en-11.json", { eager: true, import: "default" });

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

/**
 * A near copy (review adv9b L1): two questions that share a run of three words
 * with at least two content words in it ("g to c", "the 5th fret") and half of
 * the shorter one's content words; or three content words that are three
 * quarters of the shorter one's.
 */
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

describe("the prompt's examples", () => {
  const fresh: string[] = [];
  for (const file of Object.values(FRESH)) {
    for (const q of file.questions ?? []) fresh.push(q.q.trim().toLowerCase());
    for (const q of file.none ?? []) fresh.push(q.trim().toLowerCase());
  }
  const examples = [...RELEVANCE_PREFIX.matchAll(/^Question: (.+)$/gm)].map((m) => m[1].trim().toLowerCase());

  it("the near-copy rule catches the cousins review adv9b named, and not a question on the same subject", () => {
    expect(nearCopy("switching from g to c is so slow for me", "g to c always late")).toBe(true);
    expect(nearCopy("why does my guitar buzz on the 5th fret when i play slowly", "buzz only at the 5th fret on every string")).toBe(true);
    expect(nearCopy("do you need natural talent to play guitar", "do you need talent to play guitar")).toBe(true);
    expect(nearCopy("where do i begin with a whole new song", "where do i begin with fingerpicking")).toBe(false);
    expect(nearCopy("best way to grow tomatoes", "best way to warm up before a run")).toBe(false);
  });

  it("en-11 (a development set since adv11): exactly the three known examples are near copies of its questions", () => {
    // adv11 replaced them and took the replacements out again (Standard lost three more right answers over
    // the development sets, past the relay's limit of two): the prefix stays as measured. Known, not hidden.
    const eleven: string[] = [];
    for (const file of Object.values(EN11)) {
      for (const q of file.questions ?? []) eleven.push(q.q.trim().toLowerCase());
      for (const q of file.none ?? []) eleven.push(q.trim().toLowerCase());
    }
    expect(eleven.length).toBe(120);
    const near = examples.filter((q) => eleven.some((f) => f === q || nearCopy(q, f)));
    expect(near.sort()).toEqual(
      [
        "there is a rattle on the bass when i play open a",
        "the open strings sound fine but the 12th fret notes are off",
        "crackling noise when i turn the volume knob",
      ].sort(),
    );
  });

  it("en-12 (adv11's fresh set, measured once): the same three examples are near copies of four of its questions, no others", () => {
    const twelve: string[] = [];
    for (const file of Object.values(EN12)) {
      for (const q of file.questions ?? []) twelve.push(q.q.trim().toLowerCase());
      for (const q of file.none ?? []) twelve.push(q.trim().toLowerCase());
    }
    expect(twelve.length).toBe(120);
    const near = examples.filter((q) => twelve.some((f) => f === q || nearCopy(q, f)));
    expect(near.sort()).toEqual(
      [
        "there is a rattle on the bass when i play open a",
        "the open strings sound fine but the 12th fret notes are off",
        "crackling noise when i turn the volume knob",
      ].sort(),
    );
  });

  it("none is a copy or a near copy of a question in the fresh sets en-7 to en-10", () => {
    expect(fresh.length).toBeGreaterThan(200);
    expect(examples.length).toBeGreaterThanOrEqual(8);
    for (const q of examples) {
      const near = fresh.filter((f) => f === q || nearCopy(q, f));
      expect(near, q).toEqual([]);
    }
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
    for (const ms of [50, 60, 40]) noteRelevanceOutcome("answered", ms, RELEVANCE_DEADLINE_MS);
    noteRelevanceOutcome("timedOut", null, RELEVANCE_DEADLINE_MS);
    // Leg adv10: the timeouts are not times; the median is the three answers'.
    expect(relevanceMedianMs()).toBe(50);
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

describe("the run's record does not read a busy worker as a slow one (leg adv10, review adv9c finding 1 and section D)", () => {
  const stock = { modelResident: true, backend: "vulkan" as const };
  afterEach(() => {
    vi.useRealTimers();
    __resetWorkerActivityForTests();
  });

  it("timeout, fast answer, timeout: only answered times feed the median, so the check stays on", () => {
    noteRelevanceOutcome("timedOut", null, RELEVANCE_DEADLINE_MS);
    noteRelevanceOutcome("answered", 40, RELEVANCE_DEADLINE_MS);
    noteRelevanceOutcome("timedOut", null, RELEVANCE_DEADLINE_MS);
    expect(relevanceMedianMs()).toBeNull();
    expect(relevanceOff()).toBe(false);
    expect(relevanceMay(stock, "standard", true)).toBe(true);
  });

  it("the other side: two timeouts in a row on an idle worker still turn it off", () => {
    noteRelevanceOutcome("timedOut", null, RELEVANCE_DEADLINE_MS, false);
    noteRelevanceOutcome("timedOut", null, RELEVANCE_DEADLINE_MS, false);
    expect(relevanceOff()).toBe(true);
  });

  it("two timeouts while the worker was busy (a report after a Take): not counted, the check stays on", () => {
    noteRelevanceOutcome("timedOut", null, RELEVANCE_DEADLINE_MS, true);
    noteRelevanceOutcome("timedOut", null, RELEVANCE_DEADLINE_MS, true);
    expect(relevanceOff()).toBe(false);
    expect(relevanceMay(stock, "standard", true)).toBe(true);
  });

  it("a busy timeout neither counts nor breaks the run: idle, busy, idle is two in a row", () => {
    noteRelevanceOutcome("timedOut", null, RELEVANCE_DEADLINE_MS, false);
    noteRelevanceOutcome("timedOut", null, RELEVANCE_DEADLINE_MS, true);
    expect(relevanceOff()).toBe(false);
    noteRelevanceOutcome("timedOut", null, RELEVANCE_DEADLINE_MS, false);
    expect(relevanceOff()).toBe(true);
  });

  it("three slow answers under the deadline (1.2, 1.3, 1.5 s) still turn it off from the fourth on", () => {
    for (const ms of [1_200, 1_300, 1_500]) noteRelevanceOutcome("answered", ms, RELEVANCE_DEADLINE_MS);
    expect(relevanceOff()).toBe(true);
    expect(relevanceMay(stock, "standard", true)).toBe(false);
  });

  it("leg advw: three answers behind a generation (Studio behind a Chat, 1.08 s each): not in the median, the check stays on", () => {
    for (const ms of [1_070, 1_080, 1_090]) noteRelevanceOutcome("answered", ms, RELEVANCE_DEADLINE_MS, true);
    expect(relevanceMedianMs()).toBeNull();
    expect(relevanceOff()).toBe(false);
    expect(relevanceMay(stock, "standard", true)).toBe(true);
  });

  it("leg advw, the other side: the same three answers on an idle worker still turn it off", () => {
    for (const ms of [1_070, 1_080, 1_090]) noteRelevanceOutcome("answered", ms, RELEVANCE_DEADLINE_MS, false);
    expect(relevanceMedianMs()).toBe(1_080);
    expect(relevanceOff()).toBe(true);
  });

  it("leg advw: a busy answer still breaks a run of timeouts (the model did answer)", () => {
    noteRelevanceOutcome("timedOut", null, RELEVANCE_DEADLINE_MS, false);
    noteRelevanceOutcome("answered", 1_080, RELEVANCE_DEADLINE_MS, true);
    noteRelevanceOutcome("timedOut", null, RELEVANCE_DEADLINE_MS, false);
    expect(relevanceOff()).toBe(false);
    expect(relevanceMedianMs()).toBeNull();
  });

  it("leg advw: busy and idle answers mixed: only the idle ones are the median", () => {
    noteRelevanceOutcome("answered", 1_500, RELEVANCE_DEADLINE_MS, true);
    noteRelevanceOutcome("answered", 1_500, RELEVANCE_DEADLINE_MS, true);
    for (const ms of [60, 70, 80]) noteRelevanceOutcome("answered", ms, RELEVANCE_DEADLINE_MS, false);
    expect(relevanceMedianMs()).toBe(70);
    expect(relevanceOff()).toBe(false);
  });

  it("a load or an unload (a swap, Off) starts the record again; a report or a tip does not", async () => {
    noteRelevanceOutcome("timedOut", null, RELEVANCE_DEADLINE_MS);
    noteRelevanceOutcome("timedOut", null, RELEVANCE_DEADLINE_MS);
    expect(relevanceOff()).toBe(true);
    await workerJob("report", Promise.resolve("a report"));
    await workerJob("tip", Promise.resolve("a tip"));
    expect(relevanceOff()).toBe(true);
    await workerJob("load", Promise.resolve(true));
    expect(relevanceOff()).toBe(false);
    expect(relevanceMay(stock, "full", true)).toBe(true);
    noteRelevanceOutcome("timedOut", null, RELEVANCE_DEADLINE_MS);
    noteRelevanceOutcome("timedOut", null, RELEVANCE_DEADLINE_MS);
    expect(relevanceOff()).toBe(true);
    await workerJob("unload", Promise.resolve());
    expect(relevanceOff()).toBe(false);
    // A new record: one timeout is not two.
    noteRelevanceOutcome("timedOut", null, RELEVANCE_DEADLINE_MS);
    expect(relevanceOff()).toBe(false);
  });

  it("a check sent before a load and landing after it says nothing about the new model (review adv10 finding 4)", async () => {
    noteRelevanceOutcome("timedOut", null, RELEVANCE_DEADLINE_MS);
    const sentUnder = relevanceRecordEpoch();
    await workerJob("load", Promise.resolve(true));
    noteRelevanceOutcome("timedOut", null, RELEVANCE_DEADLINE_MS, false, sentUnder);
    noteRelevanceOutcome("answered", 1_900, RELEVANCE_DEADLINE_MS, false, sentUnder);
    expect(relevanceMedianMs()).toBeNull();
    // The new model's own first timeout is one, not two.
    noteRelevanceOutcome("timedOut", null, RELEVANCE_DEADLINE_MS, false, relevanceRecordEpoch());
    expect(relevanceOff()).toBe(false);
    noteRelevanceOutcome("timedOut", null, RELEVANCE_DEADLINE_MS, false, relevanceRecordEpoch());
    expect(relevanceOff()).toBe(true);
  });

  it(`"off" expires after ${RELEVANCE_OFF_EXPIRY_MS / 60_000} minutes: the next question is checked again`, () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date("2026-11-22T12:00:00Z"));
    noteRelevanceOutcome("timedOut", null, RELEVANCE_DEADLINE_MS);
    noteRelevanceOutcome("timedOut", null, RELEVANCE_DEADLINE_MS);
    expect(relevanceOff()).toBe(true);
    vi.setSystemTime(Date.now() + RELEVANCE_OFF_EXPIRY_MS - 1_000);
    expect(relevanceOff()).toBe(true);
    expect(relevanceMay(stock, "standard", true)).toBe(false);
    vi.setSystemTime(Date.now() + 1_000);
    expect(relevanceOff()).toBe(false);
    expect(relevanceMay(stock, "standard", true)).toBe(true);
    // A new record: one more timeout alone does not turn it off again.
    noteRelevanceOutcome("timedOut", null, RELEVANCE_DEADLINE_MS);
    expect(relevanceOff()).toBe(false);
  });
});

describe("what the worker is busy with (leg adv10, workerActivity)", () => {
  afterEach(() => {
    vi.useRealTimers();
    __resetWorkerActivityForTests();
  });

  it("in flight, and for the window after it settled; a rejection is passed through unchanged", async () => {
    vi.useFakeTimers();
    __resetWorkerActivityForTests();
    expect(workerBusy()).toBe(false);
    let finish: (v: string) => void = () => {};
    const report = workerJob("report", new Promise<string>((resolve) => (finish = resolve)));
    vi.setSystemTime(Date.now() + 60_000);
    expect(workerBusy()).toBe(true);
    finish("done");
    await expect(report).resolves.toBe("done");
    expect(workerBusy()).toBe(true);
    vi.setSystemTime(Date.now() + WORKER_BUSY_WINDOW_MS - 1);
    expect(workerBusy()).toBe(true);
    vi.setSystemTime(Date.now() + 1);
    expect(workerBusy()).toBe(false);
    const failed = workerJob("tip", Promise.reject(new Error("coach_generate_timeout")));
    await expect(failed).rejects.toThrow("coach_generate_timeout");
    expect(workerBusy()).toBe(true);
  });
});

describe("which tiers may check (leg adv10)", () => {
  const stock = { modelResident: true, backend: "vulkan" as const };
  it("both stock tiers, as one constant; Off never", () => {
    expect([...RELEVANCE_TIERS]).toEqual(["standard", "full"]);
    expect(tierMayCheck("standard")).toBe(true);
    expect(tierMayCheck("full")).toBe(true);
    expect(tierMayCheck("off")).toBe(false);
    expect(relevanceMay(stock, "standard", true)).toBe(true);
    expect(relevanceMay(stock, "full", true)).toBe(true);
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
  it("leg cpuchk: a GPU build whose model's layers went to the CPU, all or some: no, before the record and whatever it measured", () => {
    expect(relevanceMay({ ...stock, modelDevice: "cpu" }, "standard", true)).toBe(false);
    expect(relevanceMay({ ...stock, modelDevice: "mixed" }, "full", true)).toBe(false);
    expect(relevanceMay({ ...stock, backend: "metal", modelDevice: "cpu" }, "standard", true)).toBe(false);
    // A fast answer seen this run and a fast tip median do not lift it.
    noteRelevanceOutcome("answered", 60, RELEVANCE_DEADLINE_MS);
    expect(relevanceMay({ ...stock, modelDevice: "cpu", tipsUseModel: true, rephraseP50Ms: 400 }, "standard", true)).toBe(false);
    // Every layer on the GPU, or an older Rust side that does not say: as before.
    expect(relevanceMay({ ...stock, modelDevice: "gpu" }, "standard", true)).toBe(true);
    expect(relevanceMay({ ...stock, modelDevice: null }, "standard", true)).toBe(true);
    expect(relevanceMay(stock, "standard", true)).toBe(true);
  });
});
