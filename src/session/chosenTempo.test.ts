/**
 * The remembered tempo (w3-attempt, design §3): set with the stepper, it is
 * where the Exercise starts next time, until a whole Take is saved after it.
 */
import { describe, expect, it } from "vitest";
import {
  CHOSEN_TEMPOS_KEY,
  chosenTempoId,
  loadChosenTempos,
  playStartTempo,
  readChosenTempos,
  rememberedTempoFor,
  saveChosenTempos,
  withChosenTempo,
  withRememberedTempos,
} from "./chosenTempo";
import type { ExerciseRole, PlanStep, SessionPlan } from "./planner";
import { ALT, DAY, NOW, missed, progress } from "./testKit";

const EX = ALT.steps[0].exercises[0];
const ID = chosenTempoId(ALT.id, EX.id);

function step(role: ExerciseRole, bpm = 80): PlanStep {
  return {
    kind: "exercise",
    id: role,
    role,
    pathId: ALT.id,
    stepId: ALT.steps[0].id,
    exerciseId: EX.id,
    title: EX.title,
    bpm,
    minutes: 4,
    variantSeed: null,
    why: { code: "climb", values: { exercise: EX.title, bpm: 70, next: 80 } },
  };
}

const plan = (...steps: PlanStep[]): SessionPlan => ({ minutes: 10, mood: "returning", daysAway: null, steps });

function memoryStorage() {
  const map = new Map<string, string>();
  return {
    getItem: (k: string) => map.get(k) ?? null,
    setItem: (k: string, v: string) => void map.set(k, v),
    map,
  };
}

describe("the store", () => {
  it("reads leniently: only whole entries", () => {
    expect(readChosenTempos(null)).toEqual({});
    expect(readChosenTempos([1])).toEqual({});
    expect(
      readChosenTempos({ a: { bpm: 60, at: 5 }, b: { bpm: "60", at: 5 }, c: { bpm: 60 }, d: null, e: { bpm: -1, at: 1 } }),
    ).toEqual({ a: { bpm: 60, at: 5 } });
  });

  it("round-trips through its storage, under its key", () => {
    const storage = memoryStorage();
    const store = withChosenTempo({}, ID, 65, NOW);
    saveChosenTempos(store, storage);
    expect(JSON.parse(storage.map.get(CHOSEN_TEMPOS_KEY)!)).toEqual({ [ID]: { bpm: 65, at: NOW } });
    expect(loadChosenTempos(storage)).toEqual(store);
    // Unreadable text reads as nothing chosen.
    storage.setItem(CHOSEN_TEMPOS_KEY, "{not json");
    expect(loadChosenTempos(storage)).toEqual({});
    expect(loadChosenTempos(null)).toEqual({});
  });
});

describe("newer than the last whole Take", () => {
  const store = withChosenTempo({}, ID, 60, NOW - DAY);

  it("applies with no Take on it, or only older ones", () => {
    expect(rememberedTempoFor(store, progress(), ALT.id, EX.id)).toBe(60);
    const older = progress({ takes: [missed(EX.id, 80, 0.8, 2 * DAY)] });
    expect(rememberedTempoFor(store, older, ALT.id, EX.id)).toBe(60);
  });

  it("a whole Take saved after it: the planner's rules again", () => {
    const newer = progress({ takes: [missed(EX.id, 60, 0.8, DAY / 2)] });
    expect(rememberedTempoFor(store, newer, ALT.id, EX.id)).toBeNull();
  });

  it("another Exercise's choice is not this one's", () => {
    expect(rememberedTempoFor(store, progress(), ALT.id, "other.exercise")).toBeNull();
  });

  it("Play this starts there, and at the last Take heard otherwise", () => {
    expect(playStartTempo(progress(), ALT.id, EX, store)).toEqual({ bpm: 60, remembered: 60 });
    const newer = progress({ takes: [missed(EX.id, 70, 0.8, DAY / 2)] });
    expect(playStartTempo(newer, ALT.id, EX, store)).toEqual({ bpm: 70, remembered: null });
    expect(playStartTempo(progress(), ALT.id, EX, {})).toEqual({ bpm: EX.tempo.rungs[0].bpm, remembered: null });
  });
});

describe("withRememberedTempos", () => {
  const store = withChosenTempo({}, ID, 60, NOW - DAY);

  it("an ordinary step starts at the tempo set, and says so", () => {
    for (const role of ["focus", "next", "recap"] as const) {
      const out = withRememberedTempos(plan(step(role)), store, progress()).steps[0];
      expect(out).toMatchObject({ bpm: 60, rememberedBpm: 60, why: { code: "yourTempo", values: { exercise: EX.title, bpm: 60 } } });
    }
  });

  it.each(["test", "review", "benchmark", "placement", "edge"] as const)("a %s keeps its own tempo", (role) => {
    const p = plan(step(role));
    expect(withRememberedTempos(p, store, progress())).toBe(p);
  });

  it("not once a whole Take is newer; nothing stored: the same plan", () => {
    const p = plan(step("focus"));
    const newer = progress({ takes: [missed(EX.id, 80, 0.8, DAY / 2)] });
    expect(withRememberedTempos(p, store, newer)).toBe(p);
    expect(withRememberedTempos(p, {}, progress())).toBe(p);
  });

  it("the planner chose the same tempo: its reason stays", () => {
    const out = withRememberedTempos(plan(step("focus", 60)), store, progress()).steps[0];
    expect(out).toMatchObject({ bpm: 60, rememberedBpm: 60, why: { code: "climb" } });
  });

  it("is idempotent: Today's plan and the run's are the same", () => {
    const once = withRememberedTempos(plan(step("focus")), store, progress());
    expect(withRememberedTempos(once, store, progress())).toBe(once);
  });
});
