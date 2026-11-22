/**
 * The router chosen (leg c3d3bu): the stock choice then reads "off", so Ask's
 * model turn follows the router's languages (`ROUTER_LANGS`). Without this
 * the row could be chosen and the router never asked.
 */
import { afterEach, describe, expect, it, vi } from "vitest";
import { modelTurnWanted } from "./askModelTurn";

const snap = vi.hoisted(() => ({ routerChosen: false }));
vi.mock("../../hooks/coachLoader", async (orig) => {
  const real = await orig<typeof import("../../hooks/coachLoader")>();
  return {
    ...real,
    getCoachModelSnapshot: () => ({
      ...real.getCoachModelSnapshot(),
      choice: "off",
      router: snap.routerChosen ? { chosen: true, state: "ready" } : null,
    }),
  };
});

afterEach(() => {
  snap.routerChosen = false;
});

describe("modelTurnWanted with the router chosen", () => {
  it("is the router's languages: en, de, fr, zh-CN; not zh-TW, not the rest", () => {
    snap.routerChosen = true;
    for (const lang of ["en", "de", "fr", "zh-CN", "en-GB"]) expect(modelTurnWanted(lang), lang).toBe(true);
    for (const lang of ["zh-TW", "es", "it", "ja", "ko", "nl", "pl", "pt-BR", "ru", "tr", "vi"]) expect(modelTurnWanted(lang), lang).toBe(false);
  });

  it("with no router chosen and Off, nothing changes: no model turn in any language", () => {
    for (const lang of ["en", "de", "fr", "zh-CN", "es"]) expect(modelTurnWanted(lang), lang).toBe(false);
  });
});
