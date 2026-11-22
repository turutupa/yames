/**
 * "Hear it" (leg hear1) holds the engine's song slot from the press until its
 * own `clearSong` has answered.
 *
 * The preview of an Exercise plays outside a Session through the same sends
 * as the Session's Watch demo (`loadSong`, `setPlaying`, `clearSong`), but not
 * through the Session's queue: it has none to join. A player who presses it
 * and at once opens a Session or Songs could have the preview's `load_song`
 * (an async command) or its `clear_song` land after that screen's own load,
 * and lose it. So the two other writers of the song slot outside a jam (the
 * Session's prepare, Songs' load) wait here first. With no hold out it
 * resolves at once.
 *
 * Module state, not React state, as `songs/scheduleHold.ts`: the hold has to
 * outlive the screen that took it.
 *
 * Every other starter claims it in `ipc.ts` (hear1b, review M1): a preview's
 * late `load_song` takes the jam's table away, switches a ramp off and spends
 * a count-in, and nothing can undo that once it has landed. So each wrapper
 * whose command a late load or clear would spoil (`setPlaying(true)`,
 * `togglePlayback`, the ramp's starts, `armCountIn`, `set_jam`, `loadSong`,
 * `setSongRange`) asks `hearClaim()` first: with no hold out it answers
 * `null` and the send leaves in the same tick as ever; with one out the
 * preview is told to let go and the send waits for its clear.
 */

/**
 * A backstop only, for a load that never answers: the preview lets go within
 * `HEAR_LET_GO_MS` of a stop; when its own `load_song` was still unanswered at
 * the stop it lets go when that load answers and has been cleared, and not on
 * a short timer (hear1d, review M1: a starter waits for a slow load rather
 * than receive the preview's song), `HEAR_LOAD_BACKSTOP_MS` (14 s) at most.
 * Kept above the latter.
 */
export const HEAR_FREE_CAP_MS = 15_000;

let holds = 0;
const listeners = new Set<() => void>();
const claimers = new Set<() => void>();
/** The preview's own sends are being made: a claim from them is not a claim. */
let own = 0;
/**
 * The latest claim still waiting (hear1c, review H1): a Stop that pairs with a
 * held Start waits on it, so it cannot overtake the Start. `null` when none
 * waits, which is the normal case: the Stop then leaves in the same tick.
 */
let pendingClaim: Promise<void> | null = null;
/** Songs loaded by anyone but the preview (`ipc.ts`'s `loadSong`): a late preview load clears only if none (M1). */
let foreignLoads = 0;
/**
 * Of those, the ones sent and not answered yet (hear1d, review M3): one could
 * land after a preview's own load and take its slot, so no preview starts
 * while this is not zero.
 */
let foreignInFlight = 0;
const loadWatchers = new Set<() => void>();
/** Claims a later `setPlaying(false)` waited on (hear1d, review L1): their Start is not sent. */
let stoppedClaims = new WeakSet<Promise<void>>();
/** Bumped by the tests' reset, so a release from an earlier test cannot let go of a later one's hold. */
let epoch = 0;
/**
 * Every call made to wait (a claim, or a Stop on a pending claim), counted
 * (pol3b, hear1d review L-a): `ipc.ts`'s `togglePlayback` merges a second
 * toggle into one still waiting only when nothing else was made to wait
 * between them. Never read with nothing held.
 */
let heldCalls = 0;

/** The tests' reset count (`epoch`): `ipc.ts`'s waiting toggle belongs to one of them. */
export function hearEpoch(): number {
  return epoch;
}

/** How many calls have been made to wait so far (`heldCalls`). */
export function heldCallsMade(): number {
  return heldCalls;
}

/** Whether a preview is on (or still letting go of) the engine. */
export function hearHeld(): boolean {
  return holds > 0;
}

/** Take a hold. Returns its release, safe to call more than once. */
export function holdHear(): () => void {
  holds += 1;
  let released = false;
  const at = epoch;
  return () => {
    if (released || at !== epoch) return;
    released = true;
    holds = Math.max(0, holds - 1);
    if (holds > 0) return;
    for (const fn of [...listeners]) fn();
  };
}

/** Resolves once no preview holds the engine: at once when none does. `capMs` guards a hold that never went. */
export function whenHearFree(capMs = HEAR_FREE_CAP_MS): Promise<void> {
  if (!hearHeld()) return Promise.resolve();
  return new Promise<void>((resolve) => {
    const done = () => {
      clearTimeout(timer);
      listeners.delete(done);
      resolve();
    };
    const timer = setTimeout(done, capMs);
    listeners.add(done);
  });
}

/** The preview listens here: someone else wants the engine, let go now. */
export function onHearClaimed(fn: () => void): () => void {
  claimers.add(fn);
  return () => {
    claimers.delete(fn);
  };
}

/**
 * Called by a starter in `ipc.ts` before its send. `null` (send now, same
 * tick) when no preview holds the engine or the call is the preview's own;
 * otherwise the preview is asked to let go and the promise is its release.
 */
export function hearClaim(): Promise<void> | null {
  if (holds === 0 || own > 0) return null;
  for (const fn of [...claimers]) {
    // A throwing preview must not cost the starter its send (review L3).
    try {
      fn();
    } catch (err) {
      console.warn("[yames] a Hear it preview failed to let go", err);
    }
  }
  const wait = whenHearFree();
  pendingClaim = wait;
  heldCalls += 1;
  // Registered before the starter's own `await`, so it runs first; the Stops
  // that waited on `wait` run after the starter (same promise, FIFO).
  void wait.then(() => {
    if (pendingClaim === wait) pendingClaim = null;
  });
  return wait;
}

/**
 * Called by a Stop in `ipc.ts` (`setPlaying(false)`, `stopSpeedRamp`,
 * `clearSong`) before its send: the claim still waiting, so the Stop lands
 * after the Start it follows; `null` (send now, same tick) when none waits or
 * the call is the preview's own (its stop answers the claim: waiting on it
 * would deadlock).
 *
 * `stops` (only `setPlaying(false)`, hear1d, review L1): the claim it waits on
 * is marked, so a held `setPlaying(true)` behind it is not sent at all
 * (`hearSuperseded`). Marked only here, inside a claim that waits: with none
 * waiting this is the same null check as ever.
 */
export function hearPending(stops = false): Promise<void> | null {
  if (pendingClaim === null || own > 0) return null;
  if (stops) stoppedClaims.add(pendingClaim);
  heldCalls += 1;
  return pendingClaim;
}

/** After a held Start's wait: a Stop made while it waited carries the wanted state, so the Start is dropped (L1). */
export function hearSuperseded(claim: Promise<void>): boolean {
  return stoppedClaims.has(claim);
}

/**
 * `ipc.ts`'s `loadSong`, at the call: a song not the preview's is on its way
 * (M1). Returns what to call when that load has answered, either way (M3);
 * the preview's own load is not counted and gets a no-op.
 */
export function noteSongLoad(): () => void {
  if (own > 0) return noop;
  foreignLoads += 1;
  foreignInFlight += 1;
  if (foreignInFlight === 1) tellLoadWatchers();
  const at = epoch;
  let settled = false;
  return () => {
    if (settled || at !== epoch) return;
    settled = true;
    foreignInFlight = Math.max(0, foreignInFlight - 1);
    if (foreignInFlight === 0) tellLoadWatchers();
  };
}

function noop(): void {}

function tellLoadWatchers(): void {
  for (const fn of [...loadWatchers]) fn();
}

/** Songs not the preview's, sent and not answered yet (M3): a preview is not offered while this is not zero. */
export function songLoadsInFlight(): number {
  return foreignInFlight;
}

/** Told when `songLoadsInFlight()` turns non-zero or back to zero. */
export function onSongLoadsInFlight(fn: () => void): () => void {
  loadWatchers.add(fn);
  return () => {
    loadWatchers.delete(fn);
  };
}

/** How many songs not the preview's have been asked for: unchanged means the slot is still the preview's. */
export function foreignSongLoads(): number {
  return foreignLoads;
}

/** The preview's own send: `send` is called at once, and a claim it makes on the way is let through. */
export function asHear<T>(send: () => T): T {
  own += 1;
  try {
    return send();
  } finally {
    own -= 1;
  }
}

/** Tests only. */
export function __resetHearHoldForTests(): void {
  holds = 0;
  own = 0;
  pendingClaim = null;
  heldCalls = 0;
  foreignInFlight = 0;
  stoppedClaims = new WeakSet();
  epoch += 1;
  listeners.clear();
  claimers.clear();
  loadWatchers.clear();
}
