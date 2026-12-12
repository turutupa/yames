/**
 * Progress's top row (w3-sizes I.3, user review F18): the first tile is the
 * time in Sessions, with the minutes in Takes under it as the part of it they
 * are; from two hours the number reads in hours and the label shortens.
 */
import { describe, expect, it, vi } from "vitest";
import { act, render, screen } from "@testing-library/react";

vi.mock("../../ipc", async (importOriginal) => ({
  ...(await importOriginal<typeof import("../../ipc")>()),
  storeLoad: vi.fn(async () => undefined),
  storeSave: vi.fn(async () => {}),
  listCleanTempoSpans: vi.fn(async () => []),
  listToolRuns: vi.fn(async () => []),
}));

import "../../i18n";
import type { PathTakeRow } from "../../ipc";
import { ALT, DAY, NOW, progress, take } from "../../session/testKit";
import type { SessionRun } from "./hooks/useSessionRun";
import { ProgressView } from "./ProgressView";

const [A] = ALT.steps.flatMap((s) => s.exercises);
const MIN = 60_000;
const S = NOW - 2 * DAY;
/** A Take of 60 bars at 60 BPM in four: four minutes, plus a one-bar count-in in the span. */
const long = (at: number): PathTakeRow => take(A.id, { bpm: 60, bars: 60, startedAt: S + at, facts: { session: S } });

async function show(takes: PathTakeRow[]) {
  const session = { progress: progress({ takes }), paths: [ALT], grading: "on", plan: { steps: [] } } as unknown as SessionRun;
  render(<ProgressView session={session} />);
  await act(async () => {});
}

describe("the first tile", () => {
  it("leads with the time in Sessions, the minutes in Takes under it", async () => {
    // Lead-in 8 min, Takes at 8 and 20 min: 8 + 12 + 4:16 = 24 min in the Session, 8 min in Takes.
    await show([long(8 * MIN), long(20 * MIN)]);
    const tile = screen.getByTestId("progress-minutes");
    expect(tile.querySelector(".session-num")!.textContent).toBe("24");
    expect(tile.querySelector(".session-stat-label")!.textContent).toBe("Minutes in Sessions");
    expect(screen.getByTestId("progress-take-minutes").textContent).toBe("8 min of it in Takes");
  });

  it("reads hours from 120 minutes, and the label says In Sessions", async () => {
    // Lead-in 5 min, thirteen Takes ten minutes apart: 5 + 120 + 4:16 = 129 min; 52 min in Takes.
    await show(Array.from({ length: 13 }, (_, i) => long((5 + 10 * i) * MIN)));
    const tile = screen.getByTestId("progress-minutes");
    expect(tile.querySelector(".session-num")!.textContent).toBe("2h 9min");
    expect([...tile.querySelectorAll(".session-num-unit")].map((u) => u.textContent)).toEqual(["h", "min"]);
    expect(tile.querySelector(".session-stat-label")!.textContent).toBe("In Sessions");
    expect(screen.getByTestId("progress-take-minutes").textContent).toBe("52 min of it in Takes");
  });

  it("says <1 for a Take of seconds", async () => {
    await show([take(A.id, { bpm: 120, bars: 4, startedAt: S + 2 * MIN, facts: { session: S } })]);
    expect(screen.getByTestId("progress-take-minutes").textContent).toBe("<1 min of it in Takes");
    expect(screen.getByTestId("progress-minutes").querySelector(".session-num")!.textContent).toBe("2");
  });
});
