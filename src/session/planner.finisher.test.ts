// "Make this my finisher" (leg c5a1b): the player's jam as the last block of
// Today's plan. Only on a plan with a finisher slot (twenty minutes), ungraded,
// for the slot's minutes; with none chosen the plan is exactly what it was.
import { describe, expect, it } from "vitest";
import type { PathDoc } from "../paths/format";
import { buildCustomExercise, customPathDoc } from "../paths/custom";
import { FINISHER_MINUTES, PLAN_MINUTES, isFinisherJam, planSession } from "./planner";
import type { PlannerInput, SessionPlan } from "./planner";
import { FINISHER_SLOT_MINUTES } from "../coach/tools/finisher";
import { ALT, DAY, NOW, SWEEP, passed, progress, state, take } from "./testKit";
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
    it(`${scene.name}: at twenty the last block is the jam, ungraded, for the slot's minutes`, () => {
      const without = planSession(inputOf(scene, 20));
      const withIt = planSession({ ...inputOf(scene, 20), finisher: FIN });
      const last = withIt.steps[withIt.steps.length - 1];
      expect(last).toMatchObject({ kind: "jam", id: "finisher", jamId: FIN.jamId, title: FIN.title, why: { code: "finisherJam", values: { jam: FIN.title } } });
      // Ungraded: no Exercise, no tempo, no path.
      expect(last.kind === "jam" && (last.exerciseId ?? last.pathId ?? last.bpm)).toBeUndefined();
      // Same minutes in the slot, the same total, everything before it unchanged.
      expect(last.minutes).toBe(without.steps[without.steps.length - 1].minutes);
      expect(total(withIt)).toBe(20);
      expect(withIt.steps.slice(0, -1)).toEqual(without.steps.slice(0, -1));
      expect(graded(withIt)).toBeLessThanOrEqual(graded(without));
    });

    it(`${scene.name}: under twenty the plan is exactly what it was`, () => {
      for (const minutes of PLAN_MINUTES.filter((m) => m < 20)) {
        expect(planSession({ ...inputOf(scene, minutes), finisher: FIN })).toEqual(planSession(inputOf(scene, minutes)));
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

  it("the player's chosen exercises make room around it, never from it", () => {
    const recipe = { v: 1, shape: "box", root: "A", scale: "minorPentatonic", position: 5, subdivision: "eighths", bars: 3, direction: "upAndBack" } as const;
    const built = buildCustomExercise(recipe);
    if (!built.ok) throw new Error("the recipe does not build");
    const chosen = [{ path: customPathDoc(built.exercise), exercise: built.exercise }];
    for (const scene of SCENES) {
      const plan = planSession({ ...inputOf(scene, 20), chosen, finisher: FIN });
      expect(plan.steps.filter(isFinisherJam), scene.name).toHaveLength(1);
      expect(plan.steps[plan.steps.length - 1].id, scene.name).toBe("finisher");
      expect(total(plan), scene.name).toBe(20);
    }
  });
});
