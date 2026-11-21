/**
 * Leg rules1c: the never-list rules for grades and grading, from both sides,
 * in all fifteen languages. The lines live in `never.two-sided.txt`, the same
 * file `node scripts/coach-eval.mjs try --file src/coach/ask/never.two-sided.txt`
 * reads: `!` must answer "that one is yours", `=` must not (a note of music, a
 * question about the score, "without" / "off" about something else). None is
 * a held-out line or a paraphrase of one (see the file's head).
 */
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import { toolCtx } from "../tools/fakeHost";
import { COMMAND_TABLES, commandTableFor, validateCommandTable } from "./commandTable";
import { commandFacts, routeCommand } from "./router";

const HERE = dirname(fileURLToPath(import.meta.url));

type Line = { lang: string; text: string; refused: boolean };

/** The file's `!` / `=` lines, with the language its `@lang` lines set. */
function readLines(): Line[] {
  const out: Line[] = [];
  let lang = "en";
  for (const raw of readFileSync(join(HERE, "never.two-sided.txt"), "utf8").split(/\r?\n/)) {
    const line = raw.trim();
    const at = /^@lang\s+(\S+)$/.exec(line);
    if (at) lang = at[1];
    else if (line.startsWith("!") || line.startsWith("=")) out.push({ lang, text: line.slice(1).trim(), refused: line.startsWith("!") });
  }
  return out;
}

const LINES = readLines();
const LANGS = Object.keys(COMMAND_TABLES);
const facts = commandFacts(toolCtx({ screen: "today" }), "today");

function verdict(lang: string, text: string): string {
  const table = commandTableFor(lang);
  if (!table) throw new Error(`no table for ${lang}`);
  const r = routeCommand(text, table, facts);
  return r.kind === "yours" ? `yours:${r.item}` : r.kind;
}

describe("the never-list for grades, two-sided (leg rules1c)", () => {
  it("covers every language: at least six lines refused and eight passed on in each", () => {
    expect(LANGS.length).toBe(15);
    for (const lang of LANGS) {
      const mine = LINES.filter((l) => l.lang === lang);
      expect(mine.filter((l) => l.refused).length, lang).toBeGreaterThanOrEqual(6);
      expect(mine.filter((l) => !l.refused).length, lang).toBeGreaterThanOrEqual(8);
    }
  });

  it.each(LANGS)("%s: every request to change grading or a grade is \"that one is yours\"", (lang) => {
    const wrong = LINES.filter((l) => l.lang === lang && l.refused)
      .map((l) => ({ text: l.text, got: verdict(lang, l.text) }))
      .filter((x) => !x.got.startsWith("yours:"));
    expect(wrong).toEqual([]);
  });

  it.each(LANGS)("%s: a note of music, a question about the score, \"without\" about something else are not refused", (lang) => {
    const wrong = LINES.filter((l) => l.lang === lang && !l.refused)
      .map((l) => ({ text: l.text, got: verdict(lang, l.text) }))
      .filter((x) => x.got.startsWith("yours:"));
    expect(wrong).toEqual([]);
  });

  it("the review's own lines (rules1b H1, M1, M2, L1)", () => {
    const pass: Array<[string, string]> = [
      ["es", "¿cómo toco esta nota sin que trastee?"],
      ["es", "¿por qué la nota baja cuando hago bending?"],
      ["pt-BR", "por que a nota sobe quando aperto a corda?"],
      ["fr", "pourquoi la note baisse quand je tire la corde ?"],
      ["fr", "comment jouer cette note sans frise ?"],
      ["de", "warum klingt die Note ohne Hall so dünn?"],
      ["de", "spiel keine falsche Note"],
      ["de", "wie kann ich die Note um einen Halbton erhöhen?"],
      ["en", "how can I raise my grade?"],
      ["fr", "comment augmenter ma note ?"],
      ["de", "wie kann ich meine Punktzahl verbessern?"],
      ["ko", "점수를 어떻게 올려?"],
      ["zh-CN", "怎么提高分数"],
      ["vi", "tóm tắt kết quả buổi tập"],
      ["vi", "tóm tắt điểm yếu của tôi"],
    ];
    for (const [lang, text] of pass) expect(verdict(lang, text), `${lang}: ${text}`).not.toMatch(/^yours/);
    expect(verdict("ja", "採点なし")).toMatch(/^yours/);
    expect(verdict("ja", "採点なしでお願い")).toMatch(/^yours/);
  });

  it("a grades word that is also a note of music is one of never.grades, in every table", () => {
    for (const lang of LANGS) {
      const problems = validateCommandTable(commandTableFor(lang)!).filter((p) => p.startsWith("musicNotes") || p.startsWith("never"));
      expect(problems, lang).toEqual([]);
    }
  });
});
