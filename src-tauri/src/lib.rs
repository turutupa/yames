/// Where the output callback says it is inside itself, for the counting
/// allocator `click-jitter-probe` installs. `pub` because the allocator
/// lives in that binary, which can only see the crate's public surface.
pub mod alloc_probe;
/// The click-jitter probe inside the real app, armed by `YAMES_CALLBACK_PROBE=1`.
mod app_probe;
pub mod audio_input;
mod callback_priority;
pub mod calibration_cache;
pub mod lag_evidence;
// Android (M7, the MVP): the phone runs the same grading as a desktop — the
// mic, the onset detector, the timing analyzer, the scorer and the store are
// all compiled for it. What it does not compile is what cannot build there or
// has no meaning on a phone: MIDI (midir has no Android backend), the tray and
// the window manager. Those carry `#[cfg(desktop)]` below and in `run()`;
// MIDI is a no-device stand-in (`midi_android.rs`).
/// The phone's output stream (from the `mobile` branch, M04): Android drives
/// `oboe` directly because cpal's Oboe backend asks for neither the
/// low-latency path nor the device's own sample rate. The engine's callback
/// body is shared and unchanged.
#[cfg(target_os = "android")]
mod android_audio;
/// Route changes on a phone: a stream AAudio closed under a headphone, USB or
/// Bluetooth change is reopened from this module's thread (M7, review).
#[cfg(target_os = "android")]
mod android_route;
// The phone's INPUT stream lives in `android_input.rs`, as a child module of
// `audio_input` (it fills the same private ring and slots).
mod clock;
mod coach;
mod commands;
/// The practice store (ROADMAP 1.1). `pub` for the same reason `session`
/// and `timing` are: the store's own types are what a future integration
/// test would import.
pub mod db;
/// The Downloads folder, watched while Songs is open (`plans/SONGS.md` S0.9).
/// `pub` for the reason `db` is: its rules are pure and its tests are its own.
pub mod downloads;
mod engine;
// `findings`, `score` and `srs` are the coach's judgement, the score format
// it judges against, and the schedule it reviews on. They are `pub` for the
// same reason `timing` is: nothing in the command surface reaches them yet
// (the review wave wires the IPC), and a private module of unused public
// functions is a page of dead-code warnings.
pub mod findings;
// Tests for the crash-safe settings store in vendor/tauri-plugin-store (#147).
#[cfg(test)]
mod settings_store_durability;
pub mod instrument;
mod jam;
mod kit;
// midir has no Android backend; a phone compiles a no-device stand-in with
// the same surface (`midi_android.rs`), so no MIDI call site needs a cfg.
#[cfg_attr(target_os = "android", path = "midi_android.rs")]
mod midi;
mod models;
pub mod detect;
// Free play: key, chord and inside/outside from the notes heard (M7).
pub mod harmony;
pub mod onset;
pub mod onset_flux;
/// The score a player is playing against, and — roadmap 2.4 — what came
/// back from a pass at it. `pub` for the same reason the three below are.
pub mod score;
// `pitch` is `pub` for the same reason the three below are: the fixture
// suite in `tests/pitch_fixtures.rs` and the `pitch-inspect` bin are
// separate crates and can only see `pub` items. Nothing in the Tauri
// command surface reaches it yet — the review screen is the next wave.
pub mod pitch;
// `session`, `session_log`, and `timing` are exposed `pub` so the
// integration tests in `tests/dsp_fixtures.rs` can import
// `score_feedbacks`, `BeatFeedback`, and `SessionReport` directly.
// The crate's actual API surface is still defined by the Tauri command
// handlers in `commands.rs` — these `pub` modules are an
// implementation detail visible only to the test harness.
pub mod session;
mod session_audio;
pub mod session_log;
/// The song the engine plays — the tempo map, the range and the band from an
/// imported file (`plans/SONGS.md` A1/A4/A6).
mod song;
mod speech_out;
mod output_park;
/// The General MIDI synthesiser every track the recorded band cannot play
/// goes through, and the lock-free ring that keeps it off the audio callback
/// (`plans/tasks/songs/W28-HEAR-THE-SONG.md`).
pub mod synth;
pub mod srs;
mod state;
/// Who asks for the camera, and how often (W21, item 5). Windows only; the
/// other two platforms do it themselves and the module says how.
mod camera_permission;
/// Everything this computer plays, when that is what a take is made of
/// (W30). Its own input stream, its own callback, nothing on the output one.
mod loopback;
mod take;
pub mod take_audio;
pub mod take_diagnostics;
pub mod capture;
pub mod capture_outbox;
/// The camera's recording, beside the take it belongs to (W21,
/// `plans/SONGS.md` A9/A10). Nothing in it goes near the audio threads.
mod take_video;
pub mod timing;
mod tts;
// "Get beta updates": the updater's feed chosen at run time (card #156). A
// phone has the two commands too, refusing (no desktop updater there).
mod update_channel;
use update_channel::{update_check, update_install};
// The player's zoom: may this computer's webview zoom (no on macOS < 11).
mod ui_zoom;
use ui_zoom::ui_zoom_supported;
mod voices;

/// Everything `src/bin/click-jitter-probe.rs` needs, and nothing more.
///
/// The probe is a separate crate (Cargo compiles `src/bin/*` against the
/// `yames_lib` rlib), so it can only see `pub` items. Rather than making
/// `engine`, `state`, `coach` and `commands` public wholesale — they are
/// implementation details of the Tauri command surface — this facade
/// re-exports the exact handful of symbols the audio-safety gate uses.
pub mod probe {
    /// `--late-pass`: the post-Take pass, on a thread demoted the way
    /// `yames-take-notes` is.
    pub use crate::coach::lower_current_thread_priority;
    pub use crate::timing::late_grade;
    /// The other half of the audio-safety gate: the callback raises this for
    /// the span of its own body and the probe's `#[global_allocator]` counts
    /// every allocation and free made while it is up. See `alloc_probe`.
    pub use crate::alloc_probe::in_callback;
    /// How the cpal callback threads were scheduled: `(mmcss, fallback,
    /// failed)`. Always `(0, 0, 0)` off Windows. See `callback_priority`.
    pub use crate::callback_priority::counts as callback_priority_counts;
    pub use crate::clock::now_ns;
    // `--capture`: the recording session's sync chirp goes through these.
    pub use crate::engine::SpeechSlots;
    pub use crate::engine::{CallbackProbe, CallbackSample, MetronomeEngine};
    /// The jitter probe's `--jam` flag builds a table directly: it runs the
    /// engine headless, with no Tauri command surface to call `set_jam`
    /// through.
    pub use crate::jam::{
        band_state_for_bar, compile as compile_jam, compile_with_kit as compile_jam_with_kit,
        compile_with_voices as compile_jam_with_voices, reference_bank, reference_perc,
        JamBandState, JamBassLine, JamConfig, JamDropOut, JamKeysLine, JamMix, JamPattern,
        JamPosition, JamPracticeConfig, JamTable, JamTrade, JamVoices,
    };
    /// The recorded bass and keys. `--jam-voice <dir>` plays a folder of
    /// notes, so the gate covers the path a melodic bank takes to the mixer:
    /// a MONO buffer through the drum bus, a round robin decided on the
    /// tick, and a raised-cosine release on every note the line's cap ends —
    /// which is the one per-sample `cos` anywhere near the callback.
    pub use crate::voices::{load as load_voice_bank, MelodicBank};
    /// The drums. Every kit is decoded on the command thread and travels
    /// inside the table, so the gate covers the sound source the audio
    /// thread actually reads — including `--jam-kit <dir>`, a folder of the
    /// musician's own samples, which is the one that was never in the
    /// binary at all.
    pub use crate::kit::{load as load_kit, perc_ids, KitBank, KitVoice};
    /// The take recorder. `--jam-take` runs one during the measurement, so
    /// the gate covers the ring the output callback writes into and the
    /// writer thread draining it to disk underneath the stream.
    pub use crate::take::{SharedTake, TakeHandoff, TakeRing, TakeSession, TakeStart};
    /// c5b1 — `--hear-take`: the last heard Take's slot, filled with a fake
    /// capture, and a bar of it played through the take slot between spans
    /// of the click, the way `hear_take` and a Start do it.
    pub use crate::take_audio::{CapturedAudio, HeardTake, HeardTakeSlot};
    /// W30 — and the other kind of take. `--jam-loopback-take` opens a real
    /// capture on the output endpoint, so the gate covers the output callback
    /// with a SECOND device's callback running beside it and a writer thread
    /// draining, resampling and folding its ring underneath.
    pub use crate::loopback::{open as open_loopback, LoopbackCapture, LoopbackFormat};
    pub use crate::take::TakeLoopback;
    /// The song. `--song` builds a transport and a backing track directly and
    /// hands the engine the compiled table, for the reason `--jam` compiles a
    /// jam here: the probe runs headless and there is no `load_song` command
    /// to call. The gate then covers the one path where the callback walks a
    /// table of sample positions rather than counting ticks — the loop seam
    /// and the tempo step included.
    /// The General MIDI half of a song's band. `--song` builds a guitar
    /// track and starts a renderer, so the gate covers the one thing on the
    /// callback that another thread is feeding: `ready`, `at` and `consume`
    /// on `SynthRing`, under a fader moving and a seek every few seconds.
    pub use crate::synth::{load_font, SynthPlayer, SynthRing};
    pub use crate::song::{
        compile as compile_song, SongBacking, SongBar, SongMix, SongNote, SongRange, SongRole,
        SongSounds, SongTable, SongTempo, SongTrack, SongTransport,
    };

    pub use crate::state::{create_shared_state, AppState, SharedState};
    pub use crate::timing::create_beat_log;

    #[cfg(feature = "coach-llm")]
    pub use crate::coach::{
        ask, cancel_generation, create_shared_engine, generate, load_model, load_router,
        unload_model, warm, AskMode, AskOutcome, AskRequest, GenKind, SharedCoachEngine,
        ASK_MAX_DEADLINE_MS,
    };
    #[cfg(feature = "coach-llm")]
    pub use crate::models::CURRENT_BRAIN_FAMILY;
}

use audio_input::create_shared_audio_input;
use app_probe::callback_probe_report;
use calibration_cache::create_shared_calibration_cache;
use coach::create_shared_engine;
use commands::{
    cancel_generation, set_coach_hold, cancel_model_download, clear_all_sessions, clear_calibration_cache_entry,
    clear_midi_binding, clear_session, clear_session_logs, coach_ask, coach_generate,
    configure_speed_ramp, connect_midi_device,
    delete_models, delete_preset, delete_score, delete_session, discard_recording,
    disconnect_midi_device,
    export_session_logs, get_active_tab, get_calibration_cache_entry, get_calibration_offset,
    get_coach_capabilities, get_evaluation_state, get_final_session_report, get_midi_bindings,
    get_model_status,
    get_drill_runs,
    get_models_path, get_score, get_session_history, get_session_log, get_session_report, get_state,
    get_system_memory_mb,
    // W2 — the practice store (ROADMAP 1.1).
    get_score_source, list_attempt_times_since, list_scores, query_attempts, query_history,
    save_attempt, save_score,
    // W14 — "come back to this", off settings.json and onto migration three.
    clear_due, list_due, save_due,
    // The learning paths' store: migration five.
    list_clean_tempo_spans, list_exercise_ceilings, list_path_states, list_path_takes,
    save_path_state, save_path_take,
    // W10 — the door to the coach's judgement (findings.rs) and its ears (pitch.rs).
    analyze_attempt, analyze_take_pitch,
    get_waveform, is_coach_loaded, list_audio_input_devices, list_audio_output_devices,
    list_calibration_cache, list_midi_devices, list_presets, list_session_logs, load_coach_model,
    clear_score_schedule, close_open_segment, get_take_grade, get_take_grade_with_notes, load_score_schedule, set_take_diagnostics, capture_start, capture_end, capture_status, capture_set_context, capture_mark, capture_free_begin, capture_free_end, capture_reveal, capture_zip, capture_sessions, capture_outbox_prepare, capture_outbox_chunk, capture_outbox_clear, notify_settings_change, set_listen_demo,
    // W12 — the bands the review colours a note by, from the scorer's own rule.
    score_timing_bands,
    open_url, reveal_in_folder, reorder_presets, save_drill_run, save_preset, save_session,
    save_window_position, set_active_tab, set_always_on_top,
    set_audio_output_device, set_audio_output_pair, set_bpm, set_calibration_offset, set_input_gain,
    set_instrument,
    set_beat_groups, set_free_mode, set_midi_binding, set_playing, set_timed_transport_paused, set_sound_type, set_subdivision, set_theme,
    app_ready, set_volume, set_widget_always_on_top, set_widget_mode, show_floating, show_main,
    start_evaluation, start_model_download, start_playback, start_recording, start_speed_ramp,
    start_speed_ramp_from, start_voice_repair, stop_evaluation, stop_playback, stop_recording,
    arm_count_in, inspect_kit_folder, pick_kit_folder, set_accent_mode, set_jam, set_jam_position, warm_jam, harmony_start, harmony_mark_bar, harmony_set_tempo, harmony_stop, release_jam_sounds, refresh_audio_devices, set_app_in_background, stop_speed_ramp, toggle_playback, tts_list_voices, tts_set_voice, tts_set_volume, tts_speak,
    tts_stop, tts_voice_diagnostics, unload_coach_model, write_model_chunk, DownloadState,
    check_take_sound, delete_take, list_takes, play_take, start_take, stop_take, stop_take_playback,
    takes_dir_size,
    // c5b1 — "Hear bar N": the last heard Take, a bar at a time.
    forget_heard_take, hear_take, heard_take, stop_hear_take, HeardTakeState,
    // W9 — the engine plays a song (`plans/SONGS.md` A1/A4/A6).
    clear_song, load_song, pick_sound_font, seek_song, set_song_mix, set_song_range,
    set_song_sound_font,
    // W19 — the download is caught, and the file opens with Yames (S0.9).
    default_downloads_dir, dismiss_download_offer, read_offered_file, start_download_watch,
    stop_download_watch, take_pending_open,
    // W19 — the library is "recently played", and the file comes back out.
    export_practice_data, export_score_source, mark_score_opened,
    EngineState, JamGainState, JamKitState, JamVoiceState, SongSourceState, SongSynthState,
    TakeState,
};
// W21 — the camera's recording. Its own module, because the file it writes
// comes from the webview rather than from the engine, and nothing about it
// touches a ring, a handoff or a callback.
// W25 — and the clip the player saves out of one, which is the same module's
// other half: the player's file, at a path they chose in a save dialog.
use take_video::{
    clip_save_append, clip_save_begin, clip_save_discard, clip_save_finish, take_video_append,
    take_thumb_write, take_video_begin, take_video_discard, take_video_finish, ClipState,
    VideoState,
};
use engine::MetronomeEngine;
use midi::create_shared_midi;
use onset::{create_shared_onset_detector, SharedTempoContext, TempoContext};
use session::create_shared_session_accumulator;
#[cfg_attr(mobile, allow(unused_imports))]
use state::{create_shared_state, SharedState};
use std::sync::{Arc, Mutex};
#[cfg(desktop)]
use std::sync::atomic::{AtomicBool, Ordering};
use tauri::Manager;
#[cfg(desktop)]
use tauri::{
    menu::{Menu, MenuItem},
    tray::TrayIconBuilder,
};
use tauri_plugin_store::StoreExt;
use timing::{create_beat_log, TimingAnalyzer};
use tts::{create_shared_tts, create_shared_tts_active, create_shared_tts_dim};

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    // Loud, one-shot banner so the dev can see at process start whether
    // the session-audio WAV dump is armed. In release builds the gate is
    // always false (cfg(debug_assertions) gate inside is_enabled).
    if session_audio::is_enabled() {
        eprintln!(
            "[yames] session-audio recording ENABLED (debug build default). \
             Each session will dump a paired .wav next to its .json log. \
             Set {}=1 to disable.",
            session_audio::DISABLE_ENV_VAR
        );
    } else {
        // We only reach this branch in two cases: (1) release build,
        // where recording is hard-coded off, or (2) the dev explicitly
        // set DISABLE_ENV_VAR. The banner doesn't try to distinguish —
        // either way, no WAVs will be written.
        eprintln!("[yames] session-audio recording disabled.");
    }

    // Startup-complete flag: gates the WindowEvent::Moved handler so that
    // position moves that happen during app initialization (centering, set_position
    // restore) don't overwrite the persisted position in the store.
    // A phone has no window to move.
    #[cfg(desktop)]
    let startup_complete = Arc::new(AtomicBool::new(false));
    #[cfg(desktop)]
    let startup_complete_events = Arc::clone(&startup_complete);

    // tauri_plugin_decorum is Win/Linux only — its init() panics on macOS (cocoa null ptr).
    #[allow(unused_mut)]
    let mut builder = tauri::Builder::default()
        // W19 — the files the OS asked Yames to open. Managed on the Builder,
        // BEFORE the single-instance plugin below, not in `setup()`: a second
        // copy's hand-off can arrive before `setup()` has run, and the
        // callback reads this state — unmanaged, that read is a panic inside
        // a window callback, i.e. a crash at launch when two song files are
        // opened at once. State managed here exists from the moment the app
        // does.
        .manage(commands::PendingOpenState::default());

    // Desktop only: one instance at a time, the updater (stores update apps),
    // the process plugin and decorum (a title bar). A phone has none of them.
    #[cfg(desktop)]
    #[allow(unused_mut)]
    let mut builder = builder
        // W19 — one Yames at a time, and it MUST be the first plugin
        // registered (the plugin's own documentation is explicit about it).
        //
        // Double-clicking a Guitar Pro file while Yames is open starts a
        // second process; this hands that process's command line to the
        // window already running and exits it, rather than letting two
        // copies fight over the audio device and `settings.json`. `cwd` is
        // the second copy's working folder: a relative path typed in a
        // terminal means a file there, not in ours.
        .plugin(tauri_plugin_single_instance::init(|app, argv, cwd| {
            commands::announce_opened_paths(app, &argv, std::path::Path::new(&cwd));
        }))
        .plugin(tauri_plugin_updater::Builder::new().build())
        .plugin(tauri_plugin_process::init())
        .manage(update_channel::PendingUpdate::default());

    let builder = builder
        .plugin(tauri_plugin_store::Builder::default().build())
        // The native folder picker behind `pick_kit_folder`. Only the
        // Rust side uses it — `pick_kit_folder` is our own command —
        // so nothing in the frontend invokes a `plugin:dialog|…`
        // command and no capability has to be widened for it.
        .plugin(tauri_plugin_dialog::init());

    #[cfg(all(desktop, not(target_os = "macos")))]
    let builder = builder.plugin(tauri_plugin_decorum::init());

    // The phone's own half (`plugins/yames-mobile`): the foreground service
    // that keeps the click going with the screen off, audio focus, the wake
    // lock, the Back gesture, `open_url`, and the microphone permission.
    #[cfg(mobile)]
    let builder = builder.plugin(tauri_plugin_yames_mobile::init());

    let builder = builder.setup(move |app| {
            let shared_state = create_shared_state();

            // Restore saved settings from store
            {
                let store = app.store("settings.json")?;
                // Read before anything below writes to it (the instrument migration does).
                let fresh_store = store.is_empty();
                let mut s = shared_state.lock().unwrap();
                if let Some(v) = store.get("bpm").and_then(|v| v.as_u64()) {
                    s.bpm = (v as u16).clamp(20, 300);
                }
                if let Some(v) = store.get("subdivision").and_then(|v| v.as_u64()) {
                    s.subdivision = (v as u8).clamp(1, 6);
                }
                if let Some(v) = store.get("mode").and_then(|v| v.as_str().map(String::from)) {
                    s.mode = v;
                }
                if let Some(v) = store.get("corner").and_then(|v| v.as_str().map(String::from)) {
                    s.corner = v;
                }
                if let Some(v) = store.get("alwaysOnTop").and_then(|v| v.as_bool()) {
                    s.always_on_top = v;
                }
                if let Some(v) = store.get("widgetAlwaysOnTop").and_then(|v| v.as_bool()) {
                    s.widget_always_on_top = v;
                }
                if let Some(v) = store.get("accentColor").and_then(|v| v.as_str().map(String::from)) {
                    s.accent_color = v;
                }
                let stored_theme = store.get("theme").and_then(|v| v.as_str().map(String::from));
                if let Some(v) = crate::state::restored_theme(fresh_store, stored_theme.as_deref()) {
                    s.theme = v;
                }
                if fresh_store {
                    store.set(crate::state::FRESH_STORE_KEY, serde_json::json!(true));
                }
                if let Some(v) = store.get("volume").and_then(|v| v.as_f64()) {
                    let vol = (v as f32).clamp(0.0, 1.0);
                    s.volume = vol;
                    s.volume_real = vol; // keep shadow in sync with loaded value
                }
                if let Some(v) = store.get("soundType").and_then(|v| v.as_str().map(String::from)) {
                    s.sound_type = v;
                }
                if let Some(v) = store.get("timeSignature").and_then(|v| v.as_u64()) {
                    s.time_signature = v as u8;
                }
                // Beat groups + FREE mode — restored together, because the
                // two have to agree.
                //
                // The stored grouping goes through the same validator as the
                // `set_beat_groups` command: anything the command would
                // reject (empty, too many groups, a group over the cap, or a
                // bar total over 16) falls through to the `timeSignature`
                // migration instead of being written straight into the state.
                // That keeps `time_signature == sum(beat_groups)` true for
                // every path out of this block, and keeps FREE mode's "one
                // group" invariant intact. A legacy `timeSignature: 0`
                // ("Never accent") restores as FREE mode at four beats.
                let stored_groups = store
                    .get("beatGroups")
                    .and_then(|v| serde_json::from_value::<Vec<u8>>(v.clone()).ok());
                let stored_free = store
                    .get("freeMode")
                    .and_then(|v| v.as_bool())
                    .unwrap_or(false);
                let (groups, total, free_mode) = commands::restore_beat_groups(
                    stored_groups,
                    s.time_signature,
                    stored_free,
                );
                s.beat_groups = groups;
                s.time_signature = total;
                s.free_mode = free_mode;
                if let Some(v) = store.get("instrument").and_then(|v| v.as_str().map(String::from)) {
                    let loaded = instrument::Instrument::from_id(&v);
                    // Migration guard: drums, piano, and "other" are now
                    // marked "coming soon" in the UI (pitch pipeline is
                    // calibrated for monophonic string instruments only).
                    // Silently promote any stored soon-instrument to
                    // electric-guitar so the user starts in a supported state.
                    s.instrument = match loaded {
                        instrument::Instrument::Drums
                        | instrument::Instrument::Piano
                        | instrument::Instrument::Other => instrument::Instrument::ElectricGuitar,
                        other => other,
                    };
                    // Persist the migrated value so the store doesn't re-load
                    // the legacy instrument on next launch.
                    if s.instrument.id() != v.as_str() {
                        store.set("instrument", serde_json::json!(s.instrument.id()));
                        eprintln!(
                            "[setup] migrated stored instrument '{}' → '{}' (instrument now coming-soon)",
                            v, s.instrument.id()
                        );
                    }
                }
                if let Some(v) = store.get("speedRamp") {
                    if let Some(sb) = v.get("startBpm").and_then(|x| x.as_u64()) {
                        s.speed_ramp.start_bpm = (sb as u16).clamp(20, 300);
                    }
                    if let Some(tb) = v.get("targetBpm").and_then(|x| x.as_u64()) {
                        s.speed_ramp.target_bpm = (tb as u16).clamp(20, 300);
                    }
                    if let Some(inc) = v.get("increment").and_then(|x| x.as_u64()) {
                        s.speed_ramp.increment = (inc as u16).clamp(1, 50);
                    }
                    if let Some(dec) = v.get("decrement").and_then(|x| x.as_u64()) {
                        s.speed_ramp.decrement = (dec as u16).clamp(1, 50);
                    }
                    if let Some(bps) = v.get("barsPerStep").and_then(|x| x.as_u64()) {
                        s.speed_ramp.bars_per_step = (bps as u8).clamp(1, 32);
                    }
                    if let Some(bpb) = v.get("beatsPerBar").and_then(|x| x.as_u64()) {
                        s.speed_ramp.beats_per_bar = (bpb as u8).clamp(1, 12);
                    }
                    if let Some(sub) = v.get("subdivision").and_then(|x| x.as_u64()) {
                        s.speed_ramp.subdivision = (sub as u8).clamp(1, 6);
                    }
                    if let Some(m) = v.get("mode").and_then(|x| x.as_str()) {
                        s.speed_ramp.mode = m.to_string();
                    }
                    if let Some(c) = v.get("cyclic").and_then(|x| x.as_bool()) {
                        s.speed_ramp.cyclic = c;
                    }
                    s.speed_ramp.current_bpm = s.speed_ramp.start_bpm;
                }
            }

            // D2 — live tempo context shared with the onset detector so the
            // adaptive refractory period tracks the current grid without
            // re-acquiring the SharedState mutex on every hop. Seeded from
            // whatever we just restored from disk above.
            let (initial_bpm, initial_subdiv) = {
                let s = shared_state.lock().unwrap();
                (s.bpm, s.subdivision)
            };
            let tempo_ctx: SharedTempoContext =
                Arc::new(TempoContext::new(initial_bpm, initial_subdiv));
            app.manage(tempo_ctx.clone());

            app.manage(shared_state);
            let beat_log = create_beat_log();
            // `YAMES_CALLBACK_PROBE=1` builds it the way the headless probe
            // does, so `tests/e2e` can time the click with the webview drawing.
            // Unset, which is always for a player, it is `new` as before.
            let mut engine = match app_probe::from_env() {
                Some(probe) => MetronomeEngine::new_with_probe(beat_log.clone(), probe),
                None => MetronomeEngine::new(beat_log.clone()),
            };
            // The audio thread clears this gate itself when the output device
            // will not open: `start` no longer waits long enough for the
            // command that called it to learn that and clear it.
            engine.set_tempo_context(tempo_ctx);

            // Restore saved audio output device, and the pair of outputs
            // that device was last used on. Both before the first stream
            // opens, so it opens wide enough to carry the pair — see
            // `engine::channels_for_pair`.
            {
                let store = app.store("settings.json")?;
                let device_name = store
                    .get("audioOutputDevice")
                    .and_then(|v| v.as_str().map(String::from));
                let pairs = store
                    .get(commands::OUTPUT_PAIRS_KEY)
                    .unwrap_or(serde_json::Value::Null);
                engine.set_output_pair_name_only(commands::stored_output_pair(
                    &pairs,
                    device_name.as_deref(),
                ));
                if let Some(device_name) = device_name {
                    engine.set_device_name(Some(device_name));
                }
            }

            app.manage(EngineState(Mutex::new(engine)));
            // The `set_jam` normalisation memo. See `JamGainState`.
            app.manage(JamGainState::default());
            // The decoded kit folder, so the bar-ahead sends do not each
            // re-read eight WAVs. See `KitCache` in `kit.rs`.
            app.manage(JamKitState::default());
            // ...and the decoded melodic banks, for the same reason and at a
            // higher price per miss. See `VoiceCache` in `voices.rs`.
            app.manage(JamVoiceState::default());
            // The song as it arrived, so `set_song_range` can build it again
            // without the frontend re-sending a whole score. See
            // `SongSourceState`.
            app.manage(SongSourceState::default());
            // And the thread that makes the song's guitars, which is owned
            // beside the piece rather than inside it (W28).
            app.manage(SongSynthState::default());
            // The take being recorded, if one is. See `TakeState`.
            app.manage(TakeState::default());
            // W21 — and the picture beside it, if the camera is on. See
            // `take_video.rs`.
            app.manage(VideoState::default());
            // W25 — and the clip being saved out of one, if there is. A slot
            // of its own: a clip is written at a path the player named and
            // has nothing to do with the takes directory.
            app.manage(ClipState::default());
            // W21 — and the camera's prompt is ours, asked once, in our own
            // words. See `camera_permission.rs`; a no-op off Windows.
            camera_permission::install(&app.handle().clone());
            // W19 — the Downloads watch, which exists only while Songs is
            // open. `None` here is the whole of "off": no thread, no folder
            // listed, and `read_offered_file` with nothing to read.
            app.manage(downloads::WatchState::default());
            // W19 — the files the OS asked Yames to open are managed on the
            // Builder (see the single-instance plugin), so the cold-start
            // command line below has somewhere to go.

            // The cold start: `yames.exe "C:\...\riff.gp5"`, which is what
            // "Open with Yames" does when nothing is running yet. Read here
            // rather than in the frontend because `std::env::args()` is the
            // process's, and the webview has no process. The window is not
            // brought forward — it is about to open anyway — so this only
            // fills the queue; `take_pending_open` is what empties it, once
            // React has mounted and can put the track picker up.
            {
                let argv: Vec<String> = std::env::args().collect();
                let cwd = std::env::current_dir().unwrap_or_default();
                commands::queue_opened_paths(
                    &app.state::<commands::PendingOpenState>(),
                    &argv,
                    &cwd,
                );
            }

            // Start audio output device polling
            engine::start_audio_device_polling(app.handle().clone());
            // A phone has no device poll; it reopens what a route change
            // closed instead (`android_route.rs`).
            #[cfg(target_os = "android")]
            android_route::spawn(app.handle().clone());
            app.manage(create_shared_audio_input());
            app.manage(create_shared_onset_detector());
            app.manage(harmony::worker::SharedHarmony::default());
            let timing_analyzer = TimingAnalyzer::new(beat_log);
            // c5b1 — the analyzer's pitch pass fills it; Start, `hear_take`
            // and the input's stop reach it without the analyzer's lock.
            app.manage(HeardTakeState(timing_analyzer.heard_take()));
            app.manage(Arc::new(Mutex::new(timing_analyzer)));
            app.manage(create_shared_session_accumulator());

            // The practice store (ROADMAP 1.1). Opened, migrated and
            // back-filled from the JSON history on a thread of its own:
            // `setup()` runs on the main thread and a window should not
            // wait on a disk. Commands that arrive before it is ready wait
            // on the store's condvar rather than being told, wrongly, that
            // there is no history.
            let practice_store = db::create_shared_practice_store();
            app.manage(practice_store.clone());
            {
                let handle = app.handle().clone();
                std::thread::spawn(move || {
                    commands::open_practice_store(&handle, &practice_store);
                });
            }

            app.manage(create_shared_engine());
            // Per-instrument calibration cache (DSP plan §"Per-instrument
            // calibration cache"). Hydrated from the store with TTL
            // eviction so we don't carry month-old entries into a fresh
            // launch. Owned by Tauri state from here on.
            let cal_cache = create_shared_calibration_cache();
            {
                let hydrated = calibration_cache::load_from_store(app.handle());
                *cal_cache.lock().unwrap() = hydrated;
            }
            app.manage(cal_cache);
            let shared_tts = create_shared_tts();
            {
                let models_dir = app.path().app_data_dir().unwrap().join("models");
                let mut engine = shared_tts.lock().unwrap();
                engine.set_models_dir(models_dir);
                // Restore the persisted voice + volume so the first
                // `tts_speak` after launch reflects the user's saved
                // choices. Without this the engine starts with the
                // hardcoded "lessac" default and races the JS-side
                // `useCoachDownload` mount — any early speech (a
                // mini-report rephrase, a session-start greeting) would
                // ship with the wrong voice if the JS load hadn't
                // resolved yet. Mirrors the audioOutputDevice + MIDI
                // restoration pattern used for the engine and listener
                // above.
                let store = app.store("settings.json")?;
                if let Some(voice) = store
                    .get("coachVoiceName")
                    .and_then(|v| v.as_str().map(String::from))
                {
                    engine.set_voice(&voice);
                }
                if let Some(vol) = store
                    .get("coachTtsVolume")
                    .and_then(|v| v.as_f64())
                {
                    engine.set_volume(vol as f32);
                }
            }
            app.manage(shared_tts);

            // Background startup verification for the Piper engine.
            // Legacy installs (built before the `.install_verified`
            // marker scheme) have a working `piper` binary on disk but
            // no marker — the new `piper_runnable` hot-path check would
            // false-flag them as "engine missing" and the UI would
            // start advertising the "Download voices" prompt even
            // though Piper actually works. We run the smoke test once
            // in the background; if it passes we write the marker so
            // subsequent renders trust the install. Failures stay
            // marker-less, which correctly surfaces the broken state.
            //
            // Threaded because the smoke test spawns a subprocess and
            // the setup() callback should return quickly to keep window
            // creation responsive — a slow Piper launch on a cold disk
            // shouldn't block the first frame.
            {
                let models_dir = app.path().app_data_dir().unwrap().join("models");
                std::thread::spawn(move || {
                    let piper_dir = models_dir.join("piper");
                    if !piper_dir.join("piper").exists() {
                        return; // no install yet, nothing to verify
                    }
                    let marker = piper_dir.join(tts::PIPER_VERIFIED_MARKER);
                    if marker.exists() {
                        return; // already verified by a previous run
                    }
                    match tts::piper_smoke_test(&piper_dir) {
                        Ok(()) => {
                            if let Err(e) = std::fs::write(&marker, b"") {
                                eprintln!(
                                    "[yames] startup verify: failed to write marker at {}: {e}",
                                    marker.display(),
                                );
                            } else {
                                eprintln!(
                                    "[yames] startup verify: Piper smoke test passed, wrote {}",
                                    marker.display(),
                                );
                            }
                        }
                        Err(e) => {
                            eprintln!(
                                "[yames] startup verify: Piper smoke test FAILED ({e}) — UI will surface engine-missing state",
                            );
                        }
                    }
                });
            }

            // Nested-dim counter shared by every `tts_speak` call so
            // concurrent greetings + tips can't lose the user's
            // metronome volume (see tts::TtsDimState).
            app.manage(create_shared_tts_dim());
            // Tracks the currently-speaking subprocess + a monotonically
            // increasing generation counter so rapid voice-preview clicks
            // can interrupt the previous utterance instead of queueing.
            app.manage(create_shared_tts_active());
            app.manage(DownloadState(std::sync::Mutex::new(None)));

            // Set up MIDI listener (a no-device stand-in on Android).
            let shared_midi = create_shared_midi();
            {
                let listener = shared_midi.lock().unwrap();
                // Restore saved MIDI bindings
                let store = app.store("settings.json")?;
                if let Some(bindings_val) = store.get("midiBindings") {
                    if let Ok(bindings) = serde_json::from_value::<Vec<midi::MidiBinding>>(bindings_val.clone()) {
                        listener.set_bindings(bindings);
                    }
                }
                // Start device polling
                listener.start_device_polling(app.handle().clone());
                // Auto-reconnect to last device
                if let Some(device_name) = store.get("midiDevice").and_then(|v| v.as_str().map(String::from)) {
                    let _ = listener.connect(&device_name, app.handle().clone());
                }
            }
            app.manage(shared_midi);

            // Everything from here to the end of `setup` is the window
            // manager: the tray, the main window's saved size and position,
            // and the floating widget. A phone has one fullscreen webview.
            #[cfg(desktop)]
            {
            // Set up system tray
            let show_i = MenuItem::with_id(app, "show", "Show Yames", true, None::<&str>)?;
            let quit_i = MenuItem::with_id(app, "quit", "Quit", true, None::<&str>)?;
            let menu = Menu::with_items(app, &[&show_i, &quit_i])?;

            let _tray = TrayIconBuilder::new()
                .menu(&menu)
                .tooltip("Yames")
                .on_menu_event(|app, event| match event.id.as_ref() {
                    "show" => {
                        // Hide floating, show main
                        if let Some(float_win) = app.get_webview_window("floating") {
                            let _ = float_win.hide();
                        }
                        if let Some(window) = app.get_webview_window("main") {
                            let _ = window.show();
                            let _ = window.set_focus();
                        }
                    }
                    "quit" => {
                        app.exit(0);
                    }
                    _ => {}
                })
                .build(app)?;

            // Start with the last-used window visible — the main window on a
            // fresh install, where `lastWindow` has never been written
            // (`commands::resolve_startup_window`). Must stay in step with
            // `app_ready`, which decides the main window's side of this.
            let last_window = {
                let store = app.store("settings.json")?;
                commands::resolve_startup_window(
                    store.get("lastWindow")
                        .and_then(|v| v.as_str().map(String::from))
                        .as_deref(),
                )
            };

            if let Some(main_win) = app.get_webview_window("main") {
                // Apply size and attempt an initial position while hidden. The window
                // stays hidden until app_ready fires (see commands.rs), which re-applies
                // the position and calls show() after macOS restoration has settled.
                let aot = { app.state::<SharedState>().lock().unwrap().always_on_top };
                let _ = main_win.set_always_on_top(aot);

                let store = app.store("settings.json")?;
                if let Some(size) = store.get("window_size_main") {
                    if let (Some(w), Some(h)) = (size.get("width").and_then(|v| v.as_u64()), size.get("height").and_then(|v| v.as_u64())) {
                        let _ = main_win.set_size(tauri::PhysicalSize::new(w as u32, h as u32));
                    }
                }

                // Resolve target position once so it can be re-applied after show().
                let target_pos: Option<(i32, i32)> = store
                    .get("window_position_main")
                    .and_then(|pos| {
                        let x = pos.get("x").and_then(|v| v.as_i64())? as i32;
                        let y = pos.get("y").and_then(|v| v.as_i64())? as i32;
                        if is_position_visible(x, y, &main_win) { Some((x, y)) } else { None }
                    });

                // Initial set_position attempt before show(). On macOS this may be
                // ignored for hidden windows, but it's harmless to try.
                if let Some((x, y)) = target_pos {
                    let _ = main_win.set_position(tauri::PhysicalPosition::new(x, y));
                } else {
                    let _ = main_win.center();
                }

                // Keep the main window hidden here. The frontend calls `app_ready`
                // after React has fully mounted; that command re-applies the saved
                // position and calls show(). This eliminates the race with macOS
                // NSWindowRestoration, which settles long before React is ready.
                let _ = main_win.hide();

                // Non-macOS: call decorum's create_overlay_titlebar() to:
                //   - remove native OS frame (set_decorations false at runtime)
                //   - hook Win32 HTMAXBUTTON so Windows 11 Snap Layout flyout works
                //   - inject its own JS controls (we hide them via CSS)
                // macOS keeps decorations=true — native traffic lights + overlay titlebar.
                // LINUX: transparent: false in config to prevent Nvidia GPU crash (GBM/Err 71).
                #[cfg(not(target_os = "macos"))]
                {
                    use tauri_plugin_decorum::WebviewWindowExt;
                    let _ = main_win.create_overlay_titlebar();
                    let _ = main_win.set_shadow(true);
                }

                // Linux: remove any residual GTK CSD titlebar on KDE/Wayland configs
                // LINUX: transparent: false in config — do NOT set transparent here
                #[cfg(target_os = "linux")]
                {
                    use gtk::prelude::GtkWindowExt;
                    if let Ok(gtk_win) = main_win.gtk_window() {
                        gtk_win.set_titlebar(Option::<&gtk::Widget>::None);
                    }
                }
            }

            // Restore saved floating widget position (and visibility)
            if let Some(float_win) = app.get_webview_window("floating") {
                let widget_aot = { app.state::<SharedState>().lock().unwrap().widget_always_on_top };
                let _ = float_win.set_always_on_top(widget_aot);

                // Restore position before show() for the same reason as main_win.
                let store = app.store("settings.json")?;
                if let Some(pos) = store.get("window_position_floating") {
                    if let (Some(x), Some(y)) = (pos.get("x").and_then(|v| v.as_i64()), pos.get("y").and_then(|v| v.as_i64())) {
                        if is_position_visible(x as i32, y as i32, &float_win) {
                            let _ = float_win.set_position(tauri::PhysicalPosition::new(x as i32, y as i32));
                        } else {
                            let _ = float_win.center();
                        }
                    }
                }

                if last_window != "main" {
                    let _ = float_win.show();
                } else {
                    let _ = float_win.hide();
                }
            }

            // NOTE: capture_image() + png-based trigger helper was removed here.
            // tauri::WebviewWindow::capture_image() requires the `image` Tauri feature
            // and the `png` crate; the screenshot script (scripts/take-screenshots.sh)
            // uses macOS screencapture directly and does not need this trigger path.
            // Re-enable when Tauri image capture support is properly wired up.

            // Mark startup complete so the Moved handler begins persisting positions.
            startup_complete.store(true, Ordering::Release);
            }

            Ok(())
        })
        .invoke_handler(tauri::generate_handler![
            get_state,
            set_bpm,
            set_subdivision,
            toggle_playback,
            set_playing,
            set_timed_transport_paused,
            set_widget_mode,
            set_always_on_top,
            set_widget_always_on_top,
            set_theme,
            set_instrument,
            set_volume,
            app_ready,
            update_check,
            update_install,
            show_main,
            show_floating,
            save_window_position,
            set_sound_type,
            set_beat_groups,
            set_free_mode,
            configure_speed_ramp,
            start_speed_ramp,
            start_speed_ramp_from,
            arm_count_in,
            set_accent_mode,
            set_jam,
            set_jam_position,
            warm_jam,
            harmony_start,
            harmony_mark_bar,
            harmony_set_tempo,
            harmony_stop,
            release_jam_sounds,
            refresh_audio_devices,
            set_app_in_background,
            load_song,
            clear_song,
            set_song_range,
            seek_song,
            set_song_mix,
            set_song_sound_font,
            pick_sound_font,
            // W19 — the download is caught (`plans/SONGS.md` S0.9).
            default_downloads_dir,
            start_download_watch,
            stop_download_watch,
            dismiss_download_offer,
            read_offered_file,
            take_pending_open,
            mark_score_opened,
            export_score_source,
            export_practice_data,
            pick_kit_folder,
            inspect_kit_folder,
            start_take,
            check_take_sound,
            stop_take,
            list_takes,
            delete_take,
            play_take,
            stop_take_playback,
            takes_dir_size,
            hear_take,
            stop_hear_take,
            heard_take,
            forget_heard_take,
            // W21 — the camera's recording, streamed to disk beside the take.
            take_video_begin,
            take_video_append,
            take_video_finish,
            take_video_discard,
            // W25 — "Save as a video": the same pipe, to a file the player
            // named in a native save dialog.
            clip_save_begin,
            clip_save_append,
            clip_save_finish,
            clip_save_discard,
            // W25 — one frame of the picture, so a take looks like a take.
            take_thumb_write,
            stop_speed_ramp,
            set_active_tab,
            get_active_tab,
            set_calibration_offset,
            get_calibration_offset,
            get_calibration_cache_entry,
            clear_calibration_cache_entry,
            list_calibration_cache,
            open_url,
            // W25 — "show me where that clip went", after a save.
            reveal_in_folder,
            list_midi_devices,
            connect_midi_device,
            disconnect_midi_device,
            set_midi_binding,
            clear_midi_binding,
            get_midi_bindings,
            list_presets,
            save_preset,
            delete_preset,
            reorder_presets,
            list_audio_input_devices,
            start_evaluation,
            stop_evaluation,
            get_evaluation_state,
            notify_settings_change,
            set_listen_demo,
            close_open_segment,
            get_take_grade,
            get_take_grade_with_notes,
            // Roadmap 2.4 — the score the player is playing against.
            load_score_schedule,
            set_take_diagnostics,
            // Recording session mode (card #109, `capture`).
            capture_start,
            capture_end,
            capture_status,
            capture_set_context,
            capture_mark,
            capture_free_begin,
            capture_free_end,
            capture_reveal,
            capture_zip,
            capture_sessions,
            capture_outbox_prepare,
            capture_outbox_chunk,
            capture_outbox_clear,
            clear_score_schedule,
            // W12 — the review's colours, from `timing::window_thresholds`.
            score_timing_bands,
            get_session_report,
            get_final_session_report,
            clear_session,
            save_session,
            get_session_history,
            save_drill_run,
            get_drill_runs,
            delete_session,
            clear_all_sessions,
            // W2 — the practice store (ROADMAP 1.1).
            query_history,
            save_score,
            list_scores,
            get_score,
            get_score_source,
            delete_score,
            save_attempt,
            query_attempts,
            list_attempt_times_since,
            // W14 — the promise the coach's fourth button makes.
            save_due,
            list_due,
            clear_due,
            // The learning paths: position, Takes, clean tempo.
            save_path_state,
            list_path_states,
            save_path_take,
            list_path_takes,
            list_exercise_ceilings,
            list_clean_tempo_spans,
            // W10 — the coach's judgement and its ears.
            analyze_attempt,
            analyze_take_pitch,
            list_session_logs,
            get_session_log,
            export_session_logs,
            clear_session_logs,
            start_recording,
            stop_recording,
            start_playback,
            stop_playback,
            discard_recording,
            get_waveform,
            set_input_gain,
            list_audio_output_devices,
            set_audio_output_device,
            set_audio_output_pair,
            get_model_status,
            get_system_memory_mb,
            write_model_chunk,
            get_models_path,
            delete_models,
            start_model_download,
            cancel_model_download,
            load_coach_model,
            unload_coach_model,
            coach_generate,
            coach_ask,
            cancel_generation,
            set_coach_hold,
            is_coach_loaded,
            get_coach_capabilities,
            tts_speak,
            tts_stop,
            tts_set_voice,
            tts_set_volume,
            tts_list_voices,
            tts_voice_diagnostics,
            start_voice_repair,
            callback_probe_report,
            ui_zoom_supported,
        ]);

    // Window events are the window manager's: saving the main window's size
    // and position, and tearing the audio engine down when the last window
    // closes. A phone has one fullscreen webview, so this is desktop-only.
    #[cfg(desktop)]
    let builder = builder.on_window_event(move |window, event| {
            match event {
                tauri::WindowEvent::CloseRequested { .. } => {
                    // Authoritative position save: read outer_position() right before
                    // exit so the exact on-screen location is persisted regardless of
                    // what the Moved handler may have captured during the session.
                    {
                        use tauri_plugin_store::StoreExt;
                        if let Ok(store) = window.app_handle().store("settings.json") {
                            let app_handle = window.app_handle();
                            if let Some(main_win) = app_handle.get_webview_window("main") {
                                if let Ok(pos) = main_win.outer_position() {
                                    store.set("window_position_main", serde_json::json!({ "x": pos.x, "y": pos.y }));
                                }
                            }
                            if let Some(float_win) = app_handle.get_webview_window("floating") {
                                if let Ok(pos) = float_win.outer_position() {
                                    store.set("window_position_floating", serde_json::json!({ "x": pos.x, "y": pos.y }));
                                }
                            }
                            let _ = store.save(); // flush to disk before exit
                        }
                    }
                    // A TAKE STILL RECORDING IS FINISHED BEFORE ANYTHING
                    // ELSE HAPPENS.
                    //
                    // A take's WAV is written with a 44-byte header of
                    // zeroes and patched with the real length when the
                    // writer thread finishes; the sidecar with the record is
                    // written after that. Quitting used to run straight past
                    // both — `exit(0)` below is not a `Drop`, it takes the
                    // process down — so an hour's playing left a file the
                    // decoder refuses and a take the list never shows. The
                    // whole point of the feature is being able to listen
                    // back to it later.
                    //
                    // Before the engine shutdown, so the callback is still
                    // there while the writer drains the last of the band,
                    // and for ANY window, because `exit(0)` below is for any
                    // window too.
                    if let (Some(engine_state), Some(take_state)) = (
                        window.try_state::<EngineState>(),
                        window.try_state::<TakeState>(),
                    ) {
                        let handoff = engine_state
                            .0
                            .lock()
                            .unwrap_or_else(|e| e.into_inner())
                            .take_handoff();
                        let mut session =
                            take_state.0.lock().unwrap_or_else(|e| e.into_inner());
                        if session.is_recording() {
                            match session.stop(&handoff) {
                                Ok(Some(take)) => eprintln!(
                                    "[take] finished on quit: {} ({:.1}s)",
                                    take.path, take.duration_sec
                                ),
                                Ok(None) => {}
                                Err(e) => eprintln!("[take] could not finish on quit: {e}"),
                            }
                        }
                    }
                    if let Some(audio_input) =
                        window.try_state::<crate::audio_input::SharedAudioInput>()
                    {
                        audio_input
                            .lock()
                            .unwrap_or_else(|e| e.into_inner())
                            .end_take_capture();
                    }

                    // Quit the entire app when user closes ANY window. The
                    // engine shutdown is destructive (rips down the audio
                    // thread); we gate it to the "main" window so closing
                    // a floating-widget or zen-mode popout doesn't tear
                    // down the audio engine before the main window's own
                    // close fires. `app_handle().exit(0)` below still
                    // terminates the process so the engine is cleaned up
                    // via Drop on shutdown either way.
                    if window.label() == "main" {
                        if let Some(engine_state) = window.try_state::<EngineState>() {
                            let mut engine = engine_state.0.lock().unwrap();
                            engine.shutdown();
                            // After the shutdown joined the audio thread, so
                            // nothing is still writing the capture.
                            if app_probe::armed() {
                                if let Err(e) = app_probe::write(engine.dropped_notifications()) {
                                    eprintln!("[probe] {e}");
                                }
                            }
                        }
                    }
                    window.app_handle().exit(0);
                }
                tauri::WindowEvent::Resized(size) => {
                    // Save main window size on resize
                    if window.label() == "main" && size.width > 0 && size.height > 0 {
                        use tauri_plugin_store::StoreExt;
                        if let Ok(store) = window.app_handle().store("settings.json") {
                            store.set("window_size_main", serde_json::json!({ "width": size.width, "height": size.height }));
                        }
                    }
                }
                tauri::WindowEvent::Moved(pos) => {
                    // Only save after startup is complete; moves that happen
                    // during app initialisation (centering, set_position restore)
                    // must not overwrite the persisted position.
                    if !startup_complete_events.load(Ordering::Acquire) {
                        return;
                    }
                    let label = window.label();
                    if label == "main" || label == "floating" {
                        use tauri_plugin_store::StoreExt;
                        if let Ok(store) = window.app_handle().store("settings.json") {
                            let key = format!("window_position_{}", label);
                            store.set(key, serde_json::json!({ "x": pos.x, "y": pos.y }));
                        }
                    }
                }
                tauri::WindowEvent::Destroyed => {
                    // Stop the engine + kill audio thread when the app is about to close
                    if window.app_handle().webview_windows().len() <= 1 {
                        if let Some(engine_state) = window.try_state::<EngineState>() {
                            let mut engine = engine_state.0.lock().unwrap();
                            engine.shutdown();
                        }
                    }
                }
                _ => {}
            }
        });

    #[cfg(desktop)]
    builder
        .run(tauri::generate_context!())
        .expect("error while running Yames");

    // A phone never fires `WindowEvent::Destroyed` (the handler above is
    // desktop-only), so `RunEvent::Exit` is where the audio thread is joined
    // and the Oboe streams released (from the `mobile` branch, M04).
    #[cfg(mobile)]
    {
        let app = builder
            .build(tauri::generate_context!())
            .expect("error while running Yames");
        app.run(|app_handle, event| {
            if matches!(event, tauri::RunEvent::Exit) {
                if let Some(engine_state) = app_handle.try_state::<EngineState>() {
                    if let Ok(mut engine) = engine_state.0.lock() {
                        engine.shutdown();
                    }
                }
            }
        });
    }
}

/// Check if a window position is at least partially visible on any available monitor.
/// Returns false if the position would place the window entirely off-screen.
///
/// Always iterates all monitors (not just current_monitor) so that positions saved
/// on secondary monitors are correctly accepted when the window starts hidden on
/// the primary monitor.
#[cfg(desktop)]
pub(crate) fn is_position_visible(x: i32, y: i32, window: &tauri::WebviewWindow) -> bool {
    let margin = 100i32; // At least 100px of the window must remain on-screen
    if let Ok(monitors) = window.available_monitors() {
        if monitors.is_empty() {
            return true; // Can't determine monitors — allow the position
        }
        for monitor in monitors {
            let pos = monitor.position();
            let size = monitor.size();
            let w = size.width as i32;
            let h = size.height as i32;
            // Window top-left (x, y) is acceptable if at least `margin` px of
            // the window's leading edge falls within this monitor's bounds.
            let in_x = x > pos.x - (w - margin) && x < pos.x + w - margin;
            let in_y = y > pos.y - (h - margin) && y < pos.y + h - margin;
            if in_x && in_y {
                return true;
            }
        }
        false
    } else {
        // available_monitors() failed — allow the position rather than centering
        true
    }
}
