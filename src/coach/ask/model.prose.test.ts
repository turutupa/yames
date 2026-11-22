/**
 * Leg c3ce: Ask's prose is a decision per loaded model (`PROSE_MODELS`):
 * Studio may, Standard may not, a model the table does not name may not;
 * English only and a GPU backend only. One table over every loaded model,
 * chosen tier, language and backend, for both gates (`proseUsesModel`, the
 * call; `proseOffered`, every sentence that promises advice).
 */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { ModelTier } from "../../types";

/** The loader's rows as the test sets them: which tier is "ready". */
const loader = vi.hoisted(() => ({ ready: null as string | null, throws: false }));

vi.mock("../../hooks/coachLoader", () => ({
  getCoachModelSnapshot: () => {
    if (loader.throws) throw new Error("no loader");
    return {
      rows: (["standard", "full"] as const).map((tier) => ({ tier, state: loader.ready === tier ? "ready" : "onDisk" })),
    };
  },
}));

import {
  PROSE_MODELS,
  __resetModelForTests,
  __setProseEnabledForTests,
  __setProseModelsForTests,
  loadedModelTier,
  noteProseBackend,
  proseEnabled,
  proseOffered,
  proseUsesModel,
  type GateCaps,
} from "./model";

const LANGS = ["en", "en-GB", "en-US", "de", "es", "fr", "it", "ja", "ko", "nl", "pl", "pt-BR", "ru", "tr", "vi", "zh-CN", "zh-TW"];
const BACKENDS: GateCaps["backend"][] = ["metal", "vulkan", "cpu", "none"];
/** What may be resident: nothing, the two stock tiers. (A model the loader does not show as a ready tier is `null`.) */
const LOADED: (ModelTier | null)[] = [null, "standard", "full"];
const CHOSEN = ["off", "standard", "full"] as const;
/** The decision as made (Studio may, Standard may not), for the day Studio's entry turns true. */
const DECIDED = { standard: false, full: true } as const;

beforeEach(() => {
  __resetModelForTests();
  loader.ready = null;
  loader.throws = false;
});
afterEach(() => __resetModelForTests());

describe("the decision per loaded model (c3ce)", () => {
  it("the table as shipped: off for every model (Studio's entry waits for a third fresh reader)", () => {
    expect(PROSE_MODELS).toEqual({ standard: false, full: false });
    for (const ready of ["standard", "full"]) {
      loader.ready = ready;
      noteProseBackend("vulkan");
      expect(proseUsesModel({ modelResident: true, backend: "vulkan" }, ready as ModelTier, "en", false)).toBe(false);
      expect(proseOffered("en")).toBe(false);
    }
  });

  it("reads the loaded model from the loader's ready row, and nothing when the loader cannot say", () => {
    expect(loadedModelTier()).toBe(null);
    loader.ready = "full";
    expect(loadedModelTier()).toBe("full");
    loader.ready = "standard";
    expect(loadedModelTier()).toBe("standard");
    loader.ready = "something-else";
    expect(loadedModelTier()).toBe(null);
    expect(proseEnabled()).toBe(false);
    loader.throws = true;
    expect(loadedModelTier()).toBe(null);
    expect(proseEnabled()).toBe(false);
  });

  it("with the decided table (Studio true), every loaded model, chosen tier, language and backend: yes only for Studio, English, a GPU backend", () => {
    let yes = 0;
    for (const loaded of LOADED) {
      for (const chosen of CHOSEN) {
        for (const lang of LANGS) {
          for (const backend of BACKENDS) {
            __resetModelForTests();
            __setProseModelsForTests(DECIDED);
            loader.ready = loaded;
            noteProseBackend(backend);
            const english = lang === "en" || lang.startsWith("en-");
            const gpu = backend === "metal" || backend === "vulkan";
            const expected = loaded === "full" && chosen !== "off" && english && gpu;
            const caps: GateCaps = { modelResident: loaded !== null, backend };
            const call = proseUsesModel(caps, chosen, lang, false);
            expect(call, `call: ${loaded} ${chosen} ${lang} ${backend}`).toBe(expected);
            if (call) yes += 1;
            // The sentences: the chosen tier and residency are the callers' (the model's own state);
            // this gate is the model, the language and the backend.
            const offered = proseOffered(lang);
            expect(offered, `offered: ${loaded} ${lang} ${backend}`).toBe(loaded === "full" && english && backend !== "cpu");
          }
        }
      }
    }
    // Studio x {standard, full} chosen x {en, en-GB, en-US} x {metal, vulkan}
    expect(yes).toBe(2 * 3 * 2);
  });

  it("Standard is never asked for prose, however fast its calls", () => {
    __setProseModelsForTests(DECIDED);
    loader.ready = "standard";
    noteProseBackend("metal");
    expect(proseUsesModel({ modelResident: true, backend: "metal" }, "standard", "en", false, { medianMs: 100 })).toBe(false);
    expect(proseOffered("en")).toBe(false);
  });

  it("the tests' override still wins over the table, both ways", () => {
    __setProseModelsForTests(DECIDED);
    loader.ready = "standard";
    __setProseEnabledForTests(true);
    expect(proseUsesModel({ modelResident: true, backend: "vulkan" }, "standard", "en", false)).toBe(true);
    loader.ready = "full";
    __setProseEnabledForTests(false);
    expect(proseUsesModel({ modelResident: true, backend: "vulkan" }, "full", "en", false)).toBe(false);
    __setProseEnabledForTests(null);
    expect(proseUsesModel({ modelResident: true, backend: "vulkan" }, "full", "en", false)).toBe(true);
  });
});
