import { afterEach, describe, expect, it } from "vitest";
import type { CoachCapabilities, CoachGenKind } from "../../ipc";
import type { BrainTier } from "../../types";
import { asksUseModel, choiceRequest, proseUsesModel, __setProseEnabledForTests } from "./model";
import {
  modelMay,
  residentRole,
  ROUTER_LANGS,
  routerCatalogueText,
  routerCatalogueVersion,
  routerLangOn,
  versionHash,
  __setRouterLangsForTests,
  type ModelUse,
  type RoleCaps,
} from "./routerModel";

type Caps = Pick<CoachCapabilities, "modelResident" | "backend" | "modelRole" | "routerCatalogue">;

const APP = routerCatalogueVersion();

/** The selector's options, as the capabilities report each one resident. */
const OPTIONS: Record<"off" | "standard" | "full" | "router" | "routerOtherVersion", { tier: BrainTier; caps: Caps }> = {
  off: { tier: "off", caps: { modelResident: false, backend: "vulkan", modelRole: null, routerCatalogue: null } },
  standard: { tier: "standard", caps: { modelResident: true, backend: "vulkan", modelRole: "stock", routerCatalogue: null } },
  full: { tier: "full", caps: { modelResident: true, backend: "vulkan", modelRole: "stock", routerCatalogue: null } },
  router: { tier: "standard", caps: { modelResident: true, backend: "vulkan", modelRole: "router", routerCatalogue: APP } },
  routerOtherVersion: { tier: "standard", caps: { modelResident: true, backend: "vulkan", modelRole: "router", routerCatalogue: "cv1-0000000000000000" } },
};

const KINDS: readonly CoachGenKind[] = ["tip", "greeting", "report", "summary", "chat", "drill"];

const USES: readonly ModelUse[] = [...KINDS.map((gen): ModelUse => ({ kind: "generate", gen })), { kind: "choice" }, { kind: "prose" }];

function label(use: ModelUse): string {
  return use.kind === "generate" ? use.gen : use.kind;
}

/** What each option may be asked, written out: the table the brief asks for. */
const EXPECTED: Record<keyof typeof OPTIONS, Record<string, boolean>> = {
  off: { tip: false, greeting: false, report: false, summary: false, chat: false, drill: false, choice: false, prose: false },
  standard: { tip: true, greeting: true, report: true, summary: true, chat: true, drill: true, choice: true, prose: true },
  full: { tip: true, greeting: true, report: true, summary: true, chat: true, drill: true, choice: true, prose: true },
  router: { tip: false, greeting: false, report: false, summary: false, chat: false, drill: false, choice: true, prose: false },
  routerOtherVersion: { tip: false, greeting: false, report: false, summary: false, chat: false, drill: false, choice: false, prose: false },
};

afterEach(() => {
  __setRouterLangsForTests(null);
  __setProseEnabledForTests(null);
});

describe("modelMay: every kind under every option", () => {
  for (const [option, { caps }] of Object.entries(OPTIONS) as [keyof typeof OPTIONS, (typeof OPTIONS)[keyof typeof OPTIONS]][]) {
    for (const use of USES) {
      it(`${option}: ${label(use)} → ${EXPECTED[option][label(use)]}`, () => {
        expect(modelMay(use, caps)).toBe(EXPECTED[option][label(use)]);
      });
    }
  }

  it("an older Rust side that names no role is a stock model", () => {
    const caps: RoleCaps = { modelResident: true };
    expect(residentRole(caps)).toBe("stock");
    for (const use of USES) expect(modelMay(use, caps)).toBe(true);
  });

  it("a cold router (its warm-up owed) is asked nothing until it is warm", () => {
    const cold = { ...OPTIONS.router.caps, routerCold: true };
    for (const use of USES) expect(modelMay(use, cold)).toBe(false);
    expect(modelMay({ kind: "choice" }, { ...cold, routerCold: false })).toBe(true);
  });

  it("a router whose version nobody stated is asked nothing", () => {
    const caps: RoleCaps = { modelResident: true, modelRole: "router", routerCatalogue: "" };
    for (const use of USES) expect(modelMay(use, caps)).toBe(false);
    expect(modelMay({ kind: "choice" }, { modelResident: true, modelRole: "router" })).toBe(false);
  });
});

describe("the catalogue version", () => {
  it("is computed from the choice prompt and the full grammar, and stable", () => {
    expect(APP).toMatch(/^cv1-[0-9a-f]{16}$/);
    expect(routerCatalogueVersion()).toBe(APP);
    expect(`cv1-${versionHash(routerCatalogueText())}`).toBe(APP);
    const text = routerCatalogueText();
    expect(text).toContain("\u0000");
    expect(text).toContain("root ::=");
  });

  it("moves with any change to the text", () => {
    const text = routerCatalogueText();
    expect(versionHash(`${text} `)).not.toBe(versionHash(text));
    expect(versionHash(text.replace("root", "rooT"))).not.toBe(versionHash(text));
    expect(versionHash("ab")).not.toBe(versionHash("ba"));
    expect(versionHash("")).toMatch(/^[0-9a-f]{16}$/);
  });

  it("goes out on every choice request", () => {
    const request = choiceRequest("slower", { screen: "beat", session: "none", grading: "false", possible: [] }, 7);
    expect(request.catalogueVersion).toBe(APP);
  });
});

describe("the router's switch and Ask's gates", () => {
  it("a language is on by its code or its base; zh-TW is never zh-CN (the switch itself: routerSwitch.test.ts)", () => {
    for (const on of ["en", "en-GB"]) expect(routerLangOn(on, ["en"]), on).toBe(true);
    for (const off of ["de", "de-AT", "fr", "fr-CA", "zh-CN", "zh-TW", "zh", "es", "it", "ja", "ko", "nl", "pl", "pt-BR", "ru", "tr", "vi"])
      expect(routerLangOn(off, ["en"]), off).toBe(false);
    const four = ["en", "de", "fr", "zh-CN"];
    for (const on of ["de-AT", "fr-CA", "zh-CN"]) expect(routerLangOn(on, four), on).toBe(true);
    for (const off of ["zh-TW", "zh", "es"]) expect(routerLangOn(off, four), off).toBe(false);
    expect(routerLangOn("de", ["de"])).toBe(true);
    expect(routerLangOn("pt-BR", ["pt"])).toBe(true);
    expect(routerLangOn("en", [])).toBe(false);
  });

  it("with no router resident, the router's languages change nothing in any language", () => {
    const LOCALES = ["en", "de", "es", "fr", "it", "ja", "ko", "nl", "pl", "pt-BR", "ru", "tr", "vi", "zh-CN", "zh-TW"];
    const none = { modelResident: false, backend: "vulkan", modelRole: null, routerCatalogue: null } as Caps;
    for (const lang of LOCALES) {
      for (const tier of ["off", "standard", "full"] as const) {
        // Nothing resident: no model turn, whatever the switches say.
        expect(asksUseModel(none, tier, lang, false, { routerLangs: ROUTER_LANGS, langs: { standard: [lang], full: [lang] }, medianMs: 100 })).toBe(false);
        // A stock model resident: exactly what it was with the router's list empty.
        const stock = tier === "off" ? OPTIONS.standard.caps : OPTIONS[tier].caps;
        for (const langs of [{ standard: [], full: [] }, { standard: [lang], full: [lang] }]) {
          const filled = asksUseModel(stock, tier, lang, false, { routerLangs: ROUTER_LANGS, langs, medianMs: 100 });
          const empty = asksUseModel(stock, tier, lang, false, { routerLangs: [], langs, medianMs: 100 });
          expect(filled, `${tier} ${lang}`).toBe(empty);
        }
      }
    }
  });

  it("asksUseModel: the router only from ROUTER_LANGS, only for this app's catalogue", () => {
    const { caps, tier } = OPTIONS.router;
    // An empty switch is dark, whatever MODEL_LANGS says.
    expect(asksUseModel(caps, tier, "en", false, { langs: { standard: ["en"], full: ["en"] }, routerLangs: [], medianMs: 100 })).toBe(false);
    // English only (the shipped switch): German, French and Simplified
    // Chinese (in the list until 2026-11-22 23:35) are not asked, nor zh-TW or Spanish.
    expect(asksUseModel(caps, tier, "en", false, { routerLangs: ["en"], medianMs: 100 })).toBe(true);
    for (const lang of ["de", "fr", "zh-CN", "zh-TW", "es"])
      expect(asksUseModel(caps, tier, lang, false, { routerLangs: ["en"], medianMs: 100 }), lang).toBe(false);
    // The measured languages still work when a switch names them.
    expect(asksUseModel(caps, tier, "zh-CN", false, { routerLangs: ["en", "de", "fr", "zh-CN"], medianMs: 100 })).toBe(true);
    // On in the router's own switch.
    expect(asksUseModel(caps, tier, "en", false, { routerLangs: ["en"], medianMs: 100 })).toBe(true);
    // Whatever the player's stored tier, Off included: the router is what is resident.
    expect(asksUseModel(caps, "off", "en", false, { routerLangs: ["en"], medianMs: 100 })).toBe(true);
    // A router that learnt another catalogue: never.
    expect(asksUseModel(OPTIONS.routerOtherVersion.caps, tier, "en", false, { routerLangs: ["en"], medianMs: 100 })).toBe(false);
    // A stock model never reads the router's switch.
    expect(asksUseModel(OPTIONS.standard.caps, "standard", "en", false, { routerLangs: ["en"], medianMs: 100 })).toBe(false);
    expect(asksUseModel(OPTIONS.standard.caps, "standard", "en", false, { langs: { standard: ["en"], full: [] }, medianMs: 100 })).toBe(true);
  });

  it("proseUsesModel: never the router, even with prose on", () => {
    __setProseEnabledForTests(true);
    expect(proseUsesModel(OPTIONS.router.caps, "standard", "en", false, { medianMs: 100 })).toBe(false);
    expect(proseUsesModel(OPTIONS.standard.caps, "standard", "en", false, { medianMs: 100 })).toBe(true);
  });
});
