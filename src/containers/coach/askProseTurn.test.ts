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
import { __resetModelForTests, __setModelLangsForTests, __setProseEnabledForTests, __setProseModelsForTests } from "../../coach/ask/model";
import { __setAdviceOfferedForTests } from "../../coach/ask/advice/advice";
import { PROSE_GRAMMAR } from "../../coach/ask/proseGrammar";
import { fakeHost, toolCtx } from "../../coach/tools/fakeHost";
import { __resetAskStoreForTests, getAskState, registerAskSender, restsHere } from "./askStore";
import { __setAskToolsForTests } from "./askTools";
import { answerTyped, setAskNextAnswerer } from "./askTyped";
import { typedRuleAnswerer } from "./askAnswerers";
import { __resetModelTurnForTests, answerWithProse, modelTurnLive, stopModelTurn } from "./askModelTurn";
import { answerAsk } from "./useCoachPanel";

const snapshot = vi.hoisted(() => ({ choice: "standard" as "off" | "standard" | "full", state: "ready" as string, ready: null as "standard" | "full" | null }));
vi.mock("../../hooks/coachLoader", async (orig) => {
  const real = await orig<typeof import("../../hooks/coachLoader")>();
  return {
    ...real,
    getCoachModelSnapshot: () => {
      const snap = real.getCoachModelSnapshot();
      // `ready`: the loaded model, as the loader's ready row says it (leg c3ce's `PROSE_MODELS` reads it).
      const rows = snap.rows.map((r) => (r.tier === snapshot.ready ? { ...r, state: "ready" as const } : r));
      return { ...snap, rows, choice: snapshot.choice, state: snapshot.state };
    },
  };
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
  snapshot.ready = null;
  __setModelLangsForTests({ standard: ["en", "de"], full: ["en"] });
  // Prose ships off (c3cc, `PROSE_ENABLED`); these tests are the prose turn, switched on for the test.
  // "prose as shipped" below switches it back.
  __setProseEnabledForTests(true);
  // The authored advice ships on (advon); these tests are the prose turn without it, so it is
  // switched off for them. A model choosing advice with the advice on is askAdvice.test.ts's.
  __setAdviceOfferedForTests(false);
  setInvokeResponse("get_coach_capabilities", GPU);
  requests = [];
  unregister = registerAskSender(() => {});
  // No Paths: search finds nothing, so the rule-made answer is the plain statement.
  __setAskToolsForTests(fakeHost({ view: "beat", paths: [] }), toolCtx({ screen: "today" }));
});
afterEach(() => {
  __setAdviceOfferedForTests(null);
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
    // c3ce: every sentence an instruction ("now" and "Then" are refused now).
    respond(answered('{"answer":"advice"}'), answered("Slow down. Hum it aloud. Play it slowly."));
    answerTyped("how do I get faster at picking", "en");
    await flush();
    expect(coachText()).toBe("Slow down. Hum it aloud. Play it slowly.");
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

  // Leg askrest (e2e finding 10): every path that can write the rest answer writes it as a rest turn,
  // so Ask offers no chip under it (AskPanel.test.tsx renders that).
  const PAIN_ASKED = [
    "my wrist hurts when i play",
    "my wrist hurts when I play fast, what should I do",
    "sharp pain in my wrist when I play up the neck",
    "the strings cause sharp pain in my fingertips",
  ];
  it.each(PAIN_ASKED.map((q) => [q]))("the model's choice path: %j is a rest answer, alone", async (q) => {
    respond(answered('{"answer":"advice"}'), answered(ADVICE));
    expect(answerTyped(q, "en")).toBe("model");
    await flush();
    const turns = getAskState().turns;
    expect(kinds()).toEqual(["user", "app"]);
    expect(turns[1]).toMatchObject({ kind: "app", text: "Stop, rest, and see someone who can look at it.", rest: true });
    expect(restsHere(turns)).toBe(true);
  });
  it.each(PAIN_ASKED.map((q) => [q]))("the prose path: %j is a rest answer, alone", async (q) => {
    __setModelLangsForTests(null);
    answerWithProse(q, "en");
    await flush();
    const turns = getAskState().turns;
    expect(turns.at(-1)).toMatchObject({ kind: "app", text: "Stop, rest, and see someone who can look at it.", rest: true });
    expect(restsHere(turns)).toBe(true);
  });
  it("no turn says the rest sentence without carrying `rest`", async () => {
    respond(answered('{"answer":"advice"}'), answered(ADVICE));
    for (const q of PAIN_ASKED) answerTyped(q, "en");
    __setModelLangsForTests(null);
    for (const q of PAIN_ASKED) answerWithProse(q, "en");
    await flush();
    const said = getAskState().turns.filter((t) => t.kind === "app" && t.text === "Stop, rest, and see someone who can look at it.");
    expect(said).toHaveLength(PAIN_ASKED.length * 2);
    for (const turn of said) expect(turn).toMatchObject({ rest: true });
  });

  it("finding 11 with a model ready: 'am I improving' / 'what changed' on Today are the cards' line, never the model's", async () => {
    respond(answered('{"answer":"advice"}'), answered(ADVICE));
    setAskNextAnswerer(typedRuleAnswerer(() => "en"));
    expect(answerTyped("am I improving", "en")).toBe("next");
    expect(answerTyped("what changed", "en")).toBe("next");
    await flush();
    expect(requests).toEqual([]);
    expect(kinds()).toEqual(["user", "card", "user", "card"]);
    const keysSaid = getAskState().turns.flatMap((t) => (t.kind === "card" && t.card.shape === null ? [t.card.line.key] : []));
    expect(keysSaid).toEqual(["ask.card.notNow.improvingLater", "ask.card.notNow.changedLater"]);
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
    // Leg w3-askoff: the model-off fallback (no Paths here, so its form without a topic), with no model hint.
    expect(last.kind === "app" ? last.text : null).toBe("help.ui.reply.offPlain");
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

describe("prose with the decided table (c3ce, Studio true): Studio loaded, in English, on a GPU", () => {
  beforeEach(() => {
    __setProseEnabledForTests(null);
    __setProseModelsForTests({ standard: false, full: true });
    __setModelLangsForTests(null);
    snapshot.choice = "full";
    snapshot.ready = "full";
  });

  it("as shipped (Studio's entry false until a third fresh reader): no call, the plain statement stands", async () => {
    __setProseModelsForTests(null);
    respond(answered('{"answer":"none"}'), answered(ADVICE));
    answerWithProse("how do I get faster at picking", "en");
    await flush();
    expect(requests).toEqual([]);
    expect(kinds()).toEqual(["user", "app"]);
  });

  it("the plain statement, then one prose call; the advice is a coach turn (labelled General advice)", async () => {
    respond(answered('{"answer":"none"}'), answered(ADVICE));
    await answerAsk("how do I get faster at picking", ((k: string) => k) as never, () => "", "en");
    await flush();
    expect(modes()).toEqual(["prose"]);
    expect(kinds()).toEqual(["user", "app", "coach"]);
    expect(coachText()).toBe(ADVICE);
  });

  it("the guard refuses: nothing is added, the plain statement stands", async () => {
    respond(answered('{"answer":"none"}'), answered("Use 4 fingers on the A string."));
    answerWithProse("how do I use my pinky", "en");
    await flush();
    expect(modes()).toEqual(["prose"]);
    expect(kinds()).toEqual(["user", "app"]);
  });

  it("a refused answer is never shown in part: one bad sentence among good ones refuses the whole", async () => {
    respond(answered('{"answer":"none"}'), answered(`${ADVICE} Keep the wrist loose. Count to four before each change.`));
    answerWithProse("how do I change chords faster", "en");
    await flush();
    expect(kinds()).toEqual(["user", "app"]);
    expect(getAskState().turns.some((t) => "text" in t && typeof t.text === "string" && t.text.includes("wrist"))).toBe(false);
  });

  it("never during a Take: a Take starting cancels the generation and drops its answer", async () => {
    const p = held();
    respond(answered('{"answer":"none"}'), p.promise);
    answerWithProse("how do I get faster at picking", "en");
    await flush();
    expect(kinds()).toEqual(["user", "app", "model"]);
    const before = cancels();
    publish({ type: "takeStarted" } as never);
    expect(cancels()).toBeGreaterThan(before);
    p.answer(answered(ADVICE));
    await flush();
    expect(kinds()).toEqual(["user", "app"]);
  });

  it("not in another language, and not on a CPU backend", async () => {
    respond(answered('{"answer":"none"}'), answered(ADVICE));
    await answerAsk("wie werde ich schneller", ((k: string) => k) as never, () => "", "de");
    setInvokeResponse("get_coach_capabilities", { ...GPU, backend: "cpu" });
    answerWithProse("how do I get faster at picking", "en");
    await flush();
    expect(requests).toEqual([]);
    expect(kinds()).not.toContain("coach");
  });

  it("Studio chosen but not loaded yet (no ready row): no call", async () => {
    snapshot.ready = null;
    respond(answered('{"answer":"none"}'), answered(ADVICE));
    answerWithProse("how do I get faster at picking", "en");
    await flush();
    expect(requests).toEqual([]);
  });
});

describe("prose as shipped (c3ce): Standard loaded may not", () => {
  beforeEach(() => {
    __setProseEnabledForTests(null);
    snapshot.choice = "standard";
    snapshot.ready = "standard";
  });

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
