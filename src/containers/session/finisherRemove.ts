/**
 * Today's "Remove from today" for today's finisher (leg fin1; the relay's
 * answer 3, 2026-11-21): one press clears the finisher the player chose with
 * "Make this my finisher" for today, at once, and the plan is the planner's
 * own again. The receipt says so with Undo for `REMOVE_UNDO_MS` (the same ten
 * seconds as the finisher's own receipt, `askTools.UNDO_MS`); Undo puts the
 * record back exactly, and only while nothing was written to the key since.
 *
 * An app button, not a tool: nothing here is in the registry, the catalogue,
 * the grammar or the command tables. The jam itself is never touched; the
 * only thing written is the `coach.finisher` key, through
 * `finisherToday.clearFinisherToday` / `undoFinisherPress` (one queue, load
 * before write, never over an unreadable key). Today shows the button only
 * outside a Session (`TodayView`: the run's phase is idle), and nothing here
 * runs without a press.
 */
import { clearFinisherToday, finisherPressHolds, undoFinisherPress } from "../../session/finisherToday";

/** As long as every other reversible one-step change's Undo (`askTools.UNDO_MS`). */
export const REMOVE_UNDO_MS = 10_000;

/** A line to say: a translation key and its values. */
export type RemoveLine = { key: string; values: Readonly<Record<string, string | number>> };

export type FinisherRemoval =
  /** The press (or its Undo) is with the store: nothing to show yet, a second press is not one. */
  | { state: "settling"; jamId: string }
  /** Removed: the receipt, with Undo until `until` while the press still stands. */
  | { state: "live"; jamId: string; title: string; token: string; until: number }
  /** Nothing more to press: a refusal, or what the Undo came to, said until `until`. */
  | { state: "said"; jamId: string; said: RemoveLine; until: number };

let record: FinisherRemoval | null = null;
let presses = 0;
const listeners = new Set<() => void>();

function tell(next: FinisherRemoval | null): void {
  record = next;
  for (const fn of [...listeners]) fn();
}

export function subscribeFinisherRemoval(fn: () => void): () => void {
  listeners.add(fn);
  return () => {
    listeners.delete(fn);
  };
}

export function finisherRemovalNow(): FinisherRemoval | null {
  return record;
}

const say = (jamId: string, key: string, now: () => number, values: Record<string, string | number> = {}) =>
  tell({ state: "said", jamId, said: { key, values }, until: now() + REMOVE_UNDO_MS });

/**
 * The press on "Remove from today" for the finisher `jamId` (named `title`).
 * `day` is the plan's clock (the Session runner's `todayNow`): the day the
 * finisher is for. Returns the store's promise, for tests.
 */
export function pressRemoveFinisher(
  finisher: { jamId: string; title: string },
  day: number,
  now: () => number = Date.now,
): Promise<void> {
  if (record?.state === "settling") return Promise.resolve();
  const { jamId, title } = finisher;
  presses += 1;
  const token = `remove-${now()}-${presses}`;
  tell({ state: "settling", jamId });
  return clearFinisherToday(jamId, token, day).then(
    (outcome) => {
      if (outcome === "saved") tell({ state: "live", jamId, title, token, until: now() + REMOVE_UNDO_MS });
      // Not today's finisher any more (changed elsewhere since the row was drawn): nothing was done, nothing to say.
      else if (outcome === "unchanged") tell(null);
      else say(jamId, `coachTools.why.finisher.${outcome}`, now);
    },
    () => say(jamId, "coachTools.why.finisher.failed", now),
  );
}

/** Whether the receipt's Undo is offered at `now`: in its time, and nothing written to the key since the press. */
export function removalUndoLive(r: FinisherRemoval | null, now: number): boolean {
  return !!r && r.state === "live" && now < r.until && finisherPressHolds(r.token);
}

/**
 * What Today shows for the record at `now`: the receipt (with or without its
 * Undo), a said line, or nothing. A receipt whose press no longer stands (the
 * key changed since) is not shown: it would be about a finisher that is not
 * today's any more.
 */
export function removalShown(
  r: FinisherRemoval | null,
  now: number,
): { kind: "receipt"; title: string; undo: boolean } | { kind: "said"; said: RemoveLine } | null {
  if (!r || r.state === "settling" || now >= r.until) return null;
  if (r.state === "said") return { kind: "said", said: r.said };
  if (!finisherPressHolds(r.token)) return null;
  return { kind: "receipt", title: r.title, undo: true };
}

/** The press on the receipt's Undo. Returns the store's promise, for tests. */
export function pressRemoveUndo(now: () => number = Date.now): Promise<void> {
  const r = record;
  if (!r || r.state !== "live" || !removalUndoLive(r, now())) return Promise.resolve();
  tell({ state: "settling", jamId: r.jamId });
  return undoFinisherPress(r.token).then(
    (outcome) =>
      outcome === "undone"
        ? say(r.jamId, "coachTools.receipt.undoMakeFinisher", now)
        : say(r.jamId, `coachTools.why.finisher.undo.${outcome}`, now),
    () => say(r.jamId, "coachTools.why.finisher.undo.failed", now),
  );
}

/** Tests only. */
export function resetFinisherRemovalForTests(): void {
  record = null;
  presses = 0;
  listeners.clear();
}
