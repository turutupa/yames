/**
 * w3-polish2 (card #179 item 8): "Remove from today" on a YOUR EXERCISE row.
 * The same write as My exercises' "Take off today", a receipt with no title
 * and Undo for the same day; disabled while a run is going or while the added
 * exercises are still being built. The store is the parity fake (the way
 * `chosenToday.test.ts` reads it), so the write is the real one.
 */
import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import type { PathDoc } from "../../paths/format";
import { installSettings } from "../../test/parity/store";
import {
  CHOSEN_TODAY_KEY,
  chosenKeysOn,
  chosenTodayStored,
  loadChosenToday,
  resetChosenTodayForTest,
} from "../../session/chosenToday";
import { resetMyExercisesForTest } from "../../session/myExercises";
import { dayKey } from "../../session/swap";
import { TodayView } from "./TodayView";
import type { SessionRun } from "./hooks/useSessionRun";

const NOW = new Date(2026, 11, 11, 15, 0).getTime();
const TOMORROW = new Date(2026, 11, 12, 0, 5).getTime();
const TITLE = "A minor pentatonic, the box at fret 5: up and back down. 3 bars.";

afterEach(() => {
  cleanup();
  resetChosenTodayForTest();
  resetMyExercisesForTest();
});

const paths = [{ id: "shred", kind: "mechanics", title: "Shred", steps: [] }] as unknown as PathDoc[];
const lead = {
  kind: "exercise", id: "lead", role: "next", pathId: "shred", stepId: "s1", exerciseId: "lead", title: "Four fingers, one string",
  bpm: 60, minutes: 4, variantSeed: null, why: { code: "nextInStep", values: { step: "One-string sixteenths", bpm: 60 } },
};
const mine = {
  kind: "exercise", id: "mine", role: "focus", pathId: "my-exercises", stepId: "mine", exerciseId: "ex-b", title: TITLE,
  bpm: 60, minutes: 3, variantSeed: null, why: { code: "chosenNew", values: {} }, context: { code: "chosenToday", values: {} },
};

function run(over: Record<string, unknown> = {}, now = () => NOW): SessionRun {
  return {
    plan: { mood: "steady", steps: [lead, mine], daysAway: null },
    minutes: 15,
    setMinutes: vi.fn(),
    paths,
    myPaths: paths,
    progress: { states: [], takes: [], ceilings: [] },
    chosenToday: [
      { key: "key-a", path: paths[0], exercise: { id: "ex-a" } },
      { key: "key-b", path: paths[0], exercise: { id: "ex-b" } },
    ],
    chosenUnbuilt: 0,
    actions: { startToday: vi.fn(), startTodayAt: vi.fn(), todayNow: now },
    ...over,
  } as unknown as SessionRun;
}

async function stored(keys: string[]) {
  const fake = await installSettings({ [CHOSEN_TODAY_KEY]: { day: dayKey(NOW), keys } });
  await loadChosenToday();
  return fake;
}

const keysNow = (at = NOW) => chosenKeysOn(chosenTodayStored(), at);

describe("Remove from today on the YOUR EXERCISE row", () => {
  it("is on the player's own row only, named with the title for a screen reader", async () => {
    await stored(["key-a", "key-b"]);
    render(<TodayView session={run()} onOpenTools={vi.fn()} onOpenPaths={vi.fn()} />);
    expect(screen.queryByTestId("today-mine-remove-0")).toBeNull();
    const remove = screen.getByTestId("today-mine-remove-1");
    expect(remove).toHaveTextContent("Remove from today");
    expect(remove).toHaveAccessibleName(`Remove ${TITLE} from today. It stays in My exercises.`);
    expect(remove).not.toBeDisabled();
  });

  it("takes the key off today, says so without the title, and Undo puts it back where it stood", async () => {
    await stored(["key-b", "key-a"]);
    const onStart = vi.fn();
    const session = run();
    (session.actions as { startTodayAt: unknown }).startTodayAt = onStart;
    render(<TodayView session={session} onOpenTools={vi.fn()} onOpenPaths={vi.fn()} />);
    await act(async () => {
      fireEvent.click(screen.getByTestId("today-mine-remove-1"));
    });
    // The press is its own: it does not start the Session at that row.
    expect(onStart).not.toHaveBeenCalled();
    expect(keysNow()).toEqual(["key-a"]);
    const receipt = screen.getByTestId("today-mine-removed");
    expect(receipt).toHaveTextContent("Taken off today. It stays in My exercises.");
    expect(receipt).not.toHaveTextContent(TITLE);
    await act(async () => {
      fireEvent.click(screen.getByTestId("today-mine-undo"));
    });
    expect(keysNow()).toEqual(["key-b", "key-a"]);
    expect(screen.queryByTestId("today-mine-removed")).toBeNull();
  });

  it("Undo after midnight puts nothing back", async () => {
    await stored(["key-b"]);
    let clock = NOW;
    render(<TodayView session={run({}, () => clock)} onOpenTools={vi.fn()} onOpenPaths={vi.fn()} />);
    await act(async () => {
      fireEvent.click(screen.getByTestId("today-mine-remove-1"));
    });
    expect(keysNow()).toEqual([]);
    clock = TOMORROW;
    await act(async () => {
      fireEvent.click(screen.getByTestId("today-mine-undo"));
    });
    expect(keysNow(NOW)).toEqual([]);
    expect(keysNow(TOMORROW)).toEqual([]);
  });

  it("waits while a run is going, and while the added exercises are still being built", async () => {
    await stored(["key-b"]);
    const { unmount } = render(
      <TodayView session={run({ run: { phase: "playing" } })} onOpenTools={vi.fn()} onOpenPaths={vi.fn()} />,
    );
    const held = screen.getByTestId("today-mine-remove-1");
    expect(held).toBeDisabled();
    fireEvent.click(held);
    expect(keysNow()).toEqual(["key-b"]);
    unmount();
    render(<TodayView session={run({ chosenPending: true })} onOpenTools={vi.fn()} onOpenPaths={vi.fn()} />);
    expect(screen.getByTestId("today-mine-remove-1")).toBeDisabled();
  });
  it("a key already gone from today gives no receipt and no Undo (final panel, tech #1)", async () => {
    // The row is stale: key-b was taken off by another write before the plan rebuilt.
    await stored(["key-a"]);
    render(<TodayView session={run()} onOpenTools={vi.fn()} onOpenPaths={vi.fn()} />);
    await act(async () => {
      fireEvent.click(screen.getByTestId("today-mine-remove-1"));
    });
    expect(keysNow()).toEqual(["key-a"]);
    expect(screen.queryByTestId("today-mine-removed")).toBeNull();
    expect(screen.queryByTestId("today-mine-undo")).toBeNull();
  });

  it("a run starting retires the receipt and its Undo (final panel, tech #3)", async () => {
    await stored(["key-b"]);
    const { rerender } = render(<TodayView session={run()} onOpenTools={vi.fn()} onOpenPaths={vi.fn()} />);
    await act(async () => {
      fireEvent.click(screen.getByTestId("today-mine-remove-1"));
    });
    expect(screen.getByTestId("today-mine-undo")).toBeInTheDocument();
    rerender(<TodayView session={run({ run: { phase: "playing" } })} onOpenTools={vi.fn()} onOpenPaths={vi.fn()} />);
    rerender(<TodayView session={run({ run: { phase: "idle" } })} onOpenTools={vi.fn()} onOpenPaths={vi.fn()} />);
    expect(screen.queryByTestId("today-mine-removed")).toBeNull();
    expect(screen.queryByTestId("today-mine-undo")).toBeNull();
  });
});
