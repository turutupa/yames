use serde::{Deserialize, Serialize};
use std::sync::{Arc, Mutex};

use crate::instrument::Instrument;

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct SpeedRamp {
    #[serde(rename = "startBpm")]
    pub start_bpm: u16,
    #[serde(rename = "targetBpm")]
    pub target_bpm: u16,
    pub increment: u16,
    pub decrement: u16,
    #[serde(rename = "barsPerStep")]
    pub bars_per_step: u8,
    #[serde(rename = "beatsPerBar")]
    pub beats_per_bar: u8,
    /// Ticks per beat while the ramp runs. The engine used to pin this to 1
    /// for the whole of a drill, which meant the one exercise where a player
    /// most wants a subdivided pulse -- climbing a passage -- was the one
    /// place they could not have one. `default_ramp_subdivision` keeps a
    /// store written before this field from arriving as 0.
    #[serde(default = "default_ramp_subdivision")]
    pub subdivision: u8,
    pub mode: String, // "linear" | "zigzag" | "adaptive"
    pub cyclic: bool,
    pub aggressiveness: String, // "conservative" | "moderate" | "aggressive"
    // Runtime state
    pub active: bool,
    #[serde(rename = "currentStep")]
    pub current_step: u16,
    #[serde(rename = "currentBpm")]
    pub current_bpm: u16,
    pub direction: String, // "up" | "down"
    #[serde(rename = "barsInStep")]
    pub bars_in_step: u8,
    pub completed: bool,
    #[serde(rename = "warmupBeats")]
    pub warmup_beats: u8,
    #[serde(rename = "warmupCount")]
    pub warmup_count: u8,
}

/// Quarter notes. A drill has always played them; the field is new, and a
/// store written before it exists must not deserialise as zero ticks a beat.
fn default_ramp_subdivision() -> u8 {
    1
}

impl Default for SpeedRamp {
    fn default() -> Self {
        Self {
            start_bpm: 80,
            target_bpm: 120,
            increment: 5,
            decrement: 3,
            bars_per_step: 12,
            beats_per_bar: 4,
            subdivision: 1,
            mode: "linear".to_string(),
            cyclic: false,
            aggressiveness: "moderate".to_string(),
            active: false,
            current_step: 0,
            current_bpm: 80,
            direction: "up".to_string(),
            bars_in_step: 0,
            completed: false,
            warmup_beats: 4,
            warmup_count: 0,
        }
    }
}

/// A count-in: N beats of a distinct click before the thing you asked for
/// starts, so you arrive on the downbeat already in tempo.
///
/// This used to live inside `SpeedRamp` and be gated on the ramp being active,
/// which meant only a drill could have one. It is the same behaviour and the
/// same sound — the drill's count-in has not changed at all — but it belongs
/// to the engine now, so a setlist can ask for one between steps
/// (UI_DECISIONS U9.2, U9.5).
///
/// `beats` of 0 means no count-in is armed, which is the resting state. The
/// drill's own `warmup_beats` remains the drill's *setting*; this is the live
/// counter, and the two are seeded together when a ramp starts.
#[derive(Debug, Clone, Default, Serialize, Deserialize)]
pub struct CountIn {
    /// How many beats to count. 0 when nothing is counting in.
    pub beats: u8,
    /// How many have sounded. The count-in ends when this reaches `beats`.
    pub done: u8,
}

fn default_accent_mode() -> String {
    "groups".to_string()
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct AppState {
    pub bpm: u16,
    #[serde(rename = "isPlaying")]
    pub is_playing: bool,
    pub subdivision: u8,
    pub mode: String,
    pub corner: String,
    #[serde(rename = "alwaysOnTop")]
    pub always_on_top: bool,
    #[serde(rename = "widgetAlwaysOnTop")]
    pub widget_always_on_top: bool,
    #[serde(rename = "accentColor")]
    pub accent_color: String,
    pub theme: String,
    pub volume: f32,
    /// The user's intended volume (0.0–1.0), updated only by explicit
    /// user actions (`set_volume`). The TTS dim mechanism temporarily
    /// lowers `volume` for the audio engine but MUST NOT touch this field.
    /// `persist_state` writes this field so a settings-change that fires
    /// while TTS is dimming the click track doesn't bake the dimmed value
    /// into the store. Skipped in serde so it stays Rust-internal and
    /// doesn't surface in the JS `AppState` type.
    #[serde(skip)]
    pub volume_real: f32,
    #[serde(rename = "soundType")]
    pub sound_type: String,
    #[serde(rename = "timeSignature")]
    pub time_signature: u8,
    #[serde(rename = "beatGroups", default = "default_beat_groups")]
    pub beat_groups: Vec<u8>,
    /// True when the meter now in `beat_groups` was posted AT A BAR LINE —
    /// the setlist's step switch, and nothing else. The audio callback then
    /// gives it to the bar that line opened instead of restacking the grid
    /// at the next tick, which is what used to leave a one-beat stub bar
    /// between two steps in different meters. Every other caller leaves it
    /// false and gets the behaviour it always had.
    ///
    /// Rust-internal, like `volume_real`: skipped in serde so it never
    /// reaches the JS `AppState` and is never persisted.
    #[serde(skip)]
    pub beat_groups_at_bar_line: bool,
    #[serde(rename = "freeMode", default)]
    pub free_mode: bool,
    #[serde(rename = "speedRamp")]
    pub speed_ramp: SpeedRamp,
    /// Which beats the click accents: "groups" (where each beat group opens,
    /// the default), "all" (every beat) or "none". A string rather than an
    /// enum for the same reason `sound_type` is one — it crosses to the
    /// frontend as JSON and is parsed into an enum before it reaches the audio
    /// thread. See `AccentMode` in engine.rs.
    #[serde(rename = "accentMode", default = "default_accent_mode")]
    pub accent_mode: String,

    /// The live count-in. See `CountIn` — it is not the ramp's any more.
    #[serde(rename = "countIn", default)]
    pub count_in: CountIn,

    /// Selected instrument. Drives onset-detection refractory floor,
    /// chord-cluster window, spurious-onset cap, activity silence
    /// threshold, and coach vocabulary. See `instrument.rs` (D0 of the
    /// DSP & Coach plan).
    ///
    /// Defaults to `Other` until the user picks one — the first-launch
    /// modal on the React side is responsible for prompting.
    pub instrument: Instrument,
}

fn default_beat_groups() -> Vec<u8> {
    vec![4]
}

impl Default for AppState {
    fn default() -> Self {
        Self {
            bpm: 120,
            is_playing: false,
            subdivision: 1,
            mode: "comfortable".to_string(),
            corner: "top-right".to_string(),
            // Off for a new install (UX audit SET-5, 2026-11-18): a main
            // window that floats over everything is a surprise, and the
            // first-run summary said Off while this said On. A player who
            // has ever run Yames keeps their saved value — `persist_state`
            // writes "alwaysOnTop" on every change and lib.rs restores it
            // over this default. The widget stays on top: it is the
            // floating window, and floating is what it is for.
            always_on_top: false,
            widget_always_on_top: true,
            accent_color: "#e94560".to_string(),
            theme: "mono".to_string(),
            volume: 0.8,
            volume_real: 0.8,
            sound_type: "click".to_string(),
            time_signature: 4,
            beat_groups: vec![4],
            beat_groups_at_bar_line: false,
            free_mode: false,
            speed_ramp: SpeedRamp::default(),
            accent_mode: default_accent_mode(),
            count_in: CountIn::default(),
            instrument: Instrument::default(),
        }
    }
}

pub type SharedState = Arc<Mutex<AppState>>;

pub fn create_shared_state() -> SharedState {
    Arc::new(Mutex::new(AppState::default()))
}

/// The theme a fresh install opens in, the same id as `FIRST_RUN_THEME_ID` in
/// `src/themes.ts` (held together by `src/themes.firstFrame.test.tsx`).
pub const FIRST_RUN_THEME: &str = "ember";

/// Written by startup when `settings.json` held nothing at all, so the page can
/// tell a store Rust started in Ember from one where a player chose Ember
/// (`useOnboarding`'s existing-player case puts the former back on Mono).
pub const FRESH_STORE_KEY: &str = "onboarding.freshStore";

/// The theme startup restores, given whether `settings.json` held nothing at all
/// and the `theme` it holds (card #161).
///
/// A stored theme always wins. With none, an empty store is a fresh install: it
/// starts in Ember here, in the backend's own state, so the first frame the window
/// shows is already Ember instead of Mono and then Ember once the wizard's
/// first-run check comes back. A store holding anything else keeps `AppState`'s
/// Mono default (`None`): every player who has run Yames before has keys in it
/// (`persist_state` writes on any settings change, the wizard stamps
/// `onboarding.version`), and an absent `theme` key still means Mono for them.
pub fn restored_theme(store_is_empty: bool, stored: Option<&str>) -> Option<String> {
    match stored {
        Some(theme) => Some(theme.to_string()),
        None if store_is_empty => Some(FIRST_RUN_THEME.to_string()),
        None => None,
    }
}

#[cfg(test)]
mod first_run_theme_tests {
    use super::*;

    #[test]
    fn a_fresh_store_starts_in_ember() {
        assert_eq!(restored_theme(true, None).as_deref(), Some("ember"));
    }

    #[test]
    fn a_stored_theme_always_wins() {
        assert_eq!(restored_theme(true, Some("mono")).as_deref(), Some("mono"));
        assert_eq!(restored_theme(false, Some("ivory")).as_deref(), Some("ivory"));
    }

    #[test]
    fn a_used_store_without_a_theme_keeps_the_mono_default() {
        assert_eq!(restored_theme(false, None), None);
        assert_eq!(AppState::default().theme, "mono");
    }
}
