/**
 * Listen first (card #28): Watch with Sound, on the engine.
 *
 * The demo is a song (`src/session/listenDemo.ts`) played through the Session's
 * one engine queue, so it never crosses a Take's sends. Its life:
 *
 * - **start**: whatever the ready screen had loaded (the Take's song and the
 *   scorer's schedule) is taken off, the demo's song goes on with its mix, and
 *   the transport starts. Nothing asks for the input and nothing is scheduled
 *   for the scorer, so nothing is heard as playing or graded.
 * - **the input**: the engine is told a demo is playing (`setListenDemo`)
 *   before it sounds and told it stopped after it is silent, so a
 *   microphone hearing the speakers is never counted as the player.
 * - **stop** (Watch again, its key, Start take, another view, a new step, the
 *   song's own end): the transport stops and the song goes. `active` stays up
 *   until the engine has said it stopped (`isPlaying` false), so the Session
 *   never reads the demo's play/stop edges as a Take's (`useSessionRun`).
 *   Then the ready screen loads its Take again.
 *
 * `active` is the Session's gate; `playing` is what the Watch button shows.
 */
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  clearScoreSchedule,
  clearSong,
  loadSong,
  onJamEnded,
  setListenDemo,
  setPlaying,
  setSongMix,
  storeLoad,
  storeSave,
} from "../../../ipc";
import type { JamBand } from "../../../jam";
import { LISTEN_SOUND_KEY, buildListenDemo } from "../../../session/listenDemo";
import { writtenOut } from "../../../session/take";
import type { TakePlan } from "../../../session/take";

type ListenMode = "preview" | "playAlong";
type ListenPhase = "off" | ListenMode | "stopping" | "stopped";

export type ListenDemoInput = {
  enqueue: (work: () => Promise<unknown>) => Promise<unknown>;
  isPlaying: boolean;
  /** The pattern on the ready screen, or null where there is none to hear. */
  take: TakePlan | null;
  /** A ready screen (a Take's, or a timed block's) is on: the only place a demo plays. */
  ready: boolean;
  /** A beginner exercise in a practice block can be rehearsed for the full Take. */
  canPlayAlong: boolean;
  /** The Session's view is on screen. */
  shown: boolean;
  instrument?: string;
  lineup?: JamBand;
  bandVolume: number;
  /** Something else the engine held is now gone (the Take's song): forget it. */
  onTakeOff?: () => void;
};

export type ListenDemoControl = {
  /** Watch plays the notes as well as lighting them (Settings, kept). */
  sound: boolean;
  setSound: (on: boolean) => void;
  /** The demo has the engine: the Session ignores the transport while this is up. */
  active: boolean;
  /** The demo is playing, as Watch shows it. */
  playing: boolean;
  canPlayAlong: boolean;
  playingAlong: boolean;
  /** How many demos have finished on this screen: Watch says "again" after one. */
  heard: number;
  start: (mode?: ListenMode) => void;
  /**
   * Stop it. `tail: false` when something the player plays starts straight
   * after (a warm-up's Start): the input counts at once rather than after the
   * demo's last note has rung out.
   */
  stop: (options?: { tail?: boolean }) => void;
};

/**
 * Give the input back to the player. Never silently: a lost "off" would leave
 * the input deaf until the engine's own bound runs out, so a failure is said
 * and tried once more. "Hear bar N" lifts its gate the same way (`useHearBack`).
 */
export async function liftGate(tail: boolean): Promise<void> {
  try {
    await setListenDemo(false, { tail });
  } catch (err) {
    console.warn("[yames] the engine did not take the listen demo's end; trying again", err);
    try {
      await setListenDemo(false, { tail });
    } catch (again) {
      console.error("[yames] the input stays ignored until the demo's own bound runs out", again);
    }
  }
}

export function useListenDemo(input: ListenDemoInput): ListenDemoControl {
  const { isPlaying, take, ready, shown } = input;
  const [sound, setSoundState] = useState(true);
  const [phase, setPhase] = useState<ListenPhase>("off");
  const [heard, setHeard] = useState(0);
  const phaseRef = useRef(phase);
  phaseRef.current = phase;
  const latest = useRef(input);
  latest.current = input;
  /** Which demo the queued sends belong to: a stop makes the start before it moot. */
  const generation = useRef(0);
  /** The take the demo was built from, so a new one (a tempo nudge) stops it. */
  const playingTake = useRef<TakePlan | null>(null);

  useEffect(() => {
    void storeLoad<boolean>(LISTEN_SOUND_KEY).then((saved) => {
      if (saved === false) setSoundState(false);
    });
    // A page that reloaded in the middle of a demo left the engine ignoring
    // the input: this page plays no demo yet, so it hears the player at once.
    void latest.current.enqueue(() => liftGate(false));
  }, []);

  const setSound = useCallback((on: boolean) => {
    setSoundState(on);
    void storeSave(LISTEN_SOUND_KEY, on).catch(() => {});
  }, []);

  const stop = useCallback((options?: { tail?: boolean }) => {
    const tail = options?.tail ?? true;
    const now = phaseRef.current;
    const draining = now === "stopping" || now === "stopped";
    const takingOver = !tail && playingTake.current !== null;
    if (now === "off" || (draining && !takingOver)) return;
    if (!tail) playingTake.current = null;
    const mine = ++generation.current;
    phaseRef.current = "stopping";
    setPhase("stopping");
    void latest.current.enqueue(async () => {
      if (!draining) {
        await setPlaying(false).catch(() => {});
        await clearSong().catch(() => {});
      }
      // Silent now: the input is the player's again (after the last note's
      // tail, unless Start Take claimed the input during the previous stop).
      await liftGate(tail);
      if (generation.current === mine) {
        phaseRef.current = "stopped";
        setPhase("stopped");
      }
    });
  }, []);

  const start = useCallback((mode: ListenMode = "preview") => {
    const { take: plan, ready: onReady, shown: onScreen, canPlayAlong, instrument, lineup, bandVolume } = latest.current;
    if (!plan || !onReady || !onScreen || (mode === "playAlong" && !canPlayAlong)) return;
    const now = phaseRef.current;
    // A rapid replay follows the previous demo's stop in the same engine queue.
    const replay = (now === "stopping" || now === "stopped") && playingTake.current === plan;
    if (now !== "off" && !replay) return;
    const mine = ++generation.current;
    phaseRef.current = mode;
    setPhase(mode);
    playingTake.current = plan;
    latest.current.onTakeOff?.();
    const part = mode === "playAlong" ? { ...plan, exercise: writtenOut(plan.exercise, plan.bars) } : plan;
    const demo = buildListenDemo(part, { instrument, lineup, bandVolume });
    void latest.current.enqueue(async () => {
      if (generation.current !== mine) return;
      try {
        await setPlaying(false).catch(() => {});
        // Nothing for the scorer, and nothing the input hears counts: the
        // demo is never heard as a Take, nor as practice.
        await clearScoreSchedule();
        await setListenDemo(true, { lengthMs: demo.lengthMs });
        const importer = await import("../../../songs/import");
        const transport = importer.buildTransport(demo.score, demo.range, {
          loops: false,
          tempoPercent: 100,
          countInBars: demo.countInBars,
          startTick: 0,
        });
        await loadSong(transport, demo.backing);
        await setSongMix(demo.mix);
        if (generation.current !== mine) return;
        await setPlaying(true);
        if (generation.current !== mine) return;
        // Armed again as it starts to sound: the deadline is from now, so a
        // slow load cannot let the last note through.
        await setListenDemo(true, { lengthMs: demo.lengthMs });
      } catch (err) {
        console.warn("[yames] the listen demo would not load", err);
        if (generation.current === mine) {
          await setPlaying(false).catch(() => {});
          await clearSong().catch(() => {});
          await liftGate(false);
          phaseRef.current = "stopped";
          setPhase("stopped");
        }
      }
    });
  }, []);

  // Stopped, and the engine agrees: the ready screen has the engine back. Off a
  // ready screen (a warm-up's Start already playing) there is no Take edge to
  // mistake, so the sends being done is enough.
  useEffect(() => {
    if (phase !== "stopped" || phaseRef.current !== "stopped" || (isPlaying && ready)) return;
    playingTake.current = null;
    phaseRef.current = "off";
    setPhase("off");
    setHeard((n) => n + 1);
  }, [phase, isPlaying, ready]);

  // The song played to its end and stopped itself.
  useEffect(() => {
    if (phase !== "preview" && phase !== "playAlong") return;
    const off = onJamEnded(() => stop());
    return () => {
      void off.then((fn) => fn()).catch(() => {});
    };
  }, [phase, stop]);

  // Leaving the ready screen, the Session, or a new pattern: it stops.
  useEffect(() => {
    if (phaseRef.current !== "preview" && phaseRef.current !== "playAlong") return;
    if (!ready || !shown || (playingTake.current && take !== playingTake.current)) stop();
  }, [ready, shown, take, stop]);

  // A new ready screen says "Watch" again, not "again".
  useEffect(() => {
    setHeard(0);
  }, [take]);

  return useMemo(
    () => ({
      sound, setSound, active: phase !== "off", playing: phase === "preview" || phase === "playAlong",
      canPlayAlong: input.canPlayAlong, playingAlong: phase === "playAlong", heard, start, stop,
    }),
    [sound, setSound, phase, input.canPlayAlong, heard, start, stop],
  );
}
