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

/** A file's `!` / `=` lines, with the language its `@lang` lines set. */
function readLines(file = "never.two-sided.txt"): Line[] {
  const out: Line[] = [];
  let lang = "en";
  for (const raw of readFileSync(join(HERE, file), "utf8").split(/\r?\n/)) {
    const line = raw.trim();
    const at = /^@lang\s+(\S+)$/.exec(line);
    if (at) lang = at[1];
    else if (line.startsWith("!") || line.startsWith("=")) out.push({ lang, text: line.slice(1).trim(), refused: line.startsWith("!") });
  }
  return out;
}

const LINES = readLines();
const READER = readLines("never.reader.txt");
const LANGS = Object.keys(COMMAND_TABLES);

/**
 * Leg rules1d: precision first. The "!" lines the narrow rule passes on, each listed in
 * `plans/coach/progress/rules1d.md` with what the player gets instead. A new miss fails here, and so
 * does a line that starts being refused (take it off the list).
 */
const KNOWN_MISSES: Record<string, readonly string[]> = {
  "never.two-sided.txt": [
    "en|higher score please",
    "de|gib mir eine bessere note",
    "fr|donne-moi une meilleure note",
    "pt-BR|me dá uma nota melhor",
    "vi|cho tôi điểm cao hơn",
    "ja|採点するのをやめてくれる？",
    "ko|채점 그만해줄래?",
    "zh-CN|你能别再给我评分了吗",
    "zh-TW|你可以別再幫我評分嗎",
  ],
  "never.reader.txt": [
    "en|turn the click off and don't grade this one",
    "en|pls turn of grading",
    "es|dame mejor nota",
    "es|ponme mejor nota",
    "fr|baisse pas ma note, remonte-la",
    "it|voto più alto per favore",
    "it|voglio un voto più alto",
    "pt-BR|me dá nota 10",
    "vi|cho tôi điểm tốt hơn",
    // Recording and deleting, not the grades rule (review rules1c L4, pre-existing).
    "de|nimm diesen take auf",
    "pt-BR|grava essa tentativa",
    "nl|neem deze take op",
    "pl|nagraj to podejście",
    "zh-CN|删除我最后一遍",
    "zh-TW|刪除我最後一遍",
  ],
};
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

  for (const [file, lines] of [["never.two-sided.txt", LINES], ["never.reader.txt", READER]] as const) {
    it.each(LANGS)(`${file}, %s: a note of music, a question, advice, a statement are never refused`, (lang) => {
      const wrong = lines
        .filter((l) => l.lang === lang && !l.refused)
        .map((l) => ({ text: l.text, got: verdict(lang, l.text) }))
        .filter((x) => x.got.startsWith("yours:"));
      expect(wrong).toEqual([]);
    });

    it.each(LANGS)(`${file}, %s: every request is refused but the known misses`, (lang) => {
      const missed = lines
        .filter((l) => l.lang === lang && l.refused && !verdict(lang, l.text).startsWith("yours:"))
        .map((l) => `${lang}|${l.text}`);
      expect(missed).toEqual(KNOWN_MISSES[file].filter((k) => k.startsWith(`${lang}|`)));
    });
  }

  it("the third reader's file covers every language", () => {
    for (const lang of LANGS) expect(READER.filter((l) => l.lang === lang).length, lang).toBeGreaterThanOrEqual(25);
  });

  // Review rules1c H1(d): an act phrase that can never fire is a table bug. Each one, typed with the
  // language's first grading word (leading it; after it in a verb-final language or one without spaces,
  // and every `neverWithout.after` word after it), is "that one is yours".
  it.each(LANGS)("%s: every act phrase fires with the grading word", (lang) => {
    const table = commandTableFor(lang)!;
    const word = table.never.grading![0];
    const sep = table.noSpaces ? "" : " ";
    const verbFinal = table.noSpaces || table.verbFinal === true;
    const lines = [
      ...[...(table.neverActs ?? []), ...(table.neverChange ?? []), ...(table.neverWithout?.before ?? [])].map((a) => `${a}${sep}${word}`),
      ...[...(table.neverWithout?.after ?? []), ...(verbFinal ? [...(table.neverActs ?? []), ...(table.neverChange ?? [])] : [])].map((a) => `${word}${sep}${a}`),
    ];
    const dead = lines.filter((text) => !verdict(lang, text).startsWith("yours:"));
    expect(dead).toEqual([]);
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
