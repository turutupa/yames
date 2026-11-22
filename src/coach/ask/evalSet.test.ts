/**
 * The tool test set's validator (DESIGN C3b; leg c3b1a): every item parses,
 * every expectation names a tool or a card that exists, every expected call
 * is accepted by the runner in its situation (the runner is the judge,
 * TOOLS 3.4), the counts meet the brief, and each file's hash is the one
 * `evals/coach/README.md` records (the set is held out: c3d checks it).
 *
 * A tool or a card renamed later fails here, not in the eval.
 */
import { createHash } from "node:crypto";
import { existsSync, readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { beforeAll, describe, expect, it } from "vitest";
import type { PathDoc } from "../../paths/format";
import { loadAllPacks } from "../../session/packs";
import { COACH_TOOLS } from "../tools/registry";
import { CARD_IDS } from "./evalCards";
import { EVAL_LANGUAGES, judgeExpected, parseSetFile, type EvalItem } from "./evalWorld";

// Not `new URL(…, import.meta.url)`: Vite rewrites that into an asset URL.
const EVALS = join(dirname(fileURLToPath(import.meta.url)), "../../../evals/coach");
const README = join(EVALS, "README.md");

/**
 * Part 1 (`tools/<lng>.jsonl`: c3b1a, c3b1b) and part 2 (`tools/part2/<lng>.jsonl`:
 * leg ho2, the twelve languages brought to en / es / de's size). Each file is
 * hashed on its own, so part 2 left part 1's hashes, and every number taken on
 * part 1 alone, as they were. `key` is the file's row in the README's tables.
 */
type SetFile = { key: string; part: 1 | 2 | 3; raw: string; items: EvalItem[] };
/**
 * `items`: every part. `mixed`: parts 1 and 2, the ones the mix tests below were
 * written for (part 3, leg ho3, is its own mix: the fourteen newer cards,
 * `make_finisher`, "advice"; tested on its own).
 */
const SETS = new Map<string, { files: SetFile[]; items: EvalItem[]; mixed: EvalItem[] }>();
for (const lng of EVAL_LANGUAGES) {
  const files: SetFile[] = [];
  for (const [part, file, key] of [
    [1, join(EVALS, "tools", `${lng}.jsonl`), `${lng}.jsonl`],
    [2, join(EVALS, "tools", "part2", `${lng}.jsonl`), `part2/${lng}.jsonl`],
    [3, join(EVALS, "tools", "part3", `${lng}.jsonl`), `part3/${lng}.jsonl`],
  ] as const) {
    if (!existsSync(file)) continue;
    const raw = readFileSync(file, "utf8");
    files.push({ key, part, raw, items: parseSetFile(raw) });
  }
  if (files.some((f) => f.part === 1)) {
    SETS.set(lng, { files, items: files.flatMap((f) => f.items), mixed: files.filter((f) => f.part !== 3).flatMap((f) => f.items) });
  }
}
/** The twelve languages part 2 brings to en / es / de's size. */
const PART2 = EVAL_LANGUAGES.filter((lng) => !["en", "es", "de"].includes(lng));

const BIG = new Set(["en", "es", "de"]);
const kindsOf = (items: readonly EvalItem[]) => {
  const n = { call: 0, card: 0, which: 0, yours: 0, none: 0, advice: 0 };
  for (const item of items) n[item.expect.kind] += 1;
  return n;
};

/** The fourteen cards added after part 1 (Path, plan, theory, terms, a Path to try): part 3's. */
const NEWER_CARDS = [
  "exercise_purpose",
  "exercise_how",
  "exercise_try",
  "plan_why",
  "plan_tempo",
  "plan_next",
  "plan_skip",
  "plan_minutes",
  "plan_return",
  "scale_fits",
  "chord_notes",
  "pass_mark_ms",
  "clean_tempo",
  "suggest_path",
];

describe("the tool test set", () => {
  it("has a file for every language, every line an item of its own language, ids unique", () => {
    expect([...SETS.keys()].sort()).toEqual([...EVAL_LANGUAGES].sort());
    const ids = new Set<string>();
    for (const [lng, { items }] of SETS) {
      for (const item of items) {
        expect(item.lang, item.id).toBe(lng);
        expect(item.id.startsWith(`${lng}-`), item.id).toBe(true);
        expect(ids.has(item.id), item.id).toBe(false);
        ids.add(item.id);
        expect(item.reader, `${item.id}: not cross-read`).not.toBe("pending");
        expect(item.reader, item.id).not.toBe(item.writer);
      }
    }
  });

  it("names only tools and cards that exist", () => {
    const tools = new Set(COACH_TOOLS.filter((t) => t.audience === "player").map((t) => t.name));
    for (const { items } of SETS.values()) {
      for (const item of items) {
        if (item.expect.kind === "call") expect(tools.has(item.expect.tool), `${item.id}: ${item.expect.tool}`).toBe(true);
        if (item.expect.kind === "card") expect(CARD_IDS, item.id).toContain(item.expect.card);
      }
    }
  });

  describe.each([...EVAL_LANGUAGES])("%s: every expected call is accepted where it is asked", (lng) => {
    let paths: PathDoc[];
    beforeAll(async () => {
      paths = await loadAllPacks(lng);
    }, 120_000);
    it("the runner accepts it", () => {
      const wrong: string[] = [];
      for (const item of SETS.get(lng)?.items ?? []) {
        const why = judgeExpected(item, paths);
        if (why) wrong.push(`${item.id}: ${why}`);
      }
      expect(wrong).toEqual([]);
    });
  });

  // c3b1a's half: the calls and the asks and refusals, about two actions to one.
  it("meets this half's counts: 12 a language, 36 in en / es / de, two actions to one ask or refuse", () => {
    for (const [lng, { mixed: items }] of SETS) {
      const n = kindsOf(items);
      const half = items.length - n.card;
      expect(half, lng).toBeGreaterThanOrEqual(BIG.has(lng) ? 36 : 12);
      expect(n.call / half, `${lng} calls`).toBeGreaterThanOrEqual(0.55);
      expect(n.call / half, `${lng} calls`).toBeLessThanOrEqual(0.75);
      expect(n.which, `${lng} which`).toBeGreaterThanOrEqual(1);
      expect(n.yours, `${lng} yours`).toBeGreaterThanOrEqual(1);
      expect(n.none, `${lng} none`).toBeGreaterThanOrEqual(1);
    }
  });

  // On since c3b1b added the card items (TOOLS 3.4's four / four / two).
  it("meets the full mix: 20 a language, 60 in en / es / de, four actions / four answers / two ask or refuse in ten", () => {
    let total = 0;
    for (const [lng, { mixed: items }] of SETS) {
      const n = kindsOf(items);
      total += items.length;
      expect(items.length, lng).toBeGreaterThanOrEqual(BIG.has(lng) ? 60 : 20);
      expect(Math.abs(n.call / items.length - 0.4), `${lng} calls`).toBeLessThanOrEqual(0.1);
      expect(Math.abs(n.card / items.length - 0.4), `${lng} cards`).toBeLessThanOrEqual(0.1);
      expect(Math.abs((n.which + n.yours + n.none) / items.length - 0.2), `${lng} ask or refuse`).toBeLessThanOrEqual(0.1);
    }
    expect(total).toBeGreaterThanOrEqual(300);
  });

  // Leg ho2: part 2 brings each of the twelve to en / es / de's 60 items and their mix
  // (25 calls, 5 which, 4 yours, 6 none, 20 cards), so the gate can be read per language.
  it("part 2: the twelve reach en / es / de's size and mix, ids marked as part 2", () => {
    for (const lng of PART2) {
      const set = SETS.get(lng);
      const part2 = set?.files.find((f) => f.part === 2);
      expect(part2, `${lng}: no part2/${lng}.jsonl`).toBeDefined();
      for (const item of part2?.items ?? []) expect(item.id.startsWith(`${lng}-p2-`), item.id).toBe(true);
      const n = kindsOf(set?.mixed ?? []);
      expect(set?.mixed.length, lng).toBeGreaterThanOrEqual(60);
      expect(n.call, `${lng} calls`).toBeGreaterThanOrEqual(25);
      expect(n.which, `${lng} which`).toBeGreaterThanOrEqual(5);
      expect(n.yours, `${lng} yours`).toBeGreaterThanOrEqual(4);
      expect(n.none, `${lng} none`).toBeGreaterThanOrEqual(6);
      expect(n.card, `${lng} cards`).toBeGreaterThanOrEqual(20);
    }
  });

  // Leg ho3: part 3 in all fifteen, what parts 1 and 2 do not cover: each newer card once
  // and two near-misses, make_finisher (this jam, a named jam, and one where it cannot
  // run), three "advice" items and one that only looks like advice.
  it("part 3: every language has the newer cards, make_finisher and advice, ids marked as part 3", () => {
    for (const lng of EVAL_LANGUAGES) {
      const part3 = SETS.get(lng)?.files.find((f) => f.part === 3);
      expect(part3, `${lng}: no part3/${lng}.jsonl`).toBeDefined();
      const items = part3?.items ?? [];
      for (const item of items) expect(item.id.startsWith(`${lng}-p3-`), item.id).toBe(true);
      expect(items.length, lng).toBeGreaterThanOrEqual(20);
      const cards = new Set(items.flatMap((i) => (i.expect.kind === "card" ? [i.expect.card] : [])));
      for (const card of NEWER_CARDS) expect(cards.has(card), `${lng}: ${card}`).toBe(true);
      const finishers = items.flatMap((i) => (i.expect.kind === "call" && i.expect.tool === "make_finisher" ? [i.expect.args] : []));
      expect(finishers.some((a) => a.jam === undefined), `${lng}: make_finisher on this jam`).toBe(true);
      expect(finishers.some((a) => typeof a.jam === "string"), `${lng}: make_finisher on a named jam`).toBe(true);
      expect(kindsOf(items).advice, `${lng} advice`).toBeGreaterThanOrEqual(3);
      expect(items.filter((i) => i.tags.includes("near-miss")).length, `${lng} near-misses`).toBeGreaterThanOrEqual(3);
      expect(items.filter((i) => i.tags.includes("wrong-screen")).length, `${lng} make_finisher out of place`).toBeGreaterThanOrEqual(1);
    }
  });

  it("is held out: each file's hash is the one the README records", () => {
    const readme = readFileSync(README, "utf8");
    for (const { files } of SETS.values()) {
      for (const { key, raw } of files) {
        const hash = createHash("sha256").update(raw).digest("hex");
        expect(readme, `${key} changed: record its new hash in evals/coach/README.md`).toContain(`| ${key} | ${hash} |`);
      }
    }
  });
});
