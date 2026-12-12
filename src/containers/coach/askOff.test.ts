/**
 * Ask with the coach model Off (leg w3-askoff, phase 2): the branches
 * `answerTyped` and `answerAsk` take with no model, Ask's own tempo change
 * (`setRung`) and its Undo, the typed "start" whose record is written only
 * once the Take has really started, and that with a model selected nothing
 * changes. Against the off evaluation's world (`offEval/world.ts`: the real
 * English Paths, plan and Session reducer, over the recording fake host).
 */
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import i18n from "../../i18n";
import type { PathDoc } from "../../paths/format";
import { loadAllPacks } from "../../session/packs";
import { offWorld, type OffSituation, type OffWorld } from "../../coach/ask/offEval/world";
import { runCoachTool } from "../../coach/tools/run";
import { fakeHost, toolCtx } from "../../coach/tools/fakeHost";
import { __resetAskStoreForTests, getAskState, registerAskSender, releaseHeldAsk, setAskTakeGate, type AskTurn } from "./askStore";
import { __setAskToolsForTests, noteAskTake, noteAskToolView, noteAskUndos, pressChip, pressProposal, pressUndo } from "./askTools";
import { answerTyped, setAskNextAnswerer } from "./askTyped";
import { typedRuleAnswerer } from "./askAnswerers";
import { answerAsk } from "./useCoachPanel";
import { __resetAskOffForTests, askModelOff, offFallbackText, pointerCall, START_WAIT_MS } from "./askOff";

const model = vi.hoisted(() => ({ on: false }));
vi.mock("./askModelTurn", async (importOriginal) => {
  const real = await importOriginal<typeof import("./askModelTurn")>();
  return { ...real, modelTurnWanted: (lng: string) => model.on || real.modelTurnWanted(lng) };
});

let paths: PathDoc[] = [];
let world: OffWorld;
let clock = 1_800_000_000_000;

beforeAll(async () => {
  paths = await loadAllPacks("en");
  await i18n.changeLanguage("en");
});

beforeEach(() => {
  model.on = false;
  vi.spyOn(Date, "now").mockImplementation(() => clock);
  __resetAskStoreForTests();
  __resetAskOffForTests();
});

afterEach(() => {
  vi.restoreAllMocks();
  setAskNextAnswerer(null);
  __setAskToolsForTests(null, null);
  __resetAskStoreForTests();
  __resetAskOffForTests();
});

function at(situation: OffSituation): OffWorld {
  world = offWorld(situation, paths);
  __setAskToolsForTests(world.host, world.ctx);
  setAskNextAnswerer(typedRuleAnswerer(() => "en"));
  registerAskSender((q) => void answerAsk(q, i18n.t.bind(i18n), () => "", "en"));
  return world;
}

const turns = () => getAskState().turns;
const last = (): AskTurn | undefined => turns().at(-1);
const changed = () => world.host.changes().map((c) => c.member);
const bpm = () => world.ctx().run?.bpm;
const later = (ms: number) => {
  clock += ms;
};

describe("answerTyped, model off: the Session", () => {
  it("a complaint offers Slower (one press), and changes nothing", () => {
    at("sessionReady");
    expect(answerTyped("this is too fast", "en")).toBe("off");
    expect(last()).toMatchObject({ kind: "tool", body: { kind: "proposal", proposal: { tool: "set_tempo", args: { direction: "slower" } } } });
    expect(changed()).toEqual([]);
  });

  it("typed \"slower\" on the ready screen acts at once, through the chip's door, with its Undo", () => {
    at("sessionReady");
    expect(answerTyped("slower", "en")).toBe("off");
    expect(changed()).toEqual(["nudgeTempo"]);
    expect(bpm()).toBe(70);
    expect(last()).toMatchObject({ kind: "tool", body: { kind: "receipt", undo: { state: "live", chip: true } } });
  });

  it("\"60 bpm\" two rungs down is done at once through setRung, with ONE Ask-local Undo back to 80", () => {
    at("sessionReady");
    expect(answerTyped("60 bpm", "en")).toBe("off");
    expect(changed()).toEqual(["setRung"]);
    expect(bpm()).toBe(60);
    const turn = last();
    expect(turn).toMatchObject({ kind: "tool", body: { kind: "receipt", receipt: { key: "coachTools.receipt.setTempo", values: { from: 80, to: 60 } } } });
    const id = turn!.id;
    later(1000);
    pressUndo(id);
    expect(bpm()).toBe(80);
    expect(last()).toMatchObject({ kind: "tool", body: { undo: { state: "done" } } });
  });

  it("a bare \"60\" stays a proposal; its press is setRung", () => {
    at("sessionReady");
    expect(answerTyped("60", "en")).toBe("off");
    expect(changed()).toEqual([]);
    const turn = last()!;
    expect(turn).toMatchObject({ kind: "tool", body: { kind: "proposal", local: { from: 80, to: 60 } } });
    pressProposal(turn.id);
    expect(bpm()).toBe(60);
    expect(changed()).toEqual(["setRung"]);
  });

  it("on a result screen a typed tempo stays a proposal", () => {
    at("sessionResult");
    expect(answerTyped("60 bpm", "en")).toBe("off");
    expect(changed()).toEqual([]);
    expect(last()).toMatchObject({ kind: "tool", body: { kind: "proposal" } });
  });

  it("off the ladder: the range as the first fact line and a proposal to the nearest end; at that end the line alone", () => {
    at("sessionReady");
    answerTyped("200 bpm", "en");
    expect(last()).toMatchObject({
      kind: "tool",
      body: { kind: "proposal", facts: [{ key: "coachTools.why.notNow.tempoRange", values: { min: 60, max: 120 } }], proposal: { line: { key: "coachTools.propose.setTempo", values: { from: 80, to: 120 } } } },
    });
    expect(changed()).toEqual([]);
    expect(i18n.t("coachTools.why.notNow.tempoRange", { min: 60, max: 120 })).toBe("This Exercise goes from 60 to 120 BPM.");
    at("sessionReady");
    answerTyped("40 bpm", "en");
    pressProposal(last()!.id);
    expect(bpm()).toBe(60);
    answerTyped("40 bpm", "en");
    expect(last()).toMatchObject({ kind: "tool", body: { kind: "refusal", line: { key: "coachTools.why.notNow.tempoRange" }, choices: [] } });
  });

  it("\"loop bar 3\" on the two-bar Exercise: the loop proposal, first saying bar 3 is bar 1 again", () => {
    at("sessionReady");
    expect(answerTyped("loop bar 3", "en")).toBe("off");
    expect(last()).toMatchObject({
      kind: "tool",
      body: { kind: "proposal", proposal: { tool: "loop_bars" }, facts: [{ key: "coachTools.why.loopWraps", values: { count: 2, asked: 3, bar: 1 } }] },
    });
    expect(i18n.t("coachTools.why.loopWraps", { count: 2, asked: 3, bar: 1 })).toBe("This Exercise is 2 bars long, so bar 3 is bar 1 again.");
  });

  it("\"what next\" is the plan-next card; \"how do I get faster\" the What should I try? card", () => {
    at("sessionReady");
    answerTyped("what next", "en");
    expect(last()).toMatchObject({ kind: "card", card: { shape: "plan_next" } });
    answerTyped("how do I get faster", "en");
    expect(last()).toMatchObject({ kind: "card", card: { shape: "exercise_try" } });
  });

  it("\"go back to 70 bpm\" (with its unit) is the rung below at once; a bare \"go back to 70\" is one press", () => {
    at("sessionReady");
    expect(answerTyped("go back to 70 bpm", "en")).toBe("off");
    expect(bpm()).toBe(70);
    at("sessionReady");
    expect(answerTyped("go back to 70", "en")).toBe("off");
    expect(bpm()).toBe(80);
    expect(changed()).toEqual([]);
    expect(last()).toMatchObject({ kind: "tool", body: { kind: "proposal", proposal: { tool: "set_tempo", args: { bpm: 70 } } } });
    at("sessionReady");
    answerTyped("back to 60?", "en");
    expect(bpm()).toBe(80);
    expect(changed()).toEqual([]);
  });
});

describe("a typed \"start\": the Take plays, and its record is written only once it has really started", () => {
  it("starts through the host; nothing is written until the Take starts, then it is held until the Take ends", () => {
    at("sessionReady");
    let running = false;
    setAskTakeGate(() => running);
    const before = turns().length;
    expect(answerTyped("start", "en")).toBe("off");
    expect(changed()).toEqual(["pressStart"]);
    expect(turns().length).toBe(before);
    // The Take starts (the host's `noteAskTake`): still nothing of Ask commits while it runs.
    running = true;
    noteAskTake();
    expect(turns().length).toBe(before);
    running = false;
    releaseHeldAsk();
    expect(turns().slice(before).map((t) => t.kind)).toEqual(["user", "tool"]);
    expect(last()).toMatchObject({ kind: "tool", body: { kind: "receipt", receipt: { key: "coachTools.receipt.playExercise", values: { bpm: 80 } } } });
  });

  it("a start that never became a Take writes nothing, and the next sentence forgets it", () => {
    at("sessionReady");
    answerTyped("start", "en");
    const before = turns().length;
    answerTyped("what next", "en");
    noteAskTake();
    expect(turns().slice(before).some((t) => t.kind === "tool" && t.body.kind === "receipt")).toBe(false);
  });

  it("\"start?\" asks: it never plays the Take", () => {
    at("sessionReady");
    answerTyped("start?", "en");
    expect(changed()).not.toContain("pressStart");
  });

  it("a start whose count-in was cancelled is forgotten: a Take started by hand later is not recorded as it", () => {
    at("sessionReady");
    answerTyped("start", "en");
    const before = turns().length;
    // The count-in is cancelled; the player moves on (the view or the step), then starts a Take by hand.
    noteAskToolView("session", 0);
    noteAskToolView("session", 1);
    noteAskTake();
    expect(turns().length).toBe(before);
  });

  it("a start that has not become a Take within the wait is forgotten", () => {
    at("sessionReady");
    answerTyped("start", "en");
    const before = turns().length;
    later(START_WAIT_MS + 1);
    noteAskTake();
    releaseHeldAsk();
    expect(turns().length).toBe(before);
  });

  it("only on the ready screen: on a result \"start\" is not a Take start", () => {
    at("sessionResult");
    answerTyped("start", "en");
    expect(changed()).not.toContain("pressStart");
  });
});

describe("Ask's own Undo (setRung)", () => {
  function setSixty(): string {
    at("sessionReady");
    answerTyped("60 bpm", "en");
    later(1000);
    return last()!.id;
  }
  const undoState = (id: string) => {
    const t = turns().find((x) => x.id === id);
    return t?.kind === "tool" && t.body.kind === "receipt" ? t.body.undo?.state : null;
  };

  it("still good only while the tempo is still the one it set: refused once it moved", () => {
    const id = setSixty();
    world.host.nudgeTempo("faster");
    pressUndo(id);
    expect(undoState(id)).toBe("refused");
    expect(bpm()).toBe(70);
  });

  it("retired when a Take starts", () => {
    const id = setSixty();
    noteAskTake();
    expect(undoState(id)).toBe("gone");
  });

  it("retired when the view or the Session's step changes", () => {
    const id = setSixty();
    noteAskToolView("today", world.ctx().run?.stepIndex ?? null);
    expect(undoState(id)).toBe("gone");
  });

  it("retired when a newer tempo change moved the tempo", () => {
    const id = setSixty();
    world.host.nudgeTempo("faster");
    noteAskUndos();
    expect(undoState(id)).toBe("gone");
  });

  it("a chip press and a typed tempo retire each other's Undo", () => {
    const id = setSixty();
    pressChip({ tool: "set_tempo", args: { direction: "faster" } }, "");
    expect(undoState(id)).toBe("gone");
    const chip = turns().at(-1)!.id;
    expect(undoState(chip)).toBe("live");
    later(1000);
    answerTyped("100 bpm", "en");
    expect(undoState(chip)).toBe("gone");
  });
});

describe("answerTyped, model off: Today", () => {
  it("\"what should I learn\" and \"what next\" are the Start today's Session proposal", () => {
    at("today");
    answerTyped("what should I learn", "en");
    expect(last()).toMatchObject({ kind: "tool", body: { kind: "proposal", proposal: { tool: "start_today" } } });
    answerTyped("what next", "en");
    expect(last()).toMatchObject({ kind: "tool", body: { kind: "proposal", proposal: { tool: "start_today" } } });
    expect(changed()).toEqual([]);
  });

  it("a complaint where no tempo moves is the tempo's help entry", () => {
    at("today");
    answerTyped("this is too fast", "en");
    expect(last()).toMatchObject({ kind: "card", card: { shape: "help", lines: [{ key: "help.entry.word.rung" }] } });
  });
});

describe("answerAsk, model off: help, the pointer, the fallback", () => {
  it("a topic a Path teaches: the pointer turn, whose press is the existing open_step call", () => {
    at("today");
    answerTyped("what is a triad", "en");
    const turn = last();
    expect(turn?.kind).toBe("pointer");
    const first = turn?.kind === "pointer" ? turn.pointers[0] : null;
    expect(first).toMatchObject({ pathId: "triads", step: 1 });
    expect(pointerCall(first!)).toEqual({ tool: "open_step", args: { path: "Triads", step: 1 } });
  });

  it("a question the looser help matcher takes: its entry", () => {
    at("today");
    answerTyped("how long is today", "en");
    expect(last()).toMatchObject({ kind: "card", card: { shape: "help", lines: [{ key: "help.entry.screen.today" }] } });
  });

  it("nothing matches: the fallback with a topic (Today) and with a tempo (a Session)", () => {
    at("today");
    answerTyped("which guitar should I buy", "en");
    const today = last();
    expect(today).toMatchObject({ kind: "app", canDo: true });
    expect(today?.kind === "app" ? today.text : "").toMatch(/^No match for that\. Try a topic from your Paths, like “[^”]+”, or one of the buttons below\./);
    at("sessionReady");
    answerTyped("which strings should I buy", "en");
    expect(last()?.kind === "app" ? (last() as { text: string }).text : "").toContain("a tempo, like “70 bpm”");
  });

  it("the model hint follows only where askNothingKey would offer a model (English, a computer that can run one, prose)", () => {
    at("today");
    const t = i18n.t.bind(i18n);
    const where = { mobile: false, model: "off" as const, english: true, canRunModel: true, prose: true };
    expect(offFallbackText(t, where, world.ctx(), paths, "en")).toContain(t("help.ui.reply.offModelHint"));
    for (const not of [{ mobile: true }, { canRunModel: false }, { prose: false }, { english: false }]) {
      expect(offFallbackText(t, { ...where, ...not }, world.ctx(), paths, "en")).not.toContain(t("help.ui.reply.offModelHint"));
    }
    expect(offFallbackText(t, { ...where, model: "loading" }, world.ctx(), paths, "en")).toBe(t("ask.reply.gettingReady"));
  });
});

describe("with a model selected nothing changes", () => {
  it("askModelOff is false, and the off rules, calls and answers do not run", async () => {
    model.on = true;
    at("sessionReady");
    expect(askModelOff("en")).toBe(false);
    // A complaint and a bare "start" are not taken here: the model's turn is next (not "off").
    expect(answerTyped("this is too fast", "en")).not.toBe("off");
    expect(answerTyped("start", "en")).not.toBe("off");
    // "60 bpm" two rungs away: the router's own refusal with its choices, as before.
    expect(answerTyped("60 bpm", "en")).toBe("call");
    expect(changed()).toEqual([]);
    expect(turns().some((t) => t.kind === "pointer" || (t.kind === "app" && t.canDo))).toBe(false);
  });
});

describe("every Path's own localized title opens that Path, in fifteen languages", () => {
  const LNGS = ["en", "de", "es", "fr", "it", "ja", "ko", "nl", "pl", "pt-BR", "ru", "tr", "vi", "zh-CN", "zh-TW"];
  it.each(LNGS)("%s: open_path by title, and open_step at Step 1", async (lng) => {
    const docs = await loadAllPacks(lng);
    for (const path of docs) {
      for (const call of [pointerCall({ kind: "path", pathId: path.id, pathTitle: path.title, quote: "" }), pointerCall({ kind: "step", pathId: path.id, pathTitle: path.title, step: 1, stepTitle: path.steps[0].title, quote: "" })]) {
        const host = fakeHost({ view: "today", paths: docs });
        const out = runCoachTool(call, host, toolCtx({ screen: "today" }));
        expect(out.ok, `${lng} ${path.id} ${call.tool}`).toBe(true);
        expect(host.where().at.pathId, `${lng} ${path.id} ${call.tool}`).toBe(path.id);
        if (call.tool === "open_step") expect(host.where().at.stepId).toBe(path.steps[0].id);
      }
    }
  });
});
