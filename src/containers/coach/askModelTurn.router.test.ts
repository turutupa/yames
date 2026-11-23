/**
 * The router chosen (leg c3d3bu): the stock choice then reads "off", so Ask's
 * model turn follows the router's languages (`ROUTER_LANGS`) and the router's
 * own state (leg c3d3g-ui, review c3d3bu H1): ready asks it; every other
 * state leaves the line to the rules, exactly as with Off (`sendAsk` runs;
 * review router M2). The languages are pinned to the shipped English-only
 * switch here, so these hold whatever `ROUTER_LANGS` says
 * (`routerSwitch.test.ts` pins the switch itself).
 */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { CoachAskOutcome } from "../../ipc";
import { mockInvoke, setInvokeResponse } from "../../test/mocks";
import { resetCoachBus } from "../../coach/bus";
import { __resetModelForTests } from "../../coach/ask/model";
import { __setRouterLangsForTests, routerCatalogueVersion } from "../../coach/ask/routerModel";
import { fakeHost, toolCtx } from "../../coach/tools/fakeHost";
import { TEST_PATHS } from "../../coach/tools/testPaths";
import { __resetAskStoreForTests, getAskState, registerAskSender } from "./askStore";
import { __setAskToolsForTests } from "./askTools";
import { answerTyped, setAskNextAnswerer } from "./askTyped";
import { __resetModelTurnForTests, modelTurnWanted } from "./askModelTurn";

const snap = vi.hoisted(() => ({ routerChosen: false, routerState: "ready" as string }));
vi.mock("../../hooks/coachLoader", async (orig) => {
  const real = await orig<typeof import("../../hooks/coachLoader")>();
  return {
    ...real,
    getCoachModelSnapshot: () => ({
      ...real.getCoachModelSnapshot(),
      choice: "off",
      state: "off",
      router: snap.routerChosen ? { chosen: true, state: snap.routerState } : null,
    }),
  };
});

const ROUTER_CAPS = {
  llmCompiled: true,
  modelResident: true,
  loading: false,
  backend: "vulkan",
  modelName: "Qwen3 1.7B",
  loadError: null,
  brainDownloaded: true,
  studioRecommended: true,
  standardRecommended: true,
  brainUpdateRecommended: false,
  tipsUseModel: false,
  rephraseP50Ms: null,
  modelRole: "router",
  routerCatalogue: routerCatalogueVersion(),
  routerCold: false,
};
const answered = (text: string): CoachAskOutcome => ({ status: "answered", text, prefixCached: true, promptMs: 50, totalMs: 600 });
const LINE = "what should I practise for speed";
const GETTING_READY = "The model is still getting ready. Ask again in a moment.";
const ALL_STATES = ["notOnThisDevice", "notDownloaded", "onDisk", "waiting", "loading", "warming", "ready", "unloading", "failed"];
const ANSWERS: Record<string, "ask" | "gettingReady" | "rules"> = {
  notOnThisDevice: "rules",
  notDownloaded: "rules",
  onDisk: "rules",
  // Review router M2: never the stock model's getting-ready line for the
  // helper ("waiting" lasts a whole Take); the rules answer as with no helper.
  waiting: "rules",
  loading: "rules",
  warming: "rules",
  ready: "ask",
  unloading: "rules",
  failed: "rules",
};

let asked: string[] = [];
let unregister = () => {};

const flush = async () => {
  for (let i = 0; i < 3; i++) await new Promise((resolve) => setTimeout(resolve, 0));
};
const asks = () => mockInvoke.mock.calls.filter(([cmd]) => cmd === "coach_ask").length;
const appTexts = () => getAskState().turns.flatMap((t) => (t.kind === "app" ? [t.text] : []));

beforeEach(() => {
  __setRouterLangsForTests(["en"]);
  __resetAskStoreForTests();
  __resetModelForTests();
  resetCoachBus();
  mockInvoke.mockClear();
  setInvokeResponse("get_coach_capabilities", ROUTER_CAPS);
  setInvokeResponse("coach_ask", answered('{"answer":"none"}'));
  asked = [];
  unregister = registerAskSender((q) => asked.push(q));
  __setAskToolsForTests(fakeHost({ view: "beat", paths: TEST_PATHS }), toolCtx({ screen: "today" }));
});
afterEach(() => {
  __setRouterLangsForTests(null);
  snap.routerChosen = false;
  snap.routerState = "ready";
  __resetModelTurnForTests();
  setAskNextAnswerer(null);
  unregister();
  __setAskToolsForTests(null, null);
  __resetAskStoreForTests();
  __resetModelForTests();
});

describe("modelTurnWanted with the router chosen", () => {
  it("is the router's languages: English only; de, fr, zh-CN (measured, unoffered), zh-TW and the rest are not", () => {
    snap.routerChosen = true;
    for (const lang of ["en", "en-GB"]) expect(modelTurnWanted(lang), lang).toBe(true);
    for (const lang of ["de", "fr", "zh-CN", "zh-TW", "es", "it", "ja", "ko", "nl", "pl", "pt-BR", "ru", "tr", "vi"])
      expect(modelTurnWanted(lang), lang).toBe(false);
  });

  it("follows the router's state: a router that will not answer leaves the line to the rules (search, sendAsk)", () => {
    snap.routerChosen = true;
    for (const state of ALL_STATES) {
      snap.routerState = state;
      expect(modelTurnWanted("en"), `${state} en`).toBe(ANSWERS[state] !== "rules");
      for (const lang of ["de", "zh-CN", "es", "zh-TW"]) expect(modelTurnWanted(lang), `${state} ${lang}`).toBe(false);
    }
  });

  it("with no router chosen and Off, nothing changes: no model turn in any language", () => {
    for (const lang of ["en", "de", "fr", "zh-CN", "es"]) expect(modelTurnWanted(lang), lang).toBe(false);
  });
});

describe("answerWithModel with the router chosen (review c3d3bu H1)", () => {
  for (const state of ALL_STATES) {
    for (const lang of ["en", "de", "zh-CN", "es", "zh-TW"]) {
      // English only: in German (in the list until 2026-11-22 23:35) and the
      // rest, Ask answers exactly as with Off, whatever the router's state.
      const on = lang === "en";
      const expected = on ? ANSWERS[state] : "rules";
      it(`${state}, ${lang}: ${expected}`, async () => {
        snap.routerChosen = true;
        snap.routerState = state;
        const outcome = answerTyped(LINE, lang);
        await flush();
        if (expected === "ask") {
          expect(outcome).toBe("model");
          expect(asks()).toBe(1);
          expect(appTexts()).not.toContain(GETTING_READY);
          expect(asked).toEqual([]);
        } else if (expected === "gettingReady") {
          expect(outcome).toBe("model");
          expect(asks()).toBe(0);
          expect(appTexts().at(-1)).toBe(GETTING_READY);
          expect(asked).toEqual([]);
        } else {
          // Exactly as with Off: what Ask did before, the rules' answer through `sendAsk`.
          expect(outcome).toBe("asked");
          expect(asks()).toBe(0);
          expect(asked).toEqual([LINE]);
        }
      });
    }
  }

  it("ready, en, but a router that learnt another catalogue: asksUseModel says no, nothing is sent", async () => {
    snap.routerChosen = true;
    setInvokeResponse("get_coach_capabilities", { ...ROUTER_CAPS, routerCatalogue: "some-other-version" });
    expect(answerTyped(LINE, "en")).toBe("model");
    await flush();
    expect(asks()).toBe(0);
  });

  it("no router chosen, Off: what Ask did before in every language", async () => {
    for (const lang of ["en", "de", "zh-CN", "es", "zh-TW"]) expect(answerTyped(LINE, lang), lang).toBe("asked");
    await flush();
    expect(asks()).toBe(0);
    expect(asked).toEqual([LINE, LINE, LINE, LINE, LINE]);
  });
});
