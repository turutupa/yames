/**
 * Every call the frontend makes that starts work on the model's worker is
 * marked (leg adv10, review adv10 E): a generation, a load or an unload that
 * is not marked would let a check that waited behind it count as slow. Read
 * from the sources, so a new unmarked caller fails here.
 */
import { readdirSync, readFileSync, statSync } from "node:fs";
import { join, relative } from "node:path";
import { describe, expect, it, vi } from "vitest";
import { __resetWorkerActivityForTests, onWorkerFree, WORKER_HOLD_CEILING_MS, workerBusy, workerCall, workerHeld, workerJob } from "./workerActivity";

const SRC = join(process.cwd(), "src");

function* sources(dir: string): Generator<string> {
  for (const name of readdirSync(dir)) {
    const path = join(dir, name);
    if (statSync(path).isDirectory()) yield* sources(path);
    else if (/\.(ts|tsx)$/.test(name) && !/\.test\.(ts|tsx)$/.test(name) && !/^ipc(\.\w+)?\.ts$/.test(name)) yield path;
  }
}

/**
 * The source with every comment (line, block, JSDoc) and the inside of every
 * string, template text and regex literal blanked to spaces, so offsets and
 * line breaks stay where they were. Code inside a template's `${ }` is kept.
 * A name mentioned in a comment or a string is not a call.
 */
function codeOnly(src: string): string {
  const out = src.split("");
  const blank = (from: number, to: number) => {
    for (let k = from; k < to; k++) if (out[k] !== "\n") out[k] = " ";
  };
  // Brace depth of each open `${`, so its `}` returns to the template.
  const templates: number[] = [];
  let depth = 0;
  let last = ""; // the last significant code character, for telling a regex from a division
  let i = 0;
  const n = src.length;
  const scanTemplate = () => {
    // at the first character of template text; stops after the closing ` or after `${`
    const start = i;
    while (i < n) {
      if (src[i] === "\\") { i += 2; continue; }
      if (src[i] === "`") { blank(start, i); i += 1; last = "`"; return; }
      if (src[i] === "$" && src[i + 1] === "{") { blank(start, i); i += 2; templates.push(depth); depth += 1; last = "{"; return; }
      i += 1;
    }
    blank(start, n);
  };
  while (i < n) {
    const c = src[i];
    const d = src[i + 1];
    if (c === "/" && d === "/") {
      const end = src.indexOf("\n", i);
      const stop = end < 0 ? n : end;
      blank(i, stop);
      i = stop;
    } else if (c === "/" && d === "*") {
      const end = src.indexOf("*/", i + 2);
      const stop = end < 0 ? n : end + 2;
      blank(i, stop);
      i = stop;
    } else if (c === '"' || c === "'") {
      let j = i + 1;
      while (j < n && src[j] !== c && src[j] !== "\n") j += src[j] === "\\" ? 2 : 1;
      blank(i + 1, j);
      i = j + 1;
      last = c;
    } else if (c === "`") {
      i += 1;
      scanTemplate();
    } else if (c === "/" && (last === "" || /[(,=:[!&|?{};+\-*%<>~^]/.test(last))) {
      // a regex literal
      let j = i + 1;
      let inClass = false;
      while (j < n && src[j] !== "\n") {
        if (src[j] === "\\") { j += 2; continue; }
        if (src[j] === "[") inClass = true;
        else if (src[j] === "]") inClass = false;
        else if (src[j] === "/" && !inClass) break;
        j += 1;
      }
      blank(i + 1, j);
      i = j + 1;
      last = "/";
    } else {
      if (c === "{") depth += 1;
      else if (c === "}") {
        depth -= 1;
        if (templates.length > 0 && templates[templates.length - 1] === depth) {
          templates.pop();
          i += 1;
          scanTemplate();
          continue;
        }
      }
      if (!/\s/.test(c)) last = c;
      i += 1;
    }
  }
  return out.join("");
}

describe("codeOnly", () => {
  it("blanks comments and strings, keeps code and offsets", () => {
    const src = [
      "/** The loader: `loadCoachModel(\"router\")` in flight. */",
      "// unloadCoachModel()",
      "const a = \"coachGenerate(x)\"; /* loadCoachModel() */",
      "const b = `x ${loadCoachModel(t)} unloadCoachModel()`;",
      "const r = /coachGenerate\\(/; workerJob(\"load\", loadCoachModel(tier));",
    ].join("\n");
    const code = codeOnly(src);
    expect(code.length).toBe(src.length);
    expect(code.split("\n").length).toBe(5);
    const calls = [...code.matchAll(/\b(coachGenerate|loadCoachModel|unloadCoachModel)\(/g)].map((m) => m.index);
    expect(calls).toEqual([src.indexOf("loadCoachModel(t)"), src.indexOf("loadCoachModel(tier)")]);
  });
});

describe("every call that starts work on the worker is marked (workerActivity)", () => {
  it("coachGenerate, loadCoachModel and unloadCoachModel are only ever called inside workerJob", () => {
    const unmarked: string[] = [];
    let marked = 0;
    for (const path of sources(SRC)) {
      const text = readFileSync(path, "utf8");
      // Comments and strings are not calls: match on the code alone, read
      // the marker and the reported line from the source as written.
      for (const m of codeOnly(text).matchAll(/\b(coachGenerate|loadCoachModel|unloadCoachModel)\(/g)) {
        const line = text.slice(text.lastIndexOf("\n", m.index) + 1, text.indexOf("\n", m.index));
        if (/\bfunction\s+(coachGenerate|loadCoachModel|unloadCoachModel)\b/.test(line)) continue;
        const before = text.slice(Math.max(0, (m.index ?? 0) - 40), m.index);
        if (/workerJob\("(tip|drill|greeting|report|summary|chat|load|unload)",\s*$/.test(before)) marked += 1;
        else unmarked.push(`${relative(SRC, path)}: ${line.trim()}`);
      }
    }
    expect(unmarked).toEqual([]);
    // tips, drill lines, the summary, two reports, a load, an unload
    expect(marked).toBeGreaterThanOrEqual(7);
  });

  it("leg advw: coachGenerate holds the worker on Rust's own call, before its timer is raced", () => {
    const ipc = readFileSync(join(SRC, "ipc.ts"), "utf8");
    expect(ipc).toMatch(/const call = workerCall\(kind, invoke<string>\("coach_generate"/);
  });
});

describe("what holds the worker now (leg advw: a waiting Ask turn reads it)", () => {
  const settle = async () => {
    for (let i = 0; i < 5; i++) await Promise.resolve();
  };

  it("a job holds it until it settles, a Rust call until Rust returns; the free listener runs when the last lets go", async () => {
    __resetWorkerActivityForTests();
    expect(workerHeld()).toBe(false);
    let freed = 0;
    const off = onWorkerFree(() => (freed += 1));
    let tip: (s: string) => void = () => {};
    void workerJob("tip", new Promise<string>((resolve) => (tip = resolve)));
    expect(workerHeld()).toBe(true);
    let rust: (s: string) => void = () => {};
    void workerCall("report", new Promise<string>((resolve) => (rust = resolve)));
    tip("a tip");
    await settle();
    expect(workerHeld()).toBe(true);
    expect(freed).toBe(0);
    rust("a report");
    await settle();
    expect(workerHeld()).toBe(false);
    expect(freed).toBe(1);
    off();
    __resetWorkerActivityForTests();
  });

  it("a rejection lets go too, and is passed through unchanged", async () => {
    __resetWorkerActivityForTests();
    const call = workerCall("summary", Promise.reject(new Error("boom")));
    expect(workerHeld()).toBe(true);
    await expect(call).rejects.toThrow("boom");
    await settle();
    expect(workerHeld()).toBe(false);
  });

  it("a test double that returns nothing is passed through and holds nothing", () => {
    __resetWorkerActivityForTests();
    expect(workerCall("report", undefined as unknown as Promise<string>)).toBeUndefined();
    expect(workerHeld()).toBe(false);
  });

  it("review advw finding 1: a hold that never lets go (a wedged decode) stops counting at the ceiling; the record counts again after the window", async () => {
    vi.useFakeTimers();
    try {
      __resetWorkerActivityForTests();
      let freed = 0;
      const off = onWorkerFree(() => (freed += 1));
      // A report whose Rust call never returns; the frontend's own race settled at its 8 s.
      void workerCall("report", new Promise<string>(() => {}));
      await workerJob("report", Promise.reject(new Error("coach_generate_timeout"))).catch(() => null);
      expect(workerHeld()).toBe(true);
      await vi.advanceTimersByTimeAsync(WORKER_HOLD_CEILING_MS - 1);
      expect(workerHeld()).toBe(true);
      expect(workerBusy()).toBe(true);
      await vi.advanceTimersByTimeAsync(1);
      expect(workerHeld()).toBe(false);
      expect(freed).toBe(1);
      // The hold is gone; the busy window from the frontend's settle ran out long ago.
      expect(workerBusy()).toBe(false);
      off();
    } finally {
      vi.useRealTimers();
      __resetWorkerActivityForTests();
    }
  });

  it("the other side: a hold that lets go before the ceiling leaves no timer behind", async () => {
    vi.useFakeTimers();
    try {
      __resetWorkerActivityForTests();
      await workerCall("report", Promise.resolve("a report"));
      await vi.advanceTimersByTimeAsync(0);
      expect(workerHeld()).toBe(false);
      expect(vi.getTimerCount()).toBe(0);
    } finally {
      vi.useRealTimers();
      __resetWorkerActivityForTests();
    }
  });
});
