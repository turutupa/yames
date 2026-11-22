/**
 * inst1: "Guitar or bass?" (inst3: "What do you play?", the wizard's three) asked once of a player on the wizard's fallback,
 * with a receipt that says what changed and an Undo that puts the fallback
 * back. Never for a player who picked, never during a Take.
 */
import { Profiler } from "react";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { act, fireEvent, render, screen } from "@testing-library/react";
import i18n from "../../i18n";
import { setCoachClickPlaying, setCoachSessionBusy } from "../../hooks/coachLoadGate";
import {
  instrumentChoice,
  noteInstrumentPick,
  publishInstrumentChoice,
  registerInstrumentApplier,
  resetInstrumentChoiceForTests,
} from "../../instrumentChoice";
import { FIRST_RUN_INSTRUMENTS } from "../../constants/instruments";
import { InstrumentAsk } from "./InstrumentAsk";

const t = i18n.t.bind(i18n);
const applied: Array<[string, boolean]> = [];
let saveOk = true;

/** What MainWindow does: apply, then publish its new state. */
async function applier(id: string, picked: boolean): Promise<boolean> {
  applied.push([id, picked]);
  publishInstrumentChoice({ read: true, instrument: id, picked });
  return saveOk;
}

beforeEach(() => {
  resetInstrumentChoiceForTests();
  applied.length = 0;
  saveOk = true;
  setCoachClickPlaying(false);
  setCoachSessionBusy(false);
  registerInstrumentApplier(applier);
});
afterEach(() => {
  setCoachClickPlaying(false);
  setCoachSessionBusy(false);
});

const onFallback = () => publishInstrumentChoice({ read: true, instrument: "electric-guitar", picked: false });

describe("InstrumentAsk", () => {
  it("asks nothing until the store was read, and nothing of a player who picked", () => {
    const { rerender } = render(<InstrumentAsk />);
    expect(screen.queryByTestId("instrument-ask")).toBeNull();
    act(() => publishInstrumentChoice({ read: true, instrument: "electric-guitar", picked: true }));
    rerender(<InstrumentAsk />);
    expect(screen.queryByTestId("instrument-ask")).toBeNull();
    act(() => publishInstrumentChoice({ read: true, instrument: "bass", picked: true }));
    expect(screen.queryByTestId("instrument-ask")).toBeNull();
  });

  // inst3: the wizard's three, in its order and with its names, under its question.
  it("asks the fallback player the wizard's question: its three answers, in order, nothing pre-selected", () => {
    onFallback();
    render(<InstrumentAsk />);
    const group = screen.getByRole("group", { name: t("instrumentPicker.title") });
    expect(group).toHaveTextContent("What do you play?");
    const buttons = Array.from(group.querySelectorAll("button"));
    expect(buttons.map((b) => b.getAttribute("data-testid"))).toEqual(
      FIRST_RUN_INSTRUMENTS.map((id) => `instrument-ask-${id}`),
    );
    expect(buttons.map((b) => b.textContent)).toEqual(FIRST_RUN_INSTRUMENTS.map((id) => t(`instrument.${id}`)));
    expect(buttons.map((b) => b.textContent)).toEqual(["Electric Guitar", "Acoustic Guitar", "Bass"]);
    for (const b of buttons) {
      expect(b).not.toHaveAttribute("aria-pressed", "true");
      expect(b).toHaveClass("coach-chip");
    }
    expect(applied).toEqual([]);
  });

  // inst3: nothing on the question, its "Not now" or its Settings row says
  // "electric guitar" to a player who did not press it.
  it("says \"electric guitar\" only in the receipt of a press on it", () => {
    onFallback();
    render(<InstrumentAsk />);
    const group = screen.getByTestId("instrument-ask");
    const sentence = group.querySelector(".coach-answer-q")!.textContent ?? "";
    expect(sentence).not.toMatch(/electric|guitar/i);
    for (const key of ["savedAcoustic", "savedBass", "notNowHidden", "notNowForGood"]) {
      expect(t(`notebook.reminder.instrument.${key}`)).not.toMatch(/electric/i);
    }
    expect(t("notebook.reminder.instrument.savedElectric")).toMatch(/^Saved: electric guitar\./);
  });

  it("Bass: one press, the receipt says what changed, the question is gone; Undo puts it back", async () => {
    onFallback();
    render(<InstrumentAsk />);
    await act(async () => {
      fireEvent.click(screen.getByTestId("instrument-ask-bass"));
    });
    expect(applied).toEqual([["bass", true]]);
    expect(screen.queryByTestId("instrument-ask")).toBeNull();
    expect(screen.getByTestId("instrument-ask-receipt")).toHaveTextContent(t("notebook.reminder.instrument.savedBass"));
    await act(async () => {
      fireEvent.click(screen.getByTestId("instrument-ask-undo"));
    });
    expect(applied).toEqual([
      ["bass", true],
      ["electric-guitar", false],
    ]);
    expect(instrumentChoice()).toEqual({ read: true, instrument: "electric-guitar", picked: false });
    expect(screen.getByTestId("instrument-ask")).toBeInTheDocument();
    expect(screen.queryByTestId("instrument-ask-receipt")).toBeNull();
  });

  it("Electric guitar: the receipt says what changed (the tools stay as they were)", async () => {
    onFallback();
    render(<InstrumentAsk />);
    await act(async () => {
      fireEvent.click(screen.getByTestId("instrument-ask-electric-guitar"));
    });
    expect(applied).toEqual([["electric-guitar", true]]);
    expect(screen.getByTestId("instrument-ask-receipt")).toHaveTextContent(
      t("notebook.reminder.instrument.savedElectric"),
    );
  });

  // inst3: the acoustic guitar is its own answer, stored as itself, with its own receipt and Undo.
  it("Acoustic guitar: one press stores the acoustic guitar as picked; Undo puts the fallback back", async () => {
    onFallback();
    render(<InstrumentAsk />);
    await act(async () => {
      fireEvent.click(screen.getByTestId("instrument-ask-acoustic-guitar"));
    });
    expect(applied).toEqual([["acoustic-guitar", true]]);
    expect(instrumentChoice()).toEqual({ read: true, instrument: "acoustic-guitar", picked: true });
    expect(screen.queryByTestId("instrument-ask")).toBeNull();
    expect(screen.getByTestId("instrument-ask-receipt")).toHaveTextContent(
      t("notebook.reminder.instrument.savedAcoustic"),
    );
    await act(async () => {
      fireEvent.click(screen.getByTestId("instrument-ask-undo"));
    });
    expect(applied).toEqual([
      ["acoustic-guitar", true],
      ["electric-guitar", false],
    ]);
    expect(instrumentChoice()).toEqual({ read: true, instrument: "electric-guitar", picked: false });
    expect(screen.getByTestId("instrument-ask")).toBeInTheDocument();
  });

  // inst3 review LOW-2: two answers in a row, each undone: every Undo puts the fallback back.
  it("Acoustic, Undo, Bass, Undo: each Undo puts the fallback back, and the question is back", async () => {
    onFallback();
    render(<InstrumentAsk />);
    for (const id of ["acoustic-guitar", "bass"]) {
      await act(async () => {
        fireEvent.click(screen.getByTestId(`instrument-ask-${id}`));
      });
      expect(screen.queryByTestId("instrument-ask")).toBeNull();
      await act(async () => {
        fireEvent.click(screen.getByTestId("instrument-ask-undo"));
      });
    }
    expect(applied).toEqual([
      ["acoustic-guitar", true],
      ["electric-guitar", false],
      ["bass", true],
      ["electric-guitar", false],
    ]);
    expect(instrumentChoice()).toEqual({ read: true, instrument: "electric-guitar", picked: false });
    expect(screen.getByTestId("instrument-ask")).toBeInTheDocument();
    expect(screen.queryByTestId("instrument-ask-receipt")).toBeNull();
  });

  it("never asked again once answered: a new mount shows nothing", async () => {
    onFallback();
    const { unmount } = render(<InstrumentAsk />);
    await act(async () => {
      fireEvent.click(screen.getByTestId("instrument-ask-bass"));
    });
    unmount();
    render(<InstrumentAsk />);
    expect(screen.queryByTestId("instrument-ask")).toBeNull();
    expect(screen.queryByTestId("instrument-ask-receipt")).toBeNull();
  });

  it("a save that does not land says so", async () => {
    saveOk = false;
    onFallback();
    render(<InstrumentAsk />);
    await act(async () => {
      fireEvent.click(screen.getByTestId("instrument-ask-bass"));
    });
    expect(screen.getByTestId("instrument-ask-receipt")).toHaveTextContent(t("notebook.ui.notSaved"));
  });

  it("the Undo goes once the instrument moved by another way; the receipt stays", async () => {
    onFallback();
    render(<InstrumentAsk />);
    await act(async () => {
      fireEvent.click(screen.getByTestId("instrument-ask-bass"));
    });
    act(() => publishInstrumentChoice({ read: true, instrument: "drums", picked: true }));
    expect(screen.getByTestId("instrument-ask-receipt")).toBeInTheDocument();
    expect(screen.queryByTestId("instrument-ask-undo")).toBeNull();
  });

  // inst3 LOW-3: the Undo could unpick a choice made in Settings.
  it("the Undo goes once the same instrument is picked again in Settings → Devices", async () => {
    onFallback();
    render(<InstrumentAsk />);
    await act(async () => {
      fireEvent.click(screen.getByTestId("instrument-ask-bass"));
    });
    expect(screen.getByTestId("instrument-ask-undo")).toBeInTheDocument();
    // MainWindow's Settings path: the press is counted; the choice is unchanged.
    act(() => {
      noteInstrumentPick();
      publishInstrumentChoice({ read: true, instrument: "bass", picked: true });
    });
    expect(screen.getByTestId("instrument-ask-receipt")).toBeInTheDocument();
    expect(screen.queryByTestId("instrument-ask-undo")).toBeNull();
    expect(applied).toEqual([["bass", true]]);
  });

  it("nothing during a Take: hidden while the click sounds or a Session runs, and a Take retires the Undo", async () => {
    onFallback();
    render(<InstrumentAsk />);
    act(() => setCoachClickPlaying(true));
    expect(screen.queryByTestId("instrument-ask")).toBeNull();
    act(() => setCoachClickPlaying(false));
    act(() => setCoachSessionBusy(true));
    expect(screen.queryByTestId("instrument-ask")).toBeNull();
    act(() => setCoachSessionBusy(false));
    await act(async () => {
      fireEvent.click(screen.getByTestId("instrument-ask-bass"));
    });
    act(() => setCoachClickPlaying(true));
    expect(screen.queryByTestId("instrument-ask-receipt")).toBeNull();
    act(() => setCoachClickPlaying(false));
    expect(screen.getByTestId("instrument-ask-receipt")).toBeInTheDocument();
    expect(screen.queryByTestId("instrument-ask-undo")).toBeNull();
  });

  // inst1b, L1: the hold is noted in the render it arrives in, with no state update after it.
  it("a Take that starts over the receipt commits one render, not two", async () => {
    onFallback();
    let commits = 0;
    const tree = (held: boolean) => (
      <Profiler id="ask" onRender={() => (commits += 1)}>
        <InstrumentAsk held={held} />
      </Profiler>
    );
    const { rerender } = render(tree(false));
    await act(async () => {
      fireEvent.click(screen.getByTestId("instrument-ask-bass"));
    });
    commits = 0;
    act(() => rerender(tree(true)));
    expect(commits).toBe(1);
    act(() => rerender(tree(false)));
    expect(screen.getByTestId("instrument-ask-receipt")).toBeInTheDocument();
    expect(screen.queryByTestId("instrument-ask-undo")).toBeNull();
  });

  // inst1b, M4: the receipt names everything a Bass press changes (each checked in the code).
  it("each of the three receipts names what its press changes (Bass, Electric Guitar, Acoustic Guitar)", () => {
    const bass = t("notebook.reminder.instrument.savedBass");
    // inst1c: two short sentences after "Saved: bass." (the input delay is the tools' own business).
    for (const part of [/listen for a bass/, /coach/, /reminder/, /strings/, /band/, /demos/, /Paths stay written for guitar/, /Today/]) {
      expect(bass).toMatch(part);
    }
    expect(bass.replace(/^Saved: bass\. /, "").match(/[.!?](\s|$)/g)).toHaveLength(2);
    const electric = t("notebook.reminder.instrument.savedElectric");
    expect(electric).not.toMatch(/Nothing else changed/);
    expect(electric).toMatch(/coach/);
    expect(electric).toMatch(/reminder/);
    // inst3: the acoustic guitar changes what the tools listen for and the demos' voice.
    const acoustic = t("notebook.reminder.instrument.savedAcoustic");
    for (const part of [/^Saved: acoustic guitar\./, /listen for an acoustic guitar/, /demos/, /coach/, /reminder/]) {
      expect(acoustic).toMatch(part);
    }
  });

  it("held by its host (Today between Takes): nothing", () => {
    onFallback();
    render(<InstrumentAsk held />);
    expect(screen.queryByTestId("instrument-ask")).toBeNull();
  });
});

describe("the reminder's places", () => {
  it("is in the coach's register: the answers' classes", () => {
    onFallback();
    render(<InstrumentAsk />);
    expect(screen.getByTestId("instrument-ask")).toHaveClass("coach-answer");
    expect(screen.getByTestId("instrument-ask-bass")).toHaveClass("coach-chip");
  });
});
