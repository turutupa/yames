import { useEffect, useRef, useState } from "react";
import { publish } from "../coach/bus";
import { harmonyMarkBar, harmonySetTempo, harmonyStart, harmonyStop, onHarmonyReading } from "../ipc";
import { scheduleHeld } from "../songs/scheduleHold";
import type { HeardChart, HeardLive, HeardSummary } from "../ipc";
import { rememberHeard } from "./heard";

/** How long after the worker ended by itself before it is asked for again. */
const RETRY_MS = 1500;
const RETRIES = 3;

/**
 * Starts and stops, one at a time and in the order they were asked for: a
 * chart change stops one worker and starts the next in the same tick, and the
 * two commands would otherwise race in the backend. Each stop names the
 * worker it means (`harmonyStop(id)`), so even out of turn it cannot stop
 * another's.
 */
let turn: Promise<unknown> = Promise.resolve();
function inTurn<T>(job: () => Promise<T>): Promise<T> {
  const next = turn.then(job, job);
  turn = next.catch(() => {});
  return next;
}

/**
 * Runs the free-play engine while `active`: the setting is on, a jam is
 * playing and the input is listening. Off, nothing is invoked at all.
 *
 * The worker ends when the input stops or restarts (a device change restarts
 * the input); the page is told with a null reading and asks again, a few
 * times.
 *
 * `jamRun`: a jam is playing on the Jam screen (not a Session's free play).
 * When it stops, the coach's bus hears `jamStopped` once (leg c5a1), carrying
 * what the last stretch of hearing in that run came to, when there was one;
 * with "Hear what I play" off nothing was heard and the event has no `heard`.
 * Published once the stop has returned, never while the band plays, with the
 * jam that played (`runKey`, as it was while it played) as its `jam`.
 */
export function useHeard({
  active,
  chart,
  bpm,
  formBar,
  jamRun = false,
  runKey = null,
}: {
  active: boolean;
  chart: HeardChart | null;
  bpm: number;
  formBar: number;
  jamRun?: boolean;
  /** The playing jam as `jamHeardKey` writes it; `jamStopped` carries it as `jam`. */
  runKey?: string | null;
}): HeardLive | null {
  const [live, setLive] = useState<HeardLive | null>(null);
  const running = useRef(false);
  const bpmRef = useRef(bpm);
  bpmRef.current = bpm;
  const formBarRef = useRef(formBar);
  formBarRef.current = formBar;
  // One chart per jam: its text is its identity.
  const chartKey = chart ? JSON.stringify(chart) : "";
  const chartRef = useRef(chart);
  chartRef.current = chart;
  // The jam run now, with the last stop of hearing in it: what `jamStopped`
  // carries. One holder per run, so the next run's start replaces the holder
  // and never clears the one a stopping run is about to read (review c5a1c L1).
  const currentRun = useRef<{ heard: Promise<HeardSummary | null> | null } | null>(null);

  useEffect(() => {
    if (!active) return;
    let gone = false;
    let retries = 0;
    let timer: ReturnType<typeof setTimeout> | null = null;
    // The worker this effect started last, for its own stop.
    let id: number | null = null;
    const start = (first: boolean) => {
      timer = null;
      inTurn(async () => {
        // asked for, then the jam stopped before its turn came
        if (gone) return;
        // A stale schedule is cleared only when no stop is still being graded
        // against it: that stop clears it itself once its grade is read
        // (`src/songs/scheduleHold.ts`), and the pause lifts with the clear:
        // up to about 5.6 s behind a Session Take whose right notes are checked.
        id = await harmonyStart(chartRef.current, bpmRef.current, first && !scheduleHeld());
        // `gone` by now: the cleanup's stop is behind this in the queue and
        // finds the id
        if (gone) return;
        running.current = id !== null;
        // a form of one bar never changes bar: say where it is now
        if (id !== null && chartRef.current) harmonyMarkBar(formBarRef.current, bpmRef.current).catch(() => {});
      }).catch(() => {});
    };
    const unlisten = onHarmonyReading((next) => {
      if (gone) return;
      setLive(next);
      if (next === null) {
        running.current = false;
        if (retries < RETRIES && !timer) {
          retries += 1;
          timer = setTimeout(() => start(false), RETRY_MS);
        }
      }
    });
    start(true);
    return () => {
      gone = true;
      if (timer) clearTimeout(timer);
      running.current = false;
      setLive(null);
      void unlisten.then((off) => off()).catch(() => {});
      const stopped = inTurn(async () => (id === null ? null : harmonyStop(id))).catch(() => null);
      if (currentRun.current) currentRun.current.heard = stopped;
      void stopped.then(rememberHeard);
    };
  }, [active, chartKey]);

  // The jam that is playing, as it was while it played (`runKey`): kept by an
  // effect, so the commit that stops the jam (and may already show another)
  // does not overwrite it before the run's end reads it.
  const runKeyRef = useRef<string | null>(null);
  useEffect(() => {
    if (jamRun) runKeyRef.current = runKey;
  }, [jamRun, runKey]);

  // The jam's run. A stop ends it and the hearing above in one commit; the
  // run's end reads the hearing's stop one microtask later, after every
  // cleanup of that commit has run, so it does not rest on the order React
  // runs them in (review c5a1 L1).
  useEffect(() => {
    if (!jamRun) return;
    const run: { heard: Promise<HeardSummary | null> | null } = { heard: null };
    currentRun.current = run;
    return () => {
      const at = Date.now();
      const jam = runKeyRef.current ?? undefined;
      void Promise.resolve().then(() => {
        const heard = run.heard;
        if (currentRun.current === run) currentRun.current = null;
        return (heard ?? Promise.resolve(null)).then((summary) =>
          publish({ type: "jamStopped", at, ...(jam ? { jam } : {}), ...(summary ? { heard: summary } : {}) }),
        );
      });
    };
  }, [jamRun]);

  // The bar lines, so the engine knows which chord of the chart sounds.
  useEffect(() => {
    if (!active || !chartRef.current || !running.current) return;
    harmonyMarkBar(formBar, bpmRef.current).catch(() => {});
  }, [active, formBar]);

  // The tempo: a jam with no chart sends no bar lines to carry it. In turn,
  // so it reaches the worker a start in flight is about to make.
  const toldBpm = useRef(bpm);
  useEffect(() => {
    if (!active || toldBpm.current === bpm) {
      toldBpm.current = bpm;
      return;
    }
    toldBpm.current = bpm;
    inTurn(() => harmonySetTempo(bpm)).catch(() => {});
  }, [active, bpm]);

  return active ? live : null;
}
