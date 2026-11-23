/**
 * Leg advl-a: the advice set's STAGED words for de, es, fr, it, nl, pl and pt-BR
 * (`text/staging/<lng>.json`, `plans/coach/progress/advl-a.md`). Staged, not in place: every
 * English id with its heading (the question it answers, adv9), an answer for the entries the locale
 * lacked (the others keep `text/<lng>.json`'s answer, not copied), plus the instrument caveat (adv13)
 * and the clause it shares with the triage entry. The same shape as advl-b's. Nothing in the app imports these files: `advice.ts` loads
 * `./text/*.json` only, and no language here is in `ADVICE_LANGS`. A later leg moves them into
 * place, with the asks, guards, frames and fresh sets each language still owes.
 *
 * What a pattern cannot judge (is the heading the question its answer answers, is anything
 * stronger than the English, the instrument words) was read by a native-register reader per
 * language; their tables are in the progress file.
 */
import { describe, expect, it } from "vitest";
import { ADVICE_IDS, ADVICE_LANGS, type AdviceFile } from "./advice";
import en from "./text/en.json";

/** advl-b's shape (`advice.staging.b.test.ts`): an answer only for the ids the locale lacks; `caveatShared` is the clause the caveat and the triage entry share. */
type Staged = { lng: string; caveat?: string; caveatShared?: string; entries: Record<string, { title?: string; answer?: string }> };

const STAGED = import.meta.glob<Staged>("./text/staging/*.json", { eager: true, import: "default" });
const TEXT = import.meta.glob<AdviceFile>("./text/*.json", { eager: true, import: "default" });

const LANGS = ["de", "es", "fr", "it", "nl", "pl", "pt-BR"] as const;
type Lng = (typeof LANGS)[number];

const TRIAGE_ID = "fretting.handsOrInstrument";
const EN = en.entries as Record<string, { title: string; answer: string }>;

/** A heading's length in characters; English holds 56, these about a sixth more. */
const TITLE_MAX = 64;
/** Words, as `advice.locales.test.ts` bounds the locales; the triage entry is the long one (English 90 to 130). */
const ANSWER_MAX = 90;
const TRIAGE_MAX = 160;

const word = (alts: string, flags = "i") => new RegExp(`(?<![\\p{L}\\p{N}])(?:${alts})(?![\\p{L}\\p{N}])`, `u${flags}`);

/** The question word (or a preposition and one) a heading opens with: how / why / what / when / where / which / whether. */
const OPENS: Record<Lng, RegExp> = {
  de: /^(?:(?:Bei|Mit|In|Ab|Nach|Für|Auf|Von|Zu) (?:welche[mnrs]?|was)|Wie|Warum|Wieso|Weshalb|Was|Wann|Wo|Wofür|Woran|Wozu|Worauf|Wobei|Womit|Wodurch|Woher|Wohin|Welche[mnrs]?|Ob|Inwiefern|Wieviel|Wie viel)(?![\p{L}])/u,
  es: /^(?:Cómo|Por qué|Para qué|Qué|Cuándo|Dónde|Cuál|Cuáles|Cuánto|Cuánta|Cuántos|Cuántas|Si|De qué|Con qué|En qué|A qué|Hasta qué|Hasta cuándo|Hasta dónde|Por dónde)(?![\p{L}])/u,
  fr: /^(?:(?:Comment|Pourquoi|Que|Quand|Où|Quel|Quelle|Quels|Quelles|Ce que|Ce qui|Si|À quoi|À quel|À quelle|À quels|Combien|De quoi|Dans quel|Dans quels|Dans quelle|Avec quel|Avec quelle|Avec quels|Avec quelles|Avec quoi|Sur quoi|Par quoi|Par où|Jusqu'où|Jusqu’où|Pour quoi)(?![\p{L}])|Qu['’]|Ce qu['’]|S['’]il)/u,
  it: /^(?:(?:Come|Perché|Cosa|Che|Che cosa|Quando|Dove|Quale|Qual|Quali|Quanto|Quanta|Quanti|Quante|Se|A cosa|A che|Per cosa|In che|In quali|Con che|Con quale|Da cosa|Da dove|Fino a)(?![\p{L}])|(?:Com|Cos|Dov|Qual)['’])/u,
  nl: /^(?:Hoe|Waarom|Wat|Wanneer|Waar|Waarvoor|Waaraan|Waarop|Waarmee|Waardoor|Waarin|Welke|Welk|Of|Hoeveel|Hoelang|Bij welke|Met welke|In welke|Op welke)(?![\p{L}])/u,
  pl: /^(?:Jak|Jaki|Jaka|Jakie|Jakim|Jakich|Dlaczego|Czemu|Co|Czym|Czego|Kiedy|Gdzie|Który|Która|Które|Których|Którą|Którego|Którym|Jaką|Jakiego|Czy|Po co|Ile|Na czym|Na co|W czym|W jaki|Do czego|Od czego|Przy jakim|Przy jakich|Z czym|Skąd|O czym|Po czym|Dokąd)(?![\p{L}])/u,
  "pt-BR": /^(?:Como|Por que|Por quê|Para que|O que|Quando|Onde|Qual|Quais|Quanto|Quanta|Quantos|Se|De que|Em que|A que|Com que|Com qual|Com quais|Em qual|De qual|Em quanto|Em quanta|Em quantos|Em quantas|Até onde|Até quando|Pra que)(?![\p{L}])/u,
};

/** The player in person (you / your / I / my), as a heading must never speak. */
const PERSON: Record<Lng, RegExp[]> = {
  de: [word("du|dich|dir|dein\\p{L}*|ich|mich|mir|mein\\p{L}*"), word("Sie|Ihnen|Ihr\\p{L}*", "")],
  es: [word("tú|tu|tus|ti|te|usted|ustedes|yo|mi|mis|me|conmigo|contigo")],
  fr: [word("tu|te|toi|ton|ta|tes|vous|votre|vos|je|me|moi|mon|ma|mes"), /(?<![\p{L}])[jJ]['’]/u],
  it: [word("tu|ti|te|tuo|tua|tuoi|tue|io|mi|mio|mia|miei|mie|voi|vostro|vostra")],
  nl: [word("je|jij|jou|jouw|u|uw|jullie|ik|mij|me|mijn")],
  pl: [word("ty|ciebie|cię|tobie|twój|twoja|twoje|twojego|twoich|ja|mnie|mój|moja|moje|mojego|moich")],
  "pt-BR": [word("você|vocês|te|ti|teu|tua|teus|tuas|eu|me|mim|meu|minha|meus|minhas")],
};

/** Tuning, in each language (the app has no tuner: the owner's rule). Checked on the new words only. */
const TUNING: Record<Lng, RegExp> = {
  de: /stimmung|gestimmt|stimmgerät|tuner|nachstimm|umstimm/i,
  es: /afina/i,
  fr: /accordage|accorder|accordé|accordeur|tuner/i,
  it: /accordat|accordare/i,
  nl: /stemming|stemmen|gestemd|stemapparaat|tuner/i,
  pl: /strojeni|stroić|nastroi|stroik|tuner/i,
  "pt-BR": /afina/i,
};

/** The language's "if", the caveat's first word (English: "If"). */
const IF: Record<Lng, RegExp> = {
  de: /^Wenn /, es: /^Si /, fr: /^Si /, it: /^Se /, nl: /^Als /, pl: /^(Jeśli|Jeżeli|Gdy) /, "pt-BR": /^Se /,
};

/**
 * What the caveat and the triage entry's instrument sentence both say, word for word in each language
 * (English: "stays at one fret or on one string ... a repair shop or a teacher should hear it."), as
 * `advice.caveat.test.ts` holds it for English.
 */
const SHARED: Record<Lng, string> = {
  de: "an einem Bund oder auf einer Saite bleibt, wie auch immer gegriffen und wie sanft auch immer gespielt wird, oder nur ein sehr harter Druck es beseitigt, liegt es am Instrument: eine Werkstatt oder ein Lehrer sollte es sich anhören.",
  es: "se queda en un mismo traste o en una misma cuerda, se pise como se pise y por suave que se toque, o solo desaparece con una presión muy fuerte, es el instrumento: debería oírlo un taller de reparación o un profesor.",
  fr: "reste à la même case ou sur la même corde, quelle que soit la façon dont on la frette et aussi doucement qu'on la joue, ou si seule une très forte pression l'efface, c'est l'instrument : un atelier de réparation ou un professeur devrait l'entendre.",
  it: "resta a un solo tasto o su una sola corda comunque si prema e per quanto piano si suoni, o se solo una pressione molto forte lo elimina, è lo strumento: un liutaio o un insegnante dovrebbe sentirlo.",
  nl: "blijft bij één fret of bij één snaar, hoe het ook wordt ingedrukt en hoe zacht het ook wordt gespeeld, of alleen een heel harde druk het verhelpt, dan ligt het aan het instrument: een reparatiewerkplaats of een leraar moet ernaar luisteren.",
  pl: "zostaje na jednym progu albo na jednej strunie, niezależnie od palcowania i od tego, jak delikatnie się gra, albo ustępuje dopiero pod bardzo mocnym dociskiem, to sprawa instrumentu: powinien to usłyszeć serwis lub nauczyciel.",
  "pt-BR": "continuar num só traste ou numa só corda, seja qual for a forma de pressionar e por mais leve que se toque, ou só uma pressão muito forte o resolver, é o instrumento: um luthier ou um professor deve ouvi-lo.",
};

const ENGLISH_LEFT = word("the|and|with|your|when|how|why|what|should|it is");
const words = (text: string) => text.trim().split(/\s+/).filter(Boolean).length;

describe("advl-a: the staged words are staged, not shipped", () => {
  it("none of these languages is answered from, and the app's own glob does not reach the staging folder", () => {
    for (const lng of LANGS) expect(ADVICE_LANGS).not.toContain(lng);
    expect(Object.keys(TEXT).filter((p) => p.includes("staging"))).toEqual([]);
  });
});

for (const lng of LANGS) {
  describe(`advl-a: staged advice in ${lng}`, () => {
    const file = STAGED[`./text/staging/${lng}.json`];
    const entries = file?.entries ?? {};
    const shipped = (TEXT[`./text/${lng}.json`]?.entries ?? {}) as Record<string, { answer: string }>;
    const isNew = (id: string) => !(id in shipped);

    it("names its language and has every English id, in the English order", () => {
      expect(file?.lng).toBe(lng);
      expect(Object.keys(entries)).toEqual([...ADVICE_IDS]);
    });

    it("heads every entry with the question it answers: a question word, short, never the player, never tuning", () => {
      const bad: string[] = [];
      const seen = new Set<string>();
      for (const id of ADVICE_IDS) {
        const title = entries[id]?.title;
        if (typeof title !== "string" || title.trim() !== title || title === "") {
          bad.push(`${id}: no title`);
          continue;
        }
        if ([...title].length > TITLE_MAX) bad.push(`${id}: ${[...title].length} characters`);
        if (!OPENS[lng].test(title)) bad.push(`${id}: not phrased as a question "${title}"`);
        if (/[.?!:;,。？]$/.test(title)) bad.push(`${id}: ends in punctuation`);
        if (/\p{N}/u.test(title)) bad.push(`${id}: a digit`);
        if (!/^\p{Lu}/u.test(title)) bad.push(`${id}: not capitalised`);
        for (const re of PERSON[lng]) if (re.test(title)) bad.push(`${id}: speaks of the player "${title}"`);
        if (TUNING[lng].test(title)) bad.push(`${id}: tuning`);
        if (seen.has(title.toLocaleLowerCase(lng))) bad.push(`${id}: a title twice`);
        seen.add(title.toLocaleLowerCase(lng));
      }
      expect(bad).toEqual([]);
    });

    it("leaves the answers the language already had where they are, and gives each new entry an answer within the bound", () => {
      const bad: string[] = [];
      for (const id of ADVICE_IDS) {
        const answer = entries[id]?.answer;
        if (!isNew(id)) {
          if (answer !== undefined) bad.push(`${id}: an answer staged for an entry text/${lng}.json already answers`);
          if (!shipped[id].answer?.trim()) bad.push(`${id}: no answer in text/${lng}.json`);
          continue;
        }
        if (typeof answer !== "string" || answer.trim() === "") {
          bad.push(`${id}: no answer`);
          continue;
        }
        const max = id === TRIAGE_ID ? TRIAGE_MAX : ANSWER_MAX;
        if (words(answer) > max) bad.push(`${id}: ${words(answer)} words over ${max}`);
        if (/\p{N}/u.test(answer)) bad.push(`${id}: a digit`);
        if (/[!¡]/.test(answer)) bad.push(`${id}: an exclamation mark`);
        if (!/\.$/.test(answer)) bad.push(`${id}: does not end with a full stop`);
        if (TUNING[lng].test(answer)) bad.push(`${id}: tuning`);
      }
      expect(bad).toEqual([]);
    });

    it("has the caveat: one sentence opening with 'if', saying word for word what the triage entry's instrument sentence says", () => {
      const caveat = file?.caveat ?? "";
      const triage = entries[TRIAGE_ID]?.answer ?? "";
      expect(caveat).toMatch(IF[lng]);
      expect(caveat.split(/[.!?](\s|$)/).filter((s) => s && s.trim()).length).toBe(1);
      expect(SHARED[lng].length).toBeGreaterThan(60);
      expect(file?.caveatShared).toBe(SHARED[lng]);
      expect(caveat).toContain(SHARED[lng]);
      expect(triage).toContain(SHARED[lng]);
      expect(caveat).toMatch(/\.$/);
      expect(caveat).not.toMatch(/\p{N}/u);
      for (const re of PERSON[lng]) expect(caveat).not.toMatch(re);
      expect(caveat).not.toMatch(TUNING[lng]);
    });

    it("leaves no English untranslated", () => {
      const bad: string[] = [];
      if (file?.caveat === en.caveat) bad.push("caveat: the English");
      for (const id of ADVICE_IDS) {
        const e = entries[id] ?? {};
        if (e.title === EN[id].title) bad.push(`${id}: the English title`);
        if (e.answer === EN[id].answer) bad.push(`${id}: the English answer`);
        for (const text of [e.title ?? "", ...(isNew(id) ? [e.answer ?? ""] : [])]) {
          if (ENGLISH_LEFT.test(text)) bad.push(`${id}: English words in "${text}"`);
        }
      }
      if (ENGLISH_LEFT.test(file?.caveat ?? "")) bad.push("caveat: English words");
      expect(bad).toEqual([]);
    });
  });
}
