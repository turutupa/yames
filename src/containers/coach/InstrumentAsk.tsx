/**
 * "Guitar or bass?" (leg inst1; the relay, 2026-11-21: "where the instrument
 * matters, ask once, as a one-press chip, and store the answer").
 *
 * Asked only of a player whose instrument is the wizard's electric-guitar
 * fallback, and only where the instrument is named: under Today's reminder
 * line, and in the reminder's row in Settings → Coach while it is On. Two
 * equal answers, nothing pre-selected. One press stores the answer and shows
 * a receipt that says what changed, with an Undo that puts back exactly the
 * fallback, question included. Nothing here while the store is unread, while
 * the click sounds or a Session runs, or once the answer is stored.
 */
import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import { useTranslation } from "react-i18next";
import { coachHeld, subscribeCoachSessionBusy } from "../../hooks/coachLoadGate";
import {
  answerInstrument,
  instrumentAskDue,
  instrumentUndoGood,
  undoInstrumentAnswer,
  useInstrumentChoice,
  type InstrumentAnswer,
  type InstrumentUndo,
} from "../../instrumentChoice";
import "../../styles/coach.css";

type Receipt = { answer: InstrumentAnswer; undo: InstrumentUndo; notSaved: boolean; retired: boolean };

export function InstrumentAsk({ testId = "instrument-ask", held = false }: { testId?: string; held?: boolean }) {
  const { t } = useTranslation();
  const choice = useInstrumentChoice();
  const gateHeld = useSyncExternalStore(subscribeCoachSessionBusy, coachHeld, coachHeld);
  const hold = held || gateHeld;
  const [receipt, setReceipt] = useState<Receipt | null>(null);
  // An Undo whose save did not land: said under the question it put back.
  const [undoNotSaved, setUndoNotSaved] = useState(false);
  const mounted = useRef(true);
  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
    };
  }, []);

  // A Take (or a Session) retires the Undo; the receipt stays a plain line.
  useEffect(() => {
    if (hold) setReceipt((r) => (r && !r.retired ? { ...r, retired: true } : r));
  }, [hold]);

  if (hold) return null;

  if (receipt) {
    // Gone too once the instrument moved by any other way (Settings, W1).
    const undoGood = !receipt.retired && instrumentUndoGood(receipt.undo);
    return (
      <div className="coach-answer instrument-ask" data-testid={`${testId}-receipt`}>
        <span className="coach-answer-q" role="status">
          {t(receipt.answer === "bass" ? "notebook.reminder.instrument.savedBass" : "notebook.reminder.instrument.savedGuitar")}
          {receipt.notSaved ? ` ${t("notebook.ui.notSaved")}` : ""}
        </span>
        {undoGood && (
          <button
            type="button"
            className="coach-chip coach-answer-btn"
            data-testid={`${testId}-undo`}
            onClick={() => {
              const saving = undoInstrumentAnswer(receipt.undo);
              if (!saving) return;
              setReceipt(null);
              setUndoNotSaved(false);
              void saving.then((ok) => {
                if (!ok && mounted.current) setUndoNotSaved(true);
              });
            }}
          >
            {t("notebook.ui.undo")}
          </button>
        )}
      </div>
    );
  }

  if (!instrumentAskDue(choice)) return null;

  const question = t("notebook.reminder.instrument.ask");
  const press = (answer: InstrumentAnswer) => {
    const done = answerInstrument(answer);
    if (!done) return;
    setUndoNotSaved(false);
    setReceipt({ answer, undo: done.undo, notSaved: false, retired: false });
    void done.saved.then((ok) => {
      if (!ok && mounted.current) setReceipt((r) => (r && r.undo === done.undo ? { ...r, notSaved: true } : r));
    });
  };
  return (
    <div className="coach-answer instrument-ask" role="group" aria-label={question} data-testid={testId}>
      <span className="coach-answer-q">
        {question}
        {undoNotSaved ? ` ${t("notebook.ui.notSaved")}` : ""}
      </span>
      {(["guitar", "bass"] as const).map((answer) => (
        <button
          key={answer}
          type="button"
          className="coach-chip coach-answer-btn"
          data-testid={`${testId}-${answer}`}
          onClick={() => press(answer)}
        >
          {t(`notebook.reminder.instrument.${answer}`)}
        </button>
      ))}
    </div>
  );
}
