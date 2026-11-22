/**
 * The authored advice set in the fourteen other languages (leg adv3): every
 * locale's words have exactly the English ids in the same order and keep the
 * shape the English keeps, and every locale's fixtures name only real ids.
 *
 * What a pattern cannot judge (a claim about the player made by grammar, an
 * odd instrument word, an app name that differs from the locale's own files)
 * was read by a fresh native-register reader per locale; the banned-word list
 * of `advice.data.test.ts` is English-only on purpose.
 *
 * No locale joins `ADVICE_LANGS` here: that is the calibration leg's call,
 * once the lookup passes the locale's fixtures.
 */
import { describe, expect, it } from "vitest";
import { ADVICE_IDS, ADVICE_LANGS, type AdviceFile } from "./advice";

type Fixtures = { lng: string; questions: { q: string; expect: string[] }[]; none: string[] };

const TEXT = import.meta.glob<AdviceFile>("./text/*.json", { eager: true, import: "default" });
const FIXTURES = import.meta.glob<Fixtures>("./fixtures/*.json", { eager: true, import: "default" });

const LOCALES = [
  "de", "es", "fr", "it", "ja", "ko", "nl", "pl", "pt-BR", "ru", "tr", "vi", "zh-CN", "zh-TW",
] as const;

/** Scripts written without spaces between words (and Korean, whose spaced units are not words): measured in characters. */
const BY_CHARACTER = new Set<string>(["ja", "ko", "zh-CN", "zh-TW"]);

/**
 * The length bound per locale, scaled from English's sixty words with headroom.
 * Words for the languages that space their words: ninety, one and a half
 * times English's sixty (the longest measured, French, is sixty-six).
 * Vietnamese spaces every syllable, so its count runs over English's for the
 * same sentence: a hundred (longest measured sixty-three). Characters
 * (letters only, no punctuation or spaces) for Japanese, Korean and Chinese,
 * about a third over the longest measured (ja 137, ko 124, zh-CN 83, zh-TW
 * 88; adv3's progress file has them all). A bound is a ceiling against
 * padding, not a squeeze on a faithful sentence.
 */
const BOUND: Record<string, number> = {
  de: 90, es: 90, fr: 90, it: 90, nl: 90, pl: 90, "pt-BR": 90, ru: 90, tr: 90,
  vi: 100,
  ja: 180, ko: 160, "zh-CN": 120, "zh-TW": 120,
};

const length = (lng: string, text: string): number =>
  BY_CHARACTER.has(lng)
    ? [...text].filter((c) => /[\p{L}\p{N}]/u.test(c)).length
    : text.trim().split(/\s+/).filter(Boolean).length;

const IDS: readonly string[] = ADVICE_IDS;

/**
 * Entries written in English only (leg adv7, `plans/coach/progress/adv7.md`):
 * the fourteen locales owe them. A locale may lack exactly these ids, and
 * nothing else; when a locale gains one, the order check holds it to its place.
 */
const EN_ONLY_IDS: readonly string[] = [
  "practice.firstWeeks",
  "chords.power",
  "picking.fingerstyle",
  "technique.scales",
  "reading.theory",
  "bass.ghostNotes",
  "bass.slap",
  // adv12: the triage entry (English only; never ranked, reached only through the symptom route).
  "fretting.handsOrInstrument",
];
const LOCALE_IDS = (entries: Record<string, unknown>): string[] =>
  IDS.filter((id) => !EN_ONLY_IDS.includes(id) || id in entries);

it("the English-only ids are real ids", () => {
  for (const id of EN_ONLY_IDS) expect(IDS).toContain(id);
});

/**
 * The locales that owe every entry's `title` (adv8: English has them, the card
 * shows one as its heading). A locale on this list may lack titles; one off it
 * must have one for every entry it has. A locale leaves the list when its
 * titles are written, and none may join `ADVICE_LANGS` while on it.
 */
const TITLES_OWED: readonly string[] = [
  "de", "es", "fr", "it", "ja", "ko", "nl", "pl", "pt-BR", "ru", "tr", "vi", "zh-CN", "zh-TW",
];

it("titles: a language answered from owes none, every other locale owes them by name", () => {
  for (const lng of ADVICE_LANGS) expect(TITLES_OWED).not.toContain(lng);
  for (const lng of TITLES_OWED) expect(LOCALES as readonly string[]).toContain(lng);
  const bad: string[] = [];
  for (const lng of LOCALES) {
    const entries = (TEXT[`./text/${lng}.json`]?.entries ?? {}) as Record<string, { title?: unknown }>;
    for (const [id, entry] of Object.entries(entries)) {
      const title = entry.title;
      if (title === undefined) {
        if (!TITLES_OWED.includes(lng)) bad.push(`${lng} ${id}: no title`);
      } else if (typeof title !== "string" || title.trim() === "" || /\p{N}/u.test(title) || /[.。!！]$/.test(title)) {
        bad.push(`${lng} ${id}: a malformed title`);
      }
    }
  }
  expect(bad).toEqual([]);
});

describe("the advice set's other languages", () => {
  it("has a words file and a fixtures file for each of the fourteen, and nothing else besides English", () => {
    const have = (files: Record<string, unknown>) =>
      Object.keys(files).map((p) => p.replace(/^.*\/(.+)\.json$/, "$1")).sort();
    expect(have(TEXT)).toEqual(["en", ...LOCALES].sort());
    // English also has adv4's held-out sets (`en-2.json`, `en-3.json`), read by the fit test.
    expect(have(FIXTURES).filter((f) => !/^en-\d+$/.test(f))).toEqual(["en", ...LOCALES].sort());
  });

  it("is answered from in English only: no locale joins before its lookup is calibrated", () => {
    expect(ADVICE_LANGS).toEqual(["en"]);
  });
});

type Shell = { nav: Record<string, string>; transport: { countIn: string } };
type SessionStrings = { session: { today: { title: string } } };
const SHELL = import.meta.glob<Shell>("../../../locales/*/shell.json", { eager: true, import: "default" });
const SESSION = import.meta.glob<SessionStrings>("../../../locales/*/session.json", { eager: true, import: "default" });

/**
 * The seven answers that send the player to a place in the app, and the places
 * each names (leg adv5). A place is called exactly what that locale's own UI
 * calls it, read here from the locale's files so a later rename fails this test:
 * the tab names (`shell.json` nav), Today's title (`session.json`), the
 * count-in's label (`shell.json` transport). Compared without case, as a
 * substring, so a label opening a sentence or written in the sentence's case
 * passes; an inflected form that changes the word's spelling does not (Russian
 * quotes the tab's name instead: «Песни»).
 */
const NAMES_A_PLACE: Record<string, readonly ("metronome" | "drill" | "jam" | "songs" | "countIn" | "today")[]> = {
  "practice.recordSelf": ["songs", "jam"],
  "practice.littleTime": ["today"],
  "metronome.subdivisions": ["metronome"],
  "metronome.countIn": ["countIn", "metronome", "drill"],
  "speed.build": ["drill"],
  "songs.learn": ["songs"],
  "jam.backingTrack": ["jam"],
};

describe("the app's own names in the advice", () => {
  for (const lng of ["en", ...LOCALES]) {
    it(`${lng}: an answer that names a place uses the label ${lng}'s own UI shows`, () => {
      const shell = SHELL[`../../../locales/${lng}/shell.json`];
      const session = SESSION[`../../../locales/${lng}/session.json`];
      const label = {
        metronome: shell.nav.metronome,
        drill: shell.nav.drill,
        jam: shell.nav.jam,
        songs: shell.nav.songs,
        countIn: shell.transport.countIn,
        today: session.session.today.title,
      };
      const entries = TEXT[`./text/${lng}.json`].entries as Record<string, { answer: string }>;
      const bad: string[] = [];
      for (const [id, places] of Object.entries(NAMES_A_PLACE)) {
        const answer = entries[id].answer.toLocaleLowerCase(lng);
        for (const place of places) {
          if (!answer.includes(label[place].toLocaleLowerCase(lng))) bad.push(`${id}: no "${label[place]}" (${place})`);
        }
      }
      expect(bad).toEqual([]);
    });
  }
});

for (const lng of LOCALES) {
  describe(`advice in ${lng}`, () => {
    const file = TEXT[`./text/${lng}.json`];
    const fixtures = FIXTURES[`./fixtures/${lng}.json`];
    const entries = (file?.entries ?? {}) as Record<string, { asks: string[]; answer: string }>;
    const minAsk = BY_CHARACTER.has(lng) ? 4 : 6;

    const IDS = LOCALE_IDS(entries);

    it("names its language and has exactly the English ids, in order (bar the English-only ones it lacks)", () => {
      expect(file?.lng).toBe(lng);
      expect(Object.keys(entries)).toEqual([...IDS]);
    });

    // Two to twelve, where English has two to six: the lookup is lexical, and
    // the English fitted on held-out phrasings found the right entry first for
    // only 57% of them, because a few asks miss the words players use. The
    // locales carry six to ten varied asks an entry (the orchestrator's call).
    it("gives every entry two to twelve distinct asks, typed as a player types them", () => {
      const bad: string[] = [];
      const seen = new Map<string, string>();
      for (const id of IDS) {
        const asks = entries[id]?.asks ?? [];
        if (asks.length < 2 || asks.length > 12) bad.push(`${id}: ${asks.length} asks`);
        if (new Set(asks).size !== asks.length) bad.push(`${id}: an ask twice`);
        for (const ask of asks) {
          if (ask.trim() !== ask) bad.push(`${id}: untrimmed ask "${ask}"`);
          if ([...ask].length < minAsk) bad.push(`${id}: ask too short "${ask}"`);
          if (/[.。]$/.test(ask)) bad.push(`${id}: ask ends with a full stop "${ask}"`);
          if (/\p{N}/u.test(ask)) bad.push(`${id}: a digit in "${ask}"`);
          const was = seen.get(ask);
          if (was && was !== id) bad.push(`${id}: ask shared with ${was} "${ask}"`);
          seen.set(ask, id);
        }
      }
      expect(bad).toEqual([]);
    });

    it("keeps every answer within the bound, without a digit or an exclamation mark, ending as a sentence", () => {
      const bad: string[] = [];
      for (const id of IDS) {
        const answer = entries[id]?.answer;
        if (typeof answer !== "string" || answer.trim() === "") {
          bad.push(`${id}: no answer`);
          continue;
        }
        const n = length(lng, answer);
        if (n > BOUND[lng]) bad.push(`${id}: ${n} over ${BOUND[lng]}`);
        if (/\p{N}/u.test(answer)) bad.push(`${id}: a digit`);
        if (/[!！¡]/.test(answer)) bad.push(`${id}: an exclamation mark`);
        if (!/[.。]$/.test(answer)) bad.push(`${id}: does not end with a full stop`);
      }
      expect(bad).toEqual([]);
    });

    it("has fixtures of the right shape that expect only known ids and never quote an ask", () => {
      expect(fixtures?.lng).toBe(lng);
      const questions = fixtures?.questions ?? [];
      const none = fixtures?.none ?? [];
      expect(questions.length).toBeGreaterThanOrEqual(25);
      expect(none.length).toBeGreaterThanOrEqual(15);
      const asks = new Set(IDS.flatMap((id) => entries[id]?.asks ?? []));
      const bad: string[] = [];
      for (const { q, expect: ids } of questions) {
        if (typeof q !== "string" || q.trim() === "") bad.push(`an empty question`);
        if (!Array.isArray(ids) || ids.length === 0) bad.push(`${q}: expects nothing`);
        for (const id of ids ?? []) if (!IDS.includes(id)) bad.push(`${q}: unknown id ${id}`);
        if (asks.has(q)) bad.push(`${q}: quotes an ask (fixtures are held out)`);
      }
      for (const q of none) {
        if (typeof q !== "string" || q.trim() === "") bad.push(`an empty near miss`);
        if (asks.has(q)) bad.push(`${q}: a near miss that is an ask`);
      }
      const all = [...questions.map((x) => x.q), ...none];
      if (new Set(all).size !== all.length) bad.push("a question appears twice");
      expect(bad).toEqual([]);
    });
  });
}
