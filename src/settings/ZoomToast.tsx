/**
 * The zoom toast (wave 3, leg `scale`, PANEL-1): when the zoom changes by the
 * keys or Ctrl+wheel, a pill at the top centre of the page says the new zoom
 * and how to get back: "80% · Ctrl 0 back to 100%" (⌘ on a Mac). Ctrl+wheel
 * is easy to hit by accident; without it the app is suddenly smaller and the
 * player does not know why or how to undo it.
 *
 * - Never for a change made in Settings: its control already shows the value
 *   (`uiZoom.ts` only feeds the toast from the keys and the wheel).
 * - One at a time: a new step replaces it and restarts its 1.6 s.
 * - No pointer events; announced through one live region that stays mounted; themed with the app's tokens, no
 *   motion under prefers-reduced-motion (`zoom.css`).
 * - Never on the tour offer (top 44 px, centred, `tour.css`): it sits under it
 *   when that toast is up.
 * - It is drawn inside the zoomed page, so it is itself at the new size.
 */
import { useEffect, useState, type CSSProperties } from "react";
import { Trans, useTranslation } from "react-i18next";
import { IS_MAC } from "../hotkeys";
import { IS_MOBILE } from "../platform";
import { subscribeZoomToast } from "./uiZoom";
import "../styles/zoom.css";

/** How long the toast stays, in ms. */
export const ZOOM_TOAST_MS = 1600;
/** Its top edge: under the page's header, clear of the tour offer (top 44, centred). */
const TOP = 108;

/** The zoom key's modifier as the player's keyboard says it. */
export function zoomMod(mac: boolean = IS_MAC): string {
  return mac ? "⌘" : "Ctrl";
}

export function formatZoom(value: number, lng: string): string {
  return new Intl.NumberFormat(lng, { style: "percent", maximumFractionDigits: 0 }).format(value);
}

/** Where the toast goes: centred over the page area, under the tour offer if it is up. */
function place(doc: Document): CSSProperties {
  const content = doc.querySelector(".main-content")?.getBoundingClientRect();
  const offer = doc.querySelector(".tour-offer")?.getBoundingClientRect();
  const top = offer && offer.height > 0 ? Math.max(TOP, Math.ceil(offer.bottom) + 8) : TOP;
  return content && content.width > 0 ? { top, left: content.left + content.width / 2 } : { top };
}

export function ZoomToast() {
  const { t, i18n } = useTranslation();
  const [shown, setShown] = useState<{ value: number; serial: number; style: CSSProperties } | null>(null);
  useEffect(() => {
    if (IS_MOBILE) return;
    return subscribeZoomToast((e) => setShown({ ...e, style: place(document) }));
  }, []);
  const serial = shown?.serial;
  useEffect(() => {
    if (serial === undefined) return;
    const timer = setTimeout(() => setShown(null), ZOOM_TOAST_MS);
    // The zoom it announces re-lays the window out a moment later (the page
    // area's centre moves in CSS px): placed again when it does.
    const again = () => setShown((now) => (now ? { ...now, style: place(document) } : now));
    window.addEventListener("resize", again);
    return () => {
      clearTimeout(timer);
      window.removeEventListener("resize", again);
    };
  }, [serial]);
  if (IS_MOBILE) return null;
  const values = { mod: zoomMod(), base: formatZoom(1, i18n.language) };
  // What a screen reader says: one live region, always mounted, whose words
  // change (a region mounted fresh with its words is often not announced).
  const said = shown
    ? `${formatZoom(shown.value, i18n.language)} · ${String(t("settings.appearance.zoomToastBack", values)).replace(/<\/?k>/g, "")}`
    : "";
  return (
    <>
      <div className="zoom-toast-live" data-testid="zoom-toast-live" role="status" aria-live="polite">
        {said}
      </div>
      {shown && (
        <div
          // Keyed on the serial, so a new step restarts its fade.
          key={shown.serial}
          className="zoom-toast"
          data-testid="zoom-toast"
          aria-hidden="true"
          style={shown.style}
        >
          <b className="zoom-toast-value">{formatZoom(shown.value, i18n.language)}</b>
          <span className="zoom-toast-sep" />
          <span className="zoom-toast-back">
            <Trans
              i18nKey="settings.appearance.zoomToastBack"
              t={t}
              values={values}
              components={{ k: <kbd className="zoom-key" /> }}
            />
          </span>
        </div>
      )}
    </>
  );
}
