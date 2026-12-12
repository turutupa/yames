/**
 * "Ask with the coach model Off": the evaluation (leg w3-askoff; user
 * reviews F6, desktop, and H4, phone).
 *
 * Each item of `coach/ask/offEval/set.en.json` is typed into the REAL chain,
 * as AskPanel's send does it: `answerTyped` (the typed-command router), the
 * rule answerers plugged in as AskPanel plugs them (`typedRuleAnswerer`:
 * tuning, cards, help, search, advice), then, with no model, the panel's own
 * sender (`answerAsk`: the plain "Nothing in your Takes…" line). The world is
 * the real English Paths, the real plan and Session state (`offEval/world.ts`),
 * the coach model Off, the advice set dark (as shipped). The judge is
 * `offEval/classify.ts`.
 *
 * With `ASKOFF_REPORT=<path>` it writes the table and the totals as markdown
 * to that path. The test asserts only the totals, as a ratchet: the numbers
 * under BASELINE are today's, measured before any fix. A leg that improves Ask
 * raises them (and lowers the bad ones); it must never need to lower `good`.
 */
import { afterEach, beforeAll, describe, expect, it } from "vitest";
import { writeFileSync } from "node:fs";
import i18n from "../../i18n";
import { loadAllPacks } from "../../session/packs";
import type { PathDoc } from "../../paths/format";
import { commandTableFor } from "../../coach/ask/commandTable";
import { routeCommand } from "../../coach/ask/router";
import type { ToolCall } from "../../coach/tools/types";
import { offWorld } from "../../coach/ask/offEval/world";
import { judge, VERDICTS, type OffItem, type Verdict, type CallMode } from "../../coach/ask/offEval/classify";
import SET from "../../coach/ask/offEval/set.en.json";
import { __resetAskStoreForTests, getAskState, registerAskSender } from "./askStore";
import { __setAskToolsForTests, askCommandFacts } from "./askTools";
import { answerTyped, setAskNextAnswerer } from "./askTyped";
import { typedRuleAnswerer } from "./askAnswerers";
import { answerAsk } from "./useCoachPanel";
import { __resetAskOffForTests } from "./askOff";

const ITEMS = SET as unknown as OffItem[];

/**
 * BASELINE: the totals now. Before leg w3-askoff (2026-12-11): good 28, pointer 0,
 * fallback 48, wrong-answer 3, wrong-command 1, wrong-action 0. After its model-off
 * answers (phase 2, `askOff.ts`): below. A later leg raises `good` (and `pointer`)
 * and lowers the rest; the assertion is exact so a change in either direction is seen.
 */
const BASELINE: Record<Verdict, number> = {
  good: 73,
  pointer: 2,
  fallback: 2,
  "wrong-answer": 1,
  "wrong-command": 2,
  "wrong-action": 0,
};

type Row = { item: OffItem; verdict: Verdict; got: string; mode: CallMode; outcome: string | null };

let paths: PathDoc[] = [];
const rows: Row[] = [];

beforeAll(async () => {
  paths = await loadAllPacks("en");
  await i18n.changeLanguage("en");
});

afterEach(() => {
  setAskNextAnswerer(null);
  __setAskToolsForTests(null, null);
  __resetAskStoreForTests();
  __resetAskOffForTests();
});

/** The router's call for the sentence, read before the chain runs (a receipt does not name its tool). */
function routedCall(text: string): ToolCall | null {
  const table = commandTableFor("en");
  const facts = askCommandFacts();
  if (!table || !facts) return null;
  const routed = routeCommand(text.trim(), table, facts);
  if (routed.kind === "call") return routed.call;
  if (routed.kind === "which" && routed.choices.length === 1) return routed.choices[0].call;
  return null;
}

function runItem(item: OffItem): Row {
  __resetAskStoreForTests();
  const world = offWorld(item.situation, paths);
  __setAskToolsForTests(world.host, world.ctx);
  setAskNextAnswerer(null);
  const unplug = setAskNextAnswerer(typedRuleAnswerer(() => "en"));
  const unregister = registerAskSender((q) => void answerAsk(q, i18n.t.bind(i18n), () => "", "en"));
  try {
    const routed = routedCall(item.text);
    const before = world.host.changes().length;
    const outcome = answerTyped(item.text, "en");
    const changes = world.host.changes().slice(before);
    const turns = getAskState().turns;
    const judged = judge(item, turns, changes, routed, paths);
    return { item, outcome, ...judged };
  } finally {
    unregister();
    unplug();
  }
}

function expectText(item: OffItem): string {
  const e = item.expect;
  switch (e.kind) {
    case "command":
      return `command ${e.tool}${e.args ? JSON.stringify(e.args) : ""}${e.noTool ? " (no such tool)" : ""}`;
    case "help":
      return `help ${e.id}`;
    case "path":
      return `path ${typeof e.path === "string" ? e.path : e.path.join("|")}${e.step ? `/${e.step}` : ""}`;
    case "card":
      return `card ${typeof e.shape === "string" ? e.shape : e.shape.join("|")}`;
    case "fallback":
      return "fallback";
    case "yours":
      return `yours ${e.item}`;
  }
}

function totals(list: readonly Row[]): Record<Verdict, number> {
  const out = Object.fromEntries(VERDICTS.map((v) => [v, 0])) as Record<Verdict, number>;
  for (const r of list) out[r.verdict] += 1;
  return out;
}

const cell = (s: string) => s.replace(/\|/g, "\\|").replace(/\n/g, " ");

function report(list: readonly Row[]): string {
  const lines: string[] = [];
  lines.push("# Ask with the coach model Off: evaluation, after (leg w3-askoff)");
  lines.push("");
  lines.push(
    "Generated by `src/containers/coach/askOffEval.test.ts` (`ASKOFF_REPORT=<path> npx vitest run src/containers/coach/askOffEval.test.ts`). " +
      "The set is `src/coach/ask/offEval/set.en.json`, the world `offEval/world.ts`, the judge `offEval/classify.ts`. " +
      "Mode: `ran` (a call ran at once), `proposed` (one press), `choice` (offered among choices), `none`.",
  );
  lines.push("");
  const all = totals(list);
  lines.push("## Totals");
  lines.push("");
  lines.push(`| | n | ${VERDICTS.join(" | ")} |`);
  lines.push(`|---|---|${VERDICTS.map(() => "---").join("|")}|`);
  lines.push(`| all | ${list.length} | ${VERDICTS.map((v) => all[v]).join(" | ")} |`);
  for (const kind of ["command", "help", "path", "card", "fallback", "yours"]) {
    const some = list.filter((r) => r.item.expect.kind === kind);
    const t = totals(some);
    lines.push(`| expect ${kind} | ${some.length} | ${VERDICTS.map((v) => t[v]).join(" | ")} |`);
  }
  for (const source of ["review", "player", "trap"]) {
    const some = list.filter((r) => r.item.source === source);
    const t = totals(some);
    lines.push(`| from ${source} | ${some.length} | ${VERDICTS.map((v) => t[v]).join(" | ")} |`);
  }
  for (const sit of ["today", "sessionReady", "sessionResult", "pathPage", "stepPage", "metronome"]) {
    const some = list.filter((r) => r.item.situation === sit);
    const t = totals(some);
    lines.push(`| in ${sit} | ${some.length} | ${VERDICTS.map((v) => t[v]).join(" | ")} |`);
  }
  lines.push("");
  lines.push("## Items");
  lines.push("");
  lines.push("| id | situation | text | expect | got (short) | mode | verdict |");
  lines.push("|---|---|---|---|---|---|---|");
  for (const r of list) {
    lines.push(`| ${r.item.id} | ${r.item.situation} | ${cell(r.item.text)} | ${cell(expectText(r.item))} | ${cell(r.got)} | ${r.mode} | **${r.verdict}** |`);
  }
  lines.push("");
  return lines.join("\n");
}

describe("Ask with the coach model Off (BASELINE ratchet)", () => {
  it("the set is well formed: unique ids, every situation known, the reviewers' phrases there", () => {
    const ids = new Set(ITEMS.map((i) => i.id));
    expect(ids.size).toBe(ITEMS.length);
    expect(ITEMS.length).toBeGreaterThanOrEqual(70);
    for (const phrase of ["what next", "this is too fast", "what is a triad", "my fingers hurt", "start", "60 bpm", "loop bar 3", "slower"]) {
      expect(ITEMS.some((i) => i.text === phrase)).toBe(true);
    }
  });

  it("runs every item through the real chain and holds today's totals", () => {
    rows.length = 0;
    for (const item of ITEMS) rows.push(runItem(item));
    const out = process.env.ASKOFF_REPORT;
    if (out) writeFileSync(out, report(rows));
    expect(totals(rows)).toEqual(BASELINE);
  });
});
