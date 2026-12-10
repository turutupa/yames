/**
 * W0 — Welcome (ONBOARDING_PLAN §3).
 *
 * Two decisions and nothing else: "Set me up" walks the flow, "Just the
 * metronome" (it was "Just give me the click" until w3-polish) closes straight
 * onto a working metronome (principle 1 — audible
 * click in under ten seconds). The mark pulses with the soft preview click so
 * the app demonstrates itself before it explains anything.
 *
 * The look, on the first screen (fw-wizard, 2026-11-28; it was W2's, the
 * sixth screen on a computer). A row of swatches under the two buttons: the
 * one in use is ringed and named, and a tap puts the whole app, this card
 * included, in that theme at once and persists it, through the same
 * `setTheme` the Settings grid uses. Six themes here, picked to differ (warm,
 * amber, cold, violet, paper, grey), and the theme in use if it is none of
 * them; the rest are one link away in Settings. A tap is a choice, so nothing
 * here previews on hover.
 */
import { useEffect, useMemo, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { useWizardEnv } from "../WizardContext";
import type { WizardStepProps } from "./types";
import { IS_MOBILE } from "../../../platform";
import { useFitOneLine } from "../../session/hooks/useFitOneLine";
import { setTheme } from "../../../ipc";
import { getThemeById, THEMES } from "../../../themes";

/** The themes W0 offers, in this order; the other seven live in Settings. */
export const WELCOME_THEME_IDS = ["ember", "obsidian", "aurora", "velvet", "ivory", "mono"] as const;

/** W0's swatches: the curated six, and the theme in use first when it is not one of them. */
export function welcomeThemes(current: string): string[] {
  const ids: string[] = [...WELCOME_THEME_IDS];
  if (!ids.includes(current) && THEMES.some((th) => th.id === current)) ids.unshift(current);
  return ids;
}

export function WelcomeStep({ isActive }: WizardStepProps) {
  const { t } = useTranslation();
  // "Set me up (about two minutes)" on one line in a wide face (Obsidian's
  // monospace broke it over two): stepped down just enough, never below 80%.
  const setupButton = useRef<HTMLButtonElement>(null);
  // A phone's run is four short screens, so its button promises no minutes.
  const setupLabel = t(IS_MOBILE ? "onboarding.welcome.setupMobile" : "onboarding.welcome.setup");
  useFitOneLine(setupButton, setupLabel, 0.8);
  const {
    appVersion,
    beatTick,
    softClickPlaying,
    startSetup,
    skipAll,
    startSoftClick,
    themeId,
    openThemeSettings,
  } = useWizardEnv();
  const swatches = useMemo(() => welcomeThemes(themeId), [themeId]);
  const [pulse, setPulse] = useState(false);

  // Start the preview click as soon as W0 is on screen. `startSoftClick` is
  // idempotent, so re-entering W0 from Settings doesn't stack playbacks.
  useEffect(() => {
    if (isActive) startSoftClick();
  }, [isActive, startSoftClick]);

  // Pulse for one beat period-ish; the class is dropped on a timer rather
  // than an animation event so reduced-motion (no animation) still clears it.
  useEffect(() => {
    if (!beatTick || !softClickPlaying) return;
    setPulse(true);
    const id = setTimeout(() => setPulse(false), 160);
    return () => clearTimeout(id);
  }, [beatTick, softClickPlaying]);

  return (
    <div className="onboarding-welcome">
      <div
        className={`onboarding-logo${pulse ? " pulsing" : ""}`}
        aria-hidden="true"
      >
        {/* The Yames mark (src-tauri/icons): a Y on a rounded tile, drawn in
            the theme's accent and its ink, so it is the theme's own mark. */}
        <svg width="56" height="56" viewBox="0 0 64 64">
          <rect className="onboarding-logo-tile" x="0" y="0" width="64" height="64" rx="15" />
          <path
            className="onboarding-logo-y"
            d="M18 17 L32 37 L46 17 M32 37 V48"
            fill="none"
            strokeWidth="8"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </svg>
      </div>
      <h1 className="onboarding-welcome-title" id="onboarding-title">
        {t("onboarding.welcome.title")}
      </h1>
      <p className="onboarding-welcome-tagline">
        {/* A phone has no coach model (no LLM in a phone build), so its line
            sells the listening and the Paths without the word. */}
        {t(IS_MOBILE ? "onboarding.welcome.taglineMobile" : "onboarding.welcome.tagline")}
      </p>
      <div className="onboarding-welcome-actions">
        <button
          type="button"
          className="onboarding-btn onboarding-btn-primary"
          onClick={startSetup}
          ref={setupButton}
        >
          {setupLabel}
        </button>
        <button
          type="button"
          className="onboarding-btn onboarding-btn-ghost"
          onClick={skipAll}
        >
          {t("onboarding.welcome.skip")}
        </button>
      </div>
      <div className="onboarding-look" data-testid="onboarding-look">
        <p className="onboarding-look-label" id="onboarding-look-label">
          {t("onboarding.welcome.look", { name: getThemeById(themeId).name })}
        </p>
        <div className="onboarding-look-swatches" role="group" aria-labelledby="onboarding-look-label">
          {swatches.map((id) => {
            const theme = getThemeById(id);
            const on = id === themeId;
            return (
              <button
                key={id}
                type="button"
                className={`onboarding-look-swatch${on ? " selected" : ""}`}
                aria-pressed={on}
                aria-label={theme.name}
                title={theme.name}
                data-theme-id={id}
                style={{ background: theme.preview[0], color: theme.preview[2] }}
                onClick={() => {
                  if (!on) setTheme(id).catch(() => {});
                }}
              >
                <span className="onboarding-look-swatch-dot" aria-hidden="true" />
              </button>
            );
          })}
        </div>
        {openThemeSettings && (
          <button type="button" className="onboarding-look-more" onClick={openThemeSettings}>
            {t("onboarding.welcome.moreLooks")}
          </button>
        )}
      </div>
      <p className="onboarding-welcome-footer">
        {t("onboarding.welcome.footer", { version: appVersion })}
      </p>
    </div>
  );
}
