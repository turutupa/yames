/**
 * The coach's tools in Ask's thread (leg t1b1), against the recording fake
 * host: receipts written from what happened, the way back and its expiry,
 * proposals that do nothing until the press, "Which one?", "that one is
 * yours", and the English the panel shows for them.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { act, fireEvent, render, screen } from "@testing-library/react";
import { readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { fakeHost, toolCtx, type FakeHost } from "../../coach/tools/fakeHost";
import { ALT, runIn } from "../../coach/tools/testPaths";
import type { SessionPlan } from "../../session/planner";
import type { CoachContext } from "../../coach/context";
import type { Subdivision } from "../../types";
import { bannedClaimsIn } from "../../paths/honesty";
import en from "../../locales/en/coachTools.json";
import i18n from "../../i18n";
import { __resetAskStoreForTests, getAskState, releaseHeldAsk, setAskTakeGate, updateAskTurn, useAskState } from "./askStore";
import {
  CHIP_UNDO_SETTLE_MS,
  UNDO_MS,
  __clearPointTimersForTests,
  __setAskToolsForTests,
  askYours,
  pointAt,
  noKeyRepeat,
  noteAskJamTake,
  noteAskLoad,
  noteAskTake,
  noteAskToolView,
  noteAskUndos,
  notNowProposal,
  onePress,
  pressChip,
  pressProposal,
  pressUndo,
  runAskCall,
  showMeYours,
  type ToolBody,
} from "./askTools";
import { AskToolTurn, VERBS } from "./AskToolTurn";
import { NEVER_ITEMS, NEVER_LIST, SHOW_ME_TOOLS } from "./neverList";
import { COACH_TOOLS, findTool } from "../../coach/tools/registry";
import { runCoachUndo } from "../../coach/tools/run";
import { lineKey, lineText } from "./toolWords";

const t = i18n.t.bind(i18n);

function Thread() {
  const { turns } = useAskState();
  return (
    <div>
      {turns.map((turn) => (turn.kind === "tool" ? <AskToolTurn key={turn.id} id={turn.id} body={turn.body} /> : <p key={turn.id}>{turn.kind === "user" ? turn.text : ""}</p>))}
    </div>
  );
}

function lastBody(): ToolBody {
  const turns = getAskState().turns;
  const last = turns[turns.length - 1];
  if (!last || last.kind !== "tool") throw new Error("no tool turn");
  return last.body;
}

function use(host: FakeHost, ctx: CoachContext | (() => CoachContext) = toolCtx()) {
  __setAskToolsForTests(host, ctx);
  return host;
}

beforeEach(() => {
  __resetAskStoreForTests();
  void i18n.changeLanguage("en");
});
afterEach(() => {
  __setAskToolsForTests(null, null);
  __resetAskStoreForTests();
  // "Show me"'s marks end with the test, not after the suite's window (pol3b).
  __clearPointTimersForTests();
  vi.useRealTimers();
});

describe("a receipt", () => {
  it("is written from what happened, with its way back; the press goes back once and says so", () => {
    const host = use(fakeHost({ view: "today", paths: [ALT] }));
    render(<Thread />);
    act(() => void runAskCall({ tool: "open_step", args: { path: "alternate", step: 2 } }, "Open Step 2"));
    expect(host.where()).toEqual({ view: "paths", at: { pathId: "alternate-picking", stepId: "ap-2" } });
    expect(screen.getByText("Open Step 2")).toBeInTheDocument();
    expect(screen.getByTestId("ask-receipt")).toHaveTextContent("Opened Alternate Picking · Step 2: Crossing two strings");
    expect(screen.getByTestId("ask-receipt")).toHaveTextContent(t("coachTools.source.did"));
    const back = screen.getByTestId("ask-undo");
    expect(back).toHaveTextContent("Back to Today");
    expect(back).toHaveClass("btn-tonal");
    act(() => fireEvent.click(back));
    expect(host.where().view).toBe("today");
    expect(screen.queryByTestId("ask-undo")).toBeNull();
    expect(screen.getByTestId("ask-undone")).toHaveTextContent("Undone. Back on Today");
  });

  it("a way back goes when the player moves to another screen by hand, and does nothing then", () => {
    const host = use(fakeHost({ view: "today", paths: [ALT] }));
    render(<Thread />);
    act(() => void runAskCall({ tool: "go_to", args: { screen: "progress" } }, ""));
    act(() => noteAskToolView("progress"));
    expect(screen.getByTestId("ask-undo")).toBeInTheDocument();
    host.setView("jam");
    act(() => noteAskToolView("jam"));
    expect(screen.queryByTestId("ask-undo")).toBeNull();
    const id = getAskState().turns[0].id;
    act(() => pressUndo(id));
    expect(host.where().view).toBe("jam");
  });

  it("a confirmed change's Undo is offered for a few seconds, then goes", () => {
    vi.useFakeTimers();
    let now: Subdivision = 1;
    const host = use(
      fakeHost({ view: "beat" }, { clickSubdivision: () => now, setClickSubdivision: (s) => ((now = s), "done") }),
      toolCtx({ screen: "beat" }),
    );
    render(<Thread />);
    act(() => void runAskCall({ tool: "click_subdivision", args: { subdivision: 2 } }, ""));
    act(() => fireEvent.click(screen.getByTestId("ask-proposal-go")));
    expect(now).toBe(2);
    expect(screen.getByTestId("ask-receipt")).toHaveTextContent("Clicks per beat: 2");
    expect(screen.getByTestId("ask-undo")).toHaveTextContent("Undo");
    act(() => void vi.advanceTimersByTime(UNDO_MS + 100));
    expect(screen.queryByTestId("ask-undo")).toBeNull();
    act(() => pressUndo(getAskState().turns[0].id));
    expect(now).toBe(2);
    expect(host.changes().map((c) => c.member)).toEqual(["setClickSubdivision"]);
  });

  it("an Undo pressed after the screen changed under it says so plainly and changes nothing", () => {
    let now: Subdivision = 1;
    let view: "beat" | "jam" = "beat";
    const host = use(
      fakeHost({ view: "beat" }, { view: () => view, clickSubdivision: () => now, setClickSubdivision: (s) => ((now = s), "done") }),
      toolCtx({ screen: "beat" }),
    );
    render(<Thread />);
    act(() => void runAskCall({ tool: "click_subdivision", args: { subdivision: 3 } }, ""));
    act(() => fireEvent.click(screen.getByTestId("ask-proposal-go")));
    view = "jam";
    // The host has not said yet that the view changed: the press reaches the runner, which refuses.
    act(() => fireEvent.click(screen.getByTestId("ask-undo")));
    expect(now).toBe(3);
    expect(screen.getByTestId("ask-undo-note")).toHaveTextContent(t("coachTools.ui.undoGone"));
    expect(screen.queryByTestId("ask-undo")).toBeNull();
    expect(host.changes().map((c) => c.member)).toEqual(["setClickSubdivision"]);
  });

  it("a preset's receipt says Loading, then the truth: loaded, or gone", async () => {
    let report: ((ok: boolean) => void) | undefined;
    use(fakeHost({ view: "beat" }, { presets: () => [{ id: "p1", name: "Warm up 80" }], loadPreset: (_id, applied) => ((report = applied), "done") }), toolCtx({ screen: "beat" }));
    render(<Thread />);
    act(() => void runAskCall({ tool: "load_preset", args: { preset: "warm" } }, ""));
    act(() => fireEvent.click(screen.getByTestId("ask-proposal-go")));
    expect(screen.getByTestId("ask-receipt")).toHaveTextContent("Loading Warm up 80…");
    expect(screen.getByTestId("ask-receipt")).not.toHaveTextContent("Loaded");
    await act(async () => {
      report?.(false);
      await Promise.resolve();
      await Promise.resolve();
    });
    expect(screen.getByTestId("ask-receipt")).toHaveTextContent("Warm up 80 is gone, so nothing was loaded");
  });

  it("a preset that did not take is said not to have loaded fully, never Loaded", async () => {
    let report: ((ok: boolean | "failed") => void) | undefined;
    use(fakeHost({ view: "beat" }, { presets: () => [{ id: "p1", name: "Warm up 80" }], loadPreset: (_id, applied) => ((report = applied), "done") }), toolCtx({ screen: "beat" }));
    render(<Thread />);
    act(() => void runAskCall({ tool: "load_preset", args: { preset: "warm" } }, ""));
    act(() => fireEvent.click(screen.getByTestId("ask-proposal-go")));
    await act(async () => {
      report?.("failed");
      await Promise.resolve();
      await Promise.resolve();
    });
    expect(screen.getByTestId("ask-receipt")).toHaveTextContent("Warm up 80 didn't load fully");
    expect(screen.getByTestId("ask-receipt")).not.toHaveTextContent("Loaded");
  });

  it("a late answer held through a Take is applied to the turn as it is when released: a change made meanwhile is kept", async () => {
    let report: ((ok: boolean) => void) | undefined;
    use(fakeHost({ view: "beat" }, { presets: () => [{ id: "p1", name: "Warm up 80" }], loadPreset: (_id, applied) => ((report = applied), "done") }), toolCtx({ screen: "beat" }));
    render(<Thread />);
    act(() => void runAskCall({ tool: "load_preset", args: { preset: "warm" } }, ""));
    act(() => fireEvent.click(screen.getByTestId("ask-proposal-go")));
    const id = getAskState().turns[0].id;
    let taking = true;
    setAskTakeGate(() => taking);
    await act(async () => {
      report?.(true);
      await Promise.resolve();
      await Promise.resolve();
    });
    // Held: still loading. Meanwhile something else writes the same turn.
    expect(screen.getByTestId("ask-receipt")).toHaveTextContent("Loading Warm up 80…");
    const before = lastBody();
    if (before.kind !== "receipt") throw new Error("no receipt");
    act(() => updateAskTurn(id, { id, kind: "tool", body: { ...before, blocks: [] } }));
    taking = false;
    act(() => releaseHeldAsk());
    const after = lastBody();
    if (after.kind !== "receipt") throw new Error("no receipt");
    expect(after.settling).toBe(false);
    expect(after.blocks).toEqual([]);
    expect(screen.getByTestId("ask-receipt")).not.toHaveTextContent("Loading");
  });

  it("a load the unsaved-work question holds is worded truthfully, never Loaded", () => {
    use(fakeHost({ view: "beat" }, { jams: () => [{ id: "j1", name: "Funk vamp" }], loadJam: () => "asked" }), toolCtx({ screen: "beat" }));
    render(<Thread />);
    act(() => void runAskCall({ tool: "load_jam", args: { jam: "funk" } }, ""));
    act(() => fireEvent.click(screen.getByTestId("ask-proposal-go")));
    expect(screen.getByTestId("ask-receipt")).toHaveTextContent("Yames asked about your unsaved changes first.");
    expect(screen.getByTestId("ask-receipt")).not.toHaveTextContent("Loaded");
  });
});

describe("a proposal", () => {
  function subdivisionHost() {
    let now: Subdivision = 1;
    const host = fakeHost({ view: "beat" }, { clickSubdivision: () => now, setClickSubdivision: (s) => ((now = s), "done") });
    return Object.assign(host, { now: () => now, set: (s: Subdivision) => (now = s) });
  }

  it("does nothing until the press; one tonal button with a verb, and Not now; no solid button", () => {
    const host = use(subdivisionHost(), toolCtx({ screen: "beat" }));
    const { container } = render(<Thread />);
    act(() => void runAskCall({ tool: "click_subdivision", args: { subdivision: 2 } }, ""));
    expect(host.changes()).toEqual([]);
    const card = screen.getByTestId("ask-proposal");
    expect(card).toHaveTextContent("Clicks per beat: 1 → 2");
    expect(screen.getByTestId("ask-proposal-go")).toHaveTextContent(t("coachTools.verb.change"));
    expect(screen.getByTestId("ask-proposal-go")).toHaveClass("btn-tonal");
    expect(container.querySelector(".btn-primary")).toBeNull();
    act(() => fireEvent.click(screen.getByTestId("ask-proposal-not-now")));
    expect(host.changes()).toEqual([]);
    expect(screen.getByTestId("ask-proposal-dismissed")).toBeInTheDocument();
    expect(screen.queryByTestId("ask-proposal-go")).toBeNull();
    // Pressed anyway (a stale handler): nothing.
    act(() => pressProposal(getAskState().turns[0].id));
    expect(host.changes()).toEqual([]);
  });

  it("stale at the press says so and does nothing", () => {
    const host = use(subdivisionHost(), toolCtx({ screen: "beat" }));
    render(<Thread />);
    act(() => void runAskCall({ tool: "click_subdivision", args: { subdivision: 2 } }, ""));
    host.set(3);
    act(() => fireEvent.click(screen.getByTestId("ask-proposal-go")));
    expect(host.changes()).toEqual([]);
    expect(screen.getByTestId("ask-refusal")).toHaveTextContent(t("coachTools.why.refused.proposal"));
    expect(screen.getByTestId("ask-refusal")).toHaveTextContent(t("coachBlocks.source.app"));
  });

  it("Ask says \"nothing answered that\" in one sentence, with a model or without (e2e finding 16)", () => {
    // `ask.model.plain` (a model on, nothing it could say) and the plain
    // statement with no model to offer are the same words in every language.
    const dir = join(process.cwd(), "src/locales");
    for (const lang of readdirSync(dir)) {
      const ask = JSON.parse(readFileSync(join(dir, lang, "ask.json"), "utf8")) as { ask: { model: { plain: string } } };
      const help = JSON.parse(readFileSync(join(dir, lang, "help.json"), "utf8")) as { help: { ui: { reply: { phone: string } } } };
      expect(ask.ask.model.plain, lang).toBe(help.help.ui.reply.phone);
    }
  });

  it("names what stops, and says when it cannot be undone", () => {
    use(fakeHost({ view: "beat", sounding: "click", paths: [ALT] }), toolCtx({ screen: "beat" }));
    render(<Thread />);
    act(() => void runAskCall({ tool: "go_to", args: { screen: "today" } }, ""));
    expect(screen.getByTestId("ask-proposal")).toHaveTextContent("Open Today?");
    expect(screen.getByTestId("ask-proposal-stops")).toHaveTextContent("The click stops.");
    expect(screen.getByTestId("ask-proposal-go")).toHaveTextContent(t("coachTools.verb.go"));

    __resetAskStoreForTests();
    use(
      fakeHost({ view: "paths", paths: [ALT] }, { progress: () => ({ states: [], takes: [], ceilings: [] }), followPath: () => "done" }),
      toolCtx({ screen: "paths" }),
    );
    act(() => void runAskCall({ tool: "follow_path", args: { path: "alternate" } }, ""));
    const body = lastBody();
    if (body.kind !== "proposal") throw new Error(JSON.stringify(body));
    expect(body.proposal.noUndo).toBe(true);
    expect(screen.getByTestId("ask-proposal-noundo")).toHaveTextContent(t("coachTools.ui.noUndo"));
    expect(screen.queryByTestId("ask-proposal-stops")).toBeNull();
  });

  it("does not outlive its screen: start_today proposed on Today in silence, then the Metronome with the click sounding: the press starts nothing, no button is left", () => {
    const plan = {
      minutes: 15,
      mood: "returning",
      daysAway: 1,
      steps: [{ kind: "metronome", id: "warm", title: "Warm up", bpm: 60, subdivision: 2, minutes: 3 }],
    } as unknown as SessionPlan;
    const host = use(fakeHost({ view: "today", paths: [ALT] }, { plan: () => plan, startToday: () => "done" }));
    render(<Thread />);
    act(() => void runAskCall({ tool: "start_today", args: {} }, "Start today's Session"));
    expect(screen.getByTestId("ask-proposal-go")).toBeInTheDocument();
    expect(screen.queryByTestId("ask-proposal-stops")).toBeNull();
    // The player goes to the Metronome by hand and starts the click.
    host.setView("beat");
    host.play("click");
    __setAskToolsForTests(host, toolCtx({ screen: "beat" }));
    act(() => noteAskToolView("beat"));
    expect(screen.queryByTestId("ask-proposal-go")).toBeNull();
    expect(screen.getByTestId("ask-proposal-expired")).toHaveTextContent(t("coachTools.why.refused.proposal"));
    const id = getAskState().turns.find((x) => x.kind === "tool")!.id;
    act(() => pressProposal(id));
    expect(host.calls.some((c) => c.member === "startToday")).toBe(false);
    expect(host.sounding()).toBe("click");
  });

  it("a view note on its own screen leaves it open; in a Session, the step moving on retires it", () => {
    const steady = ALT.steps.flatMap((s) => s.exercises).find((e) => e.id === "ap-1-a")!;
    const host = use(
      fakeHost({ view: "session", session: true }, { nudges: () => ({ slower: true, faster: true }), nudgeTempo: () => "done" }),
      toolCtx({ screen: "session", run: { ...runIn("ready"), bpm: 70 }, exercise: steady }),
    );
    render(<Thread />);
    act(() => void runAskCall({ tool: "set_tempo", args: { direction: "slower" } }, ""));
    expect(screen.getByTestId("ask-proposal-go")).toBeInTheDocument();
    act(() => noteAskToolView("session", 0));
    expect(screen.getByTestId("ask-proposal-go")).toBeInTheDocument();
    act(() => noteAskToolView("session", 1));
    expect(screen.queryByTestId("ask-proposal-go")).toBeNull();
    expect(screen.getByTestId("ask-proposal-expired")).toBeInTheDocument();
    act(() => pressProposal(getAskState().turns[0].id));
    expect(host.where().view).toBe("session");
    expect(host.changes()).toEqual([]);
  });

  it("the second click of a double-click is not a press: one change, and the Undo drawn in its place is not pressed", () => {
    const host = use(subdivisionHost(), toolCtx({ screen: "beat" }));
    render(<Thread />);
    act(() => void runAskCall({ tool: "click_subdivision", args: { subdivision: 2 } }, ""));
    act(() => fireEvent.click(screen.getByTestId("ask-proposal-go"), { detail: 1 }));
    act(() => fireEvent.click(screen.getByTestId("ask-undo"), { detail: 2 }));
    expect(host.now()).toBe(2);
    expect(screen.getByTestId("ask-undo")).toBeInTheDocument();
    expect(host.changes().map((c) => c.member)).toEqual(["setClickSubdivision"]);
  });

  it("not now drops it for good", () => {
    const host = use(subdivisionHost(), toolCtx({ screen: "beat" }));
    act(() => void runAskCall({ tool: "click_subdivision", args: { subdivision: 2 } }, ""));
    const id = getAskState().turns[0].id;
    notNowProposal(id);
    pressProposal(id);
    expect(host.changes()).toEqual([]);
  });

  it("every player's confirm tool has its own verb, never the bare \"Go\" by default (make_finisher read \"Go\")", () => {
    const confirm = COACH_TOOLS.filter((tool) => tool.kind === "confirm" && tool.audience === "player").map((tool) => tool.name);
    expect(confirm).toContain("make_finisher");
    expect(confirm.filter((name) => !(name in VERBS))).toEqual([]);
    expect(t(`coachTools.verb.${VERBS.make_finisher}`)).toBe("Make this my finisher");
  });
});

describe("Which one?", () => {
  it("draws the tool's choices as chips; a press runs that call", () => {
    const LEGATO = { ...ALT, id: "alt-2", title: "Alternate Sweeps" } as typeof ALT;
    const host = use(fakeHost({ view: "today", paths: [ALT, LEGATO] }));
    render(<Thread />);
    act(() => void runAskCall({ tool: "open_path", args: { path: "alternate" } }, ""));
    expect(screen.getByTestId("ask-refusal")).toHaveTextContent("Which one?");
    const chips = screen.getByTestId("ask-choices").querySelectorAll("button");
    expect([...chips].map((c) => c.textContent)).toEqual(["Alternate Picking", "Alternate Sweeps"]);
    act(() => fireEvent.click(chips[1]));
    expect(host.where()).toEqual({ view: "paths", at: { pathId: "alt-2", stepId: null } });
    expect(screen.getAllByTestId("ask-receipt")[0]).toHaveTextContent("Opened Alternate Sweeps");
  });

  it("a choice that is a flagged tool still shows its proposal: only a suggestion chip's press is the press (leg chip1)", () => {
    const steady = ALT.steps.flatMap((s) => s.exercises).find((e) => e.id === "ap-1-a")!;
    const host = use(
      fakeHost({ view: "session", session: true }, { nudges: () => ({ slower: false, faster: true }), nudgeTempo: () => "done" }),
      toolCtx({ screen: "session", run: { ...runIn("ready"), bpm: 60 }, exercise: steady }),
    );
    render(<Thread />);
    // 80 is two rungs from 60: "Which one?" offers the rung a press away.
    act(() => void runAskCall({ tool: "set_tempo", args: { bpm: 80 } }, ""));
    const chips = screen.getByTestId("ask-choices").querySelectorAll("button");
    expect(chips).toHaveLength(1);
    act(() => fireEvent.click(chips[0]));
    expect(screen.getByTestId("ask-proposal-go")).toBeInTheDocument();
    expect(host.changes()).toEqual([]);
  });
});

describe("a suggestion chip's own press (leg chip1)", () => {
  function tempoHost(start = 120, view: "beat" | "jam" = "beat") {
    let bpm = start;
    let at: "beat" | "jam" | "drill" | "settings" = view;
    const host = fakeHost({ view }, { view: () => at, tempo: () => bpm, setTempo: (b) => ((bpm = b), "done") });
    return Object.assign(host, { bpm: () => bpm, set: (b: number) => (bpm = b), go: (v: "beat" | "jam" | "drill" | "settings") => (at = v) });
  }
  const beat = toolCtx({ screen: "beat" });
  const slower = { tool: "set_tempo", args: { direction: "slower" } };

  it("Slower changes the tempo at once: a receipt with Undo and no proposal; Undo puts it back", () => {
    vi.useFakeTimers();
    const host = use(tempoHost(), beat);
    render(<Thread />);
    act(() => void pressChip(slower, "Slower"));
    expect(host.bpm()).toBe(115);
    expect(screen.queryByTestId("ask-proposal")).toBeNull();
    expect(screen.getByText("Slower")).toBeInTheDocument();
    expect(screen.getByTestId("ask-receipt")).toHaveTextContent("115");
    // No clock: still offered long after a confirmed change's ten seconds.
    act(() => void vi.advanceTimersByTime(UNDO_MS * 30));
    expect(screen.getByTestId("ask-undo")).toBeInTheDocument();
    act(() => fireEvent.click(screen.getByTestId("ask-undo")));
    expect(host.bpm()).toBe(120);
    expect(screen.getByTestId("ask-undone")).toBeInTheDocument();
    expect(host.changes().map((c) => c.args[0])).toEqual([115, 120]);
  });

  it("the Undo just issued is not retired by the press's own stale read (the host reads the old value until the engine's echo)", () => {
    vi.useFakeTimers();
    let bpm = 120;
    let shown = 120;
    const host = use(fakeHost({ view: "beat" }, { tempo: () => shown, setTempo: (b) => ((bpm = b), "done") }), beat);
    render(<Thread />);
    act(() => void pressChip(slower, "Slower"));
    expect(bpm).toBe(115);
    expect(screen.getByTestId("ask-undo")).toBeInTheDocument();
    // The echo arrives; the host reads the new tempo; Ask looks again, after the settle window.
    shown = bpm;
    act(() => void vi.advanceTimersByTime(CHIP_UNDO_SETTLE_MS + 1));
    act(() => noteAskUndos());
    expect(screen.getByTestId("ask-undo")).toBeInTheDocument();
    expect(host.changes()).toHaveLength(1);
  });

  it("a chip for an unflagged tool still shows its proposal and does nothing", () => {
    const host = use(fakeHost({ view: "today", paths: [ALT] }, { plan: () => ({ steps: [{ id: "a", kind: "exercise", title: "A", minutes: 5 }] }) as unknown as SessionPlan, startToday: () => "done" }));
    render(<Thread />);
    act(() => void pressChip({ tool: "start_today", args: {} }, "Start today's Session"));
    expect(screen.getByTestId("ask-proposal")).toBeInTheDocument();
    expect(host.changes()).toEqual([]);
  });

  // The double-click, the held key and the run of presses are pressed on the real
  // chip button: `AskPanel.test.tsx`, "the chip row's own button".

  it("a second, separate press retires the first Undo; the run's Undo goes back to the start (leg chip1b, M1)", () => {
    const host = use(tempoHost(), beat);
    render(<Thread />);
    act(() => void pressChip(slower, "Slower"));
    act(() => void pressChip(slower, "Slower"));
    expect(host.bpm()).toBe(110);
    const receipts = screen.getAllByTestId("ask-receipt");
    expect(receipts[0]).toHaveAttribute("data-undo", "gone");
    expect(receipts[1]).toHaveAttribute("data-undo", "live");
    expect(receipts[1]).toHaveTextContent("Tempo 120 → 110 BPM");
    act(() => fireEvent.click(screen.getByTestId("ask-undo")));
    expect(host.bpm()).toBe(120);
  });

  it("a look inside the IPC echo's window does not retire the Undo just issued; a look after it, on a value still not the one it left, does (leg chip1b, L1)", () => {
    vi.useFakeTimers();
    let bpm = 120;
    const shown = 120;
    use(fakeHost({ view: "beat" }, { tempo: () => shown, setTempo: (b) => ((bpm = b), "done") }), beat);
    render(<Thread />);
    act(() => void pressChip(slower, "Slower"));
    expect(bpm).toBe(115);
    // The panel's effect runs before the engine's echo: the host still reads 120.
    act(() => noteAskUndos());
    expect(screen.getByTestId("ask-undo")).toBeInTheDocument();
    act(() => void vi.advanceTimersByTime(CHIP_UNDO_SETTLE_MS + 1));
    act(() => noteAskUndos());
    expect(screen.queryByTestId("ask-undo")).toBeNull();
  });

  it("a preset, a jam or a setlist entry loaded retires every live chip Undo: a value that went and came back is not overwritten (leg chip1b, L2 b)", () => {
    const host = use(tempoHost(), beat);
    render(<Thread />);
    act(() => void pressChip(slower, "Slower"));
    // A preset whose tempo is 115 loads: the Undo's guard would still say yes.
    act(() => noteAskLoad());
    expect(screen.queryByTestId("ask-undo")).toBeNull();
    expect(screen.getByTestId("ask-receipt")).toHaveAttribute("data-undo", "gone");
    const turn = getAskState().turns.find((x) => x.kind === "tool")!;
    const call = turn.kind === "tool" && turn.body.kind === "receipt" ? turn.body.undo!.call : null;
    expect(runCoachUndo(call, host, beat).ok).toBe(false);
    expect(host.bpm()).toBe(115);
  });

  it("every load path calls noteAskLoad: a preset (handleLoadPreset), a jam (loadJam), a setlist entry (applySetlistStep) (leg chip1b, L2 b)", () => {
    const main = join(__dirname, "../main-window");
    const body = (file: string, from: string) => {
      const source = readFileSync(join(main, file), "utf8");
      const at = source.indexOf(from);
      expect(at, `${from} in ${file}`).toBeGreaterThan(-1);
      return source.slice(at, at + 400);
    };
    expect(body("MainWindow.tsx", "const handleLoadPreset = useCallback(")).toContain("noteAskLoad();");
    expect(body("hooks/useJamSession.ts", "const loadJam = useCallback(")).toContain("noteAskLoad();");
    expect(body("hooks/applySetlistStep.ts", "export function applySetlistStep(")).toContain("noteAskLoad();");
  });

  it("the Settings overlay does not retire a chip's Undo; back on the screen it is still good (leg chip1b, L2 d)", () => {
    vi.useFakeTimers();
    const host = use(tempoHost(), beat);
    render(<Thread />);
    act(() => void pressChip(slower, "Slower"));
    // Past the echo's window, so the look on Settings is a real one.
    act(() => void vi.advanceTimersByTime(CHIP_UNDO_SETTLE_MS + 1));
    host.go("settings");
    act(() => noteAskToolView("settings", null));
    act(() => noteAskUndos());
    expect(screen.getByTestId("ask-undo")).toBeInTheDocument();
    host.go("beat");
    act(() => noteAskToolView("beat", null));
    act(() => noteAskUndos());
    act(() => fireEvent.click(screen.getByTestId("ask-undo")));
    expect(host.bpm()).toBe(120);
  });

  it("the Undo goes once the value is changed again by anyone, and a stale press changes nothing", () => {
    const host = use(tempoHost(), beat);
    render(<Thread />);
    act(() => void pressChip(slower, "Slower"));
    host.set(130);
    // Pressed before Ask has looked again: the runner's guard refuses it.
    act(() => fireEvent.click(screen.getByTestId("ask-undo")));
    expect(host.bpm()).toBe(130);
    expect(screen.queryByTestId("ask-undo")).toBeNull();
    // And looked again (the panel opens, the screen moves): retired without a press.
    vi.useFakeTimers();
    act(() => void pressChip(slower, "Slower"));
    host.set(100);
    act(() => void vi.advanceTimersByTime(CHIP_UNDO_SETTLE_MS + 1));
    act(() => noteAskUndos());
    expect(screen.queryByTestId("ask-undo")).toBeNull();
    expect(screen.getAllByTestId("ask-receipt")[1]).toHaveAttribute("data-undo", "gone");
  });

  it("the Undo goes when the player leaves the screen, and does not come back", () => {
    const host = use(tempoHost(), beat);
    render(<Thread />);
    act(() => void pressChip(slower, "Slower"));
    host.go("drill");
    act(() => noteAskToolView("drill"));
    host.go("beat");
    act(() => noteAskToolView("beat"));
    expect(screen.queryByTestId("ask-undo")).toBeNull();
    act(() => pressUndo(getAskState().turns.find((x) => x.kind === "tool")!.id));
    expect(host.bpm()).toBe(115);
  });

  it("in a Session: the nudge at once, its Undo gone when the step moves on or a Take starts", () => {
    const steady = ALT.steps.flatMap((s) => s.exercises).find((e) => e.id === "ap-1-a")!;
    let bpm = 70;
    const rungs: Record<number, { slower?: number; faster?: number }> = { 60: { faster: 70 }, 70: { slower: 60, faster: 80 }, 80: { slower: 70 } };
    const host = use(
      fakeHost({ view: "session", session: true }, {
        nudges: () => ({ slower: rungs[bpm].slower !== undefined, faster: rungs[bpm].faster !== undefined }),
        nudgeTempo: (way) => ((bpm = rungs[bpm][way] ?? bpm), "done"),
      }),
      () => toolCtx({ screen: "session", run: { ...runIn("ready"), bpm }, exercise: steady }),
    );
    render(<Thread />);
    act(() => void pressChip(slower, "Slower"));
    expect(bpm).toBe(60);
    expect(screen.getByTestId("ask-undo")).toBeInTheDocument();
    act(() => noteAskToolView("session", 0));
    expect(screen.getByTestId("ask-undo")).toBeInTheDocument();
    act(() => noteAskTake());
    expect(screen.queryByTestId("ask-undo")).toBeNull();
    expect(screen.getByTestId("ask-receipt")).toHaveTextContent("60");
    act(() => void pressChip(slower, "Slower"));
    // At 60 there is no Slower: the runner says so, nothing changes.
    expect(bpm).toBe(60);
    bpm = 70;
    act(() => void pressChip(slower, "Slower"));
    expect(bpm).toBe(60);
    act(() => noteAskToolView("session", 1));
    expect(screen.queryByTestId("ask-undo")).toBeNull();
    expect(host.changes().map((c) => c.member)).toEqual(["nudgeTempo", "nudgeTempo"]);
  });

  it("a Take's start spends the Undo at once and writes the card only when the Take ends (nothing of Ask commits during a Take)", () => {
    const host = use(tempoHost(), beat);
    render(<Thread />);
    act(() => void pressChip(slower, "Slower"));
    let taking = true;
    setAskTakeGate(() => taking);
    try {
      const before = getAskState().turns;
      act(() => noteAskTake());
      expect(getAskState().turns).toBe(before);
      // Spent in the runner already: even the very object, pressed after the Take, does nothing.
      const tool = before.find((x) => x.kind === "tool")!;
      const call = tool.kind === "tool" && tool.body.kind === "receipt" ? tool.body.undo!.call : null;
      taking = false;
      expect(runCoachUndo(call, host, beat).ok).toBe(false);
      expect(host.bpm()).toBe(115);
      act(() => releaseHeldAsk());
      expect(screen.queryByTestId("ask-undo")).toBeNull();
      expect(screen.getByTestId("ask-receipt")).toHaveAttribute("data-undo", "gone");
    } finally {
      setAskTakeGate(() => false);
    }
  });

  it("during a Take, a chip's press changes nothing", () => {
    const steady = ALT.steps.flatMap((s) => s.exercises).find((e) => e.id === "ap-1-a")!;
    const host = use(
      fakeHost({ view: "session", session: true }, { nudges: () => ({ slower: true, faster: true }), nudgeTempo: () => "done" }),
      toolCtx({ screen: "session", run: { ...runIn("playing"), bpm: 70 }, exercise: steady }),
    );
    render(<Thread />);
    act(() => void pressChip(slower, "Slower"));
    expect(host.changes()).toEqual([]);
    expect(screen.queryByTestId("ask-receipt")).toBeNull();
  });

  it("a jam take's start spends the chip's Undo, draws nothing while the take is written, and the Undo pressed then changes nothing (leg chip1c, review chip1b MEDIUM)", () => {
    let bpm = 100;
    let writing = false;
    const jam = toolCtx({ screen: "jam" });
    use(fakeHost({ view: "jam", sounding: "band" }, { tempo: () => bpm, setTempo: (b) => ((bpm = b), "done"), jamTakeRunning: () => writing }), jam);
    render(<Thread />);
    act(() => void pressChip(slower, "Slower"));
    expect(bpm).toBe(95);
    writing = true;
    const before = getAskState().turns;
    act(() => noteAskJamTake(true));
    // Nothing of Ask is written while the take records: the very same turns.
    expect(getAskState().turns).toBe(before);
    act(() => noteAskLoad());
    act(() => noteAskUndos());
    expect(getAskState().turns).toBe(before);
    // The Undo still drawn, pressed mid-take: the tempo does not jump back.
    act(() => fireEvent.click(screen.getByTestId("ask-undo")));
    expect(bpm).toBe(95);
    writing = false;
    act(() => noteAskJamTake(false));
    expect(screen.queryByTestId("ask-undo")).toBeNull();
    const receipt = getAskState().turns.find((x) => x.kind === "tool");
    const call = receipt?.kind === "tool" && receipt.body.kind === "receipt" ? receipt.body.undo!.call : null;
    expect(runCoachUndo(call, fakeHost({ view: "jam" }, { tempo: () => bpm, setTempo: (b) => ((bpm = b), "done") }), jam).ok).toBe(false);
    expect(bpm).toBe(95);
  });

  it("the host tells Ask when a jam take flips and when a speed ramp starts; the tempo trainer's step and its revert retire the chip Undos (leg chip1c)", () => {
    const read = (file: string) => readFileSync(join(__dirname, file), "utf8");
    const host = read("useCoachToolHost.ts");
    expect(host).toContain("noteAskJamTake(jamTakeRunning);");
    expect(host).toMatch(/if \(speedRampRunning\) noteAskLoad\(\);/);
    expect(read("../main-window/MainWindow.tsx")).toContain("speedRampRunning: !!state.speedRamp?.active,");
    const jam = read("../main-window/hooks/useJamSession.ts");
    const between = (from: string, to: string) => {
      const at = jam.indexOf(from);
      expect(at, from).toBeGreaterThan(-1);
      return jam.slice(at, jam.indexOf(to, at));
    };
    expect(between("if (to === from) return;", "setTrainedBpm(to);")).toContain("noteAskLoad();");
    expect(between("if (isPlaying || trainedBpm === null) return;", "setTrainedBpm(null);")).toContain("noteAskLoad();");
  });

  it("in a Session, confirming the proposal a second chip press showed keeps the first Undo as the second step back to the start (leg chip1c, review chip1b LOW 2)", () => {
    vi.useFakeTimers();
    const steady = ALT.steps.flatMap((s) => s.exercises).find((e) => e.id === "ap-1-a")!;
    let bpm = 80;
    const rungs: Record<number, { slower?: number; faster?: number }> = { 60: { faster: 70 }, 70: { slower: 60, faster: 80 }, 80: { slower: 70 } };
    use(
      fakeHost({ view: "session", session: true }, {
        nudges: () => ({ slower: rungs[bpm].slower !== undefined, faster: rungs[bpm].faster !== undefined }),
        nudgeTempo: (way) => ((bpm = rungs[bpm][way] ?? bpm), "done"),
      }),
      () => toolCtx({ screen: "session", run: { ...runIn("ready"), bpm }, exercise: steady }),
    );
    render(<Thread />);
    act(() => void pressChip(slower, "Slower"));
    expect(bpm).toBe(70);
    act(() => void pressChip(slower, "Slower"));
    expect(lastBody().kind).toBe("proposal");
    const proposal = getAskState().turns[getAskState().turns.length - 1];
    act(() => pressProposal(proposal.id));
    expect(bpm).toBe(60);
    const receipts = () => screen.getAllByTestId("ask-receipt");
    expect(receipts()[0]).toHaveAttribute("data-undo", "live");
    // Looked at again past the echo's window: still kept, behind the newer Undo.
    act(() => void vi.advanceTimersByTime(CHIP_UNDO_SETTLE_MS + 1));
    act(() => noteAskUndos());
    expect(receipts()[0]).toHaveAttribute("data-undo", "live");
    act(() => fireEvent.click(screen.getAllByTestId("ask-undo")[1]));
    expect(bpm).toBe(70);
    act(() => fireEvent.click(screen.getAllByTestId("ask-undo")[0]));
    expect(bpm).toBe(80);
  });

  it("a key repeat marked on a button that went away does not swallow a later click: any keyup, blur or pointer press clears it (leg chip1c, review chip1b LOW 5)", () => {
    const mark = () => noKeyRepeat({ key: "Enter", repeat: true, preventDefault: () => {} });
    const fn = vi.fn();
    const press = onePress(fn);
    // Unreset, the next `detail` 0 click is dropped (the held key's repeat).
    mark();
    press({ detail: 0 });
    expect(fn).toHaveBeenCalledTimes(0);
    for (const clear of [() => window.dispatchEvent(new KeyboardEvent("keyup", { key: "Enter" })), () => window.dispatchEvent(new Event("blur")), () => window.dispatchEvent(new Event("pointerdown"))]) {
      mark();
      clear();
      press({ detail: 0 });
    }
    expect(fn).toHaveBeenCalledTimes(3);
  });
});

describe("that one is yours", () => {
  it.each(NEVER_ITEMS)("%s: its line, a show-me that only navigates, and no action", (item) => {
    const entry = NEVER_LIST[item];
    const root = en.coachTools as unknown as Record<string, Record<string, string>>;
    expect(root.yours[entry.line.split(".").pop()!]).toMatch(/^That one is yours\./);
    expect(SHOW_ME_TOOLS.has(entry.show.tool)).toBe(true);
    expect(findTool(entry.show.tool)?.kind).toBe("go");
    const host = use(fakeHost({ view: "today", paths: [ALT] }));
    render(<Thread />);
    act(() => void askYours(item));
    expect(host.calls).toEqual([]);
    expect(screen.getByTestId("ask-yours")).toHaveTextContent(t(entry.line));
    // The app's own words, one label in Ask: the help answers' (e2e finding 16).
    expect(screen.getByTestId("ask-yours")).toHaveTextContent(t("coachBlocks.source.app"));
    act(() => fireEvent.click(screen.getByTestId("ask-show-me")));
    // Only the view moved: nothing else was called that changes anything.
    expect(host.changes().every((c) => c.member === "setView" || c.member === "openSettingsSection" || c.member === "movePaths")).toBe(true);
    expect(host.changes().length).toBeGreaterThan(0);
  });

  it("show me marks the control for a moment when the app has one", () => {
    vi.useFakeTimers();
    const el = document.createElement("section");
    el.id = "settings-grading";
    document.body.append(el);
    use(fakeHost({ view: "today" }));
    showMeYours("grading", "Show me in Settings");
    vi.advanceTimersByTime(800);
    expect(el.hasAttribute("data-coach-point")).toBe(true);
    vi.advanceTimersByTime(3000);
    expect(el.hasAttribute("data-coach-point")).toBe(false);
    el.remove();
  });

  it("a mark still to come can be ended, so none outlives a test's window (pol3b)", () => {
    vi.useFakeTimers();
    pointAt("settings-grading");
    expect(vi.getTimerCount()).toBe(1);
    expect(__clearPointTimersForTests()).toBe(1);
    expect(vi.getTimerCount()).toBe(0);
    // One that ran is no longer counted.
    pointAt("nowhere");
    vi.advanceTimersByTime(800);
    expect(__clearPointTimersForTests()).toBe(0);
  });
});

// ---------------------------------------------------------------------------
// The English
// ---------------------------------------------------------------------------

function strings(node: unknown, prefix: string): Array<[string, string]> {
  if (typeof node === "string") return [[prefix, node]];
  if (!node || typeof node !== "object") return [];
  return Object.entries(node as Record<string, unknown>).flatMap(([k, v]) => strings(v, `${prefix}.${k}`));
}
const ALL = strings(en.coachTools, "coachTools");
const has = (key: string) => ALL.some(([k]) => k === key);

describe("the tools' English", () => {
  const dir = join(__dirname, "../../coach/tools");
  const sources = readdirSync(dir)
    .filter((f) => f.endsWith(".ts") && !f.endsWith(".test.ts"))
    .map((f) => readFileSync(join(dir, f), "utf8"))
    .join("\n");
  const used = [...new Set([...sources.matchAll(/"(coachTools\.[A-Za-z.]+[A-Za-z])"/g)].map((m) => m[1]))];

  it("finds the keys the tools write", () => {
    expect(used.length).toBeGreaterThan(80);
  });

  it.each(used)("%s has its words (or the templates for its cases)", (key) => {
    const variants = [key, `${key}Slower`, `${key}Level`, `${key}Click`, `${key}.different`, `${key}NoBpm`];
    expect(variants.some(has)).toBe(true);
  });

  it("every case the panel picks has its own template", () => {
    const cases: Array<[string, Record<string, string | number>]> = [
      ["coachTools.receipt.followPath", { path: "P", level: "L" }],
      ["coachTools.propose.followPath", { path: "P", level: "L" }],
      ["coachTools.why.notFound.step", { query: "x" }],
      ["coachTools.why.notNow.tempoEnd", { direction: "faster", bpm: 90 }],
      ["coachTools.propose.nudgeTempo", { direction: "faster", from: 80, to: 90 }],
      ["coachTools.why.notNow.noSwap", { none: "harderWarmUp", part: 2, title: "x" }],
      ["coachTools.propose.findEdge", { bpm: "", path: "P", step: 1, title: "T" }],
      ["coachTools.why.notNow.sounding", { stops: "band" }],
      ["coachTools.propose.setGoal", { from: "a", to: "b" }],
    ];
    for (const [key, values] of cases) expect(has(lineKey({ key, values }))).toBe(true);
  });

  it("ids become the player's words: screens, sections, setting values, the mix", () => {
    expect(lineText(t, { key: "coachTools.receipt.goTo", values: { screen: "beat" } })).toBe("Opened Metronome");
    expect(lineText(t, { key: "coachTools.receipt.openSettings", values: { section: "keepTakes" } })).toBe("Opened Settings · Keeping Takes");
    expect(lineText(t, { key: "coachTools.propose.setSetting", values: { key: "bandVolume", from: "auto", to: 80 } })).toBe(
      "Band volume: not set: the app chooses (off under a graded Take on a microphone) → 80%",
    );
    expect(lineText(t, { key: "coachTools.receipt.setSetting", values: { key: "countIn", from: "off", to: "on" } })).toBe("Count-in: on");
    expect(lineText(t, { key: "coachTools.receipt.setFocus", values: { from: "Legato", to: "mix" } })).toBe("Today comes from your mix of Paths now");
  });

  it.each(ALL)("%s claims nothing the app cannot measure", (_key, text) => {
    expect(bannedClaimsIn(text, true).map((c) => c.name)).toEqual([]);
  });

  it.each(ALL)("%s never calls the threshold \"the bar\"", (_key, text) => {
    expect(text).not.toMatch(/\bthe bar\b|\bpass bar\b/i);
  });
});
