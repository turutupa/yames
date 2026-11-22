/**
 * The router's training files as committed (leg c3d1; brief items 1, 2, 5):
 *
 * - **Leakage**: no training or validation text, in a language, is the same as
 *   a held-out item's once normalised, or within an edit distance of 3 of one;
 *   and the held-out files still have the hashes `evals/coach/README.md` records.
 * - **Every answer is the runner's**: each call is accepted in its situation,
 *   each "which" is the runner's several matches, each "wrong screen" its
 *   refusal; numbers in an answer are numbers in the text; a relative tempo
 *   request carries no number.
 * - **Every rendered completion is one the grammar and `checkCall` accept.**
 * - The size, the share per language and the validation split.
 */
import { createHash } from "node:crypto";
import { existsSync, readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { beforeAll, describe, expect, it } from "vitest";
import type { PathDoc } from "../../paths/format";
import { loadAllPacks } from "../../session/packs";
import { COACH_TOOLS } from "../tools/registry";
import { checkCall } from "../tools/run";
import { EVAL_LANGUAGES, effectOf, parseSetFile } from "../ask/evalWorld";
import { gbnfToRegExp } from "./gbnf";
import { FACT_CARDS } from "../ask/intents";
import { ALREADY, NO_JAM, WRONG_SCREEN, judgeCard } from "./generate";
import { namedFacts, type NamedFacts } from "../ask/choicePrompt";
import { commandTableFor } from "../ask/commandTable";
import { intentById } from "./intents";
import { LeakGuard } from "./leakage";
import { renderRecord, type TrainRecord } from "./render";

const EVALS = join(dirname(fileURLToPath(import.meta.url)), "../../../evals/coach");
const readJsonl = (file: string): TrainRecord[] =>
  existsSync(file)
    ? readFileSync(file, "utf8")
        .split("\n")
        .filter((l) => l.trim())
        .map((l) => JSON.parse(l) as TrainRecord)
    : [];
const TRAIN = readJsonl(join(EVALS, "train", "train.jsonl"));
const VALIDATION = readJsonl(join(EVALS, "train", "validation.jsonl"));
const ALL = [...TRAIN, ...VALIDATION];

describe("the training files", () => {
  it("never come near the held-out set (normalised equality or edit distance <= 3, same language)", () => {
    const readme = readFileSync(join(EVALS, "README.md"), "utf8");
    const guard = new LeakGuard();
    for (const lng of EVAL_LANGUAGES) {
      const raw = readFileSync(join(EVALS, "tools", `${lng}.jsonl`));
      const hash = createHash("sha256").update(raw).digest("hex");
      expect(readme, `${lng}.jsonl changed`).toContain(`| ${lng}.jsonl | ${hash} |`);
      for (const item of parseSetFile(raw.toString("utf8"))) guard.add(lng, item.text);
      expect(guard.size(lng), lng).toBeGreaterThan(0);
      // Parts 2 (leg ho2) and 3 (leg ho3), each hashed on its own row: guarded the same way.
      for (const part of ["part2", "part3"]) {
        const file = join(EVALS, "tools", part, `${lng}.jsonl`);
        if (!existsSync(file)) continue;
        const rawN = readFileSync(file);
        expect(readme, `${part}/${lng}.jsonl changed`).toContain(`| ${part}/${lng}.jsonl | ${createHash("sha256").update(rawN).digest("hex")} |`);
        for (const item of parseSetFile(rawN.toString("utf8"))) guard.add(lng, item.text);
      }
    }
    const leaks = ALL.filter((r) => guard.leak(r.language, r.text) !== null).map((r) => `${r.id}: ${r.text}`);
    expect(leaks).toEqual([]);
  });

  it("are 8,000 to 15,000 records, at least 300 a language, with a 5% validation split stratified by language and kind", () => {
    expect(ALL.length).toBeGreaterThanOrEqual(8000);
    expect(ALL.length).toBeLessThanOrEqual(15000);
    const ids = new Set<string>();
    for (const r of ALL) {
      expect(ids.has(r.id), r.id).toBe(false);
      ids.add(r.id);
    }
    for (const lng of EVAL_LANGUAGES) {
      const mine = ALL.filter((r) => r.language === lng);
      expect(mine.length, lng).toBeGreaterThanOrEqual(300);
      for (const kind of ["call", "which", "yours", "none"]) {
        const n = mine.filter((r) => r.kind === kind).length;
        const v = VALIDATION.filter((r) => r.language === lng && r.kind === kind).length;
        expect(n, `${lng} ${kind}`).toBeGreaterThan(0);
        expect(v, `${lng} ${kind} validation`).toBeGreaterThan(0);
        expect(v / n, `${lng} ${kind} validation share`).toBeLessThan(0.12);
      }
      // Weighted to the decisions the stock models miss: calls well under the held-out set's two in three.
      expect(mine.filter((r) => r.kind === "call").length / mine.length, lng).toBeLessThan(0.5);
      // Cards on (leg c3int), at c3da's 30% (leg c3d2bd), and some card questions are turned away.
      const cards = mine.filter((r) => r.kind === "card").length / mine.length;
      expect(cards, `${lng} card share`).toBeGreaterThan(0.25);
      expect(cards, `${lng} card share`).toBeLessThan(0.35);
      // "which" near the held-out set's share (c3da 5.2), and about 5% advice (c3c's answer).
      expect(mine.filter((r) => r.kind === "which").length / mine.length, `${lng} which share`).toBeLessThan(0.1);
      const advice = mine.filter((r) => r.kind === "advice").length / mine.length;
      expect(advice, `${lng} advice share`).toBeGreaterThan(0.03);
      expect(advice, `${lng} advice share`).toBeLessThan(0.07);
      expect(mine.some((r) => r.tags.includes("card-near")), `${lng} card near-misses`).toBe(true);
      expect(VALIDATION.some((r) => r.language === lng && r.kind === "card"), `${lng} card validation`).toBe(true);
    }
    expect(VALIDATION.length / ALL.length).toBeGreaterThan(0.03);
    expect(VALIDATION.length / ALL.length).toBeLessThan(0.08);
  });

  describe.each([...EVAL_LANGUAGES])("%s", (lng) => {
    let paths: PathDoc[];
    const mine = ALL.filter((r) => r.language === lng);
    beforeAll(async () => {
      paths = await loadAllPacks(lng);
    }, 120_000);

    it("has every answer from the runner, and no number the player did not say", () => {
      const wrong: string[] = [];
      for (const r of mine) {
        const e = r.call ? effectOf(r.call, r.situation, lng, paths, r.world) : null;
        if (r.expect.kind === "call") {
          const ok = e !== null && (e.did !== null || e.refused?.startsWith("notWiredYet:") || (r.tags.includes("already") && ALREADY.test(e.refused ?? "")));
          if (!ok) wrong.push(`${r.id}: not accepted`);
          for (const v of Object.values(r.expect.args)) if (typeof v === "number" && !r.text.includes(String(v))) wrong.push(`${r.id}: ${v} not said`);
          if (r.expect.args.direction !== undefined && (r.expect.args.bpm !== undefined || /\d/.test(r.text))) wrong.push(`${r.id}: a number beside a direction`);
        }
        if (r.expect.kind === "which" && !e?.which) wrong.push(`${r.id}: not several`);
        if (r.tags.includes("wrong-screen") && !WRONG_SCREEN.test(e?.refused ?? "")) wrong.push(`${r.id}: not refused here`);
        if (r.tags.includes("no-jam") && !NO_JAM.test(e?.refused ?? "")) wrong.push(`${r.id}: a jam was there`);
        if (r.tags.includes("withheld") && r.call && r.tools.includes(r.call.tool)) wrong.push(`${r.id}: shown`);
        // A card question: the card's own rule, judged again from the intent (leg c3int).
        if (intentById(r.intent)?.kind === "card" && !r.card) wrong.push(`${r.id}: a card question without its card`);
        if (r.card) {
          const j = judgeCard(r.card.card, r.card.args, r.situation, lng, paths);
          if ("drop" in j || JSON.stringify(j.expect) !== JSON.stringify(r.expect)) wrong.push(`${r.id}: the card's rule says ${JSON.stringify("drop" in j ? j : j.expect)}`);
        }
      }
      expect(wrong).toEqual([]);
    });

    // Leg pg1: a "which" is readable only when the prompt's "… these words name" line for that kind
    // lists two or more, and a call on one name only when it lists one. Measured on c3d2bd's
    // records: 97% of "which" and 99% of calls agree; the rest are run-together CJK names.
    it("states what the words name, so a 'which' can be read: the line agrees with the runner on 85% or more", () => {
      const line: Record<string, [keyof NamedFacts, string]> = {
        play_exercise: ["namedExercises", "exercise"],
        find_edge: ["namedExercises", "exercise"],
        open_step: ["namedSteps", "query"],
        test_out: ["namedSteps", "query"],
        open_path: ["named", "path"],
        set_focus: ["named", "path"],
        follow_path: ["named", "path"],
      };
      const table = commandTableFor(lng);
      let n = 0;
      let agree = 0;
      for (const r of mine) {
        const which = r.call && line[r.call.tool];
        if (!which || typeof r.call!.args[which[1]] !== "string" || (r.expect.kind !== "which" && r.expect.kind !== "call")) continue;
        const count = (namedFacts(r.text, paths, table, r.situation.path)[which[0]] ?? []).length;
        n++;
        if (r.expect.kind === "which" ? count >= 2 : count === 1) agree++;
      }
      expect(n).toBeGreaterThan(20);
      expect(agree / n, `${agree} of ${n}`).toBeGreaterThanOrEqual(0.85);
    }, 120_000);

    it("renders completions the grammar and checkCall accept", () => {
      const bad: string[] = [];
      for (const r of mine) {
        const out = renderRecord(r, paths);
        if (!out.completion.endsWith("<|im_end|>") || !gbnfToRegExp(out.grammar).test(out.answer)) bad.push(`${r.id} grammar: ${out.answer}`);
        const parsed = JSON.parse(out.answer) as { tool?: string; card?: string; args?: unknown };
        if (parsed.tool !== undefined && !checkCall({ tool: parsed.tool, args: parsed.args }, COACH_TOOLS).ok) bad.push(`${r.id} checkCall: ${out.answer}`);
        if (parsed.card !== undefined && !checkCall({ tool: parsed.card, args: parsed.args ?? {} }, FACT_CARDS, "player").ok) bad.push(`${r.id} card: ${out.answer}`);
      }
      expect(bad).toEqual([]);
    }, 300_000);
  });
});
