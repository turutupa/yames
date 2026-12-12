import { useEffect, useRef, type Dispatch, type KeyboardEvent, type SetStateAction } from "react";
import { Trans, useTranslation } from "react-i18next";
import { storeSave } from "../../ipc";
import { IS_MOBILE } from "../../platform";
import { getUiZoom, setUiZoom, useUiZoom, useUiZoomSupported, ZOOM_STEPS } from "../../settings/uiZoom";
import { formatZoom, zoomMod } from "../../settings/ZoomToast";
import { keepUnderPointer } from "../../settings/zoomAnchor";
import "../../styles/zoom.css";
import { setForceFlat, setNeck3d, stagePrefsReady, useStagePrefs } from "../../stage3d/prefs";
import { THEMES } from "../../themes";

type ViewTransitions = "off" | "subtle" | "smooth" | "expressive";
type AnimationStyle = "fade" | "scale" | "blur" | "slide" | "reveal";

/**
 * Appearance settings — theme picker grid and view-transition controls
 * (level + animation style). Pure UI; state lives in the parent.
 */
export function AppearanceSettingsSection({
  themeId,
  setTheme,
  viewTransitions,
  setViewTransitions,
  animationStyle,
  setAnimationStyle,
}: {
  themeId: string;
  setTheme: (id: string) => void;
  viewTransitions: ViewTransitions;
  setViewTransitions: Dispatch<SetStateAction<ViewTransitions>>;
  animationStyle: AnimationStyle;
  setAnimationStyle: Dispatch<SetStateAction<AnimationStyle>>;
}) {
  const { t } = useTranslation();
  // `id` is the anchor the wizard's W2 "More themes in Settings" link scrolls
  // to (O2).
  return (
    <section className="settings-section" id="settings-appearance">
      <h2>{t("settings.appearance.title")}</h2>
      <div className="theme-grid">
        {THEMES.map((theme) => (
          <button
            key={theme.id}
            className={`theme-card ${themeId === theme.id ? "active" : ""}`}
            onClick={() => setTheme(theme.id)}
            title={theme.name}
          >
            <div className="theme-card-preview">
              {theme.preview.map((color, i) => (
                <div
                  key={i}
                  className="theme-card-swatch"
                  style={{ background: color }}
                />
              ))}
            </div>
            <span className="theme-card-name">{theme.name}</span>
          </button>
        ))}
      </div>
      {!IS_MOBILE && <ZoomSetting />}
      <div className="setting-row">
        <div className="setting-label">
          <label>{t("settings.appearance.viewAnimations")}</label>
          <span className="setting-hint">
            {t("settings.appearance.viewAnimationsHint")}
          </span>
        </div>
        <div className="toggle-group">
          {(["off", "subtle", "smooth", "expressive"] as const).map((level) => (
            <button
              key={level}
              className={`toggle-btn ${viewTransitions === level ? "active" : ""}`}
              onClick={() => {
                setViewTransitions(level);
                storeSave("viewTransitions", level);
              }}
            >
              {t(`settings.appearance.transitions.${level}`)}
            </button>
          ))}
        </div>
      </div>
      <div className="setting-row">
        <div className="setting-label">
          <label>{t("settings.appearance.animationStyle")}</label>
          <span className="setting-hint">
            {t("settings.appearance.animationStyleHint")}
          </span>
        </div>
        <div className="toggle-group">
          {(["fade", "scale", "blur", "slide", "reveal"] as const).map((style) => (
            <button
              key={style}
              className={`toggle-btn ${animationStyle === style ? "active" : ""}`}
              disabled={viewTransitions === "off"}
              onClick={() => {
                setAnimationStyle(style);
                storeSave("animationStyle", style);
              }}
            >
              {t(`settings.appearance.style.${style}`)}
            </button>
          ))}
        </div>
      </div>
      <Neck3dRow />
    </section>
  );
}

/**
 * "Realistic neck: Off / On" (`stage3d/prefs.ts`): the 3D neck, an opt-in
 * since wave 3 (w3-neck). Off, the default, is the flat neck. When the
 * frame-time guard found this machine too slow for the 3D neck a player asked
 * for, the row says so and offers to measure again; to a player who never
 * asked for it there is nothing to retry.
 */
function Neck3dRow() {
  const { t } = useTranslation();
  const prefs = useStagePrefs();
  useEffect(() => {
    void stagePrefsReady();
  }, []);
  const slow = prefs.neck3d === "on" && prefs.forceFlat;
  return (
    <div className="setting-row" data-testid="setting-neck3d">
      <div className="setting-label">
        <label>{t("settings.appearance.neck3d")}</label>
        {/* At full strength (w3-neck mocks: the shared hint's 0.6 opacity is 4.0:1 on Ivory's card). */}
        <span className="setting-hint" style={{ opacity: 1, color: "var(--text-secondary)" }} data-testid="neck3d-hint">
          {slow && (
            <span aria-hidden="true" style={{ color: "var(--feedback-ok)", marginRight: 6 }}>
              ●
            </span>
          )}
          {slow ? t("settings.appearance.neck3dSlow") : t("settings.appearance.neck3dHint")}
        </span>
      </div>
      <div className="toggle-group">
        {(["off", "on"] as const).map((mode) => (
          <button
            key={mode}
            className={`toggle-btn ${prefs.neck3d === mode ? "active" : ""}`}
            aria-pressed={prefs.neck3d === mode}
            data-testid={`neck3d-${mode}`}
            onClick={() => setNeck3d(mode)}
          >
            {t(`settings.appearance.neck3dModes.${mode}`)}
          </button>
        ))}
        {slow && (
          <button className="toggle-btn" data-testid="neck3d-retry" onClick={() => setForceFlat(false)}>
            {t("settings.appearance.neck3dRetry")}
          </button>
        )}
      </div>
    </div>
  );
}

/**
 * On a Mac older than macOS 11 the webview has no zoom (card #178,
 * `src-tauri/src/ui_zoom.rs`): the row says so plainly instead of offering a
 * control that would do nothing. While the app has not answered yet (a few
 * milliseconds after start-up) the control shows.
 */
function ZoomSetting() {
  const { t } = useTranslation();
  if (useUiZoomSupported() !== false) return <ZoomRow />;
  return (
    <div className="setting-row" data-testid="setting-zoom">
      <div className="setting-label">
        <label>{t("settings.appearance.zoom")}</label>
        <span className="setting-hint" data-testid="zoom-unsupported">
          {t("settings.appearance.zoomNeedsMacos11")}
        </span>
      </div>
    </div>
  );
}

/**
 * "Zoom": how big everything in the window is, on this computer
 * (`settings/uiZoom.ts`). One segmented control of every step (a radiogroup:
 * one click to any of them, the percent is the value), and the keys that do
 * the same anywhere in Yames said under the hint. Desktop only.
 *
 * A click re-zooms the page under the pointer, so the row is put back where
 * it was on the screen once the window has re-laid out (`zoomAnchor.ts`):
 * the next click lands on the segment the player is looking at.
 */
function ZoomRow() {
  const { t, i18n } = useTranslation();
  const zoom = useUiZoom();
  const rowRef = useRef<HTMLDivElement>(null);
  const groupRef = useRef<HTMLDivElement>(null);
  // The anchor still waiting for its resize: a second click inside its
  // fallback replaces it (both would scroll), and leaving Settings drops it.
  const cancelAnchor = useRef<(() => void) | null>(null);
  useEffect(() => () => cancelAnchor.current?.(), []);
  const choose = (value: number) => {
    const before = getUiZoom();
    if (rowRef.current && value !== before) {
      cancelAnchor.current?.();
      cancelAnchor.current = keepUnderPointer(rowRef.current, before, value);
    }
    setUiZoom(value, "settings");
  };
  // Arrow keys move the choice, as in any radiogroup; the focus follows it.
  const onKeyDown = (e: KeyboardEvent<HTMLDivElement>) => {
    const dir = e.key === "ArrowRight" || e.key === "ArrowDown" ? 1 : e.key === "ArrowLeft" || e.key === "ArrowUp" ? -1 : 0;
    const at = ZOOM_STEPS.indexOf(zoom as (typeof ZOOM_STEPS)[number]);
    const to = e.key === "Home" ? 0 : e.key === "End" ? ZOOM_STEPS.length - 1 : dir ? Math.min(ZOOM_STEPS.length - 1, Math.max(0, at + dir)) : -1;
    if (to < 0) return;
    e.preventDefault();
    // Taken here: the window's hotkeys would also read ↑ / ↓ as tempo up / down.
    e.stopPropagation();
    choose(ZOOM_STEPS[to]);
    groupRef.current?.querySelectorAll<HTMLButtonElement>('[role="radio"]')[to]?.focus();
  };
  return (
    <div className="setting-row zoom-row" data-testid="setting-zoom" ref={rowRef}>
      <div className="zoom-row-inner">
        <div className="setting-label">
          <label id="setting-zoom-label">{t("settings.appearance.zoom")}</label>
          <span className="setting-hint">{t("settings.appearance.zoomHint")}</span>
        </div>
        {/* Under the label and the control, across the row: one line on a
            desktop width, never "100%." alone on a second. */}
        <span className="zoom-keys" data-testid="zoom-keys">
          <Trans
            i18nKey="settings.appearance.zoomKeys"
            t={t}
            values={{ mod: zoomMod(), base: formatZoom(1, i18n.language) }}
            components={{ k: <kbd className="zoom-key" /> }}
          />
        </span>
        <div
          className="toggle-group zoom-seg"
          role="radiogroup"
          aria-labelledby="setting-zoom-label"
          ref={groupRef}
          onKeyDown={onKeyDown}
        >
          {ZOOM_STEPS.map((step) => {
            const on = step === zoom;
            return (
              <button
                key={step}
                type="button"
                role="radio"
                aria-checked={on}
                tabIndex={on ? 0 : -1}
                className={`toggle-btn${on ? " active" : ""}`}
                data-testid={`zoom-${Math.round(step * 100)}`}
                onClick={() => choose(step)}
              >
                {formatZoom(step, i18n.language)}
              </button>
            );
          })}
        </div>
      </div>
    </div>
  );
}
