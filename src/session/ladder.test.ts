/**
 * The ladder and the learning tempos under it (w3-attempt, design §3): the
 * stepper moves a rung on the ladder and 5 BPM under it, down to 40; a pass
 * under the ladder climbs 10, never past the first rung.
 */
import { describe, expect, it } from "vitest";
import {
  LEARN_FLOOR,
  climbFrom,
  hasTempoAbove,
  hasTempoBelow,
  rungAbove,
  tempoAbove,
  tempoBelow,
} from "./ladder";
import { onLadder } from "./testKit";

const EIGHTY = onLadder([80, 90, 100, 110]);

describe("tempoBelow", () => {
  it("on the ladder, above its first rung: the rung below", () => {
    expect(tempoBelow(EIGHTY, 100)).toBe(90);
    expect(tempoBelow(EIGHTY, 90)).toBe(80);
    // Between two rungs: the rung under it.
    expect(tempoBelow(EIGHTY, 95)).toBe(90);
  });

  it("from the first rung: 5 under it, then 5 at a time, down to 40", () => {
    expect(tempoBelow(EIGHTY, 80)).toBe(75);
    expect(tempoBelow(EIGHTY, 75)).toBe(70);
    expect(tempoBelow(EIGHTY, 45)).toBe(40);
    expect(tempoBelow(EIGHTY, 40)).toBe(40);
    expect(hasTempoBelow(EIGHTY, LEARN_FLOOR)).toBe(false);
  });

  it("a first rung off the grid of fives: the multiple of 5 just under it", () => {
    const odd = onLadder([72, 84]);
    expect(tempoBelow(odd, 72)).toBe(70);
    expect(tempoBelow(odd, 42)).toBe(40);
    expect(tempoBelow(odd, 41)).toBe(40);
  });

  it("a first rung at or under the floor: nothing below", () => {
    const low = onLadder([40, 50]);
    expect(tempoBelow(low, 40)).toBe(40);
    expect(hasTempoBelow(low, 40)).toBe(false);
    expect(tempoBelow(onLadder([35, 50]), 35)).toBe(35);
  });

  it("no graded rung: nothing moves", () => {
    const none = onLadder([]);
    expect(tempoBelow(none, 80)).toBe(80);
    expect(tempoAbove(none, 80)).toBe(80);
  });
});

describe("tempoAbove", () => {
  it("under the first rung: 5 up, capped at the first rung", () => {
    expect(tempoAbove(EIGHTY, 40)).toBe(45);
    expect(tempoAbove(EIGHTY, 75)).toBe(80);
    expect(tempoAbove(onLadder([72, 84]), 70)).toBe(72);
    expect(tempoAbove(onLadder([72, 84]), 68)).toBe(70);
  });

  it("on the ladder: the rung above, and nothing past the top", () => {
    expect(tempoAbove(EIGHTY, 80)).toBe(90);
    expect(tempoAbove(EIGHTY, 110)).toBe(110);
    expect(hasTempoAbove(EIGHTY, 110)).toBe(false);
    expect(hasTempoAbove(EIGHTY, 40)).toBe(true);
  });

  it("down and back up lands on the same tempos", () => {
    let bpm = 90;
    const down: number[] = [];
    while (hasTempoBelow(EIGHTY, bpm)) down.push((bpm = tempoBelow(EIGHTY, bpm)));
    expect(down).toEqual([80, 75, 70, 65, 60, 55, 50, 45, 40]);
    const up: number[] = [];
    while (bpm < 90) up.push((bpm = tempoAbove(EIGHTY, bpm)));
    expect(up).toEqual([45, 50, 55, 60, 65, 70, 75, 80, 90]);
  });
});

describe("climbFrom", () => {
  it("under the ladder: 10 up, never past the first rung, whatever the steps", () => {
    expect(climbFrom(EIGHTY, 60)).toBe(70);
    expect(climbFrom(EIGHTY, 60, 2)).toBe(70);
    expect(climbFrom(EIGHTY, 75)).toBe(80);
    expect(climbFrom(EIGHTY, 75, 2)).toBe(80);
    // `rungAbove` alone would jump to a rung 20-30 BPM away.
    expect(rungAbove(EIGHTY, 60, 2)).toBe(90);
  });

  it("on the ladder: exactly rungAbove", () => {
    for (const bpm of [80, 85, 90, 100, 110]) {
      for (const steps of [1, 2]) expect(climbFrom(EIGHTY, bpm, steps)).toBe(rungAbove(EIGHTY, bpm, steps));
    }
  });
});
