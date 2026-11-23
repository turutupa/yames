/**
 * No streak anywhere (e2e finding 7; owner, 2026-11-22; DESIGN): a player is
 * never shown or told a count of days practised in a row, in any language. A
 * count a missed day resets punishes the day, not the playing. What stands in
 * its place is what was played: minutes, Sessions, Takes.
 *
 * A run of beats or bars inside one Take ("Best streak", "Streak holding" in
 * the tools' spoken tips) is a measured fact of the playing and is not this.
 */
import { describe, expect, it } from "vitest";
import fs from "node:fs";
import path from "node:path";

const LOCALES = path.resolve(process.cwd(), "src/locales");

function strings(lng: string): Record<string, string> {
  const out: Record<string, string> = {};
  const walk = (o: Record<string, unknown>, prefix: string) => {
    for (const [k, v] of Object.entries(o)) {
      if (v !== null && typeof v === "object") walk(v as Record<string, unknown>, `${prefix}${k}.`);
      else out[`${prefix}${k}`] = String(v);
    }
  };
  for (const f of fs.readdirSync(path.join(LOCALES, lng))) {
    walk(JSON.parse(fs.readFileSync(path.join(LOCALES, lng, f), "utf8")), "");
  }
  return out;
}

const LANGS = fs.readdirSync(LOCALES).filter((d) => fs.statSync(path.join(LOCALES, d)).isDirectory());

/** The sentences that said "your streak" and say "Takes" now. */
const SAID_STREAK = [
  "session.progress.emptyBody",
  "session.ungraded.body",
  "session.ungraded.bodyOff",
  "onboarding.audioInput.ask.noDesc",
  "onboarding.tour.learn.progress.bodyOff",
  "help.entry.screen.progress",
];

/** Each language's words for the day count those sentences used, lower case. */
const DAY_COUNT_WORDS: Record<string, string[]> = {
  en: ["streak", "in a row"],
  de: ["serie", "am stück"],
  es: ["racha", "seguidos"],
  fr: ["série", "d'affilée"],
  it: ["serie", "di fila"],
  ja: ["連続"],
  ko: ["연속"],
  nl: ["reeks", "op rij"],
  pl: ["seri", "z rzędu"],
  "pt-BR": ["sequência", "seguidos"],
  ru: ["сери", "подряд"],
  tr: ["seri", "üst üste"],
  vi: ["chuỗi", "liên tiếp"],
  "zh-CN": ["连续"],
  "zh-TW": ["連續"],
};

describe("no count of days in a row", () => {
  it("covers all fifteen languages", () => {
    expect(LANGS.sort()).toEqual(Object.keys(DAY_COUNT_WORDS).sort());
  });

  it.each(LANGS)("%s: the recap's and Progress's day count keys are gone, Progress counts Takes", (lng) => {
    const s = strings(lng);
    expect(Object.keys(s).filter((k) => /^session\.(recap|progress)\.statStreak/.test(k))).toEqual([]);
    expect(s["session.progress.statTakes"]).toBeTruthy();
  });

  it.each(LANGS)("%s: the sentences that promised a streak say what was played", (lng) => {
    const s = strings(lng);
    const said = SAID_STREAK.flatMap((key) => {
      const text = (s[key] ?? "").toLowerCase();
      expect(text, `${lng} ${key}`).not.toBe("");
      return DAY_COUNT_WORDS[lng].filter((w) => text.includes(w)).map((w) => `${key}: "${w}"`);
    });
    expect(said).toEqual([]);
  });

  it("in English, 'streak' is only ever a run of beats inside one run of playing", () => {
    const s = strings("en");
    const left = Object.entries(s)
      .filter(([, v]) => /streak/i.test(v))
      .map(([k]) => k)
      .filter((k) => !k.startsWith("toolTips.") && k !== "coachReport.bestStreak" && k !== "eval.longestStreak");
    expect(left).toEqual([]);
  });
});
