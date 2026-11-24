/**
 * "Hear it" (leg hear1): one pass of an Exercise, heard outside a Session.
 *
 * The same sound and the same sends as the Session's Watch demo
 * (`useListenDemo`): `buildListenDemo` writes the pass out as a song with a
 * guitar voice and the click under it, after one bar of count-in, and the
 * engine plays it through its existing song path (`loadSong`, `setSongMix`,
 * `setPlaying`). No Rust, no new command, nothing in the audio callback.
 *
 * What it is held to (`plans/coach/progress/hear1.md`):
 *
 * - **Offered only where nothing holds the engine**: Today, Paths or Progress
 *   on screen, no Session open, no jam take being written, and nothing
 *   sounding. While it plays, its own chip says "Stop" and every other one is
 *   absent, so a press never stacks a second preview.
 * - **It ends**: by itself (the song's end; a bound of its length), by its
 *   chip, by leaving the screen, by a Session opening, by the transport being
 *   stopped from elsewhere, by a Start that is not its own, by unmounting.
 * - **The stop's sends leave at once and back to back** (`setPlaying(false)`
 *   then `clearSong`, both synchronous commands), and a hold
 *   (`session/hearHold.ts`) keeps the Session's and Songs' loads behind them,
 *   so the next screen's song is never the one cleared. A Start from
 *   elsewhere is not stopped: only the preview's song goes.
 * - **Every other starter waits for it** (hear1b): `ipc.ts`'s starters claim
 *   the hold, the preview lets go, and their send leaves after its clear, so
 *   a late `load_song` never lands on a band, a ramp or a count-in.
 * - **The hold always goes**: a start deadline from the press
 *   (`HEAR_START_MS`), and a stop lets go within `HEAR_LET_GO_MS` whatever
 *   its sends do.
 * - **Nothing stored, nothing recorded, the input untouched**: no store, no
 *   scorer's schedule, no practice session. `setListenDemo` is the engine's
 *   flag that what an input might hear is not the player (it opens nothing),
 *   up while it sounds and lifted at the end.
 */
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { clearSong, loadSong, onJamEnded, setListenDemo, setPlaying, setSongMix } from "../../../ipc";
import type { ExerciseHear, HearChip, HearSource } from "../../coach/exerciseHear";
import { buildListenDemo } from "../../../session/listenDemo";
import {
  asHear,
  foreignSongLoads,
  holdHear,
  onHearClaimed,
  onSongLoadsInFlight,
  songLoadsInFlight,
} from "../../../session/hearHold";
import { onSoundStarting } from "../../../soundGate";
import { liftGate } from "../../session/hooks/useListenDemo";

/** The screens it is offered on: none of them holds a song, a band or a Take. */
export const HEAR_VIEWS: ReadonlySet<string> = new Set(["today", "paths", "progress"]);

/** How long past its own length it may run before it is stopped regardless. */
export const HEAR_BOUND_MS = 1_500;

/** From the press: not sounding by then (a send that never answered), it stops (hear1b, M2). */
export const HEAR_START_MS = 4_000;

/** From a stop: the hold goes and the chip is back by then, whatever the sends did (M2, L4). */
export const HEAR_LET_GO_MS = 1_500;

/**
 * From a stop made while its own `load_song` was unanswered: the hold goes
 * when that load answers (and has been cleared), and by this at the latest, for
 * a load that never answers (hear1d, review M1). Below `HEAR_FREE_CAP_MS`.
 */
export const HEAR_LOAD_BACKSTOP_MS = 14_000;

/** A Start from elsewhere not yet reported by the engine: no press for this long (L1). */
export const HEAR_START_SETTLE_MS = 1_000;

/** The song's id: a preview belongs to no Path. */
export const HEAR_PATH_ID = "my-exercises";

export type ExerciseHearInput = {
  isPlaying: boolean;
  /** The view on screen (Settings is a screen of its own). */
  view: string;
  /** A Session is open (any phase but idle). */
  sessionActive: boolean;
  /** A jam take is being written. */
  jamTakeRunning: boolean;
  instrument?: string;
};

type Phase = "off" | "on" | "stopping";
/**
 * The preview's own load on its way: `answered` settles with it; `orphaned` is
 * set when the stop let go before it answered, so nobody else will clear it.
 */
type LoadInFlight = { answered: Promise<void>; orphaned: boolean; loadsBefore: number };
type Now = { phase: Phase; key: string | null };
const OFF: Now = { phase: "off", key: null };

/**
 * A song load is unanswered (hear1d): the preview's own (review M2: it could
 * land on, or clear, the next preview's song) or someone else's (M3: it could
 * land on the preview's slot). No press is taken and no chip offered then.
 */
function loadBusy(own: LoadInFlight | null): boolean {
  return own !== null || songLoadsInFlight() > 0;
}

/** Where the chip may be offered with nothing playing. */
export function hearOffered(input: ExerciseHearInput): boolean {
  return HEAR_VIEWS.has(input.view) && !input.sessionActive && !input.jamTakeRunning && !input.isPlaying;
}

export function useExerciseHear(input: ExerciseHearInput): ExerciseHear {
  const latest = useRef(input);
  latest.current = input;
  const [now, setNow] = useState<Now>(OFF);
  const nowRef = useRef<Now>(OFF);
  const show = useCallback((next: Now) => {
    nowRef.current = next;
    setNow(next);
  }, []);
  /** Which press the queued sends belong to: a stop makes every one before it moot. */
  const generation = useRef(0);
  /** One line for this hook's sends, in order. */
  const chain = useRef<Promise<unknown>>(Promise.resolve());
  const enqueue = useCallback((work: () => Promise<unknown>) => {
    const next = chain.current.then(work, work);
    chain.current = next.catch(() => {});
    return next;
  }, []);
  /** The preview's song may be on the engine (a load answered since the last clear). */
  const loaded = useRef(false);
  /** Our own Start is being sent: the sound gate's call is ours. */
  const selfStart = useRef(false);
  /** The transport has been seen playing for this preview. */
  const sawPlaying = useRef(false);
  const release = useRef<(() => void) | null>(null);
  const bound = useRef<ReturnType<typeof setTimeout> | null>(null);
  const clearBound = useCallback(() => {
    if (bound.current !== null) clearTimeout(bound.current);
    bound.current = null;
  }, []);
  /** Stopped, waiting for the engine to say it is silent. */
  const settling = useRef(false);
  /** When a Start from elsewhere was last announced (L1). */
  const foreignStartAt = useRef(0);
  /** The let-go deadline outlives an unmount (it still lets go), but shows nothing then. */
  const mounted = useRef(true);
  /** Its own `loadSong`, sent and not answered yet (hear1c, M1). */
  const loadInFlight = useRef<LoadInFlight | null>(null);
  /** Its own Start has been sent (review L1): a claim before the engine reports it stops the transport too. */
  const startSent = useRef(false);
  /**
   * Whether the last render took a song load to be in flight (its own, or
   * someone else's): a render is asked for only when that changes and the
   * chip could be offered, so never during a Session or a jam take (M2, M3).
   */
  const busyShown = useRef(false);
  const [, setBusyTick] = useState(0);
  const refreshBusy = useCallback(() => {
    if (!mounted.current || !hearOffered(latest.current)) return;
    if (loadBusy(loadInFlight.current) !== busyShown.current) setBusyTick((n) => n + 1);
  }, []);

  const stop = useCallback(
    (how: { cut?: boolean } = {}) => {
      const at = nowRef.current;
      if (at.phase !== "on") return;
      const mine = ++generation.current;
      clearBound();
      settling.current = false;
      show({ phase: "stopping", key: at.key });
      const cut = how.cut === true;
      // This stop's hold: let go by its chain, or by the deadline below.
      const free = release.current;
      release.current = null;
      let done = false;
      let abandoned = false;
      // Now, back to back: on the wire before the next screen's own loads. A
      // Start from elsewhere owns the transport: only the song goes.
      loaded.current = false;
      // Its own sends (hear1c, H1): a Stop waits on a claim still waiting,
      // and this stop is what answers that claim, so it must not.
      const sends: Promise<unknown>[] = [];
      if (!cut) sends.push(asHear(() => setPlaying(false)).catch(() => {}));
      sends.push(asHear(() => clearSong()).catch(() => {}));
      void enqueue(async () => {
        if (abandoned) return;
        await Promise.all(sends);
        // A load still in flight at the stop answered after the clear: again.
        if (loaded.current && !abandoned) {
          loaded.current = false;
          await asHear(() => clearSong()).catch(() => {});
        }
        if (abandoned) return;
        await liftGate(!cut);
        done = true;
        free?.();
        if (!mounted.current || generation.current !== mine) return;
        if (cut || !latest.current.isPlaying) return show(OFF);
        settling.current = true;
      });
      // A send that never answers must not hold the engine, or the chip, for
      // good (review M2), nor a lost `setPlaying(false)` keep it "stopping" (L4).
      const inFlight = loadInFlight.current;
      let gaveUp = false;
      const giveUp = () => {
        if (gaveUp) return;
        gaveUp = true;
        if (!done) {
          abandoned = true;
          // Its load still unanswered: when it answers, it clears itself (hear1c, M1).
          if (inFlight) inFlight.orphaned = true;
          chain.current = Promise.resolve();
          void liftGate(!cut);
          free?.();
        }
        if (!mounted.current || generation.current !== mine || nowRef.current.phase !== "stopping") return;
        settling.current = false;
        show(OFF);
      };
      if (inFlight) {
        // Its own load unanswered at the stop (hear1d, review M1): no short
        // timer lets go, since a load that lands after the let-go takes a
        // jam's table or a Take's song. The chain lets go once that load has
        // answered and been cleared; `HEAR_LET_GO_MS` from the answer guards
        // the chain, `HEAR_LOAD_BACKSTOP_MS` a load that never answers.
        setTimeout(giveUp, HEAR_LOAD_BACKSTOP_MS);
        void inFlight.answered.then(() => setTimeout(giveUp, HEAR_LET_GO_MS));
      } else {
        setTimeout(giveUp, HEAR_LET_GO_MS);
      }
    },
    [clearBound, enqueue, show],
  );

  // Stopped, and the engine agrees it is silent.
  useEffect(() => {
    if (!settling.current || nowRef.current.phase !== "stopping" || input.isPlaying) return;
    settling.current = false;
    show(OFF);
  }, [input.isPlaying, now, show]);

  const press = useCallback(
    (key: string, source: () => HearSource | null) => {
      const at = nowRef.current;
      // Its own chip stops it; another key's press does nothing (L3).
      if (at.phase === "on") return at.key === key ? stop() : undefined;
      if (at.phase !== "off" || !hearOffered(latest.current)) return;
      // A Start pressed a moment ago that the engine has not reported yet (L1).
      if (Date.now() - foreignStartAt.current < HEAR_START_SETTLE_MS) return;
      // A song load still unanswered, its own or another's (M2, M3).
      if (loadBusy(loadInFlight.current)) return;
      const made = source();
      if (!made) return;
      const demo = buildListenDemo(
        { pathId: HEAR_PATH_ID, exercise: made.exercise, bpm: made.bpm },
        { instrument: latest.current.instrument },
      );
      const mine = ++generation.current;
      sawPlaying.current = false;
      loaded.current = false;
      startSent.current = false;
      release.current?.();
      release.current = holdHear();
      show({ phase: "on", key });
      // Armed at the press: a start that never answers is stopped (M2).
      clearBound();
      bound.current = setTimeout(() => {
        if (generation.current === mine) stop();
      }, HEAR_START_MS);
      void enqueue(async () => {
        if (generation.current !== mine) return;
        try {
          await setListenDemo(true, { lengthMs: demo.lengthMs });
          const importer = await import("../../../songs/import");
          const transport = importer.buildTransport(demo.score, demo.range, {
            loops: false,
            tempoPercent: 100,
            countInBars: demo.countInBars,
            startTick: 0,
          });
          if (generation.current !== mine) return;
          // Its own sends: the hold's claim lets them through.
          const loadsBefore = foreignSongLoads();
          const sending = asHear(() => loadSong(transport, demo.backing));
          const flight: LoadInFlight = {
            answered: sending.then(
              () => {},
              () => {},
            ),
            orphaned: false,
            loadsBefore,
          };
          loadInFlight.current = flight;
          try {
            await sending;
          } finally {
            if (loadInFlight.current === flight) loadInFlight.current = null;
            refreshBusy();
          }
          if (flight.orphaned) {
            // Answered after its stop let go (M1): nobody else will clear it.
            // Cleared only if no other song was asked for since: if one was,
            // that one is in the slot.
            if (foreignSongLoads() === flight.loadsBefore) void asHear(() => clearSong()).catch(() => {});
            return;
          }
          loaded.current = true;
          if (generation.current !== mine) return;
          await setSongMix(demo.mix);
          if (generation.current !== mine) return;
          selfStart.current = true;
          const started = asHear(() => setPlaying(true));
          selfStart.current = false;
          startSent.current = true;
          await started;
          // A slow Start may answer after a Take has already claimed the input.
          if (generation.current !== mine) return;
          // Armed again as it starts to sound: the deadline is from now.
          await setListenDemo(true, { lengthMs: demo.lengthMs });
          if (generation.current !== mine) return;
          clearBound();
          bound.current = setTimeout(() => {
            if (generation.current === mine) stop();
          }, demo.lengthMs + HEAR_BOUND_MS);
        } catch (err) {
          selfStart.current = false;
          console.warn("[yames] the exercise's preview would not play", err);
          if (generation.current === mine) stop();
        }
      });
    },
    [clearBound, enqueue, refreshBusy, show, stop],
  );

  // The transport: seen playing, then stopped (its own end, or from elsewhere).
  useEffect(() => {
    if (now.phase !== "on") return;
    if (input.isPlaying) {
      // Playing before its own Start was sent: a Start from elsewhere that no
      // claim saw (the floating widget's Play, review L2). That Start is the
      // player's: only the preview's song goes, its Start is never sent.
      if (!startSent.current) return stop({ cut: true });
      sawPlaying.current = true;
    } else if (sawPlaying.current) stop();
  }, [input.isPlaying, now.phase, stop]);

  // The song played to its end and stopped itself.
  useEffect(() => {
    if (now.phase !== "on") return;
    const off = onJamEnded(() => stop());
    return () => {
      void off.then((fn) => fn()).catch(() => {});
    };
  }, [now.phase, stop]);

  // Any Start that is not ours.
  useEffect(
    () =>
      onSoundStarting(() => {
        if (selfStart.current) return;
        if (nowRef.current.phase !== "on") {
          foreignStartAt.current = Date.now();
          return;
        }
        stop({ cut: true });
      }),
    [stop],
  );
  // The engine has reported (a Start, or a toggle that stopped): presses again (L1).
  useEffect(() => {
    foreignStartAt.current = 0;
  }, [input.isPlaying]);

  // Someone else wants the engine (`ipc.ts`'s starters, M1): only the song goes,
  // and their send leaves once its clear has answered.
  useEffect(
    () =>
      onHearClaimed(() => {
        if (nowRef.current.phase !== "on") return;
        // Its Start sent but not reported yet (review L1): the Play the player
        // sees is a Start, so the transport goes too and the claimant's
        // toggle starts it. Otherwise only the song goes.
        stop({ cut: !(startSent.current && !latest.current.isPlaying) });
      }),
    [stop],
  );

  // Leaving the screen, a Session opening, a jam take starting: it stops.
  const { view, sessionActive, jamTakeRunning } = input;
  useEffect(() => {
    if (nowRef.current.phase !== "on") return;
    if (!HEAR_VIEWS.has(view) || sessionActive || jamTakeRunning) stop();
  }, [view, sessionActive, jamTakeRunning, stop]);

  // Unmounted mid-way: let it go.
  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
      clearBound();
      stop();
    };
  }, [clearBound, stop]);

  const offered = hearOffered(input);
  const busy = loadBusy(loadInFlight.current);
  busyShown.current = busy;
  // Told when another screen's load goes out or answers, only while offered (M3).
  useEffect(() => (offered ? onSongLoadsInFlight(refreshBusy) : undefined), [offered, refreshBusy]);
  const chipFor = useCallback(
    (key: string): HearChip => {
      if (now.phase === "on") return now.key === key ? "stop" : null;
      // Letting go: its own chip stays where it was (a press does nothing), the rest stay away.
      if (now.phase === "stopping") return now.key === key ? "hear" : null;
      // A load still unanswered (M2, M3): not offered until it answers.
      return offered && !busy ? "hear" : null;
    },
    [now, offered, busy],
  );

  const leave = useCallback(
    (key: string) => {
      const at = nowRef.current;
      if (at.phase === "on" && at.key === key) stop();
    },
    [stop],
  );

  /**
   * How many chips show each key (hear1 review L2, pol3b): Ask's chip and the
   * same recipe's My exercises row can both be on Paths, and one of them going
   * must not stop what the other still shows. The last to leave stops it.
   * Stable, so a chip joins once per key, not per render.
   */
  const shownKeys = useRef(new Map<string, number>());
  const leaveNow = useRef(leave);
  leaveNow.current = leave;
  const join = useCallback((key: string) => {
    const shown = shownKeys.current;
    shown.set(key, (shown.get(key) ?? 0) + 1);
    let gone = false;
    return () => {
      if (gone) return;
      gone = true;
      const left = (shown.get(key) ?? 1) - 1;
      if (left > 0) {
        shown.set(key, left);
        return;
      }
      shown.delete(key);
      leaveNow.current(key);
    };
  }, []);

  return useMemo(() => ({ chipFor, press, leave, join }), [chipFor, press, leave, join]);
}
