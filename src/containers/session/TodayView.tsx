/**
 * Today: the front door. The Session is already built, every line says why it is
 * there, and one press starts it. Choosing minutes rebuilds it.
 */
import { useCallback, useEffect, useMemo, useRef, useState, useSyncExternalStore } from "react";
import type { CSSProperties } from "react";
import { useTranslation } from "react-i18next";
import { FINISHER_MINUTES, MAX_GRADED, PLAN_MINUTES } from "../../session/planner";
import type { PlanStep } from "../../session/planner";
import { reasonLine } from "../../session/coachWords";
import { FIRST_PATH_ID } from "../../session/packs";
import { NO_PROGRESS } from "../../session/progress";
import type { PathDoc } from "../../paths/format";
import { TAKES_TO_READ } from "./hooks/useSessionRun";
import type { SessionRun } from "./hooks/useSessionRun";
import { todayLine, todayLineText } from "../../coach/todayLine";
import { useSongDue } from "./hooks/useSongDue";
import { CoachLine } from "../coach/CoachLine";
import { TodayReminder } from "./TodayReminder";
import { askCoach } from "../coach/askStore";
import { IS_MOBILE } from "../../platform";
import { lineText } from "./lineText";
import { bpmLine, pathTitleOf, planSources, roleKey, roleOf, rowKind, shortContext, shortReason, ticksOf } from "./todayPlan";
import { InstrumentNote } from "./InstrumentNote";
import { useNeck3d } from "./hooks/useNeck";
import { SwapButton, SwapMenu } from "./SwapMenu";
import { canSwap } from "../../session/swap";
import type { SwapChoice } from "../../session/swap";
import { showsFocusPicker } from "../../session/focus";
import { TodayFocusPicker } from "./TodayFocusPicker";
import {
  finisherRemovalNow,
  forgetFinisherRemoval,
  pressRemoveFinisher,
  pressRemoveUndo,
  removalShown,
  subscribeFinisherRemoval,
} from "./finisherRemove";
import { mineKeyOf, removeMine, undoMine } from "./mineRemove";
import type { MineRemoved } from "./mineRemove";
import "../../styles/session.css";

/** The staggered entrance the mocks give each block. */
export function rise(i: number): CSSProperties {
  return { "--i": i } as CSSProperties;
}

/**
 * The step's role in plain words ("Find your level", "Review"). The Path's kind
 * is the colour only (`data-kind`), never the text: the tag used to take its
 * colour from the kind and its words from the role, so MECHANICS and PLACEMENT
 * stood in one place meaning two things (panel review, 2026-11-17).
 */
export function StepTag({ step, paths }: { step: PlanStep; paths: readonly PathDoc[] }) {
  const { t } = useTranslation();
  return (
    <span className="session-tag session-role" data-kind={rowKind(step, paths)} data-role={roleOf(step)}>
      {t(roleKey(step))}
    </span>
  );
}

/** The separator of a one-line list of short facts. */
const DOT = " · ";

/**
 * The dot before a part of a `.session-dotline`. Real text, so the line
 * reads "A · B" to a screen reader and to `textContent`; the stylesheet puts
 * it in the part's left margin, where the line's own edge clips the one that
 * would start a wrapped line.
 */
function DotSep() {
  return <span className="session-dot-sep">{DOT}</span>;
}

/** Whose turn it is, above why this tempo. Only an Exercise step has one. */
export function ContextLine({ step }: { step: PlanStep | null }) {
  const { t } = useTranslation();
  if (!step || step.kind !== "exercise" || !step.context) return null;
  return (
    <div className="session-why session-context" data-code={step.context.code}>
      <b>{lineText(t, reasonLine(step.context))}</b>
    </div>
  );
}

/** A jam step has no title of its own; a warm-up names its Exercise. */
export function stepTitle(step: PlanStep, t: (key: string) => string): string {
  if (step.kind === "jam") return step.title ? `${t("session.step.jam")} · ${step.title}` : t("session.step.jam");
  if (step.kind === "drill") return t("session.step.drill");
  if (step.kind === "exercise" && step.role === "edge") return `${t("session.edge.kick")} · ${step.title}`;
  return step.title;
}

/**
 * The plan's last row in sight or not: "More below" shows while it is not, so
 * a list longer than its panel or the window says so (1024x700, 1280x560 with
 * twenty minutes). The observer's root is the viewport, which also counts the
 * list's own scroll clipping.
 */
function useEndInView(): [(el: HTMLElement | null) => void, boolean] {
  const [inView, setInView] = useState(true);
  const observer = useRef<IntersectionObserver | null>(null);
  const ref = useCallback((el: HTMLElement | null) => {
    observer.current?.disconnect();
    observer.current = null;
    if (!el || typeof IntersectionObserver === "undefined") return;
    // In view only when (all but a hair of) the row is: a list cut by a few
    // pixels scrolls too, and says so (the line above the plan made that case).
    observer.current = new IntersectionObserver(([entry]) => setInView(entry.intersectionRatio > 0.98), {
      threshold: [0, 0.9, 0.98, 1],
    });
    observer.current.observe(el);
  }, []);
  useEffect(() => () => observer.current?.disconnect(), []);
  return [ref, inView];
}

/** One row of the plan: dot, name, role and Path, reason, then minutes and tempo. */
function PlanRow({
  step,
  index,
  earlier,
  paths,
  showPath,
  rowRef,
  onStart,
  onSwap,
  swapOpen = false,
  onRemove,
  removeBusy = false,
  startHeld = false,
  onRemoveMine,
  removeMineHeld = false,
}: {
  step: PlanStep;
  index: number;
  earlier: readonly PlanStep[];
  paths: readonly PathDoc[];
  /** Name the Path on the meta line: only when more than one is active (UX audit TODAY-6). */
  showPath: boolean;
  rowRef?: (el: HTMLElement | null) => void;
  /** Start the Session at this row (owner, 2026-11-18). */
  onStart?: () => void;
  /** Open this row's Swap menu, from its button. Absent: the row cannot be swapped. */
  onSwap?: (anchor: HTMLElement) => void;
  swapOpen?: boolean;
  /** Today's finisher's row (fin1): "Remove from today", its own press beside the row. Absent: no such button. */
  onRemove?: () => void;
  /** The press is with the store: the button waits. */
  removeBusy?: boolean;
  /** The plan is still settling (pol4: the added exercises being built): the row's Start waits. */
  startHeld?: boolean;
  /** A YOUR EXERCISE row (w3-polish2 #179 item 8): "Remove from today", its own press beside the row. */
  onRemoveMine?: () => void;
  /** A run is going, or the added exercises are still being built: the button is there, and waits. */
  removeMineHeld?: boolean;
}) {
  const { t } = useTranslation();
  const pathTitle = showPath ? pathTitleOf(step, paths) : null;
  const bpm = bpmLine(step);
  const context = step.kind === "exercise" && step.context ? shortContext(step.context) : null;
  const look = {
    style: rise(index),
    "data-kind": rowKind(step, paths),
    "data-role": roleOf(step),
    "data-first": index === 0 ? "" : undefined,
  };
  const content = (
    <>
      <span className="session-plan-dot" aria-hidden="true">
        {index + 1}
      </span>
      <span className="session-plan-body">
        <span className="session-plan-title">{stepTitle(step, t)}</span>
        {/* "WARM-UP · NOT GRADED · Alternate Picking": its parts wrap whole,
            and a dot is never left at a line's end or start (card #67). */}
        <span className="session-plan-meta session-dotline">
          {t(roleKey(step))
            .split(DOT)
            .map((part, i) => (
              <span key={i} className="session-dot-part session-plan-role">
                {i > 0 && <DotSep />}
                {part}
              </span>
            ))}
          {pathTitle && (
            <span className="session-dot-part session-plan-path">
              <DotSep />
              {pathTitle}
            </span>
          )}
          {"swappedFrom" in step && step.swappedFrom && (
            <span className="session-dot-part session-plan-swapped" data-testid={`today-swapped-${index}`}>
              <DotSep />
              {t("session.today.swap.swapped")}
            </span>
          )}
        </span>
        <span className="session-why session-plan-why">
          {context && (
            <>
              <b className="session-context" data-code={step.kind === "exercise" ? step.context?.code : undefined}>
                {lineText(t, context)}
              </b>{" "}
            </>
          )}
          {lineText(t, shortReason(step, earlier))}
        </span>
      </span>
      <span className="session-plan-side">
        <span className="session-plan-mins">
          {step.minutes}
          <small>{t("session.today.min")}</small>
        </span>
        {bpm && <span className="session-plan-bpm">{lineText(t, bpm)}</span>}
      </span>
    </>
  );
  // The whole row is the button (owner, 2026-11-18): one press starts the
  // Session at this block. Its words are spans, as a button may hold no blocks.
  // Swap is a button of its own beside it, never inside it.
  const swap = onSwap ? (
    <span className="session-plan-swapcell">
      <SwapButton
        title={stepTitle(step, t)}
        open={swapOpen}
        onOpen={onSwap}
        testId={`today-swap-${index}`}
      />
    </span>
  ) : null;
  // fin1: the finisher's "Remove from today", in the same cell Swap uses. It
  // takes the finisher off today's plan; the jam itself stays where it is.
  const remove = onRemove ? (
    <span className="session-plan-swapcell">
      <button
        type="button"
        className="session-swap-btn session-remove-btn"
        aria-label={t("session.today.finisherRemoveLabel", { jam: step.kind === "jam" && step.title ? step.title : stepTitle(step, t) })}
        disabled={removeBusy}
        data-testid={`today-finisher-remove-${index}`}
        onClick={(e) => {
          e.stopPropagation();
          if (e.detail > 1) return;
          onRemove();
        }}
        onKeyDown={(e) => e.stopPropagation()}
      >
        <span className="session-swap-btn-word" aria-hidden="true">
          {t("session.today.finisherRemove")}
        </span>
      </button>
    </span>
  ) : null;
  // w3-polish2 #179 item 8: the player's own exercise has its "Remove from
  // today" in the same cell; it leaves today, and stays in My exercises.
  const removeMine = onRemoveMine ? (
    <span className="session-plan-swapcell">
      <button
        type="button"
        className="session-swap-btn session-remove-btn"
        aria-label={t("session.today.mineRemoveLabel", { title: stepTitle(step, t) })}
        disabled={removeMineHeld}
        data-testid={`today-mine-remove-${index}`}
        onClick={(e) => {
          e.stopPropagation();
          if (e.detail > 1) return;
          onRemoveMine();
        }}
        onKeyDown={(e) => e.stopPropagation()}
      >
        <span className="session-swap-btn-word" aria-hidden="true">
          {t("session.today.finisherRemove")}
        </span>
      </button>
    </span>
  ) : null;
  const side = swap ?? remove ?? removeMine;
  if (onStart) {
    return (
      <li ref={rowRef} className="session-plan-row" data-swap={side ? "" : undefined}>
        <button
          type="button"
          className="session-plan-item session-plan-swap session-plan-go"
          {...look}
          onClick={onStart}
          disabled={removeBusy || startHeld}
          aria-label={t("session.today.startHereLabel", { n: index + 1, title: stepTitle(step, t) })}
          data-testid={`today-row-${index}`}
        >
          {content}
          <span className="session-plan-here" aria-hidden="true">
            {t("session.today.startHere")}
          </span>
        </button>
        {side}
      </li>
    );
  }
  return (
    <li ref={rowRef} className="session-plan-item session-plan-swap" {...look}>
      {content}
    </li>
  );
}

/** The plan's minutes as one bar: a stretch per step, coloured by its kind. */
function TimeBar({ steps, paths, total }: { steps: readonly PlanStep[]; paths: readonly PathDoc[]; total: number }) {
  const { t } = useTranslation();
  const ticks = ticksOf(total);
  return (
    <div className="session-timebar" aria-hidden="true">
      <div className="session-timebar-bar">
        {steps.map((step) => (
          <span key={step.id} data-kind={rowKind(step, paths)} style={{ flexGrow: step.minutes }} />
        ))}
      </div>
      <div className="session-timebar-ticks">
        {ticks.map((m, i) => (
          <span key={m} style={{ left: `${(m / total) * 100}%` }} data-end={i === ticks.length - 1 ? "" : undefined}>
            {i === ticks.length - 1 ? t("session.today.minutes", { minutes: m }) : m}
          </span>
        ))}
      </div>
    </div>
  );
}

export function TodayView({
  session,
  onOpenTools,
  onOpenPaths,
  instrument,
  instrumentChosen = false,
  onOpenToolsList,
  onChangeInstrument,
}: {
  session: SessionRun;
  /**
   * The player's instrument. Anything but a guitar gets a calm note at the top
   * (guitar first, 2026-11-17); nothing is blocked. Absent in scenes and tests
   * that predate it, which then read as a guitar.
   */
  instrument?: string;
  /**
   * `instrument` is the player's own choice, not the electric-guitar fallback
   * (rem2c): only then does the reminder line name it.
   */
  instrumentChosen?: boolean;
  /** To the Tools list, from that note. */
  onOpenToolsList?: () => void;
  /** To the instrument setting, from that note. */
  onChangeInstrument?: () => void;
  /** "Open Tools": the Tools list. Opening on the last tool is a setting (Settings › General). */
  onOpenTools: () => void;
  /** To the Paths list: the way on when no Path is subscribed (QA 2026-11-17 #7). */
  onOpenPaths: () => void;
}) {
  const { t, i18n } = useTranslation();
  const { plan, minutes, setMinutes, myPaths, progress, actions } = session;
  // No neck here: an empty one pushed the plan below the fold (UX audit
  // TODAY-9). The input's state is the header's chip (TODAY-10).
  const neck3d = useNeck3d();
  const [endRef, endInView] = useEndInView();
  // rem2b: the reminder reuses the Session's Takes (null until a read of them
  // answered: rem2c, a failed read is not "no Takes"), and says nothing while
  // a Session is in progress.
  const runPhase = session.run?.phase ?? "idle";
  const reminder = (
    <TodayReminder
      takes={session.takesKnown && progress && progress !== NO_PROGRESS ? progress.takes : null}
      instrument={instrumentChosen ? instrument : undefined}
      sessionBusy={runPhase !== "idle" && runPhase !== "recap"}
    />
  );

  // The coach's one sentence above the plan (DESIGN 6.1): from stored rows
  // only, and absent when it would only repeat the rows.
  const grading = session.grading ?? "ask";
  // c5a2: a due Songs passage, one more sentence after the Path's (read once on mount).
  const songDue = useSongDue();
  const line = useMemo(
    () =>
      todayLine({ plan, progress, paths: session.paths, now: Date.now(), grading, takesRead: TAKES_TO_READ, songDue }),
    [plan, progress, session.paths, grading, songDue],
  );
  const said = line ? todayLineText(t, line) : null;
  // The whole line opens Ask about it, on a computer. A phone's Ask is the
  // header's labelled button: a sentence is no thumb target (DESIGN 3.6).
  const coachLine = said ? (
    <div className="session-today-line session-rise" style={rise(IS_MOBILE ? 2 : 4)} data-kind={line?.kind}>
      <CoachLine testId="today-line" onAsk={IS_MOBILE ? undefined : askCoach}>
        {said}
      </CoachLine>
    </div>
  ) : null;

  const weekday = new Intl.DateTimeFormat(i18n.language, { weekday: "long" }).format(new Date());
  const lead =
    plan.mood === "first"
      ? // The line says what a first Session finds; the kicker does not say it twice.
        line?.kind === "first"
        ? t("session.today.leadFirst")
        : t("session.today.leadFirstOutcome")
      : plan.mood === "back"
        ? // The plain fact, in the register of Today's line beneath it; no welcome.
          t("session.today.leadLast", { count: plan.daysAway ?? 0 })
        : weekday;

  // Subscribed to nothing: Today has no plan to build, so its one big action
  // is choosing a Path rather than a Start that cannot start.
  // Only once the Paths have loaded: before then nothing is subscribed either.
  const noPaths = session.paths.length > 0 && myPaths.length === 0;
  const steps = plan.steps;
  const planned = steps.reduce((sum, s) => sum + s.minutes, 0);
  // What Today plans from: the daily mix, or one Path chosen for today. Tests
  // and scenes that predate it plan from every subscribed Path.
  const today = session.today ?? { focus: "mix", paths: myPaths, focusedPath: null, emptyMix: false };
  const offMix = session.offMix ?? [];
  const picker = !noPaths && typeof session.setTodayFocus === "function" && showsFocusPicker(myPaths, offMix);
  // A Path's name on each row only says something when there are two or more.
  const showPath = today.paths.length > 1 || new Set(steps.flatMap((s) => ("pathId" in s && s.pathId ? [s.pathId] : []))).size > 1;
  // Which Path, Level and Step the plan is built from (acceptance P1-11).
  const sources = planSources(steps, session.paths, progress);
  // The row whose Swap menu is open, and the button it opened from.
  const [swapAt, setSwapAt] = useState<{ index: number; anchor: HTMLElement } | null>(null);
  const swapStep = swapAt ? steps[swapAt.index] : undefined;
  const closeSwap = useCallback(() => setSwapAt(null), []);
  const swapIndex = swapAt?.index ?? 0;
  const swapOptionsAt = actions.swapOptionsAt;
  const optionsFor = useCallback(
    (choice: SwapChoice) => swapOptionsAt(swapIndex, choice),
    [swapOptionsAt, swapIndex],
  );

  // fin1: "Remove from today" for today's finisher. Only outside a Session (the
  // run idle, as `make_finisher` is held by `outsideSession`), only for the
  // finisher the runner hands the planner (today's, its jam in the library).
  const finisher = session.finisherToday ?? null;
  const removal = useSyncExternalStore(subscribeFinisherRemoval, finisherRemovalNow, finisherRemovalNow);
  const removeHeld = runPhase !== "idle";
  // Review M1: the run's phase as last drawn, read at the press (as the coach's host reads `sessionActive`).
  const phaseNow = useRef(runPhase);
  phaseNow.current = runPhase;
  // Review L4: the pressed button goes with its row; focus goes to the receipt's Undo.
  const pressedEl = useRef<Element | null>(null);
  const undoRef = useRef<HTMLButtonElement>(null);
  const todayNow = actions.todayNow;
  const removeFinisher = useCallback(() => {
    if (!finisher || removeHeld) return;
    pressedEl.current = document.activeElement;
    void pressRemoveFinisher(finisher, typeof todayNow === "function" ? todayNow() : Date.now(), Date.now, () => phaseNow.current !== "idle");
  }, [finisher, removeHeld, todayNow]);
  // Review L1: leaving Today leaves the receipt behind (a save in flight goes on).
  useEffect(() => () => forgetFinisherRemoval(), []);
  const removalState = removal?.state;
  useEffect(() => {
    if (removalState === "settling" || !pressedEl.current) return;
    const at = document.activeElement;
    if (removalState === "live" && (!at || at === document.body || at === pressedEl.current)) undoRef.current?.focus();
    pressedEl.current = null;
  }, [removalState]);
  // Re-drawn once when the receipt's time is up.
  const [, setRemovalTick] = useState(0);
  const removalUntil = removal && removal.state !== "settling" ? removal.until : null;
  useEffect(() => {
    if (removalUntil === null) return;
    const left = removalUntil - Date.now();
    if (left <= 0) return;
    const timer = setTimeout(() => setRemovalTick((n) => n + 1), left + 20);
    return () => clearTimeout(timer);
  }, [removalUntil]);
  const removalSaid = removeHeld ? null : removalShown(removal, Date.now());
  const removeBusy = removal?.state === "settling";
  // pol4 (t2e L6): the exercises added to today are still being built; Start waits, and the line below says so.
  const chosenPending = session.chosenPending === true;
  const isFinisherRow = (step: PlanStep) =>
    !!finisher && step.kind === "jam" && "jamId" in step && step.jamId === finisher.jamId;

  // w3-polish2 #179 item 8: "Remove from today" on a YOUR EXERCISE row. The
  // same write as My exercises' "Take off today" (`mineRemove.ts`), a receipt
  // without the title (the row has just gone from above it), and Undo for the
  // same day. Held while a run is going or the added exercises are built.
  const [mineRemoved, setMineRemoved] = useState<MineRemoved | null>(null);
  const [mineFailed, setMineFailed] = useState(false);
  const mineBusy = useRef(false);
  const mineUndoRef = useRef<HTMLButtonElement>(null);
  const mineHeld = removeHeld || chosenPending;
  const clockNow = () => (typeof todayNow === "function" ? todayNow() : Date.now());
  const pressRemoveMine = async (key: string) => {
    if (mineBusy.current || phaseNow.current !== "idle") return;
    mineBusy.current = true;
    try {
      const done = await removeMine(key, clockNow());
      setMineFailed(done === "failed");
      setMineRemoved(done === "failed" || done === "unchanged" ? null : done);
    } finally {
      mineBusy.current = false;
    }
  };
  const pressUndoMine = async () => {
    if (!mineRemoved || mineBusy.current) return;
    mineBusy.current = true;
    try {
      const done = await undoMine(mineRemoved, clockNow());
      setMineFailed(done === "failed");
      if (done !== "failed") setMineRemoved(null);
    } finally {
      mineBusy.current = false;
    }
  };
  useEffect(() => {
    if (mineRemoved) mineUndoRef.current?.focus();
  }, [mineRemoved]);
  // Final panel (tech #3): a run starting retires the receipt and its Undo.
  useEffect(() => {
    if (runPhase === "idle") return;
    setMineRemoved(null);
    setMineFailed(false);
  }, [runPhase]);

  return (
    <div className="session-page session-today-page" data-testid="today" data-neck3d={neck3d}>
      <div className="session-today" data-steps={steps.length}>
        <div className="session-today-hero">
          {instrument && (
            <InstrumentNote
              instrument={instrument}
              onOpenTools={onOpenToolsList ?? onOpenTools}
              onChangeInstrument={onChangeInstrument ?? (() => {})}
            />
          )}
          <div className="session-today-head">
            <div className="session-kick session-rise" data-testid="today-lead">
              {lead.split(" · ").map((part, i) => (
                <span key={i}>
                  {i > 0 && " · "}
                  <span className="session-kick-part">{part}</span>
                </span>
              ))}
            </div>
            <div className="session-today-headline">
              <h1 className="session-mega session-rise" style={rise(1)}>
                {t("session.today.title")}
              </h1>
              {!noPaths && (
                <div className="session-today-minutes session-rise" style={rise(2)}>
                  {t("session.today.minutes", { minutes })}
                </div>
              )}
            </div>
            {sources.length > 0 && (
              <ul className="session-today-from session-rise" style={rise(2)} data-testid="today-from">
                {sources.map((src) => (
                  <li key={src.pathId}>
                    {src.levelId
                      ? t("session.today.from", {
                          path: src.title,
                          level: t(`session.paths.levelName.${src.levelId}`),
                          step: src.step,
                        })
                      : t("session.today.fromNoLevel", { path: src.title, step: src.step })}
                  </li>
                ))}
              </ul>
            )}
          </div>
          {/* Mock 12: on a phone the line sits under the title, above the minutes. */}
          {IS_MOBILE && reminder}
          {IS_MOBILE && coachLine}
          {/* The dock (fw-phonebar): on a phone, Start sits in a bar of the
              page's own colour stuck to the bottom of the scroll, so nothing
              shows through or around it. Elsewhere it is `display: contents`
              and the button is the hero's child as it always was. */}
          <div className="session-today-dock" data-testid="today-dock">
            {noPaths ? (
              <button
                className="session-big session-rise"
                style={rise(3)}
                onClick={onOpenPaths}
                data-testid="today-choose-path"
                data-tour="today-start"
              >
                {t("session.today.choosePath")}
              </button>
            ) : (
              <button
                className="session-big session-today-start session-rise"
                style={rise(3)}
                onClick={actions.startToday}
                disabled={steps.length === 0 || removeBusy || chosenPending}
                data-testid="today-start"
                data-tour="today-start"
              >
                <span className="session-today-start-word">{t("session.today.start")}</span>
                {steps[0] && <small className="session-today-start-next">{stepTitle(steps[0], t)}</small>}
              </button>
            )}
          </div>
          {!noPaths && (
            <>
              <div className="session-today-seg-label" id="session-minutes-label" data-tour="today-start">
                {t("session.today.howLong")}
              </div>
              <div className="session-seg" role="group" aria-labelledby="session-minutes-label" data-tour="today-start">
                {PLAN_MINUTES.map((m) => (
                  <button
                    key={m}
                    className={m === minutes ? "on" : ""}
                    aria-pressed={m === minutes}
                    onClick={() => setMinutes(m)}
                  >
                    {m}
                  </button>
                ))}
              </div>
              {picker && (
                <TodayFocusPicker paths={myPaths} focus={today.focus} onChange={session.setTodayFocus} />
              )}
            </>
          )}
        </div>

        <div className="session-today-plan">
          {!IS_MOBILE && reminder}
          {!IS_MOBILE && coachLine}
          {steps.length > 0 && (
            <div className="session-plan-head session-rise" style={rise(4)}>
              <div className="session-kick">{t("session.today.whatsIn")}</div>
              <div className="session-plan-total">
                {t("session.today.parts", { count: steps.length, minutes: planned })}
              </div>
            </div>
          )}
          {steps.length > 0 && <TimeBar steps={steps} paths={session.paths} total={planned} />}
          {steps.length > 0 && (
            // Keyed on the minutes: a new plan comes in as one, rows settling
            // in turn, rather than swapping under the pointer (TODAY-11).
            <ol className="session-plan-list" role="list" key={minutes} data-testid="today-plan">
              {steps.map((step, i) => (
                <PlanRow
                  key={step.id}
                  step={step}
                  index={i}
                  earlier={steps.slice(0, i)}
                  paths={session.paths}
                  showPath={showPath}
                  rowRef={i === steps.length - 1 ? endRef : undefined}
                  onStart={() => actions.startTodayAt(i)}
                  onSwap={
                    typeof swapOptionsAt === "function" && canSwap(step)
                      ? (anchor) => setSwapAt((open) => (open?.index === i ? null : { index: i, anchor }))
                      : undefined
                  }
                  swapOpen={swapAt?.index === i}
                  onRemove={!removeHeld && isFinisherRow(step) ? removeFinisher : undefined}
                  removeBusy={removeBusy}
                  startHeld={chosenPending}
                  onRemoveMine={(() => {
                    const key = mineKeyOf(step, session.chosenToday);
                    return key ? () => void pressRemoveMine(key) : undefined;
                  })()}
                  removeMineHeld={mineHeld}
                />
              ))}
            </ol>
          )}
          {swapAt && swapStep && (
            <SwapMenu
              key={`${swapAt.index}:${swapStep.id}:${"exerciseId" in swapStep ? swapStep.exerciseId : ""}`}
              step={swapStep}
              anchor={swapAt.anchor}
              paths={session.paths}
              optionsFor={optionsFor}
              onConfirm={(replacement) => actions.confirmSwap(swapAt.index, replacement)}
              onUndo={"swappedFrom" in swapStep && swapStep.swappedFrom ? () => actions.undoSwap(swapAt.index) : undefined}
              onClose={closeSwap}
            />
          )}
          {steps.length > 0 && !endInView && (
            <div className="session-plan-more" aria-hidden="true" data-testid="today-more">
              {t("session.today.moreBelow")}
            </div>
          )}
          {/* What the player added to today and is not in the plan, said, never dropped in silence (t2e). */}
          {((plan.chosenLeftOut ?? 0) > 0 ||
            session.chosenUnbuilt > 0 ||
            (plan.chosenReviewsMoved ?? 0) > 0 ||
            chosenPending) && (
            <div className="session-footnote" data-testid="today-chosen-left-out">
              {(plan.chosenLeftOut ?? 0) > 0 && (
                <span className="session-why">
                  {/* The true reason: more minutes help, or the Session's cap that they do not change (t2eb, M3). */}
                  {plan.chosenLeftOutWhy === "graded"
                    ? t("session.today.chosenLeftOutGraded", {
                        count: plan.chosenLeftOut,
                        max: MAX_GRADED,
                        taken: plan.chosenPathPlaces ?? 0,
                      })
                    : t("session.today.chosenLeftOut", { count: plan.chosenLeftOut, minutes: plan.minutes })}
                </span>
              )}
              {session.chosenUnbuilt > 0 && (
                <span className="session-why">{t("session.today.chosenUnbuilt", { count: session.chosenUnbuilt })}</span>
              )}
              {/* pol4 (t2e L2): a due review that made room for them is said, never dropped in silence. */}
              {(plan.chosenReviewsMoved ?? 0) > 0 && (
                <span className="session-why" data-testid="today-reviews-moved">
                  {t("session.today.chosenReviewsMoved", { count: plan.chosenReviewsMoved })}
                </span>
              )}
              {/* pol4 (t2e L6): Start waits while they are built, and says why. */}
              {chosenPending && (
                <span className="session-why" data-testid="today-chosen-building">
                  {t("session.today.chosenBuilding")}
                </span>
              )}
            </div>
          )}
          {/* Today's finisher when this plan does not play it, and when it would (c5a1bb, review M1 / M2). */}
          {plan.finisherLeftOut && steps.length > 0 && (
            <div className="session-footnote" data-testid="today-finisher-left-out">
              <span className="session-why">
                {plan.finisherLeftOut.why === "minutes"
                  ? t("session.today.finisherShort", { jam: plan.finisherLeftOut.jam, slot: FINISHER_MINUTES })
                  : t("session.today.finisherNoSlot", { jam: plan.finisherLeftOut.jam })}
              </span>
              {/* fin1: stored but with no place in this plan, it is taken off here, beside the line that says so. */}
              {finisher && !removeHeld && (
                <button
                  type="button"
                  className="session-link session-finisher-remove"
                  aria-label={t("session.today.finisherRemoveLabel", { jam: plan.finisherLeftOut.jam })}
                  disabled={removeBusy}
                  onClick={(e) => {
                    if (e.detail > 1) return;
                    removeFinisher();
                  }}
                  data-testid="today-finisher-remove-note"
                >
                  {t("session.today.finisherRemove")}
                </button>
              )}
            </div>
          )}
          {/* fin1: what "Remove from today" did, with Undo for its time; the jam itself is not touched. */}
          {removalSaid && (
            <div className="session-footnote session-finisher-removed" role="status" data-testid="today-finisher-removed">
              <span className="session-why">
                {removalSaid.kind === "receipt"
                  ? t("session.today.finisherRemoved", { jam: removalSaid.title })
                  : t(removalSaid.said.key, removalSaid.said.values)}
              </span>
              {removalSaid.kind === "receipt" && removalSaid.undo && (
                <button
                  ref={undoRef}
                  type="button"
                  className="session-link"
                  onClick={(e) => {
                    if (e.detail > 1) return;
                    void pressRemoveUndo();
                  }}
                  data-testid="today-finisher-remove-undo"
                >
                  {t("coachTools.undo.generic")}
                </button>
              )}
            </div>
          )}
          {/* w3-polish2 #179 item 8: what "Remove from today" on your own exercise did, with Undo. */}
          {!removeHeld && (mineRemoved || mineFailed) && (
            <div className="session-footnote session-mine-removed" role="status" data-testid="today-mine-removed">
              <span className="session-why">
                {t(mineFailed ? "session.myExercises.notSaved" : "session.today.mineRemoved")}
              </span>
              {mineRemoved && (
                <button
                  ref={mineUndoRef}
                  type="button"
                  className="session-link"
                  onClick={(e) => {
                    if (e.detail > 1) return;
                    void pressUndoMine();
                  }}
                  data-testid="today-mine-undo"
                >
                  {t("coachTools.undo.generic")}
                </button>
              )}
            </div>
          )}
          {(plan.skipped ?? []).length > 0 && (
            <div className="session-footnote session-skipped" data-testid="today-skipped">
              <span className="session-kick">{t("session.today.resting")}</span>
              {(plan.skipped ?? []).map((skip) => (
                <span key={skip.pathId} className="session-why">
                  {lineText(t, reasonLine(skip.why))}
                </span>
              ))}
            </div>
          )}
          {steps.length === 0 && (
            <div className="session-glass session-card session-col" data-testid="today-nothing" style={{ gap: 6 }}>
              <div className="session-why" data-testid="today-nothing-why">
                {noPaths
                  ? t("session.today.noPaths")
                  : today.emptyMix
                    ? t("session.today.focus.emptyMix")
                    : today.focusedPath
                      ? t("session.today.focus.nothingIn", { path: today.focusedPath.title })
                      : t("session.today.nothing")}
              </div>
              {!noPaths && (
                <button className="session-link" onClick={onOpenPaths}>
                  {t("session.today.choosePath")}
                </button>
              )}
            </div>
          )}
          {plan.mood === "first" && myPaths.some((p) => p.id === FIRST_PATH_ID) && (
            <p className="session-footnote session-today-tools">
              {t("session.today.toolsAsk")}{" "}
              <button className="session-link" onClick={onOpenTools}>
                {t("session.today.openTools")}
              </button>
            </p>
          )}
        </div>
      </div>
    </div>
  );
}
