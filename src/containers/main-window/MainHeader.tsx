import { useEffect, useRef, useState, type Ref } from "react";
import { useTranslation } from "react-i18next";
import { LiveLevelBars } from "../../components/LiveLevelBars";
import { setSoundType, setVolume } from "../../ipc";
import { SOUND_TYPES } from "../../constants/metronome";
import type { AppState, Setlist, Preset } from "../../types";
import type { Jam } from "../../jam/types";
import { PresetSaveBar } from "../../components/presets/PresetSaveBar";
import { SetlistSaveBar } from "../../components/setlist/SetlistSaveBar";
import { JamSaveBar } from "../../components/jam/JamSaveBar";
import { JamGlyph } from "../../components/jam/JamGlyph";
import { putHeaderSlot } from "./headerSlot";
import { IS_MAC } from "../../hotkeys";
import { IS_MOBILE } from "../../platform";
import { CoachGlyph } from "../coach/CoachGlyph";

/**
 * A volume, as one of the context bar's chips: label, then a bar you drag.
 *
 * This replaces a hover popover holding two tall faders. The owner's
 * objection was the obvious one — the chip already DREW a level bar, so it
 * showed you the value and made you hover to change it, which is the worst of
 * both. Now the bar is the control.
 *
 * `input[type=range]`, deliberately, where the popover's faders were hand-made
 * divs. The note they carried said range inputs were avoided for "WebKit
 * performance issues with writing-mode" — that is a VERTICAL range problem,
 * and these are horizontal, so it does not apply. What the real input buys is
 * everything the hand-made one had to leave out: arrow keys, Home/End,
 * `aria-valuenow`, and a disabled state the platform understands. `isTypingTarget`
 * already classes a range as non-typing, so hotkeys keep working while one has
 * focus (that was a real bug once, with the tempo ruler).
 */
function VolumeChip({
  icon,
  label,
  name,
  value,
  onChange,
  disabled = false,
  disabledHint,
}: {
  icon: React.ReactNode;
  /** The short word on the chip — shed first when the window narrows. */
  label: string;
  /** The full name, for assistive tech and the tooltip. */
  name: string;
  value: number; // 0–100
  /** Receives 0–1, matching `setVolume` and `setTtsVolume`. */
  onChange: (v: number) => void;
  disabled?: boolean;
  /** Why it is disabled. Shown instead of the reading. */
  disabledHint?: string;
}) {
  return (
    <div
      className={`context-chip context-chip-volume${disabled ? " context-chip-volume-off" : ""}`}
      // The reading lives in the tooltip because the bar has no room for a
      // number, and a bar with no number is unreadable at a glance below
      // about a quarter full.
      data-tooltip={disabled ? disabledHint : `${name} · ${value}%`}
    >
      {icon}
      <span className="context-chip-label">{label}</span>
      <input
        type="range"
        className="context-chip-range"
        min={0}
        max={100}
        step={1}
        value={value}
        disabled={disabled}
        aria-label={name}
        onChange={(e) => onChange(Number(e.currentTarget.value) / 100)}
        // Drives the track's fill, so the painted level and the value can
        // never disagree.
        style={{ "--level": `${value}%` } as React.CSSProperties}
      />
    </div>
  );
}

/* ─── Chip icons ──────────────────────────────────────────────────────────
 * Small, stroke-based and sized to sit beside 12.5px text. They carry no
 * meaning on their own — every chip is labelled — so they are aria-hidden. */

function SpeakerIcon() {
  return (
    <svg
      width="14"
      height="14"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.9"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <polygon points="11 5 6 9 2 9 2 15 6 15 11 19 11 5" />
      <path d="M15.54 8.46a5 5 0 0 1 0 7.07" />
    </svg>
  );
}

/**
 * The click's sound: a metronome, not a speaker. At 1024 px the sound chip
 * sheds its word and stood as a second speaker beside Vol's (acceptance
 * pass 2); the two chips must not look alike.
 */
function ClickSoundIcon() {
  return (
    <svg
      width="14"
      height="14"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.9"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <path d="M9 3h6l4 18H5L9 3z" />
      <path d="M12 16l5-9" />
      <path d="M7.5 16h9" />
    </svg>
  );
}

function MicIcon({ off = false }: { off?: boolean }) {
  return (
    <svg
      width="14"
      height="14"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.9"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <rect x="9" y="3" width="6" height="11" rx="3" />
      <path d="M5.5 12a6.5 6.5 0 0 0 13 0" />
      <line x1="12" y1="18.5" x2="12" y2="21" />
      {/* Off: struck through, so the chip still says it once its label is shed. */}
      {off && <line x1="4" y1="3.5" x2="20" y2="20.5" />}
    </svg>
  );
}

/* Speech, not a microphone: the input chip two along already uses a mic, and
   two mics in one row would read as two halves of the same setting. */
function VoiceIcon() {
  return (
    <svg
      width="14"
      height="14"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.9"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <path d="M4 9v6" />
      <path d="M8 5v14" />
      <path d="M12 8v8" />
      <path d="M16 4v16" />
      <path d="M20 10v4" />
    </svg>
  );
}

function MoreIcon() {
  return (
    <svg width="16" height="16" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
      <circle cx="5" cy="12" r="1.8" />
      <circle cx="12" cy="12" r="1.8" />
      <circle cx="19" cy="12" r="1.8" />
    </svg>
  );
}

function ShareGlyph() {
  return (
    <svg
      width="14"
      height="14"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <circle cx="18" cy="5" r="3" />
      <circle cx="6" cy="12" r="3" />
      <circle cx="18" cy="19" r="3" />
      <line x1="8.59" y1="13.51" x2="15.42" y2="17.49" />
      <line x1="15.41" y1="6.51" x2="8.59" y2="10.49" />
    </svg>
  );
}

/* The phone's "⋯" rows for the tools (w3-polish2 item 7): the glyphs the
   bottom bar drew for them, at the menu's size. */
function MenuGlyph({ children }: { children: React.ReactNode }) {
  return (
    <svg
      width="18"
      height="18"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.9"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      className="header-more-glyph"
    >
      {children}
    </svg>
  );
}

/* A stack of cards, the thing the library holds. */
const LIBRARY_GLYPH = (
  <>
    <rect x="3" y="4" width="18" height="7" rx="2" />
    <line x1="6" y1="15" x2="18" y2="15" />
    <line x1="6" y1="19" x2="18" y2="19" />
  </>
);

const ZEN_GLYPH = (
  <>
    <path d="M12 22c4-4 8-7.5 8-12a8 8 0 1 0-16 0c0 4.5 4 8 8 12z" />
    <path d="M12 2v20" />
    <path d="M4.5 10c2.5 1 5 1 7.5 0s5-1 7.5 0" />
  </>
);

/** What the library holds on each tool: its sheet's own title, reused. */
const LIBRARY_NOUN: Partial<Record<MainView, string>> = {
  beat: "presets.title",
  drill: "presets.titleDrill",
  setlist: "presets.titleSetlist",
  jam: "presets.titleJam",
  songs: "presets.titleSongs",
};

function HelpGlyph() {
  return (
    <svg
      width="14"
      height="14"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <circle cx="12" cy="12" r="10" />
      <path d="M9.1 9a3 3 0 0 1 5.8 1c0 2-3 3-3 3" />
      <line x1="12" y1="17" x2="12.01" y2="17" />
    </svg>
  );
}

/**
 * `setlist` is a MODE, not a corner of the metronome.
 *
 * It lived inside `beat` first, on the argument that a setlist is the same
 * metronome pointed at a routine. What settled it the other way is what the
 * rail already means by a mode — a stage of its own, a transport verb of its
 * own, and a library of its own — and a setlist had all three while pretending
 * to be a fourth kind of thing on somebody else's tab.
 *
 * Configuring one is also the DRILL's flow rather than the metronome's: you
 * write a plan out as sentences and press Start, and it runs itself and
 * changes tempo as it goes. The metronome is knobs and a click.
 */
export type MainView =
  | "beat"
  | "drill"
  | "setlist"
  | "jam"
  | "songs"
  | "settings"
  | "today"
  | "paths"
  | "progress"
  | "session"
  | "tools";

interface MainHeaderProps {
  state: AppState;
  view: MainView;
  /** Preset context — the header is also the context bar (UI_DECISIONS U1.4). */
  activePreset: Preset | null;
  presetDirty: boolean;
  updateFeedback: boolean;
  onRenamePreset: (presetId: string) => void;
  onUpdatePreset: () => void;
  onSavePreset: () => void;
  /** Reload the active preset's stored values, throwing away the edits. */
  onRevertPreset?: () => void;
  /** A loaded setlist takes the context bar's left half (U9.4). */
  activeSetlist: Setlist | null;
  setlistDirty: boolean;
  /** True while the setlist on the stage has never reached the library. */
  setlistUnsaved?: boolean;
  setlistSaveFeedback: boolean;
  onSaveSetlist: () => void;
  onRevertSetlist: () => void;
  onRenameSetlist: () => void;
  /** A loaded jam takes the same half of the bar, on its own tab. */
  activeJam?: Jam | null;
  jamDirty?: boolean;
  /** True while the jam on the stage has never reached the library. */
  jamUnsaved?: boolean;
  jamSaveFeedback?: boolean;
  onSaveJam?: () => void;
  onRevertJam?: () => void;
  onRenameJam?: () => void;
  /** The jam's two docked sheets, opened from here (JAM_UX_DECISIONS A1, A8). */
  jamSetupOpen?: boolean;
  onToggleJamSetup?: () => void;
  jamChordsOpen?: boolean;
  onToggleJamChords?: () => void;
  /**
   * The setlists a loaded jam can be dropped into (JAM_MODE §8.5).
   *
   * In the overflow rather than beside the jam's name: adding a jam to a
   * routine is a thing you do once, in the afternoon you build the routine,
   * and the context bar's left half is what you touch while playing. Absent
   * or empty, the item is not offered — a submenu that opens on "no
   * setlists" is a dead end you had to click to find.
   */
  setlistsForJam?: { id: string; name: string }[];
  onAddJamToSetlist?: (setlistId: string) => void;
  soundOpen: boolean;
  setSoundOpen: (v: boolean | ((p: boolean) => boolean)) => void;
  soundDropdownRef: Ref<HTMLDivElement>;
  /** The overflow button doubles as the share popover's anchor — see the
   *  note at the foot of the component. */
  shareBtnRef: Ref<HTMLButtonElement>;
  shareOpen: boolean;
  setShareOpen: (v: boolean | ((p: boolean) => boolean)) => void;
  shareTooltip: boolean;
  volumePercent: number;
  /** TTS playback gain, 0..1 — kept in the same popover as the metronome
   *  slider so the user can balance the two in one place. */
  /** The coach's speaking volume. Absent on a phone — there is no voice. */
  ttsVolume?: number;
  setTtsVolume?: (v: number) => void;
  /** When true, the voice slider is interactive. The component is always
   *  rendered (even when the coach is off) so the feature is discoverable;
   *  it just disables the control until brain + voice are ready. */
  voiceEnabled?: boolean;
  /** Audio input is on. Status only — what turns it on lives elsewhere. */
  listening?: boolean;
  /**
   * Where the input is set up (Settings at its devices). Given, the chip is a
   * button while nothing is listening: one accurate status in the header, in
   * place of Today's "No mic yet?" line, which read as "no device" when the
   * input was only off (UX audit TODAY-10).
   */
  onSetUpInput?: () => void;
  /**
   * Outside a Session, the input that will be heard (w3-polish2 item 2): the
   * saved device if it is plugged in, else the system's default
   * (`inputChipName`). Null when none is listed: then, and only then, the chip
   * says "Set up input". "Input off" with a crossed mic read as a fault here.
   */
  inputName?: string | null;
  /**
   * The first device list has arrived. Before it, the chip is a plain mic with
   * no word, so "Set up input" never flashes at startup.
   */
  inputListed?: boolean;
  /**
   * Show the input's chip at all. Off on the learning pages for a player who
   * chose to play without grading (owner, 2026-11-18): an "Input off" there
   * reads as something wrong with a choice they made.
   */
  inputChip?: boolean;
  /** Draw the input's live level in the chip while it listens: off when grading is off. */
  levelMeter?: boolean;
  /**
   * Show the click's sound picker ("Wood", "Drum", …). W36 item 2.
   *
   * The owner, over a song: *"i don't think we need the audio preset dropdown
   * (where it says drum) right now"*. On Songs the click starts OFF when the
   * file brings a band of its own, and what it sounds like when it is on is a
   * metronome setting — reachable from the metronome and from Settings. The
   * room it was taking is the song's name's.
   *
   * A flag rather than a `view ===` test in here: which modes want a click
   * picker is the shell's question, and this file is the bar.
   */
  soundPicker?: boolean;
  /**
   * The mode on the stage is filling the bar's slot (`headerSlot.ts`).
   *
   * The bar's own chips then shed sooner, because they are sharing the row
   * with something. Nothing about WHAT is in the slot is known here.
   */
  modeBar?: boolean;
  /**
   * The `?` button. O6 wires it straight to the spotlight tour; O8 will turn
   * it into the Help menu (tour / run setup again / shortcuts / …), so it is
   * deliberately a plain button with one callback and no menu state of its own.
   * Optional so other mounts of the header keep working without it.
   */
  onOpenHelp?: () => void;
  /**
   * Ask, on a phone (leg c2a1, DESIGN 3.2): a labelled 44 px button that opens
   * the Ask sheet. A desktop has the rail's row for it and passes nothing.
   */
  onAsk?: () => void;
  /**
   * The tool's library and Zen, from the "⋯" menu (w3-polish2 item 7). Given
   * on a phone while a tool is open: the bottom bar keeps its five tabs and
   * never changes shape, so these two moved here, at the top of the menu.
   */
  onToggleLibrary?: () => void;
  onZen?: () => void;
}

/**
 * The context bar — the second of the shell's four fixed frames, between the
 * rail and the stage it sits above.
 *
 * Navigation left here in Phase B: modes, Zen and Settings live in the rail
 * now (UI_DECISIONS U1.1, U1.5). What remains is context on the left — which
 * preset is loaded, whether it is edited, and what to do about that — and the
 * output chips on the right: sound set, volume, audio input, and an overflow
 * holding share and help.
 *
 * The chips are labelled (U1.4). Seven identical circles told you nothing
 * about what was behind them; a chip that says "Wood" does. The labels are
 * the first thing shed when the window narrows, then the input chip — which
 * is a readout the transport also carries — and the preset context last.
 *
 * All state lives in the parent; this is presentation and callbacks.
 */
export function MainHeader({
  state,
  view,
  activePreset,
  presetDirty,
  updateFeedback,
  onRenamePreset,
  onUpdatePreset,
  onSavePreset,
  onRevertPreset,
  activeSetlist,
  setlistDirty,
  setlistUnsaved = false,
  setlistSaveFeedback,
  onSaveSetlist,
  onRevertSetlist,
  onRenameSetlist,
  activeJam = null,
  jamDirty = false,
  jamUnsaved = false,
  jamSaveFeedback = false,
  onSaveJam,
  onRevertJam,
  onRenameJam,
  jamSetupOpen = false,
  onToggleJamSetup,
  jamChordsOpen = false,
  onToggleJamChords,
  setlistsForJam,
  onAddJamToSetlist,
  soundOpen,
  setSoundOpen,
  soundDropdownRef,
  shareBtnRef,
  shareOpen,
  setShareOpen,
  shareTooltip,
  volumePercent,
  ttsVolume = 1,
  setTtsVolume = () => {},
  voiceEnabled = false,
  listening = false,
  onSetUpInput,
  inputName = null,
  inputListed = true,
  inputChip = true,
  levelMeter = false,
  soundPicker = true,
  modeBar = false,
  onAsk,
  onOpenHelp,
  onToggleLibrary,
  onZen,
}: MainHeaderProps) {
  const { t } = useTranslation();
  const ttsVolumePercent = Math.round(ttsVolume * 100);
  const soundName = t(`sound.${SOUND_TYPES.find((s) => s.id === state.soundType)?.id ?? "click"}`);

  // The overflow's own open state. Share keeps living in the parent because
  // the popover is rendered there, at the window level; the menu that offers
  // it does not need to.
  const [moreOpen, setMoreOpen] = useState(false);
  /** The "add to setlist" item, expanded into its list of setlists. */
  const [addToSetlistOpen, setAddToSetlistOpen] = useState(false);
  /**
   * The click's sound, expanded in place inside the phone's "⋯" (w3-polish2
   * item 17). Its own state, not `soundOpen`: MainWindow closes that one on
   * any click outside the bar's sound chip, which would be every click in here.
   */
  const [soundRowOpen, setSoundRowOpen] = useState(false);
  /** On a phone the click's sound lives in "⋯", not on the bar: the bar's
   *  room is the tool's name ("Metronome" whole at 360). Same gate. */
  const soundInMenu = IS_MOBILE && soundPicker;
  const libraryNoun = LIBRARY_NOUN[view];
  const moreWrapRef = useRef<HTMLDivElement>(null);
  const helpAvailable = !!onOpenHelp && view !== "settings";
  const canAddJamToSetlist =
    view === "jam" && !!activeJam && !!onAddJamToSetlist && !!setlistsForJam?.length;

  useEffect(() => {
    if (!moreOpen) return;
    const onDown = (e: MouseEvent) => {
      if (moreWrapRef.current?.contains(e.target as Node)) return;
      setMoreOpen(false);
      setAddToSetlistOpen(false);
      setSoundRowOpen(false);
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== "Escape") return;
      // Claimed, so the window's own Escape doors stand aside. Without this
      // one press shut the menu AND closed the jam or the setlist behind it,
      // which is a long way from what "never mind" asked for.
      e.preventDefault();
      setMoreOpen(false);
      setAddToSetlistOpen(false);
      setSoundRowOpen(false);
    };
    document.addEventListener("mousedown", onDown);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("mousedown", onDown);
      document.removeEventListener("keydown", onKey);
    };
  }, [moreOpen]);

  // The sound picker (the "Drum" / "Click" chip) closes on Escape as the More
  // menu does, and claims the key the same way. Its outside click is handled
  // by MainWindow, which owns `soundOpen`; Escape was nobody's (UX audit).
  useEffect(() => {
    if (!soundOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== "Escape") return;
      e.preventDefault();
      setSoundOpen(false);
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [soundOpen, setSoundOpen]);

  return (
    // The header doubles as the window’s drag area on Windows and Linux.
    // A phone has no window to drag.
    <header
      className="main-header"
      data-mode-bar={modeBar ? "" : undefined}
      {...(!IS_MOBILE && !IS_MAC && { "data-tauri-drag-region": "" })}
    >
      {/* The mode's own room, at the head of the bar (W36 item 2). Empty on
          every mode that does not use it, and `:empty` takes it out of the
          layout entirely, so no other bar moves by a pixel. */}
      <div className="header-mode-slot" ref={(node) => putHeaderSlot("bar", node)} />
      <div className="header-context">
        {/* Each tab's own object. The setlist tab answers "what am I looking
            at" with a setlist; the metronome and drill tabs answer with a
            preset. This used to read `view === "beat" && activeSetlist`,
            because a setlist was something you opened ON the metronome tab —
            and when setlists became a mode the bar stopped rendering at all,
            which left no way to save a setlist except the modal that catches
            you on the way out. */}
        {view === "jam" && activeJam ? (
          <JamSaveBar
            jam={activeJam}
            dirty={jamDirty}
            unsaved={jamUnsaved}
            saveFeedback={jamSaveFeedback}
            onRename={() => onRenameJam?.()}
            onSave={() => onSaveJam?.()}
            onRevert={() => onRevertJam?.()}
            setupOpen={jamSetupOpen}
            onSetup={onToggleJamSetup}
            chordsOpen={jamChordsOpen}
            onChords={onToggleJamChords}
          />
        ) : view === "setlist" && activeSetlist ? (
          <SetlistSaveBar
            setlist={activeSetlist}
            dirty={setlistDirty}
            unsaved={setlistUnsaved}
            saveFeedback={setlistSaveFeedback}
            onRename={onRenameSetlist}
            onSave={onSaveSetlist}
            onRevert={onRevertSetlist}
          />
        ) : (
          (view === "beat" || view === "drill") && (
            <PresetSaveBar
              activePreset={activePreset}
              view={view}
              presetDirty={presetDirty}
              updateFeedback={updateFeedback}
              onRename={onRenamePreset}
              onUpdate={onUpdatePreset}
              onSave={onSavePreset}
              onRevert={onRevertPreset}
            />
          )
        )}
      </div>
      <div className="header-actions">
        {soundPicker && !IS_MOBILE && (
        <div className="header-sound-wrap" ref={soundDropdownRef}>
          <button
            className={`context-chip${soundOpen ? " context-chip-open" : ""}`}
            onClick={() => setSoundOpen(!soundOpen)}
            aria-haspopup="menu"
            aria-expanded={soundOpen}
            aria-label={soundName}
            data-tooltip={soundOpen ? undefined : soundName}
          >
            <ClickSoundIcon />
            <span className="context-chip-label">{soundName}</span>
          </button>
          {soundOpen && (
            <div className="header-sound-menu" role="menu">
              {SOUND_TYPES.map((st) => (
                <button
                  key={st.id}
                  role="menuitem"
                  className={`sub-dropdown-item ${state.soundType === st.id ? "active" : ""}`}
                  onClick={() => {
                    setSoundType(st.id);
                    setSoundOpen(false);
                  }}
                >
                  <span className="sub-dropdown-icon">{st.icon}</span>
                  <span>{t(`sound.${st.id}`)}</span>
                </button>
              ))}
            </div>
          )}
        </div>
        )}

        {/* Both volumes, on the bar. They were one chip and a hover popover;
            the owner's case for bringing the voice out was that dropping into
            Settings to balance the coach against the click is a trip you make
            mid-practice. The voice chip is always rendered so the feature is
            discoverable, and disabled with a reason until brain and voice are
            ready — the same rule the popover's fader followed. */}
        <VolumeChip
          icon={<SpeakerIcon />}
          label={t("volume.short")}
          name={t("volume.metronome")}
          value={volumePercent}
          onChange={setVolume}
        />
        {/* The coach's voice and the microphone it listens on are both cut
            on a phone, so neither chip is here — not greyed out, absent. */}
        {!IS_MOBILE && (
          <VolumeChip
            icon={<VoiceIcon />}
            label={t("volume.voice")}
            name={t("volume.voice")}
            value={ttsVolumePercent}
            onChange={setTtsVolume}
            disabled={!voiceEnabled}
            disabledHint={t("tooltip.enableVoice")}
          />
        )}

        {/* A readout, not a switch — nothing in the bar turns the input on,
            so the chip does not pretend to. Off, and with somewhere to set it
            up, it is the way there instead: the one place that says so. */}
        {!inputChip ? null : !listening && onSetUpInput ? (
          /* Not listening, on a page that plans graded work: the chip is the
             door to input setup (`data-off` keeps meaning exactly that, so
             shell.css still shows it at every width), and it names the input
             that will be heard rather than calling it "off" (w3-polish2
             item 2). A neutral fact, not a fault: no crossed mic. */
          <button
            type="button"
            className="context-chip context-chip-input context-chip-setup"
            data-off=""
            data-device={inputName ? "" : undefined}
            data-listing={!inputListed ? "" : undefined}
            data-testid="header-input-off"
            onClick={onSetUpInput}
            aria-label={
              inputName
                ? `${t("transport.inputNamed", { name: inputName })}. ${t("transport.setUpInput")}`
                : t("transport.setUpInput")
            }
            title={inputName ? t("transport.inputNamed", { name: inputName }) : t("transport.setUpInput")}
          >
            <MicIcon />
            {inputName ? (
              <span className="context-chip-label context-chip-device">{inputName}</span>
            ) : inputListed ? (
              <span className="context-chip-label">{t("transport.setUpInput")}</span>
            ) : null}
          </button>
        ) : (
          !IS_MOBILE && (
            <div
              className={`context-chip context-chip-static context-chip-input${listening ? " listening" : ""}`}
              role="status"
            >
              {/* Listening, and graded: the level, live (owner, 2026-11-18). */}
              {listening && levelMeter ? (
                <LiveLevelBars active label={(w) => t(`session.meter.${w}`)} />
              ) : (
                <MicIcon off={!listening} />
              )}
              <span className="context-chip-label">
                {listening ? t("transport.listening") : t("transport.inputOff")}
              </span>
            </div>
          )
        )}

        {onAsk && (
          <button
            type="button"
            className="context-chip header-ask"
            onClick={onAsk}
            data-testid="header-ask"
          >
            <CoachGlyph size={16} />
            <span className="context-chip-label">{t("ask.button")}</span>
          </button>
        )}

        <div className="header-more-wrap" ref={moreWrapRef}>
          <button
            ref={shareBtnRef}
            className={`context-chip context-chip-icon${moreOpen ? " context-chip-open" : ""}`}
            onClick={() => {
              // Opening the menu closes the share popover it launched, so the
              // two never overlap on the same anchor.
              setShareOpen(false);
              setAddToSetlistOpen(false);
              setSoundRowOpen(false);
              setMoreOpen((o) => !o);
            }}
            aria-haspopup="menu"
            aria-expanded={moreOpen}
            aria-label={t("tooltip.more")}
            data-tooltip={
              shareTooltip
                ? t("tooltip.copied")
                : !shareOpen && !moreOpen
                  ? t("tooltip.more")
                  : undefined
            }
          >
            <MoreIcon />
          </button>
          {moreOpen && (
            <div className="header-more-menu" role="menu">
              {/* The tool's own doors, first (w3-polish2 items 7 and 17): the
                  library (named by what it holds, "Presets ›", "Setlists ›"),
                  the click's sound, and Zen. Phone only: a desktop has the
                  rail for the first and third and the bar for the second. */}
              {onToggleLibrary && (
                <button
                  role="menuitem"
                  className="sub-dropdown-item header-more-row header-more-library"
                  aria-label={libraryNoun ? `${t("tabs.library")} · ${t(libraryNoun)}` : t("tabs.library")}
                  onClick={() => {
                    setMoreOpen(false);
                    onToggleLibrary();
                  }}
                >
                  <MenuGlyph>{LIBRARY_GLYPH}</MenuGlyph>
                  <span className="header-more-label">{t("mobileTabs.library")}</span>
                  {libraryNoun && <span className="header-more-value">{t(libraryNoun)} ›</span>}
                </button>
              )}
              {soundInMenu && (
                <>
                  <button
                    role="menuitem"
                    className={`sub-dropdown-item header-more-row header-more-sound${soundRowOpen ? " open" : ""}`}
                    aria-expanded={soundRowOpen}
                    onClick={() => setSoundRowOpen((open) => !open)}
                  >
                    <span className="header-more-glyph">
                      <ClickSoundIcon />
                    </span>
                    <span className="header-more-label">{t("metronome.soundLabel")}</span>
                    <span className="header-more-value">{soundRowOpen ? "⌄" : `${soundName} ›`}</span>
                  </button>
                  {soundRowOpen &&
                    SOUND_TYPES.map((st) => (
                      <button
                        key={st.id}
                        role="menuitemradio"
                        aria-checked={state.soundType === st.id}
                        className="sub-dropdown-item header-more-sub header-more-sound-option"
                        onClick={() => {
                          setSoundType(st.id);
                          setSoundRowOpen(false);
                          setMoreOpen(false);
                        }}
                      >
                        <span className="header-more-label">{t(`sound.${st.id}`)}</span>
                        {state.soundType === st.id && <span className="header-more-tick" aria-hidden="true">✓</span>}
                      </button>
                    ))}
                </>
              )}
              {onZen && (
                <button
                  role="menuitem"
                  className="sub-dropdown-item header-more-row header-more-zen"
                  aria-label={t("tooltip.zen")}
                  onClick={() => {
                    setMoreOpen(false);
                    onZen();
                  }}
                >
                  <MenuGlyph>{ZEN_GLYPH}</MenuGlyph>
                  <span className="header-more-label">{t("mobileTabs.zen")}</span>
                </button>
              )}
              {(onToggleLibrary || soundInMenu || onZen) && (
                <div className="header-more-rule" role="separator" />
              )}
              {/* The mode's own room in the overflow, at the top of it: what
                  the stage put in the bar and the bar had no width for is
                  still about the thing on the stage, so it comes before
                  Share and Help. Empty on every mode that does not use it. */}
              <div className="header-more-slot" ref={(node) => putHeaderSlot("more", node)} />
              {/* The jam, into a routine. First in the menu while a jam is
                  loaded, because it is the only item here that is about the
                  thing on the stage rather than about the app. */}
              {canAddJamToSetlist && (
                <>
                  <button
                    role="menuitem"
                    className={`sub-dropdown-item${addToSetlistOpen ? " open" : ""}`}
                    aria-expanded={addToSetlistOpen}
                    onClick={() => setAddToSetlistOpen((open) => !open)}
                  >
                    <JamGlyph />
                    <span>{t("setlist.jam.addTo")}</span>
                  </button>
                  {addToSetlistOpen &&
                    setlistsForJam!.map((setlist) => (
                      <button
                        key={setlist.id}
                        role="menuitem"
                        className="sub-dropdown-item header-more-sub"
                        onClick={() => {
                          setMoreOpen(false);
                          setAddToSetlistOpen(false);
                          onAddJamToSetlist!(setlist.id);
                        }}
                      >
                        <span>{setlist.name}</span>
                      </button>
                    ))}
                </>
              )}
              <button
                role="menuitem"
                className="sub-dropdown-item"
                onClick={() => {
                  setMoreOpen(false);
                  setShareOpen(true);
                }}
              >
                <ShareGlyph />
                <span>{t("tooltip.share")}</span>
              </button>
              {helpAvailable && (
                <button
                  role="menuitem"
                  className="sub-dropdown-item"
                  onClick={() => {
                    setMoreOpen(false);
                    onOpenHelp?.();
                  }}
                >
                  <HelpGlyph />
                  <span>{t("tooltip.help")}</span>
                </button>
              )}
            </div>
          )}
        </div>
      </div>
      {/* The share popover anchors to the overflow button (see MainWindow),
          which is why that button — not a share button of its own — carries
          `shareBtnRef`. */}
    </header>
  );
}
