import { describe, expect, it } from "vitest";
import { estimateTokens } from "../context";
import { PROSE_CONTEXT_TOKENS, PROSE_OUTPUT_TOKENS, PROSE_PREFIX_TOKENS, proseContext, prosePrefix } from "./prosePrompt";

describe("the prose prompt (leg c3c)", () => {
  it("has a prefix byte-identical turn to turn, within its budget, with no date or time in it", () => {
    const first = prosePrefix();
    const realNow = Date.now;
    try {
      Date.now = () => realNow() + 86_400_000;
      expect(prosePrefix()).toBe(first);
    } finally {
      Date.now = realNow;
    }
    expect(estimateTokens(first)).toBeLessThanOrEqual(PROSE_PREFIX_TOKENS);
    expect(PROSE_PREFIX_TOKENS).toBe(900);
    expect(first).not.toMatch(/\p{Nd}/u);
  });

  it("asks for the rules the guard holds", () => {
    const p = prosePrefix();
    expect(p).toContain("At most three short sentences, the answer first");
    expect(p).toContain("no numbers or digits, no note names, no chord names");
    expect(p).toContain("Say nothing about how this player plays");
    expect(p).toContain("Nothing about tuning");
  });

  it("puts the passage in the context, cut to 450, and nothing without one", () => {
    expect(proseContext(null)).toBe("");
    expect(proseContext("  ")).toBe("");
    expect(proseContext("Keep the wrist loose.")).toContain("Keep the wrist loose.");
    const long = proseContext("word ".repeat(3000));
    expect(estimateTokens(long)).toBeLessThanOrEqual(PROSE_CONTEXT_TOKENS);
    expect(long.endsWith("…")).toBe(true);
    expect(PROSE_OUTPUT_TOKENS).toBe(96);
  });
});
