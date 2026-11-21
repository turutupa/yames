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
 */

let holds = 0;
const listeners = new Set<() => void>();

/** Whether a preview is on (or still letting go of) the engine. */
export function hearHeld(): boolean {
  return holds > 0;
}

/** Take a hold. Returns its release, safe to call more than once. */
export function holdHear(): () => void {
  holds += 1;
  let released = false;
  return () => {
    if (released) return;
    released = true;
    holds = Math.max(0, holds - 1);
    if (holds > 0) return;
    for (const fn of [...listeners]) fn();
  };
}

/** Resolves once no preview holds the engine: at once when none does. `capMs` guards a hold that never went. */
export function whenHearFree(capMs = 5_000): Promise<void> {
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

/** Tests only. */
export function __resetHearHoldForTests(): void {
  holds = 0;
  listeners.clear();
}
