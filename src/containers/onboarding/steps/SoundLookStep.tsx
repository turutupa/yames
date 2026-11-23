/**
 * W2 — Sound & look (ONBOARDING_PLAN §3, decision 2).
 *
 * The step where the app demonstrates itself (principle 3): hovering or
 * focusing a sound card switches the softly playing click to it, hovering a
 * theme card restyles the whole window behind the overlay. Both go through the
 * app's normal setters (`setSoundType` / `setTheme`), so a *pick* persists
 * exactly like the header dropdown and the Settings theme grid do — there is
 * no wizard-only copy of this state.
 *
 * Preview vs. pick:
 *   - hover / focus  → transient preview (debounced, `PREVIEW_DEBOUNCE_MS`);
 *                      leaving the card reverts to the confirmed value.
 *   - click / Enter / Space → confirms: persisted immediately, and what Esc,
 *                      Back or Skip restore to when the step goes away.
 * The shell owns the footer, so the step cannot tell Next from Esc; it does
 * not need to — a confirmed value is already persisted and a preview is always
 * rolled back on unmount.
 *
 * Opening the step changes nothing (finding 8, the owner, 2026-11-22): no
 * theme is applied on arrival and nothing is written to the settings store.
 * The sound and theme already in effect are marked as CURRENT (a dashed
 * card and a line in words, "In use now: …"), never as chosen; a card is
 * pressed (`aria-pressed`) only when the player pressed it in this run, which
 * the machine context keeps (`soundPicked` / `themePicked`) so Back then Next
 * keeps a press a press. Same rule as W1's instrument cards. It replaces
 * decision 2's Obsidian preselection, which repainted the app on arrival.
 */
import { useCallback, useEffect, useRef, useState } from "react";
import type { MutableRefObject } from "react";
import { useTranslation } from "react-i18next";
import { SOUND_TYPES } from "../../../constants/metronome";
import { setSoundType, setTheme } from "../../../ipc";
import { IS_MOBILE } from "../../../platform";
import { getThemeById } from "../../../themes";
import { useWizardEnv } from "../WizardContext";
import type { WizardStepProps } from "./types";
import { ThemePreview } from "./ThemePreview";
import "../../../styles/onboarding-learning.css";

/** The three themes W2 offers; the other eight live in Settings → Appearance. */
export const CURATED_THEME_IDS = ["obsidian", "aurora", "ivory"] as const;

/**
 * Preview delay. Short enough that the click changes well inside one beat at
 * 80 BPM (750 ms), long enough that sweeping the mouse across four cards does
 * not fire four engine calls.
 */
export const PREVIEW_DEBOUNCE_MS = 60;

/** What the player pressed in this run; null = nothing pressed in that column. */
type Choice = { sound: string | null; theme: string | null };

export function SoundLookStep({ isActive }: WizardStepProps) {
  const { t } = useTranslation();
  const {
    soundType,
    themeId,
    startSoftClick,
    openThemeSettings,
    learning,
    machineContext,
    setMachineContext,
  } = useWizardEnv();
  // The theme under the pointer or focus, for the preview card; null = the chosen one.
  const [hoveredTheme, setHoveredTheme] = useState<string | null>(null);

  // What was in effect on the way in: the CURRENT sound and theme. Captured
  // once: `soundType` / `themeId` follow every preview, so reading them later
  // would make the baseline drift with the mouse.
  const [entered] = useState(() => ({ sound: soundType, theme: themeId }));

  // What a press has confirmed in this run. A press made before Back / Next
  // counts again only while it is still what is in effect: a theme changed in
  // Settings since is the current one, not this step's choice.
  const [confirmed, setConfirmed] = useState<Choice>(() => ({
    sound: machineContext.soundPicked === soundType ? soundType : null,
    theme: machineContext.themePicked === themeId ? themeId : null,
  }));
  const confirmedRef = useRef(confirmed);
  confirmedRef.current = confirmed;

  // What the engine is actually set to right now (preview included), so a
  // revert only fires when something really changed.
  const appliedRef = useRef({ sound: soundType, theme: themeId });
  // What a preview goes back to: the press, else what was in effect.
  const baseline = useCallback(
    () => ({
      sound: confirmedRef.current.sound ?? entered.sound,
      theme: confirmedRef.current.theme ?? entered.theme,
    }),
    [entered],
  );
  // One timer per column, never one shared: moving the mouse off a sound card
  // and onto a theme card would otherwise cancel the sound's pending rollback
  // and leave the click stuck on a preview the user never picked.
  const soundTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const themeTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  // The shell focuses a step's first control when it opens. That programmatic
  // focus must not preview a sound the user never asked for.
  const skipAutoFocusRef = useRef(true);

  const cancelPending = useCallback(
    (ref: MutableRefObject<ReturnType<typeof setTimeout> | null>) => {
      if (ref.current !== null) {
        clearTimeout(ref.current);
        ref.current = null;
      }
    },
    [],
  );

  const pushSound = useCallback((id: string) => {
    if (appliedRef.current.sound === id) return;
    appliedRef.current.sound = id;
    void setSoundType(id);
  }, []);

  const pushTheme = useCallback((id: string) => {
    if (appliedRef.current.theme === id) return;
    appliedRef.current.theme = id;
    void setTheme(id);
  }, []);

  const schedule = useCallback(
    (
      ref: MutableRefObject<ReturnType<typeof setTimeout> | null>,
      run: () => void,
    ) => {
      cancelPending(ref);
      ref.current = setTimeout(() => {
        ref.current = null;
        run();
      }, PREVIEW_DEBOUNCE_MS);
    },
    [cancelPending],
  );

  // The click has to be audible for a sound preview to mean anything. The
  // wizard can be entered at W1 from the "Finish setup" chip, in which case W0
  // never started it; `startSoftClick` is idempotent.
  useEffect(() => {
    if (isActive) startSoftClick();
  }, [isActive, startSoftClick]);

  // Arrival applies nothing (finding 8): no theme or sound is pushed on mount.

  // The shell focuses a step's first control when it opens, or (after a
  // pointer press, with nothing pressed) the step card itself. In the second
  // case no card focus is coming from the shell, so the guard must not eat
  // the player's own first Tab: it lasts only for the opening tick.
  useEffect(() => {
    const id = setTimeout(() => {
      skipAutoFocusRef.current = false;
    }, 0);
    return () => clearTimeout(id);
  }, []);

  // Leaving the step (Esc, Back, Skip, Next, or the Settings detour) drops any
  // hover preview still in flight and puts the confirmed choice back, or what
  // was in effect on the way in when nothing was pressed.
  useEffect(
    () => () => {
      for (const ref of [soundTimerRef, themeTimerRef]) {
        if (ref.current !== null) clearTimeout(ref.current);
        ref.current = null;
      }
      const { sound, theme } = baseline();
      if (appliedRef.current.sound !== sound) {
        appliedRef.current.sound = sound;
        void setSoundType(sound);
      }
      if (appliedRef.current.theme !== theme) {
        appliedRef.current.theme = theme;
        void setTheme(theme);
      }
    },
    [baseline],
  );

  const previewSound = useCallback(
    (id: string) => schedule(soundTimerRef, () => pushSound(id)),
    [schedule, pushSound],
  );
  const previewTheme = useCallback(
    (id: string) => {
      setHoveredTheme(id);
      schedule(themeTimerRef, () => pushTheme(id));
    },
    [schedule, pushTheme],
  );
  const revertSound = useCallback(
    () => schedule(soundTimerRef, () => pushSound(baseline().sound)),
    [schedule, pushSound, baseline],
  );
  const revertTheme = useCallback(
    () => {
      setHoveredTheme(null);
      schedule(themeTimerRef, () => pushTheme(baseline().theme));
    },
    [schedule, pushTheme, baseline],
  );

  // A press applies and persists at once, as today, and is recorded in the
  // machine context as this run's choice.
  const pickSound = useCallback(
    (id: string) => {
      cancelPending(soundTimerRef);
      pushSound(id);
      setConfirmed((c) => ({ ...c, sound: id }));
      setMachineContext({ soundPicked: id });
    },
    [cancelPending, pushSound, setMachineContext],
  );
  const pickTheme = useCallback(
    (id: string) => {
      cancelPending(themeTimerRef);
      pushTheme(id);
      setConfirmed((c) => ({ ...c, theme: id }));
      setMachineContext({ themePicked: id });
    },
    [cancelPending, pushTheme, setMachineContext],
  );

  /** Swallow the shell's opening focus, preview every focus after it. */
  const onCardFocus = useCallback(
    (preview: () => void) => {
      if (skipAutoFocusRef.current) {
        skipAutoFocusRef.current = false;
        return;
      }
      preview();
    },
    [],
  );

  // What is in effect and not pressed: marked as current, in words.
  const soundIsCurrent = (id: string) => confirmed.sound === null && entered.sound === id;
  const themeIsCurrent = (id: string) => confirmed.theme === null && entered.theme === id;

  return (
    <div className="onboarding-step">
      <h2 className="onboarding-step-title" id="onboarding-title">
        {t("onboarding.soundLook.title")}
      </h2>
      {/* "Hover a card" is an instruction with no phone equivalent, and the
          preview it describes cannot happen there (M03-GAPS). A tap already
          does the whole job -- `pickSound` / `pickTheme` apply the choice as
          well as confirming it, so a phone hears the click and sees the theme
          the moment it taps -- so the phone build says that instead. */}
      <p className="onboarding-step-subtitle">
        {t(
          IS_MOBILE
            ? "onboarding.soundLook.subtitleTouch"
            : "onboarding.soundLook.subtitle",
        )}
      </p>

      <div className="onboarding-sound-look">
        <div className="onboarding-choice-col">
          <h3 className="onboarding-choice-heading">
            {t("onboarding.soundLook.soundHeading")}
          </h3>
          <div className="onboarding-sound-grid" data-testid="onboarding-sound-grid">
            {SOUND_TYPES.map((sound) => (
              <button
                key={sound.id}
                type="button"
                className={`onboarding-sound-card${
                  confirmed.sound === sound.id ? " selected" : ""
                }${soundIsCurrent(sound.id) ? " current" : ""}`}
                aria-pressed={confirmed.sound === sound.id}
                aria-describedby={soundIsCurrent(sound.id) ? "onboarding-sound-current" : undefined}
                onMouseEnter={() => previewSound(sound.id)}
                onMouseLeave={revertSound}
                onFocus={() => onCardFocus(() => previewSound(sound.id))}
                onBlur={revertSound}
                onClick={() => pickSound(sound.id)}
              >
                <span className="onboarding-sound-icon" aria-hidden="true">
                  {sound.icon}
                </span>
                <span className="onboarding-sound-name">
                  {t(`sound.${sound.id}`)}
                </span>
              </button>
            ))}
          </div>
          {confirmed.sound === null && (
            <p className="onboarding-current-note" id="onboarding-sound-current" data-testid="onboarding-sound-current">
              {t("onboarding.soundLook.current", { name: t(`sound.${entered.sound}`) })}
            </p>
          )}
        </div>

        <div className="onboarding-choice-col">
          <h3 className="onboarding-choice-heading">
            {t("onboarding.soundLook.themeHeading")}
          </h3>
          <div className="onboarding-theme-grid" data-testid="onboarding-theme-grid">
            {CURATED_THEME_IDS.map((id) => {
              const theme = getThemeById(id);
              return (
                <button
                  key={id}
                  type="button"
                  className={`theme-card onboarding-theme-card${
                    confirmed.theme === id ? " active" : ""
                  }${themeIsCurrent(id) ? " current" : ""}`}
                  aria-pressed={confirmed.theme === id}
                  aria-describedby={themeIsCurrent(id) ? "onboarding-theme-current" : undefined}
                  onMouseEnter={() => previewTheme(id)}
                  onMouseLeave={revertTheme}
                  onFocus={() => onCardFocus(() => previewTheme(id))}
                  onBlur={revertTheme}
                  onClick={() => pickTheme(id)}
                >
                  <span className="theme-card-preview" aria-hidden="true">
                    {theme.preview.map((color, i) => (
                      <span
                        key={i}
                        className="theme-card-swatch"
                        style={{ background: color }}
                      />
                    ))}
                  </span>
                  <span className="theme-card-name">{theme.name}</span>
                </button>
              );
            })}
          </div>
          {/* Right under the cards it describes, as in the sound column. */}
          {confirmed.theme === null && (
            <p className="onboarding-current-note" id="onboarding-theme-current" data-testid="onboarding-theme-current">
              {t("onboarding.soundLook.current", { name: getThemeById(entered.theme).name })}
            </p>
          )}
          {/* What the theme does: the learning side, in it (the wizard keeps its own look). */}
          <ThemePreview
            themeId={hoveredTheme ?? confirmed.theme ?? themeId}
            plan={learning.plan}
          />
          {openThemeSettings && (
            <button
              type="button"
              className="onboarding-more-themes"
              onClick={openThemeSettings}
            >
              {t("onboarding.soundLook.moreThemes")}
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
