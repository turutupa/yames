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
 * - **Nothing stored, nothing recorded, the input untouched**: no store, no
 *   scorer's schedule, no practice session. `setListenDemo` is the engine's
 *   flag that what an input might hear is not the player (it opens nothing),
 *   up while it sounds and lifted at the end.
 */
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { clearSong, loadSong, onJamEnded, setListenDemo, setPlaying, setSongMix } from "../../../ipc";
import type { ExerciseHear, HearChip, HearSource } from "../../coach/exerciseHear";
import { buildListenDemo } from "../../../session/listenDemo";
import { holdHear } from "../../../session/hearHold";
import { onSoundStarting } from "../../../soundGate";
import { liftGate } from "../../session/hooks/useListenDemo";

/** The screens it is offered on: none of them holds a song, a band or a Take. */
export const HEAR_VIEWS: ReadonlySet<string> = new Set(["today", "paths", "progress"]);

/** How long past its own length it may run before it is stopped regardless. */
export const HEAR_BOUND_MS = 1_500;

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
type Now = { phase: Phase; key: string | null };
const OFF: Now = { phase: "off", key: null };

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

  const stop = useCallback(
    (how: { cut?: boolean } = {}) => {
      const at = nowRef.current;
      if (at.phase !== "on") return;
      const mine = ++generation.current;
      clearBound();
      settling.current = false;
      show({ phase: "stopping", key: at.key });
      const cut = how.cut === true;
      // Now, back to back: on the wire before the next screen's own loads. A
      // Start from elsewhere owns the transport: only the song goes.
      loaded.current = false;
      const sends: Promise<unknown>[] = [];
      if (!cut) sends.push(setPlaying(false).catch(() => {}));
      sends.push(clearSong().catch(() => {}));
      void enqueue(async () => {
        await Promise.all(sends);
        // A load still in flight at the stop answered after the clear: again.
        if (loaded.current) {
          loaded.current = false;
          await clearSong().catch(() => {});
        }
        await liftGate(!cut);
        const free = release.current;
        release.current = null;
        free?.();
        if (generation.current !== mine) return;
        if (cut || !latest.current.isPlaying) return show(OFF);
        settling.current = true;
      });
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
      if (at.phase === "on") return stop();
      if (at.phase !== "off" || !hearOffered(latest.current)) return;
      const made = source();
      if (!made) return;
      const demo = buildListenDemo(
        { pathId: HEAR_PATH_ID, exercise: made.exercise, bpm: made.bpm },
        { instrument: latest.current.instrument },
      );
      const mine = ++generation.current;
      sawPlaying.current = false;
      loaded.current = false;
      release.current?.();
      release.current = holdHear();
      show({ phase: "on", key });
      void enqueue(async () => {
        if (generation.current !== mine) return;
        try {
          await setListenDemo(true, { lengthMs: demo.lengthMs }).catch(() => {});
          const importer = await import("../../../songs/import");
          const transport = importer.buildTransport(demo.score, demo.range, {
            loops: false,
            tempoPercent: 100,
            countInBars: demo.countInBars,
            startTick: 0,
          });
          if (generation.current !== mine) return;
          await loadSong(transport, demo.backing);
          loaded.current = true;
          if (generation.current !== mine) return;
          await setSongMix(demo.mix);
          if (generation.current !== mine) return;
          selfStart.current = true;
          const started = setPlaying(true);
          selfStart.current = false;
          await started;
          // Armed again as it starts to sound: the deadline is from now.
          await setListenDemo(true, { lengthMs: demo.lengthMs }).catch(() => {});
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
    [clearBound, enqueue, show, stop],
  );

  // The transport: seen playing, then stopped (its own end, or from elsewhere).
  useEffect(() => {
    if (now.phase !== "on") return;
    if (input.isPlaying) sawPlaying.current = true;
    else if (sawPlaying.current) stop();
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
        if (selfStart.current || nowRef.current.phase !== "on") return;
        stop({ cut: true });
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
  useEffect(
    () => () => {
      clearBound();
      stop();
    },
    [clearBound, stop],
  );

  const offered = hearOffered(input);
  const chipFor = useCallback(
    (key: string): HearChip => {
      if (now.phase === "on") return now.key === key ? "stop" : null;
      // Letting go: its own chip stays where it was (a press does nothing), the rest stay away.
      if (now.phase === "stopping") return now.key === key ? "hear" : null;
      return offered ? "hear" : null;
    },
    [now, offered],
  );

  const leave = useCallback(
    (key: string) => {
      const at = nowRef.current;
      if (at.phase === "on" && at.key === key) stop();
    },
    [stop],
  );

  return useMemo(() => ({ chipFor, press, leave }), [chipFor, press, leave]);
}
