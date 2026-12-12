/**
 * The shell's promises, against the real `App` and `MainWindow`.
 *
 * These are the revamp's biggest risks (TOOLS_PARITY.md section 3.1): the window
 * that never shows, the wizard over an existing player's data, two things playing
 * because a new door skipped `setView`, the tool that can no longer be reached, the
 * hotkey that dies on a new view. Nothing is mocked but the Tauri transport, so a
 * Today-first shell runs through exactly the same tests.
 *
 * How a tool is reached is `src/test/parity/tools.ts`'s business, and only there.
 */
import { beforeEach, describe, expect, it } from "vitest";
import { act, fireEvent, render, screen, waitFor } from "@testing-library/react";
import App from "../../App";
import { HOTKEYS } from "../../hotkeys";
import i18n from "../../i18n";
import { DEFAULT_TEST_STATE, mockInvoke, setInvokeResponse } from "../../test/mocks";
import { onTool, openShell, wasInvoked } from "../../test/parity/shell";
import { emitEvent, installSettings } from "../../test/parity/store";
import {
  expectOnTool,
  OPEN_ON_LAST_TOOL,
  openTool,
  press,
  RETURNING_PLAYER,
  TOOLS,
  visibleToolLabels,
  type Tool,
} from "../../test/parity/tools";
import { load } from "@tauri-apps/plugin-store";
import {
  answerInstrument,
  instrumentChoice,
  instrumentPickCount,
  instrumentUndoGood,
  undoInstrumentAnswer,
} from "../../instrumentChoice";
import { MainWindow } from "./MainWindow";

const [METRONOME, SETLIST, DRILL, JAM, SONGS] = TOOLS as unknown as [Tool, Tool, Tool, Tool, Tool];

const invoked = (command: string) => mockInvoke.mock.calls.filter(([c]) => c === command);
const invokedWith = wasInvoked;

function setSearch(search: string) {
  window.history.replaceState({}, "", `/${search}`);
}

beforeEach(() => setSearch(""));

// ── SYS-17: the window starts hidden until this is called ────────────────
describe("app_ready", () => {
  it("is called once by the main window, which otherwise never shows", async () => {
    await installSettings(RETURNING_PLAYER);
    render(<App />);
    await waitFor(() => expect(invoked("app_ready")).toHaveLength(1));
    await act(async () => {
      await new Promise((r) => setTimeout(r, 20));
    });
    expect(invoked("app_ready")).toHaveLength(1);
  });

  it("is called once when the main window opens on Today", async () => {
    await installSettings(RETURNING_PLAYER);
    render(<App />);
    await waitFor(() => expect(screen.queryByTestId("today")).not.toBeNull());
    await act(async () => {
      await new Promise((r) => setTimeout(r, 20));
    });
    expect(invoked("app_ready")).toHaveLength(1);
  });

  it("is called by the floating widget too", async () => {
    setSearch("?window=floating");
    await installSettings(RETURNING_PLAYER);
    const { container } = render(<App />);
    await waitFor(() => expect(invoked("app_ready")).toHaveLength(1));
    expect(container.querySelector(".floating-widget")).not.toBeNull();
  });

  it("is what Rust waits for: the main window is configured hidden", async () => {
    const fs = await import("node:fs");
    const conf = JSON.parse(fs.readFileSync("src-tauri/tauri.conf.json", "utf8")) as {
      app: { windows: Array<{ label: string; visible?: boolean }> };
    };
    expect(conf.app.windows.find((w) => w.label === "main")?.visible).toBe(false);
  });
});

// ── ONB-01, ONB-02, COA-114: who counts as an existing player ────────────
describe("first-run detection", () => {
  const wizard = () => screen.queryByTestId("onboarding-overlay");

  /** Let detection finish: it stamps or it opens, and either takes a few reads. */
  async function settle() {
    await act(async () => {
      await new Promise((r) => setTimeout(r, 20));
    });
  }

  it("opens the wizard for somebody with nothing at all", async () => {
    await installSettings({});
    render(<MainWindow />);
    await waitFor(() => expect(wizard()).not.toBeNull());
  });

  it.each([
    ["a saved instrument", { instrument: "bass" }, {}],
    ["a session in the history", {}, { get_session_history: [{ id: "s1", timestamp: 1 }] }],
    ["a saved preset", {}, { list_presets: [{ id: "p1", name: "Warmup" }] }],
  ])("does not open it over %s, and stamps them as existing", async (_name, stored, responses) => {
    const store = await installSettings(stored);
    for (const [cmd, value] of Object.entries(responses)) setInvokeResponse(cmd, () => value);
    render(<MainWindow />);
    await waitFor(() => expect(store.values.get("onboarding.version")).toBeDefined());
    await settle();
    expect(wizard()).toBeNull();
    expect(store.values.get("onboarding.completedAt")).toBeDefined();
  });

  it("does not open it for somebody who has already been through it", async () => {
    await installSettings({ "onboarding.version": 1 });
    render(<MainWindow />);
    await settle();
    expect(wizard()).toBeNull();
  });

  it("leaves an existing player's saved settings as it found them", async () => {
    const instrument = "bass";
    const store = await installSettings({ instrument });
    render(<MainWindow />);
    await waitFor(() => expect(store.values.get("onboarding.version")).toBeDefined());
    await settle();
    expect(store.values.get("instrument")).toBe(instrument);
    expect(store.writes.filter(([k]) => k === "instrument")).toEqual([]);
  });
});

// ── ONB-08: where the wizard lands ──────────────────────────────────────
// Changed on purpose for the MVP (owner, 2026-11-16): a finished setup used to
// land on the Metronome at 80 BPM; it lands on Today now, the learning side's
// front door. "Just give me the click" still means the click and lands on the
// Metronome. The 80 BPM is kept, so the Metronome opens where the wizard left it.
describe("where the wizard lands (ONB-08)", () => {
  const wizard = () => screen.queryByTestId("onboarding-overlay");
  const click = async (name: string | RegExp) => {
    const button = await screen.findByRole("button", { name });
    await act(async () => {
      fireEvent.click(button);
    });
  };

  // w3-setup D: on a computer the Ready button starts the first Session when
  // Today has a plan, and stays on Today when it has none (the test below
  // pins the Session). Whether this run has a plan depends on whether the
  // Paths had loaded when "Where do you start?" ran, which earlier tests in
  // this file decide, so either landing is right here: what is pinned is the
  // wizard closing on the learning side with the click at 80 BPM.
  it("finishing setup lands on Today (or straight in its Session), with the click at 80 BPM", async () => {
    const store = await installSettings({});
    render(<MainWindow />);
    await waitFor(() => expect(wizard()).not.toBeNull());
    await click(i18n.t("onboarding.welcome.setup"));
    // W1: pick a guitar, then Next. Every later step is skipped; the input
    // step's own outcome is W5's tests' business.
    await click(new RegExp(i18n.t("instrument.electric-guitar")));
    await click(i18n.t("onboarding.next"));
    for (let i = 0; i < 8 && !screen.queryByTestId("onboarding-ready-start"); i++) {
      // The input step asks first (owner, 2026-11-18): "No, just the click
      // and the visuals" skips the input, and Next goes on.
      if (document.querySelector('[data-step="audio-input"]')) {
        await act(async () => {
          fireEvent.click(await screen.findByRole("radio", { name: new RegExp(i18n.t("onboarding.audioInput.ask.no")) }));
        });
        await click(i18n.t("onboarding.next"));
      } else {
        // "Where do you start?" has no Skip (2026-11-28): its Next with no
        // answer is the default a skip left.
        const skip = screen.queryByRole("button", { name: i18n.t("onboarding.skip") });
        await click(skip ? i18n.t("onboarding.skip") : i18n.t("onboarding.next"));
      }
    }
    await act(async () => {
      fireEvent.click(screen.getByTestId("onboarding-ready-start"));
    });
    await waitFor(() => expect(wizard()).toBeNull());
    await waitFor(() =>
      expect(!!screen.queryByTestId("today") || !!screen.queryByTestId("session-exit")).toBe(true),
    );
    expect(store.values.get("onboarding.completedAt")).toBeDefined();
    await waitFor(() => expect(wasInvoked("set_bpm", { bpm: 80 })).toBe(true));
  });

  // w3-setup D (the panel, 2026-12-11): the desktop's "Start my Session"
  // starts the first Session where Today's Start would; it used to stop on
  // Today behind a second Start. With no plan (or a held run) the player is
  // on Today, as the test above shows.
  it("'Start my Session' starts the first Session when Today has a plan", async () => {
    await installSettings({});
    // A Path is followed, so Today has a plan the moment the wizard closes.
    setInvokeResponse("list_path_states", () => [
      { pathId: "alternate-picking", startedAt: Date.now() - 86_400_000, updatedAt: Date.now() - 86_400_000 },
    ]);
    render(<MainWindow />);
    await waitFor(() => expect(wizard()).not.toBeNull());
    await click(i18n.t("onboarding.welcome.setup"));
    await click(new RegExp(i18n.t("instrument.electric-guitar")));
    await click(i18n.t("onboarding.next"));
    for (let i = 0; i < 8 && !screen.queryByTestId("onboarding-ready-start"); i++) {
      if (document.querySelector('[data-step="audio-input"]')) {
        await act(async () => {
          fireEvent.click(await screen.findByRole("radio", { name: new RegExp(i18n.t("onboarding.audioInput.ask.no")) }));
        });
        await click(i18n.t("onboarding.next"));
      } else {
        const skip = screen.queryByRole("button", { name: i18n.t("onboarding.skip") });
        await click(skip ? i18n.t("onboarding.skip") : i18n.t("onboarding.next"));
      }
    }
    expect(screen.getByTestId("onboarding-ready-start")).toHaveTextContent(i18n.t("onboarding.ready.startSession"));
    await act(async () => {
      fireEvent.click(screen.getByTestId("onboarding-ready-start"));
    });
    await waitFor(() => expect(wizard()).toBeNull());
    await waitFor(() => expect(screen.queryByTestId("session-exit")).not.toBeNull(), { timeout: 5000 });
    expect(screen.queryByTestId("today")).toBeNull();
  });

  it('"Just give me the click" lands on the Metronome', async () => {
    await installSettings({});
    render(<MainWindow />);
    await waitFor(() => expect(wizard()).not.toBeNull());
    await click(i18n.t("onboarding.welcome.skip"));
    await waitFor(() => expect(wizard()).toBeNull());
    await expectOnTool(METRONOME);
    expect(screen.queryByTestId("today")).toBeNull();
  });

  // inst1: a fallback is not a choice.
  it('"Just give me the click" stores the electric guitar as the fallback, not as picked', async () => {
    const store = await installSettings({});
    render(<MainWindow />);
    await waitFor(() => expect(wizard()).not.toBeNull());
    await click(i18n.t("onboarding.welcome.skip"));
    await waitFor(() => expect(store.values.get("instrumentPicked")).toBe(false));
    expect(store.values.get("instrument")).toBe("electric-guitar");
    expect(instrumentChoice()).toEqual({ read: true, instrument: "electric-guitar", picked: false });
  });

  it("W1's Next stores the guitar as picked", async () => {
    const store = await installSettings({});
    render(<MainWindow />);
    await waitFor(() => expect(wizard()).not.toBeNull());
    await click(i18n.t("onboarding.welcome.setup"));
    await click(new RegExp(i18n.t("instrument.electric-guitar")));
    await click(i18n.t("onboarding.next"));
    await waitFor(() => expect(store.values.get("instrumentPicked")).toBe(true));
    expect(store.values.get("instrument")).toBe("electric-guitar");
  });

  // inst2: Bass on W1 is the same choice as "Guitar or bass?" → Bass: the bass,
  // marked picked, pushed to the tools, and nothing asked afterwards.
  it("W1's Bass, then Next, stores the bass as picked and pushes it to the tools", async () => {
    const store = await installSettings({});
    render(<MainWindow />);
    await waitFor(() => expect(wizard()).not.toBeNull());
    await click(i18n.t("onboarding.welcome.setup"));
    await click(new RegExp(i18n.t("instrument.bass")));
    await click(i18n.t("onboarding.next"));
    await waitFor(() => expect(store.values.get("instrumentPicked")).toBe(true));
    expect(store.values.get("instrument")).toBe("bass");
    expect(wasInvoked("set_instrument", { instrument: "bass" })).toBe(true);
    expect(instrumentChoice()).toEqual({ read: true, instrument: "bass", picked: true });
  });

  // inst1b, M3: Next without a press is not a choice (Bass on the step or not);
  // wiz1: and the step checks no card before it.
  it("W1's Next with nothing checked stores the fallback, and the player is asked", async () => {
    const store = await installSettings({});
    render(<MainWindow />);
    await waitFor(() => expect(wizard()).not.toBeNull());
    await click(i18n.t("onboarding.welcome.setup"));
    const electric = await screen.findByRole("button", { name: new RegExp(i18n.t("instrument.electric-guitar")) });
    expect(electric).toHaveAttribute("aria-pressed", "false");
    expect(document.querySelectorAll(".instrument-picker-card.selected")).toHaveLength(0);
    await click(i18n.t("onboarding.next"));
    await waitFor(() => expect(store.values.get("instrumentPicked")).toBe(false));
    expect(store.values.get("instrument")).toBe("electric-guitar");
    expect(instrumentChoice()).toEqual({ read: true, instrument: "electric-guitar", picked: false });
  });
});

// inst1b, M2: a later wizard run overwrites `onboarding.skipped`, which the
// marker-less reading looks at; every finish writes the marker down first.
describe("a fallback from before inst1, after a later wizard run", () => {
  const wizard = () => screen.queryByTestId("onboarding-overlay");
  const click = async (name: string | RegExp) => {
    const button = await screen.findByRole("button", { name });
    await act(async () => {
      fireEvent.click(button);
    });
  };

  it("stays the fallback: the finish writes the marker the launch read", async () => {
    const store = await installSettings({
      "onboarding.version": 1,
      instrument: "electric-guitar",
      "onboarding.skipped": ["instrument", "sound-look", "ready"],
    });
    const first = render(<MainWindow />);
    await waitFor(() => expect(instrumentChoice()).toEqual({ read: true, instrument: "electric-guitar", picked: false }));
    // The setup chip opens W1; Back to W0, then "Just give me the click":
    // this run visited W1, so its `onboarding.skipped` no longer lists it.
    await click(i18n.t("onboarding.chip.label"));
    await click(i18n.t("onboarding.back"));
    await click(i18n.t("onboarding.welcome.skip"));
    await waitFor(() => expect(wizard()).toBeNull());
    await waitFor(() => expect(store.values.get("instrumentPicked")).toBe(false));
    await waitFor(() => expect(store.values.get("onboarding.skipped")).not.toContain("instrument"));
    expect(store.values.get("instrument")).toBe("electric-guitar");
    first.unmount();
    // The next launch, on what this one left.
    await installSettings(Object.fromEntries(store.values));
    render(<MainWindow />);
    await waitFor(() => expect(instrumentChoice().read).toBe(true));
    expect(instrumentChoice()).toEqual({ read: true, instrument: "electric-guitar", picked: false });
  });

  it("a launch whose read failed writes no fallback over what is stored (L3)", async () => {
    const store = await installSettings({ "onboarding.version": 1, instrument: "bass" });
    const raw = (await load("settings.json")) as unknown as { get: (key: string) => Promise<unknown> };
    const get = raw.get;
    raw.get = async (key: string) => {
      if (key === "instrumentPicked") throw new Error("unreadable");
      return get(key);
    };
    render(<MainWindow />);
    await click(i18n.t("onboarding.chip.label"));
    await click(i18n.t("onboarding.back"));
    await click(i18n.t("onboarding.welcome.skip"));
    await waitFor(() => expect(wizard()).toBeNull());
    await waitFor(() => expect(store.values.get("onboarding.skipped")).toBeDefined());
    await act(async () => {
      await new Promise((r) => setTimeout(r, 20));
    });
    expect(store.values.get("instrument")).toBe("bass");
    expect(store.writes.filter(([k]) => k === "instrument" || k === "instrumentPicked")).toEqual([]);
  });

  // inst1c (inst1b re-read, M-1): W1's Next and the whole way to the finish.
  async function failedRead() {
    const store = await installSettings({ "onboarding.version": 1, instrument: "bass", instrumentPicked: true });
    const raw = (await load("settings.json")) as unknown as { get: (key: string) => Promise<unknown> };
    const get = raw.get;
    raw.get = async (key: string) => {
      if (key === "instrumentPicked") throw new Error("unreadable");
      return get(key);
    };
    render(<MainWindow />);
    await click(i18n.t("onboarding.chip.label"));
    return store;
  }

  it("a launch whose read failed: W1's Next and the finish leave a chosen bass as stored (M-1)", async () => {
    const store = await failedRead();
    // W1 says the instrument could not be read and stages no card.
    expect(await screen.findByTestId("instrument-unreadable")).toHaveTextContent(i18n.t("instrumentPicker.unreadable"));
    expect(
      screen.getByRole("button", { name: new RegExp(i18n.t("instrument.electric-guitar")) }).getAttribute("aria-pressed"),
    ).not.toBe("true");
    await click(i18n.t("onboarding.next"));
    for (let i = 0; i < 8 && !screen.queryByTestId("onboarding-ready-start"); i++) {
      if (document.querySelector('[data-step="audio-input"]')) {
        await act(async () => {
          fireEvent.click(await screen.findByRole("radio", { name: new RegExp(i18n.t("onboarding.audioInput.ask.no")) }));
        });
        await click(i18n.t("onboarding.next"));
      } else {
        // "Where do you start?" has no Skip (2026-11-28): its Next with no
        // answer is the default a skip left.
        const skip = screen.queryByRole("button", { name: i18n.t("onboarding.skip") });
        await click(skip ? i18n.t("onboarding.skip") : i18n.t("onboarding.next"));
      }
    }
    await act(async () => {
      fireEvent.click(screen.getByTestId("onboarding-ready-start"));
    });
    await waitFor(() => expect(wizard()).toBeNull());
    await act(async () => {
      await new Promise((r) => setTimeout(r, 20));
    });
    expect(store.values.get("instrument")).toBe("bass");
    expect(store.values.get("instrumentPicked")).toBe(true);
    expect(store.writes.filter(([k]) => k === "instrument" || k === "instrumentPicked")).toEqual([]);
    expect(wasInvoked("set_instrument")).toBe(false);
  });

  it("a launch whose read failed: a press on a card saves it, as every setting does (M-1)", async () => {
    const store = await failedRead();
    await screen.findByTestId("instrument-unreadable");
    await click(new RegExp(i18n.t("instrument.acoustic-guitar")));
    await click(i18n.t("onboarding.next"));
    await waitFor(() => expect(store.values.get("instrument")).toBe("acoustic-guitar"));
    expect(store.values.get("instrumentPicked")).toBe(true);
  });
});

describe("an install from before inst1: picked or fallen back, read from what is stored", () => {
  it.each([
    ["W1 listed as skipped: the fallback", { "onboarding.skipped": ["instrument", "ready"] }, false],
    ["W1 not skipped: a pick", { "onboarding.skipped": ["sound-look"] }, true],
    ["no wizard record (a pre-wizard pick): a pick", {}, true],
  ])("%s", async (_name, extra, picked) => {
    const store = await installSettings({ "onboarding.version": 1, instrument: "electric-guitar", ...extra });
    render(<MainWindow />);
    await waitFor(() => expect(instrumentChoice().read).toBe(true));
    expect(instrumentChoice()).toEqual({ read: true, instrument: "electric-guitar", picked });
    // Reading writes nothing.
    expect(store.writes.filter(([k]) => k === "instrument" || k === "instrumentPicked")).toEqual([]);
  });
});

// ── Every rail mode reachable, by both routes ────────────────────────────
describe("every tool can be reached", () => {
  it("names all five tools where a player can see them", async () => {
    await openShell();
    const labels = visibleToolLabels();
    for (const tool of TOOLS) expect(labels).toContain(tool.label);
  });

  it.each(TOOLS.map((t) => [t.label, t] as const))("%s, by its name", async (_label, tool) => {
    await openShell();
    // From another tool, so a tool that is merely the default still has to work.
    const other = tool === METRONOME ? SETLIST : METRONOME;
    await onTool(other);
    await openTool(tool);
    await expectOnTool(tool);
    expect(invokedWith("set_active_tab", { tab: tool.mode })).toBe(true);
  });

  it.each(TOOLS.map((t) => [t.action, t] as const))("%s, by its hotkey", async (action, tool) => {
    await openShell();
    const other = tool === METRONOME ? SETLIST : METRONOME;
    await onTool(other);
    const key = HOTKEYS.find((h) => h.id === action)!.key;
    press(key);
    await expectOnTool(tool);
    expect(invokedWith("set_active_tab", { tab: tool.mode })).toBe(true);
  });

  it.each(TOOLS.map((t) => [t.action, t] as const))("%s, by a pedal", async (action, tool) => {
    await openShell();
    const other = tool === METRONOME ? SETLIST : METRONOME;
    await onTool(other);
    await act(async () => emitEvent("midi-action", { action }));
    await expectOnTool(tool);
  });
});

// ── SHL-04, SHL-05, SHL-07: setView is the only way between modes ────────
describe("setView", () => {
  it("stops the click when the mode changes", async () => {
    await openShell({ isPlaying: true });
    await onTool(METRONOME);
    await openTool(DRILL);
    await expectOnTool(DRILL);
    expect(invokedWith("set_playing", { playing: false })).toBe(true);
  });

  it("stops a running climb when the mode changes", async () => {
    await openShell({
      speedRamp: { ...DEFAULT_TEST_STATE.speedRamp, active: true },
    });
    await onTool(DRILL);
    await openTool(METRONOME);
    await expectOnTool(METRONOME);
    expect(invoked("stop_speed_ramp").length).toBeGreaterThan(0);
  });

  it("stops the click on the way between any two tools", async () => {
    await openShell({ isPlaying: true });
    await onTool(JAM);
    await openTool(SONGS);
    await expectOnTool(SONGS);
    expect(invokedWith("set_playing", { playing: false })).toBe(true);
  });

  it("does nothing to playback when Settings opens and closes over a tool", async () => {
    await openShell({ isPlaying: true });
    await onTool(METRONOME);
    press(HOTKEYS.find((h) => h.id === "settings")!.key);
    await waitFor(() => expect(document.querySelector(METRONOME.landmark)).toBeNull());
    press(HOTKEYS.find((h) => h.id === "settings")!.key);
    await expectOnTool(METRONOME);
    expect(invoked("set_playing")).toEqual([]);
  });

  it("returns to the tool Settings covered, not to wherever else", async () => {
    await openShell();
    await onTool(DRILL);
    press(HOTKEYS.find((h) => h.id === "settings")!.key);
    await waitFor(() => expect(document.querySelector(DRILL.landmark)).toBeNull());
    fireEvent.keyDown(document.body, { key: "Escape" });
    await expectOnTool(DRILL);
  });

  it("counts leaving Settings for another tool as a mode change", async () => {
    await openShell({ isPlaying: true });
    await onTool(METRONOME);
    press(HOTKEYS.find((h) => h.id === "settings")!.key);
    await waitFor(() => expect(document.querySelector(METRONOME.landmark)).toBeNull());
    await openTool(JAM);
    await expectOnTool(JAM);
    expect(invokedWith("set_playing", { playing: false })).toBe(true);
  });

  it("never saves Settings as the tab to come back to", async () => {
    await openShell();
    await onTool(METRONOME);
    press(HOTKEYS.find((h) => h.id === "settings")!.key);
    await waitFor(() => expect(document.querySelector(METRONOME.landmark)).toBeNull());
    expect(invokedWith("set_active_tab", { tab: "settings" })).toBe(false);
  });

  it.each(TOOLS.map((t) => [t.mode, t] as const))(
    "brings a saved activeTab of %s back",
    async (mode, tool) => {
      setInvokeResponse("get_active_tab", () => mode);
      await openShell({}, OPEN_ON_LAST_TOOL);
      await expectOnTool(tool);
    },
  );

  // The front door (BRIEF.md "Decisions"): a returning player who never chose
  // "open on my last tool" opens on Today, and their saved tool is kept, not
  // overwritten, so turning the setting on later still finds it.
  it.each(TOOLS.map((t) => [t.mode, t] as const))(
    "opens on Today with a saved activeTab of %s, and keeps it",
    async (mode, tool) => {
      setInvokeResponse("get_active_tab", () => mode);
      await openShell();
      await waitFor(() => expect(screen.queryByTestId("today")).not.toBeNull());
      expect(document.querySelector(tool.landmark)).toBeNull();
      expect(wasInvoked("set_active_tab")).toBe(false);
    },
  );

  it("drops an activeTab it does not recognise, without losing the shell", async () => {
    setInvokeResponse("get_active_tab", () => "pocket-check");
    await openShell({}, OPEN_ON_LAST_TOOL);
    expect(document.querySelector(".rail")).not.toBeNull();
  });
});

// ── Hands-free: the real key handler and the real MIDI listener ──────────
describe("the keys, on the Metronome", () => {
  const cases: Array<[string, string, string, unknown]> = [
    ["play", "Space", "toggle_playback", undefined],
    ["bpm-up", "↑", "set_bpm", { bpm: 125 }],
    ["bpm-down", "↓", "set_bpm", { bpm: 115 }],
    ["bpm-up-1", "⇧↑", "set_bpm", { bpm: 121 }],
    ["bpm-down-1", "⇧↓", "set_bpm", { bpm: 119 }],
    ["sub-next", "]", "set_subdivision", { subdivision: 2 }],
    ["sub-prev", "[", "set_subdivision", { subdivision: 6 }],
    ["sub-1", "1", "set_subdivision", { subdivision: 1 }],
    ["sub-2", "2", "set_subdivision", { subdivision: 2 }],
    ["sub-3", "3", "set_subdivision", { subdivision: 3 }],
    ["sub-4", "4", "set_subdivision", { subdivision: 4 }],
    ["sig-next", "T", "set_beat_groups", { groups: [3, 2] }],
    ["sig-prev", "⇧T", "set_beat_groups", { groups: [3] }],
    ["toggle-widget", "W", "show_floating", undefined],
  ];

  it.each(cases)("%s (%s) reaches %s, by key", async (_id, combo, command, args) => {
    await openShell();
    await onTool(METRONOME);
    press(combo);
    await waitFor(() =>
      expect(invoked(command).map(([, a]) => a)).toContainEqual(args),
    );
  });

  it.each(cases)("%s reaches %s, by a pedal (%s)", async (id, _combo, command, args) => {
    await openShell();
    await onTool(METRONOME);
    await act(async () => emitEvent("midi-action", { action: id }));
    await waitFor(() =>
      expect(invoked(command).map(([, a]) => a)).toContainEqual(args),
    );
  });

  it("all the keys in the table are the keys in the app", () => {
    for (const [id, combo] of cases) {
      expect(HOTKEYS.find((h) => h.id === id)?.key).toBe(combo);
    }
  });

  it("stand aside while somebody is typing", async () => {
    await openShell();
    await onTool(METRONOME);
    const input = document.createElement("input");
    document.body.appendChild(input);
    input.focus();
    fireEvent.keyDown(input, { key: " " });
    input.remove();
    expect(invoked("toggle_playback")).toEqual([]);
  });

  it("keep working with focus on the tempo ruler", async () => {
    await openShell();
    await onTool(METRONOME);
    const ruler = document.querySelector<HTMLInputElement>('input[type="range"]')!;
    fireEvent.keyDown(ruler, { key: " " });
    await waitFor(() => expect(invoked("toggle_playback").length).toBeGreaterThan(0));
  });

  it("honour a player's saved binding", async () => {
    await openShell({}, { keyBindings: { play: "P" } });
    await act(async () => {
      await new Promise((r) => setTimeout(r, 10));
    });
    await onTool(METRONOME);
    press("P");
    await waitFor(() => expect(invoked("toggle_playback").length).toBeGreaterThan(0));
  });
});

describe("the keys, on the Jam", () => {
  it("reach the jam, with one on the stage", async () => {
    await openShell();
    await onTool(JAM);
    press("G");
    await waitFor(() => expect(mockInvoke.mock.calls.length).toBeGreaterThan(0));
  });
});

describe("the sidebar, the coach and Settings", () => {
  it("B collapses the library", async () => {
    await openShell();
    await onTool(METRONOME);
    const was = document.querySelector(".preset-sidebar") !== null;
    press("B");
    await waitFor(() =>
      expect(document.querySelector(".preset-sidebar") !== null).toBe(!was),
    );
  });

  it("⌘, opens Settings", async () => {
    await openShell();
    await onTool(METRONOME);
    press("⌘,");
    await waitFor(() => expect(document.querySelector(METRONOME.landmark)).toBeNull());
    expect(document.querySelector("#settings-coach")).not.toBeNull();
  });

  // inst3 LOW-3 (pol5): the same instrument chosen in Settings → Devices retires the question's Undo.
  it("the question's Undo goes once Settings → Devices picks the same instrument", async () => {
    await openShell({}, { instrumentPicked: false });
    await waitFor(() => expect(instrumentChoice()).toEqual({ read: true, instrument: "electric-guitar", picked: false }));
    const before = instrumentPickCount();
    let done: ReturnType<typeof answerInstrument> = null;
    await act(async () => {
      done = answerInstrument("bass");
    });
    // MainWindow's applier counts the answer's own press; its Undo is good.
    expect(instrumentPickCount()).toBe(before + 1);
    expect(instrumentUndoGood(done!.undo)).toBe(true);
    press("⌘,");
    await waitFor(() => expect(document.querySelector("#settings-instrument .instrument-dropdown-trigger")).not.toBeNull());
    await act(async () => {
      fireEvent.click(document.querySelector("#settings-instrument .instrument-dropdown-trigger")!);
    });
    const bass = [...document.querySelectorAll("#settings-instrument .instrument-dropdown-item")].find((b) =>
      b.classList.contains("selected"),
    );
    expect(bass).toBeDefined();
    await act(async () => {
      fireEvent.click(bass!);
    });
    expect(instrumentChoice()).toEqual({ read: true, instrument: "bass", picked: true });
    expect(instrumentPickCount()).toBe(before + 2);
    expect(instrumentUndoGood(done!.undo)).toBe(false);
    expect(undoInstrumentAnswer(done!.undo)).toBeNull();
  });

  it("keeps the anchors other screens jump to", async () => {
    await openShell();
    press("⌘,");
    await waitFor(() => expect(document.querySelector("#settings-devices")).not.toBeNull());
    expect(document.querySelector("#settings-coach")).not.toBeNull();
    expect(document.querySelector("#settings-appearance")).not.toBeNull();
  });
});

// ── The doors out: Zen and the widget ────────────────────────────────────
describe("Zen, from the shell", () => {
  const zen = () => document.querySelector(".fullscreen-view");

  it("opens on Z", async () => {
    await openShell();
    await onTool(METRONOME);
    press("Z");
    await waitFor(() => expect(zen()).not.toBeNull());
  });

  it("opens by a pedal", async () => {
    await openShell();
    await onTool(METRONOME);
    await act(async () => emitEvent("midi-action", { action: "fullscreen" }));
    await waitFor(() => expect(zen()).not.toBeNull());
  });

  it("opens from its button", async () => {
    await openShell();
    await onTool(METRONOME);
    fireEvent.click(screen.getByRole("button", { name: i18n.t("tooltip.zen") }));
    await waitFor(() => expect(zen()).not.toBeNull());
  });

  it("closes on Escape, back on the same tool", async () => {
    // Off, because the fade ends on an animation event that happy-dom never fires.
    await openShell({}, { viewTransitions: "off" });
    await onTool(DRILL);
    press("Z");
    await waitFor(() => expect(zen()).not.toBeNull());
    fireEvent.keyDown(document, { key: "Escape" });
    await waitFor(() => expect(zen()).toBeNull());
    await expectOnTool(DRILL);
  });

  it.each(TOOLS.map((t) => [t.label, t] as const))("opens from %s", async (_label, tool) => {
    await openShell();
    await onTool(tool);
    press("Z");
    await waitFor(() => expect(zen()).not.toBeNull());
  });
});

describe("the floating widget, from the shell", () => {
  it("opens from its button", async () => {
    await openShell();
    await onTool(METRONOME);
    fireEvent.click(screen.getByRole("button", { name: i18n.t("tooltip.openWidget") }));
    await waitFor(() => expect(invoked("show_floating").length).toBeGreaterThan(0));
  });

  it.each(TOOLS.map((t) => [t.label, t] as const))("opens by key from %s", async (_label, tool) => {
    await openShell();
    await onTool(tool);
    press("W");
    await waitFor(() => expect(invoked("show_floating").length).toBeGreaterThan(0));
  });
});
