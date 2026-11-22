/**
 * pg1 review LOW 5: `namedBy`'s title index is kept per list and per title
 * reader, so one list read through two readers is matched by each one's titles.
 */
import { describe, expect, it } from "vitest";
import { namedBy } from "./choicePrompt";

describe("namedBy's index (pg1 review LOW 5)", () => {
  it("one list, two readers: each is matched by its own titles", () => {
    const items = [
      { title: "Alternate picking", alias: "Spider walk" },
      { title: "Legato runs", alias: "Hammer drill" },
    ] as const;
    const byTitle = (x: (typeof items)[number]) => x.title;
    const byAlias = (x: (typeof items)[number]) => x.alias;
    expect(namedBy("open legato runs", items, byTitle)).toEqual([items[1]]);
    // The same array again, another reader: not the first reader's index.
    expect(namedBy("open spider walk", items, byAlias)).toEqual([items[0]]);
    expect(namedBy("open spider walk", items, byTitle)).toEqual([]);
    expect(namedBy("open legato runs", items, byAlias)).toEqual([]);
  });
});
