use crate::audio_input::{AudioDevice, SharedAudioInput};
use crate::coach::SharedCoachEngine;
use crate::engine::MetronomeEngine;
use crate::instrument::Instrument;
use crate::midi::{MidiBinding, MidiDeviceInfo, MidiMsgType, SharedMidi};
use crate::onset::{SharedOnsetDetector, SharedTempoContext};
use crate::session::{CoachMode, SessionReport, SharedSessionAccumulator};
use crate::state::{AppState, SharedState};
use crate::timing::SharedTimingAnalyzer;
use crate::tts::{SharedTts, SharedTtsActive, SharedTtsDim};
use std::sync::Mutex;
use tauri::{AppHandle, Emitter, Manager, State};

/// What a phone answers for the commands that only exist on a desktop (MIDI
/// and the window manager). `tauri::generate_handler!` takes one flat list and
/// cannot cfg individual entries, so every command stays registered on every
/// platform and the *bodies* are what changes.
#[cfg(mobile)]
mod mobile;
mod capture;
pub use capture::*;
#[cfg(mobile)]
pub use mobile::*;

pub struct EngineState(pub Mutex<MetronomeEngine>);

/// The normalisations `set_jam` has already worked out.
///
/// Managed state rather than a field on the engine, because it is not the
/// engine's: it is a memo the command thread keeps for itself, and nothing
/// on the audio side ever reads it. See `JamGainCache` in `jam.rs` for what
/// it holds and what it is keyed on.
#[derive(Default)]
pub struct JamGainState(pub crate::jam::JamGainCache);

/// The kit folder `set_jam` has already decoded.
///
/// Managed state for the reason `JamGainState` is, and against the same
/// traffic: the UI re-sends the whole config four to six times a chorus to
/// keep the bass a bar ahead, and decoding eight WAVs on each of those
/// would be a folder read per bar. See `KitCache` in `kit.rs`.
#[derive(Default)]
pub struct JamKitState(pub crate::kit::KitCache);

/// The melodic banks `set_jam` has already built.
///
/// Managed state for the reason `JamKitState` is, and against the same
/// traffic — with more to lose on a miss: building a bass bank is twenty-
/// eight notes resampled from twelve, which is a hundred milliseconds on the
/// command thread, and paying it four to six times a chorus would be a
/// hitch on every bar line. See `VoiceCache` in `voices.rs`.
#[derive(Default)]
pub struct JamVoiceState(pub crate::voices::VoiceCache);

/// The song the engine is playing, as it arrived — before it was compiled.
///
/// Managed state, and it is here rather than on the engine for the reason
/// `JamGainState` is: the engine holds the compiled table and nothing else,
/// and this is what the COMMAND thread needs in order to compile a new one.
///
/// `set_song_range` is why it exists. Changing the range, the speed or the
/// count-in changes where every sample of the piece sits, so there is nothing
/// to patch — the table is built again from the same transport and the same
/// backing. Asking the frontend to re-send a four-thousand-bar score to move a
/// loop by one bar would be a megabyte of IPC for a button press.
#[derive(Default)]
pub struct SongSourceState(pub Mutex<Option<SongSource>>);

/// What `set_song_range` needs to build the piece again.
pub struct SongSource {
    pub transport: crate::song::SongTransport,
    pub backing: Option<crate::song::SongBacking>,
}

/// The thread making the song's guitars, and the sound set it is reading.
///
/// It lives HERE, on the command thread's side, and never inside the
/// `SongTable` the audio callback holds: stopping it joins a thread, and
/// joining a thread is not something an audio callback may do even by
/// accident, even in a destructor. The callback's half is the ring, which is
/// inside the table and retires with it.
#[derive(Default)]
pub struct SongSynthState {
    pub player: Mutex<Option<crate::synth::SynthPlayer>>,
    /// The `.sf2` the player pointed at in Settings, or `None` for the set
    /// the app ships. Desktop only; the phone build has no Songs.
    pub font_path: Mutex<Option<std::path::PathBuf>>,
    /// The set, decoded. A SoundFont is read-only and every song of a session
    /// wants the same one, so the second piece costs nothing.
    pub font: Mutex<Option<(Option<std::path::PathBuf>, std::sync::Arc<rustysynth::SoundFont>)>>,
}

impl SongSynthState {
    /// The sound set, decoded once. A set the player chose that will not
    /// open falls back to the shipped one rather than leaving the song
    /// silent — a bad file in Settings must not be a song that does not play.
    fn font(&self) -> Result<std::sync::Arc<rustysynth::SoundFont>, String> {
        let want = self
            .font_path
            .lock()
            .unwrap_or_else(|e| e.into_inner())
            .clone();
        let mut held = self.font.lock().unwrap_or_else(|e| e.into_inner());
        if let Some((path, font)) = held.as_ref() {
            if *path == want {
                return Ok(std::sync::Arc::clone(font));
            }
        }
        let font = match crate::synth::load_font(want.as_deref()) {
            Ok(f) => f,
            Err(e) if want.is_some() => {
                eprintln!("[song] {e}; falling back to the set the app ships");
                crate::synth::load_font(None)?
            }
            Err(e) => return Err(e),
        };
        *held = Some((want, std::sync::Arc::clone(&font)));
        Ok(font)
    }
}

/// Snapshot the current AppState and emit it on the `state-changed`
/// event. Lock is dropped before the emit so the (synchronous-but-not-
/// instant) serde serialization can't block any other thread waiting on
/// the same mutex. Mirrors the emit-after-drop pattern used throughout
/// the metronome tick thread in `engine.rs`.
fn emit_state_changed(state: &SharedState, app_handle: &AppHandle) {
    let snapshot = state.lock().unwrap().clone();
    let _ = app_handle.emit("state-changed", &snapshot);
}

/// Should `persist_state` write the `instrument` key this time?
///
/// `Instrument::default()` is `Other` — the explicit "no specific calibration"
/// value, not a choice (see `instrument.rs`). Writing it into a store that has
/// no `instrument` yet makes a fresh install indistinguishable from a returning
/// user: the frontend's first-run detection reads `instrument` as "this user has
/// been here before" and the onboarding wizard never opens. Any of the twelve
/// settings commands (`set_bpm`, `set_volume`, `set_theme`, …) can fire before
/// the user has picked anything, so the rule lives here rather than at the call
/// sites.
///
/// The store must therefore truthfully lack an instrument until either the user
/// chooses one (`set_instrument`) or the coming-soon migration in `lib.rs`
/// writes one. Once the key exists we keep it in sync unconditionally — an
/// explicit `Other` (a user picking "Other" in the UI, or a legacy store) is a
/// real value and must not be frozen.
///
/// Pure so it can be unit-tested without a Tauri `State` / `AppHandle`.
pub fn should_persist_instrument(current: Instrument, stored: Option<&serde_json::Value>) -> bool {
    stored.is_some() || current != Instrument::Other
}

/// Which window should be on screen at startup, given the stored `lastWindow`?
///
/// `lastWindow` is only ever written by `show_main` / `show_floating`, so it is
/// absent exactly once: on a fresh install, before the user has switched
/// windows even once. The answer there has to be the **main** window — the
/// onboarding wizard lives inside it, and the old `"floating"` default left a
/// first-time user looking at a 400x160 widget while the wizard rendered
/// invisibly behind the main window's `visible: false` (O1b). It also meant
/// `app_ready` returned early and never called `show()` at all.
///
/// A stored value is always honoured verbatim, including an unrecognised one:
/// callers treat "anything but `main`" as the floating widget, which is the
/// behaviour this has always had for a store written by an older build.
///
/// Pure so it can be unit-tested without a Tauri `AppHandle`, and shared by
/// both startup call sites (`app_ready` here, and the floating widget's
/// show/hide in `lib.rs`) — they must agree or a fresh install would show
/// both windows at once.
pub fn resolve_startup_window(stored: Option<&str>) -> String {
    stored.unwrap_or("main").to_string()
}

/// Persist the current AppState to the store (minus is_playing which is transient).
fn persist_state(state: &SharedState, app_handle: &AppHandle) {
    use tauri_plugin_store::StoreExt;
    if let Ok(store) = app_handle.store("settings.json") {
        let s = state.lock().unwrap();
        store.set("bpm", serde_json::json!(s.bpm));
        store.set("subdivision", serde_json::json!(s.subdivision));
        store.set("mode", serde_json::json!(s.mode));
        store.set("corner", serde_json::json!(s.corner));
        store.set("alwaysOnTop", serde_json::json!(s.always_on_top));
        store.set(
            "widgetAlwaysOnTop",
            serde_json::json!(s.widget_always_on_top),
        );
        store.set("accentColor", serde_json::json!(s.accent_color));
        store.set("theme", serde_json::json!(s.theme));
        // Write volume_real (not volume) so a concurrent TTS dim can't bake
        // the temporarily-lowered value into the store. See state.rs.
        store.set("volume", serde_json::json!(s.volume_real));
        store.set("soundType", serde_json::json!(s.sound_type));
        store.set("timeSignature", serde_json::json!(s.time_signature));
        store.set("beatGroups", serde_json::json!(s.beat_groups));
        store.set("freeMode", serde_json::json!(s.free_mode));
        store.set(
            "speedRamp",
            serde_json::json!({
                "startBpm": s.speed_ramp.start_bpm,
                "targetBpm": s.speed_ramp.target_bpm,
                "increment": s.speed_ramp.increment,
                "decrement": s.speed_ramp.decrement,
                "barsPerStep": s.speed_ramp.bars_per_step,
                "beatsPerBar": s.speed_ramp.beats_per_bar,
                "subdivision": s.speed_ramp.subdivision,
                "mode": s.speed_ramp.mode,
                "cyclic": s.speed_ramp.cyclic,
            }),
        );
        // Every other key above is written unconditionally; `instrument` is
        // the one first-run signal the frontend reads, so it is gated (see
        // `should_persist_instrument`).
        if should_persist_instrument(s.instrument, store.get("instrument").as_ref()) {
            store.set("instrument", serde_json::json!(s.instrument.id()));
        }
    }
}

#[tauri::command]
pub fn get_state(state: State<SharedState>) -> AppState {
    state.lock().unwrap().clone()
}

#[tauri::command]
pub fn set_bpm(
    bpm: u16,
    state: State<SharedState>,
    tempo_ctx: State<SharedTempoContext>,
    app_handle: AppHandle,
) {
    let clamped = bpm.clamp(20, 300);
    {
        let mut s = state.lock().unwrap();
        s.bpm = clamped;
    }
    // D2 — keep the onset detector's live tempo view in sync so its
    // adaptive refractory window tracks the current grid immediately
    // (no need to wait for the next start_evaluation).
    tempo_ctx.set_bpm(clamped);
    emit_state_changed(&state, &app_handle);
    persist_state(&state, &app_handle);
}

#[tauri::command]
pub fn set_subdivision(
    subdivision: u8,
    state: State<SharedState>,
    tempo_ctx: State<SharedTempoContext>,
    app_handle: AppHandle,
) {
    let valid = subdivision.clamp(1, 6);
    {
        let mut s = state.lock().unwrap();
        s.subdivision = valid;
    }
    // D2 — mirror into the shared tempo context (see set_bpm).
    tempo_ctx.set_subdivision(valid);
    emit_state_changed(&state, &app_handle);
    persist_state(&state, &app_handle);
}

/// `is_playing = true`, with a hear-back cut first (c5b1, [`cut_hear_back`]).
/// The caller holds the state's lock, as `hear_take` does when it hands a bar
/// over, so the two cannot interleave.
fn raise_transport(s: &mut crate::state::AppState, heard: &HeardTakeState, handoff: &crate::take::TakeHandoff) {
    cut_hear_back(heard, handoff);
    s.is_playing = true;
}

#[tauri::command]
pub fn toggle_playback(
    state: State<SharedState>,
    engine_state: State<EngineState>,
    tempo_ctx: State<SharedTempoContext>,
    heard: State<HeardTakeState>,
    app_handle: AppHandle,
) {
    let is_playing = {
        let s = state.lock().unwrap();
        s.is_playing
    };

    {
        let mut engine = engine_state.0.lock().unwrap();
        if is_playing {
            engine.stop();
            {
                let mut s = state.lock().unwrap();
                s.is_playing = false;
                s.count_in = crate::state::CountIn::default();
            }
            // D2 — keep tempo context in sync so the onset detector gates
            // analysis against the live playing state.
            tempo_ctx.set_playing(false);
        } else {
            // Record the request *before* starting, and never after. `start`
            // no longer waits for the output device, so the audio thread can
            // report a failure at any moment once it returns — and when it
            // does it writes `is_playing = false` and clears this same tempo
            // context itself. Writing here afterwards would overwrite that
            // correction with a stale `true`, which is precisely the "Stop
            // over silence" this whole change exists to kill.
            raise_transport(&mut state.lock().unwrap(), &heard, &engine.take_handoff());
            tempo_ctx.set_playing(true);
            if let Err(e) = engine.start(state.inner().clone(), app_handle.clone()) {
                eprintln!("[yames] play failed: {e}");
            }
        }
    }

    // Reads whatever is true now — which may already be the audio thread's
    // correction rather than the optimistic value written above.
    emit_state_changed(&state, &app_handle);
}

#[tauri::command]
pub fn set_playing(
    playing: bool,
    state: State<SharedState>,
    engine_state: State<EngineState>,
    tempo_ctx: State<SharedTempoContext>,
    heard: State<HeardTakeState>,
    app_handle: AppHandle,
) {
    {
        let mut engine = engine_state.0.lock().unwrap();
        if playing && !engine.is_running() {
            // Written before the start, never after — see `toggle_playback`.
            raise_transport(&mut state.lock().unwrap(), &heard, &engine.take_handoff());
            // D2 — mirror into tempo context so the onset detector gates on
            // the live playing state.
            tempo_ctx.set_playing(true);
            if let Err(e) = engine.start(state.inner().clone(), app_handle.clone()) {
                eprintln!("[yames] play failed: {e}");
            }
        } else if !playing && engine.is_running() {
            engine.stop();
            {
                let mut s = state.lock().unwrap();
                s.is_playing = false;
                // A stop spends the count-in, whichever door it came through.
                // `toggle_playback` and `stop_speed_ramp` already did this;
                // this path (a tab change, a sound preview, the setlist
                // runner) did not, so a jam stopped during its count-in kept
                // the unspent beats armed, and the next Play counted them out
                // even after the player had set the count-in to none.
                s.count_in = crate::state::CountIn::default();
            }
            tempo_ctx.set_playing(false);
        } else {
            // No transition to make. `is_playing` was left untouched here,
            // so a stop that arrived with the engine already stopped left
            // the flag stuck true and the next press of Play was spent
            // toggling it back off. Write the engine's real state instead.
            let running = engine.is_running();
            let mut s = state.lock().unwrap();
            s.is_playing = running;
            // Same rule: a stop that finds nothing running still disarms.
            if !playing {
                s.count_in = crate::state::CountIn::default();
            }
            drop(s);
            // A Play that finds the timed exercise held leaves the hold where
            // it is (only Resume or Stop end it), and so leaves the onset
            // detector off with it, as `set_timed_transport_paused` set it.
            tempo_ctx.set_playing(running && !engine.is_timed_transport_held());
        }
    }

    emit_state_changed(&state, &app_handle);
}

/// Hold the timed exercise's audio clock. The transport still belongs to the
/// current exercise; a real Stop will release it and reset the next start.
///
/// Refused, with `engine::HOLD_REFUSED`, while a graded schedule is loaded or
/// a take is recording (fw-pause review, F3). The session only holds its
/// ungraded timed steps, and `useSessionRun`'s queue logs a refusal and goes on.
#[tauri::command]
pub fn set_timed_transport_paused(
    paused: bool,
    engine_state: State<EngineState>,
    tempo_ctx: State<SharedTempoContext>,
    timing_analyzer: State<SharedTimingAnalyzer>,
) -> Result<(), String> {
    // Read before the engine is locked, so the two locks are never held together.
    let graded = paused
        && timing_analyzer
            .lock()
            .map(|ta| ta.has_score_schedule())
            .unwrap_or(false);
    let engine = engine_state.0.lock().unwrap();
    engine.set_timed_transport_paused(paused, graded)?;
    tempo_ctx.set_playing(!paused && engine.is_running());
    Ok(())
}

#[tauri::command]
pub fn set_widget_mode(mode: String, state: State<SharedState>, app_handle: AppHandle) {
    {
        let mut s = state.lock().unwrap();
        s.mode = mode;
    }
    emit_state_changed(&state, &app_handle);
    persist_state(&state, &app_handle);
}

#[cfg(desktop)]
#[tauri::command]
pub fn set_always_on_top(enabled: bool, state: State<SharedState>, app_handle: AppHandle) {
    {
        let mut s = state.lock().unwrap();
        s.always_on_top = enabled;
    }
    if let Some(main_win) = app_handle.get_webview_window("main") {
        let _ = main_win.set_always_on_top(enabled);
    }
    emit_state_changed(&state, &app_handle);
    persist_state(&state, &app_handle);
}

#[cfg(desktop)]
#[tauri::command]
pub fn set_widget_always_on_top(enabled: bool, state: State<SharedState>, app_handle: AppHandle) {
    {
        let mut s = state.lock().unwrap();
        s.widget_always_on_top = enabled;
    }
    if let Some(float_win) = app_handle.get_webview_window("floating") {
        let _ = float_win.set_always_on_top(enabled);
    }
    emit_state_changed(&state, &app_handle);
    persist_state(&state, &app_handle);
}

#[cfg(desktop)]
#[tauri::command]
pub fn show_main(app_handle: AppHandle, state: State<SharedState>) {
    if let Some(float_win) = app_handle.get_webview_window("floating") {
        let _ = float_win.hide();
    }
    if let Some(main_win) = app_handle.get_webview_window("main") {
        let aot = state.lock().unwrap().always_on_top;
        let _ = main_win.set_always_on_top(aot);
        let _ = main_win.show();
        let _ = main_win.set_focus();
    }
    use tauri_plugin_store::StoreExt;
    if let Ok(store) = app_handle.store("settings.json") {
        store.set("lastWindow", serde_json::json!("main"));
    }
}

#[cfg(desktop)]
#[tauri::command]
pub fn show_floating(app_handle: AppHandle) {
    if let Some(main_win) = app_handle.get_webview_window("main") {
        let _ = main_win.hide();
    }
    if let Some(float_win) = app_handle.get_webview_window("floating") {
        let _ = float_win.show();
    }
    use tauri_plugin_store::StoreExt;
    if let Ok(store) = app_handle.store("settings.json") {
        store.set("lastWindow", serde_json::json!("floating"));
    }
}

#[tauri::command]
pub fn set_theme(theme: String, state: State<SharedState>, app_handle: AppHandle) {
    {
        let mut s = state.lock().unwrap();
        s.theme = theme;
    }
    emit_state_changed(&state, &app_handle);
    persist_state(&state, &app_handle);
}

/// Update the selected instrument. Accepts the kebab-case ids used by the
/// React dropdown (`"drums"`, `"electric-guitar"`, …); unknown ids fall
/// back to `Instrument::Other` for forward compatibility.
///
/// The new instrument's `InstrumentProfile` becomes effective for the
/// *next* DSP segment — current detection-loop state is not rewound mid-
/// segment (per the plan's "multi-instrument users" rule).
#[tauri::command]
pub fn set_instrument(instrument: String, state: State<SharedState>, app_handle: AppHandle) {
    {
        let mut s = state.lock().unwrap();
        s.instrument = Instrument::from_id(&instrument);
    }
    emit_state_changed(&state, &app_handle);
    persist_state(&state, &app_handle);
}

#[tauri::command]
pub fn set_volume(
    volume: f32,
    state: State<SharedState>,
    dim_state: State<SharedTtsDim>,
    app_handle: AppHandle,
) {
    let clamped = volume.clamp(0.0, 1.0);
    {
        // Hold `dim` first to match the lock order used in `tts_speak`
        // (dim → state). If a TTS dim is currently active, `dim_user_set`
        // updates the captured "original" so the eventual `dim_exit`
        // restores the user's NEW intent instead of the stale pre-TTS
        // value — otherwise dragging the slider mid-speech got stomped
        // when the speech ended.
        let mut dim = dim_state.lock().unwrap();
        let mut s = state.lock().unwrap();
        crate::tts::dim_user_set(&mut dim, clamped);
        s.volume = clamped;
        s.volume_real = clamped; // always track real intent — dim must not touch this
    }
    emit_state_changed(&state, &app_handle);
    persist_state(&state, &app_handle);
}

#[tauri::command]
pub fn save_window_position(label: String, x: i32, y: i32, app_handle: AppHandle) {
    use tauri_plugin_store::StoreExt;
    let store = app_handle.store("settings.json").unwrap();
    let key = format!("window_position_{}", label);
    store.set(key, serde_json::json!({ "x": x, "y": y }));
}

/// The kits the app offers, and the ONLY list this command will accept.
///
/// It must match `SoundKit` in `engine.rs` and `SOUND_TYPES` in
/// `src/constants/metronome.ts`. It did not, once: `snare` was added to the
/// enum, to the UI list and to all fifteen locales, and not here — so picking
/// Snare stored "click" and the metronome carried on playing the old kit,
/// with nothing anywhere reporting a problem. `sound_types_match_the_ui` in
/// the test module holds the two lists together now.
///
/// THE ORDER IS THE MENU'S ORDER and `sound_types_match_the_ui` compares the
/// two as sequences, not as sets — so this is not alphabetical and not the
/// order the kits were added. It is the order the owner asked the menu to
/// read in: the two ticks, then the two tones, then the three kits, with
/// the bell last.
pub const SOUND_TYPES: [&str; 8] = [
    "click", "sticks", "wood", "beep", "drum", "kit", "snare", "cowbell",
];

#[tauri::command]
pub fn set_sound_type(sound_type: String, state: State<SharedState>, app_handle: AppHandle) {
    // Anything unknown falls back to a kit that definitely exists rather than
    // leaving the metronome silent.
    let valid = if SOUND_TYPES.contains(&sound_type.as_str()) {
        sound_type
    } else {
        "click".to_string()
    };
    {
        let mut s = state.lock().unwrap();
        s.sound_type = valid;
    }
    emit_state_changed(&state, &app_handle);
    persist_state(&state, &app_handle);
}

/// Smallest / largest beat count a single group (and therefore a FREE-mode
/// bar) may hold. Mirrored by `MIN_FREE_BEATS` / `MAX_FREE_BEATS` in
/// `src/constants/metronome.ts`.
pub const MIN_GROUP_BEATS: u8 = 1;
pub const MAX_GROUP_BEATS: u8 = 16;
/// Largest number of accent groups in one bar.
pub const MAX_BEAT_GROUPS: usize = 6;
/// Largest bar (sum of all groups). Also the reason the engine's accent
/// bitmask fits in a `u32`.
pub const MAX_BAR_BEATS: u8 = 16;

/// Validation half of [`set_beat_groups`], split out so it can be unit-tested
/// without a Tauri `State` / `AppHandle`. Returns the bar total.
///
/// Returning the total (rather than `()`) is what lets the callers stop
/// summing for themselves: `groups.iter().sum::<u8>()` overflows on a
/// grouping this function would reject, and the store-restore path in
/// `lib.rs` used to run that sum on unvalidated input.
pub fn validate_beat_groups(groups: &[u8]) -> Result<u8, String> {
    if groups.is_empty() || groups.len() > MAX_BEAT_GROUPS {
        return Err(format!("groups: 1–{MAX_BEAT_GROUPS} required"));
    }
    for g in groups {
        if *g < MIN_GROUP_BEATS || *g > MAX_GROUP_BEATS {
            return Err(format!(
                "each group: {MIN_GROUP_BEATS}–{MAX_GROUP_BEATS} beats"
            ));
        }
    }
    // u32 accumulator — a u8 one wraps before the check can reject it.
    let total: u32 = groups.iter().map(|g| *g as u32).sum();
    if total > MAX_BAR_BEATS as u32 {
        return Err(format!("total beats must be ≤ {MAX_BAR_BEATS}"));
    }
    Ok(total as u8)
}

/// Resolve a persisted `(beatGroups, timeSignature, freeMode)` triple into a
/// consistent one, for the store-restore path in `lib.rs`.
///
/// `stored` is whatever deserialized out of `beatGroups` (`None` when the key
/// is absent or not a `Vec<u8>`). That path used to check only the length, so
/// a persisted `[200, 100]` was accepted and then overflowed
/// `iter().sum::<u8>()`, and `[]` left `beat_groups` and `time_signature`
/// disagreeing. Anything [`validate_beat_groups`] rejects now falls through to
/// the `timeSignature` migration, so the returned total is always
/// `sum(groups)` and the engine always gets a bar it can click.
///
/// `time_signature == 0` is the retired "Never accent" option. It maps to
/// FREE mode at four beats — the modern spelling of "no accents" — which is
/// why the third element of the result is the free-mode flag.
pub fn restore_beat_groups(
    stored: Option<Vec<u8>>,
    time_signature: u8,
    stored_free_mode: bool,
) -> (Vec<u8>, u8, bool) {
    if time_signature == 0 && stored.as_deref().map_or(true, |g| g.is_empty()) {
        return (vec![4], 4, true);
    }
    if let Some(groups) = stored {
        if let Ok(total) = validate_beat_groups(&groups) {
            // FREE mode implies exactly one group; a stored pair that
            // disagrees is repaired rather than trusted.
            if stored_free_mode && groups.len() > 1 {
                let (collapsed, collapsed_total) = collapse_to_free(&groups);
                return (collapsed, collapsed_total, true);
            }
            return (groups, total, stored_free_mode);
        }
    }
    let ts = match time_signature {
        1..=16 => time_signature,
        _ => 4,
    };
    (vec![ts], ts, stored_free_mode)
}

/// Set the bar's beat grouping.
///
/// `at_bar_line` is the setlist's, and nothing else's. A step switch is
/// posted ON a bar line, and the engine used to restack the grid at the next
/// tick instead — one beat late, which made the seam between two steps in
/// different meters a one-beat bar and cost the step arriving a bar of real
/// playing. Say `true` and the engine gives the meter to the bar that line
/// opened. Leave it out and a hand-made change does what it has always done:
/// the bar restarts under your fingers, which is what somebody dragging 4/4
/// to 3/4 on the meter screen is asking for.
#[tauri::command]
pub fn set_beat_groups(
    groups: Vec<u8>,
    at_bar_line: Option<bool>,
    state: State<SharedState>,
    app_handle: AppHandle,
) -> Result<(), String> {
    let total = validate_beat_groups(&groups)?;
    {
        let mut s = state.lock().unwrap();
        s.beat_groups = groups;
        s.beat_groups_at_bar_line = at_bar_line.unwrap_or(false);
        s.time_signature = total;
    }
    emit_state_changed(&state, &app_handle);
    persist_state(&state, &app_handle);
    Ok(())
}

/// FREE mode means "N equal beats, no grouping", so it implies exactly one
/// group holding every beat. Rust owns that invariant (N2 on PR #11): callers
/// only flip the flag, they don't have to remember a second `set_beat_groups`
/// round-trip. Returns `(beat_groups, time_signature)`.
///
/// Pure so it can be unit-tested without a Tauri `State` / `AppHandle`.
pub fn collapse_to_free(groups: &[u8]) -> (Vec<u8>, u8) {
    let total: u32 = groups.iter().map(|g| *g as u32).sum();
    let total = total.clamp(MIN_GROUP_BEATS as u32, MAX_GROUP_BEATS as u32) as u8;
    (vec![total], total)
}

#[tauri::command]
pub fn set_free_mode(
    enabled: bool,
    state: State<SharedState>,
    app_handle: AppHandle,
) -> Result<(), String> {
    {
        let mut s = state.lock().unwrap();
        s.free_mode = enabled;
        if enabled {
            let (groups, total) = collapse_to_free(&s.beat_groups);
            s.beat_groups = groups;
            // A collapse is this command's own meter change, not the one the
            // setlist posted a moment ago, so it does not inherit its bar
            // line. See `set_beat_groups`.
            s.beat_groups_at_bar_line = false;
            s.time_signature = total;
        }
    }
    emit_state_changed(&state, &app_handle);
    persist_state(&state, &app_handle);
    Ok(())
}

#[tauri::command]
pub fn configure_speed_ramp(
    start_bpm: u16,
    target_bpm: u16,
    increment: u16,
    decrement: u16,
    bars_per_step: u8,
    beats_per_bar: u8,
    mode: String,
    cyclic: bool,
    warmup_beats: u8,
    aggressiveness: Option<String>,
    // `Option` so a frontend that predates drill subdivisions -- or a setlist
    // step with no opinion about them -- leaves the setting alone rather than
    // silently resetting it to quarter notes.
    subdivision: Option<u8>,
    state: State<SharedState>,
    app_handle: AppHandle,
) {
    {
        let mut s = state.lock().unwrap();
        s.speed_ramp.start_bpm = start_bpm.clamp(20, 300);
        // Not floored at the start tempo. A target below it is a DESCENDING
        // drill -- "play it at 120 and work down to 80 until it is clean" --
        // and the floor made that plan impossible to type, not just unusual.
        // `advance_ramp` reads the travel direction off the two numbers.
        s.speed_ramp.target_bpm = target_bpm.clamp(20, 300);
        s.speed_ramp.increment = increment.clamp(1, 50);
        s.speed_ramp.decrement = decrement.clamp(1, 50);
        s.speed_ramp.bars_per_step = bars_per_step.clamp(1, 32);
        s.speed_ramp.beats_per_bar = beats_per_bar.clamp(1, 12);
        if let Some(sub) = subdivision {
            // The same five the metronome offers, and the same clamp: 1, 2,
            // 3, 4 or 6 ticks a beat.
            s.speed_ramp.subdivision = sub.clamp(1, 6);
        }
        s.speed_ramp.mode = match mode.as_str() {
            "linear" | "zigzag" | "adaptive" => mode,
            _ => "linear".to_string(),
        };
        s.speed_ramp.cyclic = cyclic;
        s.speed_ramp.warmup_beats = warmup_beats.clamp(0, 8);
        s.speed_ramp.aggressiveness = match aggressiveness.as_deref() {
            Some("conservative") => "conservative".to_string(),
            Some("aggressive") => "aggressive".to_string(),
            _ => "moderate".to_string(),
        };
    }
    emit_state_changed(&state, &app_handle);
    persist_state(&state, &app_handle);
}

#[tauri::command]
pub fn start_speed_ramp(
    state: State<SharedState>,
    engine_state: State<EngineState>,
    tempo_ctx: State<SharedTempoContext>,
    heard: State<HeardTakeState>,
    app_handle: AppHandle,
) {
    let handoff = engine_state.0.lock().unwrap().take_handoff();
    {
        let mut s = state.lock().unwrap();
        s.speed_ramp.active = true;
        s.speed_ramp.current_step = 0;
        s.speed_ramp.current_bpm = s.speed_ramp.start_bpm;
        // Toward the target, whichever way that is.
        s.speed_ramp.direction = if s.speed_ramp.target_bpm < s.speed_ramp.start_bpm {
            "down".to_string()
        } else {
            "up".to_string()
        };
        s.speed_ramp.bars_in_step = 0;
        s.speed_ramp.completed = false;
        s.speed_ramp.warmup_count = 0;
        // The drill's setting seeds the engine's count-in. `warmup_beats` is
        // still what the user toggles; `count_in` is what actually counts, and
        // it belongs to the engine so a setlist can use it too (U9.5).
        s.count_in = crate::state::CountIn {
            beats: s.speed_ramp.warmup_beats,
            done: 0,
        };
        raise_transport(&mut s, &heard, &handoff);
        // Don't touch s.bpm — ramp uses its own current_bpm
    }
    // D2 — gate onset analysis on the running state. Both this and
    // `is_playing` above are written before the start, never after: a device
    // that will not open is reported by the audio thread, which clears
    // `is_playing`, `speed_ramp.active` and this gate itself.
    tempo_ctx.set_playing(true);
    {
        let mut engine = engine_state.0.lock().unwrap();
        if let Err(e) = engine.start(state.inner().clone(), app_handle.clone()) {
            eprintln!("[yames] drill start failed: {e}");
        }
    }
    emit_state_changed(&state, &app_handle);
}

#[tauri::command]
pub fn start_speed_ramp_from(
    step: u16,
    bpm: u16,
    bar: u8,
    state: State<SharedState>,
    engine_state: State<EngineState>,
    tempo_ctx: State<SharedTempoContext>,
    heard: State<HeardTakeState>,
    app_handle: AppHandle,
) {
    let handoff = engine_state.0.lock().unwrap().take_handoff();
    {
        let mut s = state.lock().unwrap();
        s.speed_ramp.active = true;
        s.speed_ramp.current_step = step;
        s.speed_ramp.current_bpm = bpm.clamp(20, 300);
        // Same rule as `advance_ramp`: keep going toward the target unless
        // this step is already at it, in which case head back.
        let descending = s.speed_ramp.target_bpm < s.speed_ramp.start_bpm;
        let at_target = if descending {
            bpm <= s.speed_ramp.target_bpm
        } else {
            bpm >= s.speed_ramp.target_bpm
        };
        let out = if descending { "down" } else { "up" };
        let back = if descending { "up" } else { "down" };
        s.speed_ramp.direction = if at_target { back } else { out }.to_string();
        s.speed_ramp.bars_in_step = bar;
        s.speed_ramp.completed = false;
        s.speed_ramp.warmup_count = 0;
        // The drill's setting seeds the engine's count-in. `warmup_beats` is
        // still what the user toggles; `count_in` is what actually counts, and
        // it belongs to the engine so a setlist can use it too (U9.5).
        s.count_in = crate::state::CountIn {
            beats: s.speed_ramp.warmup_beats,
            done: 0,
        };
        raise_transport(&mut s, &heard, &handoff);
        // Don't touch s.bpm — ramp uses its own current_bpm
    }
    // D2 — gate onset analysis on the running state. Written before the
    // start, never after — see `start_speed_ramp`.
    tempo_ctx.set_playing(true);
    {
        let mut engine = engine_state.0.lock().unwrap();
        if let Err(e) = engine.start(state.inner().clone(), app_handle.clone()) {
            eprintln!("[yames] drill start failed: {e}");
        }
    }
    emit_state_changed(&state, &app_handle);
}

/// Arm a count-in of `beats` beats before the next thing that starts.
///
/// The drill arms one from its own setting when a ramp starts; this is how
/// anything else asks for the same thing — a setlist between its steps
/// (U9.2). 0 disarms. Capped at 8, the same bound the drill's setting has.
///
/// It is armed, not played: the beats sound when the engine next reaches a
/// downbeat, and the last of them becomes beat 0 of what follows, which is
/// what makes a count-in a cue rather than a delay.
/// Which beats the click accents: "groups", "all" or "none".
///
/// "groups" is where each beat group opens, which is what a meter means and
/// the default. "all" accents every beat, for hearing a bar as flat pulses.
/// "none" makes every click identical — the same thing FREE mode does to the
/// meter, but without giving up the grouping.
///
/// An unknown value falls back to "groups" rather than erroring: this crosses
/// from the frontend as a string, and a bad one should sound ordinary.
#[tauri::command]
pub fn set_accent_mode(mode: String, state: State<SharedState>, app_handle: AppHandle) {
    let valid = match mode.as_str() {
        "all" | "none" => mode,
        _ => "groups".to_string(),
    };
    {
        let mut s = state.lock().unwrap();
        s.accent_mode = valid;
    }
    emit_state_changed(&state, &app_handle);
    persist_state(&state, &app_handle);
}

#[tauri::command]
pub fn arm_count_in(beats: u8, state: State<SharedState>, app_handle: AppHandle) {
    {
        let mut s = state.lock().unwrap();
        s.count_in = crate::state::CountIn {
            beats: beats.min(8),
            done: 0,
        };
    }
    emit_state_changed(&state, &app_handle);
}

#[tauri::command]
pub fn stop_speed_ramp(
    state: State<SharedState>,
    engine_state: State<EngineState>,
    tempo_ctx: State<SharedTempoContext>,
    app_handle: AppHandle,
) {
    {
        let mut s = state.lock().unwrap();
        s.speed_ramp.active = false;
        s.is_playing = false;
        // A count-in the ramp armed but never spent must not be waiting for
        // the next thing that presses play.
        s.count_in = crate::state::CountIn::default();
    }
    {
        let mut engine = engine_state.0.lock().unwrap();
        engine.stop();
    }
    // D2 — clear the playing gate so the onset detector stops analysis.
    tempo_ctx.set_playing(false);
    emit_state_changed(&state, &app_handle);
}

// T07 — `set_adaptive_decision` was removed here. The adaptive drill's
// direction is computed exclusively by `engine::adaptive_thresholds` /
// `adaptive_direction`; the coach model comments on the move but can no
// longer push a decision back into the engine.

#[tauri::command]
pub fn set_active_tab(tab: String, app_handle: AppHandle) {
    use tauri_plugin_store::StoreExt;
    if let Ok(store) = app_handle.store("settings.json") {
        store.set("activeTab", serde_json::json!(tab));
    }
}

#[tauri::command]
pub fn get_active_tab(app_handle: AppHandle) -> String {
    use tauri_plugin_store::StoreExt;
    if let Ok(store) = app_handle.store("settings.json") {
        if let Some(v) = store
            .get("activeTab")
            .and_then(|v| v.as_str().map(String::from))
        {
            return v;
        }
    }
    "beat".to_string()
}

#[tauri::command]
pub fn set_calibration_offset(offset: f64, app_handle: AppHandle) {
    use tauri_plugin_store::StoreExt;
    if let Ok(store) = app_handle.store("settings.json") {
        store.set("calibrationOffset", serde_json::json!(offset));
    }
}

#[tauri::command]
pub fn get_calibration_offset(app_handle: AppHandle) -> Option<f64> {
    use tauri_plugin_store::StoreExt;
    if let Ok(store) = app_handle.store("settings.json") {
        if let Some(v) = store.get("calibrationOffset").and_then(|v| v.as_f64()) {
            return Some(v);
        }
    }
    None
}

// ---------------------------------------------------------------------------
// Per-instrument calibration cache commands (DSP plan §"Per-instrument
// calibration cache"). The cache itself is owned by `SharedCalibrationCache`
// state; these commands surface read / clear / list operations to the UI so
// users can inspect what's been calibrated and force a recalibration when
// hardware changes mid-TTL.
// ---------------------------------------------------------------------------

/// Returns the cached calibration entry for the current `(instrument,
/// device)` pair (or `None`). Used by the Settings UI to render a
/// "Calibrated for this gear" hint.
#[tauri::command]
pub fn get_calibration_cache_entry(
    instrument_id: String,
    device_name: Option<String>,
    cal_cache: State<'_, crate::calibration_cache::SharedCalibrationCache>,
) -> Option<crate::calibration_cache::CalibrationEntry> {
    let key = device_name.unwrap_or_else(|| "default".to_string());
    cal_cache
        .lock()
        .unwrap()
        .lookup(&instrument_id, &key)
        .cloned()
}

/// Forget the cached calibration for one `(instrument, device)` pair
/// — wired to the "Recalibrate" button. The next evaluation session
/// for the pair re-converges from cold.
#[tauri::command]
pub fn clear_calibration_cache_entry(
    instrument_id: String,
    device_name: Option<String>,
    cal_cache: State<'_, crate::calibration_cache::SharedCalibrationCache>,
    app_handle: AppHandle,
) {
    let key = device_name.unwrap_or_else(|| "default".to_string());
    let mut cache = cal_cache.lock().unwrap();
    cache.clear(&instrument_id, &key);
    crate::calibration_cache::persist_to_store(&cache, &app_handle);
}

/// Snapshot every cached entry. Used by support tooling and Settings'
/// "show me what's cached" dev panel (not surfaced yet but cheap to
/// expose now so we don't need a future schema migration).
#[tauri::command]
pub fn list_calibration_cache(
    cal_cache: State<'_, crate::calibration_cache::SharedCalibrationCache>,
) -> Vec<crate::calibration_cache::CachedPair> {
    cal_cache.lock().unwrap().entries.clone()
}

/// Show a file the player just saved, in their own file manager.
///
/// W25, the owner's ask on "Save as a video": a player who has made a clip
/// wants to put it somewhere, and the first thing they need is to find it.
/// The path is one the app just WROTE — it came back from the save dialog —
/// so there is nothing to validate here beyond its existing; revealing a file
/// is a read-only act and the OS is what decides what the player may see.
///
/// Nothing is opened, played or uploaded: the folder is shown and the app is
/// finished with the file.
#[tauri::command]
pub fn reveal_in_folder(path: String) {
    let file = std::path::Path::new(&path);
    #[cfg(target_os = "macos")]
    {
        let _ = std::process::Command::new("open").args(["-R", &path]).spawn();
    }
    #[cfg(target_os = "windows")]
    {
        // `explorer /select,"<path>"` and NOT through `cmd /C start`: the
        // shell's `start` treats a comma as an argument separator and would
        // open the player's Documents folder instead of selecting the file.
        let _ = std::process::Command::new("explorer")
            .arg(format!("/select,{path}"))
            .spawn();
    }
    #[cfg(target_os = "linux")]
    {
        // No portable "select this file", so the folder is what is opened.
        // `xdg-open` on a file would launch a video player, which is not what
        // "show me where it went" means.
        let folder = file.parent().unwrap_or(file);
        let _ = std::process::Command::new("xdg-open").arg(folder).spawn();
    }
    let _ = file;
}

#[tauri::command]
pub fn open_url(url: String) {
    // Only web and mail links: this hands its argument to the system's
    // opener, which would just as happily run a local file.
    let lower = url.to_ascii_lowercase();
    if !(lower.starts_with("https://") || lower.starts_with("http://") || lower.starts_with("mailto:")) {
        return;
    }
    #[cfg(target_os = "macos")]
    {
        let _ = std::process::Command::new("open").arg(&url).spawn();
    }
    #[cfg(target_os = "windows")]
    {
        // Not `cmd /C start`: cmd parses the URL as a command line, so the
        // first `&` in a query string ended it (`?title=..&body=..` opened
        // the title and tried to run `body=..` as a command). The share links
        // and the prefilled feedback issue all have one. `FileProtocolHandler`
        // hands the URL to the default browser without a shell in between.
        let _ = std::process::Command::new("rundll32")
            .args(["url.dll,FileProtocolHandler", &url])
            .spawn();
    }
    #[cfg(target_os = "linux")]
    {
        let _ = std::process::Command::new("xdg-open").arg(&url).spawn();
    }
}

// ---------------------------------------------------------------------------
// MIDI Commands
// ---------------------------------------------------------------------------

#[tauri::command]
pub fn list_midi_devices(midi: State<SharedMidi>) -> Vec<MidiDeviceInfo> {
    let listener = midi.lock().unwrap();
    listener.list_devices()
}

#[tauri::command]
pub fn connect_midi_device(
    device_name: String,
    midi: State<SharedMidi>,
    app_handle: AppHandle,
) -> Result<(), String> {
    let listener = midi.lock().unwrap();
    listener.connect(&device_name, app_handle.clone())?;
    // Persist connected device
    use tauri_plugin_store::StoreExt;
    if let Ok(store) = app_handle.store("settings.json") {
        store.set("midiDevice", serde_json::json!(device_name));
    }
    Ok(())
}

#[tauri::command]
pub fn disconnect_midi_device(
    midi: State<SharedMidi>,
    app_handle: AppHandle,
) -> Result<(), String> {
    let listener = midi.lock().unwrap();
    listener.disconnect();
    use tauri_plugin_store::StoreExt;
    if let Ok(store) = app_handle.store("settings.json") {
        store.delete("midiDevice");
    }
    Ok(())
}

#[tauri::command]
pub fn set_midi_binding(
    action: String,
    channel: Option<u8>,
    msg_type: String,
    number: u8,
    midi: State<SharedMidi>,
    app_handle: AppHandle,
) -> Result<(), String> {
    let mt = match msg_type.as_str() {
        "cc" => MidiMsgType::ControlChange,
        "note" => MidiMsgType::NoteOn,
        "pc" => MidiMsgType::ProgramChange,
        _ => return Err("Invalid msg_type: must be 'cc', 'note', or 'pc'".to_string()),
    };
    let binding = MidiBinding {
        action,
        channel,
        msg_type: mt,
        number,
    };
    let listener = midi.lock().unwrap();
    listener.add_binding(binding);
    // Persist bindings
    persist_midi_bindings(&listener, &app_handle);
    Ok(())
}

#[tauri::command]
pub fn clear_midi_binding(
    action: String,
    midi: State<SharedMidi>,
    app_handle: AppHandle,
) -> Result<(), String> {
    let listener = midi.lock().unwrap();
    listener.remove_binding(&action);
    persist_midi_bindings(&listener, &app_handle);
    Ok(())
}

#[tauri::command]
pub fn get_midi_bindings(midi: State<SharedMidi>) -> Vec<MidiBinding> {
    let listener = midi.lock().unwrap();
    listener.get_bindings()
}

fn persist_midi_bindings(listener: &crate::midi::MidiListener, app_handle: &AppHandle) {
    use tauri_plugin_store::StoreExt;
    if let Ok(store) = app_handle.store("settings.json") {
        let bindings = listener.get_bindings();
        store.set("midiBindings", serde_json::json!(bindings));
    }
}

// ---------------------------------------------------------------------------
// Preset Commands
// ---------------------------------------------------------------------------

#[tauri::command]
pub fn list_presets(app_handle: AppHandle) -> Vec<serde_json::Value> {
    use tauri_plugin_store::StoreExt;
    if let Ok(store) = app_handle.store("settings.json") {
        if let Some(val) = store.get("presets") {
            if let Some(arr) = val.as_array() {
                return arr.clone();
            }
        }
    }
    Vec::new()
}

#[tauri::command]
pub fn save_preset(preset: serde_json::Value, app_handle: AppHandle) -> Result<(), String> {
    use tauri_plugin_store::StoreExt;
    let store = app_handle
        .store("settings.json")
        .map_err(|e| e.to_string())?;
    let id = preset
        .get("id")
        .and_then(|v| v.as_str())
        .ok_or("preset must have an id")?;
    let mut presets: Vec<serde_json::Value> = store
        .get("presets")
        .and_then(|v| v.as_array().cloned())
        .unwrap_or_default();

    // Update existing or append new
    if let Some(pos) = presets
        .iter()
        .position(|p| p.get("id").and_then(|v| v.as_str()) == Some(id))
    {
        presets[pos] = preset;
    } else {
        presets.push(preset);
    }

    store.set("presets", serde_json::json!(presets));
    Ok(())
}

#[tauri::command]
pub fn delete_preset(id: String, app_handle: AppHandle) -> Result<(), String> {
    use tauri_plugin_store::StoreExt;
    let store = app_handle
        .store("settings.json")
        .map_err(|e| e.to_string())?;
    let mut presets: Vec<serde_json::Value> = store
        .get("presets")
        .and_then(|v| v.as_array().cloned())
        .unwrap_or_default();

    presets.retain(|p| p.get("id").and_then(|v| v.as_str()) != Some(&id));
    store.set("presets", serde_json::json!(presets));
    Ok(())
}

#[tauri::command]
pub fn reorder_presets(ids: Vec<String>, app_handle: AppHandle) -> Result<(), String> {
    use tauri_plugin_store::StoreExt;
    let store = app_handle
        .store("settings.json")
        .map_err(|e| e.to_string())?;
    let presets: Vec<serde_json::Value> = store
        .get("presets")
        .and_then(|v| v.as_array().cloned())
        .unwrap_or_default();

    let mut reordered: Vec<serde_json::Value> = Vec::with_capacity(ids.len());
    for id in &ids {
        if let Some(p) = presets
            .iter()
            .find(|p| p.get("id").and_then(|v| v.as_str()) == Some(id))
        {
            reordered.push(p.clone());
        }
    }
    store.set("presets", serde_json::json!(reordered));
    Ok(())
}

// ---------------------------------------------------------------------------
// Audio Input / Evaluation Commands
// ---------------------------------------------------------------------------

/// The phone's activity went off the screen (`hidden`) or came back. On
/// Android the engine parks its output stream while the app is away and
/// nothing needs it, and starts it again on return or when something does;
/// see `output_park`. A no-op everywhere else.
#[tauri::command]
pub fn set_app_in_background(hidden: bool, engine_state: State<EngineState>) {
    #[cfg(target_os = "android")]
    {
        crate::output_park::set_app_in_background(hidden);
        if !hidden {
            // Back on screen: resume now, and recover a stream that died
            // while away. `try_lock`: this runs on the main thread, and an
            // engine held by a reopen is already recovering; the wake above
            // has reached the event loop either way.
            if let Ok(engine) = engine_state.0.try_lock() {
                engine.wake_output();
            }
        }
    }
    #[cfg(not(target_os = "android"))]
    let _ = (hidden, engine_state);
}

/// Send both device lists again, as the desktop's device poll does when
/// something is plugged in (`audio-devices-changed`,
/// `audio-input-devices-changed`). A phone has no poll: its Kotlin side's
/// `AudioDeviceCallback` asks for this when a USB interface, a jack adapter
/// or headphones come or go (M7). Harmless anywhere else.
#[tauri::command]
pub async fn refresh_audio_devices(app_handle: AppHandle) {
    let lists = tauri::async_runtime::spawn_blocking(|| {
        (
            crate::engine::list_output_devices(),
            crate::audio_input::AudioInput::list_devices(),
        )
    })
    .await;
    if let Ok((outputs, inputs)) = lists {
        let _ = app_handle.emit("audio-devices-changed", &outputs);
        let _ = app_handle.emit("audio-input-devices-changed", &inputs);
    }
}

#[tauri::command]
pub async fn list_audio_input_devices() -> Vec<AudioDevice> {
    let _slow = SlowInputCall::new("list_audio_input_devices");
    tauri::async_runtime::spawn_blocking(|| crate::audio_input::AudioInput::list_devices())
        .await
        .unwrap_or_default()
}

/// Starts and stops of the evaluation input, one whole command at a time.
///
/// Both are async commands, so two sent close together run on two runtime
/// threads at once. Each takes its locks one after another, not together, so
/// a stop running beside a start could find the analyzer the start had just
/// begun, take it for the old one, and stop the detector and the input under
/// it: a Session that says it is listening and hears nothing (2026-11-16,
/// B1). The JS side now awaits each before sending the next
/// (`useEvaluation`'s `serial`); this keeps the two from interleaving even if
/// something does not. Taken first, before any other lock, and never inside one.
///
/// A `tokio` mutex, awaited: the Settings tester calls the commands directly,
/// and a start can take seconds (Android's open waits up to 5 s), so a
/// blocking lock here would hold a runtime worker that every other async
/// command shares. The synchronous take commands, which must stay synchronous
/// (see `start_take`), wait for it with [`evaluation_turn_blocking`].
static EVALUATION_TURN: tokio::sync::Mutex<()> = tokio::sync::Mutex::const_new(());

/// Says in the log when the input was started or stopped, and when listing
/// the devices took long, with how long each waited for its turn: a Session
/// that cannot hear after Exit shows here, and the log is all a tester's
/// report has.
struct SlowInputCall {
    what: &'static str,
    started: std::time::Instant,
    turn_ms: u128,
}

impl SlowInputCall {
    fn new(what: &'static str) -> Self {
        Self { what, started: std::time::Instant::now(), turn_ms: 0 }
    }
    fn got_turn(&mut self) {
        self.turn_ms = self.started.elapsed().as_millis();
    }
}

impl Drop for SlowInputCall {
    fn drop(&mut self) {
        let ms = self.started.elapsed().as_millis();
        // Starts and stops are a handful a Session: each is logged, so a
        // tester's log says when the input went on and off.
        if ms >= 500 || self.what != "list_audio_input_devices" {
            eprintln!("[yames] {} took {ms} ms ({} ms of it waiting its turn)", self.what, self.turn_ms);
        }
    }
}

/// [`EVALUATION_TURN`] from a synchronous command, on the window's thread.
/// `blocking_lock` would panic if that thread were ever inside the runtime, so
/// it polls instead: the wait is as long as an input start or stop already in
/// progress, which is the wait the take's own device open costs anyway.
fn evaluation_turn_blocking() -> tokio::sync::MutexGuard<'static, ()> {
    loop {
        if let Ok(turn) = EVALUATION_TURN.try_lock() {
            return turn;
        }
        std::thread::sleep(std::time::Duration::from_millis(2));
    }
}

/// Whether a take that is stopping should close the input: only one it opened
/// itself, and not if a Session (the evaluation) has started listening on it
/// since. That one is the Session's now, and closing it left the Session deaf.
fn take_closes_input(take_opened_it: bool, evaluation_listening: bool) -> bool {
    take_opened_it && !evaluation_listening
}

#[tauri::command]
pub async fn start_evaluation(
    device_name: Option<String>,
    input_channel: Option<usize>,
    coach_mode: Option<String>,
    audio_input: State<'_, SharedAudioInput>,
    onset_detector: State<'_, SharedOnsetDetector>,
    timing_analyzer: State<'_, SharedTimingAnalyzer>,
    session_acc: State<'_, SharedSessionAccumulator>,
    engine_state: State<'_, EngineState>,
    midi: State<'_, SharedMidi>,
    state: State<'_, SharedState>,
    tempo_ctx: State<'_, SharedTempoContext>,
    cal_cache: State<'_, crate::calibration_cache::SharedCalibrationCache>,
    harmony: State<'_, crate::harmony::worker::SharedHarmony>,
    app_handle: AppHandle,
) -> Result<(), String> {
    let mut slow = SlowInputCall::new("start_evaluation");
    let _turn = EVALUATION_TURN.lock().await;
    slow.got_turn();
    // `ai.start` below puts a new ring in the old one's place, at the new
    // device's rate. The free-play worker was started on the old one: it
    // ends here, as in `stop_evaluation`, and the page asks again.
    if crate::harmony::worker::end(&harmony) {
        let _ = app_handle.emit("harmony-reading", None::<crate::harmony::worker::Live>);
    }
    let coach_mode = match coach_mode.as_deref().unwrap_or("default") {
        "pro" => CoachMode::Pro,
        _ => CoachMode::Default,
    };
    // Stop any existing evaluation first (idempotent — prevents deadlock if called twice)
    {
        let listener = midi.lock().unwrap();
        listener.clear_onset_callback();
    }
    onset_detector.lock().unwrap().stop();
    timing_analyzer.lock().unwrap().stop();

    let mut ai = audio_input.lock().unwrap();
    ai.start(
        device_name.as_deref(),
        input_channel.unwrap_or(0),
        app_handle.clone(),
    )?;

    // Snapshot subdivision from SharedState before locking the accumulator
    // (separate lock scopes to avoid any potential deadlock ordering issues).
    let current_subdivision = {
        let s = state.lock().unwrap();
        s.subdivision
    };

    // Clear previous session data + stamp the session start so the D1
    // diagnostic log (saved at stop) has a stable epoch.
    {
        let mut acc = session_acc.lock().unwrap();
        acc.clear();
        acc.coach_mode = coach_mode;
        acc.set_subdivision(current_subdivision);
        let (secs, ms) = std::time::SystemTime::now()
            .duration_since(std::time::UNIX_EPOCH)
            .map(|d| (d.as_secs(), d.as_millis() as u64))
            .unwrap_or((0, 0));
        acc.mark_session_start(secs, ms);
    }

    // Get adaptive score handle from engine for real-time accuracy updates
    let adaptive_score = {
        let engine = engine_state.0.lock().unwrap();
        engine.adaptive_score()
    };

    // Start timing analyzer — emits beat-feedback events and accumulates session data
    let app_for_timing = app_handle.clone();
    let session_for_timing = session_acc.inner().clone();
    // Rolling window for adaptive score: track last N classifications
    let recent_hits = std::sync::Arc::new(std::sync::Mutex::new(Vec::<bool>::with_capacity(32)));
    let recent_hits_for_timing = recent_hits.clone();
    let adaptive_score_for_timing = adaptive_score;
    // D4 — snapshot profile + instrument id for the timing analyzer so
    // its activity state machine uses the right pause tolerance and the
    // Signal-B segment-end events know which instrument was practiced.
    // Mid-session instrument changes will be picked up on the next
    // start_evaluation (we never re-snapshot a live segment).
    let (ta_profile, ta_instrument) = {
        let s = state.lock().unwrap();
        (s.instrument.profile(), s.instrument.id().to_string())
    };
    // No preset tracking on the backend yet — the JS layer owns preset
    // identity. D4 leaves this None and lets the UI annotate the event.
    let ta_preset_id: Option<String> = None;

    // Per-instrument calibration cache (DSP plan §"Per-instrument
    // calibration cache"). Look up the cached `(instrument, device)`
    // offset before the analyzer starts so a familiar combo skips the
    // ~8-beat warmup convergence period. `device_key` is the resolved
    // input device name; we use "default" as a stable key for the OS
    // default device so users who never explicitly pick a device still
    // get a cache.
    let device_key = device_name
        .as_deref()
        .map(|s| s.to_string())
        .unwrap_or_else(|| "default".to_string());
    let initial_calibration_offset_ms = {
        let cache = cal_cache.lock().unwrap();
        cache
            .lookup(&ta_instrument, &device_key)
            .map(|e| e.offset_ms)
    };
    // Write-back path: when the analyzer's session reaches convergence
    // (buffer full of REAL on-device samples) it fires the callback
    // once. We persist to the in-memory cache and to the store. The
    // store write happens on the timing-analysis thread but it's a
    // best-effort no-op on failure — the user already has the in-memory
    // value, so a transient FS error doesn't break the session.
    let cache_shared_for_callback = cal_cache.inner().clone();
    let app_for_cal = app_handle.clone();
    let instrument_for_cal = ta_instrument.clone();
    let device_for_cal = device_key.clone();

    let app_for_segment = app_handle.clone();
    let session_for_segment = session_acc.inner().clone();
    let mut ta = timing_analyzer.lock().unwrap();
    // Roadmap 1.3 — the analyzer publishes the divisor it locks into
    // the same tempo context the onset detector reads, so the
    // refractory follows the player instead of the click. Without this
    // handle a quarter click at 100 BPM swallows every played 16th
    // before the analyzer ever sees one.
    ta.set_tempo_context(tempo_ctx.inner().clone());
    ta.start(
        ta_profile,
        ta_instrument,
        ta_preset_id,
        initial_calibration_offset_ms,
        coach_mode,
        move |feedback| {
            let _ = app_for_timing.emit("beat-feedback", &feedback);
            // Accumulate for session report
            if let Ok(mut acc) = session_for_timing.lock() {
                acc.push(feedback.clone());
            }
            // Update adaptive score (rolling window of last 16 beats)
            if feedback.classification != "skipped" {
                if let Ok(mut hits) = recent_hits_for_timing.lock() {
                    hits.push(feedback.classification != "miss");
                    if hits.len() > 16 {
                        hits.remove(0);
                    }
                    let total = hits.len() as u32;
                    let hit_count = hits.iter().filter(|&&h| h).count() as u32;
                    let score = if total > 0 {
                        (hit_count * 100) / total
                    } else {
                        0
                    };
                    adaptive_score_for_timing.store(score, std::sync::atomic::Ordering::Relaxed);
                }
            }
        },
        move |segment_end, emit_ui| {
            // D4 Signal B — forward to JS so the coach can decide whether
            // to surface a mini-report. The JS side filters by C4's
            // smart-timing gatekeeper.
            //
            // `emit_ui` is false for SettingsChange closes: the coach
            // narrates that boundary itself (Signal A), so the segment is
            // accumulated below but never raises a mini-report.
            if emit_ui {
                let _ = app_for_segment.emit("practice-segment-ended", &segment_end);
            }
            // Also persist into the accumulator so the D1 diagnostic log
            // (written at stop_evaluation) includes the segments timeline.
            if let Ok(mut acc) = session_for_segment.lock() {
                // Field by field: the event's free-play findings are not
                // stored (`PracticeSegment::from_segment_end`).
                acc.push_segment(crate::session_log::PracticeSegment::from_segment_end(&segment_end));
            }
        },
        move |converged_offset_ms| {
            // Per-instrument calibration cache write-back. Fires once
            // per session, after the buffer fully refills with real
            // device samples (confidence == 1.0). Persist with the
            // explicit 1.0 confidence — the cache only persists at the
            // PERSIST_CONFIDENCE_THRESHOLD or above, which 1.0 clears.
            if let Ok(mut cache) = cache_shared_for_callback.lock() {
                cache.insert(
                    instrument_for_cal.clone(),
                    device_for_cal.clone(),
                    converged_offset_ms,
                    1.0,
                );
                crate::calibration_cache::persist_to_store(&cache, &app_for_cal);
            }
        },
        {
            // Path B — emit divisor-locked / divisor-changed events so
            // the coach UI can render the subtle "Tracking 16ths"
            // caption. The Rust side debounces; this just forwards.
            let app_for_grid = app_handle.clone();
            move |grid: crate::timing::InferredGridChanged| {
                let _ = app_for_grid.emit("inferred-grid-changed", &grid);
            }
        },
        {
            // `plans/SONGS.md` A7 — one provisional verdict per expected
            // onset, as its matching window closes, so the page can light
            // the note the player just picked instead of waiting for the
            // review. The analyzer's thread decides; this forwards.
            //
            // Nothing is emitted in free play: with no schedule loaded the
            // sweep that produces these does not run.
            let app_for_score = app_handle.clone();
            move |onset: crate::score::LiveOnset| {
                let _ = app_for_score.emit("score-onset", &onset);
            }
        },
    );

    // Start onset detection, forwarding onsets to both Tauri events AND timing analyzer
    let ai_shared = audio_input.inner().clone();
    let app_for_onset = app_handle.clone();
    let ta_shared = timing_analyzer.inner().clone();
    // Snapshot the current instrument's profile so onset detection uses
    // instrument-aware refractory + spectral weighting (D0). Mid-session
    // instrument switches take effect on the next evaluation start; the
    // current segment completes with the original profile per the plan.
    let profile = state.lock().unwrap().instrument.profile();
    // D2 — refresh the tempo context with the live grid before kicking
    // off the detector so the very first hop uses the right refractory
    // window (avoids the "first onset gets a stale 500ms guard" hole).
    {
        let s = state.lock().unwrap();
        tempo_ctx.set_bpm(s.bpm);
        tempo_ctx.set_subdivision(s.subdivision);
    }
    let tempo_for_onset = tempo_ctx.inner().clone();
    let mut od = onset_detector.lock().unwrap();
    // A Session Take's audio, for the pitch pass after it (`take_audio`).
    // `ta` is still held from above: locking the analyzer again here would
    // deadlock.
    od.set_take_tap(ta.take_audio_tap());
    od.set_demo_gate(ta.demo_gate());
    // Listen first (card #28): while the app plays a demo of the Exercise, a
    // microphone hearing it is not the player. Read without the analyzer's
    // lock, so the page's onset dots stay quiet too.
    let demo_gate = ta.demo_gate();
    od.start(ai_shared, profile, tempo_for_onset, move |onset| {
        crate::timing::forward_heard_onset(
            &demo_gate,
            onset,
            |onset| {
                let _ = app_for_onset.emit("onset-detected", onset);
            },
            // Feed into timing analyzer for beat matching
            |onset| {
                if let Ok(ta) = ta_shared.lock() {
                    ta.log_heard_onset(onset);
                }
            },
        );
    });

    // Set MIDI onset callback — forward NoteOn events as onsets for timing
    let ta_for_midi = timing_analyzer.inner().clone();
    let app_for_midi = app_handle.clone();
    {
        let listener = midi.lock().unwrap();
        listener.set_onset_callback(move |velocity| {
            let onset = crate::onset::Onset {
                rhythm_ts_ns: None,
                ts_ns: crate::clock::now_ns(),
                amplitude: velocity as f32 / 127.0,
                centroid: 0.0, // no spectral info from MIDI
                // MIDI is deterministic — full confidence. (No noise floor
                // or spectral flux to estimate against.)
                confidence: 1.0,
            };
            let _ = app_for_midi.emit("onset-detected", &onset);
            if let Ok(ta) = ta_for_midi.lock() {
                ta.log_midi_onset(onset);
            }
        });
    }

    Ok(())
}

#[tauri::command]
pub async fn stop_evaluation(
    audio_input: State<'_, SharedAudioInput>,
    onset_detector: State<'_, SharedOnsetDetector>,
    timing_analyzer: State<'_, SharedTimingAnalyzer>,
    midi: State<'_, SharedMidi>,
    session_acc: State<'_, SharedSessionAccumulator>,
    state: State<'_, SharedState>,
    harmony: State<'_, crate::harmony::worker::SharedHarmony>,
    heard: State<'_, HeardTakeState>,
    engine_state: State<'_, EngineState>,
    app_handle: AppHandle,
) -> Result<(), String> {
    let mut slow = SlowInputCall::new("stop_evaluation");
    let _turn = EVALUATION_TURN.lock().await;
    slow.got_turn();
    // The input stops: the last heard Take's audio goes with it (c5b1), and
    // a hear-back's slice with it (c5b1b, L1). Before the guard below, so a
    // second stop empties it too; and again once the analyzer has joined.
    let take_handoff = engine_state.0.lock().unwrap_or_else(|e| e.into_inner()).take_handoff();
    heard_input_stops(&heard, &take_handoff);
    // The second one, on every exit from here (c5b1c, review L4): a `?` on a
    // poisoned lock or a panic in `ta.stop()` no longer skips it.
    let heard_again = HeardInputStopsAgain { heard: &heard, handoff: &take_handoff };
    // The free-play worker reads this input: it ends with it (not waited
    // for), and the page is told, so a device change can start it again.
    // It says nothing once ended, so this `null` is the last word.
    if crate::harmony::worker::end(&harmony) {
        let _ = app_handle.emit("harmony-reading", None::<crate::harmony::worker::Live>);
    }
    // Idempotency guard — if the analyzer is already stopped (e.g. double-call
    // from a device change racing an explicit Stop), skip silently. The first
    // call already drained telemetry and persisted the log.
    {
        let ta = timing_analyzer
            .lock()
            .map_err(|e| format!("Lock failed: {e}"))?;
        if !ta.is_active() {
            return Ok(());
        }
    }
    // Clear MIDI onset callback first (no lock ordering issue)
    {
        let listener = midi.lock().map_err(|e| format!("Lock failed: {e}"))?;
        listener.clear_onset_callback();
    }
    // Stop in reverse-start order: onset_detector → timing_analyzer → audio_input
    // This matches start_evaluation's lock acquisition order to prevent deadlocks
    onset_detector
        .lock()
        .map_err(|e| format!("Lock failed: {e}"))?
        .stop();
    // Finalize the session WAV BEFORE stopping the timing analyzer.
    // audio_input.stop() is idempotent (capture_thread.take() / recorder.take()
    // are no-ops on a second call), so this is safe to call here even if the
    // timing_analyzer block below also tried to call it. Doing it early means
    // the WAV is always saved even when timing_analyzer.stop() fails (e.g. due
    // to a poisoned inner mutex from a timing-thread panic).
    //
    // Drain audio levels first — the comment "BEFORE stop()" still holds since
    // we call take_audio_levels() immediately before stop() in the same block.
    let (captured_audio_levels, input_ring_drops) = {
        let ai = audio_input
            .lock()
            .map_err(|e| format!("Lock failed: {e}"))?;
        (ai.take_audio_levels(), ai.ring_drops())
    };
    audio_input
        .lock()
        .map_err(|e| format!("Lock failed: {e}"))?
        .stop();

    // Drain raw telemetry from the timing analyzer AFTER stop() so the
    // analyzer thread has fully joined and there's no concurrent push
    // racing the take. `TimingAnalyzer::drain_telemetry()` requires the
    // analyzer to be stopped for that race-free guarantee; `start()`
    // resets the buffer for the next session.
    let mut telemetry = {
        let mut ta = timing_analyzer
            .lock()
            .map_err(|e| format!("Lock failed: {e}"))?;
        ta.stop();
        ta.drain_telemetry()
    };
    // The analyzer has joined: no Take closes and no pitch pass starts from
    // here on. Forget again (c5b1b, review M1): a Take that closed while the
    // input was stopping read the epoch the first forget moved, and its pass
    // would keep the player's audio after the input is off.
    drop(heard_again);
    telemetry.audio_levels = captured_audio_levels;
    telemetry.input_ring_drops = input_ring_drops;

    // POSTMATCH_1: Post-session best-candidate matching. Run on the raw
    // telemetry before it's consumed by persist_session_log. Results are
    // stored in session_acc so get_final_session_report can use them via
    // report_final() without needing the (now-consumed) telemetry.
    //
    // g30 — over the beats up to the last segment's close only, which are
    // the beats the run's note counted (`beats_counted_at_end`): a run
    // whose note showed a score is then summarised and saved like it.
    // The segments are all pushed by now: the analyzer has joined, and its
    // own stop closes any segment still open.
    let segments_so_far = session_acc
        .lock()
        .map(|acc| acc.all_segments().to_vec())
        .unwrap_or_default();
    if let Some(end) = crate::session_log::match_at_session_end(
        &telemetry.detected_onsets,
        &telemetry.expected_beats,
        &telemetry.matches,
        &segments_so_far,
    ) {
        if let Ok(mut acc) = session_acc.lock() {
            acc.set_recomputed_feedbacks(end.feedbacks);
            acc.set_accent_counts(end.accent_hits, end.accent_beats);
        }
    }

    // D1 — persist a diagnostic session log. Best-effort: failures here
    // must never fail the stop path (the user already finished playing,
    // we just lose retroactive debugging data). The log layer auto-prunes
    // to MAX_SESSION_LOGS so disk growth is bounded.
    if let Err(e) = persist_session_log(&session_acc, &state, &app_handle, &audio_input, telemetry)
    {
        eprintln!("[D1] failed to persist session log: {e}");
    }
    Ok(())
}

/// Build + save a D1 diagnostic session log from the accumulator state.
/// Returns Ok(()) when the log was saved OR when there was nothing to save
/// (no feedbacks AND no telemetry → an idle stop). Surface errors only
/// for the "we wanted to save but the save itself failed" path.
fn persist_session_log(
    session_acc: &State<'_, SharedSessionAccumulator>,
    state: &State<'_, SharedState>,
    app_handle: &AppHandle,
    audio_input: &State<'_, SharedAudioInput>,
    telemetry: crate::session_log::SessionTelemetry,
) -> Result<(), String> {
    // Snapshot accumulator state under its own lock window, then drop
    // the guard before any IO so we don't hold it across `fs::write`.
    //
    // Read from the FULL-session buffers (`all_feedbacks`/`all_segments`)
    // — not the mini-report window — so the persisted JSON's `report`
    // and `segments` cover the whole session. The window is wiped each
    // time JS fires `clearSession()` between per-segment mini-reports,
    // which used to leave the persisted log with only the last segment's
    // beats (typical artifact: `totalBeats=1, hits=0, score=20`).
    //
    // We still tolerate an empty accumulator: if the user presses End
    // Session right after a segment auto-ends with no further play, the
    // window is empty but the full-session totals + telemetry still
    // describe the session. The `is_empty` fast-path below filters out
    // truly idle stops.
    let (feedbacks, segments, mut start_secs, mut start_ms) = {
        let acc = session_acc
            .lock()
            .map_err(|e| format!("session_acc lock failed: {e}"))?;
        (
            acc.all_feedbacks().to_vec(),
            acc.all_segments().to_vec(),
            acc.session_start_secs().unwrap_or(0),
            acc.session_start_ms().unwrap_or(0),
        )
    };

    let telemetry_has_content = !telemetry.expected_beats.is_empty()
        || !telemetry.detected_onsets.is_empty()
        || !telemetry.matches.is_empty();
    if feedbacks.is_empty() && !telemetry_has_content {
        return Ok(());
    }

    // Defensive fallback for missing `session_start_*` — after the
    // window/all split, `mark_session_start` is preserved across
    // mid-session clears so this should never fire on the normal path.
    // Kept as a safety net for edge cases (legacy callers, tests, or
    // future code paths that bypass `start_evaluation`): recover the
    // session epoch from the earliest telemetry timestamp so the JSON's
    // `timestamp` / `durationMs` reflect the real session window instead
    // of 1970.
    if start_ms == 0 {
        let earliest = telemetry
            .expected_beats
            .first()
            .map(|b| b.timestamp_ms)
            .or_else(|| telemetry.detected_onsets.first().map(|o| o.timestamp_ms));
        if let Some(ms) = earliest {
            start_ms = ms;
            start_secs = ms / 1000;
        }
    }

    let (bpm, time_signature, beat_groups, subdivision, instrument) = {
        let s = state
            .lock()
            .map_err(|e| format!("state lock failed: {e}"))?;
        (
            s.bpm,
            s.time_signature,
            s.beat_groups.clone(),
            s.subdivision,
            s.instrument.clone(),
        )
    };

    let end_ms = std::time::SystemTime::now()
        .duration_since(std::time::UNIX_EPOCH)
        .map(|d| d.as_millis() as u64)
        .unwrap_or(start_ms);
    let duration_ms = end_ms.saturating_sub(start_ms);

    let log = crate::session_log::build_log_from_session(
        bpm,
        time_signature,
        beat_groups,
        subdivision,
        start_secs,
        duration_ms,
        instrument,
        &feedbacks,
        segments,
        telemetry,
    );

    let dir = diagnostics_dir(app_handle)?;
    let json_path = crate::session_log::save_log(&dir, &log)?;

    // Dev-only: if session-audio recording was enabled, the AudioInput
    // has a `.wav.partial` waiting. Rename it to match the JSON stem so
    // the two files pair up obviously in `session_logs/`. Best-effort —
    // any failure logs but doesn't break the stop path.
    let partial_wav = audio_input
        .lock()
        .map_err(|e| format!("audio_input lock failed: {e}"))?
        .take_last_session_audio_path();
    if let Some(partial) = partial_wav {
        if let Some(target) = crate::session_audio::paired_wav_path(&json_path) {
            if let Err(e) = std::fs::rename(&partial, &target) {
                eprintln!(
                    "[session-audio] rename {} → {} failed: {e}",
                    partial.display(),
                    target.display()
                );
                // Leave the partial in place rather than deleting — the
                // raw bytes are still useful for manual debugging even if
                // the pairing didn't land.
            } else {
                eprintln!("[session-audio] paired WAV saved: {}", target.display());
            }
        }
    }
    Ok(())
}

#[tauri::command]
pub fn get_evaluation_state(audio_input: State<SharedAudioInput>) -> bool {
    let ai = audio_input.lock().unwrap_or_else(|e| e.into_inner());
    ai.is_active()
}

/// D4 — Signal A entry point. The JS layer calls this when the user
/// changes BPM, preset, time signature, or instrument. The timing
/// analyzer closes the open segment internally on its next poll
/// (`SegmentEndReason::SettingsChange`) so the next run of play scores
/// against fresh state. Per the plan, no `practice-segment-ended`
/// event fires — the coach speaks the boundary via the forced
/// `boundary_signal_a` gatekeeper event in the JS layer.
#[tauri::command]
pub fn notify_settings_change(timing_analyzer: State<SharedTimingAnalyzer>) -> Result<(), String> {
    let ta = timing_analyzer
        .lock()
        .map_err(|e| format!("Lock failed: {e}"))?;
    ta.notify_settings_change();
    Ok(())
}

/// Listen first (card #28): the Session is playing a demo of the Exercise
/// through the speakers (`on`, `length_ms` long with its count-in), or has
/// stopped (`!on`). While it plays, what the input HEARS is not the player:
/// heard onsets are dropped before the analyzer, so no segment, beat
/// feedback, coach tip or practice stat counts the demo, and the open
/// segment is closed first. Off, they count again once its last note has rung
/// out (`tail`, the default), or at once (`tail: false`, a demo stopped to
/// start something). The gate never lasts past the demo's length and tail,
/// nor past `timing::MAX_DEMO_NS`, and stopping the input lifts it. MIDI is
/// never gated.
///
/// Async, and the lock taken on a blocking thread, so the UI thread never
/// waits behind `stop_evaluation` joining the analysis thread.
#[tauri::command]
pub async fn set_listen_demo(
    on: bool,
    length_ms: Option<u64>,
    tail: Option<bool>,
    timing_analyzer: State<'_, SharedTimingAnalyzer>,
) -> Result<(), String> {
    let shared = timing_analyzer.inner().clone();
    tauri::async_runtime::spawn_blocking(move || {
        let ta = shared.lock().map_err(|e| format!("Lock failed: {e}"))?;
        if on {
            ta.start_demo(length_ms);
        } else {
            ta.end_demo(tail.unwrap_or(true));
        }
        Ok(())
    })
    .await
    .map_err(|e| format!("set_listen_demo join failed: {e}"))?
}

/// Force-close the open practice segment so that `get_session_report`
/// returns the IC/GA formula score instead of the legacy fallback.
/// Called by the JS falling-edge handler before fetching the mini-report.
/// Emits `practice-segment-ended` with `UserStopped` and calls
/// `push_segment()` via the `on_segment_end` callback.
/// Safe to call when no session is active (no-op).
#[tauri::command]
pub fn close_open_segment(timing_analyzer: State<SharedTimingAnalyzer>) -> Result<(), String> {
    let ta = timing_analyzer
        .lock()
        .map_err(|e| format!("Lock failed: {e}"))?;
    ta.close_open_segment();
    Ok(())
}

/// How a finished Take on a known schedule went. Call `close_open_segment`
/// first, then this: the analyzer answers on its next pass, so this waits a
/// moment for it. `None` means no schedule was loaded or its first beat never
/// came.
///
/// The same grade rides on `practice-segment-ended`. This exists for a Take
/// nothing was heard on, where no segment ever opened and that event does not
/// fire, and which still has to be able to say "I didn't catch enough".
#[tauri::command(async)]
pub fn get_take_grade(
    timing_analyzer: State<'_, SharedTimingAnalyzer>,
) -> Result<Option<crate::score::TakeGrade>, String> {
    let slot = timing_analyzer
        .lock()
        .map_err(|e| format!("Lock failed: {e}"))?
        .take_grade_slot();
    for _ in 0..20 {
        if let Some(grade) = slot.lock().map_err(|e| format!("Lock failed: {e}"))?.clone() {
            return Ok(Some(grade));
        }
        std::thread::sleep(std::time::Duration::from_millis(5));
    }
    Ok(None)
}

/// Roadmap 2.4 — tell the analyzer what the player is about to play.
///
/// From the next downbeat, matching runs against this score instead of
/// against the grid the inference guessed: an expected note that does
/// not arrive is a miss rather than a rest, and a note nobody asked for
/// is an extra. The per-note verdicts come back on the existing
/// `practice-segment-ended` event (`onsetResults` / `extraOnsets`) —
/// there is deliberately no second channel for them, so the review
/// never has to reconcile two sources for one pass.
///
/// Safe to call before or during a session. `schedule.onsets` must be
/// sorted by `beat`; the importer that builds it
/// (`src/songs/schedule.ts`) is where that is guaranteed.
///
/// `passBars` is an Exercise's `passBars`, exactly as `src/paths/format.ts`
/// writes them. With them, the Take's grade (`takeGrade.pass`) says whether it
/// passed and whether it counts toward the clean tempo; without them (every
/// Song), there is no `pass` and nothing else changes.
///
/// `notes` is the written pitch of each note (`{ id, midi }`, the `SongNote`
/// ids the schedule names). With them and a `noteIdentity` bar, the Take's
/// audio is kept and right notes are checked after it (`score::notes`); the
/// timing grade then says `notesPending`, and `get_take_grade_with_notes`
/// brings the grade with them in.
#[tauri::command]
pub fn load_score_schedule(
    schedule: crate::score::ScoreSchedule,
    song_clock: Option<crate::score::SongScoreClock>,
    pass_bars: Option<Vec<crate::score::PassBar>>,
    notes: Option<Vec<crate::pitch::ScoreNote>>,
    details: Option<Vec<crate::score::verify::NoteDetail>>,
    timing_analyzer: State<SharedTimingAnalyzer>,
    audio_input: State<SharedAudioInput>,
    engine_state: State<EngineState>,
) -> Result<(), String> {
    // Not graded while a timed exercise is held (fw-pause round 2, R2). The
    // engine is read and released before the analyzer is locked.
    engine_state.0.lock().map_err(|e| format!("Lock failed: {e}"))?.refuse_while_held()?;
    // The device's rate sizes the buffer a Take's audio is kept in. Read
    // before the analyzer is locked, so the two locks are never held together.
    let input_rate = audio_input.lock().ok().map(|ai| ai.sample_rate());
    let ta = timing_analyzer
        .lock()
        .map_err(|e| format!("Lock failed: {e}"))?;
    ta.load_exercise_with_details(
        schedule,
        pass_bars.unwrap_or_default(),
        notes.unwrap_or_default(),
        details.unwrap_or_default(),
        input_rate,
        song_clock,
    );
    Ok(())
}

/// "Keep my last Takes for troubleshooting": with `enabled`, every graded
/// Take's input audio and a sidecar describing what was expected are written
/// under the app's data folder (`diagnostics/takes/`, the last 20), to be
/// replayed with `detect-bench replay`. Off by default; nothing is sent
/// anywhere. Returns the folder, for the setting to show.
#[tauri::command]
pub fn set_take_diagnostics(
    enabled: bool,
    app: tauri::AppHandle,
    timing_analyzer: State<SharedTimingAnalyzer>,
) -> Result<Option<String>, String> {
    use tauri::Manager;
    let dir = if enabled {
        Some(app.path().app_data_dir().map_err(|e| e.to_string())?.join("diagnostics").join("takes"))
    } else {
        None
    };
    let shown = dir.as_ref().map(|d| d.display().to_string());
    let ta = timing_analyzer.lock().map_err(|e| format!("Lock failed: {e}"))?;
    ta.take_diagnostics().set(dir);
    Ok(shown)
}

/// The grade of the Take just closed, with right notes checked, once the pitch
/// pass over its audio has finished. Call it after the timing grade said
/// `notesPending`. Waits at most `timeoutMs` (capped at 8 s, the end of the
/// "mid-session report" tier in AGENTS.md). When the pass has not finished by
/// then, the grade from the pitch tracker alone if that much is done (the
/// note model's look at a long Take can outlast the wait), else `None`, as
/// when nothing was started, and the timing grade stands.
///
/// The grade carries `notesSerial`: the caller checks it against the one on the
/// timing grade it is answering.
#[tauri::command]
pub async fn get_take_grade_with_notes(
    timeout_ms: Option<u64>,
    timing_analyzer: State<'_, SharedTimingAnalyzer>,
) -> Result<Option<crate::score::TakeGrade>, String> {
    let slot = timing_analyzer
        .lock()
        .map_err(|e| format!("Lock failed: {e}"))?
        .notes_slot();
    let deadline = std::time::Instant::now()
        + std::time::Duration::from_millis(timeout_ms.unwrap_or(4_000).min(8_000));
    // The wait is on the blocking pool, not on one of the runtime's async
    // threads, which other commands share. When it runs out with the pass
    // still going, the grade from the pitch tracker alone is the answer.
    tauri::async_runtime::spawn_blocking(move || crate::timing::wait_for_late_grade(&slot, deadline))
    .await
    .map_err(|e| format!("the wait for right notes failed: {e}"))
}

/// Roadmap 2.4 — back to free play. Whatever the current attempt had
/// accumulated is dropped; the caller already has it from the last
/// `practice-segment-ended`. Safe to call when nothing is loaded.
#[tauri::command]
pub fn clear_score_schedule(timing_analyzer: State<SharedTimingAnalyzer>) -> Result<(), String> {
    let ta = timing_analyzer
        .lock()
        .map_err(|e| format!("Lock failed: {e}"))?;
    ta.clear_score_schedule();
    Ok(())
}

// ---------------------------------------------------------------------------
// Free play: the key and the chord heard in a jam (`harmony/`, M7)
// ---------------------------------------------------------------------------

/// Start reading the key and chords of what the player plays, from the input
/// that is already listening. The worker's id, for `harmony_stop`; `None` and
/// nothing started when the input is not listening, or this build has no
/// note model.
///
/// **The page is the gate.** "Hear what I play" (`jamHear`, off by default)
/// is not checked here: every caller asks only while it is on and a jam
/// plays (`useHeard`'s `active`).
///
/// `clear_stale`: the page is beginning free play (not asking again after a
/// worker ended by itself), so a schedule still loaded is one some screen
/// forgot, and is cleared: under a jam's click it would pass for a Take and
/// keep the reading paused. Not on a retry, which may come late, after the
/// page has moved on and the next Take's schedule is loaded.
///
/// `chart` is the jam's key and chords in concert pitch, when it has them:
/// the engine then takes them as given and estimates only what is missing.
/// The reading arrives as `harmony-reading` events (`harmony::worker::Live`,
/// or `null` when the worker ended by itself or the input was restarted or
/// stopped). A worker that was stopped or replaced sends nothing more.
///
/// Nothing here is on a real-time path: the worker is a thread below normal
/// priority that gives way to a Take (`harmony/worker.rs`).
#[tauri::command]
pub async fn harmony_start(
    chart: Option<crate::harmony::Chart>,
    bpm: f64,
    clear_stale: bool,
    audio_input: State<'_, SharedAudioInput>,
    timing_analyzer: State<'_, SharedTimingAnalyzer>,
    harmony: State<'_, crate::harmony::worker::SharedHarmony>,
    app_handle: AppHandle,
) -> Result<Option<u64>, String> {
    // In turn with the input's start and stop: the ring and its rate are read
    // from an input that is not half-way through opening.
    let _turn = EVALUATION_TURN.lock().await;
    // One worker: an earlier one is silent from here and ends by itself (it
    // is not waited for).
    crate::harmony::worker::end(&harmony);
    let (ring, rate, listening) = {
        let ai = audio_input.lock().unwrap_or_else(|e| e.into_inner());
        (ai.ring(), ai.sample_rate(), ai.is_active())
    };
    if !listening || !crate::detect::model::enabled() {
        return Ok(None);
    }
    if clear_stale && timing_analyzer.lock().unwrap_or_else(|e| e.into_inner()).forget_stale_schedule() {
        eprintln!("[yames] free play started with a schedule still loaded: cleared");
    }
    // (The worker loads the note model itself, before its first look at the
    // ring: `Hooks::warm`.)
    let worker = crate::harmony::worker::Worker::start(ring, rate, chart, beat_seconds(bpm), move |live| {
        let _ = app_handle.emit("harmony-reading", live);
    })?;
    let id = worker.id();
    *harmony.lock().unwrap_or_else(|e| e.into_inner()) = Some(worker);
    Ok(Some(id))
}

fn beat_seconds(bpm: f64) -> f64 {
    60.0 / if bpm.is_finite() { bpm.clamp(20.0, 400.0) } else { 120.0 }
}

/// Bar `bar` of the jam's form starts now, at `bpm`: with a chart, how the
/// engine knows which of its chords is sounding.
#[tauri::command]
pub fn harmony_mark_bar(bar: u32, bpm: f64, harmony: State<crate::harmony::worker::SharedHarmony>) {
    if let Some(worker) = harmony.lock().unwrap_or_else(|e| e.into_inner()).as_ref() {
        worker.mark_bar(bar, beat_seconds(bpm));
    }
}

/// The jam's tempo is now `bpm`. A jam with no chart sends no bar marks, so
/// this is how the engine's beat follows a tempo change.
#[tauri::command]
pub fn harmony_set_tempo(bpm: f64, harmony: State<crate::harmony::worker::SharedHarmony>) {
    if let Some(worker) = harmony.lock().unwrap_or_else(|e| e.into_inner()).as_ref() {
        worker.set_beat(beat_seconds(bpm));
    }
}

/// Stop worker `id` (what `harmony_start` returned), and say what it heard.
/// `None` when it is no longer the app's worker: it was replaced, or ended
/// with the input. A stop that arrives after the next start (a chart change
/// sends both at once) therefore does not stop the new worker.
#[tauri::command]
pub async fn harmony_stop(id: u64, harmony: State<'_, crate::harmony::worker::SharedHarmony>) -> Result<Option<crate::harmony::worker::Summary>, String> {
    let Some(worker) = crate::harmony::worker::take_if(&harmony, id) else { return Ok(None) };
    // `stop` waits for the window that is running: not on a runtime thread
    tauri::async_runtime::spawn_blocking(move || worker.stop()).await.map_err(|e| format!("the harmony worker did not stop: {e}"))
}

/// The bands the review colours a note by — the scorer's own, not the
/// review's.
///
/// `score.rs` judges a deviation against `window_thresholds` of a
/// `tempo_aware_window_ms` taken over the schedule's SMALLEST GAP: a piece of
/// sixteenths is judged on a sixteenth's tolerance, at the tempo it was
/// actually played. A review that drew its own boundaries would colour a note
/// green that the same pass scored as an "ok", and the player would be right
/// to believe neither.
///
/// So the numbers come from here, computed the one way they are computed
/// anywhere. Nothing is decided in this function; it is `score.rs`'s two
/// lines, reachable from the frontend.
#[derive(Debug, Clone, Copy, serde::Serialize)]
#[serde(rename_all = "camelCase")]
pub struct TimingBands {
    /// The matching window itself, in ms — anything past it is a miss.
    pub window_ms: f64,
    /// Absolute deviation, in ms: inside this is dead on.
    pub perfect: f64,
    /// …inside this is a shade early or late…
    pub good: f64,
    /// …and inside this is early or late enough to feel.
    pub ok: f64,
    /// The gap the window was taken over, in quarter notes. Reported so a
    /// caller can say "judged on sixteenths" rather than guess.
    pub smallest_gap_beats: f64,
}

#[tauri::command]
pub fn score_timing_bands(
    schedule: crate::score::ScoreSchedule,
    quarter_ms: f64,
) -> Result<TimingBands, String> {
    if !quarter_ms.is_finite() || quarter_ms <= 0.0 {
        return Err("a pass cannot be judged against a beat of no length".into());
    }
    let gap = crate::score::smallest_gap_beats(&schedule.onsets).unwrap_or(1.0);
    let window_ms = crate::timing::tempo_aware_window_ms(quarter_ms * gap);
    let t = crate::timing::window_thresholds(window_ms);
    Ok(TimingBands {
        window_ms,
        perfect: t.perfect,
        good: t.good,
        ok: t.ok,
        smallest_gap_beats: gap,
    })
}

#[tauri::command]
pub async fn get_session_report(
    session_acc: State<'_, SharedSessionAccumulator>,
) -> Result<Option<SessionReport>, String> {
    let acc = session_acc
        .lock()
        .map_err(|e| format!("Lock failed: {e}"))?;
    if acc.is_empty() {
        Ok(None)
    } else {
        Ok(Some(acc.report()))
    }
}

/// Session-end report: uses `all_segments` (never cleared) so the score
/// reflects every segment from the full session even after `clearSession()`
/// wiped the per-exercise window buffer mid-session.
///
/// Intentionally separate from `get_session_report` — that command uses the
/// window buffer (`self.segments`) so mid-session mini-reports stay
/// per-exercise. Merging the two would make exercise-N mini-reports show a
/// cumulative score instead of exercise-N's individual score.
#[tauri::command]
pub async fn get_final_session_report(
    session_acc: State<'_, SharedSessionAccumulator>,
) -> Result<Option<SessionReport>, String> {
    let acc = session_acc
        .lock()
        .map_err(|e| format!("Lock failed: {e}"))?;
    // Use all_segments; report_final() returns None-equivalent (legacy
    // formula) when all_segments is empty, but surface that as Ok(None)
    // here to keep the JS side consistent with get_session_report.
    if acc.all_segments().is_empty() && acc.is_empty() {
        Ok(None)
    } else {
        Ok(Some(acc.report_final()))
    }
}

#[tauri::command]
pub async fn clear_session(session_acc: State<'_, SharedSessionAccumulator>) -> Result<(), String> {
    // Mid-session clear: wipe only the per-segment mini-report window so
    // the next `get_session_report` reflects the next segment in
    // isolation. The full-session totals (`all_feedbacks`/`all_segments`)
    // and `session_start_*` are preserved so `persist_session_log` still
    // sees the whole session at stop time. Wiping them mid-session used
    // to leave the persisted D1 JSON with `totalBeats=1, hits=0,
    // score=20` even on long sessions — see `SessionAccumulator` doc.
    session_acc
        .lock()
        .map_err(|e| format!("Lock failed: {e}"))?
        .clear_segment_window();
    Ok(())
}

// ---------------------------------------------------------------------------
// Session history — the practice store (ROADMAP 1.1)
//
// These four used to keep a thirty-entry JSON array inside `settings.json`.
// They now read and write `practice.db` beside it; the wire shapes are
// untouched, so nothing on the frontend had to move.
//
// Every one of them is `#[tauri::command(async)]`. Tauri runs a plain
// `#[tauri::command]` on the main thread, which is the UI thread, and
// W2's brief puts SQLite off it — `(async)` hands the (synchronous) body
// to the async runtime's pool instead. The store itself is opened on a
// thread spawned from `setup()`, so the disk is never touched on the way
// to showing a window; see `db::PracticeStore` for how a command that
// arrives before the open finishes is made to wait rather than lie.
//
// A store that will not open answers reads with nothing and refuses
// writes out loud — except a finished session, which is kept in
// `settings.json` the way v1.2.1 kept it rather than lost (`save_session`).
// The store is never deleted or rewritten — see `db.rs`.
// ---------------------------------------------------------------------------

/// Open the practice store and fold the legacy JSON history into it.
/// Called once, from a thread spawned by `setup()`.
pub fn open_practice_store(app_handle: &AppHandle, store: &crate::db::SharedPracticeStore) {
    use tauri_plugin_store::StoreExt;

    let data_dir = match app_handle.path().app_data_dir() {
        Ok(d) => d,
        Err(e) => {
            store.unavailable(format!("no app data directory ({e})"));
            return;
        }
    };
    // The import, on every launch (it only takes what it has not seen —
    // see `Db::import_json_history`). `evalSessionHistory` is *read* and left
    // exactly where it is: an older build must still find its history if the
    // user ever goes back to one. A `settings.json` that will not open is
    // `Unreadable`, which imports nothing and does not mark the import done.
    let legacy = match app_handle.store("settings.json") {
        Ok(s) => crate::db::LegacyHistory::from_value(s.get("evalSessionHistory").as_ref()),
        Err(e) => crate::db::LegacyHistory::Unreadable(e.to_string()),
    };

    // Imported *before* the store becomes visible to any command, so the
    // first history read of a fresh install cannot catch it half done.
    store.open_at(&crate::db::db_path(&data_dir), |db| {
        match db.import_legacy_history(&legacy) {
            Ok(0) => {}
            Ok(n) => eprintln!("[store] imported {n} session(s) from the JSON history"),
            Err(e) => eprintln!("[store] could not import the JSON history: {e}"),
        }
    });
}

/// Save a finished session. `"stored"` when it went into the practice store;
/// `"keptInSettings"` when the store could not take it and it was written
/// into `settings.json` the way v1.2.1 wrote it instead — the frontend tells
/// the player once, and the next launch's import brings it into the store.
#[tauri::command(async)]
pub fn save_session(
    session: crate::session::SavedSession,
    app_handle: AppHandle,
    store: State<'_, crate::db::SharedPracticeStore>,
    state: State<'_, SharedState>,
) -> Result<crate::db::SaveOutcome, String> {
    // `SavedSession` has never carried an instrument and this wave does not
    // change its shape, so the row is stamped with the one that is selected
    // right now — which is the one that was just played.
    let instrument = state.lock().ok().map(|s| s.instrument.id());
    store.save_session_or_keep(&session, instrument, |s| {
        use tauri_plugin_store::StoreExt;
        let settings = app_handle
            .store("settings.json")
            .map_err(|e| e.to_string())?;
        let history =
            crate::db::legacy_history_with(settings.get("evalSessionHistory").as_ref(), s)?;
        settings.set("evalSessionHistory", history);
        // Written now rather than on the plugin's debounce: this is the one
        // copy of the session there is.
        if let Err(e) = settings.save() {
            eprintln!("[store] settings.json did not flush the kept session yet: {e}");
        }
        Ok(())
    })
}

/// The most recent `MAX_SESSION_HISTORY` sessions, newest first —
/// deliberately the same slice the JSON array used to hold, so the history
/// tab looks exactly as it did. The store keeps everything; `query_history`
/// is the door to the rest of it.
#[tauri::command(async)]
pub fn get_session_history(
    store: State<'_, crate::db::SharedPracticeStore>,
) -> Vec<crate::session::SavedSession> {
    store.read_or(Vec::new(), |db| {
        db.session_history(crate::session::MAX_SESSION_HISTORY)
    })
}

/// History narrowed by preset, exercise, instrument, date range or BPM
/// band. Returns whole `SavedSession`s so `presetAwareness.ts` can be fed
/// rows without changing a line of it.
#[tauri::command(async)]
pub fn query_history(
    filter: crate::db::HistoryFilter,
    store: State<'_, crate::db::SharedPracticeStore>,
) -> Vec<crate::session::SavedSession> {
    store.read_or(Vec::new(), |db| db.query_history(&filter))
}

#[tauri::command(async)]
pub fn delete_session(
    id: String,
    store: State<'_, crate::db::SharedPracticeStore>,
) -> Result<(), String> {
    store.with(|db| db.delete_session(&id))
}

#[tauri::command(async)]
pub fn clear_all_sessions(
    app_handle: AppHandle,
    store: State<'_, crate::db::SharedPracticeStore>,
) -> Result<(), String> {
    use tauri_plugin_store::StoreExt;
    // Whether or not the database answers, the copy in `settings.json` has
    // to go: a store that will not open is exactly the case where leaving
    // an old history on disk after "forget what I played" would be worst.
    let db_result = store.with(|db| db.clear_all_sessions());
    let settings = app_handle
        .store("settings.json")
        .map_err(|e| e.to_string())?;
    // The legacy array is emptied too. Every launch's import reads it, and
    // leaving a copy of the history behind after the user asked for it to be
    // gone would be a lie.
    let empty: Vec<crate::session::SavedSession> = Vec::new();
    settings.set("evalSessionHistory", serde_json::to_value(&empty).unwrap());
    // U3.3 — the drill-run history is practice history too. "Clear all
    // sessions" is the one gesture a user has for "forget what I played", and
    // leaving the runs behind would mean the climb still draws last month's
    // wall after they asked for it to be gone.
    let no_runs: Vec<crate::session::DrillRun> = Vec::new();
    settings.set("drillRunHistory", serde_json::to_value(&no_runs).unwrap());
    db_result
}

// ---------------------------------------------------------------------------
// Songs — the library, and what was played against it
//
// A `SongScore` (the first wave's contract, `plans/tasks/songs/BRIEF.md`)
// travels through here as JSON and is stored whole. The store lifts out
// only what a library list shows; `src-tauri/src/score.rs` owns the typed
// form and the store has no business forking it.
// ---------------------------------------------------------------------------

/// Import (or re-import) a song. Returns the score's id.
///
/// `name` is what the player calls it and `source_base64` the bytes of the
/// file it was read from (`SONGS.md` A2 — the tab is engraved from the
/// source). Both are optional, and leaving one out says nothing about it
/// rather than clearing it: a re-import of a song the player renamed keeps
/// the name. `imported_at` is not a parameter because the moment a song
/// entered the library is not the frontend's to assert — except on the
/// one-time move out of `songs.json`, which passes the date it had there.
#[tauri::command(async)]
pub fn save_score(
    score: serde_json::Value,
    name: Option<String>,
    source_base64: Option<String>,
    imported_at: Option<i64>,
    store: State<'_, crate::db::SharedPracticeStore>,
) -> Result<String, String> {
    let now = imported_at.unwrap_or_else(|| {
        std::time::SystemTime::now()
            .duration_since(std::time::UNIX_EPOCH)
            .map(|d| d.as_millis() as i64)
            .unwrap_or(0)
    });
    store.with(|db| db.save_score(&score, name.as_deref(), source_base64.as_deref(), now))
}

#[tauri::command(async)]
pub fn list_scores(
    store: State<'_, crate::db::SharedPracticeStore>,
) -> Vec<crate::db::ScoreSummary> {
    store.read_or(Vec::new(), |db| db.list_scores())
}

#[tauri::command(async)]
pub fn get_score(
    id: String,
    store: State<'_, crate::db::SharedPracticeStore>,
) -> Option<serde_json::Value> {
    store.read_or(None, |db| db.get_score(&id))
}

/// The bytes of the file a song was read from, base64. Its own command
/// because it is the biggest thing on the row and a library list never wants
/// it — only the screen that is about to draw a tab does.
#[tauri::command(async)]
pub fn get_score_source(
    id: String,
    store: State<'_, crate::db::SharedPracticeStore>,
) -> Option<String> {
    store.read_or(None, |db| db.get_score_source(&id))
}

/// The player opened this song: it goes to the top of the library, and the
/// visit is counted (migration four).
///
/// The time is taken here rather than sent from the frontend for the reason
/// `save_score`'s is: when a song was opened is a fact about this machine,
/// not a claim the webview gets to make.
#[tauri::command(async)]
pub fn mark_score_opened(
    id: String,
    store: State<'_, crate::db::SharedPracticeStore>,
) -> Result<(), String> {
    let now = std::time::SystemTime::now()
        .duration_since(std::time::UNIX_EPOCH)
        .map(|d| d.as_millis() as i64)
        .unwrap_or(0);
    store.with(|db| db.mark_score_opened(&id, now))
}

/// Give the player their file back.
///
/// Yames keeps its own copy of every file it imports (`scores.source_b64`),
/// so clearing the Downloads folder loses nothing — and this is the other
/// half of that promise: what Yames kept, the player can have back, byte for
/// byte, wherever they want it.
///
/// A Rust command and a native save dialog because the webview cannot write
/// anywhere: `plugin-fs` is not installed and a browser download is inert
/// inside a Tauri window. `Ok(None)` is the player cancelling the dialog,
/// which is not a failure and must not put a sentence on their screen.
///
/// `async fn` for the reason `pick_kit_folder` is, and it is not optional: a
/// non-async command runs on the main thread, and asking the main thread to
/// put up a modal dialog and then wait for the answer is a deadlock in one
/// move.
#[tauri::command]
pub async fn export_score_source(
    id: String,
    app: AppHandle,
    store: State<'_, crate::db::SharedPracticeStore>,
) -> Result<Option<String>, String> {
    use base64::Engine as _;
    use tauri_plugin_dialog::DialogExt;

    let summary = store
        .read_or(Vec::new(), |db| db.list_scores())
        .into_iter()
        .find(|s| s.id == id)
        .ok_or_else(|| "that song is not in the library any more".to_string())?;
    let base64 = store
        .read_or(None, |db| db.get_score_source(&id))
        .ok_or_else(|| {
            "Yames has no copy of the file this song came from. It was imported by a build \
             that did not keep one."
                .to_string()
        })?;
    let bytes = base64::engine::general_purpose::STANDARD
        .decode(base64.as_bytes())
        .map_err(|e| format!("the stored copy could not be read back: {e}"))?;

    // The name the file came in with, which is the name the player will look
    // for. `file_name` on the summary is the source file, not the song's
    // title: exporting "Blackbird.gp5" as "Blackbird (my version).gp5"
    // because they renamed it in the library would be a surprise.
    let suggested = std::path::Path::new(&summary.source_file)
        .file_name()
        .map(|n| n.to_string_lossy().into_owned())
        .unwrap_or_else(|| summary.source_file.clone());

    let chosen = app
        .dialog()
        .file()
        .set_file_name(&suggested)
        .blocking_save_file();
    let Some(chosen) = chosen else {
        return Ok(None);
    };
    let path = chosen
        .into_path()
        .map_err(|e| format!("that is not a place Yames can write to: {e}"))?;
    std::fs::write(&path, &bytes).map_err(|e| format!("{}: {e}", path.display()))?;
    Ok(Some(path.to_string_lossy().into_owned()))
}

/// Forget a song, and with it every attempt at it.
#[tauri::command(async)]
pub fn delete_score(
    id: String,
    store: State<'_, crate::db::SharedPracticeStore>,
) -> Result<(), String> {
    store.with(|db| db.delete_score(&id))
}

#[tauri::command(async)]
pub fn save_attempt(
    attempt: crate::db::Attempt,
    store: State<'_, crate::db::SharedPracticeStore>,
) -> Result<(), String> {
    store.with(|db| db.save_attempt(&attempt))
}

/// Attempts at a song, oldest first — "every attempt at bars 17–24 of this
/// song" is the question, and the order is the answer's point.
#[tauri::command(async)]
pub fn query_attempts(
    query: crate::db::AttemptQuery,
    store: State<'_, crate::db::SharedPracticeStore>,
) -> Vec<crate::db::Attempt> {
    store.read_or(Vec::new(), |db| db.query_attempts(&query))
}

/// When each Songs attempt since `since` (ms) started, every song at once,
/// oldest first: the practice reminder's one read of Songs (rem2c). Unlike
/// the reads above, an unavailable store is an `Err`, not an empty list: the
/// reminder must not tell a player who practised that they did not.
#[tauri::command(async)]
pub fn list_attempt_times_since(
    since: i64,
    store: State<'_, crate::db::SharedPracticeStore>,
) -> Result<Vec<i64>, String> {
    store.with(|db| db.attempt_times_since(since))
}

// -- come back to this (COACH_UX A5) ---------------------------------------
//
// The promise the coach's fourth button makes. It lived in `settings.json`
// until the store had a table for it, which `src/songs/due.ts` said at the
// time was where it belonged until there was a schema; migration three is
// that schema, and `due.ts` moves what it finds across once.

/// Write a promise down, or move the day of one already made.
#[tauri::command(async)]
pub fn save_due(
    due: crate::db::ScoreDue,
    store: State<'_, crate::db::SharedPracticeStore>,
) -> Result<(), String> {
    store.with(|db| db.save_due(&due))
}

/// Every promise on file, the soonest due first.
///
/// The whole list rather than "what is due today": the day is a question
/// about the player's own calendar and the store would have to answer it in
/// UTC. A player in Auckland practising at 09:00 is on a different day from
/// one in Vancouver at the same instant, and it is their calendar the
/// promise is about.
#[tauri::command(async)]
pub fn list_due(
    store: State<'_, crate::db::SharedPracticeStore>,
) -> Vec<crate::db::ScoreDue> {
    store.read_or(Vec::new(), |db| db.list_due())
}

/// Forget one — the player played it, or does not want the reminder.
#[tauri::command(async)]
pub fn clear_due(
    score_id: String,
    start_bar: i64,
    end_bar: i64,
    store: State<'_, crate::db::SharedPracticeStore>,
) -> Result<(), String> {
    store.with(|db| db.clear_due(&score_id, start_bar, end_bar))
}

// ---------------------------------------------------------------------------
// Learning paths: where a player is, and what their Takes came to. What any of
// it means is decided in `src/session/`; this only keeps it.
// ---------------------------------------------------------------------------

/// "Export my practice data": write the JSON the frontend built
/// (`src/session/exportData.ts`) where the player chooses, through a native save
/// dialog. `Ok(None)` is the player cancelling. The file is theirs; nothing is
/// sent anywhere. `async fn` for the deadlock reason `export_score_source` gives.
#[tauri::command]
pub async fn export_practice_data(
    suggested: String,
    json: String,
    app: AppHandle,
) -> Result<Option<String>, String> {
    use tauri_plugin_dialog::DialogExt;

    let chosen = app
        .dialog()
        .file()
        .set_file_name(&suggested)
        .add_filter("JSON", &["json"])
        .blocking_save_file();
    let Some(chosen) = chosen else {
        return Ok(None);
    };
    let path = chosen
        .into_path()
        .map_err(|e| format!("that is not a place Yames can write to: {e}"))?;
    std::fs::write(&path, json.as_bytes()).map_err(|e| format!("{}: {e}", path.display()))?;
    Ok(Some(path.to_string_lossy().into_owned()))
}

/// Start a Path, or move a player along one.
#[tauri::command(async)]
pub fn save_path_state(
    state: crate::db::PathState,
    store: State<'_, crate::db::SharedPracticeStore>,
) -> Result<(), String> {
    store.with(|db| db.save_path_state(&state))
}

/// Every Path this player has started.
#[tauri::command(async)]
pub fn list_path_states(
    store: State<'_, crate::db::SharedPracticeStore>,
) -> Vec<crate::db::PathState> {
    store.read_or(Vec::new(), |db| db.list_path_states())
}

/// Keep a Take, and its clean tempo if it earned one.
#[tauri::command(async)]
pub fn save_path_take(
    take: crate::db::PathTake,
    clean_bpm: Option<i64>,
    store: State<'_, crate::db::SharedPracticeStore>,
) -> Result<(), String> {
    // A clean tempo is a metronome tempo; anything outside that is a bug upstream,
    // and the store's reader models it as a `u16`.
    if let Some(bpm) = clean_bpm {
        if !(PATH_BPM_MIN..=PATH_BPM_MAX).contains(&bpm) {
            return Err(format!("clean tempo {bpm} BPM is out of range"));
        }
    }
    store.with(|db| db.save_path_take(&take, clean_bpm))
}

/// The range a clean tempo may be saved in.
const PATH_BPM_MIN: i64 = 1;
const PATH_BPM_MAX: i64 = 1000;

/// The most Takes one read returns; the planner asks for 500.
const PATH_TAKES_MAX_READ: i64 = 2000;

/// The most recent Takes, newest first.
#[tauri::command(async)]
pub fn list_path_takes(
    limit: i64,
    store: State<'_, crate::db::SharedPracticeStore>,
) -> Vec<crate::db::PathTake> {
    store.read_or(Vec::new(), |db| db.list_path_takes(limit.clamp(1, PATH_TAKES_MAX_READ)))
}

/// Every clean tempo earned on a Path.
#[tauri::command(async)]
pub fn list_exercise_ceilings(
    store: State<'_, crate::db::SharedPracticeStore>,
) -> Vec<crate::db::ExerciseCeiling> {
    store.read_or(Vec::new(), |db| db.list_exercise_ceilings())
}

/// The first and the best clean tempo of every Exercise, over every Take kept
/// (the long view; Progress asks for it when it opens). Read-only.
#[tauri::command(async)]
pub fn list_clean_tempo_spans(
    store: State<'_, crate::db::SharedPracticeStore>,
) -> Vec<crate::db::CleanTempoSpan> {
    store.read_or(Vec::new(), |db| db.list_clean_tempo_spans())
}

// ---------------------------------------------------------------------------
// The coach's judgement, and its ears — the door to `findings.rs` and
// `pitch.rs`
//
// Registration and nothing else. Every rule lives in `findings.rs` and every
// line of DSP in `pitch.rs`; what is here is the plumbing between them, the
// store and the frontend — loading a score by its id, converting a stored
// attempt into the shape the judgement takes, finding a take's dry stem, and
// turning beats into the milliseconds the tracker thinks in.
//
// Both are `#[tauri::command(async)]`, so they never run on the UI thread: a
// thirty-second take is most of a second of FFTs, and a year of attempts is a
// SQLite read (AGENTS.md's post-session tier). They run on one of the async
// runtime's worker threads — a tokio worker, NOT a blocking pool — so that
// second of FFTs holds a worker while it runs; `spawn_blocking` is the move
// if that ever shows.
// ---------------------------------------------------------------------------

/// One attempt at a passage, as the frontend has it: every pass, as scoring
/// reported it.
#[derive(Debug, Clone, serde::Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct AttemptPasses {
    pub results: Vec<crate::score::OnsetResult>,
    #[serde(default)]
    pub extras: Vec<crate::score::ExtraOnset>,
    /// The tempo it was played at, as a share of the score's own tempo.
    pub tempo_percent: u16,
}

/// What `analyze_attempt` is told.
///
/// The score comes either by `scoreId` (read out of the store) or whole in
/// `score`; the schedule always comes from the frontend, because
/// `src/songs/schedule.ts` is what derives it and deriving it twice, in two
/// languages, is two answers to one question.
#[derive(Debug, Clone, serde::Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct AnalyzeAttemptRequest {
    #[serde(default)]
    pub score_id: Option<String>,
    #[serde(default)]
    pub score: Option<crate::score::SongScore>,
    pub schedule: crate::score::ScoreSchedule,
    pub attempt: AttemptPasses,
    /// Earlier attempts at the same passage, oldest first, given whole.
    #[serde(default)]
    pub earlier: Vec<AttemptPasses>,
    /// …or asked of the store instead: every earlier attempt that overlaps
    /// these bars. Needs `scoreId`. Both may be given; they are concatenated,
    /// the store's first, because the store's are the older ones.
    #[serde(default)]
    pub earlier_bars: Option<crate::db::BarRange>,
    /// The attempt being judged, when it has already been saved — so it is
    /// not compared against itself.
    #[serde(default)]
    pub exclude_attempt_id: Option<String>,
}

/// What the coach found, ranked, headline first (`COACH_UX.md` A4).
///
/// Nothing here decides anything: `findings::analyze_attempt` is the whole
/// of the judgement, and this loads what it needs.
#[tauri::command(async)]
pub fn analyze_attempt(
    request: AnalyzeAttemptRequest,
    store: State<'_, crate::db::SharedPracticeStore>,
) -> Result<Vec<crate::findings::Finding>, String> {
    let score = resolve_score(request.score, request.score_id.as_deref(), &store)?;

    // Earlier attempts, oldest first: the store's, then any the caller
    // brought. `query_attempts` already answers oldest first.
    let mut earlier_owned: Vec<AttemptPasses> = Vec::new();
    if let (Some(bars), Some(score_id)) = (request.earlier_bars, request.score_id.as_deref()) {
        let rows = store.read_or(Vec::new(), |db| {
            db.query_attempts(&crate::db::AttemptQuery {
                score_id: score_id.to_string(),
                bar_range: Some(bars),
                include_onsets: true,
                limit: None,
            })
        });
        for row in rows {
            if Some(&row.id) == request.exclude_attempt_id.as_ref() {
                continue;
            }
            earlier_owned.push(stored_attempt_to_passes(&row));
        }
    }
    earlier_owned.extend(request.earlier);

    let earlier: Vec<crate::findings::Attempt> = earlier_owned
        .iter()
        .map(|a| crate::findings::Attempt {
            results: &a.results,
            extras: &a.extras,
            tempo_percent: a.tempo_percent,
        })
        .collect();

    Ok(crate::findings::analyze_attempt(
        &score,
        &request.schedule,
        &crate::findings::Attempt {
            results: &request.attempt.results,
            extras: &request.attempt.extras,
            tempo_percent: request.attempt.tempo_percent,
        },
        &earlier,
    ))
}

/// What `analyze_take_pitch` is told.
///
/// `startOffsetMs` is the one number that is easy to get wrong and that
/// everything else rests on: where the FIRST BEAT of the played range sits
/// inside the dry stem, measured from the instant that file starts. The
/// contract's `OnsetResult` carries a deviation and not an absolute time
/// (the matcher works in beats), so the moment a note was played has to be
/// reconstructed as "where it was due, plus how far off it was" — and "where
/// it was due" is only meaningful against the buffer's own clock. Get it
/// wrong and every note moves by the same amount, which looks like a tracker
/// that cannot segment rather than a clock that is out (`pitch.rs`,
/// `MatchedOnset::from_result`).
#[derive(Debug, Clone, serde::Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct AnalyzeTakePitchRequest {
    /// The take to listen to, and the jam it was recorded under. Its DRY
    /// stem is what is read — the mix has the band in it, and a monophonic
    /// tracker asked about a band answers about the bass (`SONGS.md` A8).
    pub take_id: String,
    pub jam_id: String,
    #[serde(default)]
    pub score_id: Option<String>,
    #[serde(default)]
    pub score: Option<crate::score::SongScore>,
    pub schedule: crate::score::ScoreSchedule,
    pub results: Vec<crate::score::OnsetResult>,
    /// Onsets the player produced that the score did not ask for.
    ///
    /// No verdict is given on them — they are not notes of the score — but
    /// they are where the tracker is CUT. Nothing in a pitch track tells one
    /// note from the next; an onset does, and an extra note left out of this
    /// list is one that gets folded into the written note before it and
    /// drags its median off (`pitch.rs`, `notes_from`).
    #[serde(default)]
    pub extras: Vec<crate::score::ExtraOnset>,
    /// The tempo the range was played at, in BPM — the click's tempo, not
    /// the score's, when the player slowed it down.
    ///
    /// **One number, and a song has a map.** Kept because it is still right
    /// for everything that has one tempo — a drill, a path step, a piece
    /// that never changes speed — and because a frontend that has not been
    /// rebuilt against `tempoMap` must go on working for a release. When
    /// `tempoMap` is present this is only the fallback for a map that turns
    /// out to be unusable.
    pub bpm: f64,
    /// The click's tempo ACROSS the played range, stepping where the score
    /// steps (`plans/tasks/songs/W13-SONGS-ENGINE.md`, item 5).
    ///
    /// This exists because of a real, silent failure. `analyze_take_pitch`
    /// reconstructs when a note was played as "where it was due, plus how
    /// far off it was", and "where it was due" used to be `beat × 60000/bpm`
    /// — a straight line. A song whose tempo steps from 100 to 140 at bar
    /// nine is not a straight line, so every note after the step was read
    /// out of the wrong part of the file: at 100 BPM a quarter is 600 ms and
    /// at 140 it is 429, so by bar sixteen the window is nearly three
    /// seconds adrift and the tracker is asked about somebody else's notes.
    /// It does not look like a clock error. It looks like a tracker that
    /// cannot hear.
    ///
    /// Empty means "one tempo", which is what `bpm` says.
    #[serde(default)]
    pub tempo_map: Vec<RangeTempo>,
    #[serde(default)]
    pub start_offset_ms: f64,
}

/// One step of the click's tempo inside a played range.
///
/// `beat` is quarter notes from the START OF THE RANGE, the same axis the
/// schedule's onsets are on, so nothing here has to know where in the piece
/// the range begins. `bpm` is what the click actually ran at — the score's
/// tempo already through `tempoPercent`.
#[derive(Debug, Clone, Copy, serde::Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct RangeTempo {
    pub beat: f64,
    pub bpm: f64,
}

/// Beats to milliseconds across a range whose tempo steps, and round a loop.
///
/// **Why this is not `score::BeatMap`.** That type is indexed by whole
/// quarter notes and its own doc says, at length, that it is built from where
/// the engine's beats ACTUALLY FELL and is deliberately never read from a
/// tempo map. Both halves matter here. A take has no beat log to read — the
/// pitch pass runs over a file, after the fact — and a tempo step lands on a
/// bar line, which in 7/8 is three and a half quarters in, exactly between
/// two of `BeatMap`'s entries. So this integrates the map instead, which is
/// a dozen lines and exact at every point rather than at every quarter.
#[derive(Debug, Clone)]
struct RangeClock {
    /// `(beat the step starts at, ms per quarter from there)`, sorted, the
    /// first at beat 0. Milliseconds per quarter rather than BPM because
    /// that is the only thing it is ever asked for.
    steps: Vec<(f64, f64)>,
    /// One time round the range, in beats and in milliseconds.
    pass_beats: f64,
    pass_ms: f64,
}

impl RangeClock {
    /// The map, or one flat tempo when there is no usable map.
    fn new(map: &[RangeTempo], pass_beats: f64, fallback_bpm: f64) -> Self {
        let flat = 60_000.0 / fallback_bpm;
        let mut steps: Vec<(f64, f64)> = map
            .iter()
            // A step the file could not have meant is dropped rather than
            // allowed to divide by nothing: one bad entry must not take the
            // whole take's timing with it.
            .filter(|t| t.beat.is_finite() && t.bpm.is_finite() && t.bpm > 0.0)
            .map(|t| (t.beat.max(0.0), 60_000.0 / t.bpm))
            .collect();
        steps.sort_by(|a, b| a.0.partial_cmp(&b.0).unwrap_or(std::cmp::Ordering::Equal));
        // The range starts somewhere, whatever the map says it starts at.
        match steps.first() {
            Some(&(beat, _)) if beat > 0.0 => steps.insert(0, (0.0, flat)),
            None => steps.push((0.0, flat)),
            _ => {}
        }
        let pass_beats = if pass_beats.is_finite() && pass_beats > 0.0 {
            pass_beats
        } else {
            0.0
        };
        let mut clock = Self {
            steps,
            pass_beats,
            pass_ms: 0.0,
        };
        clock.pass_ms = clock.within_pass_ms(pass_beats);
        clock
    }

    /// Where a beat of one pass falls, in ms from the range's first beat.
    fn within_pass_ms(&self, beat: f64) -> f64 {
        if !beat.is_finite() || beat <= 0.0 {
            return 0.0;
        }
        let mut ms = 0.0;
        for (i, &(start, per_quarter)) in self.steps.iter().enumerate() {
            if start >= beat {
                break;
            }
            let end = self
                .steps
                .get(i + 1)
                .map(|&(next, _)| next.min(beat))
                .unwrap_or(beat);
            ms += (end - start).max(0.0) * per_quarter;
        }
        ms
    }

    /// Where an onset falls: its beat inside the range, and which time round.
    fn ms_at(&self, beat_in_pass: f64, pass: u32) -> f64 {
        f64::from(pass) * self.pass_ms + self.within_pass_ms(beat_in_pass)
    }
}

/// Which note was that, for every note of the score in the played range.
#[tauri::command(async)]
pub fn analyze_take_pitch(
    request: AnalyzeTakePitchRequest,
    app_handle: AppHandle,
    store: State<'_, crate::db::SharedPracticeStore>,
) -> Result<Vec<crate::pitch::NoteVerdict>, String> {
    if !request.bpm.is_finite() || request.bpm <= 0.0 {
        return Err("a take cannot be read against a tempo of nothing".into());
    }
    let score = resolve_score(request.score, request.score_id.as_deref(), &store)?;

    let dry = crate::take::list_takes(&takes_home(&app_handle)?, &request.jam_id)?
        .into_iter()
        .find(|t| t.id == request.take_id)
        .ok_or_else(|| format!("there is no take {} on this machine", request.take_id))?
        .dry_path
        .ok_or_else(|| {
            "that take was recorded without a microphone, so there is nothing of you in it to \
             listen to"
                .to_string()
        })?;

    // Beats to milliseconds on the buffer's own clock, following the tempo
    // where it steps. A pass round a loop is one whole schedule later; the
    // schedule's `lengthBeats` is what one is.
    let clock = RangeClock::new(
        &request.tempo_map,
        request.schedule.length_beats,
        request.bpm,
    );
    let by_id: std::collections::HashMap<u32, &crate::score::ExpectedOnset> = request
        .schedule
        .onsets
        .iter()
        .map(|o| (o.id, o))
        .collect();

    let mut matched: Vec<crate::pitch::MatchedOnset> = Vec::with_capacity(request.results.len());
    for result in &request.results {
        let Some(expected) = by_id.get(&result.id) else {
            // An onset the schedule does not have is not this module's to
            // guess at; the review draws nothing for it.
            continue;
        };
        matched.push(crate::pitch::MatchedOnset::from_result(
            result.id,
            expected.note_ids.clone(),
            match result.state {
                crate::score::OnsetState::Hit => crate::pitch::OnsetState::Hit,
                crate::score::OnsetState::Miss => crate::pitch::OnsetState::Miss,
                crate::score::OnsetState::SoftAbsent => crate::pitch::OnsetState::SoftAbsent,
            },
            request.start_offset_ms + clock.ms_at(expected.beat, result.pass),
            result.deviation_ms,
        ));
    }

    // Only the notes the schedule asked for, and each of them once.
    let wanted: std::collections::HashSet<u32> = matched
        .iter()
        .flat_map(|m| m.note_ids.iter().copied())
        .collect();
    let notes: Vec<crate::pitch::ScoreNote> = score
        .notes
        .iter()
        .filter(|n| wanted.contains(&n.id))
        .map(|n| crate::pitch::ScoreNote {
            id: n.id,
            midi: f64::from(n.midi),
        })
        .collect();

    // The range the score's own tuning asks for, and not the default. The
    // default spans a five-string bass to the top of a 24-fret guitar, and a
    // window wide enough to hear a 31 Hz B cannot tell two sixteenths at 160
    // BPM apart — so a guitar part asked for that way is unreadable at speed
    // (`pitch.rs`, "the range you ask for buys the time resolution you get").
    let tuning: Vec<i32> = score.tuning.iter().map(|&m| i32::from(m)).collect();
    let cfg = crate::pitch::PitchConfig::for_tuning(&tuning);

    let (samples, rate) = crate::pitch::decode_mono_file(std::path::Path::new(&dry))?;
    // Every moment a note started, written or not. `notes_from` sorts them
    // and drops the ones too close together to be two notes.
    let extras_ms: Vec<f64> = request
        .extras
        .iter()
        .map(|e| request.start_offset_ms + clock.ms_at(e.beat, e.pass))
        .collect();
    Ok(crate::pitch::identify_take_notes(
        &samples, rate, &notes, &matched, &extras_ms, &cfg,
    ))
}

/// The score both commands work against: the one the caller brought, or the
/// one the store holds under that id.
fn resolve_score(
    given: Option<crate::score::SongScore>,
    id: Option<&str>,
    store: &State<'_, crate::db::SharedPracticeStore>,
) -> Result<crate::score::SongScore, String> {
    if let Some(score) = given {
        return Ok(score);
    }
    let id = id.ok_or_else(|| "no score was named, and none was given".to_string())?;
    let json = store
        .read_or(None, |db| db.get_score(id))
        .ok_or_else(|| format!("there is no song {id} in the library"))?;
    serde_json::from_value(json).map_err(|e| format!("song {id} is not a score this build reads: {e}"))
}

/// A stored attempt, as the judgement takes one.
///
/// The store keeps an onset's state as text so a state added by a later
/// scoring pass survives a round trip through an older build; a row whose
/// state this build does not know is dropped rather than guessed at, because
/// counting it as a hit or a miss would be inventing evidence.
fn stored_attempt_to_passes(row: &crate::db::Attempt) -> AttemptPasses {
    AttemptPasses {
        results: row
            .onsets
            .iter()
            .filter_map(|o| {
                let state = match o.state.as_str() {
                    "hit" => crate::score::OnsetState::Hit,
                    "miss" => crate::score::OnsetState::Miss,
                    "softAbsent" => crate::score::OnsetState::SoftAbsent,
                    _ => return None,
                };
                Some(crate::score::OnsetResult {
                    id: o.id.max(0) as u32,
                    state,
                    deviation_ms: o.deviation_ms,
                    pass: o.pass.max(0) as u32,
                    // The store keeps accents from migration three on, so an
                    // earlier attempt carries what was heard. `None` from a
                    // row written before that column existed, which is the
                    // same `None` as "there was nothing to say".
                    accent_heard: o.accent_heard,
                })
            })
            .collect(),
        extras: row
            .extra_onsets
            .iter()
            .map(|e| crate::score::ExtraOnset {
                beat: e.beat,
                pass: e.pass.max(0) as u32,
            })
            .collect(),
        tempo_percent: row.tempo_percent.clamp(0.0, f64::from(u16::MAX)).round() as u16,
    }
}

// ---------------------------------------------------------------------------
// Drill runs (UI_DECISIONS U3.3)
//
// Separate from `evalSessionHistory` on purpose — see the `DrillRun` doc in
// `session.rs`. The short version: a saved session needs a `SessionReport`,
// which needs the mic, and most drills are played without it.
// ---------------------------------------------------------------------------

#[tauri::command]
pub fn save_drill_run(
    run: crate::session::DrillRun,
    app_handle: AppHandle,
) -> Result<(), String> {
    use tauri_plugin_store::StoreExt;
    let store = app_handle
        .store("settings.json")
        .map_err(|e| e.to_string())?;
    let mut history: Vec<crate::session::DrillRun> = store
        .get("drillRunHistory")
        .and_then(|v| serde_json::from_value(v.clone()).ok())
        .unwrap_or_default();
    // Newest first, the same order `get_session_history` hands back, so the
    // frontend's "the most recent comparable run" is a scan from index 0.
    history.insert(0, run);
    history.truncate(crate::session::MAX_DRILL_RUN_HISTORY);
    store.set("drillRunHistory", serde_json::to_value(&history).unwrap());
    Ok(())
}

#[tauri::command]
pub fn get_drill_runs(app_handle: AppHandle) -> Vec<crate::session::DrillRun> {
    use tauri_plugin_store::StoreExt;
    app_handle
        .store("settings.json")
        .ok()
        .and_then(|store| {
            store
                .get("drillRunHistory")
                .and_then(|v| serde_json::from_value(v.clone()).ok())
        })
        // A store written by a build whose `DrillRun` had a different shape
        // deserialises to `None` and lands here: no runs, so no underlay.
        // The alternative — a partial parse — would draw a wall that never
        // happened, which U3.3 rules out explicitly.
        .unwrap_or_default()
}

// ---------------------------------------------------------------------------
// Diagnostic Session Logs (D1)
//
// These are heavier per-session JSON dumps (raw onsets, expected beats,
// match decisions, etc.) used by the dev/debug pipeline. Storage path:
// `app_data_dir/session_logs/`. They are independent from
// `evalSessionHistory` above, which is the lightweight history shown
// in the UI.
// ---------------------------------------------------------------------------

fn diagnostics_dir(app_handle: &AppHandle) -> Result<std::path::PathBuf, String> {
    app_handle
        .path()
        .app_data_dir()
        .map_err(|e| format!("Failed to get app data dir: {e}"))
}

#[tauri::command]
pub fn list_session_logs(app_handle: AppHandle) -> Result<Vec<String>, String> {
    let dir = diagnostics_dir(&app_handle)?;
    let paths = crate::session_log::list_log_paths(&dir)?;
    Ok(paths
        .into_iter()
        .filter_map(|p| p.to_str().map(|s| s.to_string()))
        .collect())
}

#[tauri::command]
pub fn get_session_log(path: String) -> Result<crate::session_log::SessionLog, String> {
    crate::session_log::load_log(std::path::Path::new(&path))
}

/// Dump every persisted log into a single combined JSON file under
/// `app_data_dir/exports/yames-session-logs-<unix>.json`. Returns the
/// destination path so the frontend can show / reveal it.
#[tauri::command]
pub fn export_session_logs(app_handle: AppHandle) -> Result<String, String> {
    let app_dir = diagnostics_dir(&app_handle)?;
    let ts = std::time::SystemTime::now()
        .duration_since(std::time::UNIX_EPOCH)
        .map(|d| d.as_secs())
        .unwrap_or(0);
    let dest = app_dir
        .join("exports")
        .join(format!("yames-session-logs-{ts}.json"));
    crate::session_log::export_logs(&app_dir, &dest)?;
    dest.to_str()
        .map(|s| s.to_string())
        .ok_or_else(|| "export path is not valid UTF-8".to_string())
}

#[tauri::command]
pub fn clear_session_logs(app_handle: AppHandle) -> Result<(), String> {
    let dir = diagnostics_dir(&app_handle)?;
    crate::session_log::clear_logs(&dir)
}

// ---------------------------------------------------------------------------
// Audio Input Recording / Playback
// ---------------------------------------------------------------------------

#[tauri::command]
pub fn start_recording(audio_input: State<SharedAudioInput>) -> Result<(), String> {
    let ai = audio_input.lock().unwrap_or_else(|e| e.into_inner());
    if !ai.is_active() {
        return Err("Audio input is not active".to_string());
    }
    ai.start_recording();
    Ok(())
}

#[tauri::command]
pub fn stop_recording(audio_input: State<SharedAudioInput>) -> f32 {
    let mut ai = audio_input.lock().unwrap_or_else(|e| e.into_inner());
    ai.stop_recording()
}

#[tauri::command]
pub fn start_playback(
    audio_input: State<SharedAudioInput>,
    engine_state: State<EngineState>,
    app_handle: AppHandle,
) -> Result<(), String> {
    // Use the same output device as the metronome engine
    let output_device_name = {
        let engine = engine_state.0.lock().unwrap();
        engine.device_name().map(|s| s.to_string())
    };
    let mut ai = audio_input.lock().unwrap_or_else(|e| e.into_inner());
    ai.start_playback(app_handle, output_device_name.as_deref())
}

#[tauri::command]
pub fn stop_playback(audio_input: State<SharedAudioInput>) {
    let mut ai = audio_input.lock().unwrap_or_else(|e| e.into_inner());
    ai.stop_playback();
}

#[tauri::command]
pub fn discard_recording(audio_input: State<SharedAudioInput>) {
    let mut ai = audio_input.lock().unwrap_or_else(|e| e.into_inner());
    ai.discard_recording();
}

#[tauri::command]
pub fn get_waveform(audio_input: State<SharedAudioInput>) -> Vec<f32> {
    let ai = audio_input.lock().unwrap_or_else(|e| e.into_inner());
    ai.get_waveform(100)
}

#[tauri::command]
pub fn set_input_gain(gain_db: f32, audio_input: State<SharedAudioInput>) {
    let gain_linear = 10.0_f32.powf(gain_db / 20.0);
    let ai = audio_input.lock().unwrap_or_else(|e| e.into_inner());
    ai.set_input_gain(gain_linear);
}

use crate::engine::AudioOutputDevice;

#[tauri::command]
pub fn list_audio_output_devices() -> Vec<AudioOutputDevice> {
    crate::engine::list_output_devices()
}

/// The key the per-device pair choices live under: a map from device name
/// to the 0-based pair, so switching back to the interface brings its own
/// outputs back rather than the laptop's.
pub const OUTPUT_PAIRS_KEY: &str = "audioOutputPairs";

/// The pair stored against `device_name`, or 0 — which is "Outputs 1-2",
/// and the right answer for a device nobody has ever chosen a pair for.
///
/// `None` (the system default device) has its own entry under the empty
/// name, so a musician who uses the default device and an interface keeps
/// a pair for each.
///
/// Anything that is not a whole number of pairs the engine could act on is
/// outputs 1-2: `settings.json` is a file a user can open, and half a pair
/// or a pair past `MAX_OUTPUT_PAIR` is not a routing the app can honour.
/// Clamping a silly number would be worse than ignoring it — it would send
/// the click to an output nobody named.
pub fn stored_output_pair(store: &serde_json::Value, device_name: Option<&str>) -> u16 {
    store
        .get(device_name.unwrap_or(""))
        .and_then(|v| v.as_u64())
        .filter(|&n| n <= MAX_OUTPUT_PAIR as u64)
        .unwrap_or(0) as u16
}

/// The widest interface worth offering a pair on: 128 outputs. Well past
/// anything a musician plugs into a laptop, and a ceiling means a number
/// typed into `settings.json` by hand cannot ask the engine to open a
/// stream nothing could deliver.
pub const MAX_OUTPUT_PAIR: u16 = 63;

#[tauri::command]
pub fn set_audio_output_device(
    device_name: Option<String>,
    state: State<SharedState>,
    engine_state: State<EngineState>,
    app_handle: AppHandle,
) {
    // Persist the choice
    use tauri_plugin_store::StoreExt;
    let stored_pair = if let Ok(store) = app_handle.store("settings.json") {
        match &device_name {
            Some(name) => store.set("audioOutputDevice", serde_json::json!(name)),
            None => store.set("audioOutputDevice", serde_json::Value::Null),
        }
        let pairs = store
            .get(OUTPUT_PAIRS_KEY)
            .unwrap_or(serde_json::Value::Null);
        stored_output_pair(&pairs, device_name.as_deref())
    } else {
        0
    };

    let mut engine = engine_state.0.lock().unwrap();
    // The pair this device was last used on, in place BEFORE the restart
    // below — the new stream reads it to decide how many outputs to ask
    // the device for. Plug the interface back in and the click is on 3-4
    // again without anybody touching the dropdown.
    engine.set_output_pair_name_only(stored_pair);
    if let Err(e) = engine.set_device(device_name, state.inner().clone(), app_handle) {
        // Non-fatal, and not the failure report. `set_device` does not wait
        // for the new device — a device that will not open is announced by
        // the audio thread, which stops the transport claiming playback and
        // emits `audio-error` plus a truthful `state-changed`, and leaves the
        // engine startable so the next press of Play re-tries.
        eprintln!("[yames] switching audio output device failed: {e}");
    }
}

/// Move everything the app plays to another pair of the device's outputs.
/// Returns the pair actually in effect, 0-based.
///
/// Remembered against the device it was chosen for, so a musician who takes
/// the laptop to church and plugs the interface in finds the click back on
/// outputs 3-4 without touching anything.
#[tauri::command]
pub fn set_audio_output_pair(
    pair: u16,
    state: State<SharedState>,
    engine_state: State<EngineState>,
    app_handle: AppHandle,
) -> u16 {
    use tauri_plugin_store::StoreExt;
    // The same ceiling `stored_output_pair` reads back through, so a pair
    // that would be ignored on the next launch is refused now rather than
    // persisted and quietly forgotten.
    let pair = pair.min(MAX_OUTPUT_PAIR);
    let device_name = {
        let engine = engine_state.0.lock().unwrap();
        engine.device_name().map(|s| s.to_string())
    };

    if let Ok(store) = app_handle.store("settings.json") {
        let mut pairs = match store.get(OUTPUT_PAIRS_KEY) {
            Some(serde_json::Value::Object(m)) => m,
            // Anything else under the key (a stale scalar from a hand-edited
            // settings file) is replaced rather than argued with.
            _ => serde_json::Map::new(),
        };
        pairs.insert(
            device_name.clone().unwrap_or_default(),
            serde_json::json!(pair),
        );
        store.set(OUTPUT_PAIRS_KEY, serde_json::Value::Object(pairs));
    }

    let mut engine = engine_state.0.lock().unwrap();
    engine.set_output_pair(pair, state.inner().clone(), app_handle)
}

// ---------------------------------------------------------------------------
// Model download management
// ---------------------------------------------------------------------------

use crate::models;

pub struct DownloadState(pub std::sync::Mutex<Option<models::DownloadControl>>);

#[tauri::command]
pub fn get_model_status(app_handle: AppHandle) -> Result<models::ModelStatus, String> {
    models::check_model_status(&app_handle)
}

#[tauri::command]
pub fn write_model_chunk(
    app_handle: AppHandle,
    component: String,
    filename: String,
    data: Vec<u8>,
) -> Result<String, String> {
    models::write_model_file(&app_handle, &component, &filename, &data)
}

#[tauri::command]
pub fn get_models_path(app_handle: AppHandle) -> Result<String, String> {
    models::get_models_path(&app_handle)
}

/// "Remove models" (no `tier`): every model, voices and engine included.
/// With a `tier` (Settings → Coach, per tier): that tier's brain only; the
/// other tier and the voices stay, and the resident model is unloaded only
/// when it may be the one being deleted. With `older_copy` as well: only
/// the older copy of that tier left in the old single place
/// (`TierStatus::older_copy_bytes`); the copy in use is not touched.
#[tauri::command]
pub async fn delete_models(
    app_handle: AppHandle,
    dl_state: State<'_, DownloadState>,
    engine: State<'_, SharedCoachEngine>,
    tier: Option<String>,
    older_copy: Option<bool>,
) -> Result<(), String> {
    if let (Some(tier), Some(true)) = (tier.as_ref(), older_copy) {
        let tier = tier.clone();
        let handle: SharedCoachEngine = engine.inner().clone();
        let app = app_handle.clone();
        return tokio::task::spawn_blocking(move || {
            let _held = models::residency_lock();
            if handle.status().resident() && models::resident_may_be_older_copy(&app) {
                crate::coach::unload_model(&handle)?;
                models::note_resident_brain(None);
            }
            models::delete_older_copy(&app, &tier)
        })
        .await
        .map_err(|e| format!("delete_models join failed: {e}"))?;
    }
    if let Some(tier) = tier {
        // The router's Remove while it is not offered: nothing is stopped,
        // unloaded or removed (review finding 3), as for a tier this build
        // does not know.
        if tier == models::ROUTER_TIER {
            models::refuse_router_unless_offered(models::router_offered())?;
        }
        // A download of this very tier stops first and keeps nothing; one
        // of the other tier runs on.
        {
            let mut guard = dl_state.0.lock().unwrap();
            if guard.as_ref().is_some_and(|c| c.tier.as_deref() == Some(tier.as_str())) {
                if let Some(c) = guard.take() {
                    c.discard.store(true, std::sync::atomic::Ordering::Relaxed);
                    c.cancel.store(true, std::sync::atomic::Ordering::Relaxed);
                }
            }
        }
        let handle: SharedCoachEngine = engine.inner().clone();
        let app = app_handle.clone();
        if tier == models::ROUTER_TIER {
            // The router's Remove (leg c3d3b): the router is unloaded first
            // when it is the resident model (a stock model stays), then its
            // folder goes: the file, its marker, a paused part. Up to about
            // 5 s with an owed warm-up (`coach::unload_model`).
            return tokio::task::spawn_blocking(move || {
                // As Off does (c3d3f review, finding 3): a router load holds
                // the residency lock through its warm-up, so stop it first.
                // Here a resident router is always unloaded, so the warm-ups
                // this stops are owed on the model it removes.
                let off = crate::coach::warm::off_waiting();
                let held = models::residency_lock();
                let router_resident = handle.status().resident()
                    && matches!(handle.status().role(), Some(crate::coach::ModelRole::Router { .. }));
                let unloaded = if router_resident { crate::coach::unload_model(&handle) } else { Ok(()) };
                if router_resident && unloaded.is_ok() {
                    models::note_resident_brain(None);
                }
                let removed = unloaded.and_then(|()| models::delete_router(&app));
                // Off's order: the count goes before the lock does, so a
                // load queued behind this warms as usual.
                drop(off);
                drop(held);
                removed
            })
            .await
            .map_err(|e| format!("delete_models join failed: {e}"))?;
        }
        return tokio::task::spawn_blocking(move || {
            let _held = models::residency_lock();
            if handle.status().resident() && models::resident_may_be(&app, &tier) {
                crate::coach::unload_model(&handle)?;
                models::note_resident_brain(None);
            }
            models::delete_brain_tier(&app, &tier)
        })
        .await
        .map_err(|e| format!("delete_models join failed: {e}"))?;
    }
    // Signal any in-flight download to abort BEFORE wiping the models
    // directory. Otherwise the download thread continues, sees its
    // partial-file destination vanish, and emits a confusing failure
    // event after the UI has already shown "removed". The cancel flag
    // is read at each curl progress tick so the thread bails on the
    // next chunk instead of writing into a deleted tree.
    {
        let mut guard = dl_state.0.lock().unwrap();
        if let Some(control) = guard.take() {
            control.cancel.store(true, std::sync::atomic::Ordering::Relaxed);
        }
    }
    // Drop the resident brain before deleting the file it is mmap'd from.
    // Windows refuses to unlink a mapped file, so the whole "Remove
    // models" failed and the error was swallowed by the caller's
    // `.catch()`; macOS allows the unlink and left the worker happily
    // generating from weights that no longer exist, so the disk space
    // came back but the RAM did not.
    let handle: SharedCoachEngine = engine.inner().clone();
    let app = app_handle.clone();
    tokio::task::spawn_blocking(move || {
        // As Off does (c3d3f review, finding 3): this always unloads, so a
        // router warm-up the residency lock would wait behind is stopped
        // first; the count goes before the lock does.
        let off = crate::coach::warm::off_waiting();
        let held = models::residency_lock();
        let unloaded = crate::coach::unload_model(&handle);
        if unloaded.is_ok() {
            models::note_resident_brain(None);
        }
        let removed = unloaded.and_then(|()| models::delete_models(&app));
        drop(off);
        drop(held);
        removed
    })
    .await
    .map_err(|e| format!("delete_models join failed: {e}"))?
}

#[tauri::command]
pub fn start_model_download(
    app_handle: AppHandle,
    url: String,
    component: String,
    filename: String,
    tier: String,
    dl_state: State<DownloadState>,
) -> Result<u64, String> {
    // Only the pinned file of the tier asked for (`models::pinned_download`).
    models::pinned_download(&component, &tier, &url)?;
    let mut guard = dl_state.0.lock().unwrap();
    // Stop any existing download first. The new one's thread waits for the
    // old one to have exited before it touches a file (one transfer at a
    // time), and the old one's late events are not sent once this exists.
    if let Some(old) = guard.take() {
        old.cancel.store(true, std::sync::atomic::Ordering::Relaxed);
    }
    let control = models::DownloadControl::new(Some(tier.clone()), Some(url.clone()));
    let generation = control.generation;
    *guard = Some(control.clone());
    models::start_download(app_handle, url, component, filename, tier, control);
    Ok(generation)
}

/// Stop the running download. Without `discard` it is a pause: the bytes
/// fetched so far stay and the next start resumes from them. With
/// `discard` it is a cancel: the partial file of `tier` / `url` is removed
/// too, by the download's own thread once curl has stopped when one is
/// running, here when none is (a paused download being cancelled).
#[tauri::command]
pub async fn cancel_model_download(
    app_handle: AppHandle,
    dl_state: State<'_, DownloadState>,
    discard: Option<bool>,
    tier: Option<String>,
    url: Option<String>,
) -> Result<(), String> {
    let discard = discard.unwrap_or(false);
    // Named, only that tier's download is stopped; unnamed (an older
    // caller, the window's strip) whichever runs.
    let asked_at: u64;
    let running = {
        let mut guard = dl_state.0.lock().unwrap();
        // The newest download when Cancel was pressed: a discard below is
        // dropped if a later one (a Resume) has started by the time it runs.
        asked_at = models::current_generation();
        let ours = guard.as_ref().is_some_and(|c| tier.is_none() || c.tier == tier);
        if ours { guard.take() } else { None }.inspect(|control| {
            if discard {
                control.discard.store(true, std::sync::atomic::Ordering::Relaxed);
            }
            control.cancel.store(true, std::sync::atomic::Ordering::Relaxed);
        })
    };
    let same = running
        .as_ref()
        .is_some_and(|c| c.tier == tier && c.url == url);
    if discard && !same {
        if let (Some(tier), Some(url)) = (tier, url) {
            // A paused download whose curl is still stopping holds the part
            // open: wait for it to exit (off the async runtime) before the
            // part is removed, so the removal never races a transfer.
            return tokio::task::spawn_blocking(move || {
                if !models::wait_for_transfers_of(&tier, &url, std::time::Duration::from_secs(30)) {
                    return Err("the download is still stopping; try again in a moment".to_string());
                }
                // Only this Cancel's part: if a Resume started meanwhile the
                // part is that transfer's now, and the discard is dropped.
                models::discard_partial(&app_handle, &tier, &url, asked_at).map(|_| ())
            })
            .await
            .map_err(|e| format!("cancel_model_download join failed: {e}"))?;
        }
    }
    Ok(())
}

// ---------------------------------------------------------------------------
// Coach LLM inference
// ---------------------------------------------------------------------------

/// Load the brain into memory. Idempotent (see `coach::load_model`): the
/// frontend calls it at every session start and it does nothing when the
/// same weights are already resident.
///
/// `async` + `spawn_blocking` because a cold GGUF load is seconds of
/// blocking I/O; running it on the async runtime would stall every other
/// command for that whole window.
#[tauri::command]
pub async fn load_coach_model(
    app_handle: AppHandle,
    engine: State<'_, SharedCoachEngine>,
    tier: Option<String>,
) -> Result<bool, String> {
    // The router (leg c3d3a): the same worker and load path, alone in
    // memory. Offered (`models::ROUTER_OFFERED`): the downloaded, checked
    // file, or a debug build's development override; with none it is "not
    // loaded", like a tier with nothing on disk.
    if tier.as_deref() == Some(models::ROUTER_TIER) {
        // Read before anything this load may wait for (a blocking thread,
        // the residency lock): a Take's cancel that lands meanwhile still
        // stops the warm-up (review M1).
        let warm_since = crate::coach::warm::epoch();
        let Some(router) = models::locate_router(&app_handle)? else {
            return Ok(false);
        };
        let handle: SharedCoachEngine = engine.inner().clone();
        return tokio::task::spawn_blocking(move || {
            models::load_and_record(router.dir.clone(), || {
                crate::coach::load_router(
                    &handle,
                    &router.model,
                    &router.catalogue,
                    "Yames router",
                    warm_since,
                )
            })
        })
        .await
        .map_err(|e| format!("load_coach_model join failed: {e}"))?;
    }
    // The selected tier's own file (both tiers may be on disk); no tier, as
    // older callers send, is the first tier on disk.
    let brain = models::locate_brain(&app_handle, tier.as_deref())?;
    let fallback_name = models::brain_display_name(brain.family.as_deref(), Some(&brain.tier));
    let handle: SharedCoachEngine = engine.inner().clone();
    tokio::task::spawn_blocking(move || {
        // One load at a time, recorded only when it happened.
        models::load_and_record(brain.dir.clone(), || {
            crate::coach::load_model(&handle, &brain.model, brain.family.as_deref(), &fallback_name)
        })
    })
    .await
    .map_err(|e| format!("load_coach_model join failed: {e}"))?
}

/// Drop the resident worker and free its RAM.
///
/// Called when the user turns the brain tier off, before "Remove models"
/// deletes the weights, and by the frontend's idle timer — the model is
/// only meant to be resident while someone is practising.
#[tauri::command]
pub async fn unload_coach_model(engine: State<'_, SharedCoachEngine>) -> Result<(), String> {
    let handle: SharedCoachEngine = engine.inner().clone();
    // Joining the inference thread is a blocking wait; keep it off the
    // async runtime.
    tokio::task::spawn_blocking(move || {
        // Before the residency lock (warm read, F4): a load holds that lock
        // through its router's warm-up (up to 30 s), so the warm-up is
        // stopped now, and no other (the load's exit, a lowered hold) begins
        // until this Off is done. Let go of before the residency lock, so a
        // load queued behind this Off warms as usual. With no router this is
        // one epoch bump under the warm-up's slot lock and nothing else.
        let off = crate::coach::warm::off_waiting();
        let held = models::residency_lock();
        let unloaded = crate::coach::unload_model(&handle);
        if unloaded.is_ok() {
            models::note_resident_brain(None);
        }
        drop(off);
        drop(held);
        unloaded
    })
    .await
    .map_err(|e| format!("unload_coach_model join failed: {e}"))?
}

#[tauri::command]
pub async fn coach_generate(
    engine: State<'_, SharedCoachEngine>,
    kind: crate::coach::GenKind,
    context: String,
) -> Result<String, String> {
    // LLM inference takes ~200-2000ms and the templated fallback can
    // still spend ~1-10ms parsing the context string. Running that on a
    // tokio worker blocks every concurrent async command (boundary IPC,
    // evaluation toggles, audio device polling, …) — the same hazard
    // `tts_speak` already guards against via `spawn_blocking`.
    //
    // `coach::generate` takes the engine mutex only long enough to clone
    // the worker handle and releases it before waiting on the reply, so a
    // generation no longer blocks `get_coach_capabilities` either.
    //
    // The below-normal priority the ROADMAP asks for is not applied
    // here: the LLM path owns a dedicated inference thread that is
    // demoted once at spawn (`coach::llm::LlmWorker`), so this
    // `spawn_blocking` task only marshals a job onto a channel and waits.
    // Demoting the tokio worker per call — what T01 did — was unsound on
    // Linux, where an unprivileged thread cannot raise its nice value back
    // and the "restore" silently left blocking-pool threads demoted.
    let engine_arc: SharedCoachEngine = engine.inner().clone();
    let ctx_owned = context;
    tokio::task::spawn_blocking(move || crate::coach::generate(&engine_arc, kind, &ctx_owned))
        .await
        .map_err(|e| format!("coach_generate join failed: {e}"))?
}

/// One Ask turn (DESIGN 9.4): the caller's static prefix, context,
/// question, optional GBNF grammar and deadline in; `answered`,
/// `truncated`, `deadEnd`, `cancelled`, `timedOut` or `noModel` out. A
/// malformed grammar is an `Err` starting `grammar:`.
/// Blocking like `coach_generate`, for the same reason.
#[tauri::command]
pub async fn coach_ask(
    engine: State<'_, SharedCoachEngine>,
    request: crate::coach::AskRequest,
) -> Result<crate::coach::AskOutcome, String> {
    let engine_arc: SharedCoachEngine = engine.inner().clone();
    tokio::task::spawn_blocking(move || crate::coach::ask(&engine_arc, &request))
        .await
        .map_err(|e| format!("coach_ask join failed: {e}"))?
}

/// Stop the Ask generation with this id, queued or running. True when one
/// was found. Never waits on the worker: it only raises a flag.
#[tauri::command]
pub fn cancel_generation(generation_id: u64) -> bool {
    crate::coach::cancel_generation(generation_id)
}

/// The frontend's hold on background model work (leg c3d3a, review M1): up
/// for the whole of a Take or a Path Session. While it is up no router
/// warm-up starts, and raising it stops one that runs. Lowering it runs a
/// warm-up the resident router is owed (review L3), off the async runtime.
#[tauri::command]
pub async fn set_coach_hold(
    engine: State<'_, SharedCoachEngine>,
    held: bool,
    seq: Option<u64>,
    page: Option<u64>,
) -> Result<(), String> {
    // Numbered by the frontend, per page load: an older message of the same
    // page arriving late is dropped; a new page's always applies.
    match seq {
        Some(seq) => {
            if !crate::coach::warm::hold_at(held, page.unwrap_or(0), seq) {
                return Ok(());
            }
        }
        None => crate::coach::warm::hold(held),
    }
    if held {
        return Ok(());
    }
    // The epoch is read when the blocking task runs, not before it is queued
    // (c3d3h review, finding 1): a load's cancel made while it sat queued
    // no longer stops it before it starts; one made after still does, and
    // that load's exit pays. A hold raised in between still stops it
    // (`begin` reads the hold itself). A lower that meets an earlier lower
    // letting go unpaid waits for it and looks once more (c3d3i read,
    // finding 1), as a load's exit does.
    let handle: SharedCoachEngine = engine.inner().clone();
    tokio::task::spawn_blocking(move || crate::coach::pay_owed_warm_up(&handle).map(|_| ()))
        .await
        .map_err(|e| format!("set_coach_hold join failed: {e}"))?
}

/// Total physical RAM in MB, for the Studio-tier gate (ROADMAP §3: Studio
/// is only offered at ≥ 16 GB). Returns 0 when the platform query fails,
/// which the frontend treats as "unknown — don't block the user".
#[tauri::command]
pub fn get_system_memory_mb() -> u64 {
    crate::models::system_memory_mb()
}

/// Is a real model resident right now?
///
/// `async` and lock-free: this and `get_coach_capabilities` used to be
/// synchronous commands (so they ran on the main thread) that locked
/// `SharedCoachEngine` — the same mutex `load_coach_model` held for a
/// whole multi-gigabyte GGUF load. Opening Settings during a cold load
/// therefore froze the window. Both now read the atomics in
/// `CoachStatus`, which nobody holds.
#[tauri::command]
pub async fn is_coach_loaded(engine: State<'_, SharedCoachEngine>) -> Result<bool, String> {
    Ok(engine.status().resident())
}

/// What the coach can actually do in THIS build, right now.
///
/// Deliberately separate from `ModelStatus` (which only answers "are
/// the weights on disk"). The two together are what the Settings
/// status line needs: weights present + `llm_compiled` + resident tells
/// you whether the user is getting a real brain, a downloaded-but-
/// unusable one, or the template coach.
#[derive(Debug, Clone, serde::Serialize)]
pub struct CoachCapabilities {
    /// Whether the binary was built with the `coach-llm` feature.
    #[serde(rename = "llmCompiled")]
    pub llm_compiled: bool,
    /// Whether a real model is loaded in memory right now.
    #[serde(rename = "modelResident")]
    pub model_resident: bool,
    /// Whether a load is in flight — the UI says "warming up" rather than
    /// claiming either state.
    pub loading: bool,
    /// Compile-time llama.cpp backend: metal / vulkan / cpu / none.
    pub backend: String,
    /// Display name of the resident model, from GGUF metadata
    /// ("Qwen3 4B"). Null when nothing is resident. This used to be the
    /// file name the downloader wrote, so the status line read
    /// "model.bin on vulkan".
    #[serde(rename = "modelName")]
    pub model_name: Option<String>,
    /// Why the last load did not produce a resident model — legacy
    /// weights, nothing downloaded, no LLM in this build. Null when the
    /// last load succeeded or none has been attempted.
    #[serde(rename = "loadError")]
    pub load_error: Option<String>,
    /// Weights are on disk (mirrors `ModelStatus.brainReady`, included so
    /// the status line needs one round trip rather than two).
    #[serde(rename = "brainDownloaded")]
    pub brain_downloaded: bool,
    /// Tier gates, computed against real reported RAM (see
    /// `models::recommendations`).
    #[serde(rename = "studioRecommended")]
    pub studio_recommended: bool,
    #[serde(rename = "standardRecommended")]
    pub standard_recommended: bool,
    #[serde(rename = "brainUpdateRecommended")]
    pub brain_update_recommended: bool,
    /// Whether live mid-session tips actually reach the model (T04b).
    ///
    /// Not derivable from `backend` on the UI side: that is the
    /// compile-time feature string, so it reads "vulkan" on a machine
    /// with no usable GPU as well. This is the routing decision itself,
    /// measured, so Settings cannot claim something the coach does not do.
    #[serde(rename = "tipsUseModel")]
    pub tips_use_model: bool,
    /// Measured median rephrase round-trip in ms; null until the model has
    /// been asked for one.
    #[serde(rename = "rephraseP50Ms")]
    pub rephrase_p50_ms: Option<u32>,
    /// What the resident model is: "stock" (Standard, Studio), "router"
    /// (asked only for Ask's choice, `coach::model_may`), or null with
    /// nothing resident.
    #[serde(rename = "modelRole")]
    pub model_role: Option<&'static str>,
    /// The tool catalogue version the resident router learnt; null unless
    /// the router is resident.
    #[serde(rename = "routerCatalogue")]
    pub router_catalogue: Option<String>,
    /// The resident router's warm-up is owed: it is resident but not asked,
    /// and the option does not read "ready" (c3d3b's row) until it is warm.
    #[serde(rename = "routerCold")]
    pub router_cold: bool,
    /// Where the resident model's layers went at its load (leg cpuchk):
    /// "gpu" (every layer), "mixed", "cpu", or null with nothing resident.
    /// Unlike `backend`, a Vulkan build that found no GPU, or runs with
    /// `YAMES_LLM_GPU_LAYERS=0`, reads "cpu" here.
    #[serde(rename = "modelDevice")]
    pub model_device: Option<&'static str>,
}

/// Lock-free — see `is_coach_loaded`. The disk half reuses
/// `check_model_status` rather than paying a second `fs::metadata` on the
/// brain file.
#[tauri::command]
pub async fn get_coach_capabilities(
    app_handle: AppHandle,
    engine: State<'_, SharedCoachEngine>,
) -> Result<CoachCapabilities, String> {
    let status = engine.status();
    let disk = models::check_model_status(&app_handle)?;
    let role = status.role();

    Ok(CoachCapabilities {
        llm_compiled: crate::coach::llm_compiled(),
        model_resident: status.resident(),
        loading: status.loading(),
        backend: crate::coach::backend_name().to_string(),
        model_name: status.model_name(),
        load_error: status.last_error(),
        brain_downloaded: disk.brain_ready,
        studio_recommended: disk.studio_recommended,
        standard_recommended: disk.standard_recommended,
        brain_update_recommended: disk.brain_update_recommended,
        tips_use_model: crate::coach::tips_use_model(status),
        rephrase_p50_ms: crate::coach::rephrase_p50_ms(),
        model_role: role.as_ref().map(crate::coach::ModelRole::wire),
        router_catalogue: role
            .as_ref()
            .and_then(crate::coach::ModelRole::router_catalogue)
            .map(str::to_string),
        router_cold: status.router_cold(),
        model_device: status.device().map(crate::coach::ModelDevice::wire),
    })
}

// ---------------------------------------------------------------------------
// TTS
// ---------------------------------------------------------------------------

#[tauri::command]
pub async fn tts_speak(
    app_handle: AppHandle,
    tts: State<'_, SharedTts>,
    tts_active: State<'_, SharedTtsActive>,
    state: State<'_, SharedState>,
    dim_state: State<'_, SharedTtsDim>,
    engine_state: State<'_, EngineState>,
    text: String,
    dim: Option<bool>,
) -> Result<(), String> {
    // `dim: false` (the Session's boundary voice) skips both halves of the
    // dim below; omitted, as every other caller does, it dims as before.
    let dims = crate::tts::speak_dims(dim);
    // Interrupt any in-flight speech BEFORE we dim — a duplicate dim
    // entry from a rapid-fire click would still be counted on
    // dim_exit, leaving the metronome stuck quiet. Cancelling here
    // also covers the per-voice-preview click pattern the user asked
    // for: clicking another voice should stop the current one.
    // The generation this speak owns, taken under the cancel's own lock:
    // a `tts_stop` from here on (even during the device wait below)
    // cancels this speak.
    let my_gen = crate::tts::cancel_active_speech(tts_active.inner());

    // Dim metronome volume during speech (temporary, not persisted).
    //
    // Nested-dim safety: two TTS calls can land concurrently (e.g.
    // greeting paraphrase still talking when the first coach-tip
    // fires). Without coordination, the second call would capture the
    // already-dimmed volume as its "original" and the restored volume
    // would end up stuck at ~15% of the user's real setting. The
    // `dim_enter` helper records the original ONCE on the outermost
    // dim and tells us when to skip the AppState write; the
    // symmetric `dim_exit` below only triggers a restore when the
    // counter drains to zero. Pure helpers live in `tts.rs` so the
    // invariants are unit-tested.
    if dims {
        let mut dim = dim_state.lock().unwrap();
        // Hold the state lock across the read-then-conditional-write so
        // a concurrent `set_volume` (e.g. the user dragging the volume
        // slider mid-greeting) can't land between the "live_volume" read
        // and the dim write — that would let dim_enter capture a stale
        // "original" and `dim_exit` later restore over the user's new
        // value. Acquiring `dim` first keeps the lock order consistent
        // with `dim_exit` below; `set_volume` only takes `state` so no
        // dim/state cross-deadlock is possible.
        let mut s = state.lock().unwrap();
        if let Some(target) = crate::tts::dim_enter(&mut dim, s.volume) {
            s.volume = target;
        }
    }

    // Snapshot the engine state ONCE up front so the heavy subprocess
    // work can run without holding the engine mutex. Pre-fix, holding
    // the engine lock for the full ~1-5s speak() serialized every
    // concurrent `tts_speak` — clicking Voice B while Voice A was
    // playing would queue behind A's speech instead of interrupting
    // it. The active-state cancellation above gives us the interrupt
    // semantic; releasing the lock here lets the new call actually
    // proceed concurrently to do the cancelling.
    let snapshot = {
        let engine = tts.lock().map_err(|e| format!("Lock failed: {e}"))?;
        engine.snapshot()
    }
    .ok_or_else(|| "Models directory not set".to_string())?;

    // Speech plays through the metronome engine's OWN stream — same
    // device, same pair of outputs, same mixer as the click. Otherwise a
    // user on a USB interface hears the click in their monitors and the
    // coach in their laptop speakers, and a drummer who has put the click
    // on outputs 3-4 hears the coach in the v-drums. See `speech_out`.
    //
    // Getting the device opening here is deliberate: the coach greets a
    // musician who has not pressed Play yet, and there would be no stream
    // for the line to come out of. `start_audio_thread` is a no-op when
    // one is already running, which is the usual case.
    //
    // The lock is held for the SPAWN and nothing else. Waiting for the
    // device under it would queue every synchronous Tauri command — Play,
    // the tempo, the output pair — behind up to two seconds of device
    // open, on the main thread, which is a frozen window and exactly what
    // `MetronomeEngine::start` refuses to do. The wait happens on the
    // blocking thread below, on a handle that needs no lock at all.
    let speech_slots = {
        let mut engine = engine_state.0.lock().unwrap();
        if let Err(e) = engine.start_audio_thread(state.inner().clone(), app_handle.clone()) {
            eprintln!("[yames] the coach has nowhere to speak from: {e}");
        }
        // AFTER the spawn: `start_audio_thread` installs a fresh `alive`,
        // and a handle taken before it would be watching a dead thread.
        engine.speech_slots()
    };

    let tts_active_arc: SharedTtsActive = tts_active.inner().clone();
    let text_owned = text;
    let app_handle_for_emit = app_handle.clone();
    // Push subprocess I/O onto tokio's blocking pool so async workers
    // stay free for boundary IPC, evaluation toggles, settings, etc.
    let join_result = tokio::task::spawn_blocking(move || {
        let mut snapshot = snapshot;
        snapshot.speech = speech_slots.wait_for_stream();
        if snapshot.speech.is_none() {
            // No stream, so no speech — and this returns rather than
            // running Piper for a line nobody can hear. An `Err` here
            // still reaches the tail below, which emits
            // `tts-speech-ended` and unwinds the dim: the metronome must
            // not be left quiet because the device would not open. The
            // audio thread has already said what went wrong through
            // `audio-error`.
            return Err("the audio output device is not available, so there is                         nowhere for the coach to speak"
                .to_string());
        }
        crate::tts::speak_standalone(&snapshot, &text_owned, &tts_active_arc, my_gen, || {
            let _ = app_handle_for_emit.emit("tts-speech-started", ());
        })
    })
    .await;

    // `tts-speech-ended` fires for EVERY exit path of speak_standalone:
    // natural completion, user-driven interrupt (another voice click /
    // `tts_stop`), and Piper/afplay errors that bubbled up. The Settings
    // voice-preview UI uses this to clear its "speaking" indicator at
    // the EXACT moment audio actually stops, instead of a coarse 3.5 s
    // timer that drifted on long/short lines and never honoured
    // interrupts. Emit BEFORE we unwind the dim so the indicator clears
    // in lock-step with the audible end of speech — the spawn_blocking
    // join error path also gets a clean ended event, so the frontend
    // pending-counter never gets stuck above zero. Each `tts_speak`
    // call produces exactly one `tts-speech-ended`, so the counter can
    // be incremented per click and decremented per event.
    let _ = app_handle.emit("tts-speech-ended", ());

    // Restore original volume only when this is the outermost dim
    // releasing. Inner dims are no-ops on restore so a concurrent
    // greeting+tip doesn't stomp on the user-visible value mid-speech.
    // Same dim-then-state lock order as the entry block above keeps the
    // capture/restore symmetrical and consistent.
    if dims {
        let mut dim = dim_state.lock().unwrap();
        if let Some(orig) = crate::tts::dim_exit(&mut dim) {
            state.lock().unwrap().volume = orig;
        }
    }

    join_result.map_err(|e| format!("TTS task join failed: {e}"))?
}

/// Cancel any in-flight TTS speech. Used by the Settings voice-preview
/// path so clicking a second voice cuts off the first one's audio
/// instead of queueing behind it. Idempotent — a no-op when nothing
/// is currently speaking.
///
/// Sync on purpose: the generation bump runs in IPC arrival order, so a
/// stop sent just before a speak (the Settings preview sends both in one
/// tick) can never land after the speak's own cancel and silence it. Only
/// the kill of Piper (a `taskkill` process on Windows) leaves the main
/// thread, on a detached thread of its own.
#[tauri::command]
pub fn tts_stop(tts_active: State<'_, SharedTtsActive>) {
    crate::tts::cancel_active_speech_deferred_kill(tts_active.inner());
}

#[tauri::command]
pub fn tts_set_voice(tts: State<'_, SharedTts>, voice: String) {
    if let Ok(mut engine) = tts.lock() {
        engine.set_voice(&voice);
    }
}

/// Set the coach voice playback volume (0.0..=1.0). Stored on the TtsEngine
/// and scaled into the next utterance as it is decoded, before the buffer
/// ever reaches the audio callback — so the click pays nothing for it. It
/// was `afplay -v`, then rodio's `Sink` gain; see `speech_out`.
#[tauri::command]
pub fn tts_set_volume(tts: State<'_, SharedTts>, volume: f32) {
    if let Ok(mut engine) = tts.lock() {
        engine.set_volume(volume);
    }
}

#[tauri::command]
pub fn tts_list_voices(tts: State<'_, SharedTts>) -> Vec<(String, String)> {
    tts.lock()
        .map(|e| e.list_available_voices())
        .unwrap_or_default()
}

/// Per-voice readiness for the Settings UI — the JS layer renders the
/// download button when `engineMissing` OR `onnxMissing` OR `corrupted`,
/// so the user can repair a single voice without nuking the brain.
#[tauri::command]
pub fn tts_voice_diagnostics(tts: State<'_, SharedTts>) -> Vec<crate::tts::VoiceDiagnostic> {
    tts.lock()
        .map(|e| e.list_voice_diagnostics())
        .unwrap_or_default()
}

/// Repair-download a single voice. Re-installs the Piper engine if
/// it's missing or partial (the dylib-missing case) AND fetches that
/// voice's `.onnx` + `.onnx.json` sidecar. The frontend wires the
/// per-voice "Download" buttons in `CoachSettingsSection` to this
/// command, so a single missing/corrupted voice can be fixed without
/// re-downloading the whole brain.
///
/// Emits the same `model-download-progress` / `model-download-complete`
/// events as `start_model_download` so the existing download UI works
/// unchanged. `tier` is omitted from the complete event so the
/// frontend's "tier completed" branch doesn't false-fire — repairs
/// don't change the active brain tier.
#[tauri::command]
pub fn start_voice_repair(
    app_handle: AppHandle,
    voice_id: String,
    dl_state: State<DownloadState>,
) -> Result<(), String> {
    let mut guard = dl_state.0.lock().unwrap();
    if let Some(old) = guard.take() {
        old.cancel.store(true, std::sync::atomic::Ordering::Relaxed);
    }
    let control = models::DownloadControl::new(None, None);
    *guard = Some(control.clone());
    models::start_voice_repair(app_handle, voice_id, control);
    Ok(())
}

/// Called by the frontend after React has fully mounted.
///
/// This is the authoritative moment to show the main window: macOS
/// NSWindowRestoration and any other async OS window-management has
/// long settled by the time the JS runtime has booted and React has
/// committed its first render. We re-read the saved position from the
/// store and call set_position() + show() in one shot, so the window
/// appears exactly where the user left it with no visible jump.
#[cfg(desktop)]
#[tauri::command]
pub fn app_ready(app_handle: AppHandle) {
    use tauri_plugin_store::StoreExt;

    let store = match app_handle.store("settings.json") {
        Ok(s) => s,
        Err(_) => return,
    };

    // Only show the main window if that's what was last active — or if
    // nothing has been active yet (see `resolve_startup_window`).
    let last_window = resolve_startup_window(
        store
            .get("lastWindow")
            .and_then(|v| v.as_str().map(String::from))
            .as_deref(),
    );

    if last_window != "main" {
        return;
    }

    let main_win = match app_handle.get_webview_window("main") {
        Some(w) => w,
        None => return,
    };

    // Re-apply the saved position. By this point macOS restoration has
    // settled, so this call is the last word on where the window sits.
    if let Some(pos) = store.get("window_position_main") {
        let x = pos.get("x").and_then(|v| v.as_i64()).unwrap_or(0) as i32;
        let y = pos.get("y").and_then(|v| v.as_i64()).unwrap_or(0) as i32;
        if crate::is_position_visible(x, y, &main_win) {
            let _ = main_win.set_position(tauri::PhysicalPosition::new(x, y));
        } else {
            let _ = main_win.center();
        }
    } else {
        let _ = main_win.center();
    }

    let _ = main_win.show();
    let _ = main_win.set_focus();
}

// ---------------------------------------------------------------------------
// Jam (plans/JAM_MODE.md, plans/tasks/jam/BRIEF.md)
// ---------------------------------------------------------------------------

/// Hand the engine a band, or `null` to take it away and play the plain
/// click again.
///
/// The config is validated and compiled into a lookup table here, on the
/// command thread, and swapped into the engine behind an `Arc`. Nothing
/// about a jam reaches `AppState`: the UI owns the jam *record* — it lives
/// in the store beside presets and setlists — and the engine holds only the
/// table it plays. So there is no `state-changed` emit and nothing to
/// persist here.
///
/// A config that does not check out is rejected whole, with a message the
/// caller can show. A half-applied groove is worse than no groove.
///
/// The caller is responsible for having ALREADY set the engine's subdivision
/// to `ticksPerBeat` and its beat groups to `[beatsPerBar]`. The engine
/// checks the product against its own bar on every tick and plays the click
/// when they disagree, rather than guessing which column is which.
///
/// Compiling renders four bars of the band to find out how loud it is, and
/// the UI calls this four to six times a chorus to keep the bass a bar
/// ahead. `JamGainState` remembers the measurements so those sends do not
/// each pay for one — see `JamGainCache` in `jam.rs`.
/// A kit of the musician's own samples is decoded HERE too, on this thread,
/// before the table is compiled — and cached by folder, file mtimes and
/// output rate, so only the first send of a jam pays for it. It travels
/// inside the `Arc<JamTable>`, which is what makes the drums and the
/// samples behind them one thing the audio thread can swap and retire
/// together; see `JamTable::custom` in `jam.rs`.
///
/// **`async`, and the work is on a blocking thread — the reverse of what this
/// said until 2026-09-16.** A synchronous `#[tauri::command]` runs on the main
/// thread, the one that draws the window, and the argument for keeping it
/// there was that the work was "tens of milliseconds, once per folder". That
/// stopped being true when the kits, the percussion and the melodic voices
/// became recordings: one send now decodes a recorded kit (~19 MB, ~82 files),
/// the percussion set, pitch-shifts every semitone of a bass and a keys voice,
/// renders four bars to measure the band, and on the very first send builds the
/// reference `SoundBank` (530-720 ms in release on its own). The owner saw the
/// macOS beachball on opening Jam and on every voice or kit change.
///
/// The other half of the old argument — that the main thread is what keeps
/// the sends in order — is now kept by the UI instead: every jam command
/// goes through one queue in `ipc.ts` (`jamQueue`), which waits for each to
/// finish before sending the next and collapses a run of waiting `set_jam`s to
/// the newest. So no two of these ever build at once, and last bar's bass can
/// never land on top of this bar's.
///
/// The dialog next door is async for a different reason — it deadlocks —
/// but it is the same shape.
#[tauri::command]
pub async fn set_jam(
    app_handle: AppHandle,
    config: Option<crate::jam::JamConfig>,
) -> Result<(), String> {
    tokio::task::spawn_blocking(move || build_and_install_jam(&app_handle, config))
        .await
        .map_err(|e| format!("set_jam join failed: {e}"))?
}

/// The rate a jam should be built at.
///
/// The running stream's rate when there is one. Before Play there is none,
/// and this used to fall back to [`crate::engine::JAM_REFERENCE_SR`] — so on
/// a 44 100 device every kit and voice was built once at 48 000 on opening
/// the jam and again at 44 100 on the first Play. Now the device is asked
/// what it WILL open at (`probe_output_rate`), which is the rate the stream
/// takes, so the first build is the one that plays. The reference rate is
/// left for a machine with no output at all.
///
/// The device name is copied out and the lock dropped before the device is
/// asked: a device query can take a while, and the metronome's own commands
/// take this lock on the main thread.
fn jam_rate(app_handle: &AppHandle) -> u32 {
    let (running, device) = {
        let engine = app_handle.state::<EngineState>();
        let engine = engine.0.lock().unwrap();
        (engine.output_sample_rate(), engine.device_name().map(str::to_owned))
    };
    running
        .or_else(|| crate::engine::probe_output_rate(device.as_deref()))
        .unwrap_or(crate::engine::JAM_REFERENCE_SR)
}

/// The sounds a jam is made of: its drums, its percussion and its voices.
type JamSounds = (
    std::sync::Arc<crate::kit::KitBank>,
    Option<std::sync::Arc<crate::kit::KitBank>>,
    crate::jam::JamVoices,
);

/// Every sound a jam needs, out of the caches, at `rate`: the drums (with
/// the built-in kit behind a folder), the percussion set, the bass and the
/// keys. Shared by `set_jam`, which plays them, and `warm_jam`, which only
/// wants them decoded before anybody asks.
fn jam_sounds(
    app_handle: &AppHandle,
    cfg: &crate::jam::JamConfig,
    rate: u32,
) -> Result<JamSounds, String> {
    let jam_kit = app_handle.state::<JamKitState>();
    let jam_voices = app_handle.state::<JamVoiceState>();
    // WHICH DRUMS, DECODED AT THE RATE THE DEVICE IS RUNNING AT.
    //
    // Every kit goes through this now, not only a folder the
    // musician chose: the shipped kits moved out of the audio
    // thread's `SoundBank` and into `sounds/kits/<kit>/`, because a
    // recorded kit is a hundred and thirty-two files and decoding
    // every kit the app ships on every device change would be most
    // of a second of start-up for drums nobody asked for. The cache
    // makes all but the first send of a jam a stat and an `Arc`
    // clone — see `KitCache` in `kit.rs`.
    let bank = {
        let shipped = crate::engine::JamKit::from_name(&cfg.kit).0;
        match cfg.custom_kit {
            // A FOLDER IS A KIT WITH A KIT BEHIND IT. A voice the
            // musician's folder does not hold comes from the built-in
            // kit the jam names, so a folder with nothing but a kick
            // and a snare in it is a real kit with a borrowed hat
            // rather than a band with two drums
            // (`plans/JAM_UX_DECISIONS.md` B3). Merged here, on the
            // command thread, into ONE bank — the audio thread reads
            // one kit and never asks which half a drum came from.
            Some(ref k) => {
                let own = jam_kit.0.get_or_load(std::path::Path::new(&k.dir), rate)?;
                let behind = jam_kit.0.shipped(shipped, rate)?;
                crate::kit::with_fallback(&own, &behind)
            }
            None => jam_kit.0.shipped(shipped, rate)?,
        }
    };
    // AND WHICH BASS AND WHICH KEYS, at the same rate and through
    // the same shape of cache. A voice whose folder ships plays the
    // recording; one whose folder does not — and `synth`, `organ`,
    // `clav` and `pad`, which are synthesisers in real life — plays
    // the recipe it always has. Resolved here, on the command
    // thread, so the audio thread receives notes rather than a
    // decision.
    // AND THE PERCUSSIONIST, at the same rate and out of the same
    // cache. One set, played under every drum kit — a percussionist
    // is not a drum kit, and choosing Brushes does not choose a
    // different cowbell. `None` when the app ships no set, which is
    // a checkout without `sounds/perc` and is every percussion lane
    // silent rather than a jam that will not load.
    let perc = match crate::kit::perc_count() {
        0 => None,
        _ => match jam_kit.0.perc(0, rate) {
            Ok(set) => Some(set),
            // A sentence on the console and a band with no shaker.
            // The percussionist is a layer over a band that works
            // without one, so a set that will not decode must not
            // take the drummer down with it.
            Err(e) => {
                eprintln!("[perc] the shipped percussion set did not decode: {e}");
                None
            }
        },
    };
    let voices = crate::jam::resolve_voices(cfg, &jam_voices.0, rate)?;
    Ok((bank, perc, voices))
}

/// `set_jam`'s body, on a blocking thread. Everything that decodes, resamples
/// or renders happens here, and the engine's lock is only taken for the
/// moments that need it: reading the device, and swapping the table in.
fn build_and_install_jam(
    app_handle: &AppHandle,
    config: Option<crate::jam::JamConfig>,
) -> Result<(), String> {
    let table = match config {
        Some(ref cfg) => {
            let rate = jam_rate(app_handle);
            let (bank, perc, voices) = jam_sounds(app_handle, cfg, rate)?;
            let jam_gain = app_handle.state::<JamGainState>();
            Some(std::sync::Arc::new(crate::jam::compile_with(
                cfg, &jam_gain.0, bank, perc, voices,
            )?))
        }
        None => None,
    };
    {
        let engine = app_handle.state::<EngineState>();
        let engine = engine.0.lock().unwrap();
        // ONE MODE AT A TIME. Starting a jam stops a song, which is what
        // "Songs is its own engine mode beside the jam" has to mean on this
        // side: the callback already prefers the song's table when both are
        // loaded, so a band arriving over the top of a song would be a band
        // nobody can hear and a piece nobody asked for.
        //
        // Only when a band actually arrives. `set_jam(null)` is the UI taking
        // the band away, which happens on leaving the Jam tab, and that must
        // not take a song with it.
        if table.is_some() && engine.song_loaded() {
            engine.set_song_table(None);
            eprintln!("[song] a jam started, so the song was unloaded");
            let _ = app_handle.emit("song-dropped", ());
        }
        engine.set_jam_table(table);
    }
    #[cfg(mobile)]
    schedule_retired_drain(app_handle);
    Ok(())
}

/// THE BAND YOU JUST REPLACED, FREED NOW RATHER THAN AT THE NEXT SEND.
///
/// The callback does not drop a table it is told to stop reading — it hands
/// it back through the retirement slot, and `JamHandoff::set` empties that
/// slot on its way IN. So a table is freed one send late, which while the
/// band is playing is one bar and costs nothing: the bar-ahead handshake
/// sends four to six times a chorus.
///
/// **Stopped, the next send may never come.** Loading a jam, looking at it,
/// and loading another left the first band — a kit, a percussion set, a bass
/// and a keys voice, and on the Pixel 6 AVD a hundred and fifty megabytes —
/// parked in a slot nothing was going to drain. On a laptop that is a number
/// nobody notices. On a phone it is the whole point of M10.
///
/// So: a phone, stopped, spawns one short-lived thread that waits for the
/// callback to hand the table over and frees it there. Not on the audio
/// thread, not on the main thread, and not on the command thread either —
/// `set_jam` is awaited by the UI's jam queue and a hand on the bass fader
/// sends thirty a second, which is why this waits somewhere else and why
/// only one is ever in flight.
#[cfg(mobile)]
fn schedule_retired_drain(app_handle: &AppHandle) {
    use std::sync::atomic::{AtomicBool, Ordering};
    static SCHEDULED: AtomicBool = AtomicBool::new(false);

    let (running, handoff) = {
        let state = app_handle.state::<EngineState>();
        let Ok(engine) = state.0.lock() else { return };
        (engine.is_running(), engine.jam_handoff())
    };
    // Playing: the next bar line drains it, sooner than this thread would.
    if running {
        return;
    }
    if SCHEDULED.swap(true, Ordering::AcqRel) {
        return;
    }
    std::thread::spawn(move || {
        // Long enough for the callback to notice the new generation and hand
        // the old table over. At 512 frames that is eleven milliseconds.
        std::thread::sleep(std::time::Duration::from_millis(200));
        handoff.drain_retired();
        // Only now may another send schedule one, and the second pass covers
        // a send that landed inside this thread's own window — a hand on a
        // fader sends thirty a second and the last of them must not be the
        // one left holding a band.
        SCHEDULED.store(false, Ordering::Release);
        std::thread::sleep(std::time::Duration::from_millis(400));
        handoff.drain_retired();
    });
}

/// GIVE THE PHONE ITS MEMORY BACK WHEN NOBODY IS LISTENING.
///
/// A decoded band is tens of megabytes of `f32` and it lives for as long as
/// something holds it: the loaded `JamTable` the audio thread reads, and the
/// two caches `set_jam` fills. On a laptop that is free. On a phone it is
/// what decides whether the app is still there when the musician comes back
/// to it — Android kills the biggest backgrounded process first, and M08
/// measured 455 MB (M10).
///
/// So: the app calls this when it has been in the background and stopped
/// long enough to mean it, and gets `true` back if the band was let go.
///
/// **Never while the band is playing.** The transport is checked under the
/// engine's own lock and the table is taken away under the same lock, so
/// there is no moment where Play lands between the check and the clear.
///
/// **And never a free on the audio thread.** Three owners let go, all of
/// them here, on this blocking thread:
///
/// 1. `set_jam_table(None)` drops the table the command side was holding —
///    `JamHandoff::set` does that behind its own mutex, on the caller.
/// 2. The copy the callback was holding is handed back rather than dropped
///    (`JamRetirement::retire`), and `drain_retired` frees it here. The wait
///    is for the callback to notice the generation bump; at 512 frames that
///    is eleven milliseconds and this allows fifteen times that.
/// 3. The caches' own `Arc`s go last, because until the two above have let
///    go they are not the last reference to anything.
///
/// Desktop does nothing and says so: `IS_MOBILE` is false, no caller exists
/// there, and a laptop's 455 MB is 455 MB it has.
#[tauri::command]
pub async fn release_jam_sounds(app_handle: AppHandle) -> Result<bool, String> {
    release_jam_sounds_impl(app_handle).await
}

#[cfg(not(mobile))]
async fn release_jam_sounds_impl(_app_handle: AppHandle) -> Result<bool, String> {
    Ok(false)
}

#[cfg(mobile)]
async fn release_jam_sounds_impl(app_handle: AppHandle) -> Result<bool, String> {
    tokio::task::spawn_blocking(move || {
        let handoff = {
            let state = app_handle.state::<EngineState>();
            let engine = state.0.lock().map_err(|_| "the engine is unavailable".to_string())?;
            if engine.is_running() {
                return Ok(false);
            }
            engine.set_jam_table(None);
            engine.jam_handoff()
        };
        // Long enough for the callback to pick up the empty slot and hand its
        // own copy back. If no stream is open there is nothing to hand back
        // and this is only a pause.
        std::thread::sleep(std::time::Duration::from_millis(160));
        handoff.drain_retired();
        let kits = app_handle.state::<JamKitState>();
        let voices = app_handle.state::<JamVoiceState>();
        let (k, v) = (kits.0.len(), voices.0.len());
        kits.0.clear();
        voices.0.clear();
        eprintln!("[jam] the band was let go: {k} kit decode(s), {v} voice bank(s)");
        Ok(true)
    })
    .await
    .map_err(|e| format!("release_jam_sounds join failed: {e}"))?
}

// ---------------------------------------------------------------------------
// Songs — the imported piece the engine plays
// ---------------------------------------------------------------------------

/// Load a song: its transport, and the file's own rhythm section.
///
/// The transport and the backing are compiled here, on a blocking thread,
/// into the sample-indexed tables the callback walks — see `song.rs` for what
/// that means and why. Nothing about a song reaches `AppState`: the UI owns
/// the imported FILE, and the engine holds only the tables it plays, exactly
/// as it does for a jam.
///
/// **Starting a song stops the others.** The band is taken away, a running
/// drill is stopped, and a count-in the metronome had armed is spent: a song
/// carries its own count-in, at its own tempo and in its own meter, and two
/// of them running at once would be two clicks disagreeing about where the
/// downbeat is.
///
/// `async`, with the work on a blocking thread, for the reason `set_jam` is:
/// this decodes a kit, a percussion set and two melodic banks — tens of
/// megabytes at the device's rate — and a synchronous command runs on the
/// thread that draws the window.
#[tauri::command]
pub async fn load_song(
    app_handle: AppHandle,
    transport: crate::song::SongTransport,
    backing: Option<crate::song::SongBacking>,
    preserve_timed_position: Option<bool>,
) -> Result<SongLoaded, String> {
    tokio::task::spawn_blocking(move || {
        let loaded = build_and_install_song(&app_handle, &transport, backing.as_ref(), preserve_timed_position == Some(true))?;
        // Kept for `set_song_range`, and only once the compile succeeded: a
        // transport that would not build is not one to rebuild later.
        *app_handle
            .state::<SongSourceState>()
            .0
            .lock()
            .unwrap_or_else(|e| e.into_inner()) = Some(SongSource { transport, backing });
        Ok(loaded)
    })
    .await
    .map_err(|e| format!("load_song join failed: {e}"))?
}

/// What a song turned out to be, once it was compiled.
///
/// Reported so a file that came out thin is visible rather than mysterious —
/// a drum track written for a General MIDI set this band has no voice for is
/// the common case, and a player whose hand claps and splash cymbals silently
/// vanished deserves to be told rather than left wondering what they imported.
#[derive(Debug, Clone, serde::Serialize)]
pub struct SongLoaded {
    /// How many bars the range plays.
    pub bars: u32,
    /// How long one pass lasts, in milliseconds at the chosen speed.
    #[serde(rename = "passMs")]
    pub pass_ms: u64,
    /// How many backing notes play.
    #[serde(rename = "playedNotes")]
    pub played_notes: u32,
    /// And how many named something this band has no voice for.
    #[serde(rename = "droppedNotes")]
    pub dropped_notes: u32,
    /// How many of them the General MIDI synthesiser plays — the guitars,
    /// the horns, the strings and the player's own guide part.
    #[serde(rename = "synthNotes")]
    pub synth_notes: u32,
}

/// Compile a song at the rate the device is running at and hand it over.
fn build_and_install_song(
    app_handle: &AppHandle,
    transport: &crate::song::SongTransport,
    backing: Option<&crate::song::SongBacking>,
    preserve_timed_position: bool,
) -> Result<SongLoaded, String> {
    let rate = jam_rate(app_handle);
    // The click's resolution while the song plays. The app's own, taken here
    // on the command thread: the ticks are a table, so changing it is a
    // recompile rather than a field the callback reads.
    let subdivision = {
        let s = app_handle.state::<SharedState>();
        let s = s.lock().unwrap();
        s.subdivision.max(1) as u32
    };
    let sounds = song_sounds(app_handle, rate)?;
    let table = crate::song::compile(transport, backing, sounds, rate, subdivision)?;
    let loaded = SongLoaded {
        bars: table.bars().len() as u32,
        pass_ms: table.pass_samples() * 1000 / rate.max(1) as u64,
        played_notes: table.played_notes,
        dropped_notes: table.dropped_notes,
        synth_notes: table.synth_notes,
    };

    // ---- The guitars, and the thread that makes them ----
    //
    // Started BEFORE the table is installed, so the thread is up when the
    // callback first asks. That is all it buys: it does NOT give the ring a
    // lead. Nothing may be rendered until the callback has drained for the
    // current epoch, and the callback only does that on a buffer where the
    // song is PLAYING (`ready` runs after the transport gate) — so a song
    // installed while stopped has an empty ring when Play is pressed. On that
    // first buffer, and on the first buffer after every seek, the synth is
    // silent; the renderer then begins at the playhead that buffer published,
    // and the next buffer skips forward to where it has got to. The first
    // 10-20 ms of the guitars at the landing point — the pick attack — is not
    // heard (W38 item 5). Starting it is not fatal: a song
    // whose synthesiser would not start is a song with its drums and its bass,
    // which is what it had before W28, and that is better than a song that
    // will not load.
    let table = std::sync::Arc::new(table);
    let synth = app_handle.state::<SongSynthState>();
    {
        // The mix the engine is already holding, so a band the player turned
        // down stays turned down across a range change.
        let gains = app_handle
            .state::<EngineState>()
            .0
            .lock()
            .unwrap()
            .song_mix();
        if let (Some(ring), Some(score)) = (table.synth(), table.synth_score.clone()) {
            for (n, gain) in gains.tracks.iter().enumerate() {
                ring.set_gain(n, *gain);
            }
            match synth.font().and_then(|font| {
                crate::synth::SynthPlayer::start(
                    std::sync::Arc::clone(ring),
                    score,
                    font,
                    rate,
                )
            }) {
                Ok(player) => {
                    // The old one is stopped and joined here, on the command
                    // thread, which is the only place a join belongs.
                    *synth.player.lock().unwrap_or_else(|e| e.into_inner()) = Some(player);
                }
                Err(e) => {
                    eprintln!("[song] {e}; the song plays without its synthesised parts");
                    *synth.player.lock().unwrap_or_else(|e| e.into_inner()) = None;
                }
            }
        } else {
            *synth.player.lock().unwrap_or_else(|e| e.into_inner()) = None;
        }
    }

    {
        let engine = app_handle.state::<EngineState>();
        let engine = engine.0.lock().unwrap();
        // The band goes before the song arrives, not after: for the one
        // buffer between them the callback would otherwise be holding both,
        // and the mixer prefers the song — which is the right answer, and
        // still a window where the jam's bar line could fire under it.
        engine.set_jam_table(None);
        if preserve_timed_position {
            engine.set_retimed_song(table);
        } else {
            engine.set_song_table(Some(table));
        }
    }
    // A drill climbing its own ladder under a song would be two things moving
    // the tempo, and a count-in the metronome armed would be a second one
    // counting. Both go, and the screen is told.
    {
        let state = app_handle.state::<SharedState>();
        let mut s = state.lock().unwrap();
        s.speed_ramp.active = false;
        s.count_in = crate::state::CountIn::default();
        let snapshot = s.clone();
        drop(s);
        let _ = app_handle.emit("state-changed", &snapshot);
    }
    Ok(loaded)
}

/// The kit, the percussion set and the melodic banks a song plays out of.
///
/// The defaults, and that is the whole of the decision: the contract's
/// `SongBacking` names a role and a note and nothing about who is playing it,
/// because a Guitar Pro file does not say which bass. `jam_sounds`'s caches do
/// the work, so a song and a jam that want the same drums share one decode.
fn song_sounds(app_handle: &AppHandle, rate: u32) -> Result<crate::song::SongSounds, String> {
    use crate::engine::{BassVoice, KeysVoice};
    let jam_kit = app_handle.state::<JamKitState>();
    let jam_voices = app_handle.state::<JamVoiceState>();
    let bank = jam_kit
        .0
        .shipped(crate::engine::JamKit::fallback().0, rate)?;
    let perc = match crate::kit::perc_count() {
        0 => None,
        // A set that will not decode is a band with no shaker, not a song
        // that will not load. `jam_sounds` makes the same call in the same
        // words.
        _ => match jam_kit.0.perc(0, rate) {
            Ok(set) => Some(set),
            Err(e) => {
                eprintln!("[song] the shipped percussion set did not decode: {e}");
                None
            }
        },
    };
    let recorded = |folder: Option<&'static str>| folder.and_then(crate::voices::shipped_index);
    let bass = recorded(crate::jam::JamVoices::folder_for_bass(BassVoice::Fingered))
        .map(|i| {
            jam_voices.0.shipped(
                i,
                rate,
                crate::engine::BASS_MIN_MIDI,
                crate::engine::BASS_MAX_MIDI,
            )
        })
        .transpose()?;
    let keys = recorded(crate::jam::JamVoices::folder_for_keys(KeysVoice::Epiano))
        .map(|i| {
            jam_voices.0.shipped(
                i,
                rate,
                crate::engine::KEYS_MIN_MIDI,
                crate::engine::KEYS_MAX_MIDI,
            )
        })
        .transpose()?;
    Ok(crate::song::SongSounds {
        bank,
        perc,
        voices: crate::jam::JamVoices { bass, keys },
    })
}

/// Take the song away and leave the click.
///
/// Synchronous: it decodes nothing, and dropping the table here is a `free()`
/// on the command thread, which is where one belongs.
#[tauri::command]
pub fn clear_song(
    engine_state: State<EngineState>,
    source: State<SongSourceState>,
    synth: State<SongSynthState>,
) {
    engine_state.0.lock().unwrap().set_song_table(None);
    *source.0.lock().unwrap_or_else(|e| e.into_inner()) = None;
    // Stops the renderer and joins it. Here, on the command thread, for the
    // reason `clear_song` is synchronous at all: the tidying up a song leaves
    // behind belongs off the audio thread.
    *synth.player.lock().unwrap_or_else(|e| e.into_inner()) = None;
}

/// Go to a bar of the song that is playing, without stopping it.
///
/// **The owner's own words, after his first session with Songs: "when i click
/// on the tab [it should be] just going to that place".** W29 made the click
/// move the playhead; until this existed the playhead only decided where the
/// NEXT pass would begin, because `set_song_range` recompiles and restarts
/// and there was nothing else to call. Stopping and starting again is not an
/// answer: stopping ends the attempt and raises the review (`COACH_UX.md`
/// A3), so a click on bar 34 would have thrown away the pass you were in the
/// middle of.
///
/// So this moves a cursor inside the table the engine is already holding.
/// Nothing is recompiled, the click does not miss a beat, the take goes on
/// recording into the same file, and the band is cut over a few milliseconds
/// rather than left ringing from somewhere the player no longer is.
///
/// `tick` is a position in the SONG's own ticks — the one unit the playhead
/// is kept in everywhere above this (W37 item 1), so a click on the tab, the
/// mark drawn on the page, the tick sent to the engine and the sample the
/// band is cut at are all the same number. A tick outside the range being
/// played is clamped into it: a click past the end of a portion means the end
/// of the portion, not silence.
#[tauri::command]
pub fn seek_song(tick: u32, engine_state: State<EngineState>) -> Result<u64, String> {
    let engine = engine_state.0.lock().unwrap();
    let Some(table) = engine.song_table() else {
        return Err("there is no song loaded to seek in".to_string());
    };
    if table.bars().is_empty() {
        return Err("the song has no bars in it".to_string());
    }
    // The tick's own sample, out of the table the callback is walking — so
    // the two cannot disagree about where bar 34 beat 3 is, whatever the
    // tempo map and the speed did to it.
    engine.seek_song(table.sample_at_tick(tick));
    // A buffer started before this fence may still be waiting for the speakers.
    Ok(crate::clock::now_ns())
}

/// Play the song's other parts out of a sound set of the player's own.
///
/// Desktop only, and a `.sf2`: the shipped set is 1.3 MB and small sets have
/// small guitars, so a player who has a SoundFont they like can use it. An
/// empty path is "go back to the one the app ships". Takes effect on the next
/// song, because a sound set is decoded when a piece is compiled.
#[tauri::command]
pub fn set_song_sound_font(path: Option<String>, synth: State<SongSynthState>) {
    let path = path
        .map(|p| p.trim().to_string())
        .filter(|p| !p.is_empty())
        .map(std::path::PathBuf::from);
    *synth.font_path.lock().unwrap_or_else(|e| e.into_inner()) = path;
}

/// Loop bars 17 to 24 at 70 %, or stop looping, or play the whole piece.
///
/// **It recompiles, and that is not an implementation detail.** A range and a
/// speed decide how long a pass is, and how long a pass is decides where every
/// sample of every click and every note sits. There is nothing to patch. The
/// transport and the backing are the ones `load_song` was given — see
/// `SongSourceState` — so this costs the compile and no IPC.
///
/// It takes effect when the table arrives, which is the next buffer, and the
/// song starts again from the top of the new range: a range that changed under
/// a playing cursor would be a cursor somewhere the range no longer is.
#[tauri::command]
pub async fn set_song_range(
    app_handle: AppHandle,
    range: crate::song::SongRange,
    loops: bool,
    tempo_percent: u32,
    count_in_bars: Option<u32>,
    start_tick: Option<u32>,
) -> Result<SongLoaded, String> {
    tokio::task::spawn_blocking(move || {
        let source = app_handle.state::<SongSourceState>();
        let mut held = source.0.lock().unwrap_or_else(|e| e.into_inner());
        let Some(src) = held.as_mut() else {
            return Err("there is no song loaded to set a range on".to_string());
        };
        // Written back whatever happens next, so a rejected range does not
        // leave the stored transport describing a table nobody built. The
        // OLD values are put back on a failure, below.
        let before = (
            src.transport.range,
            src.transport.loops,
            src.transport.tempo_percent,
            src.transport.count_in_bars,
            src.transport.start_tick,
        );
        src.transport.range = range;
        src.transport.loops = loops;
        src.transport.tempo_percent = tempo_percent;
        if let Some(bars) = count_in_bars {
            src.transport.count_in_bars = bars;
        }
        // The playhead (W37 item 1). `None` leaves it where it was, for the
        // same reason the count-in's `None` does: a caller with nothing to
        // say about it is not a caller asking for the top of the range.
        if let Some(tick) = start_tick {
            src.transport.start_tick = tick;
        }
        match build_and_install_song(&app_handle, &src.transport, src.backing.as_ref(), false) {
            Ok(loaded) => {
                // AND A COUNT-IN THE CLICK HAD ARMED IS SPENT, exactly as
                // `load_song` spends one (W37 item 2). A song's count-in is
                // its own — one bar of its own meter at its own tempo — and
                // the switch in the transport writes that and nothing else.
                // `load_song` had this and this did not, so an armed
                // `AppState::count_in` could outlive the only command a
                // running Songs session sends.
                let state = app_handle.state::<SharedState>();
                let mut s = state.lock().unwrap();
                if s.count_in.beats > 0 {
                    s.count_in = crate::state::CountIn::default();
                    let snapshot = s.clone();
                    drop(s);
                    let _ = app_handle.emit("state-changed", &snapshot);
                }
                Ok(loaded)
            }
            Err(e) => {
                src.transport.range = before.0;
                src.transport.loops = before.1;
                src.transport.tempo_percent = before.2;
                src.transport.count_in_bars = before.3;
                src.transport.start_tick = before.4;
                Err(e)
            }
        }
    })
    .await
    .map_err(|e| format!("set_song_range join failed: {e}"))?
}

/// How loud the click, the drums, the bass and the keys are in the song.
///
/// Applies on the next buffer and recompiles nothing: the four dials are
/// `Copy` and cross to the callback behind their own generation counter, the
/// same handshake a jam's form position uses. A fader is not a musical event
/// and does not wait for a bar line.
///
/// 0 is off and 1.5 is the ceiling; anything outside that is clamped rather
/// than refused, because a fader that stops moving is better than a dialog.
#[tauri::command]
pub fn set_song_mix(mix: crate::song::SongMix, engine_state: State<EngineState>) {
    engine_state.0.lock().unwrap().set_song_mix(mix.gains());
}

/// DECODE THE BAND BEFORE ANYBODY ASKS FOR IT.
///
/// `set_jam` no longer freezes the window, but a jam whose kit or voice has
/// not been decoded still takes a moment to come in: a recorded kit is 39 MB
/// and a recorded bass 42-65 MB once built, and a cold one costs a few
/// hundred milliseconds. This moves that moment to before the click:
///
/// * `configs` — the jams the UI expects to open, compiled. Their kits,
///   voices and the percussion set are decoded, and so is the reference bank
///   every table is measured against (the first `set_jam` of a session used
///   to pay ~350 ms for that alone).
/// * `kits` — every kit the app ships, for the kit picker being opened.
/// * `bass_voices` / `keys_voices` — every recorded voice for that role, for
///   its dropdown being opened.
///
/// Best effort, always: a sound that will not decode is logged and skipped,
/// and the real `set_jam` will say so properly if it is ever asked for. It
/// installs nothing and changes no state, so it does not go through the UI's
/// jam queue and cannot put a band out of order. Everything lands in the same
/// caches `set_jam` reads, at the rate `set_jam` will ask for.
#[tauri::command]
pub async fn warm_jam(
    app_handle: AppHandle,
    configs: Vec<crate::jam::JamConfig>,
    kits: bool,
    bass_voices: bool,
    keys_voices: bool,
) -> Result<(), String> {
    tokio::task::spawn_blocking(move || {
        use crate::engine::{BassVoice, KeysVoice};
        let rate = jam_rate(&app_handle);
        let warn = |what: &str, e: String| eprintln!("[jam] warming {what} failed: {e}");
        if !configs.is_empty() {
            let _ = crate::engine::jam_reference_sample(crate::engine::SoundId::ClickHigh);
        }
        for cfg in &configs {
            if let Err(e) = jam_sounds(&app_handle, cfg, rate) {
                warn("a jam", e);
            }
        }
        let jam_kit = app_handle.state::<JamKitState>();
        if kits {
            for i in 0..crate::kit::shipped_count() {
                if let Err(e) = jam_kit.0.shipped(i, rate) {
                    warn("a kit", e);
                }
            }
            if crate::kit::perc_count() > 0 {
                if let Err(e) = jam_kit.0.perc(0, rate) {
                    warn("the percussion", e);
                }
            }
        }
        let jam_voices = app_handle.state::<JamVoiceState>();
        let recorded =
            |folder: Option<&'static str>| folder.and_then(crate::voices::shipped_index);
        if bass_voices {
            for v in BassVoice::ALL {
                if let Some(i) = recorded(crate::jam::JamVoices::folder_for_bass(v)) {
                    let (lo, hi) = (crate::engine::BASS_MIN_MIDI, crate::engine::BASS_MAX_MIDI);
                    if let Err(e) = jam_voices.0.shipped(i, rate, lo, hi) {
                        warn("a bass", e);
                    }
                }
            }
        }
        if keys_voices {
            for v in KeysVoice::ALL {
                if let Some(i) = recorded(crate::jam::JamVoices::folder_for_keys(v)) {
                    let (lo, hi) = (crate::engine::KEYS_MIN_MIDI, crate::engine::KEYS_MAX_MIDI);
                    if let Err(e) = jam_voices.0.shipped(i, rate, lo, hi) {
                        warn("a keys voice", e);
                    }
                }
            }
        }
    })
    .await
    .map_err(|e| format!("warm_jam join failed: {e}"))
}

/// Ask the musician for a folder of drum samples.
///
/// A native folder dialog, and nothing else: the folder is READ on this
/// machine when a jam that names it is loaded, and no file is copied,
/// moved, uploaded or written. `None` when they cancel.
///
/// **`async fn`, and it has to be.** A `#[tauri::command]` that is not
/// `async` runs inline on the thread that dispatched the IPC message, which
/// is the main thread — and `blocking_pick_folder` asks the main thread to
/// put a dialog up and then waits for the answer. On the main thread that is
/// a deadlock in one move: the request to open the window is queued behind
/// the call that is waiting for it, no dialog ever appears, and the whole
/// app stops responding with no error and nothing on screen. An `async`
/// command runs on Tauri's own runtime instead, so the main thread is free
/// to run the dialog it was asked for. This is the shape
/// `tauri-plugin-dialog` documents for the blocking pickers, and it is the
/// shape the rest of this file's heavy commands already use.
/// The sound set a song's other instruments are played out of (W28).
///
/// A native FILE dialog rather than a folder one, filtered to `.sf2`,
/// because a SoundFont is one file. `async fn` for the reason
/// `pick_kit_folder` below it is, and the reason is a deadlock.
#[tauri::command]
pub async fn pick_sound_font(app: AppHandle) -> Option<String> {
    use tauri_plugin_dialog::DialogExt;
    app.dialog()
        .file()
        .add_filter("SoundFont", &["sf2"])
        .blocking_pick_file()
        .and_then(|p| p.into_path().ok())
        .map(|p| p.to_string_lossy().into_owned())
}

#[cfg(desktop)]
#[tauri::command]
pub async fn pick_kit_folder(app: AppHandle) -> Option<String> {
    use tauri_plugin_dialog::DialogExt;
    app.dialog()
        .file()
        .blocking_pick_folder()
        .and_then(|p| p.into_path().ok())
        .map(|p| p.to_string_lossy().into_owned())
}

/// Which of the eight voices a folder holds, and which it does not.
///
/// A directory listing and nothing more — no file is opened and no audio is
/// decoded. The UI asks this while the musician is still choosing, so it has
/// to be cheap enough to sit behind a hover; the decoding happens in
/// `set_jam`, once, when a jam that names the folder is actually loaded.
///
/// `async` for a smaller reason than its neighbour above, and a real one: a
/// directory listing is not always cheap. The folder the musician just
/// picked can be on a network share, a sleeping external drive or a synced
/// folder that has to be hydrated, and `read_dir` on any of those is
/// seconds. Off the main thread, that is a spinner; on it, it is the window
/// not repainting.
#[tauri::command]
pub async fn inspect_kit_folder(dir: String) -> Result<crate::kit::KitFolder, String> {
    crate::kit::inspect(std::path::Path::new(&dir))
}

/// Move the form: jump to a bar, loop a range of bars, or clear both.
///
/// The engine applies it at the next bar line, so a footswitch pressed
/// halfway through a bar finishes the bar first — which is where a musician
/// expects the change to land, and the only place the band can change
/// without the groove tearing.
///
/// The command carries both halves and replaces both, so "jump to the
/// bridge" (`{ jumpTo: 16, loop: null }`) leaves a loop behind and "loop the
/// turnaround" (`{ jumpTo: null, loop: {...} }`) sets one without moving
/// yet. A bar that is not in the form is refused with a message and nothing
/// changes: half a move is worse than none.
///
/// With no jam loaded there is no form to check against, so the position is
/// accepted and held. It takes effect when a band arrives — or, if the new
/// form is too short for the loop, it is quietly dropped there rather than
/// looping bars that do not exist.
#[tauri::command]
pub fn set_jam_position(
    command: crate::jam::JamPositionCommand,
    engine_state: State<EngineState>,
) -> Result<(), String> {
    let engine = engine_state.0.lock().unwrap();
    let position = crate::jam::validate_position(&command, engine.jam_form_bars())?;
    engine.set_jam_position(position);
    Ok(())
}

// ---------------------------------------------------------------------------
// Takes (plans/JAM_MODE.md §4.4, src-tauri/src/take.rs)
// ---------------------------------------------------------------------------

/// The take being recorded, if one is. Managed state rather than a field on
/// the engine: the engine holds the audio-thread half (a ring to copy the
/// band into, a buffer to play back), and this holds the writer thread, the
/// file it is writing and the record it will hand back. Command thread only.
#[derive(Default)]
pub struct TakeState(pub Mutex<crate::take::TakeSession>);

/// Where takes live: `<app data>/takes/<jam>/<timestamp>.wav`.
///
/// One resolution, used by every take command, so a build that resolves the
/// data directory differently cannot end up writing takes in one place and
/// listing them from another.
fn takes_home(app_handle: &AppHandle) -> Result<std::path::PathBuf, String> {
    app_handle
        .path()
        .app_data_dir()
        .map_err(|e| format!("could not find where this app keeps its files: {e}"))
}

/// Start recording a take: your playing with the band mixed in.
///
/// Opt-in and local. The UI only calls this for a jam whose `takes` flag the
/// user turned on, nothing is uploaded, and the file it writes is one the
/// user can play back and delete from the same screen (`plans/JAM_MODE.md`
/// §4.4, and the privacy rule in the header of `take.rs`).
///
/// The mic is the one the onset detector already listens to. If no input
/// stream is running this starts the default one, the way `start_evaluation`
/// does — a take is a recording, and a recording of a band with no player in
/// it is not what anyone pressed the button for. If that fails, the take
/// goes ahead as the band alone rather than being refused: half a take is
/// worth more than none, and the UI can say which it got from the file.
/// A stream started HERE is remembered, so `stop_take` can give it back.
///
/// **Still synchronous, on purpose** (W38 item 6). The capture open here is
/// a device open on the window's thread, but moving it off would break the
/// one thing that keeps a take under control: the webview sends `stop_take`
/// without waiting for `start_take` to answer, and two synchronous commands
/// run in the order they were sent. An `async` start could lose that race,
/// and a take whose stop arrived first would record until the next one.
#[tauri::command]
pub fn start_take(
    jam_id: String,
    // `sound` is what the take is made of (W30). Absent means the take Yames
    // has always made — every caller that predates the choice keeps its
    // behaviour, and so does every jam saved before the switch existed.
    sound: Option<crate::take::TakeSound>,
    engine_state: State<EngineState>,
    audio_input: State<SharedAudioInput>,
    take_state: State<TakeState>,
    heard: State<HeardTakeState>,
    app_handle: AppHandle,
) -> Result<(), String> {
    let home = takes_home(&app_handle)?;
    // The take may open the input: in turn with the evaluation's start and stop.
    let _turn = evaluation_turn_blocking();
    let sound = sound.unwrap_or_default();
    let everything = sound == crate::take::TakeSound::Everything;
    let (handoff, out_sr, out_sr_watch, output_latency_us, song, output_device) = {
        let engine = engine_state.0.lock().unwrap();
        // Not recorded while a timed exercise is held (fw-pause round 2, R2):
        // the take's sidecar reads its position as start plus elapsed.
        engine.refuse_while_held()?;
        (
            engine.take_handoff(),
            engine.output_sample_rate(),
            engine.output_sample_rate_handle(),
            engine.output_latency_us(),
            // The piece as it is compiled RIGHT NOW. A song that is replaced
            // mid-take — a new range, a new speed — recompiles into a
            // different table, and the take's opening bar was measured
            // against this one.
            engine.song_handoff().table(),
            // The speaker Yames is playing to. `None` is "whatever the
            // system calls default", which is what the loopback will then
            // ask for as well, so the two agree by construction.
            engine.device_name().map(str::to_owned),
        )
    };
    let out_sr = out_sr
        .ok_or_else(|| "the audio output has not started yet, so there is no band to record")?;

    // ---- Everything this computer plays ----
    //
    // Opened HERE and nowhere else: after the checks that would refuse the
    // take, before anything is on disk, and moved straight into the take so
    // that it closes when the take does. Between one take and the next
    // nothing in Yames is listening to the speakers.
    //
    // A failure here REFUSES the take rather than quietly falling back to
    // Yames and the microphone. The two are different recordings and the
    // musician asked for one of them; handing over the other under the same
    // name is the kind of thing that is only discovered a week later.
    let loopback = if everything {
        let capture = crate::loopback::open(output_device.as_deref())?;
        let f = capture.format().clone();
        eprintln!(
            "[take] recording everything {} is playing — {} Hz, {} channel(s)",
            f.device, f.sample_rate, f.channels
        );
        Some(crate::take::TakeLoopback {
            ring: capture.ring(),
            sample_rate: f.sample_rate,
            channels: f.channels,
            device: f.device,
            capture: Some(capture),
        })
    } else {
        None
    };

    // The microphone is not opened at all for a take of everything this
    // computer plays: the player is already in that stream, through whatever
    // they are actually playing through, and a second copy of them arriving a
    // round trip later is not a take anybody wants.
    let (mic, owns_input, input_latency_us) = if everything {
        (None, false, 0)
    } else {
        let mut ai = audio_input.lock().unwrap_or_else(|e| e.into_inner());
        // Whether the mic was ALREADY running matters beyond this line: an
        // input the coach or the drill had open is theirs and stays open,
        // and one opened here is the take's and closes with it.
        let mut owns_input = false;
        if !ai.is_active() {
            match ai.start(None, 0, app_handle.clone()) {
                Ok(()) => owns_input = true,
                Err(e) => eprintln!("[take] no microphone for this take: {e}"),
            }
        }
        (ai.begin_take_capture(), owns_input, ai.input_latency_us())
    };
    if mic.is_none() && !everything {
        eprintln!("[take] recording the band only — no input stream is running");
    }

    // The mic hears the band through the speakers, so what reaches the
    // writer is a response to audio one full round trip old. The writer
    // pulls the mic forward by this much at the start; see the comment on
    // the two offsets there.
    let round_trip_us = output_latency_us + input_latency_us;

    // How the writer turns the callback's transport stamp into a bar and a
    // tick. The closure owns the song rather than the engine lock: it runs on
    // the take's writer thread, on its first chunk of band, and a writer that
    // had to take the engine's lock to answer "where did this start?" would
    // be a writer that can block.
    let position: crate::take::TakePositionSource = std::sync::Arc::new(move |at| {
        crate::song::take_position(song.as_deref(), at)
    });

    let started = {
        let mut session = take_state.0.lock().unwrap_or_else(|e| e.into_inner());
        // A hear-back that has played out no longer holds the take slot
        // against a jam take (c5b1b, review L1); one still playing does.
        heard.0.clear(&handoff, false);
        session.start(crate::take::TakeStart {
            app_data: &home,
            jam_id: &jam_id,
            handoff: &handoff,
            mic,
            out_sr,
            round_trip_us,
            out_sr_watch: Some(out_sr_watch),
            owns_input,
            position: Some(position),
            loopback,
        })
    };
    if started.is_err() {
        // Nothing is going to drain the mic ring, so stop filling it — and
        // hand back a stream nothing is going to use.
        let mut ai = audio_input.lock().unwrap_or_else(|e| e.into_inner());
        ai.end_take_capture();
        if owns_input {
            ai.stop();
        }
    }
    started
}

/// What a listen to the speakers found — the answer to "is it going to hear
/// anything, and how loud".
#[derive(Debug, Clone, serde::Serialize)]
#[serde(rename_all = "camelCase")]
pub struct TakeSoundCheck {
    /// Can this machine record what it plays at all?
    pub can: bool,
    /// The speaker it listened to, as the operating system names it.
    pub device: Option<String>,
    pub sample_rate: Option<u32>,
    pub channels: Option<u16>,
    /// The loudest thing it heard, 0 to 1. Zero means silence, which is a
    /// fact worth showing BEFORE a take rather than after one.
    pub peak: f32,
    /// Why it could not, in the words the screen will use.
    pub trouble: Option<String>,
}

/// Can this machine record what it plays — and, if asked, how loud is it
/// right now.
///
/// **This is the only thing in Yames that opens the capture outside a take**,
/// and it comes in two sizes:
///
/// * `listen: false` (the default, and what the screen asks at start-up):
///   open the endpoint, read what format it would hand over, close it. It
///   takes no audio out of the ring at all — the ring is dropped unread —
///   so the answer is "yes, this works" and nothing else. That is the honest
///   way to decide whether to DRAW a switch: asking the machine, rather than
///   guessing from the operating system's name and being wrong on a Linux
///   box with no monitor source or a Windows box with no speaker.
/// * `listen: true`: stay open for [`CHECK_MS`] and report the loudest thing
///   heard. That is the musician pressing "check the sound", and it exists
///   because the alternative is worse — turning the switch on, playing a
///   take, and finding out afterwards that the machine was muted and the
///   file is four minutes of silence.
///
/// Neither writes anything anywhere. What comes back is one number.
///
/// `async`, with the work on a blocking thread: opening and closing an audio
/// endpoint, and the two hundred milliseconds of listening, would otherwise
/// run on the thread that draws the window, and the screen would freeze for
/// them (W38 item 6).
#[tauri::command]
pub async fn check_take_sound(listen: Option<bool>, app_handle: AppHandle) -> TakeSoundCheck {
    tokio::task::spawn_blocking(move || check_take_sound_blocking(listen, &app_handle))
        .await
        .unwrap_or_else(|e| TakeSoundCheck {
            can: false,
            device: None,
            sample_rate: None,
            channels: None,
            peak: 0.0,
            trouble: Some(format!("the sound check did not finish: {e}")),
        })
}

fn check_take_sound_blocking(listen: Option<bool>, app_handle: &AppHandle) -> TakeSoundCheck {
    /// How long to listen when asked to. Two hundred milliseconds of a meter
    /// is enough to see a strum and short enough that nobody would call it
    /// recording.
    const CHECK_MS: u64 = 200;
    let listen = listen.unwrap_or(false);
    let engine_state = app_handle.state::<EngineState>();

    if !crate::loopback::supported() {
        return TakeSoundCheck {
            can: false,
            device: None,
            sample_rate: None,
            channels: None,
            peak: 0.0,
            trouble: Some(crate::loopback::unsupported_here().to_string()),
        };
    }
    let device_name = {
        let engine = engine_state.0.lock().unwrap();
        engine.device_name().map(str::to_owned)
    };
    match crate::loopback::open(device_name.as_deref()) {
        Ok(mut capture) => {
            let f = capture.format().clone();
            // Asked whether it WORKS, not what is playing: closed again
            // without waiting, and the ring is dropped with nothing read out
            // of it.
            let peak = if listen {
                std::thread::sleep(std::time::Duration::from_millis(CHECK_MS));
                capture.take_peak()
            } else {
                0.0
            };
            capture.stop();
            TakeSoundCheck {
                can: true,
                device: Some(f.device),
                sample_rate: Some(f.sample_rate),
                channels: Some(f.channels),
                peak,
                trouble: None,
            }
        }
        Err(e) => TakeSoundCheck {
            can: false,
            device: device_name,
            sample_rate: None,
            channels: None,
            peak: 0.0,
            trouble: Some(e),
        },
    }
}

/// Stop recording and keep the take. `null` when nothing was recording, or
/// when the take turned out to have no audio in it — the user pressed record
/// and stop without the band playing, and a row that plays silence is worse
/// than no row.
#[tauri::command]
pub fn stop_take(
    engine_state: State<EngineState>,
    audio_input: State<SharedAudioInput>,
    take_state: State<TakeState>,
    timing_analyzer: State<SharedTimingAnalyzer>,
) -> Result<Option<crate::take::JamTake>, String> {
    // In turn with the evaluation's start and stop: a Session starting while
    // this runs must not have its input closed under it.
    let _turn = evaluation_turn_blocking();
    let handoff = engine_state.0.lock().unwrap().take_handoff();
    // THE MIC KEEPS CAPTURING UNTIL THE BAND IS ON DISK.
    //
    // `session.stop` takes the ring off the callback and then waits for the
    // writer to drain what the callback had already rendered — twenty-five
    // to seventy-five milliseconds of band that has not reached the file
    // yet, and which the player was still playing over. Lowering the mic
    // first, as this used to, meant the writer found nothing to mix into
    // that tail and the last note of every take was the band on its own.
    let (result, owns_input) = {
        let mut session = take_state.0.lock().unwrap_or_else(|e| e.into_inner());
        let owns_input = session.owns_input();
        (session.stop(&handoff), owns_input)
    };
    // Read before the input's lock, so the two are never held together.
    let listening = timing_analyzer.lock().map(|ta| ta.is_active()).unwrap_or(true);
    {
        let mut ai = audio_input.lock().unwrap_or_else(|e| e.into_inner());
        ai.end_take_capture();
        // And a stream this take opened closes with it. One that was
        // already running belongs to whoever opened it, and so does one a
        // Session has started listening on since.
        if take_closes_input(owns_input, listening) {
            ai.stop();
        }
    }
    result
}

/// The takes of one jam, newest first. A jam with none is an empty list.
#[tauri::command]
pub fn list_takes(jam_id: String, app_handle: AppHandle) -> Result<Vec<crate::take::JamTake>, String> {
    let home = takes_home(&app_handle)?;
    crate::take::list_takes(&home, &jam_id)
}

/// Every byte the takes are using, across all jams.
///
/// Separate from `list_takes` rather than a field on each row, because it is
/// a fact about the DIRECTORY and not about any one take: a jam with no
/// takes of its own would report nothing, which is exactly the case where a
/// disk full of somebody else's jams matters. The UI shows it when it gets
/// large enough to be worth saying (W15).
#[tauri::command]
pub fn takes_dir_size(app_handle: AppHandle) -> Result<u64, String> {
    Ok(crate::take::takes_dir_size(&takes_home(&app_handle)?))
}

/// Delete a take: the audio and its label together, permanently.
#[tauri::command]
pub fn delete_take(
    id: String,
    take_state: State<TakeState>,
    app_handle: AppHandle,
) -> Result<(), String> {
    {
        let session = take_state.0.lock().unwrap_or_else(|e| e.into_inner());
        if session.is_recording() {
            return Err("stop the take that is recording before deleting one".into());
        }
    }
    crate::take::delete_take(&takes_home(&app_handle)?, &id)
}

/// Play a take back. The band and the click are both silent while it runs —
/// listening back is not something you do over the top of a drummer.
///
/// The file is decoded here, on the command thread, and handed to the audio
/// thread as one buffer; `take-playback-ended` arrives when it runs out.
///
/// Returns the playback's generation, which is what that event carries: a
/// screen that starts take B as take A's ending is still on its way can tell
/// the two apart instead of clearing B's row (card #53).
#[tauri::command]
pub fn play_take(
    id: String,
    engine_state: State<EngineState>,
    take_state: State<TakeState>,
    app_handle: AppHandle,
) -> Result<u64, String> {
    {
        let session = take_state.0.lock().unwrap_or_else(|e| e.into_inner());
        if session.is_recording() {
            return Err("stop recording before playing a take back".into());
        }
    }
    let play = crate::take::load_take(&takes_home(&app_handle)?, &id)?;
    let handoff = engine_state.0.lock().unwrap().take_handoff();
    handoff
        .set_play(Some(play))
        .ok_or_else(|| "the take could not be handed to the audio engine".to_string())
}

/// Stop a take playing back and give the band the output again.
#[tauri::command]
pub fn stop_take_playback(engine_state: State<EngineState>) -> Result<(), String> {
    let handoff = engine_state.0.lock().unwrap().take_handoff();
    handoff.set_play(None);
    handoff.drain_retired();
    Ok(())
}

// ---------------------------------------------------------------------------
// "Hear bar N": the last heard Take, played back a bar at a time (c5b1,
// src-tauri/src/take_audio.rs)
// ---------------------------------------------------------------------------

/// The last heard Take's slot, managed beside the timing analyzer (which
/// fills it) so a Start can cut a hear-back without waiting on the analyzer's
/// lock.
pub struct HeardTakeState(pub crate::take_audio::SharedHeardTake);

/// A Start always wins over a hear-back: called by every door that raises the
/// transport, with the app state's lock held and BEFORE `is_playing` rises,
/// because the take branch runs ahead of the click and would silence it. One
/// atomic swap when no hear-back is in the take slot; a jam's listen-back is
/// left as it was.
fn cut_hear_back(heard: &HeardTakeState, handoff: &crate::take::TakeHandoff) {
    heard.0.cut(handoff);
}

/// Play bars `from_bar..=to_bar` (1-based, after the count-in) of the Take
/// whose grade carried `serial`, through the jam's listen-back path, with a
/// short margin either side. Refused unless that Take's audio is held, while
/// the transport runs, and while a jam take records. The copy is made here;
/// the held audio is not touched.
#[tauri::command]
pub fn hear_take(
    serial: u64,
    from_bar: u32,
    to_bar: u32,
    state: State<SharedState>,
    engine_state: State<EngineState>,
    take_state: State<TakeState>,
    heard: State<HeardTakeState>,
) -> Result<crate::take_audio::HearBack, String> {
    let handoff = engine_state.0.lock().unwrap().take_handoff();
    hear_take_in(serial, from_bar, to_bar, &state, &take_state, &heard, &handoff)
}

/// `hear_take`'s body, apart so its refusals can be tested (c5b1b). Lock
/// order: the held Take's (for the copy, released), then the take session's,
/// then the app state's, then the take slot's.
fn hear_take_in(
    serial: u64,
    from_bar: u32,
    to_bar: u32,
    state: &std::sync::Mutex<crate::state::AppState>,
    take_state: &TakeState,
    heard: &HeardTakeState,
    handoff: &crate::take::TakeHandoff,
) -> Result<crate::take_audio::HearBack, String> {
    let slice = heard.0.slice(serial, from_bar, to_bar).map_err(|e| e.to_string())?;
    // Held across the hand-over (c5b1b, review L5): a jam take starts under
    // this lock and refuses while the take slot plays, so it either came
    // first (refused here) or finds the hear-back in the slot.
    let session = take_state.0.lock().unwrap_or_else(|e| e.into_inner());
    if session.is_recording() {
        return Err("stop recording before hearing a bar back".into());
    }
    // Under the state's lock: a Start cuts under it too, so it either came
    // first (refused here) or comes after the generation is recorded.
    let s = state.lock().unwrap();
    if s.is_playing {
        return Err("stop the click before hearing a bar back".into());
    }
    heard.0.start(handoff, slice)
}

/// The input stops (`stop_evaluation`, called twice: before its idempotency
/// guard, and again once the analyzer has joined, review M1): the last heard
/// Take's audio is forgotten, and a hear-back's slice comes out of the take
/// slot, playing or finished (the input stopping ends the Session), with what
/// the audio thread retired drained (review L1). Command thread.
fn heard_input_stops(heard: &HeardTakeState, handoff: &crate::take::TakeHandoff) {
    heard.0.forget();
    heard.0.clear(handoff, true);
}

/// `stop_evaluation`'s second [`heard_input_stops`], run when this drops:
/// explicitly once the analyzer has joined, or on any earlier exit (a `?`, the
/// idempotency guard's return, a panic unwinding). c5b1c, review L4. Neither
/// step can panic on a poisoned lock, so it is safe during an unwind.
struct HeardInputStopsAgain<'a> {
    heard: &'a HeardTakeState,
    handoff: &'a crate::take::TakeHandoff,
}

impl Drop for HeardInputStopsAgain<'_> {
    fn drop(&mut self) {
        heard_input_stops(self.heard, self.handoff);
    }
}

/// Stop the hear-back `generation` names. Any other playback (a later
/// hear-back, a jam's take) is left playing.
#[tauri::command]
pub fn stop_hear_take(
    generation: u64,
    engine_state: State<EngineState>,
    heard: State<HeardTakeState>,
) -> bool {
    let handoff = engine_state.0.lock().unwrap().take_handoff();
    heard.0.stop(&handoff, generation)
}

/// Whether the Take whose grade carried `serial` is held, and how many bars.
#[tauri::command]
pub fn heard_take(serial: u64, heard: State<HeardTakeState>) -> crate::take_audio::HeldTake {
    heard.0.held(serial)
}

/// Let the last heard Take's audio go now, and a finished hear-back's slice
/// with it (c5b1b, review L1); a bar still playing plays out.
#[tauri::command]
pub fn forget_heard_take(engine_state: State<EngineState>, heard: State<HeardTakeState>) {
    let handoff = engine_state.0.lock().unwrap().take_handoff();
    heard.0.forget();
    heard.0.clear(&handoff, false);
}

// ---------------------------------------------------------------------------
// W19 — the download is caught (`plans/SONGS.md` S0.9)
//
// The Downloads folder is listed while Songs is the open mode, and a Guitar
// Pro or MusicXML file that has finished arriving is OFFERED. Every rule is in
// `downloads.rs`, which has no Tauri in it and is tested against a temp
// directory; these four commands are the wiring.
//
// Nothing here makes a network request. Nothing here opens a file except
// `read_offered_file`, which runs after the player has pressed the button.
// ---------------------------------------------------------------------------

/// Where this machine puts downloads, or `None` if the OS will not say.
///
/// Tauri's own path API rather than a guess at `~/Downloads`: it reads the
/// XDG user-dirs / known-folder setting, so a player whose downloads go
/// somewhere else is watched where their files actually land.
#[tauri::command]
pub fn default_downloads_dir(app_handle: AppHandle) -> Option<String> {
    app_handle
        .path()
        .download_dir()
        .ok()
        .map(|p| p.to_string_lossy().into_owned())
}

/// Start watching a folder. Replaces any watch already running.
///
/// `dir` is the folder the player chose, or `None` for this machine's own
/// Downloads. Turning the offer off does not call this — it calls
/// `stop_download_watch`, and then there is no thread at all.
#[tauri::command]
pub fn start_download_watch(
    dir: Option<String>,
    app_handle: AppHandle,
    watch: State<'_, crate::downloads::WatchState>,
) -> Result<String, String> {
    let dir = match dir {
        Some(d) if !d.trim().is_empty() => std::path::PathBuf::from(d),
        _ => app_handle
            .path()
            .download_dir()
            .map_err(|e| format!("this computer has no Downloads folder Yames can find: {e}"))?,
    };
    if !dir.is_dir() {
        return Err(format!("{} is not a folder", dir.display()));
    }
    let mut held = watch.0.lock().unwrap();
    if let Some(running) = held.take() {
        running.stop();
    }
    let emitter = app_handle.clone();
    let started = crate::downloads::spawn_watch(dir.clone(), move |offer| {
        let _ = emitter.emit("songs-download-offer", &offer);
    });
    *held = Some(started);
    Ok(dir.to_string_lossy().into_owned())
}

/// Stop watching. Idempotent: leaving Songs twice is not an error.
#[tauri::command]
pub fn stop_download_watch(watch: State<'_, crate::downloads::WatchState>) {
    if let Some(running) = watch.0.lock().unwrap().take() {
        running.stop();
    }
}

/// "Not this one." The watch stops offering it for as long as it runs; the
/// frontend remembers it across restarts.
#[tauri::command]
pub fn dismiss_download_offer(
    file_name: String,
    watch: State<'_, crate::downloads::WatchState>,
) {
    if let Some(running) = watch.0.lock().unwrap().as_ref() {
        running.dismiss(&file_name);
    }
}

/// The offered file's bytes, base64 — after the player has said yes.
///
/// The one place in this feature that opens a file, and it is guarded twice:
/// the path has to be a direct child of the folder currently being watched
/// (canonicalised on both sides, so `..` cannot walk out of it) and it has to
/// be a name the watcher would have offered. Base64 rather than a byte array
/// because Tauri serialises `Vec<u8>` as a JSON array of numbers, and a
/// megabyte of Guitar Pro would cross the wire as a million decimal integers.
#[tauri::command(async)]
pub fn read_offered_file(
    path: String,
    watch: State<'_, crate::downloads::WatchState>,
) -> Result<String, String> {
    use base64::Engine as _;
    let dir = {
        let held = watch.0.lock().unwrap();
        held.as_ref()
            .map(|w| w.dir.clone())
            // No watch means nothing was offered, so there is nothing to
            // read. Refusing here is what stops this being a "read any file"
            // command that happens to be called by the Songs screen.
            .ok_or_else(|| "Yames is not watching for downloads right now".to_string())?
    };
    let bytes = crate::downloads::read_offered(&dir, std::path::Path::new(&path))
        .map_err(|e| e.to_string())?;
    Ok(base64::engine::general_purpose::STANDARD.encode(bytes))
}

// ---------------------------------------------------------------------------
// W19 — the file opens with Yames
//
// Two ways in, and they are genuinely different: a COLD START, where the path
// is in `std::env::args()` before a window exists, and a RUNNING app, where
// Windows or the desktop hands the path to a second process and
// `tauri-plugin-single-instance` forwards its argv to the one already open.
// Both land here, and after that they are the same thing.
//
// The webview never supplies a path. It asks whether the OS handed one over,
// and gets back the bytes of a file THIS PROCESS was told to open — which is
// why there is no guard here like `downloads::check_offer`: there is nothing
// for a caller to point somewhere else.
// ---------------------------------------------------------------------------

/// Files the OS asked Yames to open, oldest first, not yet collected.
///
/// A queue and not one slot: `yames.exe a.gp5 b.gp5` is a thing a file
/// manager will do when two files are selected, and dropping one silently
/// would be worse than asking twice.
#[derive(Default)]
pub struct PendingOpenState(pub Mutex<Vec<std::path::PathBuf>>);

/// One file the OS handed over, on its way to the importer.
#[derive(Debug, Clone, serde::Serialize)]
#[serde(rename_all = "camelCase")]
pub struct OpenedFile {
    pub file_name: String,
    /// The bytes, base64 — the shape `decodeSource` on the other side takes.
    pub base64: String,
}

/// Take the paths out of a command line and remember the ones we can open.
///
/// Returns how many were taken, so the caller knows whether to bring the
/// window forward. `argv[0]` is the executable and is skipped; everything
/// else is a candidate, and anything that is not a song file we understand is
/// ignored rather than complained about — a flag or a stray argument is not
/// the player asking for anything.
///
/// Each argument is joined onto `cwd`, the folder the launching process was
/// started in: `yames riff.gp5` from a terminal means the file in THAT
/// folder, which is not the running app's when a second copy hands its
/// command line over. An absolute argument replaces `cwd` in the join, so it
/// is unchanged.
pub fn queue_opened_paths(
    state: &PendingOpenState,
    argv: &[String],
    cwd: &std::path::Path,
) -> usize {
    let mut queued = 0;
    let mut held = state.0.lock().unwrap_or_else(|p| p.into_inner());
    for arg in argv.iter().skip(1) {
        let path = cwd.join(arg);
        let openable = path
            .file_name()
            .and_then(|n| n.to_str())
            .map(crate::downloads::is_openable)
            .unwrap_or(false);
        if !openable || !path.is_file() {
            continue;
        }
        if held.iter().any(|p| p == &path) {
            continue;
        }
        held.push(path);
        queued += 1;
    }
    queued
}

/// A second Yames was launched on a file while one was already running, or
/// this one was started with a path. Bring the window forward and say so.
#[cfg(desktop)]
pub fn announce_opened_paths(app: &AppHandle, argv: &[String], cwd: &std::path::Path) {
    // Managed on the Builder, so it is always there; `try_state` all the same,
    // because a panic here is inside a window callback and takes the app down.
    let Some(pending) = app.try_state::<PendingOpenState>() else {
        eprintln!("[open] a file arrived before Yames could take it — ignoring it");
        return;
    };
    let queued = queue_opened_paths(&pending, argv, cwd);
    if queued == 0 {
        return;
    }
    // The player double-clicked a file: the window they expect to see is the
    // main one, not the widget they left running in a corner.
    if let Some(floating) = app.get_webview_window("floating") {
        let _ = floating.hide();
    }
    if let Some(main) = app.get_webview_window("main") {
        let _ = main.show();
        let _ = main.unminimize();
        let _ = main.set_focus();
    }
    let _ = app.emit("songs-open-file", ());
}

/// The next file the OS asked Yames to open, read.
///
/// `None` when there is nothing waiting, which is the ordinary case on every
/// launch that was not a double-click. The frontend asks once on mount and
/// again whenever `songs-open-file` arrives.
#[tauri::command(async)]
pub fn take_pending_open(
    pending: State<'_, PendingOpenState>,
) -> Result<Option<OpenedFile>, String> {
    use base64::Engine as _;
    let path = {
        let mut held = pending.0.lock().unwrap();
        if held.is_empty() {
            return Ok(None);
        }
        held.remove(0)
    };
    let file_name = path
        .file_name()
        .map(|n| n.to_string_lossy().into_owned())
        .unwrap_or_default();
    // Sixty-four megabytes, the same ceiling a caught download gets and for
    // the same reason: a song is kilobytes, and a disk image is not a song.
    let meta = std::fs::metadata(&path).map_err(|e| format!("{file_name}: {e}"))?;
    if meta.len() > crate::downloads::MAX_OFFER_BYTES {
        return Err(format!("{file_name} is too big to be a song"));
    }
    let bytes = std::fs::read(&path).map_err(|e| format!("{file_name}: {e}"))?;
    Ok(Some(OpenedFile {
        file_name,
        base64: base64::engine::general_purpose::STANDARD.encode(bytes),
    }))
}

#[cfg(test)]
mod opened_paths_tests {
    use super::{queue_opened_paths, PendingOpenState};
    use std::path::PathBuf;
    use std::time::{SystemTime, UNIX_EPOCH};

    /// A temp directory of this test's own. Never a real data directory.
    fn temp_dir(tag: &str) -> PathBuf {
        let nanos = SystemTime::now()
            .duration_since(UNIX_EPOCH)
            .unwrap()
            .as_nanos();
        let dir = std::env::temp_dir().join(format!("yames-w19-open-{tag}-{nanos}"));
        std::fs::create_dir_all(&dir).unwrap();
        dir
    }

    #[test]
    fn takes_the_song_files_off_a_command_line_and_nothing_else() {
        let dir = temp_dir("argv");
        for name in ["riff.gp5", "score.musicxml", "notes.txt"] {
            std::fs::write(dir.join(name), b"bytes").unwrap();
        }
        let state = PendingOpenState::default();
        let argv: Vec<String> = vec![
            dir.join("yames.exe").to_string_lossy().into_owned(),
            dir.join("riff.gp5").to_string_lossy().into_owned(),
            // Not a song file.
            dir.join("notes.txt").to_string_lossy().into_owned(),
            // A song file that is not there.
            dir.join("ghost.gp5").to_string_lossy().into_owned(),
            // A flag, which is not a path at all.
            "--some-flag".into(),
            dir.join("score.musicxml").to_string_lossy().into_owned(),
        ];

        // Absolute paths, and a working folder somewhere else entirely: the
        // join leaves an absolute argument exactly as it was.
        let elsewhere = std::env::temp_dir();
        assert_eq!(queue_opened_paths(&state, &argv, &elsewhere), 2);
        let held = state.0.lock().unwrap();
        let names: Vec<_> = held
            .iter()
            .map(|p| p.file_name().unwrap().to_string_lossy().into_owned())
            .collect();
        assert_eq!(names, ["riff.gp5", "score.musicxml"]);
        drop(held);

        // `argv[0]` is the executable, and would be a song file only if
        // somebody renamed Yames to `riff.gp5`. It is skipped either way.
        let state = PendingOpenState::default();
        assert_eq!(
            queue_opened_paths(
                &state,
                &[dir.join("riff.gp5").to_string_lossy().into_owned()],
                &elsewhere,
            ),
            0,
        );

        std::fs::remove_dir_all(&dir).ok();
    }

    #[test]
    fn a_relative_path_is_the_file_in_the_launching_copys_folder() {
        // `yames riff.gp5` typed in a terminal, while Yames is already open:
        // the second copy hands over its argv AND its working folder, and the
        // file is the one in that folder — not in the running app's.
        let theirs = temp_dir("cwd-theirs");
        std::fs::write(theirs.join("riff.gp5"), b"bytes").unwrap();
        let state = PendingOpenState::default();
        let argv: Vec<String> = vec!["yames.exe".into(), "riff.gp5".into()];

        assert_eq!(queue_opened_paths(&state, &argv, &theirs), 1);
        let held = state.0.lock().unwrap();
        assert_eq!(held.as_slice(), [theirs.join("riff.gp5")]);
        assert!(held[0].is_absolute(), "queued as a path that still means the same file later");
        drop(held);

        // The same name against a folder where it is not: nothing queued.
        let ours = temp_dir("cwd-ours");
        let state = PendingOpenState::default();
        assert_eq!(queue_opened_paths(&state, &argv, &ours), 0);

        std::fs::remove_dir_all(&theirs).ok();
        std::fs::remove_dir_all(&ours).ok();
    }

    #[test]
    fn the_same_file_twice_is_queued_once() {
        let dir = temp_dir("twice");
        std::fs::write(dir.join("riff.gp5"), b"bytes").unwrap();
        let state = PendingOpenState::default();
        let argv: Vec<String> = vec![
            "yames.exe".into(),
            dir.join("riff.gp5").to_string_lossy().into_owned(),
            dir.join("riff.gp5").to_string_lossy().into_owned(),
        ];
        assert_eq!(queue_opened_paths(&state, &argv, &dir), 1);
        // And again from a second launch, while the first is still waiting to
        // be collected: two double-clicks on one file are one file.
        assert_eq!(queue_opened_paths(&state, &argv, &dir), 0);
        assert_eq!(state.0.lock().unwrap().len(), 1);
        std::fs::remove_dir_all(&dir).ok();
    }

    #[test]
    fn an_ordinary_launch_queues_nothing() {
        let state = PendingOpenState::default();
        assert_eq!(
            queue_opened_paths(&state, &["yames.exe".to_string()], &std::env::temp_dir()),
            0
        );
        assert!(state.0.lock().unwrap().is_empty());
    }
}

// ---------------------------------------------------------------------------
// Tests — the pure halves of the beat-group / free-mode commands. The
// `#[tauri::command]` wrappers need a live `State` + `AppHandle`, so the
// validation and the FREE-mode invariant are extracted above and tested here.
// ---------------------------------------------------------------------------

#[cfg(test)]
mod range_clock_tests {
    use super::{RangeClock, RangeTempo};

    /// Two numbers that have to be exact, quoted once so the arithmetic in
    /// the tests below is readable: a quarter note at 100 BPM and at 140.
    const AT_100: f64 = 600.0;
    const AT_140: f64 = 60_000.0 / 140.0;

    fn close(a: f64, b: f64) -> bool {
        (a - b).abs() < 1e-6
    }

    #[test]
    fn one_tempo_is_a_straight_line() {
        let clock = RangeClock::new(&[], 16.0, 100.0);
        assert!(close(clock.ms_at(0.0, 0), 0.0));
        assert!(close(clock.ms_at(4.0, 0), 4.0 * AT_100));
        // And a second time round is one whole pass later.
        assert!(close(clock.ms_at(4.0, 1), 20.0 * AT_100));
    }

    /// The failure this whole thing exists for: a step at bar nine.
    #[test]
    fn a_tempo_step_moves_everything_after_it() {
        let map = [
            RangeTempo {
                beat: 0.0,
                bpm: 100.0,
            },
            RangeTempo {
                beat: 8.0,
                bpm: 140.0,
            },
        ];
        let clock = RangeClock::new(&map, 16.0, 100.0);
        // Before the step, nothing has changed.
        assert!(close(clock.ms_at(7.0, 0), 7.0 * AT_100));
        // On it, and after it, the beats are shorter.
        assert!(close(clock.ms_at(8.0, 0), 8.0 * AT_100));
        assert!(close(clock.ms_at(12.0, 0), 8.0 * AT_100 + 4.0 * AT_140));
        // The old straight line would have put that last one here, which is
        // most of a second out and reads as a tracker that cannot segment.
        assert!((clock.ms_at(12.0, 0) - 12.0 * AT_100).abs() > 600.0);
    }

    #[test]
    fn a_pass_round_the_loop_is_the_whole_map_again() {
        let map = [
            RangeTempo {
                beat: 0.0,
                bpm: 100.0,
            },
            RangeTempo {
                beat: 8.0,
                bpm: 140.0,
            },
        ];
        let clock = RangeClock::new(&map, 16.0, 100.0);
        let pass = 8.0 * AT_100 + 8.0 * AT_140;
        assert!(close(clock.ms_at(0.0, 1), pass));
        assert!(close(clock.ms_at(4.0, 2), 2.0 * pass + 4.0 * AT_100));
    }

    /// A step that lands between two quarter notes — a bar line in 7/8 —
    /// which is exactly what `score::BeatMap` could not have represented.
    #[test]
    fn a_step_on_a_seven_eight_bar_line_lands_between_two_quarters() {
        let map = [
            RangeTempo {
                beat: 0.0,
                bpm: 100.0,
            },
            RangeTempo {
                beat: 3.5,
                bpm: 140.0,
            },
        ];
        let clock = RangeClock::new(&map, 7.0, 100.0);
        assert!(close(clock.ms_at(3.5, 0), 3.5 * AT_100));
        assert!(close(clock.ms_at(4.0, 0), 3.5 * AT_100 + 0.5 * AT_140));
    }

    #[test]
    fn a_map_that_starts_late_still_starts_at_the_range() {
        let map = [RangeTempo {
            beat: 4.0,
            bpm: 140.0,
        }];
        let clock = RangeClock::new(&map, 8.0, 100.0);
        // The first four beats run at the fallback rather than at nothing.
        assert!(close(clock.ms_at(4.0, 0), 4.0 * AT_100));
        assert!(close(clock.ms_at(6.0, 0), 4.0 * AT_100 + 2.0 * AT_140));
    }

    /// A hand-written or half-migrated request must not divide by nothing.
    #[test]
    fn a_step_that_makes_no_sense_is_dropped_not_obeyed() {
        let map = [
            RangeTempo {
                beat: 0.0,
                bpm: 100.0,
            },
            RangeTempo {
                beat: 4.0,
                bpm: 0.0,
            },
            RangeTempo {
                beat: 6.0,
                bpm: f64::NAN,
            },
        ];
        let clock = RangeClock::new(&map, 8.0, 100.0);
        assert!(close(clock.ms_at(8.0, 0), 8.0 * AT_100));
        assert!(clock.ms_at(8.0, 3).is_finite());
    }

    /// An unordered map is put in order rather than walked as it arrives.
    #[test]
    fn the_steps_are_sorted_however_they_arrive() {
        let map = [
            RangeTempo {
                beat: 8.0,
                bpm: 140.0,
            },
            RangeTempo {
                beat: 0.0,
                bpm: 100.0,
            },
        ];
        let clock = RangeClock::new(&map, 16.0, 100.0);
        assert!(close(clock.ms_at(12.0, 0), 8.0 * AT_100 + 4.0 * AT_140));
    }
}

#[cfg(test)]
mod sound_type_tests {
    use super::SOUND_TYPES;

    /// The kit list exists in three places and they must agree: this
    /// whitelist, `SoundKit` in `engine.rs`, and `SOUND_TYPES` in
    /// `src/constants/metronome.ts`.
    ///
    /// They drifted once, and the failure was silent in the worst way. Snare
    /// was added to the enum, to the UI list and to all fifteen locales, but
    /// not to the whitelist — so `set_sound_type("snare")` stored "click",
    /// the button did not take, and the metronome went on playing the
    /// previous kit. No error, no rejected promise, nothing in a log.
    ///
    /// Reading the TypeScript is the point: a Rust-only test would have
    /// passed throughout, because the Rust side was self-consistent. What was
    /// broken was the agreement between the two.
    #[test]
    fn sound_types_match_the_ui() {
        let ts = std::fs::read_to_string("../src/constants/metronome.ts")
            .expect("read src/constants/metronome.ts");
        let start = ts
            .find("export const SOUND_TYPES")
            .expect("SOUND_TYPES not found in metronome.ts");
        let end = ts[start..].find("];").expect("unterminated SOUND_TYPES") + start;
        let block = &ts[start..end];

        // Every `id: "..."` in the block, in order.
        let mut ui: Vec<String> = Vec::new();
        for piece in block.split("id: \"").skip(1) {
            let id = piece.split('"').next().expect("unterminated id");
            ui.push(id.to_string());
        }

        assert!(!ui.is_empty(), "parsed no ids — the regex-free parse broke");
        assert_eq!(
            ui,
            SOUND_TYPES.iter().map(|s| s.to_string()).collect::<Vec<_>>(),
            "the UI offers a different set of kits from the ones set_sound_type accepts"
        );
    }

    /// And the whitelist actually admits every one of them — the property the
    /// bug violated, stated directly rather than inferred from the list above.
    #[test]
    fn every_offered_kit_is_accepted() {
        for kit in SOUND_TYPES {
            assert!(
                SOUND_TYPES.contains(&kit),
                "{kit} is offered but would fall back to click"
            );
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    /// A schedule of onsets `gap` quarter notes apart, which is all
    /// `score_timing_bands` reads out of one.
    fn evenly_spaced(count: u32, gap: f64) -> crate::score::ScoreSchedule {
        crate::score::ScoreSchedule {
            onsets: (0..count)
                .map(|i| crate::score::ExpectedOnset {
                    id: i,
                    beat: f64::from(i) * gap,
                    note_ids: vec![i],
                    soft: false,
                    accent: false,
                })
                .collect(),
            length_beats: f64::from(count) * gap,
            loops: false,
        }
    }

    /// The review's colours are the scorer's, or they are a second opinion
    /// the player has no way to reconcile with the number on screen.
    #[test]
    fn the_review_gets_the_same_bands_the_scorer_used() {
        // 120 BPM, a piece of sixteenths: quarter 500 ms, gap 0.25.
        let bands = score_timing_bands(evenly_spaced(8, 0.25), 500.0).unwrap();
        let expected_window = crate::timing::tempo_aware_window_ms(500.0 * 0.25);
        let expected = crate::timing::window_thresholds(expected_window);
        assert!((bands.window_ms - expected_window).abs() < 1e-9);
        assert!((bands.perfect - expected.perfect).abs() < 1e-9);
        assert!((bands.good - expected.good).abs() < 1e-9);
        assert!((bands.ok - expected.ok).abs() < 1e-9);
        assert!((bands.smallest_gap_beats - 0.25).abs() < 1e-9);
    }

    /// A schedule of quarter notes is judged on a quarter's tolerance, and a
    /// schedule of sixteenths on a sixteenth's. The two must differ, or the
    /// "smallest gap" half of the rule is not being applied at all.
    #[test]
    fn a_denser_passage_is_judged_more_tightly() {
        let quarters = score_timing_bands(evenly_spaced(8, 1.0), 500.0).unwrap();
        let sixteenths = score_timing_bands(evenly_spaced(8, 0.25), 500.0).unwrap();
        assert!(sixteenths.window_ms < quarters.window_ms);
        assert!(sixteenths.ok < quarters.ok);
    }

    /// One onset has no gap. The fallback is a quarter note, which is what
    /// `score.rs` falls back to, rather than a window of nothing.
    #[test]
    fn a_schedule_with_nothing_to_measure_falls_back_to_a_quarter() {
        let bands = score_timing_bands(evenly_spaced(1, 1.0), 500.0).unwrap();
        assert!((bands.smallest_gap_beats - 1.0).abs() < 1e-9);
    }

    #[test]
    fn a_tempo_of_nothing_is_refused_rather_than_divided_by() {
        assert!(score_timing_bands(evenly_spaced(4, 0.5), 0.0).is_err());
        assert!(score_timing_bands(evenly_spaced(4, 0.5), f64::NAN).is_err());
    }

    #[test]
    fn validate_beat_groups_accepts_a_full_16_beat_free_bar() {
        assert!(validate_beat_groups(&[16]).is_ok());
    }

    #[test]
    fn validate_beat_groups_accepts_the_minimum_single_beat() {
        assert!(validate_beat_groups(&[1]).is_ok());
    }

    #[test]
    fn validate_beat_groups_rejects_a_group_of_17() {
        let err = validate_beat_groups(&[17]).unwrap_err();
        assert_eq!(err, "each group: 1–16 beats");
    }

    #[test]
    fn validate_beat_groups_rejects_a_zero_beat_group() {
        assert!(validate_beat_groups(&[0]).is_err());
        assert!(validate_beat_groups(&[3, 0, 2]).is_err());
    }

    #[test]
    fn validate_beat_groups_rejects_totals_over_16() {
        // Every group is individually legal; only the sum breaks the cap.
        let err = validate_beat_groups(&[9, 8]).unwrap_err();
        assert_eq!(err, "total beats must be ≤ 16");
        assert!(validate_beat_groups(&[4, 4, 4, 4, 4]).is_err());
    }

    #[test]
    fn validate_beat_groups_rejects_empty_and_over_six_groups() {
        assert!(validate_beat_groups(&[]).is_err());
        assert!(validate_beat_groups(&[1, 1, 1, 1, 1, 1, 1]).is_err());
    }

    #[test]
    fn validate_beat_groups_accepts_grouped_meters_summing_to_16() {
        assert!(validate_beat_groups(&[3, 2, 2]).is_ok());
        assert!(validate_beat_groups(&[4, 4, 4, 4]).is_ok());
    }

    #[test]
    fn collapse_to_free_flattens_a_grouped_meter_preserving_the_total() {
        assert_eq!(collapse_to_free(&[3, 2, 2]), (vec![7], 7));
        assert_eq!(collapse_to_free(&[3, 3, 3, 3]), (vec![12], 12));
    }

    #[test]
    fn collapse_to_free_is_idempotent_on_an_already_flat_bar() {
        assert_eq!(collapse_to_free(&[5]), (vec![5], 5));
    }

    #[test]
    fn collapse_to_free_result_is_always_valid() {
        for groups in [
            vec![1],
            vec![4],
            vec![3, 2, 2],
            vec![4, 4, 4, 4],
            vec![],
            vec![16, 16],
        ] {
            let (collapsed, total) = collapse_to_free(&groups);
            assert!(
                validate_beat_groups(&collapsed).is_ok(),
                "collapse_to_free({groups:?}) produced {collapsed:?}"
            );
            assert_eq!(collapsed, vec![total]);
        }
    }

    // -----------------------------------------------------------------
    // Store restore — `lib.rs` used to validate only the group COUNT
    // -----------------------------------------------------------------

    #[test]
    fn validate_beat_groups_returns_the_bar_total() {
        assert_eq!(validate_beat_groups(&[3, 2, 2]).unwrap(), 7);
        assert_eq!(validate_beat_groups(&[16]).unwrap(), 16);
        assert_eq!(validate_beat_groups(&[1]).unwrap(), 1);
    }

    /// `[200, 100]` passed the old length-only check and then overflowed
    /// `groups.iter().sum::<u8>()` — a panic in debug, a wrapped nonsense
    /// `time_signature` in release.
    #[test]
    fn validate_beat_groups_rejects_totals_that_would_overflow_u8() {
        assert!(validate_beat_groups(&[200, 100]).is_err());
        assert!(validate_beat_groups(&[255, 255, 255]).is_err());
    }

    #[test]
    fn restore_keeps_a_valid_stored_grouping() {
        assert_eq!(
            restore_beat_groups(Some(vec![3, 2, 2]), 4, false),
            (vec![3, 2, 2], 7, false)
        );
    }

    #[test]
    fn restore_falls_back_to_the_migration_for_invalid_groupings() {
        // Overflowing pair — must not reach the state.
        assert_eq!(
            restore_beat_groups(Some(vec![200, 100]), 3, false),
            (vec![3], 3, false)
        );
        // Empty array — the old code left groups and time_signature
        // inconsistent (groups untouched, total never recomputed).
        assert_eq!(
            restore_beat_groups(Some(vec![]), 5, false),
            (vec![5], 5, false)
        );
        // Absent key on an old save.
        assert_eq!(restore_beat_groups(None, 6, false), (vec![6], 6, false));
        // Out-of-range timeSignature lands on 4/4 rather than a bar the
        // engine cannot click.
        assert_eq!(restore_beat_groups(None, 99, false), (vec![4], 4, false));
    }

    /// The retired "Never accent" option persisted `timeSignature: 0`.
    /// FREE mode is its modern spelling, so an old store restores into it
    /// rather than silently becoming an accented 4/4.
    #[test]
    fn restore_maps_legacy_never_accent_to_free_mode() {
        assert_eq!(restore_beat_groups(None, 0, false), (vec![4], 4, true));
        assert_eq!(
            restore_beat_groups(Some(vec![]), 0, false),
            (vec![4], 4, true)
        );
        // A store that already carries real groups is NOT reinterpreted,
        // even if timeSignature happens to be stale.
        assert_eq!(
            restore_beat_groups(Some(vec![3, 2]), 0, false),
            (vec![3, 2], 5, false)
        );
    }

    #[test]
    fn restore_repairs_a_free_mode_store_that_carries_multiple_groups() {
        // FREE mode implies exactly one group (`collapse_to_free`).
        assert_eq!(
            restore_beat_groups(Some(vec![3, 2, 2]), 7, true),
            (vec![7], 7, true)
        );
    }

    #[test]
    fn restore_always_keeps_total_equal_to_the_sum_of_groups() {
        for (stored, ts, free) in [
            (Some(vec![3u8, 2]), 4u8, false),
            (Some(vec![]), 7, false),
            (Some(vec![200, 100]), 0, false),
            (Some(vec![3, 2, 2]), 7, true),
            (None, 99, false),
        ] {
            let (groups, total, _) = restore_beat_groups(stored, ts, free);
            assert_eq!(total as u32, groups.iter().map(|&g| g as u32).sum::<u32>());
            assert!(validate_beat_groups(&groups).is_ok());
        }
    }

    // -----------------------------------------------------------------------
    // O1b — `persist_state` must not invent an `instrument` key
    // -----------------------------------------------------------------------

    /// The bug: a fresh install's first `set_bpm` / `set_volume` / `set_theme`
    /// wrote the backend default (`Other`) into an empty store, and the
    /// frontend then read that key as "returning user" and skipped the wizard.
    #[test]
    fn default_instrument_is_not_written_into_a_store_without_one() {
        assert!(!should_persist_instrument(Instrument::Other, None));
        assert!(!should_persist_instrument(Instrument::default(), None));
    }

    #[test]
    fn a_chosen_instrument_creates_the_key() {
        for inst in [
            Instrument::Drums,
            Instrument::ElectricGuitar,
            Instrument::AcousticGuitar,
            Instrument::Bass,
            Instrument::Piano,
        ] {
            assert!(
                should_persist_instrument(inst, None),
                "{inst:?} is a real choice and must be persisted"
            );
        }
    }

    /// Once the key exists it is kept in sync unconditionally — including a
    /// deliberate `Other`, which a legacy store or an explicit UI pick can
    /// hold. Freezing it would strand the user on a stale instrument.
    #[test]
    fn an_existing_key_is_always_updated() {
        let stored = serde_json::json!("electric-guitar");
        assert!(should_persist_instrument(
            Instrument::Other,
            Some(&stored)
        ));
        let stored_other = serde_json::json!("other");
        assert!(should_persist_instrument(
            Instrument::Other,
            Some(&stored_other)
        ));
        assert!(should_persist_instrument(Instrument::Bass, Some(&stored)));
    }

    // -----------------------------------------------------------------------
    // Your own kit — the two commands that go looking for a folder
    // -----------------------------------------------------------------------

    /// THE FOLDER DIALOG MUST NOT BE A SYNCHRONOUS COMMAND.
    ///
    /// A `#[tauri::command]` that is not `async` runs inline on the thread
    /// that dispatched the IPC message — the main thread — and
    /// `blocking_pick_folder` asks the MAIN THREAD to put a dialog up and
    /// then waits for the answer. On the main thread that is a deadlock in
    /// one move: the request to open the dialog queues behind the call
    /// waiting for it, so no dialog ever appears and the window stops
    /// responding, with nothing on screen and nothing in the log to say
    /// why. The musician's only clue is that "Choose a folder…" kills the
    /// app.
    ///
    /// A compile-time claim rather than a runtime one, because a deadlock
    /// cannot be asserted on: this only type-checks while `pick_kit_folder`
    /// returns a future, so a change back to a plain `fn` breaks the build
    /// here instead of the app on somebody's desk.
    #[test]
    fn the_folder_dialog_runs_off_the_main_thread() {
        fn only_an_async_command<F: std::future::Future>(_: fn(AppHandle) -> F) {}
        only_an_async_command(pick_kit_folder);

        // And its neighbour, for the smaller version of the same reason: a
        // `read_dir` on a network share or a sleeping external drive is
        // seconds, and seconds on the main thread is a window that does not
        // repaint.
        fn only_an_async_inspect<F: std::future::Future>(_: fn(String) -> F) {}
        only_an_async_inspect(inspect_kit_folder);
    }

    // -----------------------------------------------------------------------
    // O1b — a fresh install opens the main window, not the widget
    // -----------------------------------------------------------------------

    /// The bug: `lastWindow` is written only by `show_main` / `show_floating`,
    /// so on a fresh install it is absent — and the old `"floating"` default
    /// meant `app_ready` never showed the main window. The onboarding wizard
    /// mounted and played its preview click inside a window nobody could see.
    #[test]
    fn a_fresh_install_starts_on_the_main_window() {
        assert_eq!(resolve_startup_window(None), "main");
    }

    #[test]
    fn a_stored_choice_is_honoured_verbatim() {
        assert_eq!(resolve_startup_window(Some("main")), "main");
        assert_eq!(resolve_startup_window(Some("floating")), "floating");
        // Anything unrecognised keeps its old meaning at the call sites
        // ("not main" => the floating widget), rather than being repaired
        // into `main` and stealing focus from a returning widget user.
        assert_eq!(resolve_startup_window(Some("widget")), "widget");
        assert_ne!(resolve_startup_window(Some("")), "main");
    }

    /// A drummer with a laptop and an interface keeps a pair of outputs for
    /// each: the click on 3-4 at church and on 1-2 at the kitchen table,
    /// without touching the picker either way.
    #[test]
    fn the_stored_pair_is_remembered_per_device() {
        let pairs = serde_json::json!({ "": 0, "UMC204HD 192k": 1, "Scarlett 18i20": 2 });
        assert_eq!(stored_output_pair(&pairs, Some("UMC204HD 192k")), 1);
        assert_eq!(stored_output_pair(&pairs, Some("Scarlett 18i20")), 2);
        assert_eq!(
            stored_output_pair(&pairs, None),
            0,
            "the system default device has its own entry, under the empty name"
        );
        assert_eq!(
            stored_output_pair(&pairs, Some("a headset nobody has chosen")),
            0,
            "a device with no stored pair plays on outputs 1-2"
        );
        assert_eq!(
            stored_output_pair(&serde_json::Value::Null, Some("anything")),
            0,
            "and so does every device before anyone has chosen at all"
        );
    }

    /// The store is a JSON file a user can open. Half a pair is not a pair,
    /// and a pair that does not fit a  is not one either.
    #[test]
    fn a_hand_edited_pair_that_makes_no_sense_is_outputs_one_and_two() {
        let pairs = serde_json::json!({
            "a": -1,
            "b": "3-4",
            "c": 1.5,
            "d": 99_999_999_999_i64,
        });
        for name in ["a", "b", "c"] {
            assert_eq!(stored_output_pair(&pairs, Some(name)), 0, "{name}");
        }
        assert_eq!(
            stored_output_pair(&pairs, Some("d")),
            0,
            "a pair past the ceiling is ignored, not clamped onto some other output"
        );
        assert_eq!(
            stored_output_pair(&serde_json::json!({ "e": MAX_OUTPUT_PAIR }), Some("e")),
            MAX_OUTPUT_PAIR,
            "and the ceiling itself is still a pair"
        );
    }
}

#[cfg(test)]
mod evaluation_turn_tests {
    use super::*;

    #[test]
    fn a_take_closes_only_an_input_it_opened_and_no_session_listens_on() {
        assert!(take_closes_input(true, false));
        assert!(!take_closes_input(false, false), "someone else's input");
        assert!(!take_closes_input(true, true), "a Session started listening on it since");
        assert!(!take_closes_input(false, true));
    }

    #[test]
    fn the_synchronous_take_commands_wait_for_an_input_start_in_progress() {
        let rt = tokio::runtime::Builder::new_current_thread().build().unwrap();
        let held = rt.block_on(EVALUATION_TURN.lock());
        let (tx, rx) = std::sync::mpsc::channel();
        let waiter = std::thread::spawn(move || {
            let _turn = evaluation_turn_blocking();
            tx.send(()).unwrap();
        });
        assert!(rx.recv_timeout(std::time::Duration::from_millis(100)).is_err(), "it waited");
        drop(held);
        rx.recv_timeout(std::time::Duration::from_secs(5)).expect("and went once it was free");
        waiter.join().unwrap();
    }
}

#[cfg(test)]
mod hear_take_tests {
    use super::*;
    use crate::take_audio::{CapturedAudio, HeardTake, HeardTakeSlot};
    use std::sync::Arc;

    fn held_take(heard: &HeardTakeState) {
        let audio = CapturedAudio { samples: vec![0.1; 10_000], rate: 1000, first_ns: 0, detection_delay_ns: 0 };
        let bars: Vec<(f64, f64)> = (0..4).map(|k| (2000.0 + k as f64 * 2000.0, 4000.0 + k as f64 * 2000.0)).collect();
        assert!(heard.0.keep(HeardTake::new(1, audio, 0.0, &bars), heard.0.epoch()));
    }

    /// c5b1: every door that raises the transport takes a hear-back out of
    /// the take slot first, played out or not, and the flag rises after it.
    #[test]
    fn a_start_cuts_a_hear_back_before_the_transport_rises() {
        let heard = HeardTakeState(HeardTakeSlot::new());
        held_take(&heard);
        let handoff = crate::take::TakeHandoff::new();
        let mut s = crate::state::AppState::default();
        assert!(!s.is_playing);
        heard.0.start(&handoff, heard.0.slice(1, 1, 1).unwrap()).unwrap();
        assert!(handoff.is_playing_back());
        raise_transport(&mut s, &heard, &handoff);
        assert!(s.is_playing);
        assert!(!handoff.is_playing_back(), "the bar would have silenced the click");
        // and with nothing in the slot it only raises the flag
        let mut s = crate::state::AppState::default();
        raise_transport(&mut s, &heard, &handoff);
        assert!(s.is_playing);
    }

    /// The jam's own listen-back is left as it is today: a Start does not
    /// take it out of the slot.
    #[test]
    fn a_start_leaves_the_jams_listen_back_as_it_was() {
        let heard = HeardTakeState(HeardTakeSlot::new());
        let handoff = crate::take::TakeHandoff::new();
        handoff.set_play(Some(crate::take::TakePlayback { pcm: Arc::new(vec![0.0; 8]), sample_rate: 48_000 }));
        let mut s = crate::state::AppState::default();
        raise_transport(&mut s, &heard, &handoff);
        assert!(handoff.is_playing_back());
    }

    /// c5b1b, review M1: the input's stop empties the slot, and so does a
    /// pitch pass that BEGINS while the input is stopping (a Take closed by
    /// the analyzer between `stop_evaluation`'s first forget and the
    /// analyzer's join) and finishes after the input is off. The pass is a
    /// real thread that outlives the join, as `yames-take-notes` does.
    #[test]
    fn the_inputs_stop_empties_the_slot_even_for_a_pass_begun_during_it() {
        let heard = HeardTakeState(HeardTakeSlot::new());
        let handoff = crate::take::TakeHandoff::new();
        held_take(&heard);
        assert!(heard.0.held(1).held);
        // stop_evaluation, its first step
        heard_input_stops(&heard, &handoff);
        assert!(!heard.0.held(1).held, "the input stopped and the Take was kept");
        // the analyzer, still alive, closes a Take: the pass reads the epoch
        let slot = heard.0.clone();
        let (go, wait) = std::sync::mpsc::channel::<()>();
        let analyzer = std::thread::spawn(move || {
            let epoch = slot.epoch();
            std::thread::spawn(move || {
                wait.recv().unwrap();
                let audio = CapturedAudio { samples: vec![0.1; 10_000], rate: 1000, first_ns: 0, detection_delay_ns: 0 };
                let bars: Vec<(f64, f64)> = (0..4).map(|k| (2000.0 + k as f64 * 2000.0, 4000.0 + k as f64 * 2000.0)).collect();
                slot.keep(HeardTake::new(2, audio, 0.0, &bars), epoch)
            })
        });
        // `ta.stop()`: the analyzer joins; its pass runs on
        let pass = analyzer.join().unwrap();
        // stop_evaluation, after the join
        heard_input_stops(&heard, &handoff);
        go.send(()).unwrap();
        assert!(!pass.join().unwrap(), "a pass begun during the stop kept its audio");
        assert!(!heard.0.held(2).held);
        assert_eq!(heard.0.held_bytes(), 0, "the player's audio is held with the input off");
    }

    /// c5b1b, review L1: the input's stop takes a hear-back out of the take
    /// slot, still playing or not, so no bar of the player stays in RAM.
    #[test]
    fn the_inputs_stop_takes_a_hear_back_out_of_the_take_slot() {
        let heard = HeardTakeState(HeardTakeSlot::new());
        let handoff = crate::take::TakeHandoff::new();
        held_take(&heard);
        heard.0.start(&handoff, heard.0.slice(1, 1, 1).unwrap()).unwrap();
        assert!(handoff.is_playing_back());
        heard_input_stops(&heard, &handoff);
        assert!(!handoff.is_playing_back(), "a bar of the player stayed in the take slot");
    }

    /// c5b1c, review L4: `stop_evaluation`'s second forget runs on an early
    /// return (a `?` on a poisoned lock) and on a panic (in `ta.stop()`), not
    /// only on the path that reaches it: a Take kept after the first forget
    /// is gone either way.
    #[test]
    fn the_inputs_second_stop_runs_on_an_early_return_and_a_panic() {
        let heard = HeardTakeState(HeardTakeSlot::new());
        let handoff = crate::take::TakeHandoff::new();
        let poisoned = std::sync::Mutex::new(());
        let _ = std::panic::catch_unwind(|| {
            let _g = poisoned.lock().unwrap();
            panic!("another thread panicked holding it");
        });
        let stop = |panics: bool| -> Result<(), String> {
            heard_input_stops(&heard, &handoff);
            let _again = HeardInputStopsAgain { heard: &heard, handoff: &handoff };
            // a pass begun during the stop keeps its Take (it read the new epoch)
            assert!(heard.0.keep(take_for_l4(), heard.0.epoch()));
            if panics {
                panic!("ta.stop() panicked after its join");
            }
            let _g = poisoned.lock().map_err(|e| format!("Lock failed: {e}"))?;
            unreachable!("the lock is poisoned");
        };
        assert!(stop(false).is_err());
        assert_eq!(heard.0.held_bytes(), 0, "an early return kept the player's audio");
        assert!(std::panic::catch_unwind(std::panic::AssertUnwindSafe(|| stop(true))).is_err());
        assert_eq!(heard.0.held_bytes(), 0, "a panic kept the player's audio");
    }

    fn take_for_l4() -> HeardTake {
        let audio = CapturedAudio { samples: vec![0.1; 10_000], rate: 1000, first_ns: 0, detection_delay_ns: 0 };
        let bars: Vec<(f64, f64)> = (0..4).map(|k| (2000.0 + k as f64 * 2000.0, 4000.0 + k as f64 * 2000.0)).collect();
        HeardTake::new(2, audio, 0.0, &bars)
    }

    fn a_jam_take_recording(root: &std::path::Path, handoff: &crate::take::SharedTake) -> crate::take::TakeSession {
        let mut session = crate::take::TakeSession::default();
        session
            .start(crate::take::TakeStart {
                app_data: root,
                jam_id: "blues",
                handoff,
                mic: None,
                out_sr: 48_000,
                round_trip_us: 0,
                out_sr_watch: None,
                owns_input: false,
                position: None,
                loopback: None,
            })
            .expect("the jam take starts");
        session
    }

    /// c5b1b, review Q8: `hear_take`'s refusals. Not with the click running,
    /// not while a jam take records, not for a Take or a bar not held; and a
    /// refusal hands nothing to the take slot.
    #[test]
    fn hear_take_refuses_while_the_click_runs_and_while_a_jam_take_records() {
        let heard = HeardTakeState(HeardTakeSlot::new());
        let handoff: crate::take::SharedTake = Arc::new(crate::take::TakeHandoff::new());
        let state = std::sync::Mutex::new(crate::state::AppState::default());
        let takes = TakeState(std::sync::Mutex::new(crate::take::TakeSession::default()));
        // nothing held
        assert!(hear_take_in(1, 1, 1, &state, &takes, &heard, &handoff).is_err());
        held_take(&heard);
        assert!(hear_take_in(2, 1, 1, &state, &takes, &heard, &handoff).is_err(), "another Take's serial");
        assert!(hear_take_in(1, 9, 9, &state, &takes, &heard, &handoff).is_err(), "a bar not held");
        // the click runs
        state.lock().unwrap().is_playing = true;
        let e = hear_take_in(1, 1, 1, &state, &takes, &heard, &handoff).unwrap_err();
        assert!(e.contains("click"), "{e}");
        assert!(!handoff.is_playing_back());
        state.lock().unwrap().is_playing = false;
        // a jam take records
        let root = std::env::temp_dir().join(format!("yames-hear-take-{}", crate::clock::now_ns()));
        std::fs::create_dir_all(&root).unwrap();
        *takes.0.lock().unwrap() = a_jam_take_recording(&root, &handoff);
        let e = hear_take_in(1, 1, 1, &state, &takes, &heard, &handoff).unwrap_err();
        assert!(e.contains("recording"), "{e}");
        assert!(!handoff.is_playing_back(), "a refused hear-back reached the take slot");
        let _ = takes.0.lock().unwrap().stop(&handoff);
        let _ = std::fs::remove_dir_all(&root);
        // and with neither, it plays
        let back = hear_take_in(1, 1, 1, &state, &takes, &heard, &handoff).unwrap();
        assert!(handoff.is_playing_back());
        assert!(heard.0.stop(&handoff, back.generation));
    }
}

