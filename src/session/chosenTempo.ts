/**
 * The tempo the player set, remembered per Exercise (w3-attempt, design §3).
 *
 * Moving the tempo with the stepper (its keys, the pedal's double tap, Ask's
 * "Slower") on an ordinary Exercise step stores it here, so the Exercise
 * starts there next time: on Today's plan and from its Step's "Play this".
 * Only until a whole Take is played on it: once a saved Take is newer than
 * the choice, the planner's own rules start from that Take again, as they
 * always have. Never for Test out, a review, a benchmark, placement or Find
 * my edge (`learnsBelowLadder`), whose tempo is theirs.
 *
 * A small map in `localStorage` (id → bpm and when), by `chosenKeyId` like the
 * key chosen for an Exercise (`CHOSEN_KEYS_KEY`). Synchronous, so the coach's
 * `play_exercise` can say the same tempo the Step page will start at. Pure
 * apart from the two storage calls, which take the storage as an argument.
 */
import type { Exercise } from "../paths/format";
import { lastCaughtTake, takesOf } from "./progress";
import type { PlayerProgress } from "./progress";
import type { PlanStep, SessionPlan } from "./planner";
import { learnsBelowLadder } from "./runner";
import { chosenKeyId } from "./variants";

export const CHOSEN_TEMPOS_KEY = "session.chosenTempos";

export type ChosenTempo = { bpm: number; at: number };
/** By `chosenKeyId(pathId, exerciseId)`. */
export type ChosenTempos = Record<string, ChosenTempo>;

/** The id an Exercise's tempo is kept by: the same as its chosen key's. */
export const chosenTempoId = chosenKeyId;

/** A stored map, read leniently: anything that is not a whole entry is left out. */
export function readChosenTempos(saved: unknown): ChosenTempos {
  if (!saved || typeof saved !== "object" || Array.isArray(saved)) return {};
  const out: ChosenTempos = {};
  for (const [id, entry] of Object.entries(saved as Record<string, unknown>)) {
    if (!entry || typeof entry !== "object") continue;
    const { bpm, at } = entry as { bpm?: unknown; at?: unknown };
    if (typeof bpm !== "number" || !Number.isFinite(bpm) || bpm <= 0) continue;
    if (typeof at !== "number" || !Number.isFinite(at)) continue;
    out[id] = { bpm, at };
  }
  return out;
}

/** The map with this Exercise's tempo set, as of `at`. */
export function withChosenTempo(store: ChosenTempos, id: string, bpm: number, at: number): ChosenTempos {
  return { ...store, [id]: { bpm, at } };
}

/** The storage this lives in: `window.localStorage` in the app, a stand-in in tests. */
export type TempoStorage = Pick<Storage, "getItem" | "setItem">;

function defaultStorage(): TempoStorage | null {
  try {
    return typeof window === "undefined" ? null : (window.localStorage ?? null);
  } catch {
    return null;
  }
}

export function loadChosenTempos(storage: TempoStorage | null = defaultStorage()): ChosenTempos {
  if (!storage) return {};
  try {
    const text = storage.getItem(CHOSEN_TEMPOS_KEY);
    return text ? readChosenTempos(JSON.parse(text)) : {};
  } catch {
    return {};
  }
}

export function saveChosenTempos(store: ChosenTempos, storage: TempoStorage | null = defaultStorage()): void {
  if (!storage) return;
  try {
    storage.setItem(CHOSEN_TEMPOS_KEY, JSON.stringify(store));
  } catch {
    // A full or refused storage loses the choice, never the Session.
  }
}

/**
 * The tempo this Exercise starts at because the player set it: the stored one,
 * while no saved Take on it is newer. Null when there is none, or a whole Take
 * has been played since (the planner goes on from that Take).
 */
export function rememberedTempoFor(
  store: ChosenTempos,
  progress: PlayerProgress,
  pathId: string,
  exerciseId: string,
): number | null {
  const entry = store[chosenTempoId(pathId, exerciseId)];
  if (!entry) return null;
  const latest = takesOf(progress, pathId, exerciseId)[0];
  if (latest && latest.startedAt >= entry.at) return null;
  return entry.bpm;
}

/**
 * Where an Exercise played from its Step page starts: a tempo the player set
 * and has not played a whole Take at since; else the last Take heard on it;
 * else its first rung, else 60. The Step page's Play this and the coach's
 * `play_exercise` both read this.
 */
export function playStartTempo(
  progress: PlayerProgress,
  pathId: string,
  exercise: Exercise,
  store: ChosenTempos,
): { bpm: number; remembered: number | null } {
  const remembered = rememberedTempoFor(store, progress, pathId, exercise.id);
  const bpm = remembered ?? lastCaughtTake(takesOf(progress, pathId, exercise.id))?.bpm ?? exercise.tempo.rungs[0]?.bpm ?? 60;
  return { bpm, remembered };
}

/** A step of a plan, at the tempo the player set for it, when that applies. */
export function withRememberedTempo(step: PlanStep, store: ChosenTempos, progress: PlayerProgress): PlanStep {
  if (step.kind !== "exercise" || !learnsBelowLadder(step)) return step;
  const bpm = rememberedTempoFor(store, progress, step.pathId, step.exerciseId);
  if (bpm === null) return step;
  if (step.rememberedBpm === bpm && step.bpm === bpm) return step;
  // The planner chose the same: its reason stays true. Otherwise its reason
  // was about a tempo this step no longer plays, and the player's is said.
  if (step.bpm === bpm) return { ...step, rememberedBpm: bpm };
  return { ...step, bpm, rememberedBpm: bpm, why: { code: "yourTempo", values: { exercise: step.title, bpm } } };
}

/**
 * Today's plan with the tempos the player set (`withRememberedTempo` on every
 * step). The same plan object when nothing applies, so a memo downstream holds.
 */
export function withRememberedTempos(plan: SessionPlan, store: ChosenTempos, progress: PlayerProgress): SessionPlan {
  if (Object.keys(store).length === 0) return plan;
  let changed = false;
  const steps = plan.steps.map((step) => {
    const next = withRememberedTempo(step, store, progress);
    if (next !== step) changed = true;
    return next;
  });
  return changed ? { ...plan, steps } : plan;
}
