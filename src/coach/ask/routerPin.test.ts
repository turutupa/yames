/**
 * The router's pin, TS side (leg c3d3b).
 *
 * The trained router (Rust's `models::ROUTER_ARTIFACT`) learnt the choice
 * prompt and grammar of the snapshot d01b3b8c, whose `routerCatalogueVersion()`
 * is the value below (computed from that snapshot's code and from this
 * branch's, equal). A change to the choice prefix, the grammar, the tool
 * lines or the cards' `short` lines moves the version and fails here: the
 * pinned router would then never be asked (`modelMay` compares versions).
 * Rust's `the_router_pin_is_the_trained_file` pins the same string.
 */
import { describe, expect, it } from "vitest";
import { mockInvoke } from "../../test/mocks";
import {
  ROUTER_TIER,
  discardRouterDownload,
  pauseRouterDownload,
  removeRouter,
  startRouterDownload,
} from "../../ipc";
import { routerCatalogueVersion } from "./routerModel";

const PINNED_CATALOGUE = "cv1-f62e7d931c557043";

describe("the router's pin", () => {
  it("is the catalogue version the trained router learnt", () => {
    expect(routerCatalogueVersion()).toBe(PINNED_CATALOGUE);
  });
});

describe("the router's download calls", () => {
  const url = "https://example.org/yames-router-1.7b-q8_0.gguf";

  it("start through the existing download command, component and tier \"router\"", async () => {
    await startRouterDownload(url);
    expect(mockInvoke).toHaveBeenCalledWith("start_model_download", {
      url,
      component: ROUTER_TIER,
      filename: "model.bin",
      tier: ROUTER_TIER,
    });
  });

  it("pause keeps the bytes, discard removes them, both named by tier and URL", async () => {
    await pauseRouterDownload(url);
    expect(mockInvoke).toHaveBeenCalledWith("cancel_model_download", { discard: false, tier: ROUTER_TIER, url });
    await discardRouterDownload(url);
    expect(mockInvoke).toHaveBeenCalledWith("cancel_model_download", { discard: true, tier: ROUTER_TIER, url });
  });

  it("remove goes through the existing remove command with the router's tier", async () => {
    await removeRouter();
    expect(mockInvoke).toHaveBeenCalledWith("delete_models", { tier: ROUTER_TIER });
  });
});
