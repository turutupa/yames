/**
 * A phone's tool bar with nothing saved (w3-polish ph-toolname, 2026-12-10).
 *
 * It said "Unsaved": one word that read as a warning about a problem that does
 * not exist (a fresh tool has nothing to lose). It names the tool now, the
 * screen's title, and Save beside it stays the door.
 */
import { describe, expect, it, vi, afterEach } from "vitest";
import { render, screen, cleanup } from "@testing-library/react";

vi.mock("../../platform", async (importOriginal) => ({
  ...(await importOriginal<typeof import("../../platform")>()),
  IS_MOBILE: true,
}));

import { PresetSaveBar } from "./PresetSaveBar";

function draw(view: "beat" | "drill") {
  return render(
    <PresetSaveBar
      activePreset={null}
      view={view}
      presetDirty={false}
      updateFeedback={false}
      onRename={vi.fn()}
      onUpdate={vi.fn()}
      onSave={vi.fn()}
    />,
  );
}

afterEach(cleanup);

describe("a phone's tool bar with nothing saved", () => {
  it("names the Metronome, not 'Unsaved'", () => {
    draw("beat");
    const name = screen.getByText("Metronome");
    expect(name).toHaveAttribute("title", "Metronome");
    expect(screen.queryByText("Unsaved")).not.toBeInTheDocument();
  });

  it("names the Drill on the drill tab", () => {
    draw("drill");
    expect(screen.getByText("Drill")).toHaveAttribute("title", "Drill");
    expect(screen.queryByText("Unsaved")).not.toBeInTheDocument();
  });

  it("keeps Save beside it", () => {
    draw("beat");
    expect(screen.getByRole("button", { name: "Save preset" })).toBeInTheDocument();
  });
});
