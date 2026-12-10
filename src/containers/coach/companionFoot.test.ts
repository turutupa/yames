/**
 * The Progress week footer's order (w3-polish copy, 2026-12-10): "Sessions 3 ·
 * Takes 6 · Minutes 2", the two counts together, in all fifteen languages.
 * Label-then-number stays: it is plural-safe where "4 Sessions" is not.
 */
import { describe, expect, it } from "vitest";
import fs from "node:fs";
import path from "node:path";

const LOCALES = path.resolve(process.cwd(), "src/locales");

describe("the week footer", () => {
  for (const lng of fs.readdirSync(LOCALES)) {
    it(`${lng}: sessions, then takes, then minutes`, () => {
      const weekly = JSON.parse(fs.readFileSync(path.join(LOCALES, lng, "companion.json"), "utf8")).companion.weekly;
      for (const key of ["foot", "footLeftOut"]) {
        const s: string = weekly[key];
        const at = (p: string) => s.indexOf(`{{${p}}}`);
        expect(at("sessions"), `${lng} ${key}`).toBeGreaterThanOrEqual(0);
        expect(at("sessions") < at("takes") && at("takes") < at("minutes"), `${lng} ${key}: ${s}`).toBe(true);
      }
    });
  }
});
