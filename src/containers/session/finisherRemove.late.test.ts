/**
 * pol5 review 2, LOW 2 and LOW 3: what a trip that answers after the hold was
 * let go (`REMOVE_SETTLE_MAX_MS`) may still say. The store is a fake whose
 * answers the test releases by hand.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const store = vi.hoisted(() => ({
  pending: [] as Array<(v: string) => void>,
}));

vi.mock("../../session/finisherToday", () => ({
  clearFinisherToday: () => new Promise<string>((resolve) => store.pending.push(resolve)),
  undoFinisherPress: () => new Promise<string>((resolve) => store.pending.push(resolve)),
  finisherPressHolds: () => true,
}));

import {
  REMOVE_SETTLE_MAX_MS,
  finisherRemovalNow,
  forgetFinisherRemoval,
  pressRemoveFinisher,
  pressRemoveUndo,
  resetFinisherRemovalForTests,
} from "./finisherRemove";

const BLUES = { jamId: "j1", title: "Slow blues" };
const T0 = new Date(2026, 10, 22, 12, 0, 0).getTime();
let clock = T0;
const now = () => clock;

beforeEach(() => {
  store.pending = [];
  clock = T0;
  vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout"] });
});
afterEach(() => {
  resetFinisherRemovalForTests();
  vi.useRealTimers();
});

/** Past the bound: the hold is let go and nothing is shown. */
function letGo(): void {
  vi.advanceTimersByTime(REMOVE_SETTLE_MAX_MS);
  clock += REMOVE_SETTLE_MAX_MS;
  expect(finisherRemovalNow()).toBeNull();
}

describe("a late Remove: the two cases that keep its receipt back (LOW 2)", () => {
  it("Today left after the hold was let go: the late save shows nothing", async () => {
    const pressed = pressRemoveFinisher(BLUES, T0, now);
    letGo();
    forgetFinisherRemoval();
    store.pending[0]("saved");
    await pressed;
    expect(finisherRemovalNow()).toBeNull();
  });

  it("a new press after the hold was let go: the first trip's late save is not shown", async () => {
    const first = pressRemoveFinisher(BLUES, T0, now);
    letGo();
    const second = pressRemoveFinisher(BLUES, T0, now);
    expect(finisherRemovalNow()).toMatchObject({ state: "settling" });
    store.pending[0]("saved");
    await first;
    // Still the second press's hold, not a receipt from the first.
    expect(finisherRemovalNow()).toMatchObject({ state: "settling" });
    store.pending[1]("saved");
    await second;
    const shown = finisherRemovalNow();
    expect(shown).toMatchObject({ state: "live", jamId: BLUES.jamId });
    expect(shown?.state === "live" && shown.token.endsWith("-2")).toBe(true);
  });
});

describe("a late Undo (LOW 3): the row comes back with its line", () => {
  async function removed(): Promise<void> {
    const pressed = pressRemoveFinisher(BLUES, T0, now);
    store.pending[0]("saved");
    await pressed;
    expect(finisherRemovalNow()).toMatchObject({ state: "live" });
  }

  it("an Undo that lands after the hold was let go says it was undone", async () => {
    await removed();
    const undo = pressRemoveUndo(now);
    expect(finisherRemovalNow()).toMatchObject({ state: "settling" });
    letGo();
    store.pending[1]("undone");
    await undo;
    expect(finisherRemovalNow()).toMatchObject({ state: "said", said: { key: "coachTools.receipt.undoMakeFinisher" } });
  });

  it("nothing late is said for an Undo that came to nothing, or once Today was left", async () => {
    await removed();
    const refused = pressRemoveUndo(now);
    letGo();
    store.pending[1]("gone");
    await refused;
    expect(finisherRemovalNow()).toBeNull();

    resetFinisherRemovalForTests();
    store.pending = [];
    await removed();
    const left = pressRemoveUndo(now);
    letGo();
    forgetFinisherRemoval();
    store.pending[1]("undone");
    await left;
    expect(finisherRemovalNow()).toBeNull();
  });
});
