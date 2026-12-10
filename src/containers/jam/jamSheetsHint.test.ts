/**
 * Jam's first-visit hint names the two buttons by the words on them
 * (w3-polish jam-band, 2026-12-10). It said "Chords is your cheat sheet", and
 * the button is labelled "Cheat sheet": a player looked for a "Chords" button.
 */
import { describe, expect, it } from "vitest";
import fs from "node:fs";
import path from "node:path";

const LOCALES = path.resolve(process.cwd(), "src/locales");
const read = (lng: string, ns: string) =>
  JSON.parse(fs.readFileSync(path.join(LOCALES, lng, `${ns}.json`), "utf8"));

describe("the jam-sheets hint", () => {
  it("in English: \"Set up changes the band; Cheat sheet has the chords.\"", () => {
    expect(read("en", "onboarding").onboarding.hints.jamSheets.body).toBe(
      "Set up changes the band; Cheat sheet has the chords.",
    );
  });

  for (const lng of fs.readdirSync(LOCALES)) {
    it(`${lng}: names Set up and Cheat sheet as their buttons say (a declined form may change the ending)`, () => {
      const body: string = read(lng, "onboarding").onboarding.hints.jamSheets.body;
      const jam = read(lng, "jam").jam;
      for (const label of [jam.sheet.setUp, jam.cheat.label] as string[]) {
        expect(body.toLowerCase(), `${lng} hint names "${label}"`).toContain(label.slice(0, 5).toLowerCase());
      }
    });
  }
});
