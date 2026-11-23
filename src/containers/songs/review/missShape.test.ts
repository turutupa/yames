/**
 * Finding 29 (e2fi): "The rest holds up" was said while bars 1–3 were mostly
 * ✕ in the same picture. `missShapeOf` reads the marks the review draws and
 * says which sentence is true; one test per case the reviewer walks.
 */
import { describe, expect, it } from "vitest";
import { missShapeOf } from "./missShape";
import { buildSchedule } from "../../../songs/schedule";
import type { OnsetResult, SongNote, SongScore } from "../../../songs/types";
import type { TimingBands } from "../../../ipc";

const note = (id: number): SongNote => ({
  id,
  tick: id * 960,
  durTicks: 960,
  string: 1,
  fret: 0,
  midi: 64,
  tieFromPrevious: false,
  ghost: false,
  dead: false,
  accent: false,
  techniques: [],
});

/** Eight bars of four quarter notes, like the picture's passage. */
function scoreOf(barCount: number): SongScore {
  return {
    schema: 1,
    id: "s1",
    title: "Practice piece",
    artist: "",
    source: { fileName: "p.alphatex", format: "alphatex", trackIndex: 0, trackName: "Guitar" },
    tuning: [64, 59, 55, 50, 45, 40],
    capo: 0,
    ticksPerQuarter: 960,
    tempoMap: [{ tick: 0, bpm: 96 }],
    meterMap: [{ bar: 0, numerator: 4, denominator: 4 }],
    bars: Array.from({ length: barCount }, (_, i) => ({ index: i, startTick: i * 3840, lengthTicks: 3840, printedBar: i })),
    notes: Array.from({ length: barCount * 4 }, (_, i) => note(i)),
    sections: [],
  };
}

const BANDS: TimingBands = { windowMs: 120, perfect: 20, good: 45 } as TimingBands;

type Mark = "hit" | "early" | "late" | "miss";

/** One pass; `marks[bar]` is four marks, one per note of the bar. */
function shape(marks: Mark[][], bars?: [number, number], bands: TimingBands | null = BANDS) {
  const score = scoreOf(marks.length);
  const range = { startBar: 0, endBar: marks.length - 1 };
  const schedule = buildSchedule(score, range);
  const flat = marks.flat();
  const results: OnsetResult[] = schedule.onsets.map((onset, i) => {
    const m = flat[i];
    if (m === "miss") return { id: onset.id, state: "miss", deviationMs: null, pass: 0 };
    const deviationMs = m === "early" ? -80 : m === "late" ? 80 : 5;
    return { id: onset.id, state: "hit", deviationMs, pass: 0 };
  });
  return missShapeOf({ score, range, schedule, results, bands, bars });
}

const good: Mark[] = ["hit", "hit", "hit", "hit"];
const gone: Mark[] = ["miss", "miss", "miss", "miss"];

describe("missShapeOf: what the bars around a stretch did", () => {
  it("every bar landed: the rest holds", () => {
    expect(shape([good, good, good, good, good, good, good, good], [3, 7])).toBe("restHolds");
  });

  it("the picture's attempt: bar 1 gone, bars 2–3 early and late, bars 4–8 gone — most of it went missing", () => {
    const bar2: Mark[] = ["miss", "late", "late", "hit"];
    const bar3: Mark[] = ["hit", "early", "early", "early"];
    expect(shape([gone, bar2, bar3, gone, gone, gone, gone, gone], [3, 7])).toBe("mostMissed");
  });

  it("one bad stretch and the rest good: the rest holds", () => {
    const nearly: Mark[] = ["hit", "hit", "late", "hit"];
    expect(shape([good, nearly, good, gone, gone, good, good, good], [3, 4])).toBe("restHolds");
  });

  it("nothing heard: most of it went missing", () => {
    expect(shape([gone, gone, gone, gone, gone, gone, gone, gone], [3, 7])).toBe("mostMissed");
  });

  it("nothing heard, and the stretch is the whole passage: nothing to say about a rest", () => {
    expect(shape([gone, gone, gone, gone], [0, 3])).toBe("mixed");
  });

  it("a one-bar passage: there is no rest", () => {
    expect(shape([gone], [0, 0])).toBe("mixed");
  });

  it("the rest is off the beat but mostly landed: claims neither", () => {
    const sloppy: Mark[] = ["early", "late", "late", "hit"];
    expect(shape([sloppy, sloppy, gone, gone], [2, 3])).toBe("mixed");
  });

  it("one bar of the rest half wrong is enough to stop 'holds up'", () => {
    const half: Mark[] = ["miss", "miss", "hit", "hit"];
    expect(shape([good, half, gone, good], [2, 2])).toBe("mixed");
  });

  it("on a loop, a bar all ✕ on one go is not holding up, however clean the other goes", () => {
    const score = scoreOf(4);
    const range = { startBar: 0, endBar: 3 };
    const schedule = buildSchedule(score, range);
    const results: OnsetResult[] = [];
    for (const pass of [0, 1, 2]) {
      schedule.onsets.forEach((onset, i) => {
        const bar = Math.floor(i / 4);
        // Bars 3–4 (the stretch) gone every go; bar 1 gone on the last go only.
        const miss = bar >= 2 || (bar === 0 && pass === 2);
        results.push(miss
          ? { id: onset.id, state: "miss", deviationMs: null, pass }
          : { id: onset.id, state: "hit", deviationMs: 5, pass });
      });
    }
    expect(missShapeOf({ score, range, schedule, results, bands: BANDS, bars: [2, 3] })).not.toBe("restHolds");
  });

  it("a finding with no stretch claims nothing about a rest", () => {
    expect(shape([good, good], undefined)).toBe("mixed");
  });

  it("without the scorer's bands only a miss is wrong", () => {
    const sloppy: Mark[] = ["early", "late", "late", "hit"];
    expect(shape([sloppy, sloppy, gone, gone], [2, 3], null)).toBe("restHolds");
  });
});
