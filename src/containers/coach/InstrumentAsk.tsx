/**
 * "What do you play?" (leg inst1; the relay, 2026-11-21: "where the instrument
 * matters, ask once, as a one-press chip, and store the answer").
 *
 * Asked only of a player whose instrument is the wizard's electric-guitar
 * fallback, and only where the instrument is named: under Today's reminder
 * line, and in the reminder's row in Settings → Coach while it is On. The
 * wizard's three answers, in its order and with its names (leg inst3: Electric
 * guitar, Acoustic guitar, Bass; it was "Guitar or bass?", whose "Guitar"
 * stored the electric one unasked), equal, nothing pre-selected. One press
 * stores the answer and shows
 * a receipt that says what changed, with an Undo that puts back exactly the
 * fallback, question included. Nothing here while the store is unread, while
 * the click sounds or a Session runs, or once the answer is stored.
 *
 * On Today (the host passes its clock, `now`) a third, quieter answer: "Not
 * now" (leg inst2). It hides the question on Today for seven days, then Today
 * asks once more; a second "Not now" ends it there. Settings → Coach keeps
 * asking with no "Not now", so the choice is always one press away. It is not
 * a choice of instrument: the reminder still says "practice". A receipt with
 * Undo, as a Hide's is.
 */
import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import { useTranslation } from "react-i18next";
import { coachKeyStates, coachStored, loadCoachStored, subscribeCoachStored } from "../../coach/store";
import { coachHeld, subscribeCoachSessionBusy } from "../../hooks/coachLoadGate";
import {
  answerInstrument,
  INSTRUMENT_ANSWERS,
  instrumentAskDue,
  instrumentAskMayShowToday,
  instrumentNotNowUndoGood,
  instrumentUndoGood,
  notNowInstrumentAsk,
  undoInstrumentAnswer,
  undoInstrumentNotNow,
  useInstrumentChoice,
  useInstrumentPickCount,
  type InstrumentAnswer,
  type InstrumentNotNow,
  type InstrumentUndo,
} from "../../instrumentChoice";
import "../../styles/coach.css";

type Receipt =
  | { answer: InstrumentAnswer; undo: InstrumentUndo; notSaved: boolean }
  | { answer: "notNow"; notNow: InstrumentNotNow; notSaved: boolean };

const noSubscribe = () => () => {};

/** Each answer's receipt: what was saved, and what follows it (inst1c's list). */
const SAVED: Readonly<Record<InstrumentAnswer, string>> = {
  "electric-guitar": "notebook.reminder.instrument.savedElectric",
  "acoustic-guitar": "notebook.reminder.instrument.savedAcoustic",
  bass: "notebook.reminder.instrument.savedBass",
};

export function InstrumentAsk({
  testId = "instrument-ask",
  held = false,
  now,
}: {
  testId?: string;
  held?: boolean;
  /** Today's one clock (the reminder's). Given: the question offers "Not now" and honours it. */
  now?: number;
}) {
  const { t } = useTranslation();
  const choice = useInstrumentChoice();
  // Read for its re-render: a press elsewhere (Settings → Devices, even of the
  // same id) retires the Undo below through `instrumentUndoGood` (inst3 LOW-3).
  useInstrumentPickCount();
  const gateHeld = useSyncExternalStore(subscribeCoachSessionBusy, coachHeld, coachHeld);
  const hold = held || gateHeld;
  const offersNotNow = now !== undefined;
  // The coach's store, only where "Not now" is offered (Settings does not read it).
  const stored = useSyncExternalStore(offersNotNow ? subscribeCoachStored : noSubscribe, coachStored, coachStored);
  const keyStates = useSyncExternalStore(offersNotNow ? subscribeCoachStored : noSubscribe, coachKeyStates, coachKeyStates);
  useEffect(() => {
    if (offersNotNow) void loadCoachStored().catch(() => {});
  }, [offersNotNow]);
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
  // Noted during the render the hold arrives in, not by a state update after
  // it: that would commit a second render once the Take has started (inst1b, L1).
  // The token is the press's own undo record, not the receipt object: a failed
  // save replaces the receipt with a `notSaved` copy, which must not bring a
  // retired Undo back (pol3c, inst2's LOW-1).
  const retiredUndo = useRef<InstrumentUndo | InstrumentNotNow | null>(null);
  const token = receipt ? (receipt.answer === "notNow" ? receipt.notNow : receipt.undo) : null;
  if (hold && token) retiredUndo.current = token;

  if (hold) return null;

  // A "Not now" answered since by another way (Settings → Coach, the wizard):
  // its receipt would promise a question that is no longer owed, and its Undo
  // would put back a record nothing reads (pol3c, inst2's LOW-2).
  if (receipt?.answer === "notNow" && !instrumentAskDue(choice)) return null;

  if (receipt) {
    // Gone too once the instrument moved by any other way (Settings, W1), or,
    // for "Not now", once its record moved.
    const undoGood =
      retiredUndo.current !== token &&
      (receipt.answer === "notNow" ? instrumentNotNowUndoGood(receipt.notNow) : instrumentUndoGood(receipt.undo));
    const said =
      receipt.answer === "notNow"
        ? receipt.notNow.forGood
          ? "notebook.reminder.instrument.notNowForGood"
          : "notebook.reminder.instrument.notNowHidden"
        : SAVED[receipt.answer];
    return (
      <div className="coach-answer instrument-ask" data-testid={`${testId}-receipt`}>
        <span className="coach-answer-q" role="status">
          {t(said)}
          {receipt.notSaved ? ` ${t("notebook.ui.notSaved")}` : ""}
        </span>
        {undoGood && (
          <button
            type="button"
            className="coach-chip coach-answer-btn"
            data-testid={`${testId}-undo`}
            onClick={() => {
              const saving =
                receipt.answer === "notNow" ? undoInstrumentNotNow(receipt.notNow) : undoInstrumentAnswer(receipt.undo);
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

  // Today: not within seven days of a "Not now", never after two, and not
  // until `coach.cards` is read. Settings: whenever it is owed.
  if (offersNotNow ? !instrumentAskMayShowToday(choice, stored.cards, keyStates.cards, now) : !instrumentAskDue(choice)) {
    return null;
  }

  // The wizard's own question and names (its first step asks the same thing).
  const question = t("instrumentPicker.title");
  const press = (answer: InstrumentAnswer) => {
    const done = answerInstrument(answer);
    if (!done) return;
    setUndoNotSaved(false);
    const next: Receipt = { answer, undo: done.undo, notSaved: false };
    setReceipt(next);
    void done.saved.then((ok) => {
      if (!ok && mounted.current) setReceipt((r) => (r === next ? { ...next, notSaved: true } : r));
    });
  };
  const putOff = () => {
    // The moment of the press, not the host's clock, is what is stored.
    const done = notNowInstrumentAsk(Date.now());
    if (!done) return;
    setUndoNotSaved(false);
    const next: Receipt = { answer: "notNow", notNow: done.notNow, notSaved: false };
    setReceipt(next);
    void done.saved.then((ok) => {
      if (!ok && mounted.current) setReceipt((r) => (r === next ? { ...next, notSaved: true } : r));
    });
  };
  return (
    <div className="coach-answer instrument-ask" role="group" aria-label={question} data-testid={testId}>
      <span className="coach-answer-q">
        {question}
        {undoNotSaved ? ` ${t("notebook.ui.notSaved")}` : ""}
      </span>
      {INSTRUMENT_ANSWERS.map((answer) => (
        <button
          key={answer}
          type="button"
          className="coach-chip coach-answer-btn"
          data-testid={`${testId}-${answer}`}
          onClick={() => press(answer)}
        >
          {t(`instrument.${answer}`)}
        </button>
      ))}
      {offersNotNow && (
        <button
          type="button"
          className="coach-chip coach-answer-btn instrument-ask-later"
          data-testid={`${testId}-not-now`}
          onClick={putOff}
        >
          {t("notebook.reminder.instrument.notNow")}
        </button>
      )}
    </div>
  );
}
