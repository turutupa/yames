/**
 * inst1: "Guitar or bass?" asked once of a player on the wizard's fallback,
 * with a receipt that says what changed and an Undo that puts the fallback
 * back. Never for a player who picked, never during a Take.
 */
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { act, fireEvent, render, screen } from "@testing-library/react";
import i18n from "../../i18n";
import { setCoachClickPlaying, setCoachSessionBusy } from "../../hooks/coachLoadGate";
import {
  instrumentChoice,
  publishInstrumentChoice,
  registerInstrumentApplier,
  resetInstrumentChoiceForTests,
} from "../../instrumentChoice";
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

  it("asks the fallback player, two equal answers, nothing pre-selected", () => {
    onFallback();
    render(<InstrumentAsk />);
    const group = screen.getByRole("group", { name: t("notebook.reminder.instrument.ask") });
    expect(group).toHaveTextContent("Guitar or bass?");
    for (const b of [screen.getByTestId("instrument-ask-guitar"), screen.getByTestId("instrument-ask-bass")]) {
      expect(b).not.toHaveAttribute("aria-pressed", "true");
    }
    expect(applied).toEqual([]);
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

  it("Guitar: the receipt says nothing else changed", async () => {
    onFallback();
    render(<InstrumentAsk />);
    await act(async () => {
      fireEvent.click(screen.getByTestId("instrument-ask-guitar"));
    });
    expect(applied).toEqual([["electric-guitar", true]]);
    expect(screen.getByTestId("instrument-ask-receipt")).toHaveTextContent(
      t("notebook.reminder.instrument.savedGuitar"),
    );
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

  it("held by its host (Today between Takes): nothing", () => {
    onFallback();
    render(<InstrumentAsk held />);
    expect(screen.queryByTestId("instrument-ask")).toBeNull();
  });
});

describe("the reminder's places", () => {
  it("is in the coach's register: the answer pair's classes", () => {
    onFallback();
    render(<InstrumentAsk />);
    expect(screen.getByTestId("instrument-ask")).toHaveClass("coach-answer");
    expect(screen.getByTestId("instrument-ask-bass")).toHaveClass("coach-chip");
  });
});
