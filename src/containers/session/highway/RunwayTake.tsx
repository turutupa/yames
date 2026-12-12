/**
 * The Take screen in the "runway" view (plans/tasks/mvp/RUNWAY.md): the neck
 * straight-on above, six lanes of what comes next under it, one compact row of
 * numbers. The neck answers WHERE, the runway WHEN and WHAT NEXT.
 *
 * Behind the Neck / Runway / Tab switch, and the desktop's default since wave 3
 * (w3-neck). A theory Take has no runway: `SessionView` shows it the neck view
 * instead (`shownPracticeView`), so it never reaches this screen. Nothing here
 * decides anything: it reads the same Take, lights and engine position the
 * neck view reads.
 */
import { categoryTagKey, kindOfPath } from "../../../session/kind";
import { KeyChooser } from "../practice/KeyChooser";
import { useCallback, useEffect, useMemo, useRef } from "react";
import { useTranslation } from "react-i18next";
import { barLine } from "../../../session/coachWords";
import { currentStep, isEdgeStep } from "../../../session/runner";
import type { BeatPosition } from "../../../songs/position";
import type { SongScore } from "../../../songs/types";
import { TAKE_COUNT_IN_BARS } from "../../../session/take";
import { useNeck } from "../../../stage3d/api";
import type { NeckView } from "../../../stage3d/api";
import type { SessionRun } from "../hooks/useSessionRun";
import { fingeredNotes, kindOfMark, useNeckSlot, useNeckTake, zoomOf } from "../hooks/useNeck";
import type { TimingMark } from "../../songs/review/marks";
import { lineText } from "../lineText";
import { AskStart, LoopButton, ReadyInput, TempoNudges, bigLabel, startButton, takeCanStart } from "../parts";
import { TakeOrder } from "../../coach/CoachLine";
import { ReadyNote, takeOrderText, useNextCue } from "../SessionCoach";
import { Runway } from "./Runway";
import { ghostNeck, runwayModel } from "./runwayModel";
import type { Judged } from "./runwayModel";
import { PracticeViewSwitch } from "../practice/PracticeViewSwitch";
import { InSessionBar } from "../practice/PracticeChrome";
import { IS_MOBILE } from "../../../platform";
import { HandLine, handOf } from "../practice/HandLine";
import { useWatch } from "../practice/useWatch";
import { WatchRow } from "../practice/WatchControls";
import { usePracticeCursor } from "../practice/usePracticeCursor";
import { nextOnsetIndex } from "./runwayModel";
import { exerciseWords } from "../../../session/exerciseWords";

/** The neck is told verdicts as colours here, not plucks (see `ghostNeck`). */
const NO_PLUCKS: ReadonlyMap<number, TimingMark> = new Map();

/** A score for the cursor hook while there is no Take (it does not run then). */
const EMPTY_SCORE = { bars: [], notes: [], ticksPerQuarter: 960 } as unknown as SongScore;

/** A Theory Exercise is about WHERE: the runway folds to one lane and the neck takes the room. */
export function isTheoryTake(session: SessionRun): boolean {
  return kindOfPath(session.paths, session.take?.pathId) === "theory";
}

export function RunwayTakeScreen({
  session,
  beat,
  isPlaying,
  listening,
  hasSignal,
  viewKey,
  onTestInput,
  onChooseInput,
}: {
  session: SessionRun;
  beat: BeatPosition | null;
  isPlaying: boolean;
  listening: boolean;
  hasSignal: boolean;
  viewKey?: string;
  onTestInput: () => void;
  onChooseInput: () => void;
}) {
  const { t } = useTranslation();
  const { run, take, exercise, live, lights, big, engineTrouble, actions } = session;
  const running = run.phase === "playing";
  const theory = isTheoryTake(session);
  const neck = useNeck();
  // Watch and Sound, as on the other views (acceptance 5, P1-1).
  const watch = useWatch({
    take: run.phase === "ready" ? take : null,
    running,
    listen: session.listen,
    beat,
    isPlaying,
    view: session.practiceView,
  });

  // The neck straight-on over the Exercise's frets; its shape quiet, the next
  // note amber and the one after a ghost (the runway moves those on).
  const played = take?.exercise.notes ?? exercise?.notes ?? [];
  const position = (take?.exercise ?? exercise)?.position;
  // Fingers on the dots, as on the neck view; letters only for theory (the owner, 2026-11-18).
  const shape = useMemo(() => fingeredNotes(played, position, "aim", theory), [played, position, theory]);
  const model = useMemo(() => (take ? runwayModel(take, TAKE_COUNT_IN_BARS) : null), [take]);
  // One picture at a time (the owner, 2026-11-16: "users only have one pair of
  // eyes"). Before the Take the neck shows where the hand goes; while it runs
  // the runway alone says what comes next. Theory is about where, so it keeps
  // the neck and has no runway. Watch shows what the Take will: the runway
  // moving, from Watch's own position.
  const runwayOn = (running || watch.showing) && !theory;
  const neckOn = !runwayOn;
  const view: NeckView = useMemo(
    () => (neckOn ? ({ ...zoomOf(played), flat: true } as NeckView) : ({ kind: "hidden" } as NeckView)),
    [played, neckOn],
  );
  const first = useMemo(() => (model ? ghostNeck(shape, model.onsets, 0) : shape), [shape, model]);
  const slot = useNeckSlot(view, first);
  // The frame cap while the Take runs; no plucks, so the stage draws a frame
  // per change instead of every frame a string rings.
  useNeckTake(take, NO_PLUCKS, running && isPlaying);
  const shown = useRef<{ index: number; judged: Judged | null }>({ index: 0, judged: null });
  const draw = useCallback(() => {
    if (!model) return;
    neck.setNotes(ghostNeck(shape, model.onsets, shown.current.index, shown.current.judged), { fade: 0 });
  }, [neck, shape, model]);
  const onNext = useCallback(
    (index: number) => {
      shown.current.index = index;
      draw();
    },
    [draw],
  );
  // The note just judged, in its verdict's colour (the same lights the runway uses).
  useEffect(() => {
    if (!model) return;
    let last: [number, TimingMark] | null = null;
    for (const entry of lights) last = entry;
    const kind = last ? kindOfMark(last[1]) : null;
    const places = last ? model.onsets.find((o) => o.id === last![0])?.places : undefined;
    const judged = kind && places ? { places, kind } : null;
    if (!judged && !shown.current.judged) return;
    shown.current.judged = judged;
    draw();
  }, [lights, model, draw]);

  // Theory has no runway: Watch moves NEXT along the neck itself.
  const theoryWatch = theory && watch.showing;
  const onWatchTick = useCallback(
    (tick: number) => {
      if (!model) return;
      const index = nextOnsetIndex(model.onsets, tick, model.barLength / 32);
      if (index !== shown.current.index) onNext(index);
    },
    [model, onNext],
  );
  useEffect(() => {
    if (!theoryWatch && !running) onNext(0);
  }, [theoryWatch, running, onNext]);
  usePracticeCursor({
    score: take?.score ?? EMPTY_SCORE,
    countInTicks: model?.countInTicks ?? 0,
    endTick: model?.endTick ?? 0,
    beat: watch.beat,
    playing: theoryWatch && watch.playing,
    onTick: onWatchTick,
  });
  // The cue for this Take: the same sentence as the ready note's headline.
  const cue = useNextCue(session);

  const step = currentStep(run);
  if (!exercise || !take || !step) return null;

  const pathTitle = session.paths.find((p) => p.id === take.pathId);
  const stepNumber = pathTitle?.steps.find((s) => s.exercises.some((e) => e.id === exercise.id))?.order;
  const bar = barLine(exercise, run.bpm);
  // The played variant's words and hand, the Exercise's where it has none.
  const playedEx = take.exercise ?? exercise;
  const words = exerciseWords(exercise, playedEx);
  const scored = live.heard + live.missed;
  const canStart = takeCanStart(session, listening);
  const start = startButton(session, listening, t);
  const order = takeOrderText(exercise, cue);
  const kind = isEdgeStep(step)
    ? t("session.edge.kick")
    : t(categoryTagKey(session.paths, take.pathId));

  return (
    <div
      className="session-body"
      data-testid="session-take"
      data-phase={run.phase}
      data-view="runway"
      data-theory={theory ? "" : undefined}
    >
      {/* The kicker over the title, as on the neck's head (owner, 2026-11-18). */}
      <div className="session-takeinfo">
        <div className="session-takeinfo-text">
          <span className="session-kick">
            {kind}
            {pathTitle && ` · ${t("session.run.pathStep", { path: pathTitle.title, step: stepNumber ?? 1 })}`}
          </span>
          <div className="practice-title-row">
            <h2 className="session-h3">{exercise.title}</h2>
            {!running && (
              <KeyChooser
                choices={session.keyChoices}
                seed={session.keySeed}
                chosen={session.keyChosen}
                onChoose={session.chooseKey}
              />
            )}
          </div>
          {/* What the Exercise is, not the planner's reason (UX audit TODAY-8). */}
          {!running && words.purpose && <span className="session-why">{words.purpose}</span>}
        </div>
        <InSessionBar when={IS_MOBILE && running}>
          <PracticeViewSwitch
            view={session.practiceView}
            onChange={session.setPracticeView}
            locked={running}
            keyLabel={viewKey}
          />
        </InSessionBar>
      </div>

      <div className="session-compact" data-testid={running ? "session-live" : undefined}>
        {running ? (
          <>
            <span className="session-compact-stat">
              <b className={scored > 0 ? "session-good" : "session-stat-none"}>
                {scored > 0 ? `${Math.round((live.heard / scored) * 100)}%` : "–%"}
              </b>
              <span>{t("session.run.heardSoFar")}</span>
            </span>
            <span className="session-compact-stat">
              <b>
                {live.bars}
                <span className="session-stat-of"> / {take.bars}</span>
              </b>
              <span>{t("session.run.bars")}</span>
            </span>
            {/* The one order, fixed for the Take (DESIGN 3.4); nothing when
                the cue is too long for it. */}
            {order && (
              <span className="session-compact-coach">
                <TakeOrder text={order} />
              </span>
            )}
          </>
        ) : (
          // The coach's note: one thing to do before the Take (DESIGN 4.1),
          // where the coach's line sat beside the tempo.
          <div className="session-brief">
            <ReadyNote session={session} step={step} stepNumber={stepNumber} watch={watch} />
          </div>
        )}
        <span className="session-compact-stat session-compact-bpm">
          <b>{run.bpm}</b>
          <span>{t("session.run.bpm")}</span>
        </span>
      </div>

      {neckOn && <div className="session-slot" data-runway-neck="" ref={slot} aria-hidden="true" />}

      {runwayOn && (
        <Runway
          key={running ? "take" : "watch"}
          take={take}
          beat={running ? beat : watch.beat}
          playing={running ? isPlaying : watch.playing}
          lights={lights}
          collapsed={false}
          onNext={onNext}
        />
      )}

      {!running && <WatchRow watch={watch} />}

      <div className="session-actions">
        <div className="session-runway-notes">
          {/* The ready screen keeps the one picture a hand needs before it
              plays, the neck (WHERE). The runway is WHEN, so it has nothing to
              say until the Take runs, and a frozen strip beside the neck would
              be two pictures at once (QA 2026-11-17 #19). Theory has no runway. */}
          {!running && !theory && !watch.showing && (
            <span className="session-why session-runway-later" data-testid="runway-later">
              {t("session.runway.later")}
            </span>
          )}
          {!running && <HandLine position={handOf(playedEx)} />}
          {!running && words.howTo[0] && <span className="session-why">{words.howTo[0]}</span>}
          {/* Further how-to lines (a variant's key and frets), quieter. */}
          {!running &&
            words.howTo.slice(1).map((line, i) => (
              <span key={i} className="session-why session-how-more" data-testid="session-how-more">
                {line}
              </span>
            ))}
          {/* The bar is what is graded: not said to a player who chose to just play. */}
          {!running && bar && run.ungraded !== "gradingOff" && run.ungraded !== "chosen" && (
            <span className="session-why session-runway-passmark">{lineText(t, bar)}</span>
          )}
          {!running && (
            <ReadyInput
              session={session}
              listening={listening}
              hasSignal={hasSignal}
              onTestInput={onTestInput}
              onChooseInput={onChooseInput}
            />
          )}
          {engineTrouble && (
            <div className="session-glass session-card" role="alert">
              <div className="session-why session-bad">{t("session.run.engineTrouble")}</div>
            </div>
          )}
        </div>
        {/* The nudges and the button travel together, as on the other views:
            on a phone the pair sticks to the bottom of the window, so Start
            is on the first screen under the runway's notes too (owner,
            2026-11-18). A plain run of the row on a desktop. */}
        <div className="session-go" data-testid="session-go">
          {!running && session.loop?.front && <LoopButton session={session} />}
          {!running && <TempoNudges run={run} exercise={exercise} session={session} />}
          {!running && session.loop && !session.loop.front && <LoopButton session={session} />}
          {!running && start.ask ? (
            <AskStart session={session} label={start.label} canStart={canStart} />
          ) : (
            <button
              className="session-big"
              data-size="mid"
              onClick={!running && !canStart ? undefined : actions.go}
              aria-disabled={!running && !canStart ? true : undefined}
              aria-busy={start.busy ? true : undefined}
              data-input={!running && start.needsInput ? (start.busy ? "starting" : "off") : undefined}
              data-testid="session-big"
            >
              {running ? bigLabel(big, t) : start.label}
            </button>
          )}
        </div>
      </div>

      {live.countingIn && running && (
        <div className="session-count" role="status">
          {t("session.run.countIn")}
        </div>
      )}
    </div>
  );
}
