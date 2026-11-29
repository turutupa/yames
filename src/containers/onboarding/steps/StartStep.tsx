/**
 * Where do you start? — the first Path and its Level (owner, 2026-11-18: "make
 * sure the setup wizard stays relevant with the latest changes of the app").
 *
 * Levels decide where a Path starts now, and Today plans from the Paths the
 * player follows, so these two answers are what the first Session is built
 * from. The step writes them through `startPath`, the same subscribe and Level
 * logic the Path page runs (`useSessionRun`), so Today and the Path page show
 * the choice the moment the wizard closes.
 *
 * Selection is never navigation (`types.ts`): a card or a Level only stages
 * the choice; the commit runs on Next. Skip writes nothing, which leaves the
 * defaults a player who never opened the wizard gets: Rhythm Foundations, from
 * its first Level (`playerPaths`, `FIRST_PATH_ID`), the same Path the step
 * stages with no answer.
 *
 * What is staged on a first run: one optional question, "What do you want most right now?", and the curriculum map's
 * answer to it (`startRecommendation.ts`), Rhythm Foundations with no answer.
 * A recommendation can be two Paths; Next starts both, the first at the
 * Level shown. Any Path under it can be picked instead.
 *
 * A re-run starts on the Path the player follows (the first of them) at the
 * Level they chose, and Next with nothing changed writes nothing, so a player
 * who walked past this step keeps the Step they were on.
 */
import { useEffect, useMemo, useState } from "react";
import { useTranslation } from "react-i18next";
import type { PathDoc } from "../../../paths/format";
import { FIRST_PATH_ID, isRunnable } from "../../../session/packs";
import { chosenLevelOf, isSubscribed, levelEntryStep } from "../../../session/progress";
import type { PlayerProgress } from "../../../session/progress";
import { SUBSCRIPTION_CAP } from "../../../session/rotation";
import { pathTracks } from "../../../session/tracks";
import { levelsOf } from "../../../session/variants";
import { useWizardEnv } from "../WizardContext";
import type { WizardStepProps } from "./types";
import { START_GOALS, recommendStart } from "./startRecommendation";
import type { StartGoal } from "./startRecommendation";
import "../../../styles/onboarding-learning.css";

/**
 * The Paths a player can start, in the Paths screen's order: Foundations, How
 * harmony works, Technique, Styles, each in the curriculum map's order
 * (`pathTracks`). The wizard and the screen it leads to read the same way.
 */
export function startablePaths(paths: readonly PathDoc[]): PathDoc[] {
  return pathTracks(paths.filter((p) => isRunnable(p.id))).flatMap((track) => track.paths);
}

export type StartChoice = { pathId: string; levelId: string | null };

/** The Level a Path starts at for this player: the one chosen, else its first. */
export function levelFor(path: PathDoc, progress: PlayerProgress): string | null {
  return chosenLevelOf(progress, path)?.id ?? levelsOf(path)[0]?.id ?? null;
}

/**
 * What the step shows before the player touches it: the first Path they
 * follow, at its Level; on a first run, the Path everybody starts on.
 */
export function defaultStart(
  paths: readonly PathDoc[],
  progress: PlayerProgress,
  /** The Path this run already started (`OnboardingContext.startPathId`), first if still followed. */
  startedNow?: string,
): StartChoice | null {
  const offered = startablePaths(paths);
  if (offered.length === 0) return null;
  const ids = progress.states.filter((s) => isSubscribed(progress, s.pathId)).map((s) => s.pathId);
  if (startedNow && ids.includes(startedNow)) ids.unshift(startedNow);
  const followed = ids.map((id) => offered.find((p) => p.id === id)).find((p): p is PathDoc => !!p);
  const path = followed ?? offered.find((p) => p.id === FIRST_PATH_ID) ?? offered[0];
  return { pathId: path.id, levelId: levelFor(path, progress) };
}

/** The Paths this step will start, the first at `levelId`, and why (when it is a recommendation). */
export type StartPlan = { pathIds: string[]; levelId: string | null; whyKey: string | null };

/**
 * What the step stages: a Path the player picked; else the answer's
 * recommendation; else, on a re-run, the Path they follow; else the map's one
 * start (`recommendStart`).
 */
export function stagedStart(
  paths: readonly PathDoc[],
  progress: PlayerProgress,
  opts: { goal: StartGoal | null; pickedPathId: string | null; levelId: string | null; startedNow?: string },
): StartPlan | null {
  const offered = startablePaths(paths);
  const levelOf = (id: string) => {
    const p = offered.find((x) => x.id === id);
    return p ? levelFor(p, progress) : null;
  };
  const plan = (pathIds: string[], whyKey: string | null): StartPlan => ({
    pathIds,
    levelId: opts.levelId ?? levelOf(pathIds[0]),
    whyKey,
  });
  if (opts.pickedPathId && offered.some((p) => p.id === opts.pickedPathId)) return plan([opts.pickedPathId], null);
  if (opts.goal) {
    const rec = recommendStart(opts.goal, offered);
    return rec ? plan(rec.pathIds, rec.whyKey) : null;
  }
  const follows = progress.states.some((s) => isSubscribed(progress, s.pathId) && offered.some((p) => p.id === s.pathId));
  if (follows) {
    const back = defaultStart(paths, progress, opts.startedNow);
    return back ? { pathIds: [back.pathId], levelId: opts.levelId ?? back.levelId, whyKey: null } : null;
  }
  const rec = recommendStart(null, offered);
  return rec ? plan(rec.pathIds, rec.whyKey) : null;
}

/**
 * The Paths and the Level a run stages, from the answers kept in the machine
 * context: the goal (step A), a Path picked by hand (the "Choose a Path"
 * screen), and the Level (step B, local to it). Shared by the three screens so
 * each shows exactly what Next on step B will start.
 */
function useStaged(levelId: string | null) {
  const { learning, machineContext } = useWizardEnv();
  const { paths, progress } = learning;
  const offered = useMemo(() => startablePaths(paths), [paths]);
  const goal = machineContext.startGoal ?? null;
  const pickedPathId = machineContext.startPickedPathId ?? null;
  const startedNow = machineContext.startPathId;
  const staged = useMemo(
    () => stagedStart(paths, progress, { goal, pickedPathId, levelId, startedNow }),
    [paths, progress, goal, pickedPathId, levelId, startedNow],
  );
  const chosen = useMemo(
    () => (staged?.pathIds ?? []).map((id) => offered.find((p) => p.id === id)).filter((p): p is PathDoc => !!p),
    [staged, offered],
  );
  return { offered, staged, chosen, path: chosen[0] ?? null, goal };
}

/**
 * Step A — "Where do you start?": what the player wants most, one question.
 *
 * Four answers, each naming the Path it starts, and a quiet "Choose a Path
 * yourself" that opens its own screen. No answer is an answer: the lead line
 * names the Path Next starts with then (Rhythm Foundations, or on a re-run the
 * Path the player follows). Choosing is selection only; Next keeps the answer
 * in the machine context, where step B reads it. Nothing is written to the
 * store until step B's Next.
 */
export function StartStep(_props: WizardStepProps) {
  const { t, i18n } = useTranslation();
  const { learning, setStepCommit, setNextEnabled, setMachineContext, machineContext, jumpTo } = useWizardEnv();
  const { paths, progress } = learning;
  const offered = useMemo(() => startablePaths(paths), [paths]);
  // A Back to this step finds what was answered.
  const [goal, setGoal] = useState<StartGoal | null>(machineContext.startGoal ?? null);
  // What Next starts with no answer: the Path followed, else the map's start.
  const fallback = useMemo(
    () => stagedStart(paths, progress, { goal: null, pickedPathId: null, levelId: null, startedNow: machineContext.startPathId }),
    [paths, progress, machineContext.startPathId],
  );
  const fallbackTitle = offered.find((p) => p.id === fallback?.pathIds[0])?.title ?? "";
  const follows = progress.states.some((s) => isSubscribed(progress, s.pathId));

  useEffect(() => {
    // Open while the Paths load too: step B then starts what loads.
    setNextEnabled(true);
    setStepCommit(() =>
      setMachineContext({ startGoal: goal ?? undefined, startPickedPathId: undefined, startChoosing: false }),
    );
  }, [goal, setMachineContext, setNextEnabled, setStepCommit]);

  // Each answer says what it starts, in the Paths' own names.
  const goalPaths = (g: StartGoal) =>
    joinTitles(
      (recommendStart(g, offered)?.pathIds ?? [])
        .map((id) => offered.find((p) => p.id === id)?.title)
        .filter((x): x is string => !!x),
      i18n.language,
    );

  return (
    <div className="onboarding-step onboarding-start" data-testid="onboarding-start">
      <h2 className="onboarding-step-title" id="onboarding-title">
        {t("onboarding.start.title")}
      </h2>
      <p className="onboarding-step-subtitle" id="onboarding-start-goal" data-testid="onboarding-start-lead">
        {offered.length > 0 && t(follows ? "onboarding.start.leadNext" : "onboarding.start.lead", { path: fallbackTitle })}
      </p>

      {offered.length === 0 ? (
        <p className="onboarding-start-loading" role="status">
          {t("onboarding.start.loading")}
        </p>
      ) : (
        <>
          <div className="onboarding-start-goals" role="group" aria-labelledby="onboarding-start-goal">
            {START_GOALS.map((g) => {
              const on = g === goal;
              return (
                <button
                  key={g}
                  type="button"
                  className={`onboarding-start-goal${on ? " selected" : ""}`}
                  aria-pressed={on}
                  data-goal={g}
                  // Again on the chosen answer: no answer.
                  onClick={() => setGoal(on ? null : g)}
                >
                  <span className="onboarding-start-goal-text">
                    <span className="onboarding-start-goal-name">{t(`onboarding.start.goals.${g}`)}</span>
                    <span className="onboarding-start-goal-paths">{goalPaths(g)}</span>
                  </span>
                  <span className="onboarding-start-check" aria-hidden="true" />
                </button>
              );
            })}
          </div>
          {/* Every Path, on a screen of its own (2026-11-28: no list that
              grows the step). Navigation, not selection: it opens the screen. */}
          <button
            type="button"
            className="onboarding-start-all-toggle"
            onClick={() => {
              setMachineContext({ startChoosing: true });
              jumpTo("start-path");
            }}
          >
            {t("onboarding.start.allPaths")}
          </button>
        </>
      )}
    </div>
  );
}

/**
 * "Choose a Path": every Path, one track at a time, so the screen never
 * scrolls (2026-11-28). The track tabs are the Paths screen's four; the Path
 * staged now is pressed from the start, so Next always works. Its own Back
 * (the footer's) returns to step A.
 */
export function StartPathStep(_props: WizardStepProps) {
  const { t } = useTranslation();
  const { setStepCommit, setNextEnabled, setMachineContext } = useWizardEnv();
  const { offered, path } = useStaged(null);
  const tracks = useMemo(() => pathTracks(offered), [offered]);
  const [picked, setPicked] = useState<string | null>(null);
  const pickedId = picked ?? path?.id ?? null;
  const trackOfPick = tracks.find((tr) => tr.paths.some((p) => p.id === pickedId))?.id ?? tracks[0]?.id ?? null;
  const [trackId, setTrackId] = useState<string | null>(null);
  const shown = tracks.find((tr) => tr.id === (trackId ?? trackOfPick)) ?? tracks[0] ?? null;

  useEffect(() => {
    setNextEnabled(!!pickedId);
    setStepCommit(
      pickedId ? () => setMachineContext({ startPickedPathId: pickedId, startGoal: undefined }) : null,
    );
  }, [pickedId, setMachineContext, setNextEnabled, setStepCommit]);

  return (
    <div className="onboarding-step onboarding-start-pick" data-testid="onboarding-start-pick">
      <h2 className="onboarding-step-title" id="onboarding-title">
        {t("onboarding.start.pathTitle")}
      </h2>
      <p className="onboarding-step-subtitle">{t("onboarding.start.pathLead")}</p>
      {/* The tracks are a filter, drawn as tabs, not as answers. */}
      <div className="onboarding-start-tracks" role="group" aria-label={t("onboarding.start.pathTitle")}>
        {tracks.map((tr) => (
          <button
            key={tr.id}
            type="button"
            className={`onboarding-start-track-tab${tr.id === shown?.id ? " selected" : ""}`}
            aria-pressed={tr.id === shown?.id}
            data-track={tr.id}
            onClick={() => setTrackId(tr.id)}
          >
            {t(`session.paths.tracks.${tr.id}`)}
          </button>
        ))}
      </div>
      {shown && (
        <div className="onboarding-start-paths" role="group" aria-label={t(`session.paths.tracks.${shown.id}`)}>
          {shown.paths.map((p) => {
            const on = p.id === pickedId;
            return (
              <button
                key={p.id}
                type="button"
                className={`onboarding-start-path${on ? " selected" : ""}`}
                aria-pressed={on}
                data-path={p.id}
                onClick={() => setPicked(p.id)}
              >
                <span className="onboarding-start-path-title">{p.title}</span>
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
}

/**
 * Step B — your Level in that Path: three answers, each with where it starts.
 * The Level staged (the Path's first, or the one a re-run chose) is pressed
 * from the start, so Next always works. Next writes the choice through
 * `startPath`, as the Path page does: the first Path at this Level, and the
 * second of a recommendation at its own first Level.
 */
export function StartLevelStep(_props: WizardStepProps) {
  const { t } = useTranslation();
  const { learning, setStepCommit, setNextEnabled, setMachineContext } = useWizardEnv();
  const { progress, startPath } = learning;
  const [levelId, setLevelId] = useState<string | null>(null);
  const { staged, chosen, path, goal } = useStaged(levelId);
  const levels = path ? levelsOf(path) : [];
  const level = levels.find((l) => l.id === staged?.levelId) ?? levels[0] ?? null;
  // Pressed only when it is a choice: this run's press, or the Level a re-run
  // follows the Path at. A first run's default is named in the lead line, not
  // checked (the wiz1 rule, as on step A and the instrument cards).
  const chosenLevel = levelId ?? (path ? chosenLevelOf(progress, path)?.id ?? null : null);

  const following = progress.states.filter((s) => isSubscribed(progress, s.pathId)).length;
  const fresh = chosen.filter((p) => !isSubscribed(progress, p.id));
  const refused = fresh.length > 0 && following + fresh.length > SUBSCRIPTION_CAP;
  // Already followed at this Level: nothing to write, and writing would move
  // the player back to the Level's first open Step.
  const unchanged =
    !!path && isSubscribed(progress, path.id) && chosenLevelOf(progress, path)?.id === (level?.id ?? undefined);

  useEffect(() => {
    setNextEnabled(!refused);
    setStepCommit(
      path && !refused
        ? () => {
            if (!unchanged) startPath(path, level?.id ?? null);
            for (const other of chosen.slice(1)) {
              if (!isSubscribed(progress, other.id)) startPath(other, levelFor(other, progress));
            }
            setMachineContext({
              startPathId: path.id,
              startPathIds: chosen.map((p) => p.id),
              startGoal: goal ?? undefined,
            });
          }
        : null,
    );
  }, [path, chosen, level, refused, unchanged, goal, progress, startPath, setNextEnabled, setStepCommit, setMachineContext]);

  return (
    <div className="onboarding-step onboarding-start-level-step" data-testid="onboarding-start-level">
      <h2 className="onboarding-step-title" id="onboarding-title">
        {path ? t("onboarding.start.levelFor", { path: path.title }) : t("session.paths.level")}
      </h2>
      {level && (
        <p className="onboarding-step-subtitle" id="onboarding-start-level-lead">
          {t("onboarding.start.levelLead", { level: t(`session.paths.levelName.${level.id}`) })}
        </p>
      )}
      {!path && (
        <p className="onboarding-start-loading" role="status">
          {t("onboarding.start.loading")}
        </p>
      )}
      {path && (
        <div className="onboarding-start-levels" role="group" aria-labelledby="onboarding-title">
          {levels.map((l) => {
            const on = l.id === chosenLevel;
            const entry = levelEntryStep(progress, path, l);
            return (
              <button
                key={l.id}
                type="button"
                className={`onboarding-start-level${on ? " selected" : ""}`}
                aria-pressed={on}
                data-level={l.id}
                onClick={() => setLevelId(l.id)}
              >
                <span className="onboarding-start-goal-text">
                  <span className="onboarding-start-goal-name">{t(`session.paths.levelName.${l.id}`)}</span>
                  {entry && (
                    <span className="onboarding-start-goal-paths" data-testid={l.id === level?.id ? "onboarding-start-about" : undefined}>
                      {t("session.paths.levelStartsAt", { n: entry.order, title: entry.title })}
                    </span>
                  )}
                </span>
                <span className="onboarding-start-check" aria-hidden="true" />
              </button>
            );
          })}
        </div>
      )}
      {refused && (
        <p className="onboarding-start-cap" role="alert" data-testid="onboarding-start-cap">
          {t("session.paths.subscribeCap", { cap: SUBSCRIPTION_CAP })}
        </p>
      )}
    </div>
  );
}

type ListFormatCtor = new (locale?: string, options?: { type?: "conjunction" }) => { format(list: string[]): string };

/** "Rhythm Foundations and Know the Neck", the way this language joins a list (as in `JamView`). */
export function joinTitles(titles: string[], language: string): string {
  const ListFormat = (Intl as unknown as { ListFormat?: ListFormatCtor }).ListFormat;
  if (!ListFormat) return titles.join(", ");
  try {
    return new ListFormat(language, { type: "conjunction" }).format(titles);
  } catch {
    return titles.join(", ");
  }
}
