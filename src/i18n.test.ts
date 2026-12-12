import { describe, it, expect } from "vitest";
import fs from "node:fs";
import path from "node:path";
import i18n, { getLanguages } from "./i18n";

/**
 * The loader layer. `test/i18n.locales.test.ts` checks the files on disk; this
 * checks that the runtime bundle Vite assembles from them is the same thing —
 * the glob, the shallow merge and the `_name` extraction all being places the
 * namespace split could go wrong without any file being malformed.
 */

const LOCALES_DIR = path.resolve(process.cwd(), "src/locales");

function onDisk(lang: string): Record<string, unknown> {
  const dir = path.join(LOCALES_DIR, lang);
  const out: Record<string, unknown> = {};
  for (const f of fs.readdirSync(dir).filter((n) => n.endsWith(".json"))) {
    Object.assign(out, JSON.parse(fs.readFileSync(path.join(dir, f), "utf8")));
  }
  delete out._name; // the loader lifts this out into the language list
  return out;
}

describe("i18n loader", () => {
  it("discovers every language directory", () => {
    const dirs = fs
      .readdirSync(LOCALES_DIR, { withFileTypes: true })
      .filter((e) => e.isDirectory())
      .map((e) => e.name)
      .sort();
    expect(getLanguages().map((l) => l.code).sort()).toEqual(dirs);
  });

  it("merges a language's namespaces into the bundle the files describe", () => {
    for (const { code } of getLanguages()) {
      expect(i18n.getResourceBundle(code, "translation"), code).toEqual(onDisk(code));
    }
  });

  it("resolves a key from every namespace", () => {
    // One key per namespace file: if the glob ever drops a file, this is what
    // notices, and it names which screen went missing.
    const t = i18n.getFixedT("en");
    expect(t("common.play")).toBeTruthy();
    expect(t("nav.metronome")).toBeTruthy();
    expect(t("metronome.tap")).toBeTruthy();
    expect(t("drill.mode")).toBeTruthy();
    expect(t("coachCard.clearAll")).toBeTruthy();
    expect(t("zen.fullscreen")).toBeTruthy();
    expect(t("settings.coach.title")).toBeTruthy();
    expect(t("onboarding.welcome.title")).toBeTruthy();
  });

  it("puts English first in the picker and names every language natively", () => {
    const langs = getLanguages();
    expect(langs[0].code).toBe("en");
    for (const { code, name } of langs) expect(name, code).not.toBe(code);
  });

  it("keeps <html lang> on the app's language (e2e finding 14)", async () => {
    expect(document.documentElement.lang).toBe(i18n.language);
    try {
      await i18n.changeLanguage("ja");
      expect(document.documentElement.lang).toBe("ja");
      await i18n.changeLanguage("pt-BR");
      expect(document.documentElement.lang).toBe("pt-BR");
    } finally {
      await i18n.changeLanguage("en");
    }
    expect(document.documentElement.lang).toBe("en");
  });

  it("promises nothing a model does not do in this build (e2e finding 9)", () => {
    const t = i18n.getFixedT("en");
    const said = [
      "coachDownload.stdDesc",
      "coachDownload.studioDesc",
      "settings.coach.brainHint",
      "settings.coach.brainOffHint",
      "settings.coach.brainStudioHint",
      "onboarding.coach.studio.desc",
      "onboarding.coach.studio.note",
      "onboarding.coach.question",
    ].map((k) => [k, t(k)] as const);
    for (const [key, text] of said) {
      expect(text, key).not.toBe(key);
      // Ask answers from the app's own rules, a model decides no timing, plans
      // nothing, and writes no Session note (help.coach.modelSelector).
      expect(text, key).not.toMatch(/Q&A|timing decisions|polyrhythm|practice plans|richer feedback|writes the coach's tips|AI coaching/i);
    }
    expect(t("onboarding.coach.question")).toMatch(/some of the coach's notes/);
  });

  it("the model's status lines say what the build does, in every state (e2e finding 9, second pass)", () => {
    const keys = [
      "statusTemplateBuild", "statusNoModel", "statusReadyNotLoaded", "statusWarmingUp", "statusNoCoachModel",
      "tiersAllModel", "tiersTipsTemplate", "tiersTipsTemplateMeasured", "brainStandardHint",
    ];
    for (const { code } of getLanguages()) {
      const t = i18n.getFixedT(code);
      for (const k of keys) {
        const text = t(`settings.coach.${k}`, { seconds: "1.0" });
        expect(i18n.exists(`settings.coach.${k}`, { lng: code, fallbackLng: [] }), `${code} ${k}`).toBe(true);
        // No model leaves every note the app's own, not "short written tips"; a
        // session loads nothing; no "Reports: AI" (a Session's notes stay the app's).
        if (code === "en") expect(text, k).not.toMatch(/written tips|instant templates|Reports: AI|use the AI|start practising|The floor/i);
      }
      expect(t("coachModel.name", { tier: "Standard", model: "Qwen3 4B" }), code).toBe("Standard · Qwen3 4B");
    }
  });

  it("says one part, and two parts, in the proposals that count them (e2e finding 13)", () => {
    const t = i18n.getFixedT("en");
    expect(t("coachTools.propose.startToday", { minutes: 5, parts: 1, count: 1, title: "A" })).toBe("Start today's 5 minutes: 1 part, first A");
    expect(t("coachTools.propose.startToday", { minutes: 15, parts: 3, count: 3, title: "A" })).toBe("Start today's 15 minutes: 3 parts, first A");
    expect(t("coachTools.propose.setMinutes", { from: 10, to: 5, parts: 1, count: 1 })).toBe("Today: 10 → 5 minutes, 1 part");
    expect(t("coachTools.propose.setFocus", { from: "a", to: "b", parts: 1, count: 1 })).toBe("Today from b instead of a, 1 part");
    // Every language that has plural forms has the ones it needs, for each of the three.
    for (const { code } of getLanguages()) {
      const forms = new Intl.PluralRules(code).resolvedOptions().pluralCategories;
      if (forms.length < 2) continue;
      for (const key of ["startToday", "setMinutes", "setFocus"]) {
        // "many" is a form of its own only where small numbers use it (ru, pl);
        // elsewhere (fr, es, it, pt: a million) it falls back to the base key.
        const needed = forms.filter((f) => f === "one" || f === "other" || f === "few" || (f === "many" && forms.includes("few")));
        for (const form of needed) {
          expect(i18n.exists(`coachTools.propose.${key}_${form}`, { lng: code, fallbackLng: [] }), `${code} ${key}_${form}`).toBe(true);
        }
      }
    }
  });
});
