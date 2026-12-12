// The same three screens (Today, a Session result, Ask in a Session) in two
// themes (Ivory, light; Ember, dark) and two languages (Spanish, Japanese):
// not for overflow (the layout suite has that) but for whether the product
// still reads as one thing. Driven by test ids and digits, never by English
// words, so it walks any language.
import { linesFrom } from "./harness.mjs";
import { Driver } from "../lib/webdriver.mjs";
import { resultNumbers, extrasAgree, evennessOfRow, modelMenu } from "./flows.mjs";

const COMBOS = [
  { theme: "ivory", language: "es" },
  { theme: "ember", language: "es" },
  { theme: "ivory", language: "ja" },
  { theme: "ember", language: "ja" },
  // The Italian strings were reworked on 2026-11-22: one look at a result in Italian.
  { theme: "ember", language: "it" },
  // Finding 28 in English: the guitarist plays the first Path's first Exercise whatever is on
  // screen (as happens in the other languages), so the Take has extra notes and the big number is them.
  { theme: "ivory", language: "en", wrong: true },
];

export default {
  name: "looks-languages",
  title: "Today, a Session result and Ask in Ivory and Ember, in Spanish and Japanese",
  covers: "four launches (theme × language): Today at 5 minutes, the first Take's result, Ask as a drawer in the Session; untranslated English left on screen",
  minutes: 7,
  /** @param {import('./harness.mjs').Journey} J @param {import('./harness.mjs').AppWorld} w */
  async run(J, w) {
    w.seedReturning();
    w.size = [1280, 960];
    J.note("Exercise titles are translated, so the guitarist cannot always tell which Exercise is on screen; it then plays the first Path's first Exercise. A result here can be a miss for that reason: this journey is for the look of the screens, not their verdicts.");
    for (const { theme, language, wrong } of COMBOS) {
      w.patchSettings({ theme, language });
      let d;
      const tag = `${theme}-${language}`;
      await J.step(`${tag}-today`, {
        press: `Launch with theme ${theme}, language ${language}; 5 minutes`,
        expect: "Today in that theme and language: the same layout and hierarchy as in English; no English left over",
      }, async (s) => {
        d = await w.launch({ ready: /\S/ });
        await d.waitFor(`return !!document.querySelector('[data-testid="today-start"]')`, 60000);
        // "What's new" / the tour offer: dismiss by their test-free close if present (any language): Escape.
        await d.exec(`document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true })); return true;`);
        await d.clickText(/^5$/);
        const t = await w.settle();
        const lang = await d.exec(`return document.documentElement.lang`);
        s.check("finding 14: <html lang> is the chosen language", lang === language || lang?.startsWith(`${language}-`), `lang="${lang}"`);
        s.keep("englishLeft", englishLines(t));
      });
      await J.step(`${tag}-result`, {
        press: "Start; the first Take (a good one)",
        expect: "The result in that theme and language: the verdict, the coach's note, the bar strip, the fact line, the buttons",
      }, async (s) => {
        await d.clickTestId("today-start", 10000);
        await d.waitFor(`return !!document.querySelector('[data-testid="session-exit"]')`, 30000);
        // Past a warm-up (timed block) to a Take: the timed block's skip is its Next link; "n" is its key.
        for (let i = 0; i < 6; i++) {
          const kind = await d.exec(`return document.querySelector('[data-testid="session-timed"]')?.dataset.kind ?? null`);
          if (!kind) break;
          await d.exec(`document.activeElement?.blur?.(); document.dispatchEvent(new KeyboardEvent('keydown', { key: 'n', code: 'KeyN', bubbles: true })); return true;`);
          await d.waitFor(`return document.querySelector('[data-testid="session-timed"]')?.dataset.kind !== ${JSON.stringify(kind)}`, 5000);
        }
        // Exercise titles are translated: the placement block is the first Path's first Exercise.
        const here = (wrong ? null : await w.exerciseHere()) ?? (await import("../lib/exercises.mjs")).placementExercise((await import("../lib/exercises.mjs")).loadPath("rhythm-foundations"));
        // The big button by its test id: its words are the language's.
        const t0 = Date.now() - 1000;
        const r = await w.playTake(here.exercise, "good", { startTestId: "session-big", bpmRe: /Start take|Go again/ });
        s.keep("result", r.text.split("\n").map((l) => l.trim()).filter(Boolean).slice(0, 18).join(" / "));
        s.keep("englishLeft", englishLines(await d.text()));
        // Findings 2 and 28 in this language: the big number (when it is the extra notes) is the count
        // in the bars the verdict judged, the fact line the store's measures.extras, the note one of them.
        const row = w.takesSince(t0).at(-1);
        const nums = await resultNumbers(d).catch(() => null);
        if (row && nums && row.caught) {
          const ex = extrasAgree(nums, row.facts?.measures?.extras, language, row.facts?.measures?.pass);
          s.keep("numbers", { metric: nums.metric, headline: nums.headline, facts: nums.facts, note: nums.note.slice(0, 3) });
          s.check("findings 2 and 28: one extra-notes count per stretch on the result (headline = the judged bars', fact line = the Take's, note one of them)", ex.ok, JSON.stringify(ex.seen));
          // Finding 6 in this language: an evenness headline is the store's evenness (evennessOf).
          const ev = evennessOfRow(row);
          if (nums.metric === "timingEvenness") s.check("finding 6: the evenness headline is the stored Take's", nums.headline === ev, `${nums.headline} vs ${ev}`);
        } else s.keep("numbers", `no caught Take to compare (${row ? "not caught" : "no row"})`);
      });
      await J.step(`${tag}-ask`, {
        press: "Ask (the Ask key, Shift+?)",
        expect: "Ask as a drawer: in that language, the same parts as in English",
      }, async (s) => {
        await d.exec(`document.activeElement?.blur?.(); return true;`);
        await d.pressChord([Driver.SHIFT, "?"]);
        let open = await d.waitFor(`return !!document.querySelector('[data-testid="ask-panel"]')`, 4000);
        if (!open) {
          await d.exec(`const b = [...document.querySelectorAll('button')].find((x) => x.querySelector('.coach-glyph, svg') && /ask/i.test(x.className)); if (b) b.click(); return !!b;`);
          open = await d.waitFor(`return !!document.querySelector('[data-testid="ask-panel"]')`, 4000);
        }
        s.check("Ask opened", open);
        const t = await w.settle();
        s.keep("englishLeft", englishLines(t));
        // The Ask helper (router leg): offered in English only; in other languages no row at all.
        if (open) {
          const menu = await modelMenu(d).catch((e) => `ERROR ${e.message}`);
          s.keep("modelMenu", menu);
          const row = /1\.7B/.test(menu);
          s.check(`the Ask helper row ${language === "en" ? "is offered (English)" : "is absent (not English)"}`, language === "en" ? row : !row, menu.slice(0, 400));
          s.check("nothing is downloading by itself", !/Downloading|\d+(\.\d+)? of 1\.8 GB/i.test(menu));
        }
      });
      await J.step(`${tag}-leave`, { press: "Close Ask; Exit, Leave; close the app", expect: "Back on Today; closed" }, async () => {
        await d.clickTestId("ask-close").catch(() => {});
        await d.clickTestId("session-exit");
        await d.waitFor(`return !!document.querySelector('[data-testid="leave-session"]') || !document.querySelector('[data-testid="session-exit"]')`, 3000);
        await d.clickTestId("leave-session-leave").catch(() => {});
        await d.waitFor(`return !!document.querySelector('[data-testid="today-start"]')`, 15000);
        await w.quit();
      });
    }
  },
};

/** Lines that read as English sentences (three or more English words) on a page that should be in another language. */
function englishLines(text) {
  const common = /\b(the|and|your|you|this|that|with|from|not|take|takes|bar|bars|notes|session|today|start|again|play)\b/gi;
  return text
    .split("\n")
    .map((l) => l.trim())
    .filter((l) => l.length > 8 && (l.match(common) ?? []).length >= 2 && /^[\x20-\x7E’·…]+$/.test(l))
    .slice(0, 12);
}
