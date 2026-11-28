import { useTranslation } from "react-i18next";
import { saveWarmupNoteNames, useWarmupNoteNames } from "../../coach/warmupNoteNames";
import { askTakeGate, getAskState, settleAskTurn, updateAskTurn, type AskTurn } from "./askStore";

type PreferenceTurn = Extract<AskTurn, { kind: "warmupNoteNames" }>;

export function WarmupNoteNamesOffer({ turn }: { turn: PreferenceTurn }) {
  const { t } = useTranslation();
  const { preference, status, saving } = useWarmupNoteNames();
  const offer = turn.state === "offer" || turn.state === "failed";
  const showActions = offer && status !== "unavailable" && preference !== "fixed-do";

  const remember = async () => {
    const current = getAskState().turns.find((entry) => entry.id === turn.id);
    if (current?.kind !== "warmupNoteNames" || (current.state !== "offer" && current.state !== "failed") || askTakeGate()) return;
    updateAskTurn(turn.id, { ...turn, state: "saving" });
    try {
      await saveWarmupNoteNames("fixed-do");
      settleAskTurn(turn.id, { ...turn, state: "saved" });
    } catch {
      settleAskTurn(turn.id, { ...turn, state: "failed" });
    }
  };

  let message = t("ask.warmupNames.offer");
  if (turn.state === "saving") message = t("ask.warmupNames.saving");
  else if (turn.state === "saved") message = t("ask.warmupNames.saved");
  else if (turn.state === "skipped") message = t("ask.warmupNames.skipped");
  else if (status === "unavailable") message = t("notebook.warmupNames.unavailable");
  else if (preference === "fixed-do") message = t("ask.warmupNames.already");
  else if (turn.state === "failed") message = t("notebook.warmupNames.notSaved");

  return (
    <div className="ask-turn ask-turn-app">
      <span role="status">{message}</span>
      {showActions && (
        <div className="ask-proposal-actions">
          <button type="button" className="btn-tonal ask-tool-btn" disabled={status !== "ready" || saving} onClick={() => void remember()}>
            {t("ask.warmupNames.remember")}
          </button>
          <button type="button" className="ask-tool-quiet" onClick={() => updateAskTurn(turn.id, { ...turn, state: "skipped" })}>
            {t("ask.warmupNames.skip")}
          </button>
        </div>
      )}
    </div>
  );
}
