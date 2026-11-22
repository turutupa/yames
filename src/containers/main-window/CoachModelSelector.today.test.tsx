/**
 * The selector with the router not offered is today's, byte for byte (leg
 * c3d3bu). The snapshot was written from `coach` at 5bf5ca00, before the
 * router's row existed, and is never updated by this leg: a change to it
 * means the not-offered selector changed.
 */
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import { CoachModelSelector } from "./CoachModelSelector";
import {
  __resetCoachLoaderForTests,
  openCoachStartupGate,
  registerCoachDownloadPort,
  setCoachModelChoice,
  setCoachModelDisk,
  setCoachModelDownload,
} from "../../hooks/coachLoader";
import type { ModelStatus } from "../../ipc.desktop";
import type { ModelTier } from "../../types";
import { setInvokeResponse } from "../../test/mocks";

function tiered(onDisk: ModelTier[], partial: Partial<Record<ModelTier, number>> = {}, freeBytes = 100e9): ModelStatus {
  const sizes: Record<ModelTier, number> = { standard: 2_497_280_256, full: 5_027_783_488 };
  return {
    brainReady: onDisk.length > 0,
    brainTier: onDisk[0] ?? null,
    brainFamily: onDisk.length ? "qwen3" : null,
    brainSizeBytes: 0,
    voiceReady: false,
    voiceSizeBytes: 0,
    studioRecommended: true,
    standardRecommended: true,
    brainUpdateRecommended: false,
    tiers: (["standard", "full"] as const).map((tier) => ({
      tier,
      onDisk: onDisk.includes(tier),
      sizeBytes: onDisk.includes(tier) ? sizes[tier] : 0,
      family: onDisk.includes(tier) ? "qwen3" : null,
      updateRecommended: false,
      partialBytes: partial[tier] ?? 0,
      downloadBytes: sizes[tier],
      checksumPinned: true,
    })),
    freeBytes,
  } as ModelStatus;
}

async function open(disk: ModelStatus, choice: "off" | "standard" | "full" = "off"): Promise<string> {
  setInvokeResponse("get_coach_capabilities", () => ({ llmCompiled: true, modelResident: false, modelName: null, loadError: null }));
  setInvokeResponse("load_coach_model", () => true);
  registerCoachDownloadPort({ start: () => {}, pause: () => {}, cancel: () => {} });
  setCoachModelDisk(disk, 32_768);
  setCoachModelChoice(choice);
  await act(async () => {
    await openCoachStartupGate();
  });
  const { container } = render(<CoachModelSelector />);
  fireEvent.click(screen.getByRole("button", { name: /Coach model:/ }));
  // `useId`'s ids differ run to run; nothing else may.
  return container.innerHTML.replace(/(id|aria-controls|aria-labelledby)="[^"]*"/g, '$1="ID"');
}

beforeEach(() => __resetCoachLoaderForTests());
afterEach(() => {
  cleanup();
  __resetCoachLoaderForTests();
});

describe("the selector with the router not offered (ModelStatus.router null or absent)", () => {
  it("nothing downloaded: today's markup", async () => {
    expect(await open(tiered([]))).toMatchSnapshot();
  });

  it("both on disk, Studio chosen and ready: today's markup", async () => {
    expect(await open(tiered(["standard", "full"]), "full")).toMatchSnapshot();
  });

  it("a download running and a pause kept: today's markup", async () => {
    const html = await open(tiered([], { full: 1_200_000_000 }));
    act(() => {
      setCoachModelDownload({ tier: "standard", phase: "running", stage: "brain", fraction: 0.42, downloadedBytes: 1_048_857_707, totalBytes: 2_497_280_256, error: null });
    });
    expect(html).toMatchSnapshot();
    expect(document.body.innerHTML.replace(/(id|aria-controls|aria-labelledby)="[^"]*"/g, '$1="ID"')).toMatchSnapshot();
  });

  it("a Rust side that says `router: null` draws exactly what one that says nothing draws", async () => {
    const without = await open(tiered(["standard"]));
    cleanup();
    __resetCoachLoaderForTests();
    const withNull = await open({ ...tiered(["standard"]), router: null } as ModelStatus);
    expect(withNull).toBe(without);
    expect(withNull).not.toContain("router");
  });
});
