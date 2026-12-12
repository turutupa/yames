/**
 * The authored general advice on a phone (leg adv2): no model there, so the
 * rule chain alone. Off (the switch put back): nothing is loaded and every
 * question answers as without the engine. On as shipped (`ADVICE_CHECK`
 * "required"): no model to say yes, so the honest line. On with "when-model"
 * (the test seam): the entry's card.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { __setAdviceOfferedForTests, adviceLoaded, loadAdvice } from "../../coach/ask/advice/advice";
import { primeAdvice } from "../../coach/ask/advice/lookup";
import { __setAdviceCheckForTests } from "../../coach/ask/advice/relevance";
import { fakeHost, toolCtx } from "../../coach/tools/fakeHost";
import { answerByRules, type TypedEngine } from "./askAnswerers";
import { __resetAskStoreForTests, getAskState, registerAskSender } from "./askStore";
import { __setAskToolsForTests } from "./askTools";
import { answerTyped, setAskNextAnswerer } from "./askTyped";
import { answerAsk } from "./useCoachPanel";

vi.mock("../../platform", async (importOriginal) => ({
  ...(await importOriginal<typeof import("../../platform")>()),
  IS_MOBILE: true,
}));

vi.mock("../../hooks/coachLoader", async (orig) => {
  const real = await orig<typeof import("../../hooks/coachLoader")>();
  return { ...real, getCoachModelSnapshot: () => ({ ...real.getCoachModelSnapshot(), choice: "off", state: "off" }) };
});

const QUESTIONS = [
  "how should I practise chord changes",
  "how do I lock in with the drummer",
  "I get nervous playing in front of people",
  "how do I tune my guitar",
  "what is a rung?",
  "how do I cook pasta",
];

let unregister = () => {};

function engineFor(text: string): TypedEngine | "router" | "plain" {
  let which: TypedEngine | null = null;
  setAskNextAnswerer((t) => {
    which = answerByRules(t, () => "en");
    return which !== null;
  });
  const out = answerTyped(text, "en");
  if (out === "asked") return "plain";
  if (out === "next") return which!;
  return "router";
}

const honestSender = () => registerAskSender((q) => void answerAsk(q, ((k: string) => k) as never, () => "", "en"));
/** A fresh thread between questions (the store's reset drops the sender, so it is registered again). */
function fresh() {
  __resetAskStoreForTests();
  unregister = honestSender();
}

const thread = () => getAskState().turns.map(({ id: _id, ...rest }) => rest);

beforeEach(() => {
  __resetAskStoreForTests();
  unregister = honestSender();
  __setAskToolsForTests(fakeHost({ view: "today", paths: [] }), toolCtx({ screen: "today", locale: "en" }));
});
afterEach(() => {
  __setAdviceOfferedForTests(null);
  __setAdviceCheckForTests(null);
  setAskNextAnswerer(null);
  unregister();
  __setAskToolsForTests(null, null);
  __resetAskStoreForTests();
});

describe("the phone", () => {
  it("off (the switch put back): nothing is loaded; every question answers as without the engine, the honest line where an entry would", async () => {
    __setAdviceOfferedForTests(false);
    __setAdviceCheckForTests("when-model");
    primeAdvice("en");
    const off = QUESTIONS.map((q) => {
      fresh();
      return { engine: engineFor(q), turns: thread() };
    });
    expect(adviceLoaded("en")).toBeNull();
    await loadAdvice("en");
    __setAdviceOfferedForTests(true);
    QUESTIONS.forEach((q, i) => {
      fresh();
      const on = engineFor(q);
      if (on === "advice") expect(off[i].engine, q).toBe("plain");
      else {
        expect(on, q).toBe(off[i].engine);
        expect(thread(), q).toEqual(off[i].turns);
      }
    });
    // The honest line on a phone (leg w3-askoff: the model-off fallback; no Paths here, so its form without a
    // topic), and never a hint at a model.
    expect(off[0].turns).toEqual([
      { kind: "user", text: QUESTIONS[0] },
      { kind: "app", text: "help.ui.reply.offPlain", canDo: true },
    ]);
  });

  it("on, as shipped ('required'): no model on a phone, so where an entry matches, the phone's honest line, no card", async () => {
    await loadAdvice("en");
    expect(engineFor("how should I practise chord changes")).toBe("plain");
    // Leg w3-askoff: the model-off fallback (no Paths here), no card, no hint at a model.
    expect(thread()).toEqual([
      { kind: "user", text: "how should I practise chord changes" },
      { kind: "app", text: "help.ui.reply.offPlain", canDo: true },
    ]);
  });

  it("on, 'when-model' (the seam): a question an entry matches gets the entry's card, labelled general advice, authored", async () => {
    __setAdviceOfferedForTests(true);
    __setAdviceCheckForTests("when-model");
    await loadAdvice("en");
    expect(engineFor("how should I practise chord changes")).toBe("advice");
    const last = getAskState().turns.at(-1);
    expect(last?.kind === "card" && last.card.shape !== null ? last.card.source : null).toEqual({ kind: "general", authored: true });
  });

  it("adv13, on, 'when-model' (the seam): a symptom question whose top entry is prone gets that entry under the instrument caveat; its own how-to gets it bare", async () => {
    __setAdviceOfferedForTests(true);
    __setAdviceCheckForTests("when-model");
    const file = await loadAdvice("en");
    expect(engineFor("my barre chord buzzes")).toBe("advice");
    const last = getAskState().turns.at(-1);
    const card = last?.kind === "card" && last.card.shape !== null ? last.card : null;
    expect(card?.title?.values.text).toBe(file?.entries["chords.barre"].title);
    expect(card?.caveat?.values.text).toBe(file?.caveat);
    expect(card?.source).toEqual({ kind: "general", authored: true });
    fresh();
    expect(engineFor("how hard should i press the strings")).toBe("advice");
    const bare = getAskState().turns.at(-1);
    expect(bare?.kind === "card" && bare.card.shape !== null ? bare.card.caveat : "no card").toBeUndefined();
  });
});
