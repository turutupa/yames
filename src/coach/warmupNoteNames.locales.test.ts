/**
 * The Notebook's warm-up note-name row shows an example of each style. The
 * warm-up itself writes the notes with `fixedDoNoteName` (Do, Re, Mi, in Latin
 * letters, whatever the language), so every locale's example must name the
 * same three syllables, in that spelling and order, or the setting promises
 * names the warm-up never shows (78a4c352: fr "Ré", ja "ド", ru "до" …).
 */
import { describe, expect, it } from "vitest";
import { fixedDoNoteName } from "../paths/theory";

type Notebook = { notebook: { warmupNames: Record<string, string> } };
type Session = { session: { practice: Record<string, string> } };
const NOTEBOOKS = import.meta.glob<Notebook>("../locales/*/notebook.json", { eager: true, import: "default" });
const SESSIONS = import.meta.glob<Session>("../locales/*/session.json", { eager: true, import: "default" });
const langOf = (path: string) => path.split("/")[2];

/** The words of a line in order, split on anything that is not a letter. */
const words = (text: string) => text.split(/[^\p{L}]+/u).filter(Boolean);
const inOrder = (text: string, wanted: readonly string[]) => {
  const all = words(text);
  const at = wanted.map((w) => all.indexOf(w));
  return at.every((i) => i >= 0) && at.every((i, n) => n === 0 || i > at[n - 1]);
};

describe("warm-up note-name examples", () => {
  const syllables = ["C", "D", "E"].map(fixedDoNoteName);

  it("cover every locale", () => {
    expect(Object.keys(NOTEBOOKS).map(langOf).sort()).toEqual(Object.keys(SESSIONS).map(langOf).sort());
    expect(Object.keys(NOTEBOOKS).length).toBeGreaterThanOrEqual(15);
  });

  it.each(Object.entries(NOTEBOOKS).map(([path, pack]) => [langOf(path), pack] as const))(
    "%s: the fixed-do example names the warm-up's own Do, Re, Mi, and the letter example C, D, E",
    (_lang, pack) => {
      const names = pack.notebook.warmupNames;
      expect(syllables).toEqual(["Do", "Re", "Mi"]);
      expect(inOrder(names.fixedDo, syllables), names.fixedDo).toBe(true);
      expect(inOrder(names.letters, ["C", "D", "E"]), names.letters).toBe(true);
    },
  );

  it.each(Object.entries(SESSIONS).map(([path, pack]) => [langOf(path), pack] as const))(
    "%s: the warm-up's line has a place for the notes",
    (_lang, pack) => {
      expect(pack.session.practice.warmupOpeningNotes).toContain("{{notes}}");
    },
  );
});
