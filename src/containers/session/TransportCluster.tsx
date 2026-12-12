/**
 * The transport cluster (w3-attempt, fw-shots/w3-attempt/mocks/SPEC.md):
 * `[Next / Restart] [ − 80 BPM + ] [ PLAY SLOT ]`, a note line over it and a
 * caption under the stepper. The same three boxes in every state of a Take, a
 * loop and a timed step, so the hand finds the button where it left it.
 *
 * `memo` with primitive props (`transportModel.ts`) and handlers that never
 * change (`useStableHandlers` at the caller): the app's shell renders at every
 * beat, and nothing this draws changes while a Take or a loop runs, so it must
 * not render then (smooth.spec counts).
 *
 * Every button sits inside `.session-transport`: Space and Enter on any of them
 * do the Session's action, never a second press of the focused button
 * (`hotkeys.ts`, the logic half's contract).
 */
import { memo, useEffect, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { useFitOneLine } from "./hooks/useFitOneLine";
import type { TransportModel } from "./transportModel";

/** How long Next ignores a press after the slot was Restart (SPEC: the slip guard). */
export const SECOND_GUARD_MS = 600;

export type TransportHandlers = {
  onGo: () => void;
  onNext: () => void;
  onRestart: () => void;
  onPause: () => void;
  onSlower: () => void;
  onFaster: () => void;
  onStay?: () => void;
  onGraded?: () => void;
  onJustPlay?: () => void;
  onRemember?: (on: boolean) => void;
};

export type TransportClusterProps = TransportModel &
  TransportHandlers & {
    /** "Remember my choice" under the ask's two answers; null when there is no ask. */
    remember: boolean | null;
  };

function Icon({ kind }: { kind: TransportModel["playIcon"] }) {
  switch (kind) {
    case "play":
      return (
        <svg className="session-play-icon" viewBox="0 0 16 16" width="18" height="18" aria-hidden="true">
          <path d="M4 2.5v11l9.5-5.5z" fill="currentColor" />
        </svg>
      );
    case "stop":
      return (
        <svg className="session-play-icon" viewBox="0 0 16 16" width="18" height="18" aria-hidden="true">
          <rect x="2.5" y="2.5" width="11" height="11" rx="1.5" fill="currentColor" />
        </svg>
      );
    case "pause":
      return (
        <svg className="session-play-icon" viewBox="0 0 16 16" width="18" height="18" aria-hidden="true">
          <rect x="3" y="2" width="3.6" height="12" rx="1" fill="currentColor" />
          <rect x="9.4" y="2" width="3.6" height="12" rx="1" fill="currentColor" />
        </svg>
      );
    case "busy":
      return <span className="session-play-icon session-play-busy" aria-hidden="true" />;
    case "none":
      return null;
  }
}

function RestartGlyph() {
  return (
    <svg viewBox="0 0 16 16" width="16" height="16" fill="none" stroke="currentColor" strokeWidth="1.8" aria-hidden="true">
      <path d="M3 8a5 5 0 1 0 1.5-3.6" strokeLinecap="round" />
      <path d="M3.2 1.8v3h3" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

/**
 * True for `SECOND_GUARD_MS` after the slot turned into Next from Restart
 * (through scoring's empty slot too): a press aimed at Restart must not skip.
 */
function useSecondGuard(second: TransportModel["second"]): boolean {
  const lastShown = useRef<TransportModel["second"]>(second);
  const [guarded, setGuarded] = useState(false);
  useEffect(() => {
    if (second === "empty") return;
    const was = lastShown.current;
    lastShown.current = second;
    if (!(was === "restart" && second === "next")) return;
    setGuarded(true);
    const id = window.setTimeout(() => setGuarded(false), SECOND_GUARD_MS);
    return () => window.clearTimeout(id);
  }, [second]);
  return guarded && second === "next";
}

export const TransportCluster = memo(function TransportCluster(props: TransportClusterProps) {
  const { t } = useTranslation();
  const playRef = useRef<HTMLButtonElement>(null);
  const labelRef = useRef<HTMLSpanElement>(null);
  // One line that shrinks to fit (floor 16 px of 30), never an ellipsis.
  useFitOneLine(labelRef, props.playLabel, 16 / 30);
  const justPlayRef = useRef<HTMLSpanElement>(null);
  useFitOneLine(justPlayRef, props.justPlay, 16 / 30);
  const guarded = useSecondGuard(props.second);

  const secondPress = () => {
    if (guarded) return;
    if (props.secondDoes === "restart") props.onRestart();
    else if (props.secondDoes === "go") props.onGo();
    else props.onNext();
  };
  const playPress = () => {
    if (props.playDisabled) return;
    if (props.playDoes === "restart") props.onRestart();
    else if (props.playDoes === "pause") props.onPause();
    else if (props.playDoes === "graded") props.onGraded?.();
    else props.onGo();
  };
  // "try 75?" and "stay at 80" only set the tempo; the hand then finds Go again focused.
  const thenPlay = (act: (() => void) | undefined) => () => {
    act?.();
    playRef.current?.focus();
  };
  const noteLink = props.noteLinkDoes === "slower" ? thenPlay(props.onSlower) : props.noteLinkDoes === "next" ? props.onGo : undefined;

  const hasNote = !!(props.noteLead || props.noteText || props.noteLink);
  return (
    <div
      className="session-transport"
      data-testid="session-transport"
      data-state={props.state}
      data-ask={props.justPlay ? "" : undefined}
    >
      {props.justPlay && (
        <div className="session-transport-ask">
          <div className="session-transport-askwords">
            {props.askLine && <p data-testid="session-ask-note">{props.askLine}</p>}
            {props.remember !== null && (
              <label className="session-ask-remember" data-testid="session-ask-remember">
                <input type="checkbox" checked={props.remember} onChange={(e) => props.onRemember?.(e.currentTarget.checked)} />
                <span className="session-ask-box" aria-hidden="true" />
                <span>{t("session.ask.remember")}</span>
              </label>
            )}
          </div>
          <button
            type="button"
            className="session-big session-just-play"
            data-size="mid"
            onClick={props.playDisabled ? undefined : props.onJustPlay}
            aria-disabled={props.playDisabled ? true : undefined}
            data-testid="session-just-play"
          >
            <span className="session-play-label" ref={justPlayRef}>
              {props.justPlay}
            </span>
          </button>
        </div>
      )}
      <div className="session-transport-note" data-testid="session-transport-note" data-empty={hasNote ? undefined : ""}>
        {props.noteLead && <b>{props.noteLead}</b>}
        {props.noteLead && props.noteText && " · "}
        {props.noteText}
        {props.noteLink && (
          <>
            {props.noteLead && props.noteLinkDoes === "slower" && " · "}
            <button type="button" className="session-transport-link" onClick={noteLink} data-testid={props.noteLinkTestId}>
              {props.noteLink}
            </button>
          </>
        )}
      </div>
      <div className="session-transport-row">
        <div className="session-second" data-testid="session-second" data-kind={props.second}>
          {props.second !== "empty" && (
            <button
              type="button"
              className="session-second-btn"
              data-tone={props.secondAccent ? "accent" : "tonal"}
              data-kind={props.second}
              onClick={secondPress}
              aria-disabled={guarded ? true : undefined}
              data-guard={guarded ? "" : undefined}
              title={props.secondTip}
              aria-keyshortcuts={props.secondKey || undefined}
              data-testid={props.secondTestId}
            >
              {props.second === "next" ? (
                <>
                  <span className="session-second-kick">
                    <span>{t("session.transport.second.next")}</span>
                    <span className="session-second-arrow" aria-hidden="true">
                      →
                    </span>
                    <span className="session-transport-keys">
                      {props.secondAccent && <kbd>{t("session.transport.key.space")}</kbd>}
                      {props.secondKey && <kbd>{props.secondKey}</kbd>}
                    </span>
                  </span>
                  <span className="session-second-title">{props.secondTitle}</span>
                </>
              ) : (
                <>
                  <RestartGlyph />
                  <span className="session-second-word">{props.secondTitle}</span>
                  {props.secondKey && <kbd>{props.secondKey}</kbd>}
                </>
              )}
            </button>
          )}
        </div>
        <div
          className="session-tempo-stepper"
          role="group"
          aria-label={t("session.transport.stepper.label")}
          aria-description={props.tempoLocked ? t("session.transport.stepper.locked") : undefined}
          data-locked={props.tempoLocked ? "" : undefined}
          data-testid="session-tempo-stepper"
        >
          <button
            type="button"
            className="session-tempo-btn"
            onClick={props.slowerOn ? props.onSlower : undefined}
            aria-disabled={props.slowerOn ? undefined : true}
            aria-label={t("session.run.slower")}
            title={props.slowerTip}
            data-testid="session-slower"
          >
            −
          </button>
          <span className="session-tempo-num" aria-live="polite">
            <b>{props.bpm}</b>
            <small>{t("session.run.bpm")}</small>
          </span>
          <button
            type="button"
            className="session-tempo-btn"
            onClick={props.fasterOn ? props.onFaster : undefined}
            aria-disabled={props.fasterOn ? undefined : true}
            aria-label={t("session.run.faster")}
            title={props.fasterTip}
            data-testid="session-faster"
          >
            +
          </button>
        </div>
        <div className="session-play-slot" data-testid="session-play-slot">
          <button
            ref={playRef}
            type="button"
            className="session-big session-play"
            data-size="mid"
            data-tone={props.playTone}
            onClick={playPress}
            aria-disabled={props.playDisabled ? true : undefined}
            aria-busy={props.playBusy ? true : undefined}
            aria-keyshortcuts={props.playKey || undefined}
            data-input={props.playInput || undefined}
            data-testid={props.playTestId}
          >
            <Icon kind={props.playIcon} />
            <span className="session-play-label" ref={labelRef}>
              {props.playLabel}
            </span>
            {props.playKey && <kbd>{props.playKey}</kbd>}
          </button>
        </div>
      </div>
      <div className="session-transport-caption" data-testid="session-tempo-caption" data-empty={props.caption ? undefined : ""}>
        <span className="session-caption-long">{props.caption}</span>
        {props.captionShort !== props.caption && <span className="session-caption-short">{props.captionShort}</span>}
        {props.stayLabel && (
          <button type="button" className="session-transport-link" onClick={thenPlay(props.onStay)} data-testid="session-stay-tempo">
            {props.stayLabel}
          </button>
        )}
      </div>
    </div>
  );
});
