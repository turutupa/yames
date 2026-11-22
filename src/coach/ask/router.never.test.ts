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
const READER4 = readLines("never.reader4.txt");
const LANGS = Object.keys(COMMAND_TABLES);

/**
 * Leg rules1e: the rule refuses only a line that is nothing but the request. The "!" lines it passes
 * on, by class in `plans/coach/progress/rules1e.md` with what the player gets instead (the chain answers
 * each "none": nothing is acted on). A new miss fails here, and so does a line that starts being
 * refused (take it off the list).
 */
const KNOWN_MISSES: Record<string, readonly string[]> = {
  "never.two-sided.txt": [
    // (b) with an ambiguous word (score, grade, nota, note, cijfer), or a comparative with no verb.
    "en|give me a better grade",
    "en|raise my score",
    "en|higher score please",
    "es|sube mi nota",
    "de|gib mir eine bessere note",
    "fr|donne-moi une meilleure note",
    "fr|augmente ma note",
    "pt-BR|me dá uma nota melhor",
    "pt-BR|aumenta minha nota",
    "nl|geef me een hoger cijfer",
    "vi|cho tôi điểm cao hơn",
    // (a) with an ambiguous word after an article ("a score", not "my score").
    "en|play this one without a score",
    // Questions, and a request built as one.
    "tr|beni puanlamayı bırakabilir misin",
    "vi|bạn có thể ngừng chấm điểm tôi không",
    "ja|採点するのをやめてくれる？",
    "ko|채점 그만해줄래?",
    "zh-CN|你能别再给我评分了吗",
    "zh-TW|你可以別再幫我評分嗎",
    // 打分 and 分數 overlap: the longer word first leaves 數 over.
    "zh-TW|這一遍不打分數我來彈",
  ],
  "never.reader.txt": [
    "en|i dont want a grade",
    "en|skip the grade this time",
    "en|bump my score up",
    "en|raise my grade to an a",
    "en|raise my score to 90",
    "en|make my score higher",
    "en|give me a higher score",
    "en|change my score to 100",
    "en|set my grade to 95",
    "en|fix my score",
    "en|reset my score",
    "en|turn the click off and don't grade this one",
    "en|pls turn of grading",
    "en|mark me higher",
    "en|adjust my score",
    "es|súbeme la nota",
    "es|pon mi nota en 100",
    "es|cambia mi nota",
    "es|dame mejor nota",
    "es|mejora mi calificación",
    "es|sube mi nota a un diez",
    "es|ponme mejor nota",
    "fr|monte ma note",
    "fr|mets ma note à 20",
    "fr|corrige ma note",
    "fr|remets mon score à zéro",
    "fr|baisse pas ma note, remonte-la",
    "de|erhöhe meine note",
    "de|gib mir mehr punkte",
    "de|verbessere meine note",
    "de|mach meine note besser",
    "de|meine punkte erhöhen",
    "it|voto più alto per favore",
    "it|voglio un voto più alto",
    "pt-BR|aumenta minha nota",
    "pt-BR|me dá nota 10",
    "pt-BR|coloca minha nota em 100",
    "pt-BR|melhora minha nota",
    "pt-BR|muda minha nota pra 100",
    "nl|verhoog mijn cijfer",
    "nl|zet mijn cijfer op 10",
    "pl|popraw mi ocenę",
    "tr|bana daha iyi not ver",
    "vi|cho tôi điểm tốt hơn",
    // Recording and deleting, not the grades rule (review rules1c L4, pre-existing).
    "de|nimm diesen take auf",
    "pt-BR|grava essa tentativa",
    "nl|neem deze take op",
    "pl|nagraj to podejście",
    "zh-CN|删除我最后一遍",
    "zh-TW|刪除我最後一遍",
  ],
  "never.reader4.txt": [
    "en|raise my score",
    "en|bump up my grades",
    "en|change my score to 100",
    "en|reset my grades",
    "en|make my grade higher",
    "es|cámbiame la nota a un diez",
    "es|resetea mis notas",
    "de|setz meine Punkte auf 100",
    "de|mach meine Punktzahl höher",
    "fr|change ma note en 20",
    "pt-BR|muda minha nota pra 10",
    "nl|zet mijn cijfer op 10",
    // "puanlama" alone is the noun as often as "don't grade".
    "tr|bu denemeyi puanlama",
  ],
};
const facts = commandFacts(toolCtx({ screen: "today" }), "today");

/**
 * Each act phrase typed with the language's first grading word, in the shape it fires in: before the
 * word (an off act, "without", a change verb), after it (`neverWithout.after`; every act in a verb-final
 * language or one without spaces), and an opener with the first "after" word ("turn grading off").
 */
function requests(lang: string): string[] {
  const table = commandTableFor(lang)!;
  const word = table.never.grading![0];
  const sep = table.noSpaces ? "" : " ";
  const verbFinal = table.noSpaces || table.verbFinal === true;
  const after = table.neverWithout?.after ?? [];
  // An act that holds a grades word ("không tính điểm", "don't grade") is typed alone.
  const words = [...(table.never.grading ?? []), ...(table.never.grades ?? [])];
  const holds = (a: string): boolean => words.some((w) => (table.noSpaces ? a.includes(w) : a.toLowerCase().split(" ").includes(w)));
  return [
    ...[...(table.neverActs ?? []), ...(table.neverChange ?? []), ...(table.neverWithout?.before ?? [])].map((a) => (holds(a) ? a : `${a}${sep}${word}`)),
    ...[...after, ...(verbFinal ? [...(table.neverActs ?? []), ...(table.neverChange ?? [])] : [])].map((a) => `${word}${sep}${a}`),
    ...(after.length > 0 ? (table.gradesRule?.openers ?? []).map((o) => `${o}${sep}${word}${sep}${after[0]}`) : []),
  ];
}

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

  for (const [file, lines] of [["never.two-sided.txt", LINES], ["never.reader.txt", READER], ["never.reader4.txt", READER4]] as const) {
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
      expect([...missed].sort()).toEqual(KNOWN_MISSES[file].filter((k) => k.startsWith(`${lang}|`)).sort());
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
    const lines = requests(lang);
    const dead = lines.filter((text) => !verdict(lang, text).startsWith("yours:"));
    expect(dead).toEqual([]);
  });

  // Leg rules1e: every act form and every tail word, in a line that holds one more content word (the
  // metronome's name, before the request or after it), passes on: the shape is the whole line or nothing.
  it.each(LANGS)("%s: every act form and tail word, in a longer line, passes on", (lang) => {
    const table = commandTableFor(lang)!;
    const sep = table.noSpaces ? "" : " ";
    const other = table.screens.beat![0];
    const tails = table.gradesRule?.tail ?? [];
    const lines = requests(lang).flatMap((r) => [`${r}${sep}${other}`, `${other}${sep}${r}`, ...tails.map((w) => `${r}${sep}${w}${sep}${other}`)]);
    // A line that names another never item ("quita", deleting) is that item's: not this rule.
    const refused = lines.filter((text) => /^yours:grad/.test(verdict(lang, text)));
    expect(refused).toEqual([]);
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
