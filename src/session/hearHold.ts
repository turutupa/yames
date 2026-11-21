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

/** A backstop only: the preview lets go within `HEAR_LET_GO_MS` of a stop whatever its sends do. */
export const HEAR_FREE_CAP_MS = 2_000;

let holds = 0;
const listeners = new Set<() => void>();
const claimers = new Set<() => void>();
/** The preview's own sends are being made: a claim from them is not a claim. */
let own = 0;
/** Bumped by the tests' reset, so a release from an earlier test cannot let go of a later one's hold. */
let epoch = 0;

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
  for (const fn of [...claimers]) fn();
  return whenHearFree();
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
  epoch += 1;
  listeners.clear();
  claimers.clear();
}
