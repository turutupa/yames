/**
 * The authored general advice in Ask (leg adv2; design `plans/coach/progress/adv1.md`
 * sections 3 to 5), on a computer. The phone's path is `askAdvice.phone.test.ts`.
 *
 * - **Off (as shipped) changes nothing**: no entry text is loaded, the rule
 *   chain answers every question as it does without the engine (the engine an
 *   entry would have answered with falls through to the honest line), and a
 *   model's choice of "advice" goes where it went before (the prose step).
 * - **On (the test seam only)**: model Off, a typed question nothing earlier
 *   answers and an entry matches gets the entry's card, labelled general
 *   advice, its source `authored`; a model's choice of "advice" gets the same
 *   lookup on the player's words, no prose call, the model's words never
 *   shown; no match leaves the honest line. A language not calibrated behaves
 *   as off.
 */
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import type { CoachAskOutcome } from "../../ipc";
import { setInvokeResponse } from "../../test/mocks";
import { publish, resetCoachBus } from "../../coach/bus";
import { __resetModelForTests, __setModelLangsForTests, __setProseEnabledForTests } from "../../coach/ask/model";
import { __setAdviceOfferedForTests, adviceLoaded, loadAdvice } from "../../coach/ask/advice/advice";
import { primeAdvice } from "../../coach/ask/advice/lookup";
import { __setAdviceCheckForTests } from "../../coach/ask/advice/relevance";
import type { FactCard } from "../../coach/ask/cards";
import { fakeHost, toolCtx } from "../../coach/tools/fakeHost";
import type { PathDoc } from "../../paths/format";
import { loadAllPacks } from "../../session/packs";
import { answerByRules, findAdvice, type TypedEngine } from "./askAnswerers";
import { sourceAnswer } from "./askSources";
import { __resetAskStoreForTests, getAskState, registerAskSender, type AskTurn } from "./askStore";
import { __setAskToolsForTests } from "./askTools";
import { answerTyped, setAskNextAnswerer } from "./askTyped";
import { __resetModelTurnForTests, modelTurnLive } from "./askModelTurn";
import { answerAsk } from "./useCoachPanel";

const snapshot = vi.hoisted(() => ({ choice: "off" as "off" | "standard" | "full", state: "off" as string }));
vi.mock("../../hooks/coachLoader", async (orig) => {
  const real = await orig<typeof import("../../hooks/coachLoader")>();
  return {
    ...real,
    getCoachModelSnapshot: () => ({ ...real.getCoachModelSnapshot(), choice: snapshot.choice, state: snapshot.state }),
  };
});

const GPU = { llmCompiled: true, modelResident: true, loading: false, backend: "vulkan", modelName: "Qwen3 4B", loadError: null, brainDownloaded: true, studioRecommended: true, standardRecommended: true, brainUpdateRecommended: false, tipsUseModel: true, rephraseP50Ms: 400 };
const answered = (text: string): CoachAskOutcome => ({ status: "answered", text, prefixCached: true, promptMs: 50, totalMs: 600 });
const MODEL_WORDS = "Practise slowly and speed up only when it feels easy.";

/** Questions an entry matches (the switch on), and ones it must not: tuning, pain, the app's own, theory, unrelated. */
const QUESTIONS = [
  "how should I practise chord changes",
  "how do I play barre chords",
  "how do I lock in with the drummer",
  "I get nervous playing in front of people",
  "how do I count triplets",
  "what is alternate picking",
  "how do I palm mute",
  "how do I tune my guitar",
  "my wrist hurts when I play",
  "what is a rung?",
  "open paths",
  "show me the A minor pentatonic scale",
  "what is my clean tempo",
  "what time is it",
  "how do I cook pasta",
];

let en: PathDoc[] = [];
let requests: Array<{ mode: string; question: string }> = [];
let unregister = () => {};

beforeAll(async () => {
  en = await loadAllPacks("en");
}, 120_000);

const flush = async () => {
  for (let i = 0; i < 4; i++) await new Promise((resolve) => setTimeout(resolve, 0));
};
const kinds = () => getAskState().turns.map((t) => t.kind);
const modes = () => requests.map((r) => r.mode);
const cards = (turns: readonly AskTurn[]): FactCard[] => turns.flatMap((t) => (t.kind === "card" && t.card.shape !== null ? [t.card as FactCard] : []));
/** The thread without its ids (they count up across runs). */
const thread = () => getAskState().turns.map(({ id: _id, ...rest }) => rest);

function respond(choice: CoachAskOutcome, prose: CoachAskOutcome) {
  setInvokeResponse("coach_ask", (args) => {
    const request = (args as { request: { mode: string; question: string } }).request;
    requests.push(request);
    return request.mode === "choice" ? choice : prose;
  });
}

/** The honest line, as the app's sender writes it (keys stand for the words). */
const honestSender = () => registerAskSender((q) => void answerAsk(q, ((k: string) => k) as never, () => "", "en"));
/** A fresh thread between questions (the store's reset drops the sender, so it is registered again). */
function fresh() {
  __resetAskStoreForTests();
  unregister = honestSender();
}

/** No Paths: search finds nothing, so a model's turn opens on the plain statement. */
const noPaths = (locale = "en") => __setAskToolsForTests(fakeHost({ view: "today", paths: [] }), toolCtx({ screen: "today", locale }));

/** Ask's whole send path as the panel plugs it, model Off: which engine answered, the router, or the honest line. */
function engineFor(text: string, lng = "en"): TypedEngine | "router" | "plain" {
  let which: TypedEngine | null = null;
  setAskNextAnswerer((t) => {
    which = answerByRules(t, () => lng);
    return which !== null;
  });
  const out = answerTyped(text, lng);
  if (out === "asked") return "plain";
  if (out === "next") return which!;
  return "router";
}

beforeEach(() => {
  __resetAskStoreForTests();
  __resetModelForTests();
  resetCoachBus();
  snapshot.choice = "off";
  snapshot.state = "off";
  setInvokeResponse("get_coach_capabilities", GPU);
  requests = [];
  unregister = honestSender();
  __setAskToolsForTests(fakeHost({ view: "today", paths: en }), toolCtx({ screen: "today", locale: "en" }));
});
afterEach(() => {
  __setAdviceOfferedForTests(null);
  __setAdviceCheckForTests(null);
  __resetModelTurnForTests();
  setAskNextAnswerer(null);
  unregister();
  __setAskToolsForTests(null, null);
  __resetAskStoreForTests();
  __resetModelForTests();
  __setModelLangsForTests(null);
});

describe("off (the switch put back: ADVICE_OFFERED false, ADVICE_CHECK 'when-model'): nothing changes", () => {
  beforeEach(() => {
    __setAdviceOfferedForTests(false);
    __setAdviceCheckForTests("when-model");
  });

  // First in the file, so nothing has loaded the words before it (a fresh module per file).
  it("no entry text is loaded by any Ask path: model Off, a model choosing advice, the panel's priming", async () => {
    primeAdvice("en");
    for (const q of QUESTIONS) engineFor(q);
    snapshot.choice = "standard";
    snapshot.state = "ready";
    __setModelLangsForTests({ standard: ["en"], full: ["en"] });
    respond(answered('{"answer":"advice"}'), answered(MODEL_WORDS));
    for (const q of QUESTIONS.slice(0, 3)) {
      answerTyped(q, "en");
      await flush();
    }
    expect(adviceLoaded("en")).toBeNull();
    expect(cards(getAskState().turns).filter((c) => c.source.kind === "general")).toEqual([]);
  });

  // Second in the file on purpose (review R4): the switch on before anything has loaded the words.
  it("on before the words are loaded: the honest line, no throw; once loaded, the entry", async () => {
    expect(adviceLoaded("en")).toBeNull();
    __setAdviceOfferedForTests(true);
    noPaths();
    let engine: ReturnType<typeof engineFor> | null = null;
    expect(() => (engine = engineFor("how should I practise chord changes"))).not.toThrow();
    expect(engine).toBe("plain");
    expect(kinds()).toEqual(["user", "app"]);
    expect(cards(getAskState().turns).filter((c) => c.source.kind === "general")).toEqual([]);
    await loadAdvice("en");
    fresh();
    expect(engineFor("how should I practise chord changes")).toBe("advice");
    expect(cards(getAskState().turns).at(-1)!.source).toEqual({ kind: "general", authored: true });
  });

  it("model Off: every question answers as without the engine; where an entry would answer, the honest line", async () => {
    await loadAdvice("en"); // even with the words in memory
    // No model is asked anything, with the switch on or off (leg w3-askoff made this explicit).
    respond({} as never, {} as never);
    const on: Array<{ engine: string; turns: unknown }> = [];
    __setAdviceOfferedForTests(true);
    for (const q of QUESTIONS) {
      fresh();
      on.push({ engine: engineFor(q), turns: thread() });
    }
    __setAdviceOfferedForTests(false);
    const answeredByAdvice = on.filter((x) => x.engine === "advice").length;
    // With the real Paths loaded, search answers some of them first (the order: Paths before advice).
    expect(answeredByAdvice, "the list holds questions an entry answers").toBeGreaterThanOrEqual(3);
    QUESTIONS.forEach((q, i) => {
      fresh();
      const engine = engineFor(q);
      if (on[i].engine === "advice") {
        expect(engine, q).toBe("plain");
        // Leg w3-askoff: with the model Off the plain statement is the model-off answer (a help entry, a pointer
        // to a Path or Step, or the fallback line), never the advice card and never a model's turn.
        expect(kinds()[0], q).toBe("user");
        expect(kinds().length, q).toBe(2);
        const last = getAskState().turns[1];
        if (last.kind === "app") expect(last.text, q).toMatch(/^help\.ui\.reply\./);
        else if (last.kind === "card") expect(last.card.shape === null ? null : last.card.source, q).toEqual({ kind: "app" });
        else expect(last.kind, q).toBe("pointer");
      } else {
        expect(engine, q).toBe(on[i].engine);
        // A command's receipt depends on where the first run left the fake host ("open paths" twice); the rest is equal.
        if (engine !== "router") expect(thread(), q).toEqual(on[i].turns);
      }
    });
    await flush();
    expect(requests, "no model call").toEqual([]);
  });

  it("a model choosing advice: the prose step as before (one prose call where prose is on), no card", async () => {
    await loadAdvice("en");
    noPaths();
    snapshot.choice = "standard";
    snapshot.state = "ready";
    __setModelLangsForTests({ standard: ["en"], full: ["en"] });
    __setProseEnabledForTests(true);
    respond(answered('{"answer":"advice"}'), answered(MODEL_WORDS));
    answerTyped("how should I practise chord changes", "en");
    await flush();
    expect(modes()).toEqual(["choice", "prose"]);
    expect(kinds()).toEqual(["user", "app", "coach"]);
  });

  it("a model choosing advice with prose as shipped: the working line goes, the plain statement stands", async () => {
    await loadAdvice("en");
    noPaths();
    snapshot.choice = "standard";
    snapshot.state = "ready";
    __setModelLangsForTests({ standard: ["en"], full: ["en"] });
    respond(answered('{"answer":"advice"}'), answered(MODEL_WORDS));
    answerTyped("how should I practise chord changes", "en");
    await flush();
    expect(modes()).toEqual(["choice"]);
    expect(kinds()).toEqual(["user", "app"]);
  });
});

describe("on, model Off", () => {
  beforeEach(async () => {
    __setAdviceOfferedForTests(true);
    await loadAdvice("en");
  });

  it("as shipped (ADVICE_CHECK 'required'): no model to say yes, so where an entry matches, the honest line, no card", () => {
    __setAdviceOfferedForTests(null);
    noPaths();
    expect(engineFor("how should I practise chord changes")).toBe("plain");
    expect(kinds()).toEqual(["user", "app"]);
    expect(cards(getAskState().turns).filter((c) => c.source.kind === "general")).toEqual([]);
  });
});

describe("on, ADVICE_CHECK 'when-model' (the seam), model Off", () => {
  beforeEach(async () => {
    __setAdviceOfferedForTests(true);
    __setAdviceCheckForTests("when-model");
    await loadAdvice("en");
  });

  it("a question nothing earlier answers and an entry matches: the entry's card, labelled general advice, authored", () => {
    expect(engineFor("how should I practise chord changes")).toBe("advice");
    const card = cards(getAskState().turns).at(-1)!;
    expect(card.shape).toBe("help");
    expect(card.source).toEqual({ kind: "general", authored: true });
    expect(card.lines.map((l) => l.key)).toEqual(["ask.card.advice"]);
    expect(String(card.lines[0].values?.text)).toMatch(/\S/);
    // adv8: the entry's title, the question it answers, is the card's heading.
    expect(card.title?.key).toBe("ask.card.advice");
    expect(String(card.title?.values?.text)).toBe(adviceLoaded("en")!.entries["chords.changes"].title);
    expect(kinds()).toEqual(["user", "card"]);
  });

  it("the earlier engines still come first: tuning, help, the router", () => {
    expect(engineFor("how do I tune my guitar")).toBe("tuning");
    expect(engineFor("what is a rung?")).toBe("help");
    expect(engineFor("open paths")).toBe("router");
  });

  it("no match, pain, theory, the player's numbers: the honest line", () => {
    for (const q of ["how do I cook pasta", "my wrist hurts when I play", "show me the A minor pentatonic scale", "what time is it"]) {
      fresh();
      const engine = engineFor(q);
      expect(engine === "advice", q).toBe(false);
      expect(cards(getAskState().turns).filter((c) => c.source.kind === "general"), q).toEqual([]);
    }
  });

  it("another language behaves as off", () => {
    noPaths("de");
    expect(engineFor("how should I practise chord changes", "de")).toBe("plain");
  });

  it("a press on its label says we wrote it, never the model", () => {
    const world = { ctx: null, paths: [], sessionActive: false, finding: () => null };
    const authored = sourceAnswer({ kind: "general", authored: true }, world);
    const model = sourceAnswer({ kind: "general" }, world);
    expect(authored.kind === "turn" && authored.body.shape === null ? authored.body.line.key : null).toBe("ask.source.authored");
    expect(model.kind === "turn" && model.body.shape === null ? model.body.line.key : null).toBe("ask.source.general");
  });
});

describe("on (the test seam), a model choosing advice", () => {
  beforeEach(async () => {
    __setAdviceOfferedForTests(true);
    // Leg adv9b: these hold the choice's own path with the relevance check off; the check is askAdviceCheck.test.ts's.
    __setAdviceCheckForTests("off");
    await loadAdvice("en");
    snapshot.choice = "standard";
    snapshot.state = "ready";
    __setModelLangsForTests({ standard: ["en", "de"], full: ["en"] });
    __setProseEnabledForTests(true);
    noPaths();
  });

  it("the same lookup on the player's words: the entry's card replaces the working line; no prose call", async () => {
    respond(answered('{"answer":"advice"}'), answered(MODEL_WORDS));
    expect(answerTyped("how should I practise chord changes", "en")).toBe("model");
    await flush();
    expect(modes()).toEqual(["choice"]);
    expect(kinds()).toEqual(["user", "app", "card"]);
    expect(cards(getAskState().turns).at(-1)?.source).toEqual({ kind: "general", authored: true });
    expect(JSON.stringify(getAskState().turns)).not.toContain(MODEL_WORDS);
    expect(modelTurnLive()).toBe(false);
  });

  it("no entry matches: the working line goes and the plain statement stands", async () => {
    respond(answered('{"answer":"advice"}'), answered(MODEL_WORDS));
    answerTyped("how do I cook pasta", "en");
    await flush();
    expect(modes()).toEqual(["choice"]);
    expect(kinds()).toEqual(["user", "app"]);
  });

  it("a tuning question the model calls advice gets no entry", async () => {
    respond(answered('{"answer":"advice"}'), answered(MODEL_WORDS));
    // The rule chain is not plugged here: the model's turn alone, so only the lookup's own check stops it.
    answerTyped("is my guitar in tune for practising chord changes", "en");
    await flush();
    expect(cards(getAskState().turns).filter((c) => c.source.kind === "general")).toEqual([]);
  });

  it("a Take starting before the choice returns drops it: nothing is shown", async () => {
    let answer: (o: CoachAskOutcome) => void = () => {};
    setInvokeResponse("coach_ask", (args) => {
      requests.push((args as { request: { mode: string; question: string } }).request);
      return new Promise<CoachAskOutcome>((resolve) => (answer = resolve));
    });
    answerTyped("how should I practise chord changes", "en");
    await flush();
    publish({ type: "takeStarted" } as never);
    answer(answered('{"answer":"advice"}'));
    await flush();
    expect(kinds()).toEqual(["user", "app"]);
  });

  it("a second send while the first's advice choice is pending supersedes it: only the second's entry is shown, once", async () => {
    const pending: Array<(o: CoachAskOutcome) => void> = [];
    setInvokeResponse("coach_ask", (args) => {
      requests.push((args as { request: { mode: string; question: string } }).request);
      return new Promise<CoachAskOutcome>((resolve) => pending.push(resolve));
    });
    answerTyped("how should I practise chord changes", "en");
    await flush();
    answerTyped("how do I count triplets", "en");
    await flush();
    expect(modes()).toEqual(["choice", "choice"]);
    // The first choice comes back after the second send: dropped, nothing of it shown.
    pending[0](answered('{"answer":"advice"}'));
    await flush();
    expect(cards(getAskState().turns).filter((c) => c.source.kind === "general")).toEqual([]);
    expect(modelTurnLive()).toBe(true);
    pending[1](answered('{"answer":"advice"}'));
    await flush();
    const general = cards(getAskState().turns).filter((c) => c.source.kind === "general");
    expect(general).toHaveLength(1);
    expect(general[0]).toEqual(findAdvice("how do I count triplets", "en"));
    expect(general[0]).not.toEqual(findAdvice("how should I practise chord changes", "en"));
    expect(modes()).toEqual(["choice", "choice"]);
    expect(kinds().filter((k) => k === "model")).toEqual([]);
    expect(kinds().at(-1)).toBe("card");
    expect(modelTurnLive()).toBe(false);
  });

  it("a language not calibrated: as off (the prose step's rules: no prose outside English)", async () => {
    noPaths("de");
    respond(answered('{"answer":"advice"}'), answered(MODEL_WORDS));
    answerTyped("wie übe ich Akkordwechsel", "de");
    await flush();
    expect(modes()).toEqual(["choice"]);
    expect(kinds()).toEqual(["user", "app"]);
  });
});
