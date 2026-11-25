import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import "../../../i18n";
import { buildPath } from "../../../paths/generate";
import { MINIMAL_SPEC } from "../../../paths/fixtures/minimal";
import type { Exercise, PathNote } from "../../../paths/format";
import type { PlanStep } from "../../../session/planner";
import { buildTake } from "../../../session/take";
import { buildSchedule } from "../../../songs/schedule";
import { WarmupOpeningNotes } from "./WarmupOpeningNotes";

const settings = vi.hoisted(() => ({ preference: null as "fixed-do" | null }));
vi.mock("../../../coach/warmupNoteNames", () => ({ useWarmupNoteNames: () => settings }));
beforeEach(() => { settings.preference = "fixed-do"; });
afterEach(cleanup);

const path = buildPath(MINIMAL_SPEC);
const exercise = path.levels![0].warmups[0];
const warmup: PlanStep = {
  kind: "metronome", id: "warmup", title: "Warm-up", bpm: 60, subdivision: 1,
  minutes: 2, why: { code: "warmUp", values: { bpm: 60 } },
};

function note(tick: number, fret: number, string = 5): PathNote {
  const open = string === 5 ? 45 : 59;
  return { tick, dur: 480, string, fret, midi: open + fret, tech: [] };
}

function written(notes: PathNote[], changes: Partial<Exercise> = {}) {
  return buildTake(path, { ...exercise, bars: 2, chords: undefined, notes, ...changes }, 60);
}

describe("the saved fixed-do preference on a warm-up", () => {
  it("names the actual first three pitched attacks after an opening rest", () => {
    const take = written([note(480, 3), note(960, 5), note(1440, 7), note(1920, 8)]);
    render(<WarmupOpeningNotes step={warmup} take={take} />);
    expect(screen.getByTestId("warmup-opening-notes")).toHaveTextContent("Opening notes · Do, Re, Mi");
  });

  it("names the transposed variant that the session will actually play", () => {
    render(<WarmupOpeningNotes step={warmup} take={buildTake(path, exercise, 60, 1)} />);
    expect(screen.getByTestId("warmup-opening-notes")).toHaveTextContent("Opening notes · Re, Mi, Fa");
  });

  it("uses the selected bars, groups chord tones together, and preserves written flats", () => {
    const take = written([note(0, 3), note(3840, 4), note(3840, 6, 2), note(4320, 0, 2), note(4800, 4)], {
      chords: ["C", "D♭"],
    });
    const range = { startBar: 1, endBar: 1 };
    render(<WarmupOpeningNotes step={warmup} take={{ ...take, range, schedule: buildSchedule(take.score, range) }} />);
    expect(screen.getByTestId("warmup-opening-notes")).toHaveTextContent("Opening notes · Re♭ + Fa, Si, Re♭");
  });

  it.each([
    ["C♯", "G♯", "Do♯"],
    ["D♭", "A♭", "Re♭"],
  ])("spells the same pitch according to the written harmony %s", (root, fifth, expected) => {
    const take = written([note(0, 4), note(480, 4)], {
      harmony: { kind: "arpeggio", chord: root + "5", spelled: [root, fifth], cover: false },
    });
    render(<WarmupOpeningNotes step={warmup} take={take} />);
    expect(screen.getByTestId("warmup-opening-notes")).toHaveTextContent(`Opening notes · ${expected}, ${expected}`);
  });

  it("uses the backing key when there is no written spelling", () => {
    const take = written([note(0, 4)], {
      harmony: undefined,
      backing: { kind: "jam", key: "D♭", chart: "Db", grooveId: "straight", feel: "straight" },
    });
    render(<WarmupOpeningNotes step={warmup} take={take} />);
    expect(screen.getByTestId("warmup-opening-notes")).toHaveTextContent("Opening notes · Re♭");
  });

  it("shows no cue for a player without the preference, a click-only step, or Your turn", () => {
    const take = buildTake(path, exercise, 60);
    settings.preference = null;
    const view = render(<WarmupOpeningNotes step={warmup} take={take} />);
    expect(screen.queryByTestId("warmup-opening-notes")).toBeNull();
    settings.preference = "fixed-do";
    view.rerender(<WarmupOpeningNotes step={warmup} take={{ ...take, schedule: { ...take.schedule, onsets: [] } }} />);
    expect(screen.queryByTestId("warmup-opening-notes")).toBeNull();
    view.rerender(<WarmupOpeningNotes step={{ ...warmup, id: "your-turn", why: { code: "yourTurn", values: {} } }} take={take} />);
    expect(screen.queryByTestId("warmup-opening-notes")).toBeNull();
  });
});
