/**
 * Every call the frontend makes that starts work on the model's worker is
 * marked (leg adv10, review adv10 E): a generation, a load or an unload that
 * is not marked would let a check that waited behind it count as slow. Read
 * from the sources, so a new unmarked caller fails here.
 */
import { readdirSync, readFileSync, statSync } from "node:fs";
import { join, relative } from "node:path";
import { describe, expect, it } from "vitest";

const SRC = join(process.cwd(), "src");

function* sources(dir: string): Generator<string> {
  for (const name of readdirSync(dir)) {
    const path = join(dir, name);
    if (statSync(path).isDirectory()) yield* sources(path);
    else if (/\.(ts|tsx)$/.test(name) && !/\.test\.(ts|tsx)$/.test(name) && !/^ipc(\.\w+)?\.ts$/.test(name)) yield path;
  }
}

describe("every call that starts work on the worker is marked (workerActivity)", () => {
  it("coachGenerate, loadCoachModel and unloadCoachModel are only ever called inside workerJob", () => {
    const unmarked: string[] = [];
    let marked = 0;
    for (const path of sources(SRC)) {
      const text = readFileSync(path, "utf8");
      for (const m of text.matchAll(/\b(coachGenerate|loadCoachModel|unloadCoachModel)\(/g)) {
        const line = text.slice(text.lastIndexOf("\n", m.index) + 1, text.indexOf("\n", m.index));
        if (/^\s*(\/\/|\*)/.test(line) || /\bfunction\s+(coachGenerate|loadCoachModel|unloadCoachModel)\b/.test(line)) continue;
        const before = text.slice(Math.max(0, (m.index ?? 0) - 40), m.index);
        if (/workerJob\("(tip|drill|greeting|report|summary|chat|load|unload)",\s*$/.test(before)) marked += 1;
        else unmarked.push(`${relative(SRC, path)}: ${line.trim()}`);
      }
    }
    expect(unmarked).toEqual([]);
    // tips, drill lines, the summary, two reports, a load, an unload
    expect(marked).toBeGreaterThanOrEqual(7);
  });
});
