import { describe, expect, it } from "vitest";
import fs from "node:fs";
import path from "node:path";

/**
 * Finding 18 (end-to-end run, 2026-11-22): the Not now receipt said
 * "Settings → Coach → Practice reminder", and the section it points at is
 * called "Practice Coach". One name everywhere: every string that points at
 * the section names it as its own heading does (`settings.coach.title`),
 * and the Settings tab that opens it carries the same name. The way into
 * Settings is written the same way in all of them.
 */

const dir = path.join(process.cwd(), "src/locales");
const LOCALES = fs.readdirSync(dir).filter((d) => fs.statSync(path.join(dir, d)).isDirectory());

const POINTERS: readonly (readonly [string, string])[] = [
  ["notebook", "notebook.ui.notNowDone"],
  ["notebook", "notebook.reminder.instrument.notNowHidden"],
  ["notebook", "notebook.reminder.instrument.notNowForGood"],
  ["companion", "companion.hidden"],
  ["companion", "companion.hiddenUntilAsked"],
  ["coach", "coachStatus.state.update"],
  ["coach", "coachStatus.state.unplaced"],
];

function read(locale: string, file: string): Record<string, unknown> {
  return JSON.parse(fs.readFileSync(path.join(dir, locale, `${file}.json`), "utf8"));
}
function get(o: unknown, key: string): unknown {
  return key.split(".").reduce<unknown>((a, k) => (a && typeof a === "object" ? (a as Record<string, unknown>)[k] : undefined), o);
}

describe("one name for the Practice Coach section (finding 18)", () => {
  it("covers all fifteen locales", () => {
    expect(LOCALES.length).toBe(15);
  });

  it.each(LOCALES)("%s: every pointer names the section as its heading does", (locale) => {
    const settings = read(locale, "settings");
    const title = get(settings, "settings.coach.title") as string;
    expect(get(settings, "settings.tabs.smartCoach")).toBe(title);
    // The way into Settings, as the hotkey list names the Settings screen.
    const way = get(settings, "settings.hotkeys.actions.settings") as string;
    expect(typeof way).toBe("string");
    for (const [file, key] of POINTERS) {
      const line = get(read(locale, file), key);
      expect(typeof line, `${locale} ${key}`).toBe("string");
      const steps = (line as string).split(" → ");
      expect(steps.length, `${locale} ${key} points at a section`).toBeGreaterThan(1);
      // The step after Settings is the section, and it begins with the heading's
      // words (a language may join a case ending to it: "Pratik Koçu'ndan").
      expect(steps[1].startsWith(title), `${locale} ${key}: "${steps[1]}" against "${title}"`).toBe(true);
      expect(steps[0].endsWith(way), `${locale} ${key}: "${steps[0]}" against "${way}"`).toBe(true);
    }
  });
});
