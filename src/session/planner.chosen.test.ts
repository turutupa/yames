// "Add to today" (leg t2e, TOOLS 2.4): the player's own exercises in Today's
// plan. The planner puts them after the warm-up, the minutes still add up, it
// never chooses one by itself, and with none chosen the plan is what it was.
import { describe, expect, it } from "vitest";
import type { PathDoc } from "../paths/format";
import { buildCustomExercise, customPathDoc } from "../paths/custom";
import type { Recipe } from "../paths/custom";
import {
  CHOSEN_MINUTES,
  MAX_GRADED,
  MIN_BLOCK_MINUTES,
  PLAN_MINUTES,
  planSession,
} from "./planner";
import type { ChosenExercise, PlannerInput, SessionPlan } from "./planner";
import { MY_EXERCISES_PATH_ID } from "./myExercises";
import { CHOSEN_TODAY_MAX } from "./chosenToday";
import { ALT, DAY, NOW, SWEEP, ceiling, passed, progress, state, take } from "./testKit";
import type { PlayerProgress } from "./progress";

const BLUES_PACK = import.meta.glob("../paths/packs/blues-pentatonics.json", { eager: true });
const BLUES = (Object.values(BLUES_PACK)[0] as { default: unknown }).default as PathDoc;

const total = (p: SessionPlan) => p.steps.reduce((sum, s) => sum + s.minutes, 0);
const graded = (p: SessionPlan) => p.steps.filter((s) => s.kind === "exercise").length;
const mine = (p: SessionPlan) => p.steps.filter((s) => "pathId" in s && s.pathId === MY_EXERCISES_PATH_ID);

const RECIPES: Recipe[] = [
  { v: 1, shape: "box", root: "A", scale: "minorPentatonic", position: 5, subdivision: "eighths", bars: 3, direction: "upAndBack" },
  { v: 1, shape: "chromatic", position: 5, subdivision: "eighths", bars: 6, direction: "up" },
  { v: 1, shape: "box", root: "E", scale: "minorPentatonic", position: "root", subdivision: "eighths", bars: 3, direction: "upAndBack" },
  { v: 1, shape: "box", root: "G", scale: "minorPentatonic", position: "root", subdivision: "eighths", bars: 3, direction: "upAndBack" },
];

function chosenOf(recipe: Recipe): ChosenExercise {
  const built = buildCustomExercise(recipe);
  if (!built.ok) throw new Error(`does not build: ${JSON.stringify(built.why)}`);
  return { path: customPathDoc(built.exercise), exercise: built.exercise };
}
const CHOSEN = RECIPES.map(chosenOf);

/** The scenes the planner's own tests are built from, as inputs without `chosen`. */
function fixtures(): Array<{ name: string; input: PlannerInput }> {
  const returning = (paths: PathDoc[]): PlayerProgress =>
    progress({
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
  const scenes: Array<{ name: string; paths: PathDoc[]; progress: PlayerProgress; focused?: boolean; ungraded?: boolean }> = [
    { name: "first ever", paths: [ALT], progress: progress({ states: [] }) },
    { name: "one Path, returning", paths: [ALT], progress: progress({ takes: [passed(ALT.steps[0].exercises[0].id, 60)] }) },
    { name: "after a break", paths: [ALT], progress: progress({ takes: [passed(ALT.steps[0].exercises[0].id, 60, 0.87, 20 * DAY)] }) },
    { name: "three Paths", paths: [ALT, SWEEP, BLUES], progress: returning([ALT, SWEEP, BLUES]) },
    { name: "three Paths, ungraded", paths: [ALT, SWEEP, BLUES], progress: returning([ALT, SWEEP, BLUES]), ungraded: true },
    { name: "one Path focused", paths: [BLUES], progress: returning([ALT, SWEEP, BLUES]), focused: true },
    { name: "a new Path beside one played", paths: [ALT, SWEEP], progress: returning([ALT]) },
    { name: "no Paths", paths: [], progress: progress({ states: [] }) },
    // A recap in the warm-up slot (a graded one): the Session's cap binds before the minutes.
    {
      name: "two Paths after a break",
      paths: [ALT, SWEEP],
      progress: progress({
        takes: [
          passed(ALT.steps[0].exercises[0].id, 60, 0.87, 20 * DAY),
          { ...passed(SWEEP.steps[0].exercises[0].id, 60, 0.87, 21 * DAY), pathId: SWEEP.id, stepId: SWEEP.steps[0].id },
        ],
      }),
    },
  ];
  return scenes.flatMap((s) =>
    PLAN_MINUTES.map((minutes) => ({
      name: `${s.name}, ${minutes} min`,
      input: {
        minutes,
        now: NOW,
        paths: s.paths,
        progress: s.progress,
        ...(s.focused ? { focused: true } : {}),
        ...(s.ungraded ? { ungraded: true } : {}),
      },
    })),
  );
}

describe("nothing chosen: the plan as it always was", () => {
  it("absent or empty, every fixture plans byte for byte the same", () => {
    for (const { name, input } of fixtures()) {
      const before = JSON.stringify(planSession(input));
      expect(JSON.stringify(planSession({ ...input, chosen: [] })), name).toBe(before);
      expect(JSON.stringify(planSession({ ...input, chosen: undefined })), name).toBe(before);
    }
  });

  // t2e review L3: the test above compares the new code with itself. This one
  // pins what `planFromPaths` plans for every fixture, taken (pol3b) from the
  // body t2e left untouched, so a change to the old planner shows up here.
  it("absent, every fixture plans what the planner planned before chosen parts existed (snapshot)", () => {
    for (const { name, input } of fixtures()) {
      expect(planSession(input)).toMatchSnapshot(name);
    }
  });

  it("the planner never chooses one by itself, even when one was played yesterday", () => {
    const own = CHOSEN[0].exercise;
    const p = progress({
      takes: [
        take(own.id, { pathId: MY_EXERCISES_PATH_ID, stepId: "my", startedAt: NOW - DAY }),
        passed(ALT.steps[0].exercises[0].id, 60, 0.87, 2 * DAY),
      ],
    });
    for (const minutes of PLAN_MINUTES) {
      expect(mine(planSession({ minutes, now: NOW, paths: [ALT], progress: p }))).toEqual([]);
    }
  });

  it("a block is as long as any block", () => {
    expect(CHOSEN_MINUTES).toBe(MIN_BLOCK_MINUTES);
  });
});

describe("with chosen exercises", () => {
  it("every fixture, one to four chosen: the minutes add up, at most four graded, none lost unsaid", () => {
    for (const { name, input } of fixtures()) {
      for (let n = 1; n <= CHOSEN.length; n += 1) {
        const plan = planSession({ ...input, chosen: CHOSEN.slice(0, n) });
        const label = `${name}, ${n} chosen`;
        expect(total(plan), label).toBe(input.minutes);
        expect(graded(plan), label).toBeLessThanOrEqual(MAX_GRADED);
        expect(mine(plan).length + (plan.chosenLeftOut ?? 0), label).toBe(n);
        expect(plan.minutes, label).toBe(input.minutes);
        for (const step of plan.steps) expect(step.minutes, label).toBeGreaterThan(0);
      }
    }
  });

  it("comes right after the warm-up, says the player chose it, and plays its own Exercise", () => {
    const base = planSession({ minutes: 20, now: NOW, paths: [ALT], progress: progress({ takes: [passed(ALT.steps[0].exercises[0].id, 60)] }) });
    const plan = planSession({
      minutes: 20,
      now: NOW,
      paths: [ALT],
      progress: progress({ takes: [passed(ALT.steps[0].exercises[0].id, 60)] }),
      chosen: [CHOSEN[0]],
    });
    expect(plan.steps[0]).toEqual(base.steps[0]); // the warm-up, untouched
    const part = plan.steps[1];
    expect(part.kind).toBe("exercise");
    if (part.kind !== "exercise") return;
    expect(part).toMatchObject({
      id: "mine-1",
      pathId: MY_EXERCISES_PATH_ID,
      stepId: "my",
      exerciseId: CHOSEN[0].exercise.id,
      minutes: CHOSEN_MINUTES,
      context: { code: "chosenToday", values: {} },
    });
    // The first rung, as any Exercise never played.
    expect(part.bpm).toBe(CHOSEN[0].exercise.tempo.rungs[0].bpm);
    // The lead keeps its place after it.
    expect(plan.steps[2].id).toBe("focus");
    expect(plan.chosenLeftOut).toBeUndefined();
  });

  it("twenty minutes on one Path: the last block makes room first, the lead keeps its time", () => {
    const p = progress({ takes: [passed(ALT.steps[0].exercises[0].id, 60)] });
    const base = planSession({ minutes: 20, now: NOW, paths: [ALT], progress: p });
    const plan = planSession({ minutes: 20, now: NOW, paths: [ALT], progress: p, chosen: [CHOSEN[0]] });
    const lead = (x: SessionPlan) => x.steps.find((s) => s.id === "focus")!;
    // warm-up 2, lead 9, 5, last 4: the last block (4) goes, its extra minute to the lead.
    expect(base.steps.map((s) => s.minutes)).toEqual([2, 9, 5, 4]);
    expect(plan.steps.map((s) => s.minutes)).toEqual([2, 3, 10, 5]);
    expect(lead(plan).exerciseId).toBe(lead(base).exerciseId);
  });

  it("five minutes on a Path: the lead keeps its place, the chosen ones are left out for the minutes (t2eb M3)", () => {
    const p = progress({ takes: [passed(ALT.steps[0].exercises[0].id, 60)] });
    const base = planSession({ minutes: 5, now: NOW, paths: [ALT], progress: p });
    const plan = planSession({ minutes: 5, now: NOW, paths: [ALT], progress: p, chosen: CHOSEN.slice(0, 2) });
    expect(plan.steps).toEqual(base.steps);
    expect(plan.chosenLeftOut).toBe(2);
    expect(plan.chosenLeftOutWhy).toBe("minutes");
    expect(plan.focusPathId).toBe(base.focusPathId);
  });

  it("the lead is never dropped, at any length, in any fixture (one rule, t2eb M3)", () => {
    for (const { name, input } of fixtures()) {
      const base = planSession(input);
      const lead = base.steps.find((s) => s.id === "focus");
      if (!lead || lead.kind !== "exercise") continue;
      for (let n = 1; n <= CHOSEN.length; n += 1) {
        const plan = planSession({ ...input, chosen: CHOSEN.slice(0, n) });
        const kept = plan.steps.find((s) => s.id === "focus");
        expect(kept && kept.kind === "exercise" && kept.exerciseId, `${name}, ${n}`).toBe(lead.exerciseId);
        expect(kept!.minutes, `${name}, ${n}`).toBeGreaterThanOrEqual(MIN_BLOCK_MINUTES);
      }
    }
  });

  it("the limit Add to today shows is what can be planned beside a Path: all of them fit at twenty minutes", () => {
    expect(CHOSEN_TODAY_MAX).toBe(MAX_GRADED - 1);
    const p = progress({ takes: [passed(ALT.steps[0].exercises[0].id, 60)] });
    const plan = planSession({ minutes: 20, now: NOW, paths: [ALT], progress: p, chosen: CHOSEN.slice(0, CHOSEN_TODAY_MAX) });
    expect(mine(plan)).toHaveLength(CHOSEN_TODAY_MAX);
    expect(plan.chosenLeftOut).toBeUndefined();
    // And with a Path, never more than that, whatever is asked.
    for (const { name, input } of fixtures()) {
      if (input.paths.length === 0) continue;
      expect(mine(planSession({ ...input, chosen: CHOSEN })).length, name).toBeLessThanOrEqual(CHOSEN_TODAY_MAX);
    }
  });

  it("the reason said is the true one: 'minutes' only when more minutes fit more, 'graded' when they never do", () => {
    const seen = new Set<string>();
    for (const { name, input } of fixtures()) {
      for (let n = 1; n <= CHOSEN_TODAY_MAX; n += 1) {
        const plan = planSession({ ...input, chosen: CHOSEN.slice(0, n) });
        const label = `${name}, ${n} chosen`;
        expect(plan.chosenLeftOutWhy !== undefined, label).toBe(plan.chosenLeftOut !== undefined);
        if (!plan.chosenLeftOutWhy) continue;
        seen.add(plan.chosenLeftOutWhy);
        const more = PLAN_MINUTES.filter((m) => m > input.minutes).map(
          (minutes) => mine(planSession({ ...input, minutes, chosen: CHOSEN.slice(0, n) })).length,
        );
        if (plan.chosenLeftOutWhy === "minutes") {
          expect(Math.max(...more), label).toBeGreaterThan(mine(plan).length);
        } else {
          for (const fits of more) expect(fits, label).toBeLessThanOrEqual(mine(plan).length);
          expect(plan.chosenPathPlaces, label).toBe(MAX_GRADED - mine(plan).length);
        }
      }
    }
    expect([...seen].sort()).toEqual(["graded", "minutes"]);
  });

  // pol4 (t2e L2): a due review that made room for the chosen ones is counted, for Today to say so.
  it("a due review that goes to make room is counted in chosenReviewsMoved, and only then", () => {
    const ids = ALT.steps[0].exercises.map((e) => e.id);
    // Three passed a day ago: their first review has come (planner.test's scene).
    const p = progress({ takes: ids.slice(0, 3).map((id) => passed(id, 100)), ceilings: ids.slice(0, 3).map((id) => ceiling(id, 100)) });
    const reviews = (x: SessionPlan) => x.steps.filter((s) => s.kind === "exercise" && s.role === "review").length;
    let moved = 0;
    for (const minutes of PLAN_MINUTES) {
      const base = planSession({ minutes, now: NOW, paths: [ALT], progress: p });
      for (let n = 1; n <= CHOSEN.length; n += 1) {
        const plan = planSession({ minutes, now: NOW, paths: [ALT], progress: p, chosen: CHOSEN.slice(0, n) });
        const gone = reviews(base) - reviews(plan);
        expect(plan.chosenReviewsMoved, `${minutes} min, ${n} chosen`).toBe(gone > 0 ? gone : undefined);
        moved += gone;
      }
    }
    expect(moved).toBeGreaterThan(0);
    // Nothing chosen: never said.
    for (const minutes of PLAN_MINUTES) {
      expect(planSession({ minutes, now: NOW, paths: [ALT], progress: p }).chosenReviewsMoved).toBeUndefined();
    }
  });

  it("the same exercise twice is one block", () => {
    const plan = planSession({ minutes: 15, now: NOW, paths: [ALT], progress: progress(), chosen: [CHOSEN[0], CHOSEN[0]] });
    expect(mine(plan)).toHaveLength(1);
    expect(plan.chosenLeftOut).toBeUndefined();
  });

  it("after a break its tempo eases like the rest", () => {
    const own = CHOSEN[1].exercise;
    const rungs = own.tempo.rungs.map((r) => r.bpm);
    const top = rungs[rungs.length - 1];
    const p = progress({
      takes: [
        passed(own.id, top, 0.9, 20 * DAY),
      ].map((t) => ({ ...t, pathId: MY_EXERCISES_PATH_ID, stepId: "my" })),
      ceilings: [{ exerciseKey: `${MY_EXERCISES_PATH_ID}/${own.id}`, cleanBpm: top, lastPracticed: NOW - 20 * DAY }],
    });
    const plan = planSession({ minutes: 10, now: NOW, paths: [ALT], progress: p, chosen: [CHOSEN[1]] });
    expect(plan.mood).toBe("back");
    const part = mine(plan)[0];
    expect(part.kind === "exercise" && part.why.code).toBe("backEased");
  });

  it("with no Paths at all, the chosen ones share the time", () => {
    const plan = planSession({ minutes: 10, now: NOW, paths: [], progress: progress({ states: [] }), chosen: CHOSEN.slice(0, 2) });
    expect(plan.steps.map((s) => [s.id, s.minutes])).toEqual([
      ["mine-1", 3],
      ["mine-2", 7],
    ]);
  });
});
