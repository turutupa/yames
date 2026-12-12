import { describe, expect, it } from "vitest";
import { ALT } from "../../../session/testKit";
import { buildTake } from "../../../session/take";
import type { NeckNote } from "../../../stage3d/api";
import {
  laneBands,
  runwayChip,
  BARS_AHEAD,
  BARS_BEHIND,
  MIN_NOTE_PX,
  dotOffset,
  ghostNeck,
  isPracticeView,
  laneScale,
  nextOnsetIndex,
  nextPracticeView,
  DEFAULT_PRACTICE_VIEW,
  shownPracticeView,
  takeHasRunway,
  runwayModel,
  stripOffset,
  chordOfOnset,
  chordNamePlace,
} from "./runwayModel";

const exercise = ALT.steps[0].exercises[0];
const take = buildTake(ALT, exercise, 80, null);

describe("runwayModel", () => {
  const model = runwayModel(take);

  it("puts every scheduled note on its string, at its onset's tick", () => {
    const scheduled = take.schedule.onsets.reduce((n, o) => n + o.noteIds.length, 0);
    expect(model.notes.length).toBe(scheduled);
    const byId = new Map(take.score.notes.map((n) => [n.id, n]));
    for (const note of model.notes) {
      const src = byId.get(note.noteId)!;
      expect(note.string).toBe(src.string);
      expect(note.fret).toBe(src.fret);
      expect(note.tick).toBe(src.tick);
    }
  });

  it("knows the bars, the count-in and the end", () => {
    expect(model.barTicks.length).toBe(take.bars + 1);
    expect(model.barTicks[0]).toBe(0);
    expect(model.countInTicks).toBe(-model.barLength);
    expect(model.endTick).toBe(model.barTicks[model.barTicks.length - 1]);
    expect(model.onsets.map((o) => o.tick)).toEqual([...model.onsets.map((o) => o.tick)].sort((a, b) => a - b));
  });

  it("scales the lane to three bars, the hit line a bar in", () => {
    const s = laneScale(model, 900);
    expect(s.hitX).toBeCloseTo(900 * (BARS_BEHIND / (BARS_AHEAD + BARS_BEHIND)));
    expect(s.ppt * model.barLength * (BARS_AHEAD + BARS_BEHIND)).toBeCloseTo(900);
    // A note due now sits on the hit line; one a bar later, a bar to the right.
    expect(stripOffset(model.barLength, s) + model.barLength * s.ppt).toBeCloseTo(s.hitX);
    expect(stripOffset(0, s)).toBeCloseTo(s.hitX);
    expect(laneScale(model, 0).ppt).toBe(0);
  });

  it("zooms in rather than let two notes touch", () => {
    expect(model.minGap).toBeGreaterThan(0);
    const narrow = laneScale(model, 300);
    expect(narrow.ppt * model.minGap).toBeGreaterThanOrEqual(MIN_NOTE_PX - 1e-9);
    expect(narrow.hitX).toBeCloseTo(100);
    // Wide enough, and it is three bars again.
    const wide = laneScale({ barLength: model.barLength, minGap: model.barLength }, 900);
    expect(wide.ppt * model.barLength * 3).toBeCloseTo(900);
  });
});

describe("nextOnsetIndex", () => {
  const onsets = [0, 480, 960, 1440].map((tick, id) => ({ id, tick, places: [] }));
  it("is the first onset still to come", () => {
    expect(nextOnsetIndex(onsets, -960)).toBe(0);
    expect(nextOnsetIndex(onsets, 0)).toBe(1);
    expect(nextOnsetIndex(onsets, 479)).toBe(1);
    expect(nextOnsetIndex(onsets, 2000)).toBe(4);
  });
  it("holds a note as next for a moment after it is due", () => {
    expect(nextOnsetIndex(onsets, 100, 120)).toBe(0);
    expect(nextOnsetIndex(onsets, 130, 120)).toBe(1);
  });
});

describe("ghostNeck", () => {
  const shape: NeckNote[] = [
    { string: 3, fret: 5, kind: "aim", label: "C" },
    { string: 3, fret: 7, kind: "aim", label: "D" },
    { string: 2, fret: 5, kind: "aim", label: "E" },
  ];
  const onsets = [
    { id: 0, tick: 0, places: [{ string: 3, fret: 5 }] },
    { id: 1, tick: 480, places: [{ string: 3, fret: 7 }] },
    { id: 2, tick: 960, places: [{ string: 3, fret: 5 }] },
  ];
  it("marks the next note amber, the one after a ghost, the rest quiet", () => {
    expect(ghostNeck(shape, onsets, 0).map((n) => n.kind)).toEqual(["aim", "box", "dim"]);
    expect(ghostNeck(shape, onsets, 1).map((n) => n.kind)).toEqual(["box", "aim", "dim"]);
    expect(ghostNeck(shape, onsets, 3).map((n) => n.kind)).toEqual(["dim", "dim", "dim"]);
  });
  it("colours the note just judged, below what is next", () => {
    const judged = { places: [{ string: 3, fret: 5 }], kind: "tone" as const };
    expect(ghostNeck(shape, onsets, 1, judged).map((n) => n.kind)).toEqual(["tone", "aim", "dim"]);
    // The next note is the next note, whatever was judged there before.
    expect(ghostNeck(shape, onsets, 0, judged).map((n) => n.kind)).toEqual(["aim", "box", "dim"]);
    expect(ghostNeck(shape, onsets, 1, { places: [{ string: 2, fret: 5 }], kind: "clash" }).map((n) => n.kind)).toEqual(["box", "aim", "clash"]);
  });
  it("keeps the labels and places", () => {
    expect(ghostNeck(shape, onsets, 0).map((n) => n.label)).toEqual(["C", "D", "E"]);
  });
});

describe("dotOffset and the setting", () => {
  it("moves the dot left for early, right for late, clamped", () => {
    expect(dotOffset(null)).toBe(0);
    expect(dotOffset(0)).toBe(0);
    expect(dotOffset(-25)).toBe(-8);
    expect(dotOffset(25)).toBe(8);
    expect(dotOffset(500)).toBe(16);
    expect(dotOffset(Number.NaN)).toBe(0);
  });
  it("accepts the three views, and nothing else", () => {
    expect(isPracticeView("neck")).toBe(true);
    expect(isPracticeView("runway")).toBe(true);
    expect(isPracticeView("tab")).toBe(true);
    // A stored value this build does not know falls back to the default.
    expect(isPracticeView("highway")).toBe(false);
    expect(isPracticeView(undefined)).toBe(false);
  });

  it("V goes round the three views", () => {
    expect(nextPracticeView("neck")).toBe("runway");
    expect(nextPracticeView("runway")).toBe("tab");
    expect(nextPracticeView("tab")).toBe("neck");
  });

  it("the Runway is the desktop's default (w3-neck; the tests run a desktop build)", () => {
    expect(DEFAULT_PRACTICE_VIEW).toBe("runway");
  });

  it("a Take with no runway (theory) shows the neck for a stored Runway, and V skips it", () => {
    const paths = [
      { id: "scales-and-modes", kind: "theory" as const },
      { id: "alternate-picking", kind: "mechanics" as const },
    ];
    expect(takeHasRunway(paths, "scales-and-modes")).toBe(false);
    expect(takeHasRunway(paths, "alternate-picking")).toBe(true);
    expect(shownPracticeView("runway", false)).toBe("neck");
    expect(shownPracticeView("runway", true)).toBe("runway");
    expect(shownPracticeView("tab", false)).toBe("tab");
    // Shown the neck for a stored runway: V goes on to the tab, never to a runway that is not there.
    expect(nextPracticeView("runway", false)).toBe("tab");
    expect(nextPracticeView("neck", false)).toBe("tab");
    expect(nextPracticeView("tab", false)).toBe("neck");
  });
});

describe("lane bands (acceptance 2, P1-8)", () => {
  it("gives one or two played strings the room, keeps the other four as dimmed context", () => {
    const one = laneBands([5]);
    expect(one).toHaveLength(6);
    const a = one.find((b) => b.string === 5)!;
    const quiet = one.filter((b) => !b.used);
    expect(quiet).toHaveLength(5);
    // A played lane 2.8 chips tall, a quiet one 1.2 (w3-neck mocks, item 20), the block centred.
    expect(a.height / quiet[0].height).toBeCloseTo(2.8 / 1.2, 6);
    const total = one.reduce((t, b) => t + b.height, 0);
    expect(total).toBeLessThanOrEqual(1);
    expect(one[0].top).toBeCloseTo((1 - total) / 2, 6);
    // In order, high e on top, no gaps.
    one.forEach((b, i) => i > 0 && expect(b.top).toBeCloseTo(one[i - 1].top + one[i - 1].height, 6));
    // With the chip known: its lanes in chips, shrunk only if they would not fit.
    const sized = laneBands([5], 0.08);
    expect(sized.find((b) => b.string === 5)!.height).toBeCloseTo(2.8 * 0.08, 6);
  });
  it("sizes the chip from the lanes, capped by the window (w3-neck mocks)", () => {
    // Six lanes, strums: half a lane under 0.8 chips of room; never above max(64, 3.4% of the width).
    expect(runwayChip(640, [1, 2, 3, 4, 5, 6], true, 1440)).toBe(50);
    expect(runwayChip(2000, [1, 2, 3, 4, 5, 6], true, 2560)).toBe(87);
    // One string: 2.8 + 5 × 1.2 + 0.6 chips tall.
    expect(runwayChip(580, [5], false, 1440)).toBe(62);
    expect(runwayChip(100, [5], false, 1440)).toBe(32);
  });
  it("is six even lanes when every string plays, under the pick marks' room", () => {
    const all = laneBands([1, 2, 3, 4, 5, 6]);
    expect(new Set(all.map((b) => b.height.toFixed(6))).size).toBe(1);
    expect(all.every((b) => b.used)).toBe(true);
    const padded = laneBands([1, 2, 3, 4, 5, 6], 0.1, 0.08);
    expect(padded[0].top).toBeCloseTo(0.08, 6);
    expect(padded[5].top + padded[5].height).toBeCloseTo(1, 6);
  });
});

describe("the Runway's chord names and pick marks (w3-neck mocks, items 19 and 27)", () => {
  it("names each chord on its first strum, and draws a single note's pick only where the Exercise wrote one", () => {
    const strum = (tick: number) => [1, 2, 3].map((s) => ({ string: s, fret: 0, midi: 60, tick, dur: 960, tech: [] }));
    const ex = {
      ...exercise,
      bars: 2,
      chords: ["Em", "Am"],
      notes: [...strum(0), ...strum(960), ...strum(3840), ...strum(4800)],
    };
    const take = buildTake(ALT, ex as typeof exercise, 80, null);
    const m = runwayModel(take, 1);
    const named = m.onsets.filter((o) => o.chord).map((o) => o.chord);
    expect(named.slice(0, 2)).toEqual(["Em", "Am"]);
    // No pick written on a single note: none drawn.
    const run = runwayModel(buildTake(ALT, { ...exercise, notes: exercise.notes.map((n) => ({ ...n, pick: undefined })) } as typeof exercise, 80, null), 1);
    expect(run.onsets.some((o) => o.pick)).toBe(false);
    const picked = runwayModel(buildTake(ALT, { ...exercise, notes: exercise.notes.map((n, i) => ({ ...n, pick: i % 2 ? "u" : "d" })) } as typeof exercise, 80, null), 1);
    expect(picked.onsets.some((o) => o.pick === "d")).toBe(true);
  });
});

describe("one strum definition, one chord name (w3-neck final panel T4, T5)", () => {
  const chord = (tick: number, pick?: "d" | "u") =>
    [1, 2, 3].map((s) => ({ string: s, fret: 0, midi: 60, tick, dur: 240, tech: [], ...(pick ? { pick } : {}) }));
  it("a chord off the strum grid, with no direction written, is still named, and never takes a pick mark", () => {
    // 100 ticks in: on no beat grid and no direction written, so no strum mark.
    // (A direction written on a chord makes it a strum mark, never a pick: strumDirections.)
    const ex = { ...exercise, bars: 1, chords: ["Em"], notes: [...chord(100)] };
    const m = runwayModel(buildTake(ALT, ex as typeof exercise, 80, null), 1);
    const first = m.onsets.find((o) => o.places.length >= 3)!;
    expect(first.strum).toBeUndefined();
    expect(first.pick).toBeUndefined();
    expect(first.chord).toBe("Em");
  });
  it("the Neck reads the same name the Runway shows, a one-bar Exercise included", () => {
    const ex = { ...exercise, bars: 1, chords: ["Em"], notes: [...chord(0), ...chord(960)] };
    const m = runwayModel(buildTake(ALT, ex as typeof exercise, 80, null), 1);
    const i = m.onsets.findIndex((o) => o.chord);
    expect(m.onsets[i].chord).toBe("Em");
    expect(chordOfOnset(m, ex.chords, ex.bars, i)).toBe("Em");
    expect(chordOfOnset(m, ex.chords, ex.bars, i + 1)).toBe("Em");
  });
});

describe("a chord's name on the Runway (w3-neck final panel D4)", () => {
  it("goes right of its mark where the gap holds it, above where it does not, else nowhere", () => {
    // Desktop: chips of 80 px, 1.14 chips apart at the least: "Am" fits right.
    expect(chordNamePlace({ gap: 160, chip: 80, mark: 37, chars: 2, above: 120 })).toBe("right");
    // Phone: 40 px apart, a 32 px chip: no room right; room above.
    expect(chordNamePlace({ gap: 40, chip: 32, mark: 15, chars: 2, above: 30 })).toBe("above");
    // No room above either: left out, never over the next mark.
    expect(chordNamePlace({ gap: 40, chip: 32, mark: 15, chars: 2, above: 8 })).toBeNull();
    expect(chordNamePlace({ gap: Infinity, chip: 32, mark: 15, chars: 4, above: 0 })).toBe("right");
  });
});

describe("repeated strums and silent lanes (w3-neck2 mocks, C3 and C2)", () => {
  // Em on four strings (1-4) for a bar, four strums; then Am on strings 1-3 for a bar, four strums.
  const shape = (tick: number, strings: number[], fret = 0) => strings.map((s) => ({ string: s, fret, midi: 60, tick, dur: 960, tech: [] }));
  const ex = {
    ...exercise,
    bars: 2,
    chords: ["Em", "Am"],
    notes: [0, 960, 1920, 2880].flatMap((t) => shape(t, [1, 2, 3, 4])).concat([3840, 4800, 5760, 6720].flatMap((t) => shape(t, [1, 2, 3], 1))),
  };
  const m = runwayModel(buildTake(ALT, ex as typeof exercise, 80, null), 1);
  const strums = m.onsets.filter((o) => o.places.length >= 3);
  it("a strum of the same shape in the same bar is a repeat; a bar's first strum and a new shape are not", () => {
    expect(strums.slice(0, 8).map((o) => !!o.repeat)).toEqual([false, true, true, true, false, true, true, true]);
    // The next pass of the pattern: its first strum (a new bar, the shape changed back) is whole.
    expect(strums[8]?.repeat).toBeUndefined();
  });
  it("a whole strum names the strings it leaves silent; a repeat none", () => {
    expect(strums[0].mutes).toBeUndefined();
    expect(strums[4].mutes).toEqual([4]);
    expect(strums[5].mutes).toBeUndefined();
  });
});
