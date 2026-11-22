// "Make this my finisher" (leg c5a1b): the player's jam as the last block of
// Today's plan. Only on a plan with a finisher slot (twenty minutes), ungraded,
// for the slot's minutes; with none chosen the plan is exactly what it was.
import { describe, expect, it } from "vitest";
import type { PathDoc } from "../paths/format";
import { buildCustomExercise, customPathDoc } from "../paths/custom";
import { FINISHER_MINUTES, PLAN_MINUTES, finisherPlaceOf, finisherSlotOf, isFinisherJam, planSession } from "./planner";
import type { PlannerInput, SessionPlan } from "./planner";
import { FINISHER_SLOT_MINUTES } from "../coach/tools/finisher";
import { ALT, DAY, NOW, SWEEP, ceiling, missed, passed, progress, state, take } from "./testKit";
import type { PlayerProgress } from "./progress";

const BLUES_PACK = import.meta.glob("../paths/packs/blues-pentatonics.json", { eager: true });
const BLUES = (Object.values(BLUES_PACK)[0] as { default: unknown }).default as PathDoc;

const FIN = { jamId: "jam-7", title: "Slow rock in A minor" };
const total = (p: SessionPlan) => p.steps.reduce((sum, s) => sum + s.minutes, 0);
const graded = (p: SessionPlan) => p.steps.filter((s) => s.kind === "exercise").length;

function returning(paths: PathDoc[]): PlayerProgress {
  return progress({
    states: paths.map((path, i) => state({ pathId: path.id, startedAt: NOW - 30 * DAY + i })),
    takes: paths.map((path, i) =>
      take(path.steps[0].exercises[0].id, {
        pathId: path.id,
        stepId: path.steps[0].id,
        startedAt: NOW - (i + 1) * DAY,
        facts: { session: NOW - (i + 1) * DAY, role: "focus", verdict: "belowBar" },
      }),
    ),
  });
}

/** A returning player with a clean tempo on a jam-backed Exercise: the planner's own finisher over the band ends twenty minutes. */
const BAND_FINISHER: PlayerProgress = {
  ...returning([ALT]),
  ceilings: [{ exerciseKey: `${ALT.id}/over-the-band.etude-eighths`, cleanBpm: 90, lastPracticed: NOW - 3 * DAY }],
};

const SCENES: Array<{ name: string; paths: PathDoc[]; progress: PlayerProgress; focused?: boolean }> = [
  { name: "first ever", paths: [ALT], progress: progress({ states: [] }) },
  { name: "one Path, returning", paths: [ALT], progress: progress({ takes: [passed(ALT.steps[0].exercises[0].id, 60)] }) },
  { name: "after a break", paths: [ALT], progress: progress({ takes: [passed(ALT.steps[0].exercises[0].id, 60, 0.87, 20 * DAY)] }) },
  { name: "three Paths", paths: [ALT, SWEEP, BLUES], progress: returning([ALT, SWEEP, BLUES]) },
  { name: "one Path focused", paths: [BLUES], progress: returning([ALT, SWEEP, BLUES]), focused: true },
];

function inputOf(scene: (typeof SCENES)[number], minutes: PlannerInput["minutes"]): PlannerInput {
  return { minutes, now: NOW, paths: scene.paths, progress: scene.progress, ...(scene.focused ? { focused: true } : {}) };
}

describe("the planner with today's finisher (c5a1b)", () => {
  it("the slot's minutes are the tool's (twenty)", () => {
    expect(FINISHER_MINUTES).toBe(FINISHER_SLOT_MINUTES);
  });

  for (const scene of SCENES) {
    it(`${scene.name}: at twenty the jam takes the band's place at the end, or nothing's, and says so`, () => {
      const without = planSession(inputOf(scene, 20));
      const withIt = planSession({ ...inputOf(scene, 20), finisher: FIN });
      expect(total(withIt)).toBe(20);
      const end = without.steps[without.steps.length - 1];
      if (end.kind !== "jam") {
        // A review, the edge block: kept, and the plan says the finisher is not in it.
        expect(withIt.steps).toEqual(without.steps);
        expect(withIt.finisherLeftOut).toEqual({ jam: FIN.title, why: "noSlot" });
        return;
      }
      const last = withIt.steps[withIt.steps.length - 1];
      expect(last).toMatchObject({ kind: "jam", id: "finisher", jamId: FIN.jamId, title: FIN.title, why: { code: "finisherJam", values: { jam: FIN.title } } });
      // Ungraded: no Exercise, no tempo, no path.
      expect(last.kind === "jam" && (last.exerciseId ?? last.pathId ?? last.bpm)).toBeUndefined();
      // Same minutes in the slot, the same total, everything before it unchanged.
      expect(last.minutes).toBe(end.minutes);
      expect(withIt.steps.slice(0, -1)).toEqual(without.steps.slice(0, -1));
      expect(graded(withIt)).toBe(graded(without));
      expect(withIt.finisherLeftOut).toBeUndefined();
    });

    it(`${scene.name}: under twenty the steps are exactly what they were, and "comes at twenty" only when twenty has the slot`, () => {
      // c5a1bc (review H1): the twenty-minute plan is asked, not assumed.
      const atTwenty = finisherSlotOf(planSession(inputOf(scene, 20))) >= 0;
      for (const minutes of PLAN_MINUTES.filter((m) => m < 20)) {
        const withIt = planSession({ ...inputOf(scene, minutes), finisher: FIN });
        const { finisherLeftOut, ...rest } = withIt;
        expect(rest).toEqual(planSession(inputOf(scene, minutes)));
        expect(finisherLeftOut).toEqual({ jam: FIN.title, why: atTwenty ? "minutes" : "noSlot" });
      }
    });

    it(`${scene.name}: no finisher, or null, is the plan as it always was`, () => {
      for (const minutes of PLAN_MINUTES) {
        expect(planSession({ ...inputOf(scene, minutes), finisher: null })).toEqual(planSession(inputOf(scene, minutes)));
      }
    });
  }

  it("with no Paths there is no plan, and no finisher block", () => {
    const plan = planSession({ minutes: 20, now: NOW, paths: [], progress: progress({ states: [] }), finisher: FIN });
    expect(plan.steps).toEqual([]);
  });

  it("the player's chosen exercises are never made room from by it: they keep the plan they had", () => {
    const recipe = { v: 1, shape: "box", root: "A", scale: "minorPentatonic", position: 5, subdivision: "eighths", bars: 3, direction: "upAndBack" } as const;
    const built = buildCustomExercise(recipe);
    if (!built.ok) throw new Error("the recipe does not build");
    const chosen = [{ path: customPathDoc(built.exercise), exercise: built.exercise }];
    for (const scene of [...SCENES, { name: "the band's finisher", paths: [ALT], progress: BAND_FINISHER }]) {
      const without = planSession({ ...inputOf(scene, 20), chosen });
      const plan = planSession({ ...inputOf(scene, 20), chosen, finisher: FIN });
      const { finisherLeftOut, ...rest } = plan;
      // Each chosen exercise is where it was, the total is what was asked.
      expect(plan.steps.filter((s) => s.id.startsWith("mine-")), scene.name).toEqual(without.steps.filter((s) => s.id.startsWith("mine-")));
      expect(total(plan), scene.name).toBe(20);
      if (finisherLeftOut) {
        expect(rest, scene.name).toEqual(without);
        expect(finisherLeftOut, scene.name).toEqual({ jam: FIN.title, why: "noSlot" });
      } else {
        expect(plan.steps.slice(0, -1), scene.name).toEqual(without.steps.slice(0, -1));
        expect(plan.steps.filter(isFinisherJam), scene.name).toHaveLength(1);
      }
    }
  });

  it("the planner's own finisher over the band: the jam takes its place, for its minutes", () => {
    const input: PlannerInput = { minutes: 20, now: NOW, paths: [ALT], progress: BAND_FINISHER };
    const without = planSession(input);
    const end = without.steps[without.steps.length - 1];
    expect(end).toMatchObject({ kind: "jam", id: "finisher", why: { code: "finisher" } });
    const withIt = planSession({ ...input, finisher: FIN });
    expect(withIt.steps.slice(0, -1)).toEqual(without.steps.slice(0, -1));
    expect(withIt.steps[withIt.steps.length - 1]).toEqual({
      kind: "jam",
      id: "finisher",
      title: FIN.title,
      jamId: FIN.jamId,
      minutes: end.minutes,
      why: { code: "finisherJam", values: { jam: FIN.title } },
    });
    expect(finisherSlotOf(withIt)).toBe(withIt.steps.length - 1);
  });

  it("a review due today at the end is kept, and the plan says the finisher is not in it", () => {
    const ids = ALT.steps[0].exercises.map((e) => e.id).slice(0, 3);
    const due = progress({ takes: ids.map((id) => passed(id, 100)), ceilings: ids.map((id) => ceiling(id, 100)) });
    const input: PlannerInput = { minutes: 20, now: NOW, paths: [ALT], progress: due };
    const without = planSession(input);
    const end = without.steps[without.steps.length - 1];
    expect(end.kind === "exercise" && end.role).toBe("review");
    const withIt = planSession({ ...input, finisher: FIN });
    expect(withIt.steps).toEqual(without.steps);
    expect(withIt.finisherLeftOut).toEqual({ jam: FIN.title, why: "noSlot" });
    expect(finisherSlotOf(withIt)).toBe(-1);
  });

  it("the edge block at the end is kept, and the plan says the finisher is not in it", () => {
    const open = ALT.steps[0].exercises[0].id;
    const edge = progress({ takes: [missed(open, 80, 0.8)], ceilings: [ceiling(open, 70)] });
    const input: PlannerInput = { minutes: 20, now: NOW, paths: [ALT], progress: edge };
    const without = planSession(input);
    const end = without.steps[without.steps.length - 1];
    expect(end.kind === "exercise" && end.role).toBe("edge");
    const withIt = planSession({ ...input, finisher: FIN });
    expect(withIt.steps).toEqual(without.steps);
    expect(withIt.finisherLeftOut).toEqual({ jam: FIN.title, why: "noSlot" });
  });

  it("after a break the plain band at the end is the jam", () => {
    const scene = SCENES.find((s) => s.name === "after a break")!;
    const without = planSession(inputOf(scene, 20));
    expect(without.steps[without.steps.length - 1]).toMatchObject({ kind: "jam", id: "jam" });
    const withIt = planSession({ ...inputOf(scene, 20), finisher: FIN });
    expect(withIt.steps[withIt.steps.length - 1]).toMatchObject({ kind: "jam", id: "finisher", jamId: FIN.jamId });
    expect(withIt.steps.slice(0, -1)).toEqual(without.steps.slice(0, -1));
  });

  it("\"5 more minutes\" (a five-minute plan): no finisher, the plan as it was", () => {
    for (const scene of SCENES) {
      const withIt = planSession({ ...inputOf(scene, 5), finisher: FIN });
      expect(withIt.steps.some(isFinisherJam), scene.name).toBe(false);
      expect(withIt.steps, scene.name).toEqual(planSession(inputOf(scene, 5)).steps);
    }
  });
});

// c5a1bc (review H1): "choose 20 minutes to play it" only when the plan at twenty really has the slot.
describe("under twenty: the plan at twenty decides what is said (c5a1bc)", () => {
  const recipe = { v: 1, shape: "box", root: "A", scale: "minorPentatonic", position: 5, subdivision: "eighths", bars: 3, direction: "upAndBack" } as const;
  const built = buildCustomExercise(recipe);
  if (!built.ok) throw new Error("the recipe does not build");
  const chosen = [{ path: customPathDoc(built.exercise), exercise: built.exercise }];
  const band: PlannerInput = { minutes: 15, now: NOW, paths: [ALT], progress: BAND_FINISHER };

  it("the review's scene: one exercise added to today, fifteen minutes: not \"comes at twenty\" (twenty gives the band's place to it)", () => {
    const input: PlannerInput = { ...band, chosen };
    expect(finisherSlotOf(planSession({ ...input, minutes: 20 }))).toBe(-1);
    const { finisherLeftOut, ...rest } = planSession({ ...input, finisher: FIN });
    expect(finisherLeftOut).toEqual({ jam: FIN.title, why: "noSlot" });
    expect(rest).toEqual(planSession(input));
  });

  it("a returning player whose twenty minutes end on a review: not \"comes at twenty\"", () => {
    const ids = ALT.steps[0].exercises.map((e) => e.id).slice(0, 3);
    const due = progress({ takes: ids.map((id) => passed(id, 100)), ceilings: ids.map((id) => ceiling(id, 100)) });
    const input: PlannerInput = { minutes: 15, now: NOW, paths: [ALT], progress: due };
    expect(finisherSlotOf(planSession({ ...input, minutes: 20 }))).toBe(-1);
    expect(planSession({ ...input, finisher: FIN }).finisherLeftOut).toEqual({ jam: FIN.title, why: "noSlot" });
  });

  it("the honest case: twenty ends with the band, so \"comes at twenty\" is said, and choosing twenty plays it", () => {
    expect(planSession({ ...band, finisher: FIN }).finisherLeftOut).toEqual({ jam: FIN.title, why: "minutes" });
    const twenty = planSession({ ...band, minutes: 20, finisher: FIN });
    expect(twenty.finisherLeftOut).toBeUndefined();
    expect(twenty.steps[twenty.steps.length - 1]).toMatchObject({ kind: "jam", jamId: FIN.jamId });
  });

  it("finisherPlaceOf: an empty plan has no place; at twenty or more the plan at twenty is never asked", () => {
    let asked = 0;
    const ask = () => {
      asked += 1;
      return { minutes: 20, steps: [] };
    };
    expect(finisherPlaceOf({ minutes: 15, steps: [] }, ask)).toBe("noSlot");
    expect(finisherPlaceOf({ minutes: 20, steps: [] }, ask)).toBe("noSlot");
    const chosenTookIt = planSession({ minutes: 20, now: NOW, paths: [ALT], progress: BAND_FINISHER, chosen });
    expect(finisherPlaceOf(chosenTookIt, ask)).toBe("noSlot");
    expect(asked).toBe(0);
    const bandPlan = planSession({ ...band, minutes: 20 });
    expect(finisherPlaceOf(bandPlan, ask)).toBe("slot");
  });
});

// c5a1bc (review L-a): the band's finisher was its Path's only block; the jam takes it, and that Path rests today.
describe("a Path whose only block was the band's finisher (c5a1bc)", () => {
  const LEGATO_PACK = import.meta.glob("../paths/packs/legato.json", { eager: true });
  const LEGATO = (Object.values(LEGATO_PACK)[0] as { default: unknown }).default as PathDoc;
  const others = [SWEEP, BLUES, LEGATO];

  it("is named in `skipped`, as every Path with no block today", () => {
    let seen = 0;
    for (let at = 0; at <= others.length; at += 1) {
      const paths = [...others.slice(0, at), ALT, ...others.slice(at)];
      const input: PlannerInput = {
        minutes: 20,
        now: NOW,
        paths,
        progress: { ...returning(paths), ceilings: [{ exerciseKey: `${ALT.id}/over-the-band.etude-eighths`, cleanBpm: 90, lastPracticed: NOW - 3 * DAY }] },
      };
      const without = planSession(input);
      const end = without.steps[without.steps.length - 1];
      if (!(end.kind === "jam" && end.id === "finisher" && end.pathId)) continue;
      const onlyThere = without.steps.filter((s) => "pathId" in s && s.pathId === end.pathId).length === 1;
      if (!onlyThere) continue;
      seen += 1;
      const withIt = planSession({ ...input, finisher: FIN });
      expect(withIt.skipped?.map((s) => s.pathId), `ALT at ${at}`).toContain(end.pathId);
      expect(without.skipped?.map((s) => s.pathId), `ALT at ${at}`).not.toContain(end.pathId);
    }
    // At least one order must make the band's finisher a Path's only block, or this test says nothing.
    expect(seen).toBeGreaterThan(0);
  });
});
