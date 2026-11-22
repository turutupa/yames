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
import { dayKey } from "../../session/swap";

/** As long as every other reversible one-step change's Undo (`askTools.UNDO_MS`). */
export const REMOVE_UNDO_MS = 10_000;

/** A line to say: a translation key and its values. */
export type RemoveLine = { key: string; values: Readonly<Record<string, string | number>> };

export type FinisherRemoval =
  /** The press (or its Undo) is with the store: nothing to show yet, a second press is not one. */
  | { state: "settling"; jamId: string }
  /** Removed: the receipt, with Undo until `until` while the press still stands. `day`: the press's (review L1). */
  | { state: "live"; jamId: string; title: string; token: string; until: number; day: string }
  /** Nothing more to press: a refusal, or what the Undo came to, said until `until` on the day `day`. */
  | { state: "said"; jamId: string; said: RemoveLine; until: number; day: string };

let record: FinisherRemoval | null = null;
let presses = 0;
/** Each trip to the store (a press or its Undo), and the one whose answer Today was left before (review L1). */
let trips = 0;
let forgotten = 0;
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

const say = (jamId: string, key: string, now: () => number, values: Record<string, string | number> = {}) => {
  const at = now();
  tell({ state: "said", jamId, said: { key, values }, until: at + REMOVE_UNDO_MS, day: dayKey(at) });
};

/**
 * Whether a press (or its Undo) is with the store right now. Today's plan is
 * about to change under it, so no Session starts from Today meanwhile (review
 * M1: `useSessionRun`'s `startToday` / `startTodayAt` read this, and Today's
 * Start buttons are disabled by it).
 */
export function finisherRemovalSettling(): boolean {
  return record?.state === "settling";
}

/**
 * How long a trip may hold Today's starts (fin1b review L-a). A store call
 * that never answers would otherwise hold them until a restart. At the bound
 * the hold is let go and nothing is said: the write may still land, so
 * "failed" would not be true.
 */
export const REMOVE_SETTLE_MAX_MS = 5_000;

/**
 * One trip to the store: the record settles, then `answer` says what came of
 * it, unless Today was left meanwhile (`forgetFinisherRemoval`): the write
 * goes on, and there is nothing to show. Past `REMOVE_SETTLE_MAX_MS` the
 * record is let go the same way (the plan follows the key by itself if the
 * write lands); a late answer is shown only through `late`, and only while it
 * is still this trip's, Today was not left and nothing is shown since.
 */
function trip<T>(
  jamId: string,
  work: () => Promise<T>,
  answer: (v: T) => void,
  failed: () => void,
  late: (v: T) => void = () => {},
): Promise<void> {
  trips += 1;
  const mine = trips;
  tell({ state: "settling", jamId });
  const left = () => forgotten === mine;
  let over = false;
  if (bound !== null) clearTimeout(bound);
  const timer = setTimeout(() => {
    if (bound === timer) bound = null;
    if (trips !== mine || record?.state !== "settling") return;
    over = true;
    tell(null);
  }, REMOVE_SETTLE_MAX_MS);
  bound = timer;
  const settle = (then: () => void, lateThen: () => void = () => {}) => {
    clearTimeout(timer);
    if (bound === timer) bound = null;
    if (over) {
      if (trips === mine && !left() && record === null) lateThen();
      return;
    }
    if (left()) tell(null);
    else then();
  };
  return work().then(
    (v) => settle(() => answer(v), () => late(v)),
    () => settle(failed),
  );
}
/** The pending trip's bound, cleared by a later trip and by the test reset (review LOW 4). */
let bound: ReturnType<typeof setTimeout> | null = null;

/**
 * The press on "Remove from today" for the finisher `jamId` (named `title`).
 * `day` is the plan's clock (the Session runner's `todayNow`): the day the
 * finisher is for. `held` is read at the press (review M1): a Session open or
 * starting refuses it, as `make_finisher` reads `sessionActive()` at commit.
 * Returns the store's promise, for tests.
 */
export function pressRemoveFinisher(
  finisher: { jamId: string; title: string },
  day: number,
  now: () => number = Date.now,
  held: () => boolean = () => false,
): Promise<void> {
  if (record?.state === "settling" || held()) return Promise.resolve();
  const { jamId, title } = finisher;
  presses += 1;
  const token = `remove-${now()}-${presses}`;
  return trip(
    jamId,
    () => clearFinisherToday(jamId, token, day),
    (outcome) => {
      const at = now();
      if (outcome === "saved") tell({ state: "live", jamId, title, token, until: at + REMOVE_UNDO_MS, day: dayKey(at) });
      // Not today's finisher any more (changed elsewhere since the row was drawn): nothing was done, nothing to say.
      else if (outcome === "unchanged") tell(null);
      else say(jamId, `coachTools.why.finisher.${outcome}`, now);
    },
    () => say(jamId, "coachTools.why.finisher.failed", now),
    // Landed after the hold was let go (review LOW 1): the press still gets its
    // receipt and Undo, which `removalUndoLive` keeps honest. Nothing else late is said.
    (outcome) => {
      if (outcome !== "saved") return;
      const at = now();
      tell({ state: "live", jamId, title, token, until: at + REMOVE_UNDO_MS, day: dayKey(at) });
    },
  );
}

/**
 * Today was left (review L1): the receipt does not wait for the player's
 * return. A trip still with the store is not cancelled; its answer is just
 * not shown.
 */
export function forgetFinisherRemoval(): void {
  // Nothing shown: a trip let go at the bound may still answer; its late
  // receipt is not for a Today that was left (pol5).
  if (!record) forgotten = trips;
  else if (record.state === "settling") forgotten = trips;
  else tell(null);
}

/** Whether the receipt's Undo is offered at `now`: on the press's day, in its time, and nothing written to the key since the press. */
export function removalUndoLive(r: FinisherRemoval | null, now: number): boolean {
  return !!r && r.state === "live" && r.day === dayKey(now) && now < r.until && finisherPressHolds(r.token);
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
  // Another day's (review L1): about a plan that is not today's any more.
  if (!r || r.state === "settling" || now >= r.until || r.day !== dayKey(now)) return null;
  if (r.state === "said") return { kind: "said", said: r.said };
  if (!finisherPressHolds(r.token)) return null;
  return { kind: "receipt", title: r.title, undo: true };
}

/** The press on the receipt's Undo. Returns the store's promise, for tests. */
export function pressRemoveUndo(now: () => number = Date.now): Promise<void> {
  const r = record;
  const at = now();
  if (!r || r.state !== "live") return Promise.resolve();
  // Review L2: on another day the record would come back as yesterday's, in no plan; the receipt goes, nothing written.
  if (r.day !== dayKey(at)) {
    tell(null);
    return Promise.resolve();
  }
  if (!removalUndoLive(r, at)) return Promise.resolve();
  return trip(
    r.jamId,
    () => undoFinisherPress(r.token),
    (outcome) =>
      outcome === "undone"
        ? say(r.jamId, "coachTools.receipt.undoMakeFinisher", now)
        : say(r.jamId, `coachTools.why.finisher.undo.${outcome}`, now),
    () => say(r.jamId, "coachTools.why.finisher.undo.failed", now),
    // Landed after the hold was let go (pol5 review 2, LOW 3): the row came back,
    // so its line is said, under the same conditions as the Remove's late receipt.
    (outcome) => {
      if (outcome === "undone") say(r.jamId, "coachTools.receipt.undoMakeFinisher", now);
    },
  );
}

/** Tests only. */
export function resetFinisherRemovalForTests(): void {
  record = null;
  presses = 0;
  trips = 0;
  forgotten = 0;
  if (bound !== null) clearTimeout(bound);
  bound = null;
  listeners.clear();
}
