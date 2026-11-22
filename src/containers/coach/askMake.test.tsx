/**
 * `make_exercise` in Ask's thread (leg t2c, mock 17): the preview, then the
 * proposal saying what is graded before the press; a variant chip replaces
 * the proposal (the old one retired through the runner); the press stores
 * through the host and the receipt names it, with Undo and "Open Paths"
 * (leg t2cb); a store that did not keep it retires the Undo.
 */
import { afterEach, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { act, fireEvent, render, screen } from "@testing-library/react";
import { fakeHost, toolCtx } from "../../coach/tools/fakeHost";
import { loadExerciseGenerator } from "../../coach/tools/make";
import type { MyExerciseAdd } from "../../coach/tools/host";
import i18n from "../../i18n";
import { __resetAskStoreForTests, getAskState, useAskState } from "./askStore";
import { __setAskToolsForTests, noteAskToolView, pressUndo, runAskCall } from "./askTools";
import { AskToolTurn } from "./AskToolTurn";
import { ExerciseHearContext, type ExerciseHear, type HearChip, type HearSource } from "./exerciseHear";

function Thread() {
  const { turns } = useAskState();
  return (
    <div>
      {turns.map((turn) => (turn.kind === "tool" ? <AskToolTurn key={turn.id} id={turn.id} body={turn.body} /> : <p key={turn.id}>{turn.kind === "user" ? turn.text : ""}</p>))}
    </div>
  );
}

function hostWith(add: MyExerciseAdd) {
  const added: number[] = [];
  const undone: number[] = [];
  const host = fakeHost(
    { view: "today" },
    {
      addMyExercise: (_recipe, at) => {
        added.push(at);
        return Promise.resolve(add);
      },
      undoAddedExercise: (_key, at) => {
        undone.push(at);
        return Promise.resolve("undone");
      },
    },
  );
  __setAskToolsForTests(host, toolCtx());
  return { host, added, undone };
}

const MOCK_17 = { tool: "make_exercise", args: { root: "A", scale: "minorPentatonic", position: 5 } };

beforeAll(async () => {
  await loadExerciseGenerator();
});
beforeEach(() => {
  __resetAskStoreForTests();
  void i18n.changeLanguage("en");
});
afterEach(() => {
  __setAskToolsForTests(null, null);
  __resetAskStoreForTests();
});

describe("make_exercise in Ask", () => {
  it("draws mock 17: the line, the neck with the first note, the source, the proposal and what is graded, the chips", () => {
    const { added } = hostWith("added");
    render(<Thread />);
    act(() => void runAskCall(MOCK_17, "a minor pentatonic eighths 5th fret"));
    expect(screen.getByTestId("ask-make-line")).toHaveTextContent("A minor pentatonic, the box at fret 5: up and back down. 3 bars.");
    expect(screen.getByTestId("ask-make-neck").querySelector("[data-first='true']")).not.toBeNull();
    expect(screen.getByTestId("ask-make-first")).toHaveTextContent("Starts on A: string 6, fret 5.");
    expect(screen.getByTestId("ask-make-preview")).toHaveTextContent("Worked out by the app");
    expect(screen.getByTestId("ask-proposal")).toHaveTextContent("Add it to My exercises");
    expect(screen.getByTestId("ask-make-graded")).toHaveTextContent("Starts at 60 BPM. Timing and notes heard can be graded; the rest is yours.");
    expect(screen.getByTestId("ask-proposal-go")).toHaveTextContent("Add it");
    expect(screen.getByTestId("ask-make-variants")).toHaveTextContent("Sixteenths instead");
    expect(screen.getByTestId("ask-make-variants")).toHaveTextContent("Next position");
    expect(added).toEqual([]);
  });

  it("a variant chip proposes again and retires the open proposal", () => {
    hostWith("added");
    render(<Thread />);
    act(() => void runAskCall(MOCK_17, ""));
    act(() => fireEvent.click(screen.getByText("Sixteenths instead")));
    const proposals = getAskState().turns.filter((t) => t.kind === "tool" && t.body.kind === "proposal");
    expect(proposals.map((t) => (t.kind === "tool" && t.body.kind === "proposal" ? t.body.state : null))).toEqual(["expired", "open"]);
    expect(screen.getAllByTestId("ask-make-line")[1]).toHaveTextContent("A minor pentatonic, the box at fret 5: up and back down. 2 bars.");
  });

  it("the press: the receipt names what it added, then offers Undo and Open Paths; Undo takes out that entry", async () => {
    const { added, undone } = hostWith("added");
    render(<Thread />);
    act(() => void runAskCall(MOCK_17, ""));
    act(() => fireEvent.click(screen.getByTestId("ask-proposal-go")));
    expect(added).toHaveLength(1);
    await act(async () => {
      await Promise.resolve();
      await Promise.resolve();
    });
    expect(screen.getByTestId("ask-receipt")).toHaveTextContent("Added A minor pentatonic, the box at fret 5 to My exercises.");
    expect(screen.getByTestId("ask-receipt-next")).toHaveTextContent("Open Paths");
    act(() => fireEvent.click(screen.getByTestId("ask-undo")));
    expect(undone).toEqual(added);
    await act(async () => {
      await Promise.resolve();
      await Promise.resolve();
    });
    expect(screen.getByTestId("ask-undone")).toHaveTextContent("Undone. Taken back out of My exercises.");
  });

  it("no Undo before the store kept the add, and no 'Undone.' before the store took it out (review t2c, 4)", async () => {
    let keep: (answer: MyExerciseAdd) => void = () => {};
    let takeOut: (answer: "undone") => void = () => {};
    const host = fakeHost(
      { view: "today" },
      {
        addMyExercise: () => new Promise<MyExerciseAdd>((resolve) => (keep = resolve)),
        undoAddedExercise: () => new Promise<"undone">((resolve) => (takeOut = resolve)),
      },
    );
    __setAskToolsForTests(host, toolCtx());
    render(<Thread />);
    act(() => void runAskCall(MOCK_17, ""));
    act(() => fireEvent.click(screen.getByTestId("ask-proposal-go")));
    // "Adding…": nothing to undo yet.
    expect(screen.queryByTestId("ask-undo")).toBeNull();
    await act(async () => {
      keep("added");
      for (let i = 0; i < 5; i++) await Promise.resolve();
    });
    act(() => fireEvent.click(screen.getByTestId("ask-undo")));
    // Asked, not answered: it says it is at it, never "Undone.".
    expect(screen.queryByTestId("ask-undone")).toBeNull();
    expect(screen.getByTestId("ask-undo-note")).toHaveTextContent("Taking it back out of My exercises…");
    expect(screen.queryByText(/Undone\./)).toBeNull();
    await act(async () => {
      takeOut("undone");
      for (let i = 0; i < 5; i++) await Promise.resolve();
    });
    expect(screen.getByTestId("ask-undone")).toHaveTextContent("Undone. Taken back out of My exercises.");
  });

  it("a second press while the Undo is settling changes nothing; the store's answer decides (review t2cb, LOW 4)", async () => {
    let takeOut: (answer: "undone") => void = () => {};
    const undone: number[] = [];
    const host = fakeHost(
      { view: "today" },
      {
        addMyExercise: () => Promise.resolve("added"),
        undoAddedExercise: (_key, at) => {
          undone.push(at);
          return new Promise<"undone">((resolve) => (takeOut = resolve));
        },
      },
    );
    __setAskToolsForTests(host, toolCtx());
    render(<Thread />);
    act(() => void runAskCall(MOCK_17, ""));
    act(() => fireEvent.click(screen.getByTestId("ask-proposal-go")));
    await act(async () => {
      for (let i = 0; i < 5; i++) await Promise.resolve();
    });
    const id = getAskState().turns.find((t) => t.kind === "tool" && t.body.kind === "receipt")!.id;
    const undoState = () => {
      const turn = getAskState().turns.find((t) => t.id === id);
      return turn?.kind === "tool" && turn.body.kind === "receipt" ? turn.body.undo?.state : undefined;
    };
    act(() => pressUndo(id));
    expect(undoState()).toBe("settling");
    act(() => pressUndo(id));
    expect(undoState()).toBe("settling");
    expect(undone).toHaveLength(1);
    await act(async () => {
      takeOut("undone");
      for (let i = 0; i < 5; i++) await Promise.resolve();
    });
    expect(undoState()).toBe("done");
    // And a press after the answer leaves "Undone." as it is.
    act(() => pressUndo(id));
    expect(undoState()).toBe("done");
    expect(screen.getByTestId("ask-undone")).toHaveTextContent("Undone. Taken back out of My exercises.");
  });

  it("an unreadable store: the Undo says nothing was taken out, not that the entry is there (review t2cb, LOW 6)", async () => {
    const host = fakeHost(
      { view: "today" },
      { addMyExercise: () => Promise.resolve("added"), undoAddedExercise: () => Promise.resolve("unreadable") },
    );
    __setAskToolsForTests(host, toolCtx());
    render(<Thread />);
    act(() => void runAskCall(MOCK_17, ""));
    act(() => fireEvent.click(screen.getByTestId("ask-proposal-go")));
    await act(async () => {
      for (let i = 0; i < 5; i++) await Promise.resolve();
    });
    act(() => fireEvent.click(screen.getByTestId("ask-undo")));
    await act(async () => {
      for (let i = 0; i < 5; i++) await Promise.resolve();
    });
    expect(screen.getByTestId("ask-receipt")).toHaveTextContent("My exercises couldn't be read just now, so nothing was taken out.");
    expect(screen.getByTestId("ask-receipt")).not.toHaveTextContent("still there");
  });

  it("Open Paths goes to Paths; the receipt says the Undo ended there and what does its job instead (review t2c, 3; t2cb, MEDIUM 1)", async () => {
    const { host, undone } = hostWith("added");
    render(<Thread />);
    act(() => void runAskCall(MOCK_17, ""));
    act(() => fireEvent.click(screen.getByTestId("ask-proposal-go")));
    await act(async () => {
      await Promise.resolve();
      await Promise.resolve();
    });
    act(() => fireEvent.click(screen.getByText("Open Paths")));
    expect(host.where().view).toBe("paths");
    // The app's own view change, as `useAskHost` reports it.
    act(() => noteAskToolView("paths", null));
    const receipt = screen.getAllByTestId("ask-receipt")[0];
    expect(receipt.querySelector("[data-testid='ask-undo']")).toBeNull();
    expect(receipt).toHaveTextContent("The Undo ended when you left the screen this was added on. To take it out, use Remove on My exercises in Paths.");
    expect(receipt).not.toHaveTextContent("stayed");
    expect(undone).toEqual([]);
    // Paths is on screen: its "Open Paths" has nothing left to do (leg t2g; t2d's open point 5).
    expect(receipt.querySelector("[data-testid='ask-receipt-next']")).toBeNull();
    // Only a chip to the screen on screen goes: "Opened Paths" keeps its way back.
    expect(screen.getAllByTestId("ask-receipt")[1]).toHaveTextContent("Back to Today");
    // Back on Today: the Undo does not come back, nor the chip.
    act(() => noteAskToolView("today", null));
    expect(screen.queryByTestId("ask-undo")).toBeNull();
    expect(screen.getAllByTestId("ask-receipt")[0].querySelector("[data-testid='ask-receipt-next']")).toBeNull();
  });

  it("a full list: the receipt says so, and offers no Undo", async () => {
    hostWith("full");
    render(<Thread />);
    act(() => void runAskCall(MOCK_17, ""));
    act(() => fireEvent.click(screen.getByTestId("ask-proposal-go")));
    await act(async () => {
      await Promise.resolve();
      await Promise.resolve();
    });
    expect(screen.getByTestId("ask-receipt")).toHaveTextContent("My exercises is full (50), so this one wasn't added.");
    expect(screen.queryByTestId("ask-undo")).toBeNull();
    expect(screen.queryByTestId("ask-receipt-next")).toBeNull();
  });
});

describe("make_exercise in Ask: Hear it (hear1)", () => {
  function hearWith(chip: HearChip) {
    const pressed: { key: string; source: HearSource | null }[] = [];
    const left: string[] = [];
    const hear: ExerciseHear = {
      chipFor: () => chip,
      press: (key, source) => pressed.push({ key, source: source() }),
      leave: (key) => left.push(key),
    };
    const Wrapped = () => (
      <ExerciseHearContext.Provider value={hear}>
        <Thread />
      </ExerciseHearContext.Provider>
    );
    return { Wrapped, pressed, left };
  }

  it("first among the chips (mock 17); a press hands over the Exercise shown, at the tempo it starts at", () => {
    hostWith("added");
    const { Wrapped, pressed } = hearWith("hear");
    render(<Wrapped />);
    act(() => void runAskCall(MOCK_17, ""));
    const row = screen.getByTestId("ask-make-variants");
    expect(row.firstElementChild).toBe(screen.getByTestId("ask-make-hear"));
    expect(screen.getByTestId("ask-make-hear")).toHaveTextContent("Hear it");
    act(() => fireEvent.click(screen.getByTestId("ask-make-hear"), { detail: 1 }));
    expect(pressed).toHaveLength(1);
    expect(pressed[0].source?.bpm).toBe(60);
    expect(pressed[0].source?.exercise.notes.length).toBeGreaterThan(0);
    // A double click's second click is not a second press.
    act(() => fireEvent.click(screen.getByTestId("ask-make-hear"), { detail: 2 }));
    expect(pressed).toHaveLength(1);
  });

  it("absent when the app cannot play it now, and outside the provider", () => {
    hostWith("added");
    const { Wrapped } = hearWith(null);
    const first = render(<Wrapped />);
    act(() => void runAskCall(MOCK_17, ""));
    expect(screen.queryByTestId("ask-make-hear")).toBeNull();
    expect(screen.getByTestId("ask-make-variants")).toHaveTextContent("Next position");
    first.unmount();
    __resetAskStoreForTests();
    render(<Thread />);
    act(() => void runAskCall(MOCK_17, ""));
    expect(screen.queryByTestId("ask-make-hear")).toBeNull();
  });

  it("says Stop while it plays, and stays (alone) once the proposal is answered; gone from the screen, it stops", () => {
    hostWith("added");
    const { Wrapped, left } = hearWith("stop");
    const view = render(<Wrapped />);
    act(() => void runAskCall(MOCK_17, ""));
    expect(screen.getByTestId("ask-make-hear")).toHaveTextContent("Stop");
    act(() => fireEvent.click(screen.getByTestId("ask-proposal-not-now")));
    expect(screen.getByTestId("ask-make-hear")).toHaveTextContent("Stop");
    expect(screen.getByTestId("ask-make-variants").children).toHaveLength(1);
    view.unmount();
    expect(left).toHaveLength(1);
  });

  it("once the proposal is answered a chip that is not playing goes", () => {
    hostWith("added");
    const { Wrapped } = hearWith("hear");
    render(<Wrapped />);
    act(() => void runAskCall(MOCK_17, ""));
    act(() => fireEvent.click(screen.getByTestId("ask-proposal-not-now")));
    expect(screen.queryByTestId("ask-make-hear")).toBeNull();
    expect(screen.queryByTestId("ask-make-variants")).toBeNull();
  });
});
