/**
 * The order of Ask's engines for a typed line (DESIGN 5.3; leg c2cb):
 * router → tuning → cards → help → search → the model or the plain statement.
 * A table over typed lines that checks which engine answered, against the
 * recording fake host with the real packs loaded.
 */
import { afterEach, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { fixture } from "../../coach/ask/cardFixtures";
import { answerSearchFor } from "../../coach/ask/search";
import { fakeHost, toolCtx } from "../../coach/tools/fakeHost";
import type { PathDoc } from "../../paths/format";
import { loadAllPacks } from "../../session/packs";
import enFixtures from "../../coach/ask/searchData/fixtures/en.json";
import jaFixtures from "../../coach/ask/searchData/fixtures/ja.json";
import { answerByRules, findSearch, searchRefuses, typedRuleAnswerer, type TypedEngine } from "./askAnswerers";
import { __resetAskStoreForTests, getAskState, registerAskSender, type AskTurn } from "./askStore";
import { __setAskToolsForTests } from "./askTools";
import { answerTyped, setAskNextAnswerer } from "./askTyped";

let en: PathDoc[] = [];
let ja: PathDoc[] = [];
let asked: string[] = [];
let unregister: () => void = () => {};

beforeAll(async () => {
  en = await loadAllPacks("en");
  ja = await loadAllPacks("ja");
}, 120_000);

beforeEach(() => {
  __resetAskStoreForTests();
  asked = [];
  unregister = registerAskSender((q) => asked.push(q));
});
afterEach(() => {
  setAskNextAnswerer(null);
  unregister();
  __setAskToolsForTests(null, null);
  __resetAskStoreForTests();
});

const cardsOf = (turns: readonly AskTurn[]) => turns.flatMap((t) => (t.kind === "card" ? [t.card] : []));

/** The first fixture question search answers in `lng` (c2ca's numbers decide which; at least one does). */
function searchable(qs: ReadonlyArray<{ q: string }>, paths: PathDoc[], lng: string): string {
  const q = qs.find((x) => answerSearchFor(x.q, { language: lng, paths }) !== null)?.q;
  expect(q, `a ${lng} fixture search answers`).toBeDefined();
  return q!;
}

/** Ask's whole send path, as the panel plugs it: which engine answered, or what came after them. */
function engineFor(text: string, lng: string): TypedEngine | "router" | "plain" {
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

describe("the engine order (en, Today)", () => {
  beforeEach(() => __setAskToolsForTests(fakeHost({ view: "today", paths: en }), toolCtx({ screen: "today", locale: "en" })));

  const TABLE: Array<[string, TypedEngine | "router" | "plain"]> = [
    ["open paths", "router"],
    ["slower", "router"],
    ["start recording", "router"],
    ["explain this screen", "router"],
    ["is my guitar in tune?", "tuning"],
    ["How do I tune my guitar?", "tuning"],
    ["what is a rung?", "help"],
    ["What does parked mean?", "help"],
    ["how does the drill work", "help"],
    ["what time is it", "plain"],
  ];
  for (const [text, want] of TABLE) it(`"${text}" is answered by ${want}`, () => expect(engineFor(text, "en")).toBe(want));

  it("a question search answers is answered by search, quoted with its Step", () => {
    const q = searchable(enFixtures.questions, en, "en");
    expect(engineFor(q, "en")).toBe("search");
    const card = cardsOf(getAskState().turns).at(-1);
    expect(card?.shape).toBe("search");
    expect(card && card.shape !== null ? card.source : null).toMatchObject({ kind: "path" });
    expect(asked).toEqual([]);
  });

  it("'explain this screen' (the router) answers with Today's help entry, as a help card", () => {
    engineFor("explain this screen", "en");
    const card = cardsOf(getAskState().turns).at(-1);
    expect(card && card.shape !== null ? card.lines[0].key : null).toBe("help.entry.screen.today");
  });
});

describe("a confirmed warm-up note-name preference", () => {
  it.each([
    "I use fixed-do solfège.",
    "Always give note names in fixed-do solfege",
    "I use fixed-do solfege. In all my guitar warm-ups, always give note names as Do, Re, Mi instead of letter names like C, D, E.",
    "Always give note names in fixed-do solfege (Do, Re, Mi) instead of letter names (C, D, E) in my guitar warm-ups.",
    "Could you please show me note names in fixed-do for my guitar warm-ups?",
    "For my warmups, I prefer fixed do",
  ])("offers a scoped confirmation for %s", (request) => {
    expect(engineFor(request, "en")).toBe("warmupNoteNames");
    expect(getAskState().turns.at(-1)).toMatchObject({ kind: "warmupNoteNames", state: "offer" });
    expect(asked).toEqual([]);
  });

  it.each([
    "What is fixed-do solfège?",
    "I don't use fixed-do in my warm-ups",
    "I use fixed-do solfège for choir",
    "I use fixed-do solfège. Never use it for my warm-ups.",
    "I prefer movable-do for warm-ups",
    "Show me Do, Re, Mi",
    "I like Do Re Mi",
    "Show me note names in fixed-do for every song",
  ])("leaves other questions and contexts to their normal answerer: %s", (text) => {
    expect(answerByRules(text, () => "en")).not.toBe("warmupNoteNames");
  });
});

describe("tuning never reaches search or help", () => {
  it.each(["how do I tune my guitar", "is my guitar in tune", "my low E string sounds flat", "do you have a tuner?"])("'%s' gets the one sentence", (text) => {
    __setAskToolsForTests(fakeHost({ view: "today", paths: en }), toolCtx({ screen: "today", locale: "en" }));
    expect(answerByRules(text, () => "en")).toBe("tuning");
    const cards = cardsOf(getAskState().turns);
    expect(cards).toHaveLength(1);
    expect(cards[0].shape === "help" ? cards[0].lines.map((l) => l.key) : null).toEqual(["help.tuning.none"]);
  });
});

describe("a symptom question never gets a Path passage (leg e2fc; the end-to-end run's finding 1)", () => {
  // ask-model 05: this sentence was answered with a passage of "Triads up the neck" in Sweep Picking.
  const BUZZ = "my barre chord buzzes on the b and high e, f shape";
  beforeEach(() => __setAskToolsForTests(fakeHost({ view: "today", paths: en }), toolCtx({ screen: "today", locale: "en" })));

  it("search alone still finds a passage for it (so the guard below is what stops it)", () => {
    expect(answerSearchFor(BUZZ, { language: "en", paths: en })).not.toBeNull();
  });

  // BUZZ is the one shown above to reach search without the guard; the other two check the guard's reading
  // and the chain's end only (search may find nothing for them anyway; review e2fc, finding 3).
  it.each([BUZZ, "my notes sound dead on the g string", "there is a rattle when i play the open low e"])(
    "'%s': no engine answers, no card is written, and the honest line comes next",
    (text) => {
      expect(searchRefuses(text, "en")).toBe(true);
      expect(findSearch(text, "en")).toBeNull();
      expect(engineFor(text, "en")).toBe("plain");
      expect(cardsOf(getAskState().turns)).toEqual([]);
      expect(asked).toEqual([text]);
    },
  );

  it.each(["how do i play a barre chord", "how do i palm mute", "how do i play dead notes"])(
    "'%s' (a how-to, the sound wanted) is not refused",
    (text) => expect(searchRefuses(text, "en")).toBe(false),
  );

  it("outside English the guard does not read the words (its vocabulary is English)", () => {
    expect(searchRefuses(BUZZ, "es")).toBe(false);
    expect(searchRefuses(BUZZ, "en-GB")).toBe(true);
  });
});

describe("'the tune' as the piece is not a tuning question (c2cc, review H1)", () => {
  it.each(["How do I fine-tune my picking?", "can I slow the tune down?", "loop the tune to bar 4", "how do I play the tune a bit faster"])(
    "'%s' does not get the tuning sentence",
    (text) => {
      __setAskToolsForTests(fakeHost({ view: "today", paths: en }), toolCtx({ screen: "today", locale: "en" }));
      expect(answerByRules(text, () => "en")).not.toBe("tuning");
      const keys = cardsOf(getAskState().turns).flatMap((c) => (c.shape === "help" ? c.lines.map((l) => l.key) : []));
      expect(keys).not.toContain("help.tuning.none");
    },
  );
});

describe("cards come before help and search", () => {
  it("'where did it slip?' after a Take below the pass mark is the card", () => {
    __setAskToolsForTests(fakeHost({ paths: en }), fixture({ slipped: [0, 4], failOn: "timingEvenness" }).ctx);
    expect(engineFor("where did it slip?", "en")).toBe("card");
    expect(cardsOf(getAskState().turns).at(-1)?.shape).toBe("where_slipped");
  });
});

describe("other languages: no tuning, card or help matching; search answers", () => {
  it("ja: a question search answers is search; English help words are not matched", () => {
    __setAskToolsForTests(fakeHost({ view: "today", paths: ja }), toolCtx({ screen: "today", locale: "ja" }));
    const q = searchable(jaFixtures.questions, ja, "ja");
    expect(engineFor(q, "ja")).toBe("search");
    __resetAskStoreForTests();
    expect(engineFor("what is a rung?", "ja")).toBe("plain");
  });
});

describe("the slot as the panel plugs it", () => {
  it("is synchronous and writes nothing when nothing answers", () => {
    __setAskToolsForTests(fakeHost({ view: "today", paths: en }), toolCtx({ screen: "today", locale: "en" }));
    const fn = typedRuleAnswerer(() => "en");
    expect(fn("what time is it")).toBe(false);
    expect(getAskState().turns).toEqual([]);
  });
});
