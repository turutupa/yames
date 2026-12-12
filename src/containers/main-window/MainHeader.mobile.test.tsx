/**
 * The header on a phone, on a tool (w3-polish2 items 7 and 17).
 *
 * The bar keeps its five tabs, so the tool's library and Zen are at the top of
 * "⋯"; and the click's sound left the bar for "⋯" too, so the tool's name has
 * the room to be whole at 360px.
 */
import "../../test/mobileFlag"; // MUST be first — see the file.

import { describe, it, expect, vi, afterEach } from "vitest";
import { render, screen, fireEvent, cleanup } from "@testing-library/react";
import { MainHeader } from "./MainHeader";
import { DEFAULT_TEST_STATE, mockInvoke } from "../../test/mocks";

function setup(overrides: Partial<React.ComponentProps<typeof MainHeader>> = {}) {
  const props = {
    state: { ...DEFAULT_TEST_STATE, soundType: "drum" as const },
    view: "beat" as const,
    activePreset: null,
    presetDirty: false,
    updateFeedback: false,
    onRenamePreset: vi.fn(),
    onUpdatePreset: vi.fn(),
    onSavePreset: vi.fn(),
    activeSetlist: null,
    setlistDirty: false,
    setlistSaveFeedback: false,
    onSaveSetlist: vi.fn(),
    onRevertSetlist: vi.fn(),
    onRenameSetlist: vi.fn(),
    soundOpen: false,
    setSoundOpen: vi.fn(),
    soundDropdownRef: { current: null },
    shareBtnRef: { current: null },
    shareOpen: false,
    setShareOpen: vi.fn(),
    shareTooltip: false,
    volumePercent: 70,
    soundPicker: true,
    onOpenHelp: vi.fn(),
    onAsk: vi.fn(),
    onToggleLibrary: vi.fn(),
    onZen: vi.fn(),
    ...overrides,
  };
  const utils = render(<MainHeader {...props} />);
  return { ...utils, props };
}

const openMore = () => fireEvent.click(screen.getByRole("button", { name: "More" }));

afterEach(() => {
  cleanup();
  vi.clearAllMocks();
});

describe("MainHeader on a phone, on a tool", () => {
  it("has no sound chip on the bar", () => {
    const { container } = setup();
    expect(container.querySelector(".header-sound-wrap")).toBeNull();
    expect(screen.queryByRole("button", { name: "Drum" })).toBeNull();
  });

  it("puts Library (with the tool's noun), Sound and Zen at the top of ⋯", () => {
    setup({ view: "setlist" });
    openMore();
    const items = screen.getAllByRole("menuitem");
    expect(items.map((el) => el.textContent).slice(0, 2)).toEqual(["LibrarySetlists ›", "SoundDrum ›"]);
    expect(items[2].getAttribute("aria-label")).toBe("Zen");
    // Then Share and Help, after a rule.
    expect(screen.getByRole("separator")).toBeTruthy();
    expect(screen.getByRole("menuitem", { name: "Share" })).toBeTruthy();
  });

  it("opens the library and Zen from the menu, and closes it", () => {
    const { props } = setup();
    openMore();
    fireEvent.click(screen.getByRole("menuitem", { name: /Library/ }));
    expect(props.onToggleLibrary).toHaveBeenCalledTimes(1);
    expect(screen.queryByRole("menu")).toBeNull();
    openMore();
    fireEvent.click(screen.getByRole("menuitem", { name: "Zen" }));
    expect(props.onZen).toHaveBeenCalledTimes(1);
  });

  it("expands the sound in place and switches it, without touching soundOpen", () => {
    const { props } = setup();
    openMore();
    const sound = screen.getByRole("menuitem", { name: /Sound/ });
    expect(sound.getAttribute("aria-expanded")).toBe("false");
    fireEvent.click(sound);
    expect(sound.getAttribute("aria-expanded")).toBe("true");
    expect(screen.getByRole("menuitemradio", { name: /Drum/ }).getAttribute("aria-checked")).toBe("true");
    fireEvent.click(screen.getByRole("menuitemradio", { name: "Wood" }));
    expect(mockInvoke).toHaveBeenCalledWith("set_sound_type", { soundType: "wood" });
    expect(props.setSoundOpen).not.toHaveBeenCalled();
  });

  it("offers the sound only where the bar would have (the same soundPicker gate)", () => {
    setup({ view: "jam", soundPicker: false });
    openMore();
    expect(screen.queryByRole("menuitem", { name: /Sound/ })).toBeNull();
    expect(screen.getByRole("menuitem", { name: /Library/ }).textContent).toBe("LibraryJams ›");
  });

  it("offers none of the three off a tool, where MainWindow passes no handlers", () => {
    setup({ view: "today", soundPicker: false, onToggleLibrary: undefined, onZen: undefined });
    openMore();
    expect(screen.queryByRole("menuitem", { name: /Library/ })).toBeNull();
    expect(screen.queryByRole("menuitem", { name: "Zen" })).toBeNull();
    expect(screen.queryByRole("separator")).toBeNull();
  });
});
