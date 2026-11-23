import { describe, expect, it } from "vitest";
import fs from "node:fs";
import path from "node:path";

/**
 * Finding 18 (end-to-end run, 2026-11-22): Japanese mixed full-width and
 * half-width question marks ("何を知りたいですか?" beside "…ですか？").
 * Japanese uses the full-width "？" and "！" only. A half-width one is still
 * right where it is not prose: a key's name ("? キー"), or inside a
 * {{placeholder}}.
 */

const dir = path.join(process.cwd(), "src/locales/ja");
const CJK = /[぀-ヿ㐀-䶿一-鿿＀-￯　-〿]/u;

function strings(o: unknown, at: string, out: [string, string][]) {
  if (typeof o === "string") out.push([at, o]);
  else if (o && typeof o === "object") for (const [k, v] of Object.entries(o)) strings(v, at ? `${at}.${k}` : k, out);
}

describe("Japanese question and exclamation marks (finding 18)", () => {
  it("are full-width after Japanese text, in every file", () => {
    const bad: string[] = [];
    const files = fs.readdirSync(dir).filter((f) => f.endsWith(".json"));
    expect(files.length).toBeGreaterThan(10);
    for (const f of files) {
      const all: [string, string][] = [];
      strings(JSON.parse(fs.readFileSync(path.join(dir, f), "utf8")), "", all);
      for (const [key, value] of all) {
        const prose = value.replace(/\{\{[^}]*\}\}/g, "\u0001");
        for (let i = 1; i < prose.length; i++) {
          if ((prose[i] === "?" || prose[i] === "!") && CJK.test(prose[i - 1])) bad.push(`${f} ${key}: ${value}`);
        }
      }
    }
    expect(bad).toEqual([]);
  });
});
