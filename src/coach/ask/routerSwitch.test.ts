/**
 * The Ask helper's switch, as shipped (the owner's words of 2026-11-22 23:45
 * and 23:35): offered in English only; German, French and Simplified Chinese
 * passed their measurement and stay unoffered. The other router tests pin
 * the list themselves, so they hold either way; this file pins the switch,
 * and `git revert` of the switch commit takes it out with the values.
 */
import { describe, expect, it } from "vitest";
import { asksUseModel } from "./model";
import { ROUTER_LANGS, routerCatalogueVersion, routerLangOn } from "./routerModel";
import { routerLangNames, routerRow, routerRowShown } from "../../containers/main-window/CoachModelSelectorRouter";

const ROUTER = { modelResident: true, backend: "vulkan", modelRole: "router", routerCatalogue: routerCatalogueVersion() } as const;
const STATUS = {
  onDisk: false,
  sizeBytes: 0,
  partialBytes: 0,
  downloadBytes: 1_834_426_208,
  checksumPinned: true,
  url: "https://github.com/turutupa/yames/releases/download/router-1.7b-cv1/yames-router-1.7b-q8_0.gguf",
  catalogueVersion: "cv1-f62e7d931c557043",
};

describe("the Ask helper's switch, as shipped", () => {
  it("is English only", () => {
    expect(ROUTER_LANGS).toEqual(["en"]);
    expect(routerLangOn("en")).toBe(true);
    expect(routerLangOn("en-GB")).toBe(true);
    for (const lang of ["de", "fr", "zh-CN", "zh-TW", "es", "ja"]) expect(routerLangOn(lang), lang).toBe(false);
    expect(routerLangNames("en")).toBe("English");
  });

  it("Ask asks a ready helper in English only; in German it answers as with no helper", () => {
    expect(asksUseModel(ROUTER, "off", "en", false, { medianMs: 100 })).toBe(true);
    for (const lang of ["de", "fr", "zh-CN"]) expect(asksUseModel(ROUTER, "off", lang, false, { medianMs: 100 }), lang).toBe(false);
  });

  it("the selector: a row with Download in English; in German, nothing of it here, no row", () => {
    const input = { status: STATUS, freeBytes: 100e9, chosen: false, caps: { modelResident: false } };
    const en = routerRow(input, "en")!;
    expect(routerRowShown(en)).toBe(true);
    expect(en.canDownload).toBe(true);
    const de = routerRow(input, "de")!;
    expect(routerRowShown(de)).toBe(false);
    expect(de.canDownload).toBe(false);
  });
});
