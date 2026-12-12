/**
 * The coach panel's state and the conversation, out of `useSession` (leg
 * c2a1). `useSession` is the tools' coach (Start, the feed, History); the
 * panel that shows it, and the question box that used to sit in its feed,
 * are the app's, and they live here for the app run.
 *
 * Mounted once, by `MainWindow` (`src/test/parity/doors.test.ts`): it
 * registers the one answerer the store calls.
 */
import { useCallback, useEffect, useRef } from "react";
import { useTranslation } from "react-i18next";
import type { TFunction } from "i18next";
import { getCoachModelSnapshot } from "../../hooks/coachLoader";
import { IS_MOBILE } from "../../platform";
import { isEnglish } from "./askAnswerers";
import { askNothingKey } from "./askEmpty";
import { proseOffered } from "../../coach/ask/model";
import { answerWithProse, proseTurnWanted } from "./askModelTurn";
import { answerOffAsk, askModelOff } from "./askOff";
import {
  appendAskTurn,
  askTurnId,
  closeAsk,
  dropDeferredAsk,
  openAsk,
  openDeferredAsk,
  registerAskSender,
  releaseHeldAsk,
  setAskTakeGate,
  toggleAsk,
  useAskState,
  type AskRequest,
} from "./askStore";

/**
 * Answer one typed question, honestly.
 *
 * A phone has no model, and a computer with the selector on Off (or a model
 * still loading) has none ready: the app says so in one line and fakes no
 * answer. With a model ready, in English, the prose turn (leg c3c,
 * `answerWithProse`): the plain statement, then at most one prose call whose
 * answer is shown only through `proseOk`, labelled general advice. The old
 * free chat (`coach_generate`, kind `chat`) is no longer called from Ask: its
 * text could carry a digit, a note name or a claim about the player.
 * `_contextText` is kept for the callers; the prose call reads no context but
 * a Path passage.
 */
export async function answerAsk(
  question: string,
  t: TFunction,
  _contextText: () => string,
  language = "en",
): Promise<void> {
  const q = question.trim();
  if (!q) return;
  const snap = getCoachModelSnapshot();
  const model = snap.state;
  // Leg c3c: a ready model writes only labelled general advice, in English, through the prose
  // guard (`answerWithProse`); the old free chat is gone. Elsewhere nothing is generated.
  if (!IS_MOBILE && model === "ready" && proseTurnWanted(language)) {
    answerWithProse(q, language);
    return;
  }
  appendAskTurn({ id: askTurnId(), kind: "user", text: q });
  // The rules and search came first (leg c2cb): this is what is left when none of them answered, saying
  // only what was checked in this language and offering a model only where one can run (leg c2cc) and
  // would answer (English only since leg c3c).
  const where = {
    mobile: IS_MOBILE,
    model,
    english: isEnglish(language),
    canRunModel: !snap.rows.some((r) => r.why === "noLlm"),
    prose: proseOffered(language),
  };
  // Model off (leg w3-askoff): the looser help matcher, the Path/Step pointer, or the fallback that
  // says what works here, in place of the bare line.
  if (askModelOff(language)) {
    answerOffAsk(q, t, where, language);
    return;
  }
  appendAskTurn({ id: askTurnId(), kind: "app", text: t(askNothingKey(where)) });
}

export type CoachPanel = {
  open: boolean;
  deferred: boolean;
  toggle: (request?: AskRequest) => void;
  show: (request?: AskRequest) => void;
  close: () => void;
};

/**
 * The panel, for the host. `contextText` is kept for the host's call but is
 * read by nothing since leg c3c: the prose call reads no screen context, only
 * a Path passage (review c3c L6).
 */
export function useCoachPanel({ contextText }: { contextText: () => string }): CoachPanel {
  const { t, i18n } = useTranslation();
  const { open, deferred } = useAskState();
  const latest = useRef(contextText);
  latest.current = contextText;
  useEffect(
    () => registerAskSender((question) => void answerAsk(question, t, () => latest.current(), i18n.language)),
    [t, i18n],
  );
  const close = useCallback(() => closeAsk(), []);
  return { open, deferred, toggle: toggleAsk, show: openAsk, close };
}

/**
 * The drawer in a Session (DESIGN 3.3, 3.4).
 *
 * - Nothing of Ask exists while a Take runs: the store will not open, and a
 *   panel that was open closes as the Take starts (Start take closes it).
 * - The Ask key pressed during a Take opens the panel on the result.
 * - It closes on anything that sounds (Hear it, a timed step starting, a
 *   loop): the click starting while it is open.
 * - A timed step (warm-up, jam, finisher) pauses when Ask opens over it; an
 *   Exercise step's clock keeps running.
 */
export function useAskSessionRules({
  inSession,
  takeRunning,
  timedRunning,
  pauseTimed,
  sounding,
  open,
  deferred,
}: {
  inSession: boolean;
  /** A Take's count-in, the Take, or the result being worked out. */
  takeRunning: boolean;
  /** A timed step is playing and not paused. */
  timedRunning: boolean;
  pauseTimed: () => void;
  /** The engine is playing (the click, a demo). */
  sounding: boolean;
  open: boolean;
  deferred: boolean;
}): void {
  const gate = useRef(false);
  gate.current = inSession && takeRunning;
  useEffect(() => {
    setAskTakeGate(() => gate.current);
    return () => setAskTakeGate(() => false);
  }, []);

  // A Take starts: the drawer goes.
  useEffect(() => {
    if (inSession && takeRunning && open) closeAsk({ restoreFocus: false });
  }, [inSession, takeRunning, open]);

  // The Take is over: an answer held during it lands now.
  useEffect(() => {
    if (!(inSession && takeRunning)) releaseHeldAsk();
  }, [inSession, takeRunning]);

  // The Take is over: a deferred open happens now. Off the Session it is forgotten.
  useEffect(() => {
    if (!deferred) return;
    if (!inSession) dropDeferredAsk();
    else if (!takeRunning) openDeferredAsk();
  }, [deferred, inSession, takeRunning]);

  // Opened over a running timed step: the step pauses.
  const wasOpen = useRef(open);
  const latestPause = useRef({ timedRunning, pauseTimed });
  latestPause.current = { timedRunning, pauseTimed };
  useEffect(() => {
    if (open && !wasOpen.current && inSession && latestPause.current.timedRunning) latestPause.current.pauseTimed();
    wasOpen.current = open;
  }, [open, inSession]);

  // Something starts sounding in the Session while it is open: it closes.
  const wasSounding = useRef(sounding);
  useEffect(() => {
    if (sounding && !wasSounding.current && inSession && open) closeAsk({ restoreFocus: false });
    wasSounding.current = sounding;
  }, [sounding, inSession, open]);
}
