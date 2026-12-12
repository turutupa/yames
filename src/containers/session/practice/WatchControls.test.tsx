/**
 * w3-setup E2: the Session's Sound button opens a small menu. "Sound" meant
 * two things to a player (the click, and Watch playing the notes aloud), so
 * the menu holds both: a check item for the notes, and the click's eight
 * sounds, the same value Settings › Devices and the Metronome's chip set.
 */
import { describe, expect, it, vi, beforeEach } from "vitest";
import { act, fireEvent, render, screen, waitFor } from "@testing-library/react";
import type { WatchControl } from "./useWatch";
import { WatchControls, placeSoundMenu } from "./WatchControls";
import "../../../i18n";

const ipc = vi.hoisted(() => ({
  setSoundType: vi.fn(async (_id: string) => undefined),
  getState: vi.fn(async () => ({ soundType: "drum" })),
  onStateChange: vi.fn(async (_cb: (s: { soundType: string }) => void) => () => {}),
}));
vi.mock("../../../ipc", () => ipc);

function control(over: Partial<WatchControl> = {}): WatchControl {
  return {
    canWatch: true,
    hasSound: true,
    soundOn: true,
    showing: false,
    again: false,
    beat: null,
    playing: false,
    loopTicks: 7680,
    toggle: vi.fn(),
    toggleSound: vi.fn(),
    ...over,
  };
}

/** The ready screen's page, so the menu mounts where it does in the app. */
function renderInPage(watch: WatchControl, compact = false) {
  return render(
    <div className="session-page">
      <div className="session-slot">
        <WatchControls watch={watch} compact={compact} />
      </div>
    </div>,
  );
}

beforeEach(() => {
  ipc.setSoundType.mockClear();
});

describe("the Sound menu", () => {
  it("opens as a menu, with Watch's notes and the click's sounds", async () => {
    renderInPage(control());
    const sound = screen.getByTestId("practice-sound");
    expect(sound).toHaveAttribute("aria-haspopup", "menu");
    expect(sound).toHaveAttribute("aria-expanded", "false");
    expect(screen.queryByRole("menu")).toBeNull();
    fireEvent.click(sound);
    const menu = screen.getByRole("menu");
    expect(sound).toHaveAttribute("aria-expanded", "true");
    // Mounted in the page, not inside the slot that clips.
    expect(menu.parentElement).toBe(document.querySelector(".session-page"));
    expect(menu.textContent).toContain("Watch");
    expect(menu.textContent).toContain("Click sound");
    expect(screen.getAllByRole("menuitemradio")).toHaveLength(8);
    // The engine's current sound is the one checked.
    await waitFor(() =>
      expect(screen.getByRole("menuitemradio", { checked: true }).textContent).toContain("Drum"),
    );
  });

  it("the check item says whether the notes play aloud, and switches it", () => {
    const watch = control({ soundOn: true });
    const { rerender } = renderInPage(watch);
    fireEvent.click(screen.getByTestId("practice-sound"));
    const item = screen.getByTestId("practice-notes-aloud");
    expect(item).toHaveAttribute("role", "menuitemcheckbox");
    expect(item).toHaveAttribute("aria-checked", "true");
    expect(item.textContent).toContain("Play the notes aloud");
    fireEvent.click(item);
    expect(watch.toggleSound).toHaveBeenCalledTimes(1);
    // The menu stays open for a switch.
    expect(screen.getByRole("menu")).toBeTruthy();
    rerender(
      <div className="session-page">
        <div className="session-slot">
          <WatchControls watch={{ ...watch, soundOn: false }} />
        </div>
      </div>,
    );
    expect(screen.getByTestId("practice-notes-aloud")).toHaveAttribute("aria-checked", "false");
  });

  it("picking a sound sets the engine's click and closes", async () => {
    renderInPage(control());
    fireEvent.click(screen.getByTestId("practice-sound"));
    fireEvent.click(screen.getByRole("menuitemradio", { name: /Wood/ }));
    expect(ipc.setSoundType).toHaveBeenCalledWith("wood");
    expect(screen.queryByRole("menu")).toBeNull();
    expect(screen.getByTestId("practice-sound")).toHaveAttribute("aria-expanded", "false");
  });

  it("Escape closes it, and does not reach the Session", () => {
    const sessionEsc = vi.fn();
    document.addEventListener("keydown", sessionEsc);
    renderInPage(control());
    fireEvent.click(screen.getByTestId("practice-sound"));
    act(() => {
      fireEvent.keyDown(screen.getByRole("menu"), { key: "Escape" });
    });
    expect(screen.queryByRole("menu")).toBeNull();
    expect(sessionEsc).not.toHaveBeenCalled();
    document.removeEventListener("keydown", sessionEsc);
  });

  it("a press outside closes it", () => {
    renderInPage(control());
    fireEvent.click(screen.getByTestId("practice-sound"));
    fireEvent.mouseDown(document.body);
    expect(screen.queryByRole("menu")).toBeNull();
  });

  it("there is no Sound, and so no menu, without a listen model", () => {
    renderInPage(control({ hasSound: false }));
    expect(screen.queryByTestId("practice-sound")).toBeNull();
  });

  it("a desktop button has a caret; a phone's compact row does not", () => {
    const { unmount } = renderInPage(control());
    expect(screen.getByTestId("practice-sound")).toHaveAttribute("data-caret", "");
    unmount();
    renderInPage(control(), true);
    expect(screen.getByTestId("practice-sound")).not.toHaveAttribute("data-caret");
  });
});

describe("where the menu opens", () => {
  const menu = { width: 260, height: 419 };
  it("over the button when there is no room under it (the desktop's foot row)", () => {
    const at = placeSoundMenu({ top: 685, bottom: 715, right: 1326 }, menu, { width: 1440, height: 900 });
    expect(at.top).toBe(685 - 8 - 419);
    expect(at.left).toBe(1326 - 260);
  });
  it("under it when there is room (a phone's title row)", () => {
    const at = placeSoundMenu({ top: 50, bottom: 88, right: 396 }, { width: 252, height: 473 }, { width: 412, height: 915 });
    expect(at.top).toBe(96);
    expect(at.left).toBe(396 - 252);
  });
  it("never off the window's left edge", () => {
    const at = placeSoundMenu({ top: 600, bottom: 640, right: 100 }, menu, { width: 412, height: 900 });
    expect(at.left).toBe(8);
  });
});
