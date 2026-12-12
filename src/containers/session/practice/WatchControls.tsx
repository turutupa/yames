/**
 * Watch and Sound, the same two buttons under every view's picture (the Neck's
 * foot row, and the row under the Tab and the Runway): acceptance 5, P1-1.
 * What they do is `useWatch`'s; this only draws them.
 */
import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  useSyncExternalStore,
  type KeyboardEvent as ReactKeyboardEvent,
  type ReactNode,
} from "react";
import { createPortal } from "react-dom";
import { useTranslation } from "react-i18next";
import { SOUND_TYPES } from "../../../constants/metronome";
import type { WatchControl } from "./useWatch";
import { subscribeWatchKeyLabel, watchKeyLabel } from "./watchBus";
import { useFitRow } from "../hooks/useFitOneLine";
import { useClickSound } from "./useClickSound";
import "../../../styles/sound-menu.css";

export function WatchControls({ watch, compact = false }: { watch: WatchControl; compact?: boolean }) {
  const { t } = useTranslation();
  const watchKey = useSyncExternalStore(subscribeWatchKeyLabel, watchKeyLabel, watchKeyLabel);
  if (!watch.canWatch) return null;
  const { showing, soundOn, hasSound } = watch;
  const full = t(showing ? "session.practice.watchStop" : watch.again ? "session.practice.watchAgain" : "session.practice.watch");
  // In a phone's footer the row is shared with Slower and Faster, and "Watch
  // again" pushed them onto a second line at 390 px. There the word stays
  // "Watch" and the icon turns into a replay; the whole name is still what a
  // screen reader hears.
  const again = compact && !showing && watch.again;
  const word = again ? t("session.practice.watch") : full;
  return (
    <>
      <button
        type="button"
        className="practice-watch"
        data-testid="practice-watch"
        aria-pressed={showing}
        aria-label={compact ? full : undefined}
        data-sound={hasSound && soundOn ? "" : undefined}
        data-again={again ? "" : undefined}
        onClick={watch.toggle}
        title={t(hasSound && soundOn ? "session.practice.watchSoundTitle" : "session.practice.watchTitle")}
      >
        {again ? (
          <svg className="practice-watch-replay" viewBox="0 0 24 24" width="13" height="13" aria-hidden="true">
            <path d="M1 4 V10 H7" />
            <path d="M3.51 15 a9 9 0 1 0 2.13 -9.36 L1 10" />
          </svg>
        ) : (
          <svg viewBox="0 0 10 10" width="10" height="10" aria-hidden="true">
            {showing ? <rect x="1.5" y="1.5" width="7" height="7" rx="1" /> : <path d="M2 1 L9 5 L2 9 Z" />}
          </svg>
        )}
        <span className="practice-watch-word">{word}</span>
        {watchKey && <kbd>{watchKey}</kbd>}
      </button>
      {hasSound && <SoundMenu watch={watch} compact={compact} />}
    </>
  );
}

/** Room kept between the button and the menu, and between the menu and the window's edge. */
const GAP = 8;
const EDGE = 8;

/**
 * Where the menu goes: its right edge on the button's, under the button when
 * it fits there, over it when it does not (the desktop's foot row sits low,
 * with the map and the cluster under it), and on whichever side has more room
 * when neither does (the menu then scrolls).
 */
export function placeSoundMenu(
  anchor: { top: number; bottom: number; right: number },
  menu: { width: number; height: number },
  view: { width: number; height: number },
): { left: number; top: number; maxHeight: number } {
  const below = view.height - anchor.bottom - GAP - EDGE;
  const above = anchor.top - GAP - EDGE;
  const left = Math.max(EDGE, Math.min(anchor.right - menu.width, view.width - EDGE - menu.width));
  if (menu.height <= below) return { left, top: anchor.bottom + GAP, maxHeight: below };
  if (menu.height <= above) return { left, top: anchor.top - GAP - menu.height, maxHeight: above };
  return below >= above
    ? { left, top: anchor.bottom + GAP, maxHeight: below }
    : { left, top: EDGE, maxHeight: above };
}

/**
 * Sound, as a small menu (w3-setup E2). "Sound" meant two things to a player:
 * the click, and whether Watch plays the notes aloud. The button now opens
 * both: a check item for the old switch, and the same eight click sounds as
 * Settings › Devices. The button keeps its place, its pill and its amber "on"
 * (the notes-aloud state); on a desktop a small caret says it opens something.
 *
 * The menu is mounted in the Session's page, not under the button: the neck's
 * slot clips what overflows it, and the page carries the `--l-*` tokens the
 * menu is drawn with.
 */
function SoundMenu({ watch, compact }: { watch: WatchControl; compact: boolean }) {
  const { t } = useTranslation();
  const { soundOn } = watch;
  const [open, setOpen] = useState(false);
  const [sound, chooseSound] = useClickSound(open);
  const button = useRef<HTMLButtonElement>(null);
  const menu = useRef<HTMLDivElement>(null);
  const [pos, setPos] = useState<{ left: number; top: number; maxHeight: number } | null>(null);
  const host = open ? (button.current?.closest<HTMLElement>(".session-page") ?? document.body) : null;

  const close = useCallback((refocus = false) => {
    setOpen(false);
    setPos(null);
    if (refocus) button.current?.focus();
  }, []);

  const measure = useCallback(() => {
    const el = menu.current;
    const anchor = button.current;
    if (!el || !anchor) return;
    const box = el.getBoundingClientRect();
    const want = placeSoundMenu(anchor.getBoundingClientRect(), { width: box.width, height: box.height }, {
      width: window.innerWidth,
      height: window.innerHeight,
    });
    setPos(want);
  }, []);

  useLayoutEffect(() => {
    if (open) measure();
  }, [open, measure]);

  // A `position: fixed` box is placed against the window unless an ancestor
  // makes a containing block of its own (a transform, a filter): read where it
  // landed and take the difference out, so it sits on the button either way.
  useLayoutEffect(() => {
    const el = menu.current;
    if (!open || !pos || !el) return;
    const at = el.getBoundingClientRect();
    const dx = at.left - pos.left;
    const dy = at.top - pos.top;
    if (Math.abs(dx) > 0.5 || Math.abs(dy) > 0.5) {
      el.style.left = `${pos.left - dx}px`;
      el.style.top = `${pos.top - dy}px`;
    }
  }, [open, pos]);

  useEffect(() => {
    if (!open) return;
    const away = (e: Event) => {
      const target = e.target as Node;
      if (button.current?.contains(target) || menu.current?.contains(target)) return;
      close();
    };
    const esc = (e: KeyboardEvent) => {
      if (e.key !== "Escape") return;
      // The menu is what Escape puts away, not the Session.
      e.stopPropagation();
      e.preventDefault();
      close(true);
    };
    document.addEventListener("mousedown", away);
    document.addEventListener("touchstart", away);
    document.addEventListener("keydown", esc, true);
    window.addEventListener("resize", measure);
    window.addEventListener("scroll", measure, true);
    return () => {
      document.removeEventListener("mousedown", away);
      document.removeEventListener("touchstart", away);
      document.removeEventListener("keydown", esc, true);
      window.removeEventListener("resize", measure);
      window.removeEventListener("scroll", measure, true);
    };
  }, [open, close, measure]);

  // The first item takes the focus once the menu is placed, so the arrows work.
  useEffect(() => {
    if (open && pos) menu.current?.querySelector<HTMLElement>('[role^="menuitem"]')?.focus();
  }, [open, pos !== null]); // eslint-disable-line react-hooks/exhaustive-deps

  const onMenuKey = (e: ReactKeyboardEvent<HTMLDivElement>) => {
    if (e.key !== "ArrowDown" && e.key !== "ArrowUp" && e.key !== "Home" && e.key !== "End") return;
    const items = [...(menu.current?.querySelectorAll<HTMLElement>('[role^="menuitem"]') ?? [])];
    if (items.length === 0) return;
    e.preventDefault();
    const at = items.indexOf(document.activeElement as HTMLElement);
    const next =
      e.key === "Home" ? 0
      : e.key === "End" ? items.length - 1
      : e.key === "ArrowDown" ? (at + 1) % items.length
      : (at - 1 + items.length) % items.length;
    items[next].focus();
  };

  return (
    <>
      <button
        ref={button}
        type="button"
        className="practice-sound"
        data-testid="practice-sound"
        data-on={soundOn ? "" : undefined}
        data-caret={compact ? undefined : ""}
        aria-haspopup="menu"
        aria-expanded={open}
        aria-label={t("session.practice.sound")}
        onClick={() => (open ? close() : setOpen(true))}
        title={open ? undefined : t("session.practice.soundTitle")}
      >
        <svg viewBox="0 0 12 12" width="12" height="12" aria-hidden="true">
          <path d="M1.5 4.5 H4 L7 2 V10 L4 7.5 H1.5 Z" />
          {soundOn ? (
            <path d="M8.6 4.2 Q9.8 6 8.6 7.8 M9.9 3 Q11.8 6 9.9 9" fill="none" strokeWidth="1.1" />
          ) : (
            <path d="M8.5 4.3 L11 7.7 M11 4.3 L8.5 7.7" fill="none" strokeWidth="1.1" />
          )}
        </svg>
        {/* The word wherever the row has room; where a phone's row has none
            the button says on or off by itself (filled, or a muted speaker
            in an empty ring), and the menu's check item says it in words. */}
        <span className="practice-sound-word">{t("session.practice.sound")}</span>
      </button>
      {open &&
        host &&
        createPortal(
          <div
            ref={menu}
            className="practice-sound-menu"
            data-testid="practice-sound-menu"
            role="menu"
            aria-label={t("session.practice.sound")}
            data-compact={compact ? "" : undefined}
            onKeyDown={onMenuKey}
            style={
              pos
                ? { left: pos.left, top: pos.top, maxHeight: pos.maxHeight }
                : { left: 0, top: 0, visibility: "hidden" }
            }
          >
            <div role="group" aria-labelledby="practice-sound-menu-watch">
              <div className="practice-sound-menu-k" id="practice-sound-menu-watch">
                {t("session.practice.watch")}
              </div>
              <button
                type="button"
                role="menuitemcheckbox"
                aria-checked={soundOn}
                className="practice-sound-menu-it"
                data-testid="practice-notes-aloud"
                tabIndex={-1}
                onClick={watch.toggleSound}
              >
                <span className="practice-sound-menu-cb" aria-hidden="true">
                  {soundOn ? "✓" : ""}
                </span>
                <span>{t("session.practice.notesAloud")}</span>
              </button>
            </div>
            <div className="practice-sound-menu-sep" role="separator" />
            <div role="group" aria-labelledby="practice-sound-menu-click">
              <div className="practice-sound-menu-k" id="practice-sound-menu-click">
                {t("settings.devices.clickSound")}
              </div>
              {SOUND_TYPES.map((st) => (
                <button
                  key={st.id}
                  type="button"
                  role="menuitemradio"
                  aria-checked={st.id === sound}
                  className="practice-sound-menu-it"
                  data-sound-id={st.id}
                  tabIndex={-1}
                  onClick={() => {
                    chooseSound(st.id);
                    close(true);
                  }}
                >
                  <span className="practice-sound-menu-gl" aria-hidden="true">{st.icon}</span>
                  <span>{t(`sound.${st.id}`)}</span>
                  {st.id === sound && (
                    <span className="practice-sound-menu-ck" aria-hidden="true">✓</span>
                  )}
                </button>
              ))}
            </div>
          </div>,
          host,
        )}
    </>
  );
}

/** The row under the Tab and the Runway's pictures: the same buttons the Neck has in its foot. */
export function WatchRow({ watch }: { watch: WatchControl }) {
  if (!watch.canWatch) return null;
  return (
    <div className="practice-watchrow" data-testid="practice-watchrow">
      <WatchControls watch={watch} />
    </div>
  );
}

/**
 * The same two buttons in a phone's sticky footer, on one row with what else
 * the footer carries (Slower and Faster). One row at 360 px and up: Watch
 * keeps its short name, and gives up the word for its icon when the language
 * or the theme's face runs wide (`useFitRow`).
 */
export function WatchFooterRow({ watch, children }: { watch: WatchControl; children?: ReactNode }) {
  const { i18n } = useTranslation();
  // The element, not a ref object: the row is not there while Watch is not
  // available, and a row that mounts later must be fitted too (`useFitRow`).
  const [row, setRow] = useState<HTMLDivElement | null>(null);
  useFitRow(row, `${i18n.language}|${watch.showing}|${watch.again}|${watch.hasSound}`);
  if (!watch.canWatch) return null;
  return (
    <div className="practice-watchrow" data-place="footer" data-testid="practice-watchrow" ref={setRow}>
      <WatchControls watch={watch} compact />
      {children}
    </div>
  );
}
