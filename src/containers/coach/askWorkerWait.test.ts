/**
 * Leg advw: a question asked while the model's worker is busy with something
 * the app started (a report after a Stop) waits for it instead of timing out
 * behind it in Rust's queue. The advice check is the shipped path (English,
 * "required"); the model's own turn waits the same way.
 *
 * - The working line at once; after `ASK_WAIT_LINE_MS` it says it is finishing
 *   something else first (one line); when the worker lets go, "Looking for more…" again and the check is
 *   sent with its whole 2 s.
 * - A report the frontend timed out but Rust still writes (`workerCall`) is
 *   waited for until Rust returns.
 * - Past `ASK_WAIT_MAX_MS`: the honest line, no check sent.
 * - Stop and another send end the wait; a Take ends it at once, and from the
 *   Take's start nothing in the Ask store changes while it runs.
 * - With the selector on Off or no model ready: nothing waits, as before.
 */
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import i18n from "../../i18n";
import type { CoachAskOutcome } from "../../ipc";
import { setInvokeResponse } from "../../test/mocks";
import { publish, resetCoachBus } from "../../coach/bus";
import { __resetModelForTests, __setModelLangsForTests } from "../../coach/ask/model";
import { __setAdviceOfferedForTests, loadAdvice } from "../../coach/ask/advice/advice";
import {
  __resetRelevanceRecordForTests,
  __setAdviceCheckForTests,
  RELEVANCE_CAPS_BACKSTOP_MS,
  RELEVANCE_DEADLINE_MS,
  RELEVANCE_PREFIX,
  relevanceOff,
} from "../../coach/ask/advice/relevance";
import { __resetWorkerActivityForTests, WORKER_HOLD_CEILING_MS, workerCall, workerHeld, workerJob } from "../../coach/workerActivity";
import type { FactCard } from "../../coach/ask/cards";
import { fakeHost, toolCtx } from "../../coach/tools/fakeHost";
import { answerByRules, findAdvice } from "./askAnswerers";
import { __resetAskStoreForTests, getAskState, registerAskSender, releaseHeldAsk, setAskTakeGate, subscribeAsk, type AskTurn } from "./askStore";
import { __setAskToolsForTests } from "./askTools";
import { answerTyped, setAskNextAnswerer } from "./askTyped";
import { __resetModelTurnForTests, ASK_WAIT_LINE_MS, ASK_WAIT_MAX_MS, modelTurnLive, stopModelTurn } from "./askModelTurn";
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
type Sent = { prefix: string; deadlineMs: number };
let requests: Sent[] = [];
let unregister = () => {};

const drain = async () => {
  for (let i = 0; i < 30; i++) await Promise.resolve();
};
/** The promise chains run, then `ms` of the fake clock, then the chains again. */
const tick = async (ms = 0) => {
  await drain();
  await vi.advanceTimersByTimeAsync(ms);
  await drain();
};
const kinds = () => getAskState().turns.map((t) => t.kind);
const working = () => getAskState().turns.find((t) => t.kind === "model") as Extract<AskTurn, { kind: "model" }> | undefined;
const checks = () => requests.filter((r) => r.prefix === RELEVANCE_PREFIX);
const general = () =>
  getAskState()
    .turns.flatMap((t) => (t.kind === "card" && t.card.shape !== null ? [t.card as FactCard] : []))
    .filter((c) => c.source.kind === "general");
const lastApp = () => [...getAskState().turns].reverse().find((t) => t.kind === "app") as { text: string } | undefined;

function respond(check: CoachAskOutcome) {
  setInvokeResponse("coach_ask", (args) => {
    const request = (args as { request: Sent }).request;
    requests.push(request);
    return request.prefix === RELEVANCE_PREFIX ? check : answered('{"answer":"advice"}');
  });
}

function send(text: string) {
  setAskNextAnswerer((t) => answerByRules(t, () => "en") !== null);
  return answerTyped(text, "en");
}

/** A report on the worker, as `useSegmentCoach` starts one; `finish` lets go of it. */
function reportRunning(): () => void {
  let finish: (s: string) => void = () => {};
  void workerJob("report", new Promise<string>((resolve) => (finish = resolve)));
  return () => finish("the report");
}

beforeAll(async () => {
  __setAdviceOfferedForTests(true);
  await loadAdvice("en");
  __setAdviceOfferedForTests(null);
});

beforeEach(() => {
  vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout"] });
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
  __setAskToolsForTests(fakeHost({ view: "today", paths: [] }), toolCtx({ screen: "today", locale: "en" }));
  __setAdviceOfferedForTests(true);
  __setAdviceCheckForTests("required");
});
afterEach(() => {
  __resetModelTurnForTests();
  vi.useRealTimers();
  setAskTakeGate(() => false);
  __setAdviceOfferedForTests(null);
  __setAdviceCheckForTests(null);
  setAskNextAnswerer(null);
  unregister();
  __setAskToolsForTests(null, null);
  __resetAskStoreForTests();
  __resetModelForTests();
  __setModelLangsForTests(null);
  __resetWorkerActivityForTests();
});

describe("a question behind a report waits for the worker (leg advw)", () => {
  it("the working line at once, the waiting line after two seconds, then the check with its whole 2 s and the card on a yes", async () => {
    respond(answered("yes"));
    const finish = reportRunning();
    send(Q);
    await tick();
    expect(kinds()).toEqual(["user", "model"]);
    expect(working()?.waiting).toBeUndefined();
    expect(checks()).toHaveLength(0);
    await tick(ASK_WAIT_LINE_MS - 10);
    expect(working()?.waiting).toBeUndefined();
    await tick(20);
    expect(working()?.waiting).toBe(true);
    // Well past the check's own 2 s: nothing was sent, so nothing timed out.
    await tick(RELEVANCE_DEADLINE_MS * 3);
    expect(checks()).toHaveLength(0);
    expect(modelTurnLive()).toBe(true);
    finish();
    await tick();
    expect(checks()).toHaveLength(1);
    expect(checks()[0].deadlineMs).toBe(RELEVANCE_DEADLINE_MS);
    expect(general()).toEqual([findAdvice(Q, "en")]);
    expect(kinds()).toEqual(["user", "card"]);
  });

  it("one line whatever holds the worker: a tip rephrase waits the same way", async () => {
    respond(answered("yes"));
    let finish: (s: string) => void = () => {};
    void workerJob("tip", new Promise<string>((resolve) => (finish = resolve)));
    send(Q);
    await tick(ASK_WAIT_LINE_MS + 10);
    expect(working()?.waiting).toBe(true);
    finish("a tip");
    await tick();
    expect(general()).toHaveLength(1);
  });

  it("the worker lets go before two seconds: no waiting line, the check at once", async () => {
    respond(answered("yes"));
    const finish = reportRunning();
    send(Q);
    await tick(500);
    finish();
    await tick();
    expect(checks()).toHaveLength(1);
    await tick(ASK_WAIT_LINE_MS);
    expect(kinds()).toEqual(["user", "card"]);
  });

  it("a report the frontend timed out but Rust still writes: the question waits until Rust returns", async () => {
    respond(answered("yes"));
    let rustDone: (s: string) => void = () => {};
    const rust = workerCall("report", new Promise<string>((resolve) => (rustDone = resolve)));
    // The frontend's race already settled (its 8 s timer): only Rust's own call holds the worker.
    await workerJob("report", Promise.reject(new Error("coach_generate_timeout"))).catch(() => null);
    expect(workerHeld()).toBe(true);
    send(Q);
    await tick(ASK_WAIT_LINE_MS + 10);
    expect(checks()).toHaveLength(0);
    expect(working()?.waiting).toBe(true);
    rustDone("late report");
    await rust;
    await tick();
    expect(checks()).toHaveLength(1);
    expect(general()).toHaveLength(1);
  });

  it("past ASK_WAIT_MAX_MS: the honest line, no check sent, nothing counted", async () => {
    respond(answered("yes"));
    const finish = reportRunning();
    send(Q);
    await tick(ASK_WAIT_MAX_MS - 10);
    expect(modelTurnLive()).toBe(true);
    await tick(20);
    expect(modelTurnLive()).toBe(false);
    expect(kinds()).toEqual(["user", "app"]);
    expect(lastApp()?.text).toBe(i18n.t("ask.model.plain"));
    expect(general()).toEqual([]);
    finish();
    await tick();
    expect(checks()).toHaveLength(0);
    expect(kinds()).toEqual(["user", "app"]);
  });

  it("Stop during the wait: the honest line at once; the report finishing sends nothing", async () => {
    respond(answered("yes"));
    const finish = reportRunning();
    send(Q);
    await tick(ASK_WAIT_LINE_MS + 10);
    stopModelTurn();
    expect(kinds()).toEqual(["user", "app"]);
    finish();
    await tick(ASK_WAIT_MAX_MS);
    expect(checks()).toHaveLength(0);
    expect(kinds()).toEqual(["user", "app"]);
  });

  it("another send supersedes the wait: one check, for the second question, once the worker is free", async () => {
    respond(answered("yes"));
    const finish = reportRunning();
    send(Q);
    await tick(100);
    send(Q);
    await tick(100);
    expect(modelTurnLive()).toBe(true);
    finish();
    await tick();
    expect(checks()).toHaveLength(1);
    expect(general()).toHaveLength(1);
  });

  it("a Take ends the wait at once and silently: from its start nothing in the store changes while it runs", async () => {
    respond(answered("yes"));
    const finish = reportRunning();
    send(Q);
    await tick(500);
    let take = true;
    setAskTakeGate(() => take);
    publish({ type: "takeStarted" } as never);
    expect(modelTurnLive()).toBe(false);
    let commits = 0;
    const off = subscribeAsk(() => (commits += 1));
    // The waiting line's moment, the report finishing, and the wait's deadline, all inside the Take.
    await tick(ASK_WAIT_LINE_MS);
    finish();
    await tick(ASK_WAIT_MAX_MS);
    off();
    expect(commits).toBe(0);
    expect(checks()).toHaveLength(0);
    expect(vi.getTimerCount()).toBe(0);
    take = false;
  });

  it("the waiting line is not drawn while a Take gate is up, even if the turn were still live", async () => {
    respond(answered("yes"));
    const finish = reportRunning();
    send(Q);
    await tick(100);
    // The gate alone (no takeStarted on the bus): the line's timer and the free listener look at it.
    let take = true;
    setAskTakeGate(() => take);
    let commits = 0;
    const off = subscribeAsk(() => (commits += 1));
    await tick(ASK_WAIT_LINE_MS);
    off();
    expect(commits).toBe(0);
    take = false;
    finish();
    await tick();
    // The gate down and the worker free: the turn goes on as usual.
    expect(checks()).toHaveLength(1);
    expect(general()).toHaveLength(1);
  });

  it("a Take after the waiting line is shown: nothing while it runs; after it, the held honest line", async () => {
    respond(answered("yes"));
    const finish = reportRunning();
    send(Q);
    await tick(ASK_WAIT_LINE_MS + 10);
    expect(working()?.waiting).toBe(true);
    let take = true;
    setAskTakeGate(() => take);
    let commits = 0;
    const off = subscribeAsk(() => (commits += 1));
    publish({ type: "takeStarted" } as never);
    finish();
    await tick(ASK_WAIT_MAX_MS);
    expect(commits).toBe(0);
    expect(working()?.waiting).toBe(true);
    off();
    take = false;
    releaseHeldAsk();
    expect(kinds()).toEqual(["user", "app"]);
    expect(lastApp()?.text).toBe(i18n.t("ask.model.plain"));
    expect(checks()).toHaveLength(0);
  });

  it("review advw finding 5: another job takes the worker in the same tick it was freed: keep waiting", async () => {
    respond(answered("yes"));
    const finishReport = reportRunning();
    send(Q);
    await tick(100);
    let finishSummary: (s: string) => void = () => {};
    finishReport();
    // The summary starts as the note settles, before the next macrotask.
    void workerJob("summary", new Promise<string>((resolve) => (finishSummary = resolve)));
    await tick();
    expect(checks()).toHaveLength(0);
    expect(modelTurnLive()).toBe(true);
    finishSummary("the summary");
    await tick();
    expect(checks()).toHaveLength(1);
    expect(general()).toHaveLength(1);
  });
});

describe("a hold that never lets go (second read, finding 5)", () => {
  it("a question 20 s into a wedged generation: sent at the 30 s ceiling, its timeout counted; a second idle one turns the check off", async () => {
    respond({ status: "timedOut" });
    void workerCall("report", new Promise<string>(() => {}));
    await tick(20_000);
    send(Q);
    await tick(WORKER_HOLD_CEILING_MS - 20_000 - 10);
    expect(checks()).toHaveLength(0);
    await tick(20);
    expect(checks()).toHaveLength(1);
    expect(relevanceOff()).toBe(false);
    send(Q);
    await tick(10);
    expect(checks()).toHaveLength(2);
    expect(relevanceOff()).toBe(true);
  });
});

describe("a load or an unload during the wait: the gate is read again (review advw finding 4)", () => {
  it("the model unloaded meanwhile (nothing resident): no check, the honest line, as a Stop ends it", async () => {
    respond(answered("yes"));
    const finish = reportRunning();
    send(Q);
    await tick(100);
    setInvokeResponse("get_coach_capabilities", { ...GPU, modelResident: false, backend: "none" });
    void workerJob("unload", Promise.resolve());
    finish();
    await tick(RELEVANCE_CAPS_BACKSTOP_MS);
    expect(checks()).toHaveLength(0);
    expect(modelTurnLive()).toBe(false);
    expect(kinds()).toEqual(["user", "app"]);
    expect(lastApp()?.text).toBe(i18n.t("ask.model.plain"));
  });

  it("the other side: a swap to a model that may check: the check is sent", async () => {
    respond(answered("yes"));
    const finish = reportRunning();
    send(Q);
    await tick(100);
    void workerJob("load", Promise.resolve(true));
    finish();
    await tick(10);
    expect(checks()).toHaveLength(1);
    expect(general()).toHaveLength(1);
  });

  it("when-model (second read, finding 2): the same no after the wait as before it: the card as the lookup found it", async () => {
    __setAdviceCheckForTests("when-model");
    respond(answered("no"));
    const finish = reportRunning();
    send(Q);
    await tick(100);
    setInvokeResponse("get_coach_capabilities", { ...GPU, modelResident: false, backend: "none" });
    void workerJob("unload", Promise.resolve());
    finish();
    await tick(RELEVANCE_CAPS_BACKSTOP_MS);
    expect(checks()).toHaveLength(0);
    expect(general()).toEqual([findAdvice(Q, "en")]);
  });

  it("a load already holding the worker when the wait starts (second read, finding 3): the gate is read again after it", async () => {
    respond(answered("yes"));
    let loaded: (v: boolean) => void = () => {};
    void workerJob("load", new Promise<boolean>((resolve) => (loaded = resolve)));
    // The question is asked with the old model's capabilities; the load ends with none resident.
    send(Q);
    await tick(100);
    setInvokeResponse("get_coach_capabilities", { ...GPU, modelResident: false, backend: "none" });
    loaded(false);
    await tick(RELEVANCE_CAPS_BACKSTOP_MS);
    expect(checks()).toHaveLength(0);
    expect(kinds()).toEqual(["user", "app"]);
  });

  it("no load or unload: the capabilities are read once", async () => {
    let reads = 0;
    setInvokeResponse("get_coach_capabilities", () => {
      reads += 1;
      return GPU;
    });
    respond(answered("yes"));
    const finish = reportRunning();
    send(Q);
    await tick(100);
    finish();
    await tick(10);
    expect(checks()).toHaveLength(1);
    expect(reads).toBe(1);
  });
});

describe("nothing changes where no model may be asked (leg advw)", () => {
  it("the selector on Off: the honest line at once behind a report, no working line, nothing sent", async () => {
    snapshot.choice = "off";
    respond(answered("yes"));
    const finish = reportRunning();
    send(Q);
    await tick();
    expect(kinds()).toEqual(["user", "app"]);
    expect(modelTurnLive()).toBe(false);
    finish();
    await tick(ASK_WAIT_MAX_MS);
    expect(checks()).toHaveLength(0);
  });

  it("no model ready: the same", async () => {
    snapshot.state = "off";
    respond(answered("yes"));
    const finish = reportRunning();
    send(Q);
    await tick();
    expect(kinds()).toEqual(["user", "app"]);
    expect(modelTurnLive()).toBe(false);
    finish();
    await tick(ASK_WAIT_MAX_MS);
    expect(checks()).toHaveLength(0);
  });

  it("nothing on the worker: no wait, the check at once (as before)", async () => {
    respond(answered("yes"));
    send(Q);
    await tick();
    expect(checks()).toHaveLength(1);
    expect(general()).toHaveLength(1);
  });
});
