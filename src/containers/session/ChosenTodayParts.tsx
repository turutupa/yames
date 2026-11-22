/**
 * Builds the exercises chosen for today ("Add to today", leg t2e) outside the
 * Session runner, and hands them in (`actions.setChosenParts`). Renders
 * nothing. With nothing chosen it loads neither the list nor the generator.
 *
 * Mounted once in the shell. Memoised on a stable callback, so the shell's
 * per-beat renders never reach it: it re-runs only when the stored choice,
 * the list or the language changes, none of which can happen during a Take.
 */
import { memo, useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import { NO_CHOSEN_KEYS_HANDED, useChosenTodayStored } from "../../session/chosenToday";
import type { ChosenParts, StoredChosenToday } from "../../session/chosenToday";
import { dayKey } from "../../session/swap";
import { myExercisesState, useMyExercises } from "../../session/myExercises";

type Props = { onParts: (parts: ChosenParts) => void };

/**
 * The stored keys, while they can still be planned: chosen today, or yesterday
 * (a Session that crosses midnight keeps resolving its part). Older ones never
 * load the list or the generator, so a key pressed once does not load them at
 * every launch after it (t2eb, review L1).
 */
export function liveChosenKeys(stored: StoredChosenToday | null, now: number): readonly string[] {
  if (!stored) return [];
  const yesterday = new Date(now);
  yesterday.setDate(yesterday.getDate() - 1);
  return stored.day === dayKey(now) || stored.day === dayKey(yesterday.getTime()) ? stored.keys : [];
}

function ChosenTodayPartsImpl({ onParts }: Props) {
  const stored = useChosenTodayStored();
  const keys = liveChosenKeys(stored, Date.now());
  useEffect(() => {
    if (keys.length === 0) onParts(NO_CHOSEN_KEYS_HANDED);
  }, [keys.length, onParts]);
  return keys.length > 0 ? <Build keys={keys} onParts={onParts} /> : null;
}

/**
 * How long Today's Start waits for a list the store has not answered for
 * (pol4): past it the keys count as resolved, and the plan is the one drawn.
 */
export const CHOSEN_LIST_WAIT_MS = 5000;

function Build({ keys, onParts }: Props & { keys: readonly string[] }) {
  const { t, i18n } = useTranslation();
  const list = useMyExercises();
  const joined = keys.join("\n");
  // pol4 (t2e L6): resolved only once the list was read; until then Today's Start waits and says so.
  const [waited, setWaited] = useState(false);
  const listRead = myExercisesState() !== "loading" || waited;
  useEffect(() => {
    if (listRead) return;
    const timer = setTimeout(() => setWaited(true), CHOSEN_LIST_WAIT_MS);
    return () => clearTimeout(timer);
  }, [listRead]);
  useEffect(() => {
    let live = true;
    const keysNow = joined.split("\n");
    const resolved = listRead ? keysNow : [];
    import("./chosenTodayBuild").then(
      ({ buildChosenParts }) => {
        if (live) onParts({ ...buildChosenParts(t, list, keysNow), resolved });
      },
      (err) => {
        // No builder, no documents: every one is left out, and Today says so.
        console.warn("[yames] could not load the exercise builder", err);
        if (live) onParts({ parts: [], unbuiltKeys: keysNow, resolved: keysNow });
      },
    );
    return () => {
      live = false;
    };
    // `t` follows the language; `joined` is the keys.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [joined, list, i18n.language, onParts, listRead]);
  return null;
}

export const ChosenTodayParts = memo(ChosenTodayPartsImpl);
