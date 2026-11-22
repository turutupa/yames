/**
 * `make_finisher` (leg c5a1b): the tool's table test. Nothing is stored
 * without the press; the Undo is the press's own; never in a Take, a jam take
 * or a Session; only on Jam and Today.
 */
import { describe, expect, it } from "vitest";
import type { CoachScreen } from "../context";
import type { Jam } from "../../jam/types";
import { fakeHost, toolCtx } from "./fakeHost";
import type { CoachToolHost, FinisherMade, FinisherNow, FinisherUnmade } from "./host";
import { COACH_TOOLS, findTool, toolCatalogue } from "./registry";
import { confirmCoachTool, runCoachTool, runCoachUndo } from "./run";
import { runIn } from "./testPaths";
import type { Proposal, ToolResult } from "./types";
import { finisherSlotOf, planSession } from "../../session/planner";
import type { PlanMinutes, PlannerInput, SessionPlan } from "../../session/planner";
import type { PlayerProgress } from "../../session/progress";
import { buildCustomExercise, customPathDoc } from "../../paths/custom";
import { ALT, DAY, NOW, ceiling, passed, progress, state, take } from "../../session/testKit";

const JAMS = [
  { id: "j1", name: "Slow blues" },
  { id: "j2", name: "Rock in E" },
];
const onJam = (id = "j1") => toolCtx({ screen: "jam", jam: { jam: { id, name: JAMS.find((j) => j.id === id)?.name ?? "Draft" } as Jam } });

/**
 * A twenty-minute plan that ends with the band: the host's default at twenty.
 * An undrawn plan is "no place" at any length since pol3b (c5a1bc LOW-1), so
 * a test of the finisher's own lines gives the host a plan to draw.
 */
const DRAWN_AT_TWENTY = {
  minutes: 20,
  mood: "returning",
  daysAway: 1,
  steps: [
    { kind: "metronome", id: "warmup", minutes: 2 },
    { kind: "jam", id: "finisher", minutes: 4 },
  ],
} as unknown as SessionPlan;

function host(
  opts: { view?: "jam" | "today"; today?: FinisherNow | null | "notWiredYet"; minutes?: 5 | 10 | 15 | 20; made?: FinisherMade; jamTake?: boolean; session?: boolean } = {},
  over: Partial<CoachToolHost> = {},
) {
  return fakeHost(
    { view: opts.view ?? "jam", session: opts.session },
    {
      ...((opts.minutes ?? 20) === 20 ? { previewPlan: () => DRAWN_AT_TWENTY } : {}),
      jams: () => JAMS,
      minutes: () => opts.minutes ?? 20,
      jamTakeRunning: () => opts.jamTake === true,
      finisherToday: () => (opts.today === undefined ? null : opts.today),
      makeFinisher: () => Promise.resolve(opts.made ?? "saved"),
      undoFinisher: (): Promise<FinisherUnmade> => Promise.resolve("undone"),
      ...over,
    },
  );
}

function proposalOf(out: ReturnType<typeof runCoachTool>): Proposal {
  if (!out.ok || !("proposal" in out)) throw new Error(`not a proposal: ${JSON.stringify(out)}`);
  return out.proposal;
}

function done(result: ToolResult): Extract<ToolResult, { ok: true }> {
  if (!result.ok) throw new Error(`refused: ${JSON.stringify(result)}`);
  return result;
}

describe("make_finisher in the catalogue", () => {
  it("is a player's confirm tool with one optional jam; its Undo is the app's own", () => {
    const tool = findTool("make_finisher")!;
    expect(tool).toMatchObject({ kind: "confirm", audience: "player" });
    expect(tool.args).toEqual([expect.objectContaining({ name: "jam", optional: true, type: { kind: "query", maxLength: 80 } })]);
    expect(findTool("undo_make_finisher")).toMatchObject({ kind: "confirm", audience: "app" });
    const names = toolCatalogue().tools.map((t) => t.name);
    expect(names).toContain("make_finisher");
    expect(names).not.toContain("undo_make_finisher");
    expect(COACH_TOOLS.filter((t) => t.name === "make_finisher")).toHaveLength(1);
  });
});

describe("where it is offered", () => {
  const SCREENS: CoachScreen[] = ["today", "paths", "path", "step", "session", "progress", "jam", "songs", "beat", "drill", "setlist", "tools"];
  it("on Jam and Today only, outside a Session, never during a Take", () => {
    const tool = findTool("make_finisher")!;
    for (const screen of SCREENS) {
      expect(tool.when(toolCtx({ screen })), screen).toBe(screen === "jam" || screen === "today");
      expect(tool.when(toolCtx({ screen, run: runIn("playing") })), `${screen} playing`).toBe(false);
      expect(tool.when(toolCtx({ screen, run: runIn("ready") })), `${screen} in a Session`).toBe(false);
    }
  });
});

describe("the proposal changes nothing; the press stores; the Undo puts it back", () => {
  it("on Jam with no jam named: the jam on screen", async () => {
    const h = host();
    const ctx = onJam();
    const proposal = proposalOf(runCoachTool({ tool: "make_finisher", args: {} }, h, ctx));
    expect(proposal.line).toEqual({ key: "coachTools.propose.makeFinisher", values: { jam: "Slow blues" } });
    expect(h.changes()).toEqual([]);
    const result = done(confirmCoachTool(proposal, h, ctx));
    expect(result.receipt).toEqual({ key: "coachTools.receipt.makeFinisherDoing", values: { jam: "Slow blues" } });
    const made = h.changes().filter((c) => c.member === "makeFinisher");
    expect(made).toHaveLength(1);
    expect(made[0].args.slice(0, 2)).toEqual(["j1", "Slow blues"]);
    expect(await result.later).toEqual({ key: "coachTools.receipt.makeFinisher", values: { jam: "Slow blues" } });
    expect(result.undo).toEqual({ tool: "undo_make_finisher", args: { at: made[0].args[2] } });
    const undone = done(runCoachUndo(result.undo, h, ctx));
    expect(h.changes().filter((c) => c.member === "undoFinisher").map((c) => c.args)).toEqual([[made[0].args[2]]]);
    expect(await undone.later).toEqual({ key: "coachTools.receipt.undoMakeFinisher", values: {} });
    // Spent.
    expect(runCoachUndo(result.undo, h, ctx).ok).toBe(false);
  });

  it("on Today, by name", () => {
    const h = host({ view: "today" });
    const proposal = proposalOf(runCoachTool({ tool: "make_finisher", args: { jam: "rock" } }, h, toolCtx({ screen: "today" })));
    expect(proposal.line).toEqual({ key: "coachTools.propose.makeFinisher", values: { jam: "Rock in E" } });
  });

  it("says which finisher it replaces", () => {
    const h = host({ today: { jamId: "j2", title: "Rock in E" } });
    const proposal = proposalOf(runCoachTool({ tool: "make_finisher", args: {} }, h, onJam()));
    expect(proposal.line).toEqual({ key: "coachTools.propose.makeFinisherReplaces", values: { jam: "Slow blues", before: "Rock in E" } });
  });

  // c5a1bb, review L5: a finisher whose jam was deleted is not one the proposal replaces.
  it("today's finisher deleted from the library: no \"instead of\"", () => {
    const h = host({ today: { jamId: "gone", title: "Old jam" } });
    expect(proposalOf(runCoachTool({ tool: "make_finisher", args: {} }, h, onJam())).line).toEqual({ key: "coachTools.propose.makeFinisher", values: { jam: "Slow blues" } });
  });

  it("while the key is unread, proposes without saying what it replaces (the press reads it first)", () => {
    const h = host({ today: "notWiredYet" });
    expect(proposalOf(runCoachTool({ tool: "make_finisher", args: {} }, h, onJam())).line.key).toBe("coachTools.propose.makeFinisher");
  });

  // c5a1bc, review H1: "choose 20" only when the plan at twenty ends with the band.
  const shortPlan = (minutes: number) =>
    ({ minutes, mood: "returning", daysAway: 1, steps: [{ kind: "metronome", id: "warmup", minutes: 2 }, { kind: "exercise", id: "block-1", role: "next", minutes: minutes - 2 }] }) as unknown as SessionPlan;
  const twentyEndsWith = (atTwenty: SessionPlan) => (change: { minutes?: number }) =>
    change.minutes === 20 ? atTwenty : shortPlan(15);

  it("a plan too short for a finisher says so in the receipt", async () => {
    const h = host({ minutes: 15 }, { previewPlan: twentyEndsWith(BAND_LAST) });
    const ctx = onJam();
    const result = done(confirmCoachTool(proposalOf(runCoachTool({ tool: "make_finisher", args: {} }, h, ctx)), h, ctx));
    expect(await result.later).toEqual({ key: "coachTools.receipt.makeFinisherShort", values: { jam: "Slow blues", minutes: 15, slot: 20 } });
  });

  // c5a1bb, review M1: the proposal says what the receipt will, before the press.
  it("a plan too short for a finisher says so in the proposal too", () => {
    for (const minutes of [5, 10, 15] as const) {
      const h = host({ minutes }, { previewPlan: (change) => (change.minutes === 20 ? BAND_LAST : shortPlan(minutes)) });
      const proposal = proposalOf(runCoachTool({ tool: "make_finisher", args: {} }, h, onJam()));
      expect(proposal.line).toEqual({ key: "coachTools.propose.makeFinisherShort", values: { jam: "Slow blues", minutes, slot: 20 } });
    }
    const h = host({ minutes: 10, today: { jamId: "j2", title: "Rock in E" } }, { previewPlan: twentyEndsWith(BAND_LAST) });
    expect(proposalOf(runCoachTool({ tool: "make_finisher", args: {} }, h, onJam())).line).toEqual({
      key: "coachTools.propose.makeFinisherShortReplaces",
      values: { jam: "Slow blues", before: "Rock in E", minutes: 10, slot: 20 },
    });
  });

  // c5a1bb, review M2: a plan that does not end with the band plays no finisher, and the lines say so.
  const planEnding = (last: Record<string, unknown>) =>
    ({ minutes: 20, mood: "returning", daysAway: 1, steps: [{ kind: "metronome", id: "warmup", minutes: 2 }, last] }) as unknown as SessionPlan;
  const REVIEW_LAST = planEnding({ kind: "exercise", id: "block-3", role: "review", minutes: 4 });
  const BAND_LAST = planEnding({ kind: "jam", id: "finisher", minutes: 4 });

  it("a twenty-minute plan ending on a review: the proposal and the receipt say the jam won't play today", async () => {
    const h = host({}, { previewPlan: () => REVIEW_LAST });
    const ctx = onJam();
    const proposal = proposalOf(runCoachTool({ tool: "make_finisher", args: {} }, h, ctx));
    expect(proposal.line).toEqual({ key: "coachTools.propose.makeFinisherNoSlot", values: { jam: "Slow blues" } });
    const result = done(confirmCoachTool(proposal, h, ctx));
    expect(await result.later).toEqual({ key: "coachTools.receipt.makeFinisherNoSlot", values: { jam: "Slow blues" } });
    const replacing = host({ today: { jamId: "j2", title: "Rock in E" } }, { previewPlan: () => REVIEW_LAST });
    expect(proposalOf(runCoachTool({ tool: "make_finisher", args: {} }, replacing, ctx)).line.key).toBe("coachTools.propose.makeFinisherNoSlotReplaces");
  });

  it("a twenty-minute plan ending with the band: the finisher's own lines", async () => {
    const h = host({}, { previewPlan: () => BAND_LAST });
    const ctx = onJam();
    const proposal = proposalOf(runCoachTool({ tool: "make_finisher", args: {} }, h, ctx));
    expect(proposal.line.key).toBe("coachTools.propose.makeFinisher");
    expect(await done(confirmCoachTool(proposal, h, ctx)).later).toEqual({ key: "coachTools.receipt.makeFinisher", values: { jam: "Slow blues" } });
  });

  // c5a1bc, review H1: the review's scene, through the real planner: one exercise added to today, fifteen minutes.
  describe("under twenty, the plan at twenty decides (the real planner)", () => {
    const built = buildCustomExercise({ v: 1, shape: "box", root: "A", scale: "minorPentatonic", position: 5, subdivision: "eighths", bars: 3, direction: "upAndBack" });
    if (!built.ok) throw new Error("the recipe does not build");
    const chosen = [{ path: customPathDoc(built.exercise), exercise: built.exercise }];
    // As `planner.finisher.test.ts`' BAND_FINISHER: the planner's own finisher over the band ends twenty minutes.
    const bandAtTwenty: PlayerProgress = {
      ...progress({
        states: [state({ pathId: ALT.id, startedAt: NOW - 30 * DAY })],
        takes: [
          take(ALT.steps[0].exercises[0].id, {
            pathId: ALT.id,
            stepId: ALT.steps[0].id,
            startedAt: NOW - DAY,
            facts: { session: NOW - DAY, role: "focus", verdict: "belowBar" },
          }),
        ],
      }),
      ceilings: [{ exerciseKey: `${ALT.id}/over-the-band.etude-eighths`, cleanBpm: 90, lastPracticed: NOW - 3 * DAY }],
    };
    const ids = ALT.steps[0].exercises.map((e) => e.id).slice(0, 3);
    const due = progress({ takes: ids.map((id) => passed(id, 100)), ceilings: ids.map((id) => ceiling(id, 100)) });
    const real = (input: Omit<PlannerInput, "minutes">) => (change: { minutes?: PlanMinutes }) =>
      planSession({ ...input, minutes: change.minutes ?? 15 });
    const lines = async (input: Omit<PlannerInput, "minutes">) => {
      const h = host({ minutes: 15 }, { previewPlan: real(input) });
      const ctx = onJam();
      const proposal = proposalOf(runCoachTool({ tool: "make_finisher", args: {} }, h, ctx));
      const later = await done(confirmCoachTool(proposal, h, ctx)).later;
      return { proposal: proposal.line.key, receipt: later?.key };
    };
    const base = { now: NOW, paths: [ALT], progress: bandAtTwenty };

    it("one exercise added to today: no \"choose 20\" (twenty gives the band's place to it)", async () => {
      expect(finisherSlotOf(planSession({ ...base, chosen, minutes: 20 }))).toBe(-1);
      expect(await lines({ ...base, chosen })).toEqual({
        proposal: "coachTools.propose.makeFinisherNoSlot",
        receipt: "coachTools.receipt.makeFinisherNoSlot",
      });
    });

    it("a returning player whose twenty minutes end on a review: no \"choose 20\"", async () => {
      expect(finisherSlotOf(planSession({ ...base, progress: due, minutes: 20 }))).toBe(-1);
      expect(await lines({ ...base, progress: due })).toEqual({
        proposal: "coachTools.propose.makeFinisherNoSlot",
        receipt: "coachTools.receipt.makeFinisherNoSlot",
      });
    });

    it("the honest case: twenty ends with the band, so \"choose 20\" is said", async () => {
      expect(finisherSlotOf(planSession({ ...base, minutes: 20 }))).toBeGreaterThanOrEqual(0);
      expect(await lines(base)).toEqual({
        proposal: "coachTools.propose.makeFinisherShort",
        receipt: "coachTools.receipt.makeFinisherShort",
      });
    });

    // The tool and Today's footnote read one decision: the planner's own `finisherLeftOut` agrees in each case.
    it("Today's footnote says the same as the tool in all three", () => {
      for (const [input, why] of [
        [{ ...base, chosen }, "noSlot"],
        [{ ...base, progress: due }, "noSlot"],
        [base, "minutes"],
      ] as const) {
        expect(planSession({ ...input, minutes: 15, finisher: { jamId: "j1", title: "Slow blues" } }).finisherLeftOut?.why).toBe(why);
      }
    });
  });

  // c5a1bc, review L-b: nothing will play, so never "the last part of your Session".
  it("an empty plan (no Paths, nothing chosen): the no-place lines", async () => {
    for (const minutes of [15, 20] as const) {
      const h = host({ minutes }, { previewPlan: (change) => planSession({ minutes: change.minutes ?? minutes, now: NOW, paths: [], progress: progress({ states: [] }) }) });
      const ctx = onJam();
      const proposal = proposalOf(runCoachTool({ tool: "make_finisher", args: {} }, h, ctx));
      expect(proposal.line.key, `${minutes}`).toBe("coachTools.propose.makeFinisherNoSlot");
      expect((await done(confirmCoachTool(proposal, h, ctx)).later)?.key, `${minutes}`).toBe("coachTools.receipt.makeFinisherNoSlot");
    }
  });

  it("a host that cannot draw the plan: never \"choose 20\", and the no-place lines at any length (c5a1bc LOW-1)", () => {
    for (const minutes of [5, 10, 15, 20] as const) {
      const unwired = host({ minutes }, { previewPlan: () => "notWiredYet" });
      expect(proposalOf(runCoachTool({ tool: "make_finisher", args: {} }, unwired, onJam())).line.key, `${minutes}`).toBe(
        "coachTools.propose.makeFinisherNoSlot",
      );
      const throwing = host({ minutes }, { previewPlan: () => { throw new Error("no plan"); } });
      expect(proposalOf(runCoachTool({ tool: "make_finisher", args: {} }, throwing, onJam())).line.key, `${minutes}`).toBe(
        "coachTools.propose.makeFinisherNoSlot",
      );
    }
  });

  it("the store's no is said, never a receipt of a change", async () => {
    for (const made of ["unchanged", "unreadable", "failed"] as const) {
      const h = host({ made });
      const ctx = onJam();
      const result = done(confirmCoachTool(proposalOf(runCoachTool({ tool: "make_finisher", args: {} }, h, ctx)), h, ctx));
      const said = await result.later;
      expect(said?.key.startsWith("coachTools.why.finisher."), made).toBe(true);
    }
  });
});

describe("refused, and nothing stored", () => {
  const nothing = (h: ReturnType<typeof host>) => expect(h.changes()).toEqual([]);

  it("the same jam is today's finisher already", () => {
    const h = host({ today: { jamId: "j1", title: "Slow blues" } });
    expect(runCoachTool({ tool: "make_finisher", args: {} }, h, onJam())).toMatchObject({ ok: false, line: { key: "coachTools.why.finisher.already" } });
    nothing(h);
  });

  it("no jam named and none on screen (Today)", () => {
    const h = host({ view: "today" });
    expect(runCoachTool({ tool: "make_finisher", args: {} }, h, toolCtx({ screen: "today" }))).toMatchObject({ ok: false, line: { key: "coachTools.why.finisher.noJam" } });
    nothing(h);
  });

  // c5a1bb, review L1: the player has a jam open; it is a draft the library has never held.
  it("a draft never saved, on Jam: save it first", () => {
    const h = host();
    expect(runCoachTool({ tool: "make_finisher", args: {} }, h, onJam("draft"))).toMatchObject({ ok: false, line: { key: "coachTools.why.finisher.draft" } });
    nothing(h);
  });

  // c5a1bb, review M3: the runner plays the library's copy, so a jam with edits not saved is refused.
  it("the jam on screen with edits not saved: save the changes first, by the button, by name, and at the press", () => {
    const unsaved = toolCtx({ screen: "jam", jam: { jam: { id: "j1", name: "Slow blues" } as Jam, unsaved: true } });
    const h = host();
    expect(runCoachTool({ tool: "make_finisher", args: {} }, h, unsaved)).toMatchObject({ ok: false, line: { key: "coachTools.why.finisher.unsaved" } });
    expect(runCoachTool({ tool: "make_finisher", args: { jam: "slow blues" } }, h, unsaved)).toMatchObject({ ok: false, line: { key: "coachTools.why.finisher.unsaved" } });
    // Another jam by name is not the one being edited.
    expect(proposalOf(runCoachTool({ tool: "make_finisher", args: { jam: "rock" } }, h, unsaved)).line.values).toEqual({ jam: "Rock in E" });
    nothing(h);
    // Proposed while saved, edited before the press: refused at the press, nothing stored.
    const proposal = proposalOf(runCoachTool({ tool: "make_finisher", args: {} }, h, onJam()));
    expect(confirmCoachTool(proposal, h, unsaved)).toMatchObject({ ok: false, line: { key: "coachTools.why.finisher.unsaved" } });
    nothing(h);
  });

  it("a name that is no jam", () => {
    const h = host();
    expect(runCoachTool({ tool: "make_finisher", args: { jam: "polka" } }, h, onJam())).toMatchObject({ ok: false, why: "notFound" });
    nothing(h);
  });

  it("during a Take, in a Session, on another screen", () => {
    const h = host();
    expect(runCoachTool({ tool: "make_finisher", args: {} }, h, toolCtx({ screen: "jam", run: runIn("playing") })).ok).toBe(false);
    expect(runCoachTool({ tool: "make_finisher", args: {} }, host({ session: true }), toolCtx({ screen: "session", run: runIn("ready") })).ok).toBe(false);
    expect(runCoachTool({ tool: "make_finisher", args: { jam: "rock" } }, h, toolCtx({ screen: "beat" })).ok).toBe(false);
    nothing(h);
  });

  it("while a jam take is being written, at the proposal and at the press", () => {
    expect(runCoachTool({ tool: "make_finisher", args: {} }, host({ jamTake: true }), onJam())).toMatchObject({ ok: false, line: { key: "coachTools.why.notNow.take" } });
    let take = false;
    const h = host({}, { jamTakeRunning: () => take });
    const ctx = onJam();
    const proposal = proposalOf(runCoachTool({ tool: "make_finisher", args: {} }, h, ctx));
    take = true;
    expect(confirmCoachTool(proposal, h, ctx)).toMatchObject({ ok: false, line: { key: "coachTools.why.notNow.take" } });
    expect(h.changes().filter((c) => c.member === "makeFinisher")).toEqual([]);
  });

  it("a Take that starts between the proposal and the press", () => {
    const h = host();
    const proposal = proposalOf(runCoachTool({ tool: "make_finisher", args: {} }, h, onJam()));
    expect(confirmCoachTool(proposal, h, toolCtx({ screen: "jam", run: runIn("playing") })).ok).toBe(false);
    expect(h.changes()).toEqual([]);
  });

  it("a jam deleted between the proposal and the press", () => {
    let jams = JAMS;
    const h = host({}, { jams: () => jams });
    const ctx = onJam();
    const proposal = proposalOf(runCoachTool({ tool: "make_finisher", args: {} }, h, ctx));
    jams = JAMS.slice(1);
    expect(confirmCoachTool(proposal, h, ctx).ok).toBe(false);
    expect(h.changes().filter((c) => c.member === "makeFinisher")).toEqual([]);
  });
});
