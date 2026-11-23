/**
 * Leg e2fc, the measurement (not a gate): with no model, what Ask's rule chain gives the labelled questions of
 * the fresh advice sets en-13 to en-18, before and after `searchRefuses`. Skipped unless `YAMES_E2FC_SETS` names
 * the folder holding `en-13.json` ... `en-18.json` (they live on another branch and are never copied here). It
 * prints its counts and quotes and asserts only what the fix promises: no question `searchRefuses` reads as a
 * symptom is answered by search.
 *
 * "Before" is what search would have quoted had the chain reached it: tuning, cards and help come first and
 * are unchanged, so a question none of them answered reached search before the fix.
 */
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { afterEach, beforeAll, describe, expect, it } from "vitest";
import { answerSearchFor } from "../../coach/ask/search";
import { fakeHost, toolCtx } from "../../coach/tools/fakeHost";
import type { PathDoc } from "../../paths/format";
import { loadAllPacks } from "../../session/packs";
import { answerByRules, searchRefuses } from "./askAnswerers";
import { __resetAskStoreForTests } from "./askStore";
import { __setAskToolsForTests, askToolContext } from "./askTools";

const DIR = process.env.YAMES_E2FC_SETS ?? "";
const SETS = ["en-13", "en-14", "en-15", "en-16", "en-17", "en-18"];

type SetFile = { questions: Array<{ q: string; expect: string[] }>; groups?: { symptom?: string[]; everyday?: string[] } };

let en: PathDoc[] = [];

describe.skipIf(DIR === "")("e2fc: the fresh sets through the chain, no model", () => {
  beforeAll(async () => {
    en = await loadAllPacks("en");
  }, 120_000);
  afterEach(() => {
    __setAskToolsForTests(null, null);
    __resetAskStoreForTests();
  });

  /** The engine after the fix, and the passage search would have quoted before it (null for none). */
  function run(q: string): { after: string | null; before: string | null } {
    __resetAskStoreForTests();
    __setAskToolsForTests(fakeHost({ view: "today", paths: en }), toolCtx({ screen: "today", locale: "en" }));
    const after = answerByRules(q, () => "en");
    if (after !== null) return { after, before: after === "search" ? "(same as after)" : null };
    const found = answerSearchFor(q, { language: "en", paths: en, progress: askToolContext()?.progress ?? null, played: null });
    return { after, before: found ? `${found.hit.pathId} / ${found.hit.stepId}: ${found.hit.text.slice(0, 90)}` : null };
  }

  it("prints before and after, and no symptom question gets a passage", () => {
    const out: string[] = [];
    let symptomTotal = 0;
    let symptomBefore = 0;
    let symptomAfter = 0;
    let techTotal = 0;
    let techLost = 0;
    let techSearched = 0;
    const quotes: string[] = [];
    const engines = new Map<string, number>();
    for (const name of SETS) {
      const file = JSON.parse(readFileSync(join(DIR, `${name}.json`), "utf8")) as SetFile;
      const symptoms = file.groups?.symptom ?? [];
      let sb = 0;
      let sa = 0;
      for (const q of symptoms) {
        const r = run(q);
        if (r.after !== null) engines.set(r.after, (engines.get(r.after) ?? 0) + 1);
        if (r.after === "search") {
          sa++;
          const found = answerSearchFor(q, { language: "en", paths: en, progress: null, played: null });
          out.push(`  STILL ${name}: "${q}" -> ${found ? `${found.hit.pathId} / ${found.hit.stepId}: ${found.hit.text.slice(0, 90)}` : "?"}`);
        } else if (r.before !== null && searchRefuses(q, "en")) {
          sb++;
          if (quotes.length < 5) quotes.push(`${name}: "${q}" -> ${r.before}`);
        }
      }
      let tl = 0;
      let ts = 0;
      for (const { q } of file.questions) {
        const r = run(q);
        if (r.after === "search") ts++;
        else if (r.before !== null && searchRefuses(q, "en")) {
          tl++;
          out.push(`  LOST ${name}: "${q}" -> ${r.before}`);
        }
      }
      out.push(`${name}: symptom/fault ${symptoms.length}: a passage before ${sb + sa}, after ${sa}; technique ${file.questions.length}: a passage after ${ts}, lost ${tl}`);
      symptomTotal += symptoms.length;
      symptomBefore += sb + sa;
      symptomAfter += sa;
      techTotal += file.questions.length;
      techLost += tl;
      techSearched += ts;
    }
    out.push(`TOTAL symptom/fault ${symptomTotal}: a passage before ${symptomBefore}, after ${symptomAfter}`);
    out.push(`TOTAL technique ${techTotal}: a passage after ${techSearched}, lost ${techLost}`);
    out.push(`symptom/fault answered by an engine after the fix: ${[...engines].map(([k, v]) => `${k} ${v}`).join(", ") || "none"}`);
    out.push("QUOTES (before):", ...quotes.map((s) => `  ${s}`));
    console.log(["E2FC-MEASURE", ...out].join("\n"));
    // What the fix promises, nothing more (review e2fc, finding 1): a question the lookup reads as a symptom is
    // never answered by search, in any set or group.
    const passaged = SETS.flatMap((name) => {
      const file = JSON.parse(readFileSync(join(DIR, `${name}.json`), "utf8")) as SetFile;
      return [...(file.groups?.symptom ?? []), ...(file.groups?.everyday ?? []), ...file.questions.map((x) => x.q)];
    }).filter((q) => searchRefuses(q, "en") && run(q).after === "search");
    expect(passaged).toEqual([]);
  }, 300_000);
});
