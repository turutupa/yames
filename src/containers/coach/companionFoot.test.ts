/**
 * The Progress week footer's order (w3-polish copy, 2026-12-10; w3-sizes I.3
 * P3): "Sessions 4 (58 min) · Takes 9 (5 min)", each count with its time, in
 * all fifteen languages. Label-then-number stays: it is plural-safe where
 * "4 Sessions" is not. The bare minutes are gone: the times say them.
 */
import { describe, expect, it } from "vitest";
import fs from "node:fs";
import path from "node:path";

const LOCALES = path.resolve(process.cwd(), "src/locales");

describe("the week footer", () => {
  for (const lng of fs.readdirSync(LOCALES)) {
    it(`${lng}: sessions and their time, then takes and theirs`, () => {
      const weekly = JSON.parse(fs.readFileSync(path.join(LOCALES, lng, "companion.json"), "utf8")).companion.weekly;
      for (const key of ["foot", "footLeftOut"]) {
        const s: string = weekly[key];
        const at = (p: string) => s.indexOf(`{{${p}}}`);
        expect(at("sessions"), `${lng} ${key}`).toBeGreaterThanOrEqual(0);
        const order = ["sessions", "sessionTime", "takes", "takeTime"].map(at);
        expect(order.every((i, n) => i >= 0 && (n === 0 || i > order[n - 1])), `${lng} ${key}: ${s}`).toBe(true);
        expect(at("minutes"), `${lng} ${key}: no bare minutes`).toBe(-1);
      }
    });
  }
});
