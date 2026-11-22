// Jam's "Make this my finisher" row (c5a1bb, review H1): derived at every
// render from the press's record, what the key holds for today and the time,
// never from the press's own state alone.
import { afterEach, describe, expect, it, vi } from "vitest";
import { act, cleanup, render, screen } from "@testing-library/react";
import "../../i18n";
import { ToolCoach } from "./ToolCoach";
import type { FeedMessage } from "../../types";
import { createJam } from "../../jam/jams";
import { setCoachToolHost } from "../../coach/tools/host";
import type { FinisherNow } from "../../coach/tools/host";
import { fakeHost } from "../../coach/tools/fakeHost";
import { line } from "../../coach/tools/types";
import { UNDO_MS } from "./askTools";
import {
  finisherPressNow,
  finisherRow,
  resetFinisherPressForTests,
  setFinisherPressForTests,
  type FinisherPress,
} from "./finisherPress";

const jam = createJam("Slow blues", { key: "Am", chords: false });
const base = { listenOn: false, inputOn: true, onChipAction: vi.fn(), messages: [] as FeedMessage[] };
const RECEIPT = line("coachTools.receipt.makeFinisher", { jam: "Slow blues" });
const UNDO = { tool: "undo_make_finisher", args: { at: "1" } };

/** The key as the tools read it, changed by each test as Ask, Undo or midnight would. */
let today: FinisherNow | null = null;
function wire(): void {
  setCoachToolHost(fakeHost({ view: "jam" }, { finisherToday: () => today }));
}

function live(at = Date.now()): FinisherPress {
  return { state: "live", jamId: jam.id, receipt: RECEIPT, undo: UNDO, until: at + UNDO_MS };
}

afterEach(() => {
  cleanup();
  resetFinisherPressForTests();
  setCoachToolHost(null);
  today = null;
  vi.useRealTimers();
});

describe("the row, as a rule", () => {
  const mine = { jamId: jam.id, title: "Slow blues" };
  const other = { jamId: "other", title: "Rock in E" };
  const T = 1_000_000;

  it("the receipt with its Undo for its time, while the key holds the jam; then the tag", () => {
    const r = live(T);
    expect(finisherRow(r, mine, jam.id, T + 1)).toEqual({ kind: "receipt", record: r, undo: true });
    expect(finisherRow(r, mine, jam.id, T + UNDO_MS)).toEqual({ kind: "tag" });
  });

  it("the finisher changed elsewhere (Ask): the button at once, receipt or not", () => {
    expect(finisherRow(live(T), other, jam.id, T + 1)).toEqual({ kind: "button" });
    expect(finisherRow(null, other, jam.id, T)).toEqual({ kind: "button" });
  });

  it("a new day (nothing for today): the button", () => {
    expect(finisherRow(live(T), null, jam.id, T + 1)).toEqual({ kind: "button" });
    expect(finisherRow(null, null, jam.id, T)).toEqual({ kind: "button" });
  });

  it("an Undo's line for its time, then what the key holds", () => {
    const said: FinisherPress = { state: "said", jamId: jam.id, receipt: line("coachTools.receipt.undoMakeFinisher"), until: T + UNDO_MS };
    expect(finisherRow(said, null, jam.id, T + 1)).toEqual({ kind: "receipt", record: said, undo: false });
    expect(finisherRow(said, null, jam.id, T + UNDO_MS)).toEqual({ kind: "button" });
    expect(finisherRow(said, mine, jam.id, T + UNDO_MS)).toEqual({ kind: "tag" });
  });

  it("another jam's record is not this jam's row", () => {
    expect(finisherRow({ ...live(T), jamId: "other" }, mine, jam.id, T + 1)).toEqual({ kind: "tag" });
  });
});

describe("the row on the Jam screen", () => {
  it("press, play, stop: the receipt is gone, its Undo spent, and the tag is back", () => {
    wire();
    today = { jamId: jam.id, title: "Slow blues" };
    setFinisherPressForTests(live());
    const { rerender } = render(<ToolCoach {...base} isPlaying={false} jam={jam} />);
    expect(screen.getByTestId("jam-finisher-receipt")).toBeTruthy();
    expect(screen.getByTestId("jam-finisher-undo")).toBeTruthy();
    rerender(<ToolCoach {...base} isPlaying jam={jam} />);
    expect(finisherPressNow()).toBeNull();
    rerender(<ToolCoach {...base} isPlaying={false} jam={jam} />);
    expect(screen.queryByTestId("jam-finisher-receipt")).toBeNull();
    expect(screen.queryByTestId("jam-finisher-undo")).toBeNull();
    expect(screen.getByTestId("jam-finisher-tag")).toBeTruthy();
  });

  it("the finisher changed from Ask: the button comes back for this jam", () => {
    wire();
    today = { jamId: jam.id, title: "Slow blues" };
    const { rerender } = render(<ToolCoach {...base} isPlaying={false} jam={jam} />);
    expect(screen.getByTestId("jam-finisher-tag")).toBeTruthy();
    today = { jamId: "other", title: "Rock in E" };
    rerender(<ToolCoach {...base} isPlaying={false} jam={{ ...jam }} />);
    expect(screen.queryByTestId("jam-finisher-tag")).toBeNull();
    expect(screen.getByTestId("jam-finisher-make")).toBeTruthy();
  });

  it("across midnight: yesterday's finisher is no tag, and the button is back", () => {
    wire();
    today = { jamId: jam.id, title: "Slow blues" };
    const { rerender } = render(<ToolCoach {...base} isPlaying={false} jam={jam} />);
    expect(screen.getByTestId("jam-finisher-tag")).toBeTruthy();
    today = null;
    rerender(<ToolCoach {...base} isPlaying={false} jam={{ ...jam }} />);
    expect(screen.getByTestId("jam-finisher-make")).toBeTruthy();
  });

  it("undone from Ask during the receipt: the button, not a receipt that is no longer so", () => {
    wire();
    today = { jamId: jam.id, title: "Slow blues" };
    setFinisherPressForTests(live());
    const { rerender } = render(<ToolCoach {...base} isPlaying={false} jam={jam} />);
    expect(screen.getByTestId("jam-finisher-receipt")).toBeTruthy();
    today = null;
    rerender(<ToolCoach {...base} isPlaying={false} jam={{ ...jam }} />);
    expect(screen.queryByTestId("jam-finisher-receipt")).toBeNull();
    expect(screen.getByTestId("jam-finisher-make")).toBeTruthy();
  });

  it("the receipt's time up: the tag, without a press", () => {
    vi.useFakeTimers();
    wire();
    today = { jamId: jam.id, title: "Slow blues" };
    setFinisherPressForTests(live());
    render(<ToolCoach {...base} isPlaying={false} jam={jam} />);
    expect(screen.getByTestId("jam-finisher-receipt")).toBeTruthy();
    act(() => {
      vi.advanceTimersByTime(UNDO_MS + 50);
    });
    expect(screen.queryByTestId("jam-finisher-receipt")).toBeNull();
    expect(screen.getByTestId("jam-finisher-tag")).toBeTruthy();
  });
});
