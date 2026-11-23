/**
 * Leg advl-b: the staged advice text for ja, ko, ru, tr, vi, zh-CN and zh-TW
 * (`text/staging/<lng>.json`, `plans/coach/progress/advl-b.md`).
 *
 * Staged, not in place: the locale files feed each language's lookup (a title's
 * terms join the entry's index, `lookup.ts`), they are built into `dist/` as
 * lazy chunks, and an entry English alone has would need asks there, which are
 * the guards' leg. So every heading, the eight entries these languages lacked
 * (heading and answer) and the instrument caveat wait here. Nothing in the app
 * imports this folder (`advice.ts` globs `./text/*.json` only, which does not
 * reach a subfolder); a later leg moves the words into place.
 *
 * What a pattern cannot judge (whether a heading is the question its answer
 * answers, an instrument word a player would not use, a claim stronger than the
 * English) was read by a native-speaking teacher per language.
 */
import { describe, expect, it } from "vitest";
import { ADVICE_IDS, ADVICE_LANGS, type AdviceFile } from "./advice";
import { TRIAGE_ID } from "./lookup";

type StagedFile = {
  lng: string;
  caveat: string;
  /** The clause the caveat and the triage entry's instrument sentence share word for word (as the English test holds). */
  caveatShared: string;
  entries: Record<string, { title: string; answer?: string }>;
};

const STAGED = import.meta.glob<StagedFile>("./text/staging/*.json", { eager: true, import: "default" });
const TEXT = import.meta.glob<AdviceFile>("./text/*.json", { eager: true, import: "default" });
const APP_TEXT = import.meta.glob("./text/*.json");

const LANGS = ["ja", "ko", "ru", "tr", "vi", "zh-CN", "zh-TW"] as const;
type Lng = (typeof LANGS)[number];

const BY_CHARACTER = new Set<string>(["ja", "ko", "zh-CN", "zh-TW"]);

/** An answer's bound, as `advice.locales.test.ts` has it; the triage entry's scaled as English's (130 words to 60). */
const BOUND: Record<Lng, number> = { ru: 90, tr: 90, vi: 100, ja: 180, ko: 160, "zh-CN": 120, "zh-TW": 120 };
const TRIAGE_BOUND = (lng: Lng): number => Math.round((BOUND[lng] * 130) / 60);

/** A heading's bound: characters for the spaced scripts (English holds 56), letters for the others. */
const TITLE_BOUND: Record<Lng, number> = { ru: 72, tr: 72, vi: 72, ja: 30, ko: 30, "zh-CN": 24, "zh-TW": 24 };

const letters = (text: string): number => [...text].filter((c) => /[\p{L}\p{N}]/u.test(c)).length;
const length = (lng: Lng, text: string): number =>
  BY_CHARACTER.has(lng) ? letters(text) : text.trim().split(/\s+/).filter(Boolean).length;
const titleLength = (lng: Lng, title: string): number => (BY_CHARACTER.has(lng) ? letters(title) : [...title].length);

/** The heading reads as a question: the language's question words, or its "how to" form. */
const QUESTION: Record<Lng, RegExp> = {
  ru: /^(Как|Почему|Что|Когда|Где|Сколько|Чем|Насколько|Зачем|Откуда|Куда|С чего|В ч[её]м)|\sли\s/u,
  tr: /(^|\s)(nasıl|neden|niçin|niye|ne|neyi|neye|neyin|nedir|nelerdir|neler|hangi|nerede|nereye|kaç|mı|mi|mu|mü|mıdır|midir|mudur|müdür)(\s|$)/iu,
  vi: /^(Cách|Làm sao|Làm thế nào|Tại sao|Vì sao|Khi nào|Lúc nào|Ở đâu|Bao lâu|Bao nhiêu|Nên)|là gì|(^|\s)(nào|thế nào|ra sao|hay|gì|bao nhiêu|đến đâu)(\s|$)/u,
  ja: /(方|かた|には|とは|なぜ|どう|どれ|どの|いつ|どこ|何|か$|べき)/u,
  ko: /(법|방법|왜|무엇|언제|어디|어떻게|얼마나|어느|어떤|란|까$|가$|할지|일지)/u,
  "zh-CN": /(如何|怎样|怎么|为什么|为何|什么|何时|哪|多少|多久|多大|多远|是否|吗$|还是)/u,
  "zh-TW": /(如何|怎樣|怎麼|為什麼|為何|什麼|何時|哪|多少|多久|多大|多遠|是否|嗎$|還是)/u,
};

/** A heading never speaks of the player. */
const PLAYER: Record<Lng, RegExp> = {
  ru: /(^|[^\p{L}])(ты|вы|твой|твоя|твои|ваш|ваша|ваши|тебе|вам|тебя|вас|я|мой|моя|мои)([^\p{L}]|$)/iu,
  tr: /(^|\s)(sen|siz|senin|sizin|sana|size|ben|benim)(\s|$)/iu,
  vi: /(^|\s)(bạn|mình|tôi|em|anh)(\s|$)/iu,
  ja: /(あなた|君|きみ|私|僕|俺)/u,
  // Whole words only: 제가 is also the end of 문제가 ("the problem").
  ko: /(^|\s)(당신|너는|너의|네가|나의|내가|저의|제가)/u,
  "zh-CN": /(你|您|我)/u,
  "zh-TW": /(你|您|我)/u,
};

/** Nothing about tuning, in a heading, a new answer or the caveat. */
const TUNING: Record<Lng, RegExp> = {
  ru: /(строй|настро|подстро)/iu,
  tr: /akort/iu,
  // "lên dây đàn" is tuning; a bare "lên dây" is "onto the string".
  vi: /(lên dây đàn|chỉnh dây|so dây|tune)/iu,
  ja: /(チューニング|調弦)/u,
  ko: /(튜닝|조율)/u,
  // Not 小调音阶 ("minor scale"), which holds 调音 across a word boundary.
  "zh-CN": /(调音(?!阶)|定弦)/u,
  "zh-TW": /(調音(?!階)|定弦)/u,
};

/** Latin words a player of these languages writes as they are (the zh-TW file already says "Pocket"). */
const LOANS = /\b(slap|pop|pocket|groove|riff|solo|legato|vibrato|TAB)\b/gi;

/** English left in: Latin words in a script that has none, or English function words in one that has. */
const ENGLISH: Record<Lng, RegExp> = {
  ru: /[A-Za-z]{4,}/,
  tr: /\b(the|and|how|what|when|with|your|play|practi[cs]e|chord|string)\b/i,
  vi: /\b(the|and|how|what|when|with|your|play|practi[cs]e|chord|string)\b/i,
  ja: /[A-Za-z]{4,}/,
  ko: /[A-Za-z]{4,}/,
  "zh-CN": /[A-Za-z]{4,}/,
  "zh-TW": /[A-Za-z]{4,}/,
};

const english = (lng: Lng, text: string): boolean => ENGLISH[lng].test(text.replace(LOANS, ""));

/** Each Chinese locale in its own script: characters only the other one writes. */
const OTHER_SCRIPT: Partial<Record<Lng, RegExp>> = {
  "zh-CN": /[這為練習彈節時譜們發說會讓樣聲聽還過術變應該覺難長開關間問題點對動樂寫讀聽條鬆緊]/u,
  "zh-TW": /[这为练习弹节时谱们发说会让样声听还过术变应该觉难长开关间问题点对动乐写读条松紧]/u,
};

const EN = TEXT["./text/en.json"].entries as Record<string, { title?: string; answer: string }>;
const IDS: readonly string[] = ADVICE_IDS;

it("nothing staged is part of the app: no language joins, and the app's glob does not reach the staging folder", () => {
  expect(ADVICE_LANGS).toEqual(["en"]);
  expect(Object.keys(APP_TEXT).some((p) => p.includes("staging"))).toBe(false);
  expect(Object.keys(STAGED).map((p) => p.replace(/^.*\/(.+)\.json$/, "$1")).filter((l) => (LANGS as readonly string[]).includes(l)).sort()).toEqual([...LANGS].sort());
});

for (const lng of LANGS) {
  describe(`staged advice in ${lng}`, () => {
    const staged = STAGED[`./text/staging/${lng}.json`];
    const locale = TEXT[`./text/${lng}.json`].entries as Record<string, { answer: string }>;
    const entries = staged?.entries ?? {};
    const answerOf = (id: string): string | undefined => entries[id]?.answer ?? locale[id]?.answer;

    it("names its language and has every English id, in order", () => {
      expect(staged?.lng).toBe(lng);
      expect(Object.keys(entries)).toEqual([...IDS]);
    });

    it("gives an answer exactly where the locale file has none, so each answer has one home", () => {
      const bad: string[] = [];
      for (const id of IDS) {
        const has = typeof entries[id]?.answer === "string";
        if (has === id in locale) bad.push(`${id}: ${has ? "answer staged and in the locale file" : "no answer anywhere"}`);
      }
      expect(bad).toEqual([]);
    });

    it("heads every entry with a question: well formed, within the bound, never about the player, never English", () => {
      const bad: string[] = [];
      const seen = new Set<string>();
      for (const id of IDS) {
        const title = entries[id]?.title;
        if (typeof title !== "string" || title.trim() !== title || title === "") {
          bad.push(`${id}: no title`);
          continue;
        }
        if (titleLength(lng, title) > TITLE_BOUND[lng]) bad.push(`${id}: ${titleLength(lng, title)} over ${TITLE_BOUND[lng]}`);
        if (/[.?!:;,。？！：；，、]$/u.test(title)) bad.push(`${id}: ends in punctuation`);
        if (/\p{N}/u.test(title)) bad.push(`${id}: a digit`);
        if (!QUESTION[lng].test(title)) bad.push(`${id}: not phrased as a question "${title}"`);
        if (PLAYER[lng].test(title)) bad.push(`${id}: speaks of the player "${title}"`);
        if (TUNING[lng].test(title)) bad.push(`${id}: tuning "${title}"`);
        if (title === EN[id].title || english(lng, title)) bad.push(`${id}: English "${title}"`);
        if (OTHER_SCRIPT[lng]?.test(title)) bad.push(`${id}: the other Chinese script "${title}"`);
        if (seen.has(title.toLocaleLowerCase(lng))) bad.push(`${id}: a title twice`);
        seen.add(title.toLocaleLowerCase(lng));
      }
      expect(bad).toEqual([]);
    });

    it("keeps every staged answer within the bound, without a digit or an exclamation mark, ending as a sentence, translated", () => {
      const bad: string[] = [];
      for (const id of IDS) {
        const answer = entries[id]?.answer;
        if (answer === undefined) continue;
        if (answer.trim() === "") {
          bad.push(`${id}: an empty answer`);
          continue;
        }
        const n = length(lng, answer);
        const bound = id === TRIAGE_ID ? TRIAGE_BOUND(lng) : BOUND[lng];
        if (n > bound) bad.push(`${id}: ${n} over ${bound}`);
        if (/\p{N}/u.test(answer)) bad.push(`${id}: a digit`);
        if (/[!！¡]/u.test(answer)) bad.push(`${id}: an exclamation mark`);
        if (!/[.。]$/u.test(answer)) bad.push(`${id}: does not end with a full stop`);
        if (TUNING[lng].test(answer)) bad.push(`${id}: tuning`);
        if (answer === EN[id].answer || english(lng, answer)) bad.push(`${id}: English left in`);
        if (OTHER_SCRIPT[lng]?.test(answer)) bad.push(`${id}: the other Chinese script`);
      }
      for (const id of IDS) if (!answerOf(id)?.trim()) bad.push(`${id}: no answer`);
      expect(bad).toEqual([]);
    });

    it("has the instrument caveat: one sentence whose clause the triage entry's instrument sentence holds word for word", () => {
      const caveat = staged?.caveat ?? "";
      const shared = staged?.caveatShared ?? "";
      const triage = answerOf(TRIAGE_ID) ?? "";
      expect(caveat.trim()).toBe(caveat);
      expect(caveat).not.toBe("");
      expect(caveat.split(/[.!?。！？](\s|$)/u).filter((s) => s && s.trim()).length).toBe(1);
      expect(caveat).toMatch(/[.。]$/u);
      expect(caveat).toContain(shared);
      expect(triage).toContain(shared);
      // The shared clause is most of the caveat: the two say the same thing, not merely share a phrase.
      expect(letters(shared) / letters(caveat)).toBeGreaterThanOrEqual(0.6);
      expect(caveat).not.toMatch(/\p{N}/u);
      expect(caveat).not.toMatch(TUNING[lng]);
      expect(caveat).not.toMatch(PLAYER[lng]);
      expect(english(lng, caveat)).toBe(false);
      if (OTHER_SCRIPT[lng]) expect(caveat).not.toMatch(OTHER_SCRIPT[lng]!);
    });
  });
}
