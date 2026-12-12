/**
 * W7 — Ready (ONBOARDING_PLAN §3, decision 4; reworked 2026-11-28).
 *
 * One line, the first Session, one button. It used to recap every setting
 * as a row (Path with its why, instrument, click sound, theme, grading,
 * input, control, coach, always on top) above the Session, a note about
 * Android's notification prompt and two buttons; on a phone that was three
 * screens of text to read before playing (the owner, 2026-11-28: "All screens
 * are too busy"). Every one of those settings is in Settings, Back walks to
 * the steps that set them, and the notification note was stale: the phone
 * asks for that permission after the click has been needed in the
 * background, never on the first Play (YamesMobilePlugin.kt,
 * `maybeAskForNotifications`), so the system's own prompt is the explanation
 * at the moment it is asked.
 *
 * What stays: the Paths the first Session is built from, at their Level, as
 * the Session card's subtitle; the Session's first rows; the one button; and
 * "Show me around" as a quiet link under it.
 *
 * The button (w3-setup D, the panel 2026-12-11): on a computer, "Start my
 * Session" closes the wizard and starts the first Session (it used to say
 * "Go to my Session" and stop on Today, behind a second Start); the lead
 * "Your first Session is waiting on Today." goes, since it is no longer true.
 * On a phone the behaviour is unchanged, it lands on Today, and the label says
 * so: "Go to Today".
 */
import { useTranslation } from "react-i18next";
import { useWizardEnv } from "../WizardContext";
import type { WizardStepProps } from "./types";
import { defaultStart, joinTitles } from "./StartStep";
import { stepTitle } from "../../session/TodayView";
import { roleKey } from "../../session/todayPlan";
import "../../../styles/onboarding-learning.css";
import { IS_MOBILE } from "../../../platform";

/** Rows of the first Session W7 shows; Today has the rest. */
const FIRST_SESSION_ROWS = 4;

export function ReadyStep(_props: WizardStepProps) {
  const { t, i18n } = useTranslation();
  const { finish, onRequestTour, machineContext, learning } = useWizardEnv();

  // Where Today starts: the Path the player follows first, at its Level — what
  // "Where do you start?" wrote, or the default a skipped step leaves.
  const start = defaultStart(learning.paths, learning.progress, machineContext.startPathId);
  const startPath = start ? learning.paths.find((p) => p.id === start.pathId) : undefined;
  // Every Path the step started on this run (a recommendation can be two).
  const startedIds = machineContext.startPathIds?.includes(start?.pathId ?? "") ? machineContext.startPathIds : null;
  const startTitles = (startedIds ?? (startPath ? [startPath.id] : []))
    .map((id) => learning.paths.find((p) => p.id === id)?.title)
    .filter((title): title is string => !!title);
  const pathLine =
    startTitles.length > 1
      ? joinTitles(startTitles, i18n.language)
      : startPath && start?.levelId
        ? `${startPath.title} · ${t(`session.paths.levelName.${start.levelId}`)}`
        : startPath?.title ?? null;
  const plan = learning.plan;
  // A player with Takes behind them is not about to play their first Session
  // (acceptance P2-15: "Run setup again" said so to a returning player).
  const returning = learning.progress.takes.length > 0;
  const planSteps = plan?.steps ?? [];
  const rows = planSteps.slice(0, FIRST_SESSION_ROWS).map((step, i, shown) => {
    const title = stepTitle(step, t);
    return {
      step,
      title,
      role: t(roleKey(step)),
      repeated: shown.slice(0, i).some((s) => stepTitle(s, t) === title),
    };
  });

  return (
    <div className="onboarding-step onboarding-ready">
      <h2 className="onboarding-step-title" id="onboarding-title">
        {t("onboarding.ready.title")}
      </h2>
      {IS_MOBILE && (
        <p className="onboarding-step-subtitle">{t(returning ? "onboarding.ready.leadNext" : "onboarding.ready.lead")}</p>
      )}

      {/* The Session card and its button, one stage centred in the desktop
          card (a wrapper the phone's layout does not see: display contents). */}
      <div className="onboarding-focal onboarding-ready-stage">
      {/* The first Session, as Today will show it: built from the Path and
          Level chosen, one press away once the wizard closes. */}
      {planSteps.length > 0 && plan && (
        <section className="onboarding-first-session" data-testid="onboarding-first-session">
          <div className="onboarding-first-session-head">
            <span className="onboarding-first-session-title">{t(returning ? "onboarding.ready.nextSession" : "session.today.leadFirst")}</span>
            <span className="onboarding-first-session-total">
              {t("session.today.minutes", { minutes: plan.minutes })}
            </span>
          </div>
          {pathLine && (
            <p className="onboarding-first-session-path" data-testid="onboarding-ready-path">
              {pathLine}
            </p>
          )}
          <ol>
            {rows.map(({ step, title, role, repeated }, i) => (
              <li key={i}>
                <span className="onboarding-first-session-dot" aria-hidden="true">
                  {i + 1}
                </span>
                {/* A Step that comes back (a warm-up, then "Find your level" on
                    the same Step) is named by what it does the second time:
                    two rows reading "One note a click" looked like a bug
                    (review panel, 2026-11-28). */}
                <span className="onboarding-first-session-name">
                  <span className="onboarding-first-session-step">{repeated ? role : title}</span>
                  <span className="onboarding-first-session-role">{repeated ? title : role}</span>
                </span>
                <span className="onboarding-first-session-min">
                  {t("session.today.minutes", { minutes: step.minutes })}
                </span>
              </li>
            ))}
          </ol>
          {planSteps.length > FIRST_SESSION_ROWS && (
            <p className="onboarding-first-session-more">
              {t("onboarding.ready.moreOnToday", { count: planSteps.length - FIRST_SESSION_ROWS })}
            </p>
          )}
        </section>
      )}
      {/* No plan yet (the Paths still loading): the Path on its own. */}
      {!(planSteps.length > 0 && plan) && pathLine && (
        <p className="onboarding-first-session-path" data-testid="onboarding-ready-path">
          {pathLine}
        </p>
      )}

      <div className="onboarding-ready-actions">
        <button
          type="button"
          className="onboarding-btn onboarding-btn-primary"
          onClick={() => (IS_MOBILE ? finish() : finish("session"))}
          data-testid="onboarding-ready-start"
        >
          {/* Named by what it does: the desktop starts the Session; the phone
              lands on Today, and each locale's "Go to Today" is no longer
              than its old "Go to my Session", which fit a 360 px phone at
              1.3x (wizard-fit). */}
          {t(IS_MOBILE ? "onboarding.ready.start" : "onboarding.ready.startSession")}
        </button>
        {/* "Show me around": the learning tour (card #50), on a phone too. */}
        {onRequestTour && (
          <button
            type="button"
            className="onboarding-ready-tour"
            onClick={onRequestTour}
          >
            {t("onboarding.ready.tour")}
          </button>
        )}
      </div>
      </div>
    </div>
  );
}
