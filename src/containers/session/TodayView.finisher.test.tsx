/**
 * fin1: "Remove from today" on today's finisher (the relay's answer 3). One
 * press clears the key at once; the receipt says so with Undo; Undo puts the
 * record back exactly; never while a Session is open; the jam is never named
 * as deleted.
 */
import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import "../../i18n";
import { installSettings } from "../../test/parity/store";
import { FINISHER_KEY, finisherStored, resetFinisherForTest, setFinisherToday } from "../../session/finisherToday";
import { dayKey } from "../../session/swap";
import { TodayView } from "./TodayView";
import type { SessionRun } from "./hooks/useSessionRun";
import {
  REMOVE_UNDO_MS,
  finisherRemovalNow,
  finisherRemovalSettling,
  pressRemoveFinisher,
  pressRemoveUndo,
  removalShown,
  resetFinisherRemovalForTests,
} from "./finisherRemove";
import { load } from "@tauri-apps/plugin-store";
import { UNDO_MS } from "../coach/askTools";

const NOW = new Date(2026, 10, 21, 15, 0).getTime();
const TODAY = dayKey(NOW);
const BLUES = { jamId: "j1", title: "Slow blues" };

const warm = {
  kind: "metronome", id: "warm", title: "A melody up one string", bpm: 70, subdivision: 1, minutes: 2,
  why: { code: "warmUp", values: { bpm: 70 } },
};
const finisherStep = { kind: "jam", id: "finisher", title: BLUES.title, jamId: BLUES.jamId, minutes: 5, why: { code: "finisherJam", values: { jam: BLUES.title } } };
const bandStep = { kind: "jam", id: "jam", title: "", key: "A minor", minutes: 5, why: { code: "jam", values: {} } };

function session(over: Record<string, unknown> = {}): SessionRun {
  return {
    plan: { mood: "first", daysAway: null, minutes: 20, steps: [warm, finisherStep] },
    minutes: 20,
    setMinutes: vi.fn(),
    paths: [],
    myPaths: [{ id: "p", title: "P" }],
    progress: { states: [], takes: [], ceilings: [] },
    finisherToday: BLUES,
    actions: { startToday: vi.fn(), startTodayAt: vi.fn(), todayNow: () => NOW },
    ...over,
  } as unknown as SessionRun;
}

const view = (s: SessionRun) => <TodayView session={s} onOpenTools={vi.fn()} onOpenPaths={vi.fn()} />;

afterEach(() => {
  cleanup();
  resetFinisherRemovalForTests();
  resetFinisherForTest();
  vi.useRealTimers();
});

describe("Today's finisher row: Remove from today (fin1)", () => {
  it("the same ten seconds as the finisher's own receipt", () => {
    expect(REMOVE_UNDO_MS).toBe(UNDO_MS);
  });

  it("is on the finisher's row only, as its own button, and pressing it does not start the Session", async () => {
    const fake = await installSettings({ [FINISHER_KEY]: { ...BLUES, day: TODAY } });
    const s = session();
    render(view(s));
    expect(screen.queryByTestId("today-finisher-remove-0")).toBeNull();
    const remove = screen.getByTestId("today-finisher-remove-1");
    expect(remove.textContent).toBe("Remove from today");
    expect(remove.getAttribute("aria-label")).toBe("Remove Slow blues from today's Session. The jam itself is kept.");
    expect(remove.closest("button.session-plan-item")).toBeNull();
    // Nothing written before the press.
    expect(fake.writes).toEqual([]);
    await act(async () => {
      fireEvent.click(remove, { detail: 1 });
      await Promise.resolve();
    });
    await vi.waitFor(() => expect(screen.getByTestId("today-finisher-removed")).toBeTruthy());
    expect(s.actions.startTodayAt).not.toHaveBeenCalled();
    expect(fake.writes).toEqual([[FINISHER_KEY, null]]);
    const receipt = screen.getByTestId("today-finisher-removed");
    expect(receipt.textContent).toContain("Removed Slow blues from today's Session. The jam itself is kept.");
    expect(receipt.textContent?.toLowerCase()).not.toMatch(/delet/);

    // Undo: the record back exactly, and the receipt says so.
    await act(async () => {
      fireEvent.click(screen.getByTestId("today-finisher-remove-undo"), { detail: 1 });
      await Promise.resolve();
    });
    await vi.waitFor(() => expect(fake.writes).toHaveLength(2));
    expect(fake.writes[1]).toEqual([FINISHER_KEY, { ...BLUES, day: TODAY }]);
    expect(finisherStored()).toEqual({ ...BLUES, day: TODAY });
    await vi.waitFor(() => expect(screen.getByTestId("today-finisher-removed").textContent).toContain("Today's finisher is back as it was."));
    expect(screen.queryByTestId("today-finisher-remove-undo")).toBeNull();
  });

  it("never while a Session is open: no button, and no receipt's Undo", async () => {
    await installSettings({ [FINISHER_KEY]: { ...BLUES, day: TODAY } });
    render(view(session({ run: { phase: "running" } })));
    expect(screen.queryByTestId("today-finisher-remove-1")).toBeNull();
    cleanup();
    // A receipt already live: hidden while the Session is open.
    await pressRemoveFinisher(BLUES, NOW, () => NOW);
    render(view(session({ run: { phase: "running" }, plan: { mood: "first", daysAway: null, minutes: 20, steps: [warm, bandStep] } })));
    expect(screen.queryByTestId("today-finisher-removed")).toBeNull();
  });

  it("the planner's own band row has no Remove", async () => {
    await installSettings({});
    render(view(session({ finisherToday: null, plan: { mood: "first", daysAway: null, minutes: 20, steps: [warm, bandStep] } })));
    expect(screen.queryByTestId("today-finisher-remove-1")).toBeNull();
    expect(screen.queryByTestId("today-finisher-remove-note")).toBeNull();
  });

  it("stored but with no place in the plan: Remove is beside the line that says so", async () => {
    const fake = await installSettings({ [FINISHER_KEY]: { ...BLUES, day: TODAY } });
    render(
      view(
        session({
          minutes: 15,
          plan: { mood: "first", daysAway: null, minutes: 15, steps: [warm, bandStep], finisherLeftOut: { jam: BLUES.title, why: "minutes" } },
        }),
      ),
    );
    const note = screen.getByTestId("today-finisher-left-out");
    const remove = screen.getByTestId("today-finisher-remove-note");
    expect(note.contains(remove)).toBe(true);
    await act(async () => {
      fireEvent.click(remove, { detail: 1 });
      await Promise.resolve();
    });
    await vi.waitFor(() => expect(fake.writes).toEqual([[FINISHER_KEY, null]]));
  });

  it("an unreadable key: nothing written, and the press says so", async () => {
    const fake = await installSettings({ [FINISHER_KEY]: { something: "else" } });
    await pressRemoveFinisher(BLUES, NOW, () => NOW);
    expect(fake.writes).toEqual([]);
    const shown = removalShown(finisherRemovalNow(), NOW);
    expect(shown).toEqual({ kind: "said", said: { key: "coachTools.why.finisher.unreadable", values: {} } });
  });

  it("the receipt goes when its time is up, and when a later press changed the key", async () => {
    await installSettings({ [FINISHER_KEY]: { ...BLUES, day: TODAY } });
    await pressRemoveFinisher(BLUES, NOW, () => NOW);
    expect(removalShown(finisherRemovalNow(), NOW)).toEqual({ kind: "receipt", title: BLUES.title, undo: true });
    expect(removalShown(finisherRemovalNow(), NOW + REMOVE_UNDO_MS)).toBeNull();
    // Another jam made today's finisher on Jam: the receipt is about a finisher no longer today's.
    await setFinisherToday({ jamId: "j2", title: "Rock" }, "2", NOW);
    expect(removalShown(finisherRemovalNow(), NOW)).toBeNull();
  });
});

/** The store's write held until `release` (one round trip that has not come back yet). */
async function holdWrites(): Promise<() => void> {
  const store = (await load("settings.json")) as unknown as Record<string, (k: string, v: unknown) => Promise<void>>;
  const set = store.set;
  let release = () => {};
  const gate = new Promise<void>((r) => (release = r));
  store.set = async (k, v) => {
    await gate;
    return set(k, v);
  };
  return release;
}

describe("Remove from today: the review's fixes (fin1b)", () => {
  it("M1: while the press is with the store, Today's Start and the rows' Start are held", async () => {
    const fake = await installSettings({ [FINISHER_KEY]: { ...BLUES, day: TODAY } });
    const release = await holdWrites();
    render(view(session()));
    await act(async () => {
      fireEvent.click(screen.getByTestId("today-finisher-remove-1"), { detail: 1 });
      await Promise.resolve();
    });
    expect(finisherRemovalSettling()).toBe(true);
    expect((screen.getByTestId("today-start") as HTMLButtonElement).disabled).toBe(true);
    expect((screen.getByTestId("today-row-0") as HTMLButtonElement).disabled).toBe(true);
    await act(async () => {
      release();
      await Promise.resolve();
    });
    await vi.waitFor(() => expect(fake.writes).toEqual([[FINISHER_KEY, null]]));
    await vi.waitFor(() => expect(finisherRemovalSettling()).toBe(false));
    expect((screen.getByTestId("today-start") as HTMLButtonElement).disabled).toBe(false);
  });

  it("M1: a press while a Session is open or starting is refused at the press", async () => {
    const fake = await installSettings({ [FINISHER_KEY]: { ...BLUES, day: TODAY } });
    await pressRemoveFinisher(BLUES, NOW, () => NOW, () => true);
    expect(fake.writes).toEqual([]);
    expect(finisherRemovalNow()).toBeNull();
    expect(finisherStored()).toBeNull(); // never even read: nothing went to the store
  });

  it("L1: the receipt is the press's day's only, and goes when Today is left", async () => {
    await installSettings({ [FINISHER_KEY]: { ...BLUES, day: TODAY } });
    await pressRemoveFinisher(BLUES, NOW, () => NOW);
    const nextDay = new Date(2026, 10, 22, 0, 0, 1).getTime();
    expect(removalShown(finisherRemovalNow(), NOW)).not.toBeNull();
    expect(removalShown(finisherRemovalNow(), nextDay)).toBeNull();
    // Leaving Today: the record is dropped.
    render(view(session({ finisherToday: null, plan: { mood: "first", daysAway: null, minutes: 20, steps: [warm, bandStep] } })));
    cleanup();
    expect(finisherRemovalNow()).toBeNull();
  });

  it("L1: Today left while the press is with the store: the save goes on, no receipt waits for the return", async () => {
    const fake = await installSettings({ [FINISHER_KEY]: { ...BLUES, day: TODAY } });
    const release = await holdWrites();
    render(view(session()));
    const pressed = pressRemoveFinisher(BLUES, NOW, () => NOW);
    cleanup();
    expect(finisherRemovalSettling()).toBe(true);
    release();
    await pressed;
    expect(fake.writes).toEqual([[FINISHER_KEY, null]]);
    expect(finisherRemovalNow()).toBeNull();
  });

  it("L2: Undo on another day is refused: nothing written, the receipt goes, no 'back as it was'", async () => {
    const fake = await installSettings({ [FINISHER_KEY]: { ...BLUES, day: TODAY } });
    await pressRemoveFinisher(BLUES, NOW, () => NOW);
    const justAfterMidnight = new Date(2026, 10, 22, 0, 0, 1).getTime();
    await pressRemoveUndo(() => justAfterMidnight);
    expect(fake.writes).toEqual([[FINISHER_KEY, null]]);
    expect(finisherRemovalNow()).toBeNull();
  });

  it("L4: when the pressed button goes, focus is on the receipt's Undo", async () => {
    await installSettings({ [FINISHER_KEY]: { ...BLUES, day: TODAY } });
    render(view(session()));
    const remove = screen.getByTestId("today-finisher-remove-1");
    remove.focus();
    await act(async () => {
      fireEvent.click(remove, { detail: 1 });
      await Promise.resolve();
    });
    await vi.waitFor(() => expect(document.activeElement).toBe(screen.getByTestId("today-finisher-remove-undo")));
  });
});
