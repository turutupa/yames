/**
 * Pieces the Take screens share: the neck view's (`SessionView.tsx`) and the
 * runway's (`highway/RunwayTake.tsx`).
 */
import { useRef } from "react";
import { useTranslation } from "react-i18next";
import type { Exercise } from "../../paths/format";
import { tempoNudges } from "../../session/runner";
import type { BigAction, RunState } from "../../session/runner";
import type { PlanStep } from "../../session/planner";
import { useFitPair } from "./hooks/useFitOneLine";
import type { SessionRun } from "./hooks/useSessionRun";
import { stepTitle } from "./TodayView";
import { lineText } from "./lineText";
import { loopButtonLine } from "../../coach/loopLine";

// The coach's line (with its lamp) lived here; it is `containers/coach/CoachLine`
// now, without the lamp (DESIGN 2: the number carries the grade).

type T = ReturnType<typeof useTranslation>["t"];

/** What a timed step is called on its Start button and in its one-line how-to. */
function timedKind(step: PlanStep): "warmUp" | "yourTurn" | "jam" | "finisher" | "drill" {
  if (step.kind === "metronome") return step.why.code === "yourTurn" ? "yourTurn" : "warmUp";
  if (step.kind === "jam") return step.exerciseId ? "finisher" : "jam";
  return "drill";
}

export function timedStartKey(step: PlanStep): string {
  return `session.timed.start.${timedKind(step)}`;
}

/** One line on how a timed step goes, for its ready screen. */
export function timedHowKey(step: PlanStep): string {
  return `session.timed.how.${timedKind(step)}`;
}

export function bigLabel(action: BigAction, t: T): string {
  switch (action.kind) {
    case "playTake":
      // No tempo in a play label: the stepper beside it carries it (w3-attempt SPEC).
      return t("session.transport.play.start");
    case "startTimed":
      return t(timedStartKey(action.step));
    case "endTake":
      return t("session.transport.play.stop");
    case "again":
      // The same words wherever going again is offered (UX audit SES-4); the
      // tempo is the stepper's, which already shows the next Take's.
      return t("session.transport.play.goAgain");
    case "next":
      // P2 ("leave it") reads the same: Next, with where it goes (DESIGN 4.2, w3-attempt).
      return t("session.run.next", {
        title: stepTitle(action.step, t),
      });
    case "finish":
      return t("session.run.finish");
    case "close":
      return t("session.run.done");
    case "endLoop":
      return t("session.loop.stop");
    case "none":
      return "";
  }
}

/**
 * "Loop the first bar" (DESIGN 4.2): a tonal button with a verb, beside the
 * tempo controls, never inside the note. Only where the Session offers it.
 */
export function LoopButton({ session }: { session: SessionRun }) {
  const { t } = useTranslation();
  const offer = session.loop;
  if (!offer) return null;
  return (
    <button
      className="session-secondary"
      onClick={session.actions.startLoop}
      data-testid="session-loop"
      data-front={offer.front ? "" : undefined}
    >
      {lineText(t, loopButtonLine(offer.loop))}
    </button>
  );
}

/**
 * Whether the result's tonal row carries Faster. Not under P1 ("once more
 * here", DESIGN 4.2): the rule holds the tempo once, and the way up it keeps
 * one tap away is its own "Up to N"; a second way up beside it argued with
 * the hold. Slower stays.
 */
export function fasterOnRow(big: BigAction): boolean {
  return !(big.kind === "again" && big.onceMore);
}

export function TempoNudges({
  run,
  exercise,
  session,
  faster = true,
}: {
  run: RunState;
  exercise: Exercise | null;
  session: SessionRun;
  /** False leaves Faster off the row (see `fasterOnRow`). */
  faster?: boolean;
}) {
  const { t } = useTranslation();
  const can = tempoNudges(run, exercise);
  // A disabled button says why (UX audit SES-13). The title sits on a wrapper,
  // because a disabled button gets no pointer events to show its own.
  const why = (reason: "locked" | "floor" | "ceiling" | null) =>
    reason === "locked"
      ? t("session.run.tempoLocked")
      : reason === "floor"
        ? t("session.run.slowerFloor")
        : reason === "ceiling"
          ? t("session.run.fasterCeiling")
          : undefined;
  return (
    <div className="session-nudges">
      <span className="session-nudge-wrap" title={why(can.slowerWhy)} data-why={can.slowerWhy ?? undefined}>
        <button
          className="session-secondary"
          disabled={!can.slower}
          aria-describedby={can.slowerWhy ? "session-slower-why" : undefined}
          onClick={session.actions.slower}
          data-testid="session-slower"
        >
          {t("session.run.slower")}
        </button>
      </span>
      {faster && (
        <span className="session-nudge-wrap" title={why(can.fasterWhy)} data-why={can.fasterWhy ?? undefined}>
          <button
            className="session-secondary"
            disabled={!can.faster}
            aria-describedby={can.fasterWhy ? "session-faster-why" : undefined}
            onClick={session.actions.faster}
            data-testid="session-faster"
          >
            {t("session.run.faster")}
          </button>
        </span>
      )}
      {can.slowerWhy && (
        <span id="session-slower-why" className="sr-only">
          {why(can.slowerWhy)}
        </span>
      )}
      {faster && can.fasterWhy && (
        <span id="session-faster-why" className="sr-only">
          {why(can.fasterWhy)}
        </span>
      )}
    </div>
  );
}

/**
 * What the Take's Start says and does with grading in mind (owner, 2026-11-18:
 * "what if they don't want to turn on input?").
 *
 * - Not graded (grading off, or "Just play"): "Start, 80 BPM". The input is
 *   never mentioned.
 * - Not decided ("ask"): `ask`, and the ready screen shows two equal buttons,
 *   this one the graded Take.
 * - Graded with the input off: never a dead button (owner, beta 6). It offers
 *   to turn the input on and start, and while that happens it says so.
 */
export function startButton(
  session: SessionRun,
  listening: boolean,
  t: T,
): { label: string; busy: boolean; needsInput: boolean; ask: boolean } {
  const { run, big, inputStart } = session;
  const none = { busy: false, needsInput: false, ask: false };
  // The tour's look at a ready screen (card #50) is the calm one: no input
  // was asked for, so none is missing, and nothing is asked.
  if (big.kind !== "playTake" || session.preview) return { label: bigLabel(big, t), ...none };
  if (run.ungraded) return { label: t("session.transport.play.start"), ...none };
  if (session.asking) {
    if (inputStart.status === "starting") return { label: t("session.input.starting"), busy: true, needsInput: true, ask: false };
    return { label: t("session.transport.play.startGraded"), ...none, ask: true };
  }
  if (listening) return { label: bigLabel(big, t), ...none };
  if (inputStart.status === "starting") return { label: t("session.input.starting"), busy: true, needsInput: true, ask: false };
  return { label: t("session.input.turnOnAndStart"), busy: false, needsInput: true, ask: false };
}

/**
 * A label whose number stays on the line of the unit after it ("80 BPM"):
 * on a phone the graded answer takes two lines, and it broke as "Start take,
 * 80 / BPM · graded". The words are the same string; only the pair is held.
 */
function NumberWithUnit({ text }: { text: string }) {
  const parts = text.split(/(\d+\s+[^\s·・,，、]+)/);
  if (parts.length === 1) return <>{text}</>;
  return (
    <>
      {parts.map((part, i) =>
        i % 2 === 1 ? (
          <span key={i} className="session-keep">
            {part}
          </span>
        ) : (
          part
        ),
      )}
    </>
  );
}

/**
 * Grading not decided yet (owner, 2026-11-18): the graded Take and "Just play"
 * side by side, the same size, and "Remember my choice" under them. Neither
 * is the right answer; nothing here is red.
 */
export function AskStart({
  session,
  label,
  canStart,
  compact = false,
}: {
  session: SessionRun;
  /** The graded button's words (`startButton`). */
  label: string;
  canStart: boolean;
  /** A phone's sticky footer. */
  compact?: boolean;
}) {
  const { t } = useTranslation();
  const { run, actions } = session;
  const justPlay = t("session.ask.justPlay", { bpm: run.bpm });
  // On a phone the two answers share a row while each fits two lines (card #67).
  const pair = useRef<HTMLDivElement>(null);
  useFitPair(pair, `${label}|${justPlay}`);
  return (
    <div className="session-ask" data-place={compact ? "footer" : undefined} data-testid="session-ask">
      <div className="session-ask-buttons" ref={pair}>
        <button
          className="session-big"
          data-size="mid"
          onClick={canStart ? () => actions.decide(true) : undefined}
          aria-disabled={canStart ? undefined : true}
          data-testid="session-big"
        >
          <NumberWithUnit text={label} />
        </button>
        <button
          className="session-big"
          data-size="mid"
          onClick={canStart ? () => actions.decide(false) : undefined}
          aria-disabled={canStart ? undefined : true}
          data-testid="session-just-play"
        >
          {justPlay}
        </button>
      </div>
      <label className="session-ask-remember" data-testid="session-ask-remember">
        {/* The whole line is the hit area (a thumb's size); the box is drawn. */}
        <input
          type="checkbox"
          checked={session.askRemember}
          onChange={(e) => session.setAskRemember(e.currentTarget.checked)}
        />
        <span className="session-ask-box" aria-hidden="true" />
        <span>{t("session.ask.remember")}</span>
      </label>
    </div>
  );
}

/** The Take's own state: whether pressing Start would start it now. */
export function takeCanStart(session: SessionRun, _listening: boolean): boolean {
  // Off and graded, Start turns the input on first; while it comes on, a press
  // is kept and the Take starts once it is on. Pressable either way, never
  // dead: only a Take still loading holds it. A listen demo playing (card
  // #28) is not loading: Start stops it, and the Take starts once it is back.
  return session.prepared || session.listen?.active === true;
}

/**
 * Under a Take's ready screen: what the input is doing, in words, and the
 * ways out when it will not come on (owner, beta 6). Graded with the input
 * off, "Just play this one" is always offered; refused, the screen says what
 * went wrong and offers "Check my sound" and "Choose input". Not graded by
 * choice, or not decided yet, it says nothing about the input.
 */
export function ReadyInput({
  session,
  listening,
  hasSignal,
  onTestInput,
  onChooseInput,
  compact = false,
}: {
  session: SessionRun;
  listening: boolean;
  hasSignal: boolean;
  onTestInput: () => void;
  onChooseInput: () => void;
  /** In a phone's sticky footer: the same words and ways out, tighter. */
  compact?: boolean;
}) {
  const { t } = useTranslation();
  const { run, inputStart, actions } = session;
  if (run.phase !== "ready") return null;
  // The tour's look (card #50): nothing about the input, which it never asked for.
  if (session.preview) return null;
  const place = compact ? "footer" : undefined;
  // Listen first (card #28): while the demo plays, the input is not listening
  // for the player (the engine ignores it), so the line says what is going on.
  if (session.listen?.active) {
    return (
      <div className="session-input-note" role="status" data-place={place} data-testid="session-listen-note">
        <span className="session-input-dot" data-state="demo" aria-hidden="true" />
        <span>{t("session.practice.demoPlaying")}</span>
      </div>
    );
  }
  // Played without grading by choice: nothing about the input at all. The
  // bar's quiet "Not graded" chip is the one way back.
  if (run.ungraded === "gradingOff" || run.ungraded === "chosen") return null;
  if (run.ungraded) {
    return (
      <div className="session-input-note" role="status" data-place={place} data-testid="session-ungraded-note">
        <span className="session-input-dot" data-state="ungraded" aria-hidden="true" />
        <span>{t("session.ungraded.ready")}</span>
      </div>
    );
  }
  // Not decided yet: one plain line over the two buttons, no input state.
  if (session.asking && !listening && inputStart.status !== "starting") {
    return (
      <div className="session-input-note" role="status" data-place={place} data-testid="session-ask-note">
        <span>{t("session.ask.line")}</span>
      </div>
    );
  }
  if (listening) {
    const device = inputStart.device;
    return (
      <div className="session-input-note" role="status" data-place={place} data-testid="session-input-on">
        <span className="session-input-dot" data-state={hasSignal ? "on" : "quiet"} aria-hidden="true" />
        <span>
          {inputStart.fellBack
            ? t("session.input.fellBack", { device: device ?? t("session.input.defaultDevice") })
            : device
              ? t("session.input.listeningTo", { device })
              : t(hasSignal ? "session.run.hearing" : "session.run.waitingForSignal")}
        </span>
      </div>
    );
  }
  if (inputStart.status === "failed") {
    return (
      <div className="session-glass session-card session-input-failed" role="alert" data-place={place} data-testid="session-input-failed">
        <div className="session-why session-bad">{t(`session.input.failed.${inputStart.failure ?? "other"}`)}</div>
        <div className="session-input-actions">
          <button className="session-secondary" onClick={onTestInput} data-testid="session-check-sound">
            {t("session.run.checkSound")}
          </button>
          <button className="session-secondary" onClick={onChooseInput} data-testid="session-choose-input">
            {t("session.input.chooseInput")}
          </button>
          <button className="session-secondary" onClick={actions.playUngraded} data-testid="session-play-ungraded">
            {t("session.input.playUngraded")}
          </button>
        </div>
      </div>
    );
  }
  return (
    <div className="session-input-note" role="status" data-place={place} data-testid="session-no-input">
      <span className="session-input-dot" data-state="off" aria-hidden="true" />
      <span>
        {inputStart.status === "starting" ? t("session.input.startingLong") : t("session.run.noInput")}
      </span>
      <button className="session-secondary" onClick={actions.playUngraded} data-testid="session-play-ungraded">
        {t("session.input.playUngraded")}
      </button>
    </div>
  );
}
