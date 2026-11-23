import { describe, expect, it } from "vitest";
import fs from "node:fs";
import path from "node:path";
import enSettings from "../../locales/en/settings.json";
import enNotebook from "../../locales/en/notebook.json";
import trSettings from "../../locales/tr/settings.json";

/**
 * Finding 17 (end-to-end run, 2026-11-22): Settings showed "Only When I Ask".
 * The string is "Only when I ask"; `.toggle-btn` carries
 * `text-transform: capitalize` for its one-word labels and turned every word
 * of a phrase into a capital. Happy-dom computes no stylesheet, so the rule
 * that undoes it is read from the CSS itself; the layout suite
 * (`tests/layout/edges.spec.ts`) reads the drawn words in a real browser.
 */

const root = process.cwd();
const chrome = fs.readFileSync(path.join(root, "src/styles/chrome.css"), "utf8");

describe("the Practice Coach section in sentence case (finding 17)", () => {
  it("its choices are not capitalised word by word", () => {
    const rule = chrome.match(/(^|\n)#settings-coach \.toggle-btn \{([^}]*)\}/);
    expect(rule, "a #settings-coach .toggle-btn rule in chrome.css").not.toBeNull();
    expect(rule![2]).toMatch(/text-transform:\s*none/);
  });

  it("the strings themselves are sentence case", () => {
    expect(enNotebook.notebook.suggestions.asked).toBe("Only when I ask");
    const c = enSettings.settings.coach;
    expect([c.voiceName, c.scoringMode, c.stance]).toEqual(["Voice name", "Scoring mode", "Coaching style"]);
    const tr = trSettings.settings.coach;
    expect([tr.voiceName, tr.scoringMode, tr.verbosity]).toEqual(["Ses adı", "Puanlama modu", "Konuşma sıklığı"]);
  });
});
