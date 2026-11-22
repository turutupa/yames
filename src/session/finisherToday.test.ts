/**
 * Today's finisher (leg c5a1b): one key, for one local day, written only by a
 * press and its Undo, one write at a time, never written over when unreadable.
 */
import { afterEach, describe, expect, it } from "vitest";
import { installSettings } from "../test/parity/store";
import {
  clearFinisherToday,
  FINISHER_KEY,
  finisherInLibrary,
  finisherOn,
  finisherPressHolds,
  finisherState,
  finisherStored,
  loadFinisher,
  readFinisher,
  resetFinisherForTest,
  setFinisherToday,
  undoFinisherPress,
  useFinisherPressHolds,
} from "./finisherToday";
import { act, renderHook } from "@testing-library/react";
import { dayKey } from "./swap";

const NOW = new Date(2026, 10, 21, 15, 0).getTime();
const TOMORROW = new Date(2026, 10, 22, 0, 1).getTime();
const TODAY = dayKey(NOW);
const BLUES = { jamId: "j1", title: "Slow blues" };
const ROCK = { jamId: "j2", title: "Rock in E" };

afterEach(() => resetFinisherForTest());

describe("reading the key", () => {
  it("missing or null: no choice; another shape: unreadable", () => {
    expect(readFinisher(undefined)).toBeNull();
    expect(readFinisher(null)).toBeNull();
    for (const bad of [[], "x", 3, { jamId: "j1", title: "t" }, { jamId: "", title: "t", day: TODAY }, { jamId: "j1", title: "t", day: "today" }, { jamId: 3, title: "t", day: TODAY }]) {
      expect(readFinisher(bad), JSON.stringify(bad)).toBeUndefined();
    }
    expect(readFinisher({ jamId: "j1", title: "Slow blues", day: TODAY, extra: 1 })).toEqual({ ...BLUES, day: TODAY });
  });

  it("holds on its own day only, by the clock it is asked with", () => {
    const stored = { ...BLUES, day: TODAY };
    expect(finisherOn(stored, NOW)).toEqual(BLUES);
    expect(finisherOn(stored, TOMORROW)).toBeNull();
    expect(finisherOn(null, NOW)).toBeNull();
  });

  it("is no finisher once its jam is gone from the library; a rename shows the name now", () => {
    expect(finisherInLibrary(BLUES, [{ id: "j2", name: "x" }])).toBeNull();
    expect(finisherInLibrary(BLUES, [{ id: "j1", name: "Blues, slow" }])).toEqual({ jamId: "j1", title: "Blues, slow" });
    expect(finisherInLibrary(null, [{ id: "j1", name: "x" }])).toBeNull();
  });

  it("load writes nothing, yesterday's value reads as none", async () => {
    const fake = await installSettings({ [FINISHER_KEY]: { ...BLUES, day: "2026-11-20" } });
    await loadFinisher();
    expect(finisherOn(finisherStored(), NOW)).toBeNull();
    expect(fake.writes).toEqual([]);
  });
});

describe("the press and its Undo", () => {
  it("a press writes today's choice; its Undo puts back exactly the none there was", async () => {
    const fake = await installSettings({});
    expect(await setFinisherToday(BLUES, "1", NOW)).toBe("saved");
    expect(fake.writes).toEqual([[FINISHER_KEY, { ...BLUES, day: TODAY }]]);
    expect(await undoFinisherPress("1")).toBe("undone");
    expect(fake.writes.at(-1)).toEqual([FINISHER_KEY, null]);
    expect(finisherStored()).toBeNull();
    // Spent: a second press of the same Undo does nothing.
    expect(await undoFinisherPress("1")).toBe("gone");
    expect(fake.writes).toHaveLength(2);
  });

  it("Undo puts back the jam it replaced, and yesterday's value as it was", async () => {
    const fake = await installSettings({ [FINISHER_KEY]: { ...ROCK, day: "2026-11-20" } });
    expect(await setFinisherToday(BLUES, "1", NOW)).toBe("saved");
    expect(await undoFinisherPress("1")).toBe("undone");
    expect(fake.writes.at(-1)).toEqual([FINISHER_KEY, { ...ROCK, day: "2026-11-20" }]);
  });

  it("Undo leaves a later press alone", async () => {
    const fake = await installSettings({});
    await setFinisherToday(BLUES, "1", NOW);
    await setFinisherToday(ROCK, "2", NOW);
    expect(await undoFinisherPress("1")).toBe("gone");
    expect(fake.writes.at(-1)).toEqual([FINISHER_KEY, { ...ROCK, day: TODAY }]);
    // The later press's own Undo puts back the first.
    expect(await undoFinisherPress("2")).toBe("undone");
    expect(fake.writes.at(-1)).toEqual([FINISHER_KEY, { ...BLUES, day: TODAY }]);
  });

  it("whether a press can still be undone: yes until a later press changes the key, kept current for Ask (c5a1bb L3, pol3b)", async () => {
    await installSettings({});
    const ask = renderHook(() => useFinisherPressHolds("1"));
    const other = renderHook(() => useFinisherPressHolds(null));
    // Not written yet: nothing says no.
    expect(finisherPressHolds("1")).toBe(true);
    await act(async () => {
      await setFinisherToday(BLUES, "1", NOW);
    });
    expect(ask.result.current).toBe(true);
    // A later press (the Jam row's): Ask's Undo goes, instead of staying to say it cannot.
    await act(async () => {
      await setFinisherToday(ROCK, "2", NOW);
    });
    expect(finisherPressHolds("1")).toBe(false);
    expect(ask.result.current).toBe(false);
    expect(finisherPressHolds("2")).toBe(true);
    expect(other.result.current).toBe(true);
    ask.unmount();
    other.unmount();
  });

  // pol3b2 F4: B's Undo puts A's value back; A's Undo, once hidden, does not come back.
  it("a hidden Undo stays hidden when a later press's Undo puts its value back", async () => {
    const fake = await installSettings({});
    const ask = renderHook(() => useFinisherPressHolds("1"));
    await act(async () => {
      await setFinisherToday(BLUES, "1", NOW);
    });
    expect(ask.result.current).toBe(true);
    await act(async () => {
      await setFinisherToday(ROCK, "2", NOW);
    });
    expect(ask.result.current).toBe(false);
    await act(async () => {
      expect(await undoFinisherPress("2")).toBe("undone");
    });
    expect(finisherStored()).toEqual({ ...BLUES, day: TODAY });
    expect(ask.result.current).toBe(false);
    expect(finisherPressHolds("1")).toBe(false);
    expect(await undoFinisherPress("1")).toBe("gone");
    expect(fake.writes.at(-1)).toEqual([FINISHER_KEY, { ...BLUES, day: TODAY }]);
    ask.unmount();
  });

  it("the same jam again is unchanged: nothing written, nothing to undo", async () => {
    const fake = await installSettings({ [FINISHER_KEY]: { ...BLUES, day: TODAY } });
    expect(await setFinisherToday(BLUES, "1", NOW)).toBe("unchanged");
    expect(fake.writes).toEqual([]);
    expect(await undoFinisherPress("1")).toBe("gone");
  });

  it("the day is the clock the press is given (the plan's, across midnight)", async () => {
    const fake = await installSettings({});
    await setFinisherToday(BLUES, "1", TOMORROW);
    expect(fake.writes).toEqual([[FINISHER_KEY, { ...BLUES, day: dayKey(TOMORROW) }]]);
  });

  it("an unreadable value is never written over", async () => {
    const fake = await installSettings({ [FINISHER_KEY]: { something: "else" } });
    expect(await setFinisherToday(BLUES, "1", NOW)).toBe("unreadable");
    expect(finisherState()).toBe("unreadable");
    expect(fake.writes).toEqual([]);
  });

  it("the load race: a press before the first read waits for it, and its Undo puts back what the read found", async () => {
    const fake = await installSettings({ [FINISHER_KEY]: { ...ROCK, day: TODAY } });
    // No load yet: the press itself reads first.
    const pressed = setFinisherToday(BLUES, "1", NOW);
    expect(await pressed).toBe("saved");
    expect(await undoFinisherPress("1")).toBe("undone");
    expect(fake.writes.at(-1)).toEqual([FINISHER_KEY, { ...ROCK, day: TODAY }]);
  });
});

describe("Today's \"Remove from today\" and its Undo (fin1)", () => {
  it("clears today's finisher; its Undo puts the record back exactly", async () => {
    const fake = await installSettings({ [FINISHER_KEY]: { ...BLUES, day: TODAY } });
    expect(await clearFinisherToday(BLUES.jamId, "r1", NOW)).toBe("saved");
    expect(fake.writes).toEqual([[FINISHER_KEY, null]]);
    expect(finisherStored()).toBeNull();
    expect(finisherPressHolds("r1")).toBe(true);
    expect(await undoFinisherPress("r1")).toBe("undone");
    expect(fake.writes.at(-1)).toEqual([FINISHER_KEY, { ...BLUES, day: TODAY }]);
    expect(finisherOn(finisherStored(), NOW)).toEqual(BLUES);
    // Spent.
    expect(await undoFinisherPress("r1")).toBe("gone");
    expect(fake.writes).toHaveLength(2);
  });

  it("writes nothing when the key does not hold that jam for that day", async () => {
    const fake = await installSettings({ [FINISHER_KEY]: { ...BLUES, day: TODAY } });
    expect(await clearFinisherToday(ROCK.jamId, "r1", NOW)).toBe("unchanged");
    expect(await clearFinisherToday(BLUES.jamId, "r2", TOMORROW)).toBe("unchanged");
    expect(await undoFinisherPress("r1")).toBe("gone");
    expect(fake.writes).toEqual([]);
    resetFinisherForTest();
    const empty = await installSettings({});
    expect(await clearFinisherToday(BLUES.jamId, "r3", NOW)).toBe("unchanged");
    expect(empty.writes).toEqual([]);
  });

  it("never writes over an unreadable value", async () => {
    const fake = await installSettings({ [FINISHER_KEY]: { something: "else" } });
    expect(await clearFinisherToday(BLUES.jamId, "r1", NOW)).toBe("unreadable");
    expect(fake.writes).toEqual([]);
  });

  it("the load race: a press before the first read waits for it", async () => {
    const fake = await installSettings({ [FINISHER_KEY]: { ...BLUES, day: TODAY } });
    expect(finisherState()).toBe("loading");
    expect(await clearFinisherToday(BLUES.jamId, "r1", NOW)).toBe("saved");
    expect(fake.writes).toEqual([[FINISHER_KEY, null]]);
  });

  it("a later press retires its Undo, even one that leaves the key empty again", async () => {
    const fake = await installSettings({ [FINISHER_KEY]: { ...BLUES, day: TODAY } });
    await clearFinisherToday(BLUES.jamId, "r1", NOW);
    // Another jam made the finisher, then that press undone: the key reads null again.
    await setFinisherToday(ROCK, "2", NOW);
    expect(finisherPressHolds("r1")).toBe(false);
    expect(await undoFinisherPress("2")).toBe("undone");
    expect(finisherStored()).toBeNull();
    expect(finisherPressHolds("r1")).toBe(false);
    expect(await undoFinisherPress("r1")).toBe("gone");
    expect(fake.writes.at(-1)).toEqual([FINISHER_KEY, null]);
  });

  it("retires the Undo of the press that made the finisher (Ask's and Jam's)", async () => {
    await installSettings({});
    await setFinisherToday(BLUES, "1", NOW);
    expect(finisherPressHolds("1")).toBe(true);
    await clearFinisherToday(BLUES.jamId, "r1", NOW);
    expect(finisherPressHolds("1")).toBe(false);
    expect(await undoFinisherPress("1")).toBe("gone");
    expect(finisherStored()).toBeNull();
  });
});
