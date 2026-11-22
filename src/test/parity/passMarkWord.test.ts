/**
 * The pass mark is one word per language (`plans/COACH_I18N_BRIEF.md`, the
 * glossary): every string whose English says "pass mark" carries that word in
 * each locale, so no translation coins a second word for the threshold, or
 * borrows its bar-of-music word for it (pol3c). Italian's word is "asticella"
 * (the high-jump crossbar, as de Messlatte, es listón, pl poprzeczka, ru
 * планка); its bar of music is "battuta".
 *
 * Stems, not whole words: the threshold is declined in pl, ru and nl.
 */
import { readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

const LOCALES = join(process.cwd(), "src/locales");

const WORD: Record<string, RegExp> = {
  de: /latte/i,
  es: /list[oó]n/i,
  fr: /seuil/i,
  it: /asticell/i,
  ja: /合格ライン/,
  ko: /기준/,
  nl: /\blat(ten)?\b/i,
  pl: /poprzecz/i,
  "pt-BR": /\bmeta/i,
  ru: /планк/i,
  tr: /çıta/i,
  vi: /mức/i,
  "zh-CN": /及格线/,
  "zh-TW": /及格線/,
};

function flat(o: unknown, prefix = "", out: Record<string, string> = {}): Record<string, string> {
  for (const [k, v] of Object.entries(o as Record<string, unknown>)) {
    const key = prefix ? `${prefix}.${k}` : k;
    if (v && typeof v === "object") flat(v, key, out);
    else out[key] = String(v);
  }
  return out;
}

const read = (lng: string, file: string): Record<string, string> | null => {
  try {
    return flat(JSON.parse(readFileSync(join(LOCALES, lng, file), "utf8")));
  } catch {
    return null;
  }
};

describe("the pass mark's word, per the glossary", () => {
  const files = readdirSync(join(LOCALES, "en")).filter((f) => f.endsWith(".json"));
  const english = files.map((f) => [f, read("en", f)!] as const);

  it("English says it often enough for this to mean something", () => {
    const count = english.reduce((n, [, en]) => n + Object.values(en).filter((v) => /pass mark/i.test(v)).length, 0);
    expect(count).toBeGreaterThan(50);
  });

  it.each(Object.keys(WORD))("%s: every 'pass mark' string has the glossary's word", (lng) => {
    const missing: string[] = [];
    for (const [file, en] of english) {
      const local = read(lng, file);
      if (!local) continue;
      for (const [key, value] of Object.entries(en)) {
        if (!/pass mark/i.test(value) || local[key] === undefined) continue;
        if (!WORD[lng].test(local[key])) missing.push(`${file} ${key}: ${local[key]}`);
      }
    }
    expect(missing).toEqual([]);
  });
});
