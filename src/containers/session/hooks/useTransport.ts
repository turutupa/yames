/**
 * The transport cluster's props for each screen that shows it (w3-attempt):
 * the model (`transportModel.ts`, primitives only) and the Session's actions
 * behind handlers that never change, so `TransportCluster`'s `memo` holds
 * through every beat of a Take or a loop.
 */
import { useTranslation } from "react-i18next";
import { useStableHandlers } from "../../../hooks/useStableHandlers";
import type { PlanStep } from "../../../session/planner";
import { stepTitle } from "../TodayView";
import { startButton, takeCanStart, timedStartKey } from "../parts";
import type { TransportClusterProps, TransportHandlers } from "../TransportCluster";
import { loopTransport, takeTransport, timedTransport } from "../transportModel";
import type { SessionRun } from "./useSessionRun";

export type TransportKeys = { next: string; restart: string };

export function useTransportHandlers(session: SessionRun): TransportHandlers {
  const a = session.actions;
  return useStableHandlers({
    onGo: a.go,
    onNext: a.next,
    onRestart: a.restart,
    onPause: a.togglePause,
    onSlower: a.slower,
    onFaster: a.faster,
    onStay: a.stayAtTempo,
    onGraded: () => a.decide(true),
    onJustPlay: () => a.decide(false),
    onRemember: (on: boolean) => session.setAskRemember(on),
  }) as TransportHandlers;
}

/** An exercise Take's cluster: ready, the ask, playing, a practice try, scoring and every result. */
export function useTakeTransport(session: SessionRun, listening: boolean, keys: TransportKeys): TransportClusterProps {
  const { t } = useTranslation();
  const handlers = useTransportHandlers(session);
  const { run } = session;
  const start = run.phase === "ready" ? startButton(session, listening, t) : null;
  const model = takeTransport(
    t,
    {
      run,
      big: session.big,
      exercise: session.exercise,
      bars: session.take?.bars ?? null,
      tryLine: session.tryLine,
      tempoCaption: session.tempoCaption,
      nudges: session.nudges,
      nextTakeBpm: session.nextTakeBpm,
      suggested: session.suggested,
      start,
      canStart: run.phase === "ready" ? takeCanStart(session, listening) : true,
      keys: { ...keys, space: t("session.transport.key.space") },
    },
    (step: PlanStep) => stepTitle(step, t),
  );
  return { ...model, ...handlers, remember: model.justPlay ? session.askRemember : null };
}

/** A timed step's cluster (warm-up, your turn, jam, finisher, drill). */
export function useTimedTransport(
  session: SessionRun,
  step: PlanStep | null,
  timed: { bpm: number; slower: boolean; faster: boolean },
  keys: TransportKeys,
): TransportClusterProps | null {
  const { t } = useTranslation();
  const handlers = useTransportHandlers(session);
  if (!step) return null;
  const model = timedTransport(
    t,
    { run: session.run, big: session.big, keys: { ...keys, space: t("session.transport.key.space") }, timed },
    step,
    t(timedStartKey(step)),
    (s: PlanStep) => stepTitle(s, t),
  );
  return { ...model, ...handlers, remember: null };
}

/** The loop's cluster: its tempo live, nothing in the second slot. */
export function useLoopTransport(session: SessionRun, bpm: number, keys: TransportKeys): TransportClusterProps {
  const { t } = useTranslation();
  const handlers = useTransportHandlers(session);
  const model = loopTransport(t, { keys: { ...keys, space: t("session.transport.key.space") } }, bpm, !!session.run.ungraded);
  return { ...model, ...handlers, remember: null };
}
