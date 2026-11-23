/**
 * The relevance check in front of the advice card (leg adv9b), on a computer:
 * each mode of `ADVICE_CHECK` and each outcome of the check, in the rule
 * chain (the model does not choose: `MODEL_LANGS` empty, as shipped) and in
 * the model's own turn (the choice dark-on through the test seam).
 *
 * - As shipped (`ADVICE_OFFERED` true, "required"): a yes, the card; no model, the honest line.
 * - The switch off (`ADVICE_OFFERED` false, the dark build): nothing is sent.
 * - A yes: the card. A no, a timeout (Rust's and the wrapper's backstop),
 *   `noModel`, an error, an answer that is neither word, Stop: the honest line.
 * - No model that may be asked (nothing resident, the router resident, a CPU
 *   build, the selector on Off): "when-model" shows the card as it is,
 *   "required" the honest line; nothing is sent.
 */
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import i18n from "../../i18n";
import type { CoachAskOutcome } from "../../ipc";
import { setInvokeResponse } from "../../test/mocks";
import { publish, resetCoachBus } from "../../coach/bus";
import { __resetModelForTests, __setModelLangsForTests, __setProseEnabledForTests, ASK_DEADLINE_MS } from "../../coach/ask/model";
import { __setAdviceOfferedForTests, ADVICE_OFFERED, loadAdvice } from "../../coach/ask/advice/advice";
import {
  __resetRelevanceRecordForTests,
  __setAdviceCheckForTests,
  ADVICE_CHECK,
  RELEVANCE_CAPS_BACKSTOP_MS,
  RELEVANCE_DEADLINE_MS,
  RELEVANCE_MIN_MS,
  RELEVANCE_GRAMMAR,
  RELEVANCE_OFF_EXPIRY_MS,
  RELEVANCE_PREFIX,
  type AdviceCheck,
} from "../../coach/ask/advice/relevance";
import { RELEVANCE_TRIAGE_PREFIX, TRIAGE_CHECK_ID } from "../../coach/ask/advice/relevanceTriage";
import { __resetWorkerActivityForTests, workerJob } from "../../coach/workerActivity";
import { routerCatalogueVersion } from "../../coach/ask/routerModel";
import type { FactCard } from "../../coach/ask/cards";
import { fakeHost, toolCtx } from "../../coach/tools/fakeHost";
import { COACH_ASK_BACKSTOP_MS } from "../../ipc";
import { answerByRules, findAdvice, findAdviceEntry } from "./askAnswerers";
import { __resetAskStoreForTests, getAskState, registerAskSender, type AskTurn } from "./askStore";
import { __setAskToolsForTests } from "./askTools";
import { answerTyped, setAskNextAnswerer } from "./askTyped";
import { __resetModelTurnForTests, modelTurnLive, nothingLine, stopModelTurn } from "./askModelTurn";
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
const answered = (text: string): CoachAskOutcome => ({ status: "answered", text, prefixCached: true, promptMs: 50, totalMs: 300 });

const Q = "how should I practise chord changes";
type Sent = { mode: string; prefix: string; context: string; question: string; grammar: string | null; deadlineMs: number; catalogueVersion?: string | null };
let requests: Sent[] = [];
let unregister = () => {};

const flush = async () => {
  for (let i = 0; i < 6; i++) await new Promise((resolve) => setTimeout(resolve, 0));
};
const kinds = () => getAskState().turns.map((t) => t.kind);
const checks = () => requests.filter((r) => r.prefix === RELEVANCE_PREFIX);
const cards = (turns: readonly AskTurn[]): FactCard[] => turns.flatMap((t) => (t.kind === "card" && t.card.shape !== null ? [t.card as FactCard] : []));
const general = () => cards(getAskState().turns).filter((c) => c.source.kind === "general");
const lastApp = () => [...getAskState().turns].reverse().find((t) => t.kind === "app") as { text: string } | undefined;
const PLAIN = () => i18n.t("ask.model.plain");

/** The check answers `check`; a choice (the model's own turn) answers `choice`. */
function respond(check: CoachAskOutcome | (() => Promise<CoachAskOutcome>), choice: CoachAskOutcome = answered('{"answer":"advice"}')) {
  setInvokeResponse("coach_ask", (args) => {
    const request = (args as { request: Sent }).request;
    requests.push(request);
    if (request.prefix !== RELEVANCE_PREFIX) return choice;
    return typeof check === "function" ? check() : check;
  });
}

/** The panel's send path with the rule chain plugged, the honest line as the app's sender writes it. */
function send(text: string, lng = "en") {
  setAskNextAnswerer((t) => answerByRules(t, () => lng) !== null);
  return answerTyped(text, lng);
}

function mode(m: AdviceCheck) {
  __setAdviceCheckForTests(m);
}

beforeAll(async () => {
  __setAdviceOfferedForTests(true);
  await loadAdvice("en");
  __setAdviceOfferedForTests(null);
});

beforeEach(() => {
  __resetAskStoreForTests();
  __resetModelForTests();
  __resetRelevanceRecordForTests();
  __resetWorkerActivityForTests();
  resetCoachBus();
  snapshot.choice = "standard";
  snapshot.state = "ready";
  setInvokeResponse("get_coach_capabilities", GPU);
  requests = [];
  unregister = registerAskSender((q) => void answerAsk(q, ((k: string) => i18n.t(k)) as never, () => "", "en"));
  // No Paths: search finds nothing, so the advice engine is the one that answers.
  __setAskToolsForTests(fakeHost({ view: "today", paths: [] }), toolCtx({ screen: "today", locale: "en" }));
  __setAdviceOfferedForTests(true);
});
afterEach(() => {
  vi.useRealTimers();
  __setAdviceOfferedForTests(null);
  __setAdviceCheckForTests(null);
  __resetModelTurnForTests();
  setAskNextAnswerer(null);
  unregister();
  __setAskToolsForTests(null, null);
  __resetAskStoreForTests();
  __resetModelForTests();
  __setModelLangsForTests(null);
  __setProseEnabledForTests(null);
});

describe("as shipped", () => {
  it("ships ADVICE_OFFERED true and 'required': Standard ready, a yes, the card; model Off, the honest line and nothing sent", async () => {
    expect(ADVICE_OFFERED).toBe(true);
    expect(ADVICE_CHECK).toBe("required");
    __setAdviceOfferedForTests(null);
    respond(answered("yes"));
    send(Q);
    await flush();
    expect(checks()).toHaveLength(1);
    expect(general()).toHaveLength(1);
    __resetAskStoreForTests();
    unregister = registerAskSender((q) => void answerAsk(q, ((k: string) => i18n.t(k)) as never, () => "", "en"));
    requests = [];
    snapshot.choice = "off";
    snapshot.state = "off";
    send(Q);
    await flush();
    expect(requests).toEqual([]);
    expect(general()).toEqual([]);
    expect(kinds()).toEqual(["user", "app"]);
  });

  it("the switch put back (ADVICE_OFFERED false, 'when-model'): nothing is sent and the turn is the honest line", async () => {
    __setAdviceOfferedForTests(false);
    mode("when-model");
    respond(answered("yes"));
    send(Q);
    await flush();
    expect(requests).toEqual([]);
    expect(general()).toEqual([]);
    expect(kinds()).toEqual(["user", "app"]);
    expect(lastApp()?.text).toBe(PLAIN());
  });

  it("the check's request: its own prefix and grammar, mode choice, no catalogue version, the deadline", async () => {
    respond(answered("yes"));
    send(Q);
    await flush();
    expect(checks()).toHaveLength(1);
    const sent = checks()[0];
    expect(sent.mode).toBe("choice");
    expect(sent.grammar).toBe(RELEVANCE_GRAMMAR);
    expect(sent.catalogueVersion ?? null).toBeNull();
    expect(sent.deadlineMs).toBe(RELEVANCE_DEADLINE_MS);
    expect(sent.question).toBe(Q);
    expect(sent.context).toMatch(/^Entry: \S/);
    expect(routerCatalogueVersion()).toMatch(/^cv1-/);
  });
});

describe("when-model, a stock model ready (the rule chain)", () => {
  beforeEach(() => mode("when-model"));

  it("yes: the player's words, the working line, then the card", async () => {
    let answer: (o: CoachAskOutcome) => void = () => {};
    respond(() => new Promise<CoachAskOutcome>((resolve) => (answer = resolve)));
    expect(send(Q)).toBe("next");
    await flush();
    expect(kinds()).toEqual(["user", "model"]);
    expect(modelTurnLive()).toBe(true);
    answer(answered("yes"));
    await flush();
    expect(kinds()).toEqual(["user", "card"]);
    expect(general()).toEqual([findAdvice(Q, "en")]);
    expect(modelTurnLive()).toBe(false);
  });

  const honest: Array<[string, () => CoachAskOutcome | Promise<CoachAskOutcome>]> = [
    ["no", () => answered("no")],
    ["a timeout at the deadline", () => ({ status: "timedOut" })],
    ["noModel", () => ({ status: "noModel" })],
    ["an error", () => Promise.reject(new Error("Failed: decode"))],
    ["an answer that is neither word", () => answered("yes, it does")],
    ["a truncated answer", () => ({ status: "truncated", text: "ye", by: "budget", prefixCached: true, promptMs: 1, totalMs: 2 })],
    ["a dead end", () => ({ status: "deadEnd", why: "grammar" })],
  ];
  for (const [name, outcome] of honest) {
    it(`${name}: the honest line, no card`, async () => {
      respond(async () => outcome());
      send(Q);
      await flush();
      expect(checks()).toHaveLength(1);
      expect(general()).toEqual([]);
      expect(kinds()).toEqual(["user", "app"]);
      expect(lastApp()?.text).toBe(PLAIN());
      expect(modelTurnLive()).toBe(false);
    });
  }

  it("Rust never answers: the wrapper's backstop ends it, the honest line", async () => {
    vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout"] });
    respond(() => new Promise<CoachAskOutcome>(() => {}));
    send(Q);
    await vi.advanceTimersByTimeAsync(10);
    expect(kinds()).toEqual(["user", "model"]);
    await vi.advanceTimersByTimeAsync(RELEVANCE_DEADLINE_MS + COACH_ASK_BACKSTOP_MS + 10);
    expect(kinds()).toEqual(["user", "app"]);
    expect(general()).toEqual([]);
  });

  it("Stop while it runs: the honest line at once, and a late yes is dropped", async () => {
    let answer: (o: CoachAskOutcome) => void = () => {};
    respond(() => new Promise<CoachAskOutcome>((resolve) => (answer = resolve)));
    send(Q);
    await flush();
    stopModelTurn();
    expect(kinds()).toEqual(["user", "app"]);
    answer(answered("yes"));
    await flush();
    expect(general()).toEqual([]);
    expect(kinds()).toEqual(["user", "app"]);
  });

  it("a Take starting while it runs: a late yes is dropped", async () => {
    let answer: (o: CoachAskOutcome) => void = () => {};
    respond(() => new Promise<CoachAskOutcome>((resolve) => (answer = resolve)));
    send(Q);
    await flush();
    publish({ type: "takeStarted" } as never);
    answer(answered("yes"));
    await flush();
    expect(general()).toEqual([]);
  });

  const noModel: Array<[string, () => void]> = [
    ["nothing resident", () => setInvokeResponse("get_coach_capabilities", { ...GPU, modelResident: false, backend: "none" })],
    ["the router resident (no model here)", () => setInvokeResponse("get_coach_capabilities", { ...GPU, modelRole: "router", routerCatalogue: routerCatalogueVersion(), routerCold: false })],
    ["a CPU build", () => setInvokeResponse("get_coach_capabilities", { ...GPU, backend: "cpu" })],
    ["the capabilities unreadable", () => setInvokeResponse("get_coach_capabilities", () => Promise.reject(new Error("no"))) ],
  ];
  for (const [name, arrange] of noModel) {
    it(`${name}: nothing sent, the card as it is`, async () => {
      arrange();
      respond(answered("no"));
      send(Q);
      await flush();
      expect(requests).toEqual([]);
      expect(general()).toEqual([findAdvice(Q, "en")]);
    });
  }

  it("the selector on Off: the card at once, nothing sent", () => {
    snapshot.choice = "off";
    snapshot.state = "off";
    respond(answered("no"));
    send(Q);
    expect(kinds()).toEqual(["user", "card"]);
    expect(requests).toEqual([]);
  });
});

describe("required", () => {
  beforeEach(() => mode("required"));

  it("a yes: the card", async () => {
    respond(answered("yes"));
    send(Q);
    await flush();
    expect(general()).toEqual([findAdvice(Q, "en")]);
  });

  it("a no: the honest line", async () => {
    respond(answered("no"));
    send(Q);
    await flush();
    expect(general()).toEqual([]);
    expect(lastApp()?.text).toBe(PLAIN());
  });

  it("the router resident, or a CPU build: nothing sent, the honest line", async () => {
    for (const caps of [{ ...GPU, modelRole: "router", routerCatalogue: routerCatalogueVersion() }, { ...GPU, backend: "cpu" }]) {
      __resetAskStoreForTests();
      unregister = registerAskSender((q) => void answerAsk(q, ((k: string) => i18n.t(k)) as never, () => "", "en"));
      setInvokeResponse("get_coach_capabilities", caps);
      respond(answered("yes"));
      send(Q);
      await flush();
      expect(requests).toEqual([]);
      expect(general()).toEqual([]);
      expect(kinds()).toEqual(["user", "app"]);
    }
  });

  it("the selector on Off: no card; the chain goes on to the honest line", async () => {
    snapshot.choice = "off";
    snapshot.state = "off";
    respond(answered("yes"));
    send(Q);
    await flush();
    expect(requests).toEqual([]);
    expect(general()).toEqual([]);
    expect(kinds()).toEqual(["user", "app"]);
  });

  // Leg cpuchk (the owner's word of 23:35, item c): a Vulkan build whose model went to the CPU.
  it("a GPU build whose model's layers went to the CPU, all or some: no check, nothing sent, the honest line", async () => {
    for (const device of ["cpu", "mixed"] as const) {
      __resetAskStoreForTests();
      unregister = registerAskSender((q) => void answerAsk(q, ((k: string) => i18n.t(k)) as never, () => "", "en"));
      setInvokeResponse("get_coach_capabilities", { ...GPU, backend: "vulkan", modelDevice: device });
      respond(answered("yes"));
      send(Q);
      await flush();
      expect(requests).toEqual([]);
      expect(general()).toEqual([]);
      expect(kinds()).toEqual(["user", "app"]);
      expect(lastApp()?.text).toBe(nothingLine("en"));
    }
  });

  it("the same build with every layer on the GPU: the check runs as before, a yes shows the card", async () => {
    setInvokeResponse("get_coach_capabilities", { ...GPU, backend: "vulkan", modelDevice: "gpu" });
    respond(answered("yes"));
    send(Q);
    await flush();
    expect(checks()).toHaveLength(1);
    expect(general()).toEqual([findAdvice(Q, "en")]);
  });
});

describe("the speed gate (review adv9b M1)", () => {
  const timedOut = (): CoachAskOutcome => ({ status: "timedOut" });

  it("when-model: two timeouts in a row, then the card as it is and nothing more is sent", async () => {
    mode("when-model");
    respond(timedOut());
    send(Q);
    await flush();
    send(Q);
    await flush();
    expect(checks()).toHaveLength(2);
    expect(general()).toEqual([]);
    send(Q);
    await flush();
    expect(checks()).toHaveLength(2);
    expect(general()).toEqual([findAdvice(Q, "en")]);
  });

  it("required: two timeouts in a row, then the honest line and nothing more is sent", async () => {
    mode("required");
    respond(timedOut());
    send(Q);
    await flush();
    send(Q);
    await flush();
    __resetAskStoreForTests();
    unregister = registerAskSender((q) => void answerAsk(q, ((k: string) => i18n.t(k)) as never, () => "", "en"));
    send(Q);
    await flush();
    expect(checks()).toHaveLength(2);
    expect(general()).toEqual([]);
    expect(kinds()).toEqual(["user", "app"]);
    expect(lastApp()?.text).toBe(PLAIN());
  });

  it("slow answers: a median past the limit stops the checks for the run", async () => {
    mode("when-model");
    respond({ status: "answered", text: "yes", prefixCached: true, promptMs: 900, totalMs: 1_800 });
    for (let i = 0; i < 3; i++) {
      send(Q);
      await flush();
    }
    expect(checks()).toHaveLength(3);
    send(Q);
    await flush();
    expect(checks()).toHaveLength(3);
  });

  it("the worker's tip routing says CPU in practice: nothing sent, the card as it is", async () => {
    mode("when-model");
    setInvokeResponse("get_coach_capabilities", { ...GPU, tipsUseModel: false, rephraseP50Ms: 3_900 });
    respond(answered("no"));
    send(Q);
    await flush();
    expect(requests).toEqual([]);
    expect(general()).toEqual([findAdvice(Q, "en")]);
  });

  it("the click sounding before any fast answer was seen: nothing sent; once one was, the check runs", async () => {
    mode("when-model");
    setInvokeResponse("get_coach_capabilities", { ...GPU, rephraseP50Ms: null });
    const host = fakeHost({ view: "today", paths: [], sounding: "click" });
    __setAskToolsForTests(host, toolCtx({ screen: "today", locale: "en" }));
    respond(answered("no"));
    send(Q);
    await flush();
    expect(requests).toEqual([]);
    expect(general()).toEqual([findAdvice(Q, "en")]);
    // Silent: the check runs and is fast; then it may run while the click sounds.
    host.play(null);
    send(Q);
    await flush();
    expect(checks()).toHaveLength(1);
    host.play("click");
    send(Q);
    await flush();
    expect(checks()).toHaveLength(2);
  });
});

describe("the speed gate does not read a busy worker as slow (leg adv10, review adv9c finding 1, section D)", () => {
  const timedOut = (): CoachAskOutcome => ({ status: "timedOut" });
  const fresh = () => {
    __resetAskStoreForTests();
    unregister = registerAskSender((q) => void answerAsk(q, ((k: string) => i18n.t(k)) as never, () => "", "en"));
  };

  for (const m of ["when-model", "required"] as const) {
    it(`${m}: a report settled inside the busy window, two checks time out: not counted, the third is checked and its yes shows the card`, async () => {
      // Leg advw: a report still in flight is now waited for (below); what the record excuses is a
      // timeout inside the window after the frontend saw it settle.
      mode(m);
      await workerJob("report", Promise.resolve("the report"));
      respond(timedOut());
      send(Q);
      await flush();
      send(Q);
      await flush();
      expect(checks()).toHaveLength(2);
      respond(answered("yes"));
      fresh();
      send(Q);
      await flush();
      expect(checks()).toHaveLength(3);
      expect(general()).toEqual([findAdvice(Q, "en")]);
    });

    it(`${m}: the other side, nothing else on the worker: two timeouts and the third is not checked`, async () => {
      mode(m);
      respond(timedOut());
      send(Q);
      await flush();
      send(Q);
      await flush();
      respond(answered("yes"));
      fresh();
      send(Q);
      await flush();
      expect(checks()).toHaveLength(2);
      expect(general()).toEqual(m === "required" ? [] : [findAdvice(Q, "en")]);
    });
  }

  it("required: timeout, fast yes, timeout: the median holds only the answer, the fourth question is checked", async () => {
    mode("required");
    respond(timedOut());
    send(Q);
    await flush();
    respond(answered("yes"));
    send(Q);
    await flush();
    respond(timedOut());
    send(Q);
    await flush();
    respond(answered("yes"));
    fresh();
    send(Q);
    await flush();
    expect(checks()).toHaveLength(4);
    expect(general()).toEqual([findAdvice(Q, "en")]);
  });

  it("required: off after two idle timeouts; a model load (a swap) starts the record again and the next question is checked", async () => {
    mode("required");
    respond(timedOut());
    send(Q);
    await flush();
    send(Q);
    await flush();
    await workerJob("load", Promise.resolve(true));
    __resetWorkerActivityForTests();
    respond(answered("yes"));
    fresh();
    send(Q);
    await flush();
    expect(checks()).toHaveLength(3);
    expect(general()).toEqual([findAdvice(Q, "en")]);
  });

  it("required: a check in flight when the player swaps models, timing out after the load: not counted against the new model (review adv10 finding 4)", async () => {
    mode("required");
    respond(timedOut());
    send(Q);
    await flush();
    let land: (o: CoachAskOutcome) => void = () => {};
    respond(() => new Promise<CoachAskOutcome>((resolve) => (land = resolve)));
    send(Q);
    await flush();
    void workerJob("load", Promise.resolve(true));
    __resetWorkerActivityForTests();
    land(timedOut());
    await flush();
    // The new model's own first timeout is one, not two: the question after it is still checked.
    respond(timedOut());
    send(Q);
    await flush();
    respond(answered("yes"));
    fresh();
    send(Q);
    await flush();
    expect(checks()).toHaveLength(4);
    expect(general()).toEqual([findAdvice(Q, "en")]);
  });

  it(`required: off after two idle timeouts, then ten minutes later the check is tried again`, async () => {
    vi.useFakeTimers({ toFake: ["Date"] });
    vi.setSystemTime(new Date("2026-11-22T12:00:00Z"));
    mode("required");
    respond(timedOut());
    send(Q);
    await flush();
    send(Q);
    await flush();
    respond(answered("yes"));
    vi.setSystemTime(Date.now() + RELEVANCE_OFF_EXPIRY_MS - 1_000);
    send(Q);
    await flush();
    expect(checks()).toHaveLength(2);
    expect(general()).toEqual([]);
    vi.setSystemTime(Date.now() + 1_000);
    fresh();
    send(Q);
    await flush();
    expect(checks()).toHaveLength(3);
    expect(general()).toEqual([findAdvice(Q, "en")]);
  });
});

describe("the turn's edges (review adv9b L3, L4, L5, L8)", () => {
  beforeEach(() => mode("when-model"));
  afterEach(async () => {
    if (i18n.language !== "en") await i18n.changeLanguage("en");
  });

  it("L4: nothing will be sent (a CPU build): no working line ever, only the card", async () => {
    let caps: (c: unknown) => void = () => {};
    setInvokeResponse("get_coach_capabilities", () => new Promise((resolve) => (caps = resolve)));
    respond(answered("no"));
    send(Q);
    await flush();
    expect(kinds()).toEqual(["user"]);
    caps({ ...GPU, backend: "cpu" });
    await flush();
    expect(kinds()).toEqual(["user", "card"]);
    expect(requests).toEqual([]);
  });

  it("L4: Stop or a new question during the capabilities read: the honest line, nothing sent", async () => {
    let caps: (c: unknown) => void = () => {};
    setInvokeResponse("get_coach_capabilities", () => new Promise((resolve) => (caps = resolve)));
    respond(answered("yes"));
    send(Q);
    await flush();
    stopModelTurn();
    expect(kinds()).toEqual(["user", "app"]);
    caps(GPU);
    await flush();
    expect(requests).toEqual([]);
    expect(general()).toEqual([]);
    expect(kinds()).toEqual(["user", "app"]);
  });

  for (const [m, card] of [["when-model", true], ["required", false]] as const) {
    it(`L5: the capabilities never answer (${m}): past the backstop, no model; nothing sent`, async () => {
      mode(m);
      vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout"] });
      setInvokeResponse("get_coach_capabilities", () => new Promise(() => {}));
      respond(answered("yes"));
      send(Q);
      await vi.advanceTimersByTimeAsync(RELEVANCE_CAPS_BACKSTOP_MS - 50);
      expect(kinds()).toEqual(["user"]);
      await vi.advanceTimersByTimeAsync(100);
      expect(requests).toEqual([]);
      expect(general()).toEqual(card ? [findAdvice(Q, "en")] : []);
      expect(kinds()).toEqual(["user", card ? "card" : "app"]);
      expect(modelTurnLive()).toBe(false);
    });
  }

  it("L3: a language change mid-check: the honest line for the new language, no card, a late yes dropped", async () => {
    let answer: (o: CoachAskOutcome) => void = () => {};
    respond(() => new Promise<CoachAskOutcome>((resolve) => (answer = resolve)));
    send(Q);
    await flush();
    expect(kinds()).toEqual(["user", "model"]);
    await i18n.changeLanguage("de");
    expect(modelTurnLive()).toBe(false);
    expect(kinds()).toEqual(["user", "app"]);
    expect(lastApp()?.text).toBe(nothingLine("de"));
    answer(answered("yes"));
    await flush();
    expect(general()).toEqual([]);
    expect(kinds()).toEqual(["user", "app"]);
  });

  it("L3: a language change during the capabilities read: nothing sent, the honest line", async () => {
    let caps: (c: unknown) => void = () => {};
    setInvokeResponse("get_coach_capabilities", () => new Promise((resolve) => (caps = resolve)));
    respond(answered("yes"));
    send(Q);
    await flush();
    await i18n.changeLanguage("de");
    caps(GPU);
    await flush();
    expect(requests).toEqual([]);
    expect(general()).toEqual([]);
    expect(kinds()).toEqual(["user", "app"]);
    expect(lastApp()?.text).toBe(nothingLine("de"));
  });

  it("L8: a second question while a check is live: the first gets the honest line and is cancelled, its late yes is dropped", async () => {
    const pending: Array<(o: CoachAskOutcome) => void> = [];
    const cancelled: number[] = [];
    setInvokeResponse("cancel_generation", (args) => {
      cancelled.push((args as { generationId: number }).generationId);
      return true;
    });
    let generation = 0;
    setInvokeResponse("coach_ask", (args) => {
      const request = (args as { request: Sent & { generationId: number } }).request;
      requests.push(request);
      generation = request.generationId;
      return new Promise<CoachAskOutcome>((resolve) => pending.push(resolve));
    });
    send(Q);
    await flush();
    const first = generation;
    send(Q);
    await flush();
    expect(cancelled).toEqual([first]);
    expect(kinds()).toEqual(["user", "app", "user", "model"]);
    pending[0](answered("yes"));
    await flush();
    expect(general()).toEqual([]);
    expect(kinds()).toEqual(["user", "app", "user", "model"]);
    pending[1](answered("yes"));
    await flush();
    expect(kinds()).toEqual(["user", "app", "user", "card"]);
    expect(checks()).toHaveLength(2);
  });

  for (const m of ["when-model", "required", "off"] as const) {
    it(`L8: a jam take already running at send time (${m}): nothing sent`, async () => {
      mode(m);
      __setAskToolsForTests(fakeHost({ view: "today", paths: [] }, { jamTakeRunning: () => true }), toolCtx({ screen: "today", locale: "en" }));
      respond(answered("yes"));
      send(Q);
      await flush();
      expect(requests).toEqual([]);
      expect(general()).toEqual(m === "required" ? [] : [findAdvice(Q, "en")]);
      expect(modelTurnLive()).toBe(false);
    });
  }
});

describe("off", () => {
  it("a stock model ready: the card at once, nothing sent", () => {
    mode("off");
    respond(answered("no"));
    send(Q);
    expect(kinds()).toEqual(["user", "card"]);
    expect(requests).toEqual([]);
  });
});

describe("the model's own turn (the choice dark-on through the test seam), when-model", () => {
  beforeEach(() => {
    mode("when-model");
    __setModelLangsForTests({ standard: ["en"], full: ["en"] });
  });

  it("the model chooses advice, the check says yes: the card replaces the working line", async () => {
    respond(answered("yes"));
    expect(answerTyped(Q, "en")).toBe("model");
    await flush();
    expect(requests.map((r) => (r.prefix === RELEVANCE_PREFIX ? "check" : "choice"))).toEqual(["choice", "check"]);
    expect(kinds()).toEqual(["user", "app", "card"]);
    expect(general()).toEqual([findAdvice(Q, "en")]);
  });

  it("the check says no: the working line goes and the plain statement stands", async () => {
    respond(answered("no"));
    answerTyped(Q, "en");
    await flush();
    expect(checks()).toHaveLength(1);
    expect(kinds()).toEqual(["user", "app"]);
    expect(general()).toEqual([]);
  });

  it("leg cpuchk, required: the model's layers on the CPU: no check is sent, no card", async () => {
    mode("required");
    setInvokeResponse("get_coach_capabilities", { ...GPU, backend: "vulkan", modelDevice: "cpu" });
    respond(answered("yes"));
    answerTyped(Q, "en");
    await flush();
    expect(checks()).toEqual([]);
    expect(general()).toEqual([]);
  });

  it("the check's deadline is what is left of the turn's 8 s, at most its own", async () => {
    respond(answered("yes"));
    answerTyped(Q, "en");
    await flush();
    expect(checks()[0].deadlineMs).toBeLessThanOrEqual(RELEVANCE_DEADLINE_MS);
    expect(checks()[0].deadlineMs).toBeGreaterThan(0);
  });

  it("L8: Stop during the check: the working line goes, the plain statement stands, a late yes is dropped", async () => {
    let answer: (o: CoachAskOutcome) => void = () => {};
    respond(() => new Promise<CoachAskOutcome>((resolve) => (answer = resolve)));
    answerTyped(Q, "en");
    await flush();
    expect(checks()).toHaveLength(1);
    expect(kinds()).toEqual(["user", "app", "model"]);
    stopModelTurn();
    expect(kinds()).toEqual(["user", "app"]);
    answer(answered("yes"));
    await flush();
    expect(general()).toEqual([]);
    expect(kinds()).toEqual(["user", "app"]);
  });

  it(`L8: less than RELEVANCE_MIN_MS (${RELEVANCE_MIN_MS} ms) left after the choice: no check, no card`, async () => {
    const real = Date.now.bind(Date);
    let offset = 0;
    const clock = vi.spyOn(Date, "now").mockImplementation(() => real() + offset);
    try {
      setInvokeResponse("coach_ask", (args) => {
        const request = (args as { request: Sent }).request;
        requests.push(request);
        if (request.prefix === RELEVANCE_PREFIX) return answered("yes");
        offset = ASK_DEADLINE_MS - RELEVANCE_MIN_MS + 100;
        return answered('{"answer":"advice"}');
      });
      answerTyped(Q, "en");
      await flush();
      expect(checks()).toEqual([]);
      expect(general()).toEqual([]);
      expect(kinds()).toEqual(["user", "app"]);
    } finally {
      clock.mockRestore();
    }
  });
});

describe("the triage entry's own check (leg adv15a)", () => {
  /** A symptom the lookup routes to the triage entry (TEST-TOMORROW's example). */
  const SYMPTOM = "fret buzz on the 3rd fret high e only, doesnt matter how gently i play it";

  /** Either check prefix answers `check`; anything else is the model's choice turn. */
  function respondBoth(check: CoachAskOutcome) {
    setInvokeResponse("coach_ask", (args) => {
      const request = (args as { request: Sent }).request;
      requests.push(request);
      if (request.prefix === RELEVANCE_PREFIX || request.prefix === RELEVANCE_TRIAGE_PREFIX) return check;
      return answered('{"answer":"advice"}');
    });
  }
  const triageChecks = () => requests.filter((r) => r.prefix === RELEVANCE_TRIAGE_PREFIX);

  it("the lookup gives the triage entry for the symptom, and any other entry for the chord question", () => {
    expect(findAdviceEntry(SYMPTOM, "en")?.entry.id).toBe(TRIAGE_CHECK_ID);
    expect(findAdviceEntry(Q, "en")?.entry.id).toBeTruthy();
    expect(findAdviceEntry(Q, "en")?.entry.id).not.toBe(TRIAGE_CHECK_ID);
  });

  it("the rule chain: the triage prefix is sent (not RELEVANCE_PREFIX), same grammar and deadline; a yes shows the card", async () => {
    mode("required");
    respondBoth(answered("yes"));
    send(SYMPTOM);
    await flush();
    expect(checks()).toEqual([]);
    expect(triageChecks()).toHaveLength(1);
    const sent = triageChecks()[0];
    expect(sent.mode).toBe("choice");
    expect(sent.grammar).toBe(RELEVANCE_GRAMMAR);
    expect(sent.catalogueVersion ?? null).toBeNull();
    expect(sent.deadlineMs).toBe(RELEVANCE_DEADLINE_MS);
    expect(sent.context).toBe("Entry: Whether a buzz or dead note is the hands or instrument");
    expect(general()).toEqual([findAdvice(SYMPTOM, "en")]);
  });

  it("the rule chain: a no to the triage check shows nothing", async () => {
    mode("required");
    respondBoth(answered("no"));
    send(SYMPTOM);
    await flush();
    expect(triageChecks()).toHaveLength(1);
    expect(general()).toEqual([]);
  });

  it("the model's own turn: choice, then the triage check; a yes shows the card", async () => {
    mode("when-model");
    __setModelLangsForTests({ standard: ["en"], full: ["en"] });
    respondBoth(answered("yes"));
    expect(answerTyped(SYMPTOM, "en")).toBe("model");
    await flush();
    expect(requests.map((r) => (r.prefix === RELEVANCE_TRIAGE_PREFIX ? "triage" : r.prefix === RELEVANCE_PREFIX ? "check" : "choice"))).toEqual(["choice", "triage"]);
    expect(general()).toEqual([findAdvice(SYMPTOM, "en")]);
  });
});
