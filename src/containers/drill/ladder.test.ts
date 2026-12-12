import { describe, expect, it } from "vitest";
import { ladderTotal, rampLadder } from "./ladder";

const plan = { startBpm: 60, targetBpm: 80, increment: 10, decrement: 5, mode: "linear", cyclic: false };

// w3-polish2 item 5: the ladder the Drill draws, shared with Zen, and the gate on "of M".
describe("rampLadder", () => {
  it("climbs, descends, zigzags and round-trips as the engine does", () => {
    expect(rampLadder(plan)).toEqual([60, 70, 80]);
    expect(rampLadder({ ...plan, startBpm: 80, targetBpm: 60 })).toEqual([80, 70, 60]);
    expect(rampLadder({ ...plan, mode: "zigzag" })).toEqual([60, 70, 65, 75, 70, 80]);
    expect(rampLadder({ ...plan, cyclic: true })).toEqual([60, 70, 80, 70, 60]);
    expect(rampLadder({ ...plan, targetBpm: 60 })).toEqual([60]);
  });
});

describe("ladderTotal", () => {
  it("gives the total on a linear or zigzag run inside the ladder", () => {
    expect(ladderTotal(plan, 1, 3)).toBe(3);
    expect(ladderTotal({ ...plan, mode: "zigzag" }, 5, 6)).toBe(6);
  });

  it("gives none where the count passes the ladder", () => {
    expect(ladderTotal({ ...plan, cyclic: true }, 1, 5)).toBeNull();
    expect(ladderTotal({ ...plan, mode: "adaptive" }, 1, 3)).toBeNull();
    expect(ladderTotal(plan, 3, 3)).toBeNull();
  });
});
