/**
 * The coach's card on Progress (c4b2), rendered with the watch that feeds it
 * (c4b2's review: L12, and the fixes M1, M2, M4, M5, L8): what it waits for,
 * what Hide and Undo write and say, the plateau question's answers, and when
 * the watch publishes nothing.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { act, fireEvent, render, screen } from "@testing-library/react";
import type { CleanTempoSpanRow, PathTakeRow } from "../../ipc";

const io = vi.hoisted(() => ({
  disk: new Map<string, unknown>(),
  saves: [] as Array<[string, unknown]>,
  spans: [] as unknown[],
  release: null as null | (() => void),
  hold: false,
  fail: false,
}));

vi.mock("../../ipc", async (importOriginal) => {
  const real = await importOriginal<typeof import("../../ipc")>();
  return {
    ...real,
    storeLoad: vi.fn(async (key: string) => io.disk.get(key)),
    storeSave: vi.fn(async (key: string, value: unknown) => {
      io.saves.push([key, value]);
      io.disk.set(key, value);
    }),
    listCleanTempoSpans: vi.fn(
      () =>
        new Promise((resolve, reject) => {
          if (io.fail) reject(new Error("no long view"));
          else if (!io.hold) resolve(io.spans);
          else io.release = () => resolve(io.spans);
        }),
    ),
  };
});

const ask = vi.hoisted(() => ({ calls: [] as unknown[] }));
vi.mock("./askTools", () => ({
  runAskCall: vi.fn((call: unknown) => {
    ask.calls.push(call);
    return "";
  }),
}));
vi.mock("./askStore", async (importOriginal) => ({
  ...(await importOriginal<typeof import("./askStore")>()),
  openAsk: vi.fn(),
}));

import i18n from "../../i18n";
import { companionBlocked, companionFor, resetCompanion, useCompanion, useCompanionWatch, useProgressDot, weeklyKey } from "../../coach/companion";
import { resetCardBudget } from "../../coach/cardBudget";
import { milestoneSaidId, milestonesNow } from "../../coach/milestones";
import { loadCoachStored, resetCoachStored, saveLookBackSaid } from "../../coach/store";
import { restDayLabel } from "../../coach/nudges";
import { restEndsAt } from "../../session/rotation";
import { countsTowardCleanTempo, type PlayerProgress } from "../../session/progress";
import { ALT, DAY, NOW, progress, take } from "../../session/testKit";
import { weekTotals, type Weekday } from "../../session/totals";
import { lookBackSaidId } from "../../coach/weekly";
import type { SessionRun } from "../session/hooks/useSessionRun";
import { CompanionCard, UNDO_MS } from "./CompanionCard";

const t = i18n.t.bind(i18n);
const MON = 1 as Weekday;
const [A, B, C] = ALT.steps.flatMap((s) => s.exercises);
const { lastWeek } = weekTotals([], [ALT], NOW, MON);
const day = (d: number) => lastWeek.start + d * DAY + 12 * 3_600_000;
/** lb2: the record of last week's look-back once its card is on screen. */
const WEEK_SAID: [string, unknown] = ["coach.lookBacks", { [lookBackSaidId(lastWeek)]: NOW }];

let n = 0;
const clean = (ex: string, bpm: number, at: number): PathTakeRow =>
  take(ex, { bpm, startedAt: at, passed: true, facts: { verdict: "passed", newClean: true, session: ++n } });
const below = (ex: string, bpm: number, at: number): PathTakeRow =>
  take(ex, { bpm, startedAt: at, facts: { verdict: "belowBar", newClean: false, session: ++n } });

/** Last week: A 70 → 90, three Sessions. */
const lastWeekTakes = () => [clean(A.id, 70, day(-5)), clean(A.id, 80, day(0)), clean(A.id, 90, day(2)), below(B.id, 60, day(4))];
/** C: three Sessions at 90 without a new clean tempo, ending yesterday: the planner rests it. */
const stuckTakes = () => [90, 90, 90].map((bpm, i) => below(C.id, bpm, NOW - (3 - i) * DAY));

function spansOf(takes: readonly PathTakeRow[]): CleanTempoSpanRow[] {
  const out = new Map<string, CleanTempoSpanRow>();
  for (const r of [...takes].sort((a, b) => a.startedAt - b.startedAt)) {
    if (!countsTowardCleanTempo(r)) continue;
    const id = `${r.pathId}/${r.exerciseId}`;
    const s = out.get(id);
    if (!s) out.set(id, { pathId: r.pathId, exerciseId: r.exerciseId, firstBpm: r.bpm, firstAt: r.startedAt, bestBpm: r.bpm, bestAt: r.startedAt });
    else if (r.bpm > s.bestBpm) Object.assign(s, { bestBpm: r.bpm, bestAt: r.startedAt });
  }
  return [...out.values()];
}

function sessionOf(prog: PlayerProgress, planOn: string[] = []): SessionRun {
  const steps = planOn.map((exerciseId) => ({ kind: "exercise", pathId: ALT.id, exerciseId }));
  return { progress: prog, paths: [ALT], grading: "on", plan: { steps } } as unknown as SessionRun;
}

function Shell({ session, blocked = false }: { session: SessionRun; blocked?: boolean }) {
  useCompanionWatch(session.progress, session.paths, true, MON, blocked);
  return <CompanionCard session={session} />;
}

/** MainWindow's watch alone: Progress is not open (lb2). */
function Watch({ session, weekStart = MON }: { session: SessionRun; weekStart?: Weekday }) {
  useCompanionWatch(session.progress, session.paths, true, weekStart, false);
  return null;
}

function Card() {
  const c = useCompanion();
  return (
    <>
      <span data-testid="card-kind">{c.card?.kind ?? "none"}</span>
      <span data-testid="companion-dot">{useProgressDot() ? "yes" : "no"}</span>
    </>
  );
}

async function show(session: SessionRun, blocked = false) {
  const view = render(
    <>
      <Shell session={session} blocked={blocked} />
      <Card />
    </>,
  );
  await act(async () => {
    await loadCoachStored();
  });
  await act(async () => {});
  return view;
}

let region: { mockRestore: () => void } | null = null;

beforeEach(() => {
  vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout", "Date"] });
  vi.setSystemTime(NOW);
  // lb2: the card recomputes its week with the region's first weekday
  // (`playerWeekStart`); a Monday region, as the watch here is given, so the
  // week on screen is the watch's week.
  region = vi.spyOn(navigator, "language", "get").mockReturnValue("en-GB");
  io.disk.clear();
  io.saves.length = 0;
  io.spans = [];
  io.hold = false;
  io.fail = false;
  io.release = null;
  ask.calls.length = 0;
  resetCoachStored();
  resetCompanion();
  resetCardBudget();
});

afterEach(() => {
  vi.useRealTimers();
  region?.mockRestore();
});

describe("the look-back", () => {
  it("waits for the long view before it says what moved (M4), then shows it and records only its week (lb2)", async () => {
    const takes = lastWeekTakes();
    io.spans = spansOf(takes);
    io.hold = true;
    await show(sessionOf(progress({ takes })));
    expect(screen.getByTestId("card-kind")).toHaveTextContent("weekly");
    expect(screen.queryByTestId("companion-weekly")).toBeNull();
    // lb2: not on screen yet, so not recorded.
    expect(io.saves).toEqual([]);
    await act(async () => {
      io.release?.();
    });
    expect(screen.getByTestId("companion-weekly")).toBeInTheDocument();
    expect(screen.getByTestId("companion-moved")).toHaveTextContent(t("companion.weekly.movedFromTo", { from: 70, to: 90 }));
    expect(screen.getByTestId("companion-foot")).toBeInTheDocument();
    // The same two measures as Progress's tiles (w3-sizes I.3 P3): each count with its time.
    const week = weekTotals(takes, [ALT], NOW, MON).lastWeek;
    expect(screen.getByTestId("companion-foot").textContent).toBe(
      `That week: Sessions ${week.sessions} (${week.sessionMinutes} min) · Takes ${week.takes} (${week.minutes} min)`,
    );
    expect(io.saves).toEqual([WEEK_SAID]);
  });

  it("a long view that fails: the look-back shows without what moved, never 'no clean tempo moved', and the dot clears (LOW 2)", async () => {
    const takes = lastWeekTakes();
    io.fail = true;
    await show(sessionOf(progress({ takes })));
    expect(screen.getByTestId("companion-weekly")).toBeInTheDocument();
    const week = weekTotals(takes, [ALT], NOW, MON).lastWeek;
    expect(screen.getByTestId("companion-sentence")).toHaveTextContent(
      t("companion.weekly.say.ungraded", { sessions: week.sessions, minutes: week.minutes, exercises: 2 }),
    );
    expect(screen.queryByTestId("companion-moved")).toBeNull();
    expect(screen.queryByTestId("companion-milestone")).toBeNull();
    expect(screen.getByTestId("companion-dot")).toHaveTextContent("no");
    expect(io.saves).toEqual([WEEK_SAID]);
  });

  it("Hide, then Undo: the card is back and nothing more is written", async () => {
    const takes = lastWeekTakes();
    io.spans = spansOf(takes);
    await show(sessionOf(progress({ takes })));
    fireEvent.click(screen.getByTestId("companion-hide"));
    expect(screen.getByTestId("companion-hidden")).toHaveTextContent(t("companion.hidden"));
    fireEvent.click(screen.getByTestId("companion-undo"));
    expect(screen.getByTestId("companion-weekly")).toBeInTheDocument();
    await act(async () => {
      vi.advanceTimersByTime(UNDO_MS * 2);
    });
    expect(io.saves).toEqual([WEEK_SAID]);
  });

  it("Hide is written once when the Undo's window closes", async () => {
    const takes = lastWeekTakes();
    io.spans = spansOf(takes);
    await show(sessionOf(progress({ takes })));
    fireEvent.click(screen.getByTestId("companion-hide"));
    await act(async () => {
      vi.advanceTimersByTime(UNDO_MS);
    });
    expect(screen.queryByTestId("companion-hidden")).toBeNull();
    expect(io.saves).toEqual([WEEK_SAID, ["coach.cards", { weekly: { dismissed: 1, lastDismissed: NOW } }]]);
  });

  it("Hide is kept when the page is left inside the Undo's window", async () => {
    const takes = lastWeekTakes();
    io.spans = spansOf(takes);
    const view = await show(sessionOf(progress({ takes })));
    fireEvent.click(screen.getByTestId("companion-hide"));
    view.unmount();
    expect(io.saves).toEqual([WEEK_SAID, ["coach.cards", { weekly: { dismissed: 1, lastDismissed: NOW } }]]);
  });

  it("the second Hide says 'until you ask', not seven days (M2)", async () => {
    io.disk.set("coach.cards", { weekly: { dismissed: 1, lastDismissed: NOW - 8 * DAY } });
    const takes = lastWeekTakes();
    io.spans = spansOf(takes);
    await show(sessionOf(progress({ takes })));
    fireEvent.click(screen.getByTestId("companion-hide"));
    expect(screen.getByTestId("companion-hidden")).toHaveTextContent(t("companion.hiddenUntilAsked"));
  });

  it("asks the plateau question inside it only when the plateau card may show (M1)", async () => {
    const takes = [...lastWeekTakes(), ...stuckTakes()];
    io.spans = spansOf(takes);
    await show(sessionOf(progress({ takes })));
    expect(screen.getByTestId("companion-plateau")).toBeInTheDocument();
  });

  it("does not ask it after 'Not now' twice on the plateau card (M1)", async () => {
    io.disk.set("coach.cards", { plateau: { dismissed: 2, lastDismissed: NOW - 30 * DAY } });
    const takes = [...lastWeekTakes(), ...stuckTakes()];
    io.spans = spansOf(takes);
    await show(sessionOf(progress({ takes })));
    expect(screen.getByTestId("companion-weekly")).toBeInTheDocument();
    expect(screen.queryByTestId("companion-plateau")).toBeNull();
  });
});

describe("a milestone (c4b3)", () => {
  /** Last week's three Sessions, and yesterday B passed for the first time. */
  const passTakes = () => {
    const passB = B.tempo.passAtBpm ?? 80;
    return { takes: [...lastWeekTakes(), clean(B.id, passB, NOW - DAY)], ceilings: [{ exerciseKey: `${ALT.id}/${B.id}`, cleanBpm: passB, lastPracticed: NOW - DAY }] };
  };

  it("comes before the look-back in the budget, says its line, and Hide writes the milestone kind once", async () => {
    const { takes, ceilings } = passTakes();
    io.spans = spansOf(takes);
    const prog = progress({ takes, ceilings });
    const [m] = milestonesNow(prog, [ALT], NOW, true);
    expect(m).toBeDefined();
    await show(sessionOf(prog));
    expect(screen.getByTestId("card-kind")).toHaveTextContent("milestone");
    expect(screen.queryByTestId("companion-weekly")).toBeNull();
    expect(screen.getByTestId("companion-milestone-line")).toHaveTextContent(t(`companion.milestone.${m.line.key}`, m.line.values));
    expect(screen.getByTestId("companion-dot")).toHaveTextContent("no");
    fireEvent.click(screen.getByTestId("companion-hide"));
    await act(async () => {
      vi.advanceTimersByTime(UNDO_MS);
    });
    // mso1: the card was put on screen, so it was recorded as said (before the Hide).
    expect(io.saves).toEqual([
      ["coach.milestones", { [milestoneSaidId(m)]: NOW }],
      ["coach.cards", { milestone: { dismissed: 1, lastDismissed: NOW } }],
    ]);
  });

  it("a milestone hidden within seven days leaves the slot to the look-back, and is not recorded as said", async () => {
    io.disk.set("coach.cards", { milestone: { dismissed: 1, lastDismissed: NOW - DAY } });
    const { takes, ceilings } = passTakes();
    io.spans = spansOf(takes);
    await show(sessionOf(progress({ takes, ceilings })));
    expect(screen.getByTestId("card-kind")).toHaveTextContent("weekly");
    expect(screen.queryByTestId("companion-milestone-card")).toBeNull();
    // lb2: the look-back that took the slot is recorded, the milestone is not.
    expect(io.saves).toEqual([WEEK_SAID]);
  });
});

describe("a milestone is said once, ever (mso1)", () => {
  const passTakes = () => {
    const passB = B.tempo.passAtBpm ?? 80;
    return { takes: [...lastWeekTakes(), clean(B.id, passB, NOW - DAY)], ceilings: [{ exerciseKey: `${ALT.id}/${B.id}`, cleanBpm: passB, lastPracticed: NOW - DAY }] };
  };
  /** A new app launch: memory forgotten, the disk kept. */
  const relaunch = () => {
    resetCoachStored();
    resetCompanion();
    resetCardBudget();
  };

  it("recorded once when its card is on screen, the card stays this run, and the next launch does not say it again", async () => {
    const { takes, ceilings } = passTakes();
    io.spans = spansOf(takes);
    const prog = progress({ takes, ceilings });
    const [m] = milestonesNow(prog, [ALT], NOW, true);
    const first = await show(sessionOf(prog));
    expect(screen.getByTestId("companion-milestone-card")).toBeInTheDocument();
    // A re-render (new progress object, same Takes) neither writes again nor takes the card away.
    first.rerender(
      <>
        <Shell session={sessionOf(progress({ takes, ceilings }))} />
        <Card />
      </>,
    );
    await act(async () => {});
    expect(screen.getByTestId("companion-milestone-card")).toBeInTheDocument();
    expect(io.saves).toEqual([["coach.milestones", { [milestoneSaidId(m)]: NOW }]]);
    first.unmount();

    relaunch();
    await show(sessionOf(progress({ takes, ceilings })));
    expect(screen.queryByTestId("companion-milestone-card")).toBeNull();
    // The slot goes to the look-back; nothing more is written about milestones.
    expect(screen.getByTestId("card-kind")).toHaveTextContent("weekly");
    expect(io.saves.filter(([key]) => key === "coach.milestones")).toHaveLength(1);
  });

  it("an unreadable list announces nothing and overwrites nothing", async () => {
    io.disk.set("coach.milestones", "not a map");
    const { takes, ceilings } = passTakes();
    io.spans = spansOf(takes);
    await show(sessionOf(progress({ takes, ceilings })));
    expect(screen.queryByTestId("companion-milestone-card")).toBeNull();
    expect(io.saves.filter(([key]) => key === "coach.milestones")).toEqual([]);
    expect(io.disk.get("coach.milestones")).toBe("not a map");
  });

  it("nothing is announced or written while the store has not loaded", async () => {
    const { takes, ceilings } = passTakes();
    render(
      <>
        <Shell session={sessionOf(progress({ takes, ceilings }))} />
        <Card />
      </>,
    );
    // Before the load's promise has resolved.
    expect(screen.queryByTestId("companion-milestone-card")).toBeNull();
    expect(screen.getByTestId("card-kind")).toHaveTextContent("none");
    expect(io.saves).toEqual([]);
    // Let the load finish inside act (no stray update after the test).
    await act(async () => {
      await loadCoachStored();
    });
  });

  it("computed during a Session (blocked) is not recorded: only a card on screen is", async () => {
    const { takes, ceilings } = passTakes();
    io.spans = spansOf(takes);
    await show(sessionOf(progress({ takes, ceilings })), true);
    expect(screen.queryByTestId("companion-milestone-card")).toBeNull();
    expect(io.saves).toEqual([]);
  });
});

describe("each week's look-back is shown once (lb2)", () => {
  /** A new app launch: memory forgotten, the disk kept. */
  const relaunch = () => {
    resetCoachStored();
    resetCompanion();
    resetCardBudget();
  };

  it("recorded once when its card is on screen, the card stays this run, and the next launch shows it no more (nor its dot)", async () => {
    const takes = lastWeekTakes();
    io.spans = spansOf(takes);
    const first = await show(sessionOf(progress({ takes })));
    expect(screen.getByTestId("companion-weekly")).toBeInTheDocument();
    // A re-render (new progress object, same Takes) neither writes again nor takes the card away.
    first.rerender(
      <>
        <Shell session={sessionOf(progress({ takes }))} />
        <Card />
      </>,
    );
    await act(async () => {});
    expect(screen.getByTestId("companion-weekly")).toBeInTheDocument();
    expect(io.saves).toEqual([WEEK_SAID]);
    first.unmount();

    relaunch();
    await show(sessionOf(progress({ takes })));
    expect(screen.queryByTestId("companion-weekly")).toBeNull();
    expect(screen.getByTestId("card-kind")).toHaveTextContent("none");
    expect(screen.getByTestId("companion-dot")).toHaveTextContent("no");
    expect(io.saves).toEqual([WEEK_SAID]);
  });

  it("Progress left and opened again in the same run: the card is still there", async () => {
    const takes = lastWeekTakes();
    io.spans = spansOf(takes);
    const session = sessionOf(progress({ takes }));
    const view = await show(session);
    expect(screen.getByTestId("companion-weekly")).toBeInTheDocument();
    // Another tab: the card unmounts, the watch (MainWindow's) stays.
    view.rerender(
      <>
        <Watch session={session} />
        <Card />
      </>,
    );
    await act(async () => {});
    expect(screen.queryByTestId("companion-weekly")).toBeNull();
    view.rerender(
      <>
        <Watch session={session} />
        <CompanionCard session={session} />
        <Card />
      </>,
    );
    await act(async () => {});
    expect(screen.getByTestId("companion-weekly")).toBeInTheDocument();
    expect(io.saves).toEqual([WEEK_SAID]);
  });

  it("granted but Progress never opened: nothing recorded, the dot waits, and the next launch offers it again", async () => {
    const takes = lastWeekTakes();
    io.spans = spansOf(takes);
    const watchOnly = render(
      <>
        <Watch session={sessionOf(progress({ takes }))} />
        <Card />
      </>,
    );
    await act(async () => {
      await loadCoachStored();
    });
    await act(async () => {});
    expect(screen.getByTestId("card-kind")).toHaveTextContent("weekly");
    expect(screen.getByTestId("companion-dot")).toHaveTextContent("yes");
    expect(io.saves).toEqual([]);
    watchOnly.unmount();

    relaunch();
    await show(sessionOf(progress({ takes })));
    expect(screen.getByTestId("companion-weekly")).toBeInTheDocument();
  });

  it("Hide still writes its dismissal, after the week's record; the next launch does not show the week again", async () => {
    const takes = lastWeekTakes();
    io.spans = spansOf(takes);
    const view = await show(sessionOf(progress({ takes })));
    fireEvent.click(screen.getByTestId("companion-hide"));
    await act(async () => {
      vi.advanceTimersByTime(UNDO_MS);
    });
    expect(io.saves).toEqual([WEEK_SAID, ["coach.cards", { weekly: { dismissed: 1, lastDismissed: NOW } }]]);
    view.unmount();
    relaunch();
    await show(sessionOf(progress({ takes })));
    expect(screen.getByTestId("card-kind")).toHaveTextContent("none");
  });

  it("an unreadable list shows no look-back and overwrites nothing", async () => {
    io.disk.set("coach.lookBacks", "not a map");
    const takes = lastWeekTakes();
    io.spans = spansOf(takes);
    await show(sessionOf(progress({ takes })));
    expect(screen.queryByTestId("companion-weekly")).toBeNull();
    expect(screen.getByTestId("card-kind")).toHaveTextContent("none");
    expect(screen.getByTestId("companion-dot")).toHaveTextContent("no");
    expect(io.saves).toEqual([]);
    expect(io.disk.get("coach.lookBacks")).toBe("not a map");
  });

  it("nothing is shown or written while the store has not loaded", async () => {
    const takes = lastWeekTakes();
    io.spans = spansOf(takes);
    render(
      <>
        <Shell session={sessionOf(progress({ takes }))} />
        <Card />
      </>,
    );
    expect(screen.queryByTestId("companion-weekly")).toBeNull();
    expect(screen.getByTestId("card-kind")).toHaveTextContent("none");
    expect(io.saves).toEqual([]);
    await act(async () => {
      await loadCoachStored();
    });
  });

  it("a Take of that week later marked not fair does not show the week again", async () => {
    const extra = clean(A.id, 85, day(5));
    const takes = [...lastWeekTakes(), extra];
    io.spans = spansOf(takes);
    const view = await show(sessionOf(progress({ takes })));
    expect(screen.getByTestId("companion-weekly")).toBeInTheDocument();
    view.unmount();
    relaunch();
    // Still three Sessions last week, with other numbers: the same week, not said again.
    const marked = takes.map((r) => (r === extra ? { ...r, facts: { ...r.facts, fair: "no" } } : r)) as PathTakeRow[];
    io.spans = spansOf(marked);
    await show(sessionOf(progress({ takes: marked })));
    expect(screen.getByTestId("card-kind")).toHaveTextContent("none");
    expect(io.saves).toEqual([WEEK_SAID]);
  });

  it("the region's first weekday changed (Monday to Sunday): the same days are not shown again", async () => {
    const takes = lastWeekTakes();
    io.spans = spansOf(takes);
    const view = await show(sessionOf(progress({ takes })));
    expect(screen.getByTestId("companion-weekly")).toBeInTheDocument();
    view.unmount();
    relaunch();
    const SUN = 0 as Weekday;
    render(
      <>
        <Watch session={sessionOf(progress({ takes }))} weekStart={SUN} />
        <Card />
      </>,
    );
    await act(async () => {
      await loadCoachStored();
    });
    await act(async () => {});
    expect(screen.getByTestId("card-kind")).toHaveTextContent("none");
  });

  it("L2: the run's card is kept by its week's calendar id, so a new start in ms for the same week (a zone change) keeps it", async () => {
    const takes = lastWeekTakes();
    await act(async () => {
      await loadCoachStored();
    });
    const id = lookBackSaidId(lastWeek);
    // The same local date an hour later (what a zone change gives the week's start): the same key.
    expect(weeklyKey({ start: lastWeek.start + 3_600_000 })).toBe(weeklyKey(lastWeek));
    expect(weeklyKey(lastWeek)).toBe(`weekly@${id}`);
    // Said this run, and kept by that key: still offered; without it, not.
    saveLookBackSaid(id, NOW);
    const prog = progress({ takes });
    expect(companionFor(prog, [ALT], true, MON, NOW, `weekly@${id}`).offers).toEqual([{ kind: "weekly", key: `weekly@${id}` }]);
    expect(companionFor(prog, [ALT], true, MON, NOW).offers).toEqual([]);
  });
});

describe("the plateau question alone", () => {
  it("offers 'Try it another way' only for a part on the stuck Exercise, and asks as many as it offers (M5)", async () => {
    const takes = stuckTakes();
    await show(sessionOf(progress({ takes }), [A.id]));
    expect(screen.getByTestId("companion-plateau-card")).toBeInTheDocument();
    expect(screen.queryByTestId("companion-plateau-another")).toBeNull();
    expect(screen.getByTestId("companion-plateau")).toHaveTextContent(t("companion.plateau.askTwo"));
  });

  it("with today's part on it: says which part, offers no Rest the plan is not giving, and 'another' proposes the swap (MEDIUM 1)", async () => {
    const takes = stuckTakes();
    await show(sessionOf(progress({ takes }), [A.id, C.id]));
    const said = screen.getByTestId("companion-plateau");
    expect(said).toHaveTextContent(t("companion.plateau.sayToday", { exercise: C.title, sessions: 3, bpm: 90, n: 2 }));
    expect(said).toHaveTextContent(t("companion.plateau.askToday"));
    expect(screen.queryByTestId("companion-plateau-rest")).toBeNull();
    fireEvent.click(screen.getByTestId("companion-plateau-another"));
    expect(ask.calls).toEqual([{ tool: "swap_part", args: { at: 2, choice: "different" } }]);
    expect(io.saves).toEqual([]);
  });

  it("held by a part that is not an Exercise block (the warm-up): names the part, asks only Keep at it (MEDIUM 1)", async () => {
    const takes = stuckTakes();
    const session = sessionOf(progress({ takes }), [A.id]);
    (session.plan as unknown as { steps: unknown[] }).steps.unshift({ kind: "metronome", pathId: ALT.id, exerciseId: C.id });
    await show(session);
    const said = screen.getByTestId("companion-plateau");
    expect(said).toHaveTextContent(t("companion.plateau.sayToday", { exercise: C.title, sessions: 3, bpm: 90, n: 1 }));
    expect(said).toHaveTextContent(t("companion.plateau.askKeep"));
    expect(screen.queryByTestId("companion-plateau-rest")).toBeNull();
    expect(screen.queryByTestId("companion-plateau-another")).toBeNull();
    expect(screen.getByTestId("companion-plateau-keep")).toBeInTheDocument();
  });

  it("left out of today's plan: the plan rests it, and Rest is offered", async () => {
    await show(sessionOf(progress({ takes: stuckTakes() }), [A.id]));
    expect(screen.getByTestId("companion-plateau").textContent).toContain(t("companion.plateau.askTwo"));
    expect(screen.getByTestId("companion-plateau-rest")).toBeInTheDocument();
  });

  it("Rest says a line and changes nothing", async () => {
    await show(sessionOf(progress({ takes: stuckTakes() })));
    fireEvent.click(screen.getByTestId("companion-plateau-rest"));
    expect(screen.getByTestId("companion-plateau-rested")).toBeInTheDocument();
    expect(ask.calls).toEqual([]);
    expect(io.saves).toEqual([]);
  });

  it("names the day the rest ends, never a time (plat1); Rest and its line say the same day", async () => {
    const takes = stuckTakes();
    const back = restEndsAt(Math.max(...takes.map((r) => r.startedAt)));
    const day = restDayLabel(back, NOW, i18n.language);
    expect(day).not.toMatch(/\d/);
    await show(sessionOf(progress({ takes })));
    expect(screen.getByTestId("companion-plateau")).toHaveTextContent(t("companion.plateau.say", { exercise: C.title, sessions: 3, bpm: 90, day }));
    expect(screen.getByTestId("companion-plateau-rest")).toHaveTextContent(t("companion.plateau.rest", { day }));
    fireEvent.click(screen.getByTestId("companion-plateau-rest"));
    expect(screen.getByTestId("companion-plateau-rested")).toHaveTextContent(t("companion.plateau.rested", { day }));
  });

  it("Not now, then Undo: the card comes back with the same day, and nothing is written", async () => {
    const takes = stuckTakes();
    const day = restDayLabel(restEndsAt(Math.max(...takes.map((r) => r.startedAt))), NOW, i18n.language);
    await show(sessionOf(progress({ takes })));
    fireEvent.click(screen.getByTestId("companion-hide"));
    fireEvent.click(screen.getByTestId("companion-undo"));
    expect(screen.getByTestId("companion-plateau-rest")).toHaveTextContent(t("companion.plateau.rest", { day }));
    act(() => {
      vi.advanceTimersByTime(UNDO_MS + 1);
    });
    expect(screen.getByTestId("companion-plateau-card")).toBeInTheDocument();
    expect(io.saves).toEqual([]);
  });

  it("Keep at it hands Ask the play_exercise proposal", async () => {
    await show(sessionOf(progress({ takes: stuckTakes() })));
    fireEvent.click(screen.getByTestId("companion-plateau-keep"));
    expect(ask.calls).toMatchObject([{ tool: "play_exercise", args: { exercise: C.title, path: ALT.title } }]);
  });
});

describe("the watch", () => {
  it("publishes nothing while blocked (a Session's view, a run's phase, the wizard)", async () => {
    const takes = lastWeekTakes();
    await show(sessionOf(progress({ takes })), true);
    expect(screen.getByTestId("card-kind")).toHaveTextContent("none");
  });

  it("is blocked by any phase of a run but idle, whatever the view (L8)", () => {
    expect(companionBlocked({ inSession: false, phase: "idle", wizardOpen: false })).toBe(false);
    for (const phase of ["countIn", "playing", "recap", "between"]) {
      expect(companionBlocked({ inSession: false, phase, wizardOpen: false })).toBe(true);
    }
    expect(companionBlocked({ inSession: true, phase: "idle", wizardOpen: false })).toBe(true);
    expect(companionBlocked({ inSession: false, phase: "idle", wizardOpen: true })).toBe(true);
  });
});
