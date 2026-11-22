/** The tools' coach under the stage: the line and the note (DESIGN 7, 3.1 "Tools"). */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import "../../i18n";
import { ToolCoach, toolCoachView } from "./ToolCoach";
import type { FeedMessage, SessionReport } from "../../types";
import { mockListen } from "../../test/mocks";
import { notifySettingsChange } from "../../ipc";
import type { HeardSummary } from "../../ipc";
import { publish, resetCoachBus } from "../../coach/bus";
import { createJam } from "../../jam/jams";
import { jamHarmony } from "../../jam/display";
import { jamHeardKey } from "../../jam/heard";

afterEach(cleanup);

const REPORT = {
  score: 78,
  grade: "B",
  hitsCount: 40,
  missCount: 4,
  perfectCount: 20,
  goodCount: 12,
  okCount: 8,
  totalBeats: 48,
  skippedBeats: 4,
  meanDeviationMs: -6,
  meanAbsDeviationMs: 9,
  stdDeviationMs: 11,
  tempoStabilityMs: 7,
  longestStreak: 16,
  deviations: [-10, -5, 3, 8, -2, 4, -7, 1],
  insights: [],
  comment: "",
  gridCorrelation: 0.9,
  hitCompleteness: 0.85,
  onsetEfficiency: 0.7,
} as unknown as SessionReport;

const T0 = Date.now() + 1000;

const tip = (id: string, at: number, extra: Partial<FeedMessage> = {}): FeedMessage => ({
  id,
  type: "coach-tip",
  timestamp: at,
  content: `tip ${id}`,
  ...extra,
});

const run = (at: number): FeedMessage[] => [
  { id: "r", type: "mini-report", timestamp: at, content: "Steady, a touch ahead on the downbeats.", report: REPORT, meta: { bpm: 120, timeSignature: 4 } },
  {
    id: "c",
    type: "chip-prompt",
    timestamp: at + 1,
    content: "",
    chips: [{ id: "best-run-today", label: "Best run today?", answer: "Your best today was 82." }],
  },
];

describe("what the line and the note show", () => {
  it("one line: the newest tip, never one still waiting for its voice", () => {
    const view = toolCoachView([tip("a", T0), tip("b", T0 + 5), tip("c", T0 + 9, { pending: true })], T0, true);
    expect(view.tip?.id).toBe("b");
    expect(view.note).toBeNull();
  });

  it("nothing from before this run: the last run's line steps aside when the click starts", () => {
    expect(toolCoachView([tip("old", T0)], T0 + 100, true).tip).toBeNull();
  });

  it("the note once the run has stopped, with its question chips; none while playing", () => {
    const messages = [tip("a", T0), ...run(T0 + 50)];
    expect(toolCoachView(messages, T0, true).note).toBeNull();
    const stopped = toolCoachView(messages, T0, false);
    expect(stopped.note?.id).toBe("r");
    expect(stopped.chips.map((c) => c.id)).toEqual(["best-run-today"]);
  });

  it("the summary when Listen goes off is the last note", () => {
    const end: FeedMessage = { id: "e", type: "session-end", timestamp: T0 + 200, content: "Good work.", report: REPORT };
    const view = toolCoachView([...run(T0 + 50), end], T0, false);
    expect(view.note?.id).toBe("e");
    expect(view.chips).toEqual([]);
  });

  it("a late mini-report of the last run is never the note of a short run after it (pol2 item 5)", () => {
    // Run A stopped at T0 - 500; run B started at T0; A's report (slow
    // rephrase) landed at T0 + 50, while B played; B lasted under 10 s, so
    // it has no report of its own.
    const late = run(T0 + 50).map((m) => (m.type === "mini-report" ? { ...m, stoppedAt: T0 - 500 } : m));
    const view = toolCoachView(late, T0, false);
    expect(view.note).toBeNull();
    expect(view.chips).toEqual([]);
    // B's own report, when it has one, is its note.
    const own = run(T0 + 9000).map((m) => (m.type === "mini-report" ? { ...m, id: "b", stoppedAt: T0 + 8000 } : { ...m, id: "cb" }));
    const both = toolCoachView([...late, ...own], T0, false);
    expect(both.note?.id).toBe("b");
    expect(both.chips.map((c) => c.id)).toEqual(["best-run-today"]);
  });
});

describe("ToolCoach", () => {
  const base = {
    listenOn: true,
    isPlaying: false,
    inputOn: true,
    onChipAction: vi.fn(),
  };
  // The race these tests had (pol3b): a message stamped `Date.now() + 5` and a
  // component that takes its run's start from `Date.now()` at mount. Under load
  // the mount came more than 5 ms later, the message read as "from before this
  // run", and the note was not there. One clock that does not move ends it.
  let clock: { mockRestore(): void } | null = null;
  beforeEach(() => {
    clock = vi.spyOn(Date, "now").mockReturnValue(T0 - 1000);
  });
  afterEach(() => {
    clock?.mockRestore();
    clock = null;
  });

  it("is absent while Listen is off and nothing is left to say", () => {
    const { container } = render(<ToolCoach {...base} listenOn={false} messages={[]} />);
    expect(container.firstChild).toBeNull();
  });

  it("says it is listening, in words, until there is a tip", () => {
    render(<ToolCoach {...base} messages={[]} />);
    expect(screen.getByText("Listening…")).toBeTruthy();
    expect(screen.queryByTestId("tool-coach-line")).toBeNull();
  });

  it("puts a tip's one action at the end of the line, and sends it with the tip's id", () => {
    const onChipAction = vi.fn();
    const withButton = tip("t", T0 + 10, {
      affordance: {
        actionLabel: "Drop to 110 BPM",
        dismissLabel: "Stay at 120",
        action: { kind: "set-bpm", bpmDelta: -10 },
        interventionId: "bpm-drop",
      },
    });
    const { rerender } = render(<ToolCoach {...base} isPlaying onChipAction={onChipAction} messages={[withButton]} />);
    expect(screen.getByTestId("tool-coach-line").textContent).toContain("tip t");
    // One button: the action. Declining is letting the next tip replace it.
    expect(screen.queryByText("Stay at 120")).toBeNull();
    fireEvent.click(screen.getByTestId("tool-coach-act"));
    expect(onChipAction).toHaveBeenCalledWith({ kind: "set-bpm", messageId: "t", bpmDelta: -10 });
    rerender(<ToolCoach {...base} isPlaying onChipAction={onChipAction} messages={[{ ...withButton, affordanceResolved: true }]} />);
    expect(screen.queryByTestId("tool-coach-act")).toBeNull();
  });

  it("leaves a note when a run stops: the report, its numbers, and chips that open Ask", () => {
    const onChipAction = vi.fn();
    const { rerender } = render(<ToolCoach {...base} isPlaying onChipAction={onChipAction} messages={[]} />);
    rerender(<ToolCoach {...base} onChipAction={onChipAction} messages={run(Date.now() + 5)} />);
    const note = screen.getByTestId("tool-coach-note");
    expect(note.textContent).toContain("Steady, a touch ahead");
    expect(note.textContent).toContain("Score 78 at 120 BPM");
    expect(note.textContent).toContain("Beats covered 85%");
    expect(note.textContent).toContain("Measured");
    fireEvent.click(screen.getByTestId("tool-coach-chip-best-run-today"));
    expect(onChipAction).toHaveBeenCalledWith(expect.objectContaining({ kind: "answer", messageId: "r" }));
  });

  it("hides the note when the next run starts", () => {
    const messages = run(Date.now() + 5);
    const { rerender } = render(<ToolCoach {...base} messages={messages} />);
    expect(screen.queryByTestId("tool-coach-note")).not.toBeNull();
    act(() => {
      rerender(<ToolCoach {...base} isPlaying messages={messages} />);
    });
    expect(screen.queryByTestId("tool-coach-note")).toBeNull();
  });

  it("after Listen goes off, the summary and the way to Tool runs", () => {
    const onOpenRuns = vi.fn();
    const end: FeedMessage = { id: "e", type: "session-end", timestamp: Date.now() + 5, content: "Good work today.", report: REPORT };
    render(<ToolCoach {...base} listenOn={false} onOpenRuns={onOpenRuns} messages={[end]} />);
    expect(screen.getByTestId("tool-coach-note").textContent).toContain("Session score 78 · Good");
    fireEvent.click(screen.getByTestId("tool-coach-runs"));
    expect(onOpenRuns).toHaveBeenCalled();
  });

  it("no end note, and no way to Tool runs, for a session too thin to have been saved", () => {
    // Listen on, the click plays, the player barely plays, Listen off: the
    // report exists but fails the save gate (`isSegmentReportable`), so
    // nothing was kept in Tool runs and the note would point at nothing.
    const thin = { ...REPORT, hitsCount: 1, missCount: 2, totalBeats: 3, skippedBeats: 0 } as SessionReport;
    const end: FeedMessage = { id: "e", type: "session-end", timestamp: Date.now() + 5, content: "Session complete.", report: thin };
    const { container } = render(<ToolCoach {...base} listenOn={false} onOpenRuns={vi.fn()} messages={[end]} />);
    expect(screen.queryByTestId("tool-coach-runs")).toBeNull();
    expect(screen.queryByTestId("tool-coach-note")).toBeNull();
    expect(container.firstChild).toBeNull();
    // Nor a session that recorded nothing at all.
    expect(toolCoachView([{ ...end, report: undefined }], 0, false).note).toBeNull();
  });
});

describe("ToolCoach: the run's measured finding (C5)", () => {
  const base = { listenOn: true, inputOn: true, onChipAction: vi.fn() };
  const DRIFT = {
    kind: "drift",
    noteIds: [],
    severity: 0.8,
    evidence: {
      onsets: 60,
      hits: 60,
      hitRate: 1,
      meanDeviationMs: 40,
      deviationBeats: 0.08,
      spreadMs: 0,
      passes: 1,
      passesAffected: 1,
      freePlay: { counted: 60, agreeing: 20, lowNotes: 0, highNotes: 0, lowSpreadMs: 0, highSpreadMs: 0 },
    },
  };
  const DRIFT_TEXT = "Over a stretch of 60 notes on the click, the last 20 landed 40 ms later against the click than the first 20, on average.";
  /** A segment-end; `endMs` is the segment's own wall-clock end (default: now). */
  const segmentEnded = (findings: unknown[] | undefined, playedMs = 30_000, endMs = Date.now()) => {
    const calls = mockListen.mock.calls.filter(([event]) => event === "practice-segment-ended");
    const cb = calls[calls.length - 1]?.[1] as ((e: { payload: unknown }) => void) | undefined;
    expect(cb, "ToolCoach listens to practice-segment-ended").toBeTruthy();
    act(() => cb!({ payload: { startMs: endMs - playedMs, endMs, endReason: "user-stopped", findings } }));
  };
  const flush = () => act(async () => {});

  it("leads the stopped run's note with the sentence; the report's own follows", async () => {
    const { rerender } = render(<ToolCoach {...base} isPlaying messages={[]} />);
    await flush();
    rerender(<ToolCoach {...base} isPlaying={false} messages={[]} />);
    segmentEnded([DRIFT]);
    rerender(<ToolCoach {...base} isPlaying={false} messages={run(Date.now() + 5)} />);
    const finding = screen.getByTestId("tool-coach-finding");
    expect(finding.textContent).toBe(DRIFT_TEXT);
    expect(finding.getAttribute("data-kind")).toBe("drift");
    expect(screen.getByTestId("tool-coach-said").textContent).toContain("Steady, a touch ahead");
    expect(screen.getByTestId("tool-coach-note").textContent).toContain("Score 78 at 120 BPM");
  });

  it("nothing measured: the note is today's, word for word", async () => {
    const { rerender } = render(<ToolCoach {...base} isPlaying messages={[]} />);
    await flush();
    rerender(<ToolCoach {...base} isPlaying={false} messages={[]} />);
    segmentEnded(undefined);
    rerender(<ToolCoach {...base} isPlaying={false} messages={run(Date.now() + 5)} />);
    expect(screen.queryByTestId("tool-coach-finding")).toBeNull();
    expect(screen.queryByTestId("tool-coach-said")).toBeNull();
    expect(screen.getByTestId("tool-coach-note").querySelector(".coach-note-head")?.textContent).toContain("Steady, a touch ahead");
  });

  it("a segment shorter than 10 s says nothing", async () => {
    const { rerender } = render(<ToolCoach {...base} isPlaying messages={[]} />);
    await flush();
    rerender(<ToolCoach {...base} isPlaying={false} messages={[]} />);
    segmentEnded([DRIFT], 9_000);
    rerender(<ToolCoach {...base} isPlaying={false} messages={run(Date.now() + 5)} />);
    expect(screen.queryByTestId("tool-coach-finding")).toBeNull();
  });

  it("a finding from the last run does not lead the next run's note", async () => {
    const { rerender } = render(<ToolCoach {...base} isPlaying={false} messages={[]} />);
    await flush();
    segmentEnded([DRIFT]);
    // The next run starts and stops with nothing measured in it.
    rerender(<ToolCoach {...base} isPlaying messages={[]} />);
    rerender(<ToolCoach {...base} isPlaying={false} messages={run(Date.now() + 5)} />);
    expect(screen.queryByTestId("tool-coach-finding")).toBeNull();
  });

  it("a later segment of the run that closes clean clears an earlier one's finding (M2)", async () => {
    // A pause mid-run closes segment A with a drift; the player plays on
    // cleanly and stops: segment B closes with nothing.
    const { rerender } = render(<ToolCoach {...base} isPlaying messages={[]} />);
    await flush();
    segmentEnded([DRIFT]);
    rerender(<ToolCoach {...base} isPlaying={false} messages={[]} />);
    segmentEnded(undefined);
    rerender(<ToolCoach {...base} isPlaying={false} messages={run(Date.now() + 5)} />);
    expect(screen.queryByTestId("tool-coach-finding")).toBeNull();
  });

  it("the last segment's finding leads, whatever came before it in the run (M2)", async () => {
    const { rerender } = render(<ToolCoach {...base} isPlaying messages={[]} />);
    await flush();
    segmentEnded(undefined);
    rerender(<ToolCoach {...base} isPlaying={false} messages={[]} />);
    segmentEnded([DRIFT]);
    rerender(<ToolCoach {...base} isPlaying={false} messages={run(Date.now() + 5)} />);
    expect(screen.getByTestId("tool-coach-finding").textContent).toBe(DRIFT_TEXT);
  });

  it("a settings change mid-run, whose close is silent, clears an earlier segment's finding (review L-2)", async () => {
    // Segment A closes on a pause with a drift; the player plays on, changes
    // the tempo while the click runs (segment B closes with no event) and
    // stops without another note: no segment closes at the stop.
    const { rerender } = render(<ToolCoach {...base} isPlaying messages={[]} />);
    await flush();
    segmentEnded([DRIFT]);
    await act(async () => {
      await notifySettingsChange();
    });
    rerender(<ToolCoach {...base} isPlaying={false} messages={run(Date.now() + 5)} />);
    expect(screen.queryByTestId("tool-coach-finding")).toBeNull();
  });

  it("a settings change after the run stopped leaves the stopped run's finding (review L-2)", async () => {
    const { rerender } = render(<ToolCoach {...base} isPlaying messages={[]} />);
    await flush();
    rerender(<ToolCoach {...base} isPlaying={false} messages={[]} />);
    segmentEnded([DRIFT]);
    await act(async () => {
      await notifySettingsChange();
    });
    rerender(<ToolCoach {...base} isPlaying={false} messages={run(Date.now() + 5)} />);
    expect(screen.getByTestId("tool-coach-finding").textContent).toBe(DRIFT_TEXT);
  });

  it("the last run's stop-close landing after a fast restart is not this run's (L3)", async () => {
    const { rerender } = render(<ToolCoach {...base} isPlaying={false} messages={[]} />);
    await flush();
    const lastRunEnded = Date.now() - 50;
    rerender(<ToolCoach {...base} isPlaying messages={[]} />);
    // The previous run's close arrives now, but it ended before this run began.
    segmentEnded([DRIFT], 30_000, lastRunEnded);
    rerender(<ToolCoach {...base} isPlaying={false} messages={run(Date.now() + 5)} />);
    expect(screen.queryByTestId("tool-coach-finding")).toBeNull();
  });

  it("the summary when Listen goes off is never led by a finding", async () => {
    const { rerender } = render(<ToolCoach {...base} isPlaying messages={[]} />);
    await flush();
    rerender(<ToolCoach {...base} isPlaying={false} messages={[]} />);
    segmentEnded([DRIFT]);
    const end: FeedMessage = { id: "e", type: "session-end", timestamp: Date.now() + 5, content: "Good work today.", report: REPORT };
    rerender(<ToolCoach {...base} isPlaying={false} messages={[end]} />);
    expect(screen.queryByTestId("tool-coach-finding")).toBeNull();
  });
});

describe("ToolCoach on Jam: the line after a stop (leg c5a1)", () => {
  const base = { listenOn: true, inputOn: true, onChipAction: vi.fn(), messages: [] as FeedMessage[] };
  const jam = createJam("Slow rock", { key: "Am", chords: false });
  const heard: HeardSummary = {
    reading: { keyState: "settled", key: { key: { tonic: 9, mode: "minor" }, scale: "aeolian", confidence: 0.6, relativeToo: false }, chord: null, settledAtS: 9, heardS: 45 },
    chords: [
      { root: 9, quality: "min", beats: 30 },
      { root: 2, quality: "min", beats: 12 },
    ],
    chordBeats: 42,
    beats: 90,
  };
  const of = (j: typeof jam) => jamHeardKey(j, jamHarmony(j));
  afterEach(() => resetCoachBus());

  it("shows the line once the jam stops, and hides it when the next play starts", () => {
    const { rerender } = render(<ToolCoach {...base} isPlaying jam={jam} />);
    rerender(<ToolCoach {...base} isPlaying={false} jam={jam} />);
    act(() => publish({ type: "jamStopped", at: Date.now() + 5, heard, jam: of(jam) }));
    const line = screen.getByTestId("tool-coach-jam-line");
    expect(line.textContent).toContain("Am, Dm");
    expect(line.textContent).toContain("The chart has");
    expect(line.textContent).not.toMatch(/wrong|missed/i);
    rerender(<ToolCoach {...base} isPlaying jam={jam} />);
    expect(screen.queryByTestId("tool-coach-jam-line")).toBeNull();
  });

  it("goes when another jam is picked after the stop, or this jam's key is edited, and stays while nothing changed (review c5a1 M2)", () => {
    const { rerender } = render(<ToolCoach {...base} isPlaying jam={jam} />);
    rerender(<ToolCoach {...base} isPlaying={false} jam={jam} />);
    act(() => publish({ type: "jamStopped", at: Date.now() + 5, heard, jam: of(jam) }));
    expect(screen.getByTestId("tool-coach-jam-line").textContent).toContain("Am, Dm");
    // Untouched: the same jam, a fresh object of the same content, keeps the line.
    rerender(<ToolCoach {...base} isPlaying={false} jam={{ ...jam }} />);
    expect(screen.getByTestId("tool-coach-jam-line").textContent).toContain("Am, Dm");
    // Another jam picked without pressing play: what was heard was not its playing.
    const other = createJam("Two-five", { key: "C", chords: false });
    rerender(<ToolCoach {...base} isPlaying={false} jam={other} />);
    expect(screen.queryByTestId("tool-coach-jam-line")).toBeNull();
    // The same jam with its key edited since the stop.
    rerender(<ToolCoach {...base} isPlaying={false} jam={{ ...jam, key: "Em" }} />);
    expect(screen.queryByTestId("tool-coach-jam-line")).toBeNull();
    // Back to the jam as it was: the stop was of this one.
    rerender(<ToolCoach {...base} isPlaying={false} jam={jam} />);
    expect(screen.getByTestId("tool-coach-jam-line").textContent).toContain("Am, Dm");
  });

  it("says nothing for a stop with hearing off, or a stop from before this screen", () => {
    const { rerender } = render(<ToolCoach {...base} listenOn={false} isPlaying={false} jam={jam} />);
    act(() => publish({ type: "jamStopped", at: Date.now() + 5 }));
    expect(screen.queryByTestId("tool-coach-jam-line")).toBeNull();
    act(() => publish({ type: "jamStopped", at: 1, heard, jam: of(jam) }));
    rerender(<ToolCoach {...base} listenOn={false} isPlaying={false} jam={jam} />);
    expect(screen.queryByTestId("tool-coach-jam-line")).toBeNull();
  });

  it("is not shown under another tool", () => {
    render(<ToolCoach {...base} isPlaying={false} />);
    act(() => publish({ type: "jamStopped", at: Date.now() + 5, heard, jam: of(jam) }));
    expect(screen.queryByTestId("tool-coach-jam-line")).toBeNull();
  });
});
