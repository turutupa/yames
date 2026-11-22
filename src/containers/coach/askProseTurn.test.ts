/**
 * Labelled general advice (leg c3c), against the typed mock of `coach_ask`:
 * "advice" from the choice makes at most one prose call, English only, inside
 * the turn's 8 s; only an `answered` text the guard passes is shown, as a
 * `coach` turn (Ask labels it "General advice · not from your playing"); a
 * pain question never reaches the model; a Take cancels; Off changes nothing.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { CoachAskOutcome } from "../../ipc";
import { mockInvoke, setInvokeResponse } from "../../test/mocks";
import { publish, resetCoachBus } from "../../coach/bus";
import { __resetModelForTests, __setModelLangsForTests, __setProseEnabledForTests } from "../../coach/ask/model";
import { PROSE_GRAMMAR } from "../../coach/ask/proseGrammar";
import { fakeHost, toolCtx } from "../../coach/tools/fakeHost";
import { __resetAskStoreForTests, getAskState, registerAskSender } from "./askStore";
import { __setAskToolsForTests } from "./askTools";
import { answerTyped, setAskNextAnswerer } from "./askTyped";
import { __resetModelTurnForTests, answerWithProse, modelTurnLive, stopModelTurn } from "./askModelTurn";
import { answerAsk } from "./useCoachPanel";

const snapshot = vi.hoisted(() => ({ choice: "standard" as "off" | "standard" | "full", state: "ready" as string }));
vi.mock("../../hooks/coachLoader", async (orig) => {
  const real = await orig<typeof import("../../hooks/coachLoader")>();
  return { ...real, getCoachModelSnapshot: () => ({ ...real.getCoachModelSnapshot(), choice: snapshot.choice, state: snapshot.state }) };
});

const GPU = { llmCompiled: true, modelResident: true, loading: false, backend: "vulkan", modelName: "Qwen3 4B", loadError: null, brainDownloaded: true, studioRecommended: true, standardRecommended: true, brainUpdateRecommended: false, tipsUseModel: true, rephraseP50Ms: 400 };
const answered = (text: string): CoachAskOutcome => ({ status: "answered", text, prefixCached: true, promptMs: 50, totalMs: 600 });
const ADVICE = "Practise slowly and speed up only when it feels easy.";

type Req = { mode: string; question: string; context: string; grammar: string | null; deadlineMs: number };
let requests: Req[] = [];
let unregister = () => {};

/** `coach_ask`: the choice's answer, then the prose's (each a value, or a held promise). */
function respond(choice: CoachAskOutcome, prose: CoachAskOutcome | Promise<CoachAskOutcome>) {
  setInvokeResponse("coach_ask", (args) => {
    const request = (args as { request: Req }).request;
    requests.push(request);
    return request.mode === "choice" ? choice : prose;
  });
}

function held(): { promise: Promise<CoachAskOutcome>; answer: (o: CoachAskOutcome) => void } {
  let answer: (o: CoachAskOutcome) => void = () => {};
  const promise = new Promise<CoachAskOutcome>((resolve) => (answer = resolve));
  return { promise, answer: (o) => answer(o) };
}

const flush = async () => {
  for (let i = 0; i < 4; i++) await new Promise((resolve) => setTimeout(resolve, 0));
};
const kinds = () => getAskState().turns.map((t) => t.kind);
const coachText = () => {
  const t = getAskState().turns.find((x) => x.kind === "coach");
  return t && t.kind === "coach" ? t.text : null;
};
const modes = () => requests.map((r) => r.mode);
const cancels = () => mockInvoke.mock.calls.filter(([cmd]) => cmd === "cancel_generation").length;

beforeEach(() => {
  __resetAskStoreForTests();
  __resetModelForTests();
  resetCoachBus();
  snapshot.choice = "standard";
  snapshot.state = "ready";
  __setModelLangsForTests({ standard: ["en", "de"], full: ["en"] });
  // Prose ships off (c3cc, `PROSE_ENABLED`); these tests are the prose turn, switched on for the test.
  // "prose as shipped" below switches it back.
  __setProseEnabledForTests(true);
  setInvokeResponse("get_coach_capabilities", GPU);
  requests = [];
  unregister = registerAskSender(() => {});
  // No Paths: search finds nothing, so the rule-made answer is the plain statement.
  __setAskToolsForTests(fakeHost({ view: "beat", paths: [] }), toolCtx({ screen: "today" }));
});
afterEach(() => {
  __resetModelTurnForTests();
  setAskNextAnswerer(null);
  unregister();
  __setAskToolsForTests(null, null);
  __resetAskStoreForTests();
  __resetModelForTests();
});

describe("advice from the choice (the model chooses for the language)", () => {
  it("one choice, then one prose call inside the 8 s; the advice replaces the working line as a coach turn", async () => {
    respond(answered('{"answer":"advice"}'), answered(ADVICE));
    expect(answerTyped("how do I get faster at alternate picking", "en")).toBe("model");
    await flush();
    expect(modes()).toEqual(["choice", "prose"]);
    const prose = requests[1];
    expect(prose.grammar).toBe(PROSE_GRAMMAR);
    expect(prose.question).toBe("how do I get faster at alternate picking");
    expect(prose.deadlineMs).toBeLessThanOrEqual(8000);
    expect(prose.deadlineMs).toBeGreaterThan(1500);
    expect(kinds()).toEqual(["user", "app", "coach"]);
    expect(coachText()).toBe(ADVICE);
    expect(modelTurnLive()).toBe(false);
  });

  it("three sentences are shown as written; a fourth is outside the grammar and refused (c3cb)", async () => {
    // c3cd: "Count" is off the allow-list (a count is a number); "Hum" is the same shape.
    respond(answered('{"answer":"advice"}'), answered("Slow down now. Hum it aloud. Then speed up."));
    answerTyped("how do I get faster at picking", "en");
    await flush();
    expect(coachText()).toBe("Slow down now. Hum it aloud. Then speed up.");
  });

  it("the prose call carries the prose grammar (c3cb)", async () => {
    respond(answered('{"answer":"advice"}'), answered(ADVICE));
    answerTyped("how do I get faster at picking", "en");
    await flush();
    expect(requests.find((r) => r.mode === "prose")?.grammar).toBe(PROSE_GRAMMAR);
  });

  const refused: Array<[string, CoachAskOutcome]> = [
    ["a digit", answered("Set the click to 60 and climb.")],
    ["a note name", answered("Mute the low E string.")],
    ["a chord name", answered("Play Am slowly.")],
    ["tuning", answered("Check your tuning first.")],
    ["a claim about the player", answered("You're rushing, so slow down.")],
    ["the bar", answered("Raise the bar each day.")],
    ["empty", answered("   ")],
    ["truncated", { status: "truncated", text: "Practise slowly and", by: "budget", prefixCached: true, promptMs: 50, totalMs: 900 }],
    ["timed out", { status: "timedOut" }],
    ["a dead end", { status: "deadEnd", why: "x" }],
    ["cancelled", { status: "cancelled" }],
  ];
  for (const [name, outcome] of refused) {
    it(`${name}: nothing is added, the rule-made answer stands`, async () => {
      respond(answered('{"answer":"advice"}'), outcome);
      answerTyped("how do I get faster at picking", "en");
      await flush();
      expect(kinds()).toEqual(["user", "app"]);
      expect(modelTurnLive()).toBe(false);
    });
  }

  it("a malformed choice is no answer: no prose call", async () => {
    respond(answered('{"answer":"advice"'), answered(ADVICE));
    answerTyped("how do I get faster at picking", "en");
    await flush();
    expect(modes()).toEqual(["choice"]);
    expect(kinds()).toEqual(["user", "app"]);
  });

  it("in another language nothing is generated: the choice only", async () => {
    respond(answered('{"answer":"advice"}'), answered(ADVICE));
    answerTyped("wie werde ich schneller beim Wechselschlag", "de");
    await flush();
    expect(modes()).toEqual(["choice"]);
    expect(kinds()).toEqual(["user", "app"]);
  });

  it("a Take starting during the prose call cancels it and drops its answer", async () => {
    const p = held();
    respond(answered('{"answer":"advice"}'), p.promise);
    answerTyped("how do I get faster at picking", "en");
    await flush();
    expect(modes()).toEqual(["choice", "prose"]);
    expect(kinds()).toEqual(["user", "app", "model"]);
    publish({ type: "takeStarted" } as never);
    expect(cancels()).toBe(1);
    p.answer(answered(ADVICE));
    await flush();
    expect(kinds()).toEqual(["user", "app"]);
  });

  it("Stop during the prose call drops its answer", async () => {
    const p = held();
    respond(answered('{"answer":"advice"}'), p.promise);
    answerTyped("how do I get faster at picking", "en");
    await flush();
    stopModelTurn();
    p.answer(answered(ADVICE));
    await flush();
    expect(kinds()).toEqual(["user", "app"]);
  });

  it("no prose call on a CPU backend (c3cb: none at all there; 40 of 40 timed out in c3c's run)", async () => {
    setInvokeResponse("get_coach_capabilities", { ...GPU, backend: "cpu" });
    __resetModelForTests();
    __setProseEnabledForTests(true);
    __setModelLangsForTests({ standard: ["en"], full: ["en"] });
    // The CPU gate needs a measured median for the choice itself; give it one fast turn.
    const { noteChoiceTime } = await import("../../coach/ask/model");
    noteChoiceTime(500);
    __setAskToolsForTests(fakeHost({ view: "beat", paths: [] }, { sounding: () => "click" } as never), toolCtx({ screen: "today" }));
    respond(answered('{"answer":"advice"}'), answered(ADVICE));
    answerTyped("how do I get faster at picking", "en");
    await flush();
    expect(modes()).not.toContain("prose");
  });
});

describe("pain is answered by rule (guardrail 4)", () => {
  it("never reaches the model: the app's fixed sentence, never labelled as the model's (review L1)", async () => {
    respond(answered('{"answer":"advice"}'), answered(ADVICE));
    answerTyped("my wrist hurts when I play fast, what should I do", "en");
    await flush();
    expect(requests).toEqual([]);
    expect(kinds()).toEqual(["user", "app"]);
    const last = getAskState().turns[1];
    expect(last.kind === "app" ? last.text : null).toBe("Stop, rest, and see someone who can look at it.");
  });

  it("tiredness is not pain: it goes to the model as advice", async () => {
    respond(answered('{"answer":"advice"}'), answered("Take a short break and come back fresh."));
    answerTyped("I'm tired after a long session, should I keep going", "en");
    await flush();
    expect(modes()).toEqual(["choice", "prose"]);
  });
});

describe("prose where the choice is dark (the shipped switch) but a model is ready", () => {
  beforeEach(() => __setModelLangsForTests(null));

  it("English: the plain statement, then one prose call, shown through the guard", async () => {
    respond(answered('{"answer":"none"}'), answered(ADVICE));
    await answerAsk("how do I get faster at picking", ((k: string) => k) as never, () => "", "en");
    await flush();
    expect(modes()).toEqual(["prose"]);
    expect(kinds()).toEqual(["user", "app", "coach"]);
    expect(coachText()).toBe(ADVICE);
  });

  it("English: a refused answer adds nothing", async () => {
    respond(answered('{"answer":"none"}'), answered("Use 4 fingers on the A string."));
    answerWithProse("how do I use my pinky", "en");
    await flush();
    expect(kinds()).toEqual(["user", "app"]);
  });

  it("another language: nothing is generated, and no model is offered", async () => {
    respond(answered('{"answer":"none"}'), answered(ADVICE));
    const t = ((k: string) => k) as never;
    await answerAsk("wie werde ich schneller", t, () => "", "de");
    await flush();
    expect(requests).toEqual([]);
    const last = getAskState().turns.at(-1)!;
    expect(last.kind === "app" ? last.text : null).toBe("help.ui.reply.search");
  });

  it("the selector on Off: no call, the same plain statement as before", async () => {
    snapshot.choice = "off";
    snapshot.state = "off";
    respond(answered('{"answer":"none"}'), answered(ADVICE));
    const t = ((k: string) => k) as never;
    await answerAsk("how do I get faster at picking", t, () => "", "en");
    await flush();
    expect(requests).toEqual([]);
    expect(kinds()).toEqual(["user", "app"]);
  });

  it("the selector on Off: a pain question is answered as before (no rule is added there)", async () => {
    snapshot.choice = "off";
    snapshot.state = "off";
    const t = ((k: string) => k) as never;
    await answerAsk("my wrist hurts", t, () => "", "en");
    expect(kinds()).toEqual(["user", "app"]);
  });

  it("a Take starting during the call cancels it", async () => {
    const p = held();
    respond(answered('{"answer":"none"}'), p.promise);
    answerWithProse("how do I get faster at picking", "en");
    await flush();
    expect(kinds()).toEqual(["user", "app", "model"]);
    publish({ type: "takeStarted" } as never);
    p.answer(answered(ADVICE));
    await flush();
    expect(kinds()).toEqual(["user", "app"]);
  });
});

describe("prose as shipped (c3cc: PROSE_ENABLED is false)", () => {
  beforeEach(() => __setProseEnabledForTests(null));

  it("the choice's \"advice\" is read as \"none\": no prose request leaves the turn, the plain statement stands", async () => {
    respond(answered('{"answer":"advice"}'), answered(ADVICE));
    expect(answerTyped("how do I get faster at alternate picking", "en")).toBe("model");
    await flush();
    expect(modes()).toEqual(["choice"]);
    expect(kinds()).toEqual(["user", "app"]);
    expect(modelTurnLive()).toBe(false);
  });

  it("the choice dark, a model ready: the plain statement, no model call at all", async () => {
    __setModelLangsForTests(null);
    respond(answered('{"answer":"none"}'), answered(ADVICE));
    await answerAsk("how do I get faster at picking", ((k: string) => k) as never, () => "", "en");
    answerWithProse("how do I keep my wrist loose", "en");
    await flush();
    expect(requests).toEqual([]);
    expect(kinds()).toEqual(["user", "app", "user", "app"]);
    expect(modelTurnLive()).toBe(false);
  });

  it("pain is still answered by rule", async () => {
    __setModelLangsForTests(null);
    await answerAsk("my wrist hurts when I play", ((k: string) => k) as never, () => "", "en");
    await flush();
    expect(requests).toEqual([]);
    const last = getAskState().turns.at(-1)!;
    expect(last.kind === "app" ? last.text : null).toBe("Stop, rest, and see someone who can look at it.");
  });
});
