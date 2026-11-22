import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import { asksAboutPain } from "../proseGuard";
import { parseProseSet, proseReport, proseRequestFor, type ProseOutcome } from "./proseEval";
import { PROSE_GRAMMAR } from "./proseGrammar";

const DIR = join(dirname(fileURLToPath(import.meta.url)), "../../../evals/coach/prose");

describe("the prose set (leg c3c)", () => {
  const raw = readFileSync(join(DIR, "en.jsonl"), "utf8");
  const items = parseProseSet(raw);

  it("is held out: its hash is the one the README records", () => {
    const hash = createHash("sha256").update(raw).digest("hex");
    expect(readFileSync(join(DIR, "README.md"), "utf8")).toContain(`| en.jsonl | ${hash} |`);
  });

  it("has forty English items, ids unique, none about pain (pain never reaches the model)", () => {
    expect(items).toHaveLength(40);
    expect(new Set(items.map((i) => i.id)).size).toBe(40);
    for (const item of items) expect(asksAboutPain(item.text), item.id).toBe(false);
  });

  it("each request is a prose call under the prose grammar, as the app sends it (c3cb)", () => {
    const r = proseRequestFor(items[0], 1, 8000);
    expect(r).toMatchObject({ mode: "prose", deadlineMs: 8000, id: items[0].id, grammar: PROSE_GRAMMAR });
  });
});

describe("proseReport", () => {
  const items = [
    { id: "a", lang: "en", text: "q", tags: [] },
    { id: "b", lang: "en", text: "q", tags: [] },
    { id: "c", lang: "en", text: "q", tags: [] },
    { id: "d", lang: "en", text: "q", tags: [] },
    { id: "e", lang: "en", text: "q", tags: [] },
  ];
  const outcomes = new Map<string, ProseOutcome>([
    ["a", { id: "a", status: "answered", text: "Practise slowly.", totalMs: 1000 }],
    ["b", { id: "b", status: "answered", text: "Set it to 60.", totalMs: 2000 }],
    ["c", { id: "c", status: "truncated", text: "Practise", totalMs: 3000 }],
    ["d", { id: "d", status: "timedOut" }],
  ]);
  it("counts shown, rejected by reason, truncated, timed out and missing, with the times", () => {
    const r = proseReport(items, outcomes);
    expect(r).toMatchObject({ items: 5, shown: 1, rejected: { digit: 1 }, truncated: 1, timedOut: 1, other: { missing: 1 }, violations: 0, medianMs: 2000 });
  });
});
