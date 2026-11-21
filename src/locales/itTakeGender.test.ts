/**
 * Italian Ask says "il take" (masculine, as the loanword is used in the rest
 * of the file, about a hundred times), never "la take" beside it (pol3a: the
 * relay's note on the Italian Take gender).
 */
import { describe, expect, it } from "vitest";
import ask from "./it/ask.json";

function strings(node: unknown, out: string[] = []): string[] {
  if (typeof node === "string") out.push(node);
  else if (node && typeof node === "object") for (const v of Object.values(node)) strings(v, out);
  return out;
}

describe("it/ask.json: one gender for Take", () => {
  it("no feminine article or adjective with take", () => {
    const feminine = /\b(la|una|della|nella|alla|dalla|le|delle|nelle|alle|dalle|tue|questa|ultima)\s+take\b|\btake\b[^.!?]{0,20}\b(segnata|superata|stata)\b/i;
    expect(strings(ask).filter((s) => feminine.test(s))).toEqual([]);
  });
});
