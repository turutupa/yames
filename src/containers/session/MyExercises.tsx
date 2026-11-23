/**
 * "My exercises" on the Paths screen (DESIGN 13, mock 17): the player's custom
 * Exercises, each built again from its recipe, with Play and Remove.
 *
 * Not shown at all while the list is empty. Remove is the player's own control,
 * with an Undo beside the list until the next Remove or until the screen is
 * left; nothing else removes one (the coach never does). A recipe this build
 * cannot make any more stays, says so, and can still be removed.
 */
import { useMemo, useState } from "react";
import { useTranslation } from "react-i18next";
import type { TFunction } from "i18next";
import type { Exercise, PathDoc } from "../../paths/format";
import { CUSTOM_PATH_ID, customPathDoc } from "../../paths/custom";
import type { CustomSummary } from "../../paths/custom";
import { tempoRange } from "../../session/coachWords";
import { shownCleanTempoOf, takesOf } from "../../session/progress";
import { bestRunShownOf, cleanTempoNeedOf, playedNoCleanLine } from "./playedLine";
import {
  myExercisesNow,
  myExercisesStoredEntries,
  removeMyExercise,
  restoreMyExercise,
  updateMyExercises,
  useMyExercises,
} from "../../session/myExercises";
import type { MyExercise, RemovedMyExercise } from "../../session/myExercises";
import {
  CHOSEN_TODAY_MAX,
  chosenKeysOn,
  keysOnList,
  updateChosenToday,
  useChosenTodayStored,
  withKeyAt,
  withKeyOnList,
  withoutKey,
} from "../../session/chosenToday";
import { dayKey } from "../../session/swap";
import { buildMyExercises, keyOf, myExerciseLine } from "../../session/myExerciseBuild";
import { HearItChip } from "../coach/HearItChip";
import type { SessionRun } from "./hooks/useSessionRun";

/**
 * The one-Step document a custom Exercise is played from, in the language on
 * screen: the generator's placeholder English replaced by the row's own line.
 */
export function playableDoc(t: TFunction, exercise: Exercise, summary: CustomSummary): PathDoc {
  const line = myExerciseLine(t, summary);
  const howTo = t("session.myExercises.howTo");
  const doc = customPathDoc({ ...exercise, title: line, purpose: line, howTo: [howTo], coachLine: howTo });
  const title = t("session.myExercises.title");
  return { ...doc, title, steps: doc.steps.map((s) => ({ ...s, title })) };
}

/** The section itself. Loaded lazily by `MyExercisesSection`, with the generator behind it. */
export default function MyExercisesList({ session, style }: { session: SessionRun; style?: React.CSSProperties }) {
  const { t } = useTranslation();
  const list = useMyExercises();
  const rows = useMemo(() => buildMyExercises(list), [list]);
  const [removed, setRemoved] = useState<RemovedMyExercise | null>(null);
  /** Why the last press changed nothing, said under the list (`session.myExercises.<notice>`). */
  const [notice, setNotice] = useState<null | "notSaved" | "undoFull" | "undoAlready" | "todayFull">(null);
  // "Add to today" (t2e): the keys chosen for today, and the last such press, for its Undo.
  // Today is the day of the plan's clock, the one Today and the Session read (t2eb, M4).
  const todayKeys = chosenKeysOn(useChosenTodayStored(), session.planClock);
  const [todayUndo, setTodayUndo] = useState<{ key: string; at: number; added: boolean; day: string } | null>(null);
  if (list.length === 0 && !removed && !notice && !todayUndo) return null;

  /**
   * "Add to today" / "Take off today": the player's press, the only writer of
   * today's choice. `wasIn` is what the row said: the press does that, on the
   * day it is pressed (the plan's clock moved to now), and nothing else.
   */
  const toggleToday = async (key: string, wasIn: boolean) => {
    const now = session.actions.todayNow();
    let at = -1;
    let full = false;
    const result = await updateChosenToday((keys) => {
      at = keys.indexOf(key);
      if (wasIn) return withoutKey(keys, key);
      // Only exercises still on the list fill a place (t2eb, review M2).
      const onList = new Set(myExercisesNow().flatMap((e) => keyOf(e) ?? []));
      full = keysOnList(keys, onList) >= CHOSEN_TODAY_MAX && !keys.includes(key);
      return withKeyOnList(keys, key, onList);
    }, now);
    if (result === "saved") {
      setTodayUndo({ key, at, added: !wasIn, day: dayKey(now) });
      setRemoved(null);
      setNotice(null);
    } else if (full) setNotice("todayFull");
    else if (result !== "unchanged") setNotice("notSaved");
  };
  const undoToday = async () => {
    if (!todayUndo) return;
    const { key, at, added, day } = todayUndo;
    const now = session.actions.todayNow();
    // An Undo belongs to the day of its press: after midnight there is nothing to undo (t2eb, review L4).
    if (dayKey(now) !== day) {
      setTodayUndo(null);
      return;
    }
    const result = await updateChosenToday(
      (keys) => (added ? withoutKey(keys, key) : withKeyAt(keys, key, at)),
      now,
    );
    if (result === "saved" || result === "unchanged") {
      setTodayUndo(null);
      setNotice(null);
    } else setNotice("notSaved");
  };

  // Both go through the store's one writer: it waits for the load and refuses
  // (and the player is told) when the stored list could not be read.
  const remove = async (entry: MyExercise) => {
    const got: { removed: RemovedMyExercise | null } = { removed: null };
    const result = await updateMyExercises((now) => {
      const r = removeMyExercise(now, entry, myExercisesStoredEntries());
      got.removed = r.removed;
      return r.removed ? r.list : null;
    });
    if (result === "saved" && got.removed) {
      setRemoved(got.removed);
      setTodayUndo(null);
      setNotice(null);
    } else if (result !== "unchanged") setNotice("notSaved");
  };
  const undo = async () => {
    if (!removed) return;
    const got: { refused: null | "already" | "full" } = { refused: null };
    const result = await updateMyExercises((now) => {
      const r = restoreMyExercise(now, removed, keyOf, myExercisesStoredEntries());
      got.refused = r.refused;
      return r.refused ? null : r.list;
    });
    const refused = got.refused;
    if (result === "saved") {
      setRemoved(null);
      setNotice(null);
    } else if (refused === "already") {
      // The same notes are on the list again: nothing to undo, and no second row.
      setRemoved(null);
      setNotice("undoAlready");
    } else if (refused === "full") {
      // Only an Add since the Remove fills the list (`restoreMyExercise`), and a
      // later Remove would replace this Undo: no press can bring it back, so the
      // Undo goes and the notice says only that (t2bb review, item 1).
      setRemoved(null);
      setNotice("undoFull");
    } else setNotice("notSaved"); // the Undo stays
  };

  return (
    <section
      className="session-pathgroup session-myex-group"
      data-testid="my-exercises"
      aria-labelledby="my-exercises-name"
    >
      <div className="session-pathgroup-head session-rise" style={style}>
        <h2 className="session-pathgroup-name" id="my-exercises-name">
          {t("session.myExercises.title")}
        </h2>
        <span className="session-why">{t("session.myExercises.intro")}</span>
      </div>
      <div className="session-myex-list">
        {rows.map(({ entry, built }, index) => {
          const key = keyOf(entry) ?? `broken-${index}`;
          if (!built.ok) {
            return (
              <div className="session-myex session-glass" key={key} data-testid="my-exercise" data-broken="">
                <div className="session-myex-text">
                  <div className="session-quiet">{t("session.myExercises.cantBuild")}</div>
                </div>
                <div className="session-myex-actions">
                  <button
                    type="button"
                    className="session-secondary session-myex-remove"
                    onClick={() => void remove(entry)}
                    data-testid="my-exercise-remove"
                  >
                    {t("session.myExercises.remove")}
                  </button>
                </div>
              </div>
            );
          }
          const { exercise, summary } = built;
          const line = myExerciseLine(t, summary);
          const range = tempoRange(exercise);
          const playedTakes = takesOf(session.progress, CUSTOM_PATH_ID, exercise.id);
          const played = playedTakes.length;
          const inToday = todayKeys.includes(key);
          // The clean tempo the app shows: a Take marked not fair left out (nf1).
          const clean = shownCleanTempoOf(session.progress, CUSTOM_PATH_ID, exercise.id);
          return (
            <div className="session-myex session-glass" key={key} data-testid="my-exercise" data-id={exercise.id}>
              <div className="session-myex-text">
                <div className="session-plan-title">{line}</div>
                {range && (
                  <div className="session-quiet session-exercise-tempo">
                    {[
                      range.subdivision ? t(`session.subdivision.${range.subdivision}`) : null,
                      range.to === null
                        ? t("session.paths.tempoFrom", { from: range.from })
                        : t("session.paths.tempoRange", { from: range.from, to: range.to }),
                    ]
                      .filter(Boolean)
                      .join(" · ")}
                  </div>
                )}
                {played > 0 && (
                  <div className="session-quiet">
                    <b>
                      {clean === null
                        ? playedNoCleanLine(
                            t,
                            played,
                            bestRunShownOf(session.progress.takes, playedTakes),
                            cleanTempoNeedOf(exercise),
                            Math.max(0, ...playedTakes.map((r) => r.bpm)),
                          )
                        : t("session.paths.playedClean", { count: played, bpm: clean })}
                    </b>
                  </div>
                )}
                {inToday && (
                  <div className="session-quiet" data-testid="my-exercise-in-today">
                    {t("session.myExercises.inToday")}
                  </div>
                )}
              </div>
              <div className="session-myex-actions">
                <HearItChip
                  hearKey={key}
                  source={() => ({ exercise, bpm: summary.startBpm })}
                  className="session-secondary"
                  testId="my-exercise-hear"
                />
                <button
                  type="button"
                  className="session-secondary"
                  onClick={() => {
                    const doc = playableDoc(t, exercise, summary);
                    session.actions.playExercise(doc, doc.steps[0], doc.steps[0].exercises[0]);
                  }}
                  data-testid="my-exercise-play"
                >
                  {t("session.paths.playThis")}
                </button>
                <button
                  type="button"
                  className="session-secondary session-myex-today"
                  onClick={() => void toggleToday(key, inToday)}
                  aria-label={t(
                    inToday ? "session.myExercises.takeOffTodayLabel" : "session.myExercises.addTodayLabel",
                    { what: line },
                  )}
                  data-testid="my-exercise-today"
                >
                  {t(inToday ? "session.myExercises.takeOffToday" : "session.myExercises.addToday")}
                </button>
                <button
                  type="button"
                  className="session-link session-myex-remove"
                  onClick={() => void remove(entry)}
                  aria-label={t("session.myExercises.removeLabel", { what: line })}
                  data-testid="my-exercise-remove"
                >
                  {t("session.myExercises.remove")}
                </button>
              </div>
            </div>
          );
        })}
      </div>
      {(removed || notice || todayUndo) && (
        <div className="session-myex-undo" role="status">
          <span className="session-quiet" data-testid="my-exercise-notice">
            {t(
              notice
                ? `session.myExercises.${notice}`
                : todayUndo
                  ? todayUndo.added
                    ? "session.myExercises.addedToday"
                    : "session.myExercises.takenOffToday"
                  : "session.myExercises.removed",
              // `graded`: the Session's cap, one more than today's (`CHOSEN_TODAY_MAX` says why).
              { max: CHOSEN_TODAY_MAX, graded: CHOSEN_TODAY_MAX + 1 },
            )}
          </span>
          {(removed || todayUndo) && (
            <button
              type="button"
              className="session-link"
              onClick={() => void (todayUndo ? undoToday() : undo())}
              data-testid="my-exercise-undo"
            >
              {t("session.myExercises.undo")}
            </button>
          )}
        </div>
      )}
    </section>
  );
}
