/**
 * Today's finisher (leg c5a1b): one key, for one local day, written only by a
 * press and its Undo, one write at a time, never written over when unreadable.
 */
import { afterEach, describe, expect, it } from "vitest";
import { installSettings } from "../test/parity/store";
import {
  FINISHER_KEY,
  finisherInLibrary,
  finisherOn,
  finisherState,
  finisherStored,
  loadFinisher,
  readFinisher,
  resetFinisherForTest,
  setFinisherToday,
  undoFinisherPress,
} from "./finisherToday";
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
