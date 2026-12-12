/**
 * Progress's top row (w3-sizes I.3, user review F18): the first tile is the
 * time in Sessions, with the minutes in Takes under it as the part of it they
 * are; from two hours the number reads in hours and the label shortens.
 *
 * w3-polish2 extra 13 (audit 13): Progress's week card and its tiles read
 * apart. The tiles are all-time numbers, and an "All time" kicker says so;
 * the week card's quiet sentence no longer repeats the Session count its
 * footer already gives.
 */
import { act, cleanup, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

vi.mock("../../ipc", async (importOriginal) => ({
  ...(await importOriginal<typeof import("../../ipc")>()),
  storeLoad: vi.fn(async () => undefined),
  storeSave: vi.fn(async () => {}),
  listCleanTempoSpans: vi.fn(async () => []),
  listToolRuns: vi.fn(async () => []),
}));
vi.mock("../coach/ToolRuns", () => ({ ToolRuns: () => null }));
vi.mock("../coach/CompanionCard", () => ({ CompanionCard: () => null }));

import i18n from "../../i18n";
import type { PathTakeRow } from "../../ipc";
import { ALT, DAY, NOW, passed, progress, take } from "../../session/testKit";
import type { SessionRun } from "./hooks/useSessionRun";
import { ProgressView } from "./ProgressView";

afterEach(cleanup);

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

const LANGS = ["en", "de", "es", "fr", "it", "ja", "ko", "nl", "pl", "pt-BR", "ru", "tr", "vi", "zh-CN", "zh-TW"];

describe("Progress's tiles say they are all time", () => {
  it("an All time kicker sits over the three tiles", () => {
    const ex = ALT.steps[0].exercises[0];
    const session = {
      paths: [ALT],
      progress: { states: [], takes: [passed(ex.id, 70)], ceilings: [] },
      grading: "ask",
    } as unknown as SessionRun;
    render(<ProgressView session={session} />);
    const kick = screen.getByTestId("progress-totals-kick");
    expect(kick).toHaveTextContent(/^All time$/);
    const tiles = screen.getByTestId("progress-totals");
    expect(kick.compareDocumentPosition(tiles) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
  });

  it("no kicker while nothing was played", () => {
    const session = { paths: [ALT], progress: { states: [], takes: [], ceilings: [] } } as unknown as SessionRun;
    render(<ProgressView session={session} />);
    expect(screen.queryByTestId("progress-totals-kick")).toBeNull();
  });
});

describe("the week card's held sentence", () => {
  it("says only that no clean tempo moved, in every language", () => {
    expect(i18n.t("companion.weekly.say.held", { sessions: 4, lng: "en" })).toBe("No clean tempo moved that week.");
    for (const lng of LANGS) {
      const said = i18n.t("companion.weekly.say.held", { sessions: 4, lng });
      expect(said, lng).not.toMatch(/4/);
      expect(said, lng).not.toMatch(/\{\{/);
    }
  });
});
