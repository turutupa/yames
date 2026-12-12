/**
 * Italian says "il take" (masculine, the owner's rule), never "la take", in
 * every Italian locale file (pol3a: the relay's note on the Italian Take
 * gender; strfix: the sweep over all of src/locales/it, not ask.json alone).
 */
import { readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
// Not beside the locales: a file there reads as a language (choicePrompt.test lists the folder).

const IT = join(process.cwd(), "src/locales/it");

function strings(node: unknown, out: string[] = []): string[] {
  if (typeof node === "string") out.push(node);
  else if (node && typeof node === "object") for (const v of Object.values(node)) strings(v, out);
  return out;
}

/** A feminine word bound to "take": an article, a determiner or an adjective before it, or a participle after it. */
const FEMININE: RegExp[] = [
  /\b(la|una|della|nella|sulla|alla|dalla|le|delle|nelle|sulle|alle|dalle|tue|sue|mie|questa|queste|quella|quelle|ultima|ultime|stessa|stesse|nessuna|varie|nuova|altra)\s+take\b/i,
  /\bl'ultima\s+take\b/i,
  /\b(tua|mia|sua|vostra|nostra)\s+take\b/i,
  /\bprima\s+take\b/i,
  /\btake\b[^.!?:;"]{0,25}\b(pulita|valutata|registrata|suonata|salvata|segnata|superata|intera|successiva|riuscita|stata|finita|scivolata|andate|salvate|valutate|segnate|registrate)\b/i,
];

/**
 * False friends met in the sweep: a feminine word near "take" that is not
 * bound to it. Each is the exact sentence fragment that matched.
 */
const EXCEPTIONS: RegExp[] = [
  // settings.json capture hint: "ogni Take, jam e suonata libera": "suonata" is the noun (a free play), not a participle of take.
  /\bTake, jam e suonata libera\b/,
];

const files = readdirSync(IT).filter((f) => f.endsWith(".json"));

describe("src/locales/it: one gender for Take", () => {
  it("reads every Italian locale file", () => {
    expect(files.length).toBeGreaterThan(10);
    expect(files).toContain("ask.json");
    expect(files).toContain("session.json");
  });

  it.each(files)("%s: no feminine article, adjective or participle with take", (file) => {
    const all = strings(JSON.parse(readFileSync(join(IT, file), "utf8")));
    const found = all.filter((s) => FEMININE.some((re) => re.test(s)) && !EXCEPTIONS.some((re) => re.test(s)));
    expect(found).toEqual([]);
  });

  it("the lines the review named are masculine", () => {
    const session = JSON.parse(readFileSync(join(IT, "session.json"), "utf8"));
    const help = JSON.parse(readFileSync(join(IT, "help.json"), "utf8"));
    const all = [...strings(session), ...strings(help)].join("\n");
    expect(all).toContain("nei vari take");
    // w3-attempt moved the tempo to the stepper: the graded start button no longer carries it.
    expect(all).toContain("Avvia il take · valutato");
    expect(all).toContain("Suonato, senza valutazione");
    expect(all).toContain("Ecco com'è andato il take");
    expect(all).toContain("su questo take");
  });

  it("the lines about a take that never name it are masculine too (read-back: the eyes-only take, the graded mode)", () => {
    const session = JSON.parse(readFileSync(join(IT, "session.json"), "utf8"));
    const all = strings(session).join("\n");
    for (const s of ["Questo è per i tuoi occhi", "Quello era per i tuoi occhi", "Non valutato e non ascoltato", "Valutato, ascolto dal tuo"]) expect(all).toContain(s);
    expect(all).not.toMatch(/Questa è per i tuoi occhi|Quella era per i tuoi occhi|Non valutata e non ascoltata|Valutata, ascolto/);
  });
});
