import { useEffect, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { SOUND_TYPES } from "../constants/metronome";

/**
 * The click's sound, for Settings › Devices (w3-setup E1). The same eight
 * sounds and glyphs as the Metronome's header chip, in the same order, drawn
 * as the Instrument picker beside it (same classes, same outside press). The
 * value is the engine's own `soundType`, so this row and the chip never
 * disagree. Choosing plays nothing: the panel dropped the preview.
 */
export function ClickSoundDropdown({
  value,
  onChange,
}: {
  value: string;
  onChange: (value: string) => void;
}) {
  const { t } = useTranslation();
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);

  const selected = SOUND_TYPES.find((o) => o.id === value) ?? SOUND_TYPES[0];

  useEffect(() => {
    if (!open) return;
    const handleClick = (e: MouseEvent) => {
      if (ref.current && !ref.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    // Escape puts the list away, not Settings behind it.
    const handleKey = (e: KeyboardEvent) => {
      if (e.key !== "Escape") return;
      e.stopPropagation();
      setOpen(false);
    };
    document.addEventListener("mousedown", handleClick);
    document.addEventListener("keydown", handleKey, true);
    return () => {
      document.removeEventListener("mousedown", handleClick);
      document.removeEventListener("keydown", handleKey, true);
    };
  }, [open]);

  return (
    <div
      className={`instrument-dropdown click-sound-dropdown ${open ? "open" : ""}`}
      ref={ref}
      data-testid="settings-click-sound"
    >
      <button
        className="instrument-dropdown-trigger"
        onClick={() => setOpen((v) => !v)}
        type="button"
        aria-haspopup="listbox"
        aria-expanded={open}
      >
        <span className="instrument-dropdown-value">
          <span className="click-sound-glyph" aria-hidden="true">{selected.icon}</span>
          {t(`sound.${selected.id}`)}
        </span>
        <svg
          className="instrument-dropdown-chevron"
          width="12"
          height="12"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="2"
          strokeLinecap="round"
          strokeLinejoin="round"
        >
          <polyline points="6 9 12 15 18 9" />
        </svg>
      </button>
      {open && (
        <div className="instrument-dropdown-menu" role="listbox">
          {SOUND_TYPES.map((st) => (
            <button
              key={st.id}
              role="option"
              aria-selected={st.id === value}
              className={`instrument-dropdown-item ${st.id === value ? "selected" : ""}`}
              onClick={() => {
                onChange(st.id);
                setOpen(false);
              }}
              type="button"
            >
              {st.id === value && (
                <svg
                  className="instrument-dropdown-check"
                  width="14"
                  height="14"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="2.5"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                >
                  <polyline points="20 6 9 17 4 12" />
                </svg>
              )}
              <span className="instrument-dropdown-icon click-sound-glyph" aria-hidden="true">{st.icon}</span>
              <span>{t(`sound.${st.id}`)}</span>
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
