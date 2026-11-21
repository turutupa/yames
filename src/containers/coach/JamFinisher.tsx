/**
 * "Make this my finisher" under Jam's stage (leg c5a1b; DESIGN 3.6 and 8,
 * mock 09): one accent-tonal button with a verb, at the end of the tools'
 * coach row, while the band is stopped. Its press is the press
 * (`finisherPress.ts`): the receipt takes the button's place, with Undo for
 * its time. The jam that is today's finisher already says so quietly instead.
 *
 * Desktop only, as the tools' coach is (`ToolCoach`, c2a2). Renders nothing
 * while the band plays, and nothing on it changes per beat: the shell's
 * per-beat renders stop at `ToolCoach`'s memo.
 */
import { useEffect, useState, useSyncExternalStore } from "react";
import { useTranslation } from "react-i18next";
import type { Jam } from "../../jam/types";
import { useFinisherStored } from "../../session/finisherToday";
import {
  dropFinisherPress,
  finisherPressNow,
  finisherRow,
  finisherTodayForRow,
  pressFinisherUndo,
  pressMakeFinisher,
  subscribeFinisherPress,
} from "./finisherPress";
import { onePress } from "./askTools";

export function JamFinisher({ jam, isPlaying }: { jam: Pick<Jam, "id" | "name">; isPlaying: boolean }) {
  const { t } = useTranslation();
  const record = useSyncExternalStore(subscribeFinisherPress, finisherPressNow, finisherPressNow);
  const stored = useFinisherStored();
  // Re-drawn once when the receipt's time is up: the row is then the tag or the button.
  const [, setTick] = useState(0);
  const until = record && record.state !== "settling" ? record.until : null;
  useEffect(() => {
    if (until === null) return;
    const left = until - Date.now();
    if (left <= 0) return;
    const timer = setTimeout(() => setTick((n) => n + 1), left + 20);
    return () => clearTimeout(timer);
  }, [until]);
  // Another jam on the stage ends the receipt and spends its Undo. The band
  // starting does too: `ToolCoach` drops it, since this row is not mounted then.
  useEffect(() => {
    const r = finisherPressNow();
    if (r && r.jamId !== jam.id) dropFinisherPress();
  }, [jam.id]);

  if (isPlaying) return null;
  const now = Date.now();
  // Derived at every render (review H1): the stored key, today's day, the record's time.
  const row = finisherRow(record, finisherTodayForRow(stored, now), jam.id, now);
  if (row.kind === "receipt") {
    const mine = row.record;
    const live = row.undo;
    return (
      <div className="tool-coach-row jam-finisher" data-testid="jam-finisher">
        <p className="tool-coach-line jam-finisher-receipt" data-testid="jam-finisher-receipt" aria-live="polite">
          {t(mine.receipt.key, mine.receipt.values)}
          {mine.state === "live" && mine.note ? ` ${t(mine.note.key, mine.note.values)}` : ""}
        </p>
        {live && (
          <button
            type="button"
            className="btn-tonal tool-coach-act"
            data-testid="jam-finisher-undo"
            onClick={onePress(() => pressFinisherUndo())}
          >
            {t("coachTools.undo.generic")}
          </button>
        )}
      </div>
    );
  }
  if (row.kind === "tag") {
    return (
      <div className="tool-coach-row jam-finisher" data-testid="jam-finisher">
        <span className="tool-coach-spacer" />
        <span className="jam-finisher-tag" data-testid="jam-finisher-tag">
          {t("coachTools.finisherTag")}
        </span>
      </div>
    );
  }
  return (
    <div className="tool-coach-row jam-finisher" data-testid="jam-finisher">
      <span className="tool-coach-spacer" />
      <button
        type="button"
        className="btn-tonal tool-coach-act jam-finisher-make"
        data-testid="jam-finisher-make"
        onClick={onePress(() => pressMakeFinisher(jam.id))}
      >
        {t("coachTools.chip.makeFinisher")}
      </button>
    </div>
  );
}
