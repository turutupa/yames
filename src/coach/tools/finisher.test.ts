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

const JAMS = [
  { id: "j1", name: "Slow blues" },
  { id: "j2", name: "Rock in E" },
];
const onJam = (id = "j1") => toolCtx({ screen: "jam", jam: { jam: { id, name: JAMS.find((j) => j.id === id)?.name ?? "Draft" } as Jam } });

function host(
  opts: { view?: "jam" | "today"; today?: FinisherNow | null | "notWiredYet"; minutes?: 5 | 10 | 15 | 20; made?: FinisherMade; jamTake?: boolean; session?: boolean } = {},
  over: Partial<CoachToolHost> = {},
) {
  return fakeHost(
    { view: opts.view ?? "jam", session: opts.session },
    {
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

  it("while the key is unread, proposes without saying what it replaces (the press reads it first)", () => {
    const h = host({ today: "notWiredYet" });
    expect(proposalOf(runCoachTool({ tool: "make_finisher", args: {} }, h, onJam())).line.key).toBe("coachTools.propose.makeFinisher");
  });

  it("a plan too short for a finisher says so in the receipt", async () => {
    const h = host({ minutes: 15 });
    const ctx = onJam();
    const result = done(confirmCoachTool(proposalOf(runCoachTool({ tool: "make_finisher", args: {} }, h, ctx)), h, ctx));
    expect(await result.later).toEqual({ key: "coachTools.receipt.makeFinisherShort", values: { jam: "Slow blues", minutes: 15, slot: 20 } });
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

  it("no jam named and none on screen (Today), or an unsaved one", () => {
    const h = host({ view: "today" });
    expect(runCoachTool({ tool: "make_finisher", args: {} }, h, toolCtx({ screen: "today" }))).toMatchObject({ ok: false, line: { key: "coachTools.why.finisher.noJam" } });
    expect(runCoachTool({ tool: "make_finisher", args: {} }, h, onJam("draft"))).toMatchObject({ ok: false, line: { key: "coachTools.why.finisher.noJam" } });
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
