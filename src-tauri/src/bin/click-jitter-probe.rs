//! Audio-safety gate (ROADMAP §1 principle 1, §4) — click-jitter probe.
//!
//! Runs the *real* `MetronomeEngine` on the default output device and
//! measures the output callback from inside itself, optionally while the
//! coach LLM generates continuously on a background thread. The gate:
//!
//!   * p99 callback-to-callback jitter < 1 ms, and
//!   * zero missed beats over the measurement window.
//!
//! Usage:
//!
//! ```text
//!   cargo run --bin click-jitter-probe -- --no-llm
//!   cargo run --features coach-llm --bin click-jitter-probe -- --gguf model.gguf
//!   YAMES_LLM_GPU_LAYERS=0 cargo run --features coach-llm-vulkan \
//!       --bin click-jitter-probe -- --gguf model.gguf
//! ```
//!
//! Flags:
//!
//! ```text
//!   --bpm <n>            default 200
//!   --subdivision <n>    default 4   (200 BPM 16ths = 13.33 ticks/s)
//!   --seconds <n>        default 60  (length of the *measured* window)
//!   --warmup-ms <n>      default 1500 (stream start-up, excluded)
//!   --gguf <path>        loop coach::generate over this model
//!   --no-llm             baseline; no model, no generation thread
//!   --p99-ms <f>         jitter threshold, default 1.0
//!   --volume <f>         0.0-1.0, default 0.8 (the app's own default).
//!                        Changes the AMPLITUDE and nothing else: a voice's
//!                        gain is worked out once when it is spawned, so the
//!                        mixer does identical work at 0.01 and at 0.8. It
//!                        exists so the gate can be re-run on a machine
//!                        somebody is asleep next to
//!   --json               emit a machine-readable summary line as well
//!   --dump-csv <path>    write the raw per-callback capture for re-analysis
//!   --jam                load the busiest plausible jam (16 ticks a bar,
//!                        kick/snare/hat/ride, a fill and a crash on the one)
//!                        at 240 BPM, so the gate covers the band as well as
//!                        the click. Needs --subdivision 4, which is the
//!                        default; the run is refused at any other, because
//!                        the engine would play the click instead
//!   --jam-swap           --jam, and replace the table from another thread
//!                        every 350 ms (the bar-ahead bass handshake)
//!   --jam-move           --jam, and move the form while it plays: a loop
//!                        set and a jump every 2 s. Combines with --jam-swap
//!   --jam-kit <dir>      --jam, with the drums decoded from a folder of
//!                        your own WAVs. Combines with the three below
//!   --jam-voice <dir>    --jam, with the BASS AND THE KEYS played out of a
//!                        folder of recorded notes rather than out of the
//!                        synthesised recipes. That is a mono buffer through
//!                        the drum bus, a round robin decided on the tick,
//!                        and a raised-cosine release on every note the
//!                        line's cap ends — the one per-sample `cos`
//!                        anywhere near the callback, and the reason this
//!                        flag exists
//!   --jam-take           --jam, and record a take for the whole run: the
//!                        callback copies its mix into a lock-free ring and
//!                        a writer thread resamples, mixes and writes it to
//!                        a temporary WAV underneath the stream. Combines
//!                        with the other two
//!   --song               play an imported SONG rather than the click or the
//!                        band: a tempo map with a step in it, a 7/8 bar, and
//!                        the file's own drums, bass and keys. The one path
//!                        where the callback walks a table of sample
//!                        positions rather than counting ticks, so it is the
//!                        one the gate has to cover on its own. Not with --jam
//!   --song-loop          --song, looping the four bars that span the meter
//!                        change and the tempo step — the seam every few
//!                        seconds for the length of the run
//!   --song-take          --song, and record a take of it
//!   --hear-take          stop, hear two bars of a fake Take back through the
//!                        take slot, start again (cutting it half the time),
//!                        for the whole run; measured over the click's spans
//! ```
//!
//! Exit codes: 0 pass, 1 gate failure, 2 setup/usage error.
//!
//! ## What is being measured, exactly
//!
//! `CallbackProbe` (engine.rs) records, per cpal callback and with no
//! locking or allocation on the audio thread: entry timestamp, frame
//! count, the engine's sample counter, and how many metronome ticks were
//! rendered into that buffer.
//!
//! * **Jitter** — `|Δwall − frames_prev / sample_rate|`. The device
//!   consumes buffers at exactly `frames / sample_rate`, so in a healthy
//!   stream consecutive callback entries are that far apart and the
//!   residual is scheduling noise. This is the number ROADMAP §4 caps.
//! * **Max gap** — largest wall-clock interval between two callbacks. A
//!   gap larger than the device's buffered audio is an audible dropout.
//! * **Missed beats** — the sample counter only advances by frames the
//!   device actually took, so `wall_elapsed − audio_elapsed` is time the
//!   DAC spent without fresh samples. Divided by the tick interval, that
//!   is the number of clicks the user did not hear. Crystal skew between
//!   the audio and system clocks is ~100 ppm (≈6 ms over 60 s), three
//!   orders of magnitude below one 75 ms tick, so it cannot manufacture a
//!   false positive here.
//! * **Dropouts** — callbacks whose gap exceeded twice the buffer period,
//!   i.e. the device provably ran dry. Reported for diagnosis; the gate
//!   is on missed beats, which is what the musician perceives.
//! * **Callback allocations / frees** — every `malloc`, `realloc` and
//!   `free` made inside the body of the output callback, counted by this
//!   binary's own global allocator (see below). Entry-to-entry gaps cannot
//!   see these: an allocation on a warm heap is fast, and a rule that only
//!   shows up when it is slow is a rule nobody is testing. Hard gate at
//!   zero, both ways — a `free()` under the mixer is exactly what the
//!   retirement machinery in `engine.rs`, `take.rs` and `speech_out.rs`
//!   exists to prevent.
//! * **Dropped notifications** — beats the callback could not hand to the
//!   event loop. Hard gate at zero: `beat_log` is the only source
//!   `TimingAnalyzer` has for where a beat fell, so one of these is an
//!   expected onset the player is silently marked down for.

use std::alloc::{GlobalAlloc, Layout, System};
use std::process::ExitCode;
use std::sync::atomic::{AtomicBool, AtomicU64, Ordering};
use std::sync::Arc;
use std::time::Duration;

use yames_lib::probe::{
    compile_jam, compile_jam_with_voices, compile_song, create_beat_log, load_font,
    create_shared_state, in_callback, load_kit, load_voice_bank, perc_ids, reference_bank, reference_perc, CallbackProbe, CallbackSample,
    JamBassLine, JamConfig, JamKeysLine, JamMix, JamPattern, JamPosition, JamVoices, KitBank,
    MelodicBank, MetronomeEngine, SongBacking, SongBar, SongNote, SongRange, SongRole, SongSounds,
    SynthPlayer, SynthRing,
    SongTempo, SongTrack, SongTransport, TakeRing, TakeSession, TakeStart,
    CapturedAudio, HeardTake, HeardTakeSlot,
};

// ---------------------------------------------------------------------------
// The counting allocator — AGENTS.md's "nothing on the callback allocates",
// as a number instead of a promise
// ---------------------------------------------------------------------------

/// Allocations made inside the output callback's body during this run.
static CB_ALLOCS: AtomicU64 = AtomicU64::new(0);
/// Bytes those allocations asked for.
static CB_ALLOC_BYTES: AtomicU64 = AtomicU64::new(0);
/// Frees made inside it. A `free()` under the mixer is the fault the jam
/// table's, the take's and the coach's retirement paths all exist to avoid,
/// so it is counted separately and gated just as hard.
static CB_FREES: AtomicU64 = AtomicU64::new(0);

/// `System`, plus a count of what the audio thread did inside the callback.
///
/// **Probe-only by construction.** A `#[global_allocator]` applies to the
/// binary that declares it, and this is declared in the probe, so the app's
/// allocator is untouched — no branch, no atomic, nothing.
///
/// `yames_lib::probe::in_callback` is a thread-local `Cell<bool>` with a
/// `const` initialiser and no destructor: reading it here is a TLS slot load
/// that cannot allocate and so cannot recurse into this allocator. It is
/// true only for the span of the callback body, not for the whole audio
/// thread — cpal's own stream loop runs on that thread too, and a `malloc`
/// in the backend is not a Yames defect and must not be reported as one.
struct CountingAlloc;

unsafe impl GlobalAlloc for CountingAlloc {
    unsafe fn alloc(&self, layout: Layout) -> *mut u8 {
        if in_callback() {
            CB_ALLOCS.fetch_add(1, Ordering::Relaxed);
            CB_ALLOC_BYTES.fetch_add(layout.size() as u64, Ordering::Relaxed);
        }
        unsafe { System.alloc(layout) }
    }

    unsafe fn alloc_zeroed(&self, layout: Layout) -> *mut u8 {
        if in_callback() {
            CB_ALLOCS.fetch_add(1, Ordering::Relaxed);
            CB_ALLOC_BYTES.fetch_add(layout.size() as u64, Ordering::Relaxed);
        }
        unsafe { System.alloc_zeroed(layout) }
    }

    unsafe fn realloc(&self, ptr: *mut u8, layout: Layout, new_size: usize) -> *mut u8 {
        if in_callback() {
            CB_ALLOCS.fetch_add(1, Ordering::Relaxed);
            CB_ALLOC_BYTES.fetch_add(new_size as u64, Ordering::Relaxed);
        }
        unsafe { System.realloc(ptr, layout, new_size) }
    }

    unsafe fn dealloc(&self, ptr: *mut u8, layout: Layout) {
        if in_callback() {
            CB_FREES.fetch_add(1, Ordering::Relaxed);
        }
        unsafe { System.dealloc(ptr, layout) }
    }
}

#[global_allocator]
static ALLOCATOR: CountingAlloc = CountingAlloc;

/// The bass's range, mirrored from `engine.rs`. The probe builds a melodic
/// bank by hand, so it has to say which notes the band can ask for.
const PROBE_BASS_RANGE: (u8, u8) = (28, 55);
/// And the comping range.
const PROBE_KEYS_RANGE: (u8, u8) = (48, 84);

/// Pessimistic upper bound on callbacks per second used to size the
/// preallocated arena: 4000/s is a 0.25 ms buffer at 48 kHz, well below
/// anything WASAPI/CoreAudio/ALSA hands out in shared mode.
const MAX_CALLBACKS_PER_SEC: usize = 4000;

struct Args {
    bpm: u16,
    subdivision: u8,
    seconds: u64,
    warmup_ms: u64,
    gguf: Option<String>,
    no_llm: bool,
    /// `--llm-load`: the model is NOT loaded before the window; it is
    /// loaded while the click runs, used for one Ask, unloaded, and loaded
    /// again, for the whole run. A load cannot be interrupted, so one that
    /// is still running when a Take starts runs on (DESIGN 9.4): this is
    /// that, as often as it fits in the window.
    llm_load: bool,
    /// `--llm-cancel`: Ask turns started and cancelled at random points
    /// (in the queue, in the prompt's chunks, in the answer) under the
    /// click, the static prefix changed every few turns so its decode is
    /// cancelled too.
    llm_cancel: bool,
    /// `--router`: `--gguf` is the router (leg c3d3a), loaded as the app
    /// loads it (`load_router`, then its warm-up) and asked only what the app
    /// asks it: Ask choice turns, back to back in place of `Chat`
    /// generations; with `--llm-load`, load + warm-up, one choice, unload.
    router: bool,
    /// `--advice-check <file>` (leg advp): the advice card's relevance check,
    /// fired while the click sounds through `coach::ask`, the call the
    /// `coach_ask` command makes for an Ask turn. The file is JSON lines of
    /// `AskRequest`s as the TypeScript builds them (`relevanceRequest`:
    /// its prefix, the entry's heading, the question, the yes / no grammar,
    /// the 2 s deadline), exported by `scripts/advice-relevance-eval.mjs
    /// items`, so the probe carries no copy of the prompt that could drift.
    advice_check: Option<String>,
    /// Start-to-start spacing of the checks; 0 is back to back.
    /// `--check-every-ms <n>` (default 250) or `--check-burst` (0).
    check_every_ms: u64,
    /// `--check-with-chat`: `Chat` generations back to back on the same
    /// worker as well, so every check queues behind one.
    check_with_chat: bool,
    p99_ms: f64,
    /// Output level, 0.0-1.0. The app's own default unless asked otherwise.
    ///
    /// Every gain the mixer applies — the click's, each drum's, the bass's —
    /// is multiplied by this ONCE, where the voice is spawned, and the
    /// per-sample loop never sees it. So a run at 0.01 renders exactly the
    /// same number of voices through exactly the same code as a run at 0.8
    /// and the numbers are comparable; what changes is whether the room
    /// hears it.
    volume: f32,
    json: bool,
    dump_csv: Option<String>,
    jam: bool,
    /// `--jam`, and replace the table from another thread every 350 ms
    /// while the stream runs, alternating two tables that differ only in
    /// their bass — the bar-ahead handshake the UI performs several times a
    /// chorus. The gate then covers the handoff and the retirement path.
    jam_swap: bool,
    /// `--jam`, and move the form from another thread while the stream runs:
    /// a loop set once and a jump every two seconds. The bar line then has
    /// the whole of `next_form_position` to do rather than a single add,
    /// and it does it inside the callback.
    jam_move: bool,
    /// `--jam`, and record a take of the whole run. The output callback
    /// then copies every buffer into a ring, a synthetic 44.1 kHz "mic"
    /// fills a second one, and a writer thread resamples, mixes and writes
    /// both to disk while the measurement is running — which is the load a
    /// take actually puts on the machine, and the one path where the audio
    /// thread does work on behalf of the filesystem.
    /// `--jam-take` or `--song-take`: record a take of the whole run. The
    /// output callback then copies every buffer into a ring, a synthetic
    /// 44.1 kHz "mic" fills a second one, and a writer thread resamples,
    /// mixes and writes both to disk while the measurement is running.
    ///
    /// One flag for both modes, because it is one path: `take.rs` does not
    /// know whether it is recording a band or a song, and that is exactly the
    /// claim `--song-take` is here to check.
    take: bool,
    /// Make that take out of everything this computer plays (W30).
    ///
    /// Opens a real loopback capture on the output device beside the engine's
    /// own stream, so the run measures the output callback with a SECOND
    /// device's callback running and a writer thread draining, resampling and
    /// folding its ring. Off unless `--jam-loopback-take` asks for it: it
    /// needs a sound card.
    loopback: bool,
    /// Play an imported SONG instead of the click or the band: a tempo map
    /// with a step in it, a 7/8 bar, and the file's own drums, bass and keys
    /// on every sixteenth.
    ///
    /// The one path where the callback walks a table of sample positions
    /// rather than counting ticks, so it is the one the gate has to cover
    /// separately: a different transport, a different table, a different
    /// retirement list.
    song: bool,
    /// `--song`, and loop a four-bar range of it — so the seam, which is the
    /// one moment a song's cursors all move at once, happens every few
    /// seconds for the length of the run.
    song_loop: bool,
    /// `--jam`, and play the bass and the keys out of this folder of
    /// recorded notes instead of the synthesised recipes.
    ///
    /// ONE FOLDER FOR BOTH LINES, and it works because the loader is asked
    /// for a range rather than told one: it builds whatever notes the band
    /// can ask for out of whatever notes the folder holds. A bank that spans
    /// the band covers a bass and a comping voice at once, and one that does
    /// not says so on the console and still plays.
    jam_voice: Option<String>,
    /// `--jam`, and play the drums out of this folder of WAVs instead of a
    /// built-in kit. The one sound source the audio thread reads that was
    /// not compiled into the binary: decoded on the command thread, handed
    /// over inside the table, and retired with it.
    jam_kit: Option<String>,
    /// `--late-pass`: loop the post-Take pass (note verifier, right notes,
    /// bend curves) on a below-normal thread for the whole run.
    late_pass: bool,
    /// `--harmony`: run the free-play worker (`harmony::worker`) on an input
    /// ring fed with strummed chords in real time.
    harmony: bool,
    capture: bool,
    /// `--hear-take` (c5b1): stop, hear two bars of a fake Take back through
    /// the take slot, start again (cutting it half the time), for the whole
    /// run. See `run_hear_takes`.
    hear_take: bool,
    /// Whether the tempo / resolution came from the command line, so `--jam`
    /// can supply its own 240 BPM sixteenths without overruling a run that
    /// asked for something else.
    bpm_set: bool,
    subdivision_set: bool,
}

impl Default for Args {
    fn default() -> Self {
        Self {
            bpm: 200,
            subdivision: 4,
            loopback: false,
            seconds: 60,
            warmup_ms: 1500,
            gguf: None,
            no_llm: false,
            llm_load: false,
            llm_cancel: false,
            router: false,
            advice_check: None,
            check_every_ms: 250,
            check_with_chat: false,
            p99_ms: 1.0,
            volume: 0.8,
            json: false,
            dump_csv: None,
            jam: false,
            jam_swap: false,
            jam_move: false,
            take: false,
            song: false,
            song_loop: false,
            jam_kit: None,
            late_pass: false,
            harmony: false,
            capture: false,
            hear_take: false,
            jam_voice: None,
            bpm_set: false,
            subdivision_set: false,
        }
    }
}

fn parse_args() -> Result<Args, String> {
    let mut a = Args::default();
    let argv: Vec<String> = std::env::args().skip(1).collect();
    let mut i = 0;
    while i < argv.len() {
        // Value-taking flags advance `i` twice; boolean flags once.
        let value = |i: usize| -> Result<&str, String> {
            argv.get(i + 1)
                .map(String::as_str)
                .ok_or_else(|| format!("{} needs a value", argv[i]))
        };
        let num = |i: usize| -> Result<f64, String> {
            let v = value(i)?;
            v.parse::<f64>()
                .map_err(|_| format!("{}: {v:?} is not a number", argv[i]))
        };
        let mut consumed = 2;
        match argv[i].as_str() {
            "--bpm" => {
                a.bpm = num(i)? as u16;
                a.bpm_set = true;
            }
            "--subdivision" => {
                a.subdivision = num(i)? as u8;
                a.subdivision_set = true;
            }
            "--seconds" => a.seconds = num(i)? as u64,
            "--warmup-ms" => a.warmup_ms = num(i)? as u64,
            "--p99-ms" => a.p99_ms = num(i)?,
            "--volume" => a.volume = (num(i)? as f32).clamp(0.0, 1.0),
            "--gguf" => a.gguf = Some(value(i)?.to_string()),
            "--dump-csv" => a.dump_csv = Some(value(i)?.to_string()),
            "--no-llm" => {
                a.no_llm = true;
                consumed = 1;
            }
            "--llm-load" => {
                a.llm_load = true;
                consumed = 1;
            }
            "--llm-cancel" => {
                a.llm_cancel = true;
                consumed = 1;
            }
            "--router" => {
                a.router = true;
                consumed = 1;
            }
            "--advice-check" => a.advice_check = Some(value(i)?.to_string()),
            "--check-every-ms" => a.check_every_ms = num(i)?.max(0.0) as u64,
            "--check-burst" => {
                a.check_every_ms = 0;
                consumed = 1;
            }
            "--check-with-chat" => {
                a.check_with_chat = true;
                consumed = 1;
            }
            "--json" => {
                a.json = true;
                consumed = 1;
            }
            "--jam" => {
                a.jam = true;
                consumed = 1;
            }
            "--jam-swap" => {
                a.jam = true;
                a.jam_swap = true;
                consumed = 1;
            }
            "--jam-move" => {
                a.jam = true;
                a.jam_move = true;
                consumed = 1;
            }
            "--jam-take" => {
                a.jam = true;
                a.take = true;
                consumed = 1;
            }
            // W30 — the take is made of everything this computer plays, so a
            // SECOND audio device is open and delivering into a ring that the
            // same writer thread is draining, resampling and folding to
            // stereo, under the same output callback. That is the arrangement
            // `plans/SONGS.md` A12 has to be safe in, and this is how it is
            // measured. Needs a real speaker; on a machine with none the
            // capture refuses and the run says so rather than passing.
            "--jam-loopback-take" => {
                a.jam = true;
                a.take = true;
                a.loopback = true;
                consumed = 1;
            }
            "--song" => {
                a.song = true;
                consumed = 1;
            }
            "--song-loop" => {
                a.song = true;
                a.song_loop = true;
                consumed = 1;
            }
            "--song-take" => {
                a.song = true;
                a.take = true;
                consumed = 1;
            }
            "--jam-voice" => {
                a.jam = true;
                a.jam_voice = Some(value(i)?.to_string());
                i += 2;
            }
            "--jam-kit" => {
                a.jam = true;
                a.jam_kit = Some(value(i)?.to_string());
            }
            "--late-pass" => {
                a.late_pass = true;
                consumed = 1;
            }
            "--harmony" => {
                a.harmony = true;
                consumed = 1;
            }
            "--capture" => {
                a.capture = true;
                consumed = 1;
            }
            "--hear-take" => {
                a.hear_take = true;
                consumed = 1;
            }
            "-h" | "--help" => return Err("help".into()),
            other => return Err(format!("unknown flag {other}")),
        }
        i += consumed;
    }
    if a.subdivision == 0 {
        return Err("--subdivision must be >= 1".into());
    }
    if a.bpm == 0 {
        return Err("--bpm must be >= 1".into());
    }
    // A SONG IS ITS OWN ENGINE MODE, and the callback prefers it over the
    // band when both are loaded — so a run that asked for both would measure
    // the song and report the jam. Refuse rather than measure the wrong thing
    // quietly, which is the rule the `--jam --subdivision` check below is
    // also written under.
    if (a.llm_load || a.llm_cancel) && a.gguf.is_none() {
        return Err("--llm-load and --llm-cancel need --gguf <path>".into());
    }
    if a.router && a.gguf.is_none() {
        return Err("--router needs --gguf <router.gguf>".into());
    }
    if a.advice_check.is_some() {
        if a.gguf.is_none() {
            return Err("--advice-check needs --gguf <stock model>".into());
        }
        // The check goes to a resident stock model only: the router refuses a
        // request with no catalogue version, and a load loop or a cancel loop
        // would measure something else under the same name.
        if a.router || a.llm_load || a.llm_cancel {
            return Err(
                "--advice-check runs against a loaded stock model: not with --router, \
                 --llm-load or --llm-cancel"
                    .into(),
            );
        }
    } else if a.check_with_chat {
        return Err("--check-with-chat needs --advice-check <file>".into());
    }
    if a.llm_load && a.llm_cancel {
        return Err(
            "--llm-load and --llm-cancel are separate runs: a run with both would \
             report two loads of work as one"
                .into(),
        );
    }
    if a.song && a.jam {
        return Err(
            "--song and --jam are different engine modes; the song wins and the jam \
             would be silent, so this run would measure the song and call it a jam"
                .into(),
        );
    }
    // The band's own band: 240 BPM sixteenths is 16 ticks a bar at 16 ticks
    // a second, which is the top of what a jam can ask the mixer for.
    if a.jam {
        if !a.bpm_set {
            a.bpm = 240;
        }
        if !a.subdivision_set {
            a.subdivision = 4;
        }
        // The band's table is sixteen ticks to a 4/4 bar, and the engine
        // compares that against `beats_per_measure * subdivision` on every
        // tick. At any other resolution it plays the plain click and says so
        // once — so `--jam --subdivision 3` would report a clean jam gate
        // having measured no jam at all. Refuse rather than measure the
        // wrong thing quietly.
        if a.subdivision != 4 {
            return Err(format!(
                "--jam plays a sixteen-tick bar, so it needs --subdivision 4; at \
                 --subdivision {} the engine falls back to the click and this run \
                 would measure the click",
                a.subdivision
            ));
        }
    }
    Ok(a)
}

const USAGE: &str = "\
click-jitter-probe — ROADMAP §4 audio-safety gate

  --bpm <n>          default 200
  --subdivision <n>  default 4
  --seconds <n>      measured window, default 60
  --warmup-ms <n>    excluded stream start-up, default 1500
  --gguf <path>      loop coach::generate over this model (needs
                     --features coach-llm | coach-llm-vulkan | coach-llm-metal)
  --no-llm           baseline run
  --llm-load         with --gguf: load the model WHILE the click runs (not
                     before), one Ask, unload, and again, for the whole run
  --llm-cancel       with --gguf: Ask turns started and cancelled at random
                     points (queued, mid-prompt, mid-answer) for the whole
                     run, the prefix changed every few turns
  --router           with --gguf: the file is the router; it is loaded and
                     warmed as the app does it, and asked only choice turns
                     (back to back, or one per load with --llm-load)
  --advice-check <f> with --gguf (a stock model): instead of Chat
                     generations, the advice card's relevance check through
                     coach::ask (the coach_ask path), one request per line
                     of <f> (JSON AskRequests, as `node
                     scripts/advice-relevance-eval.mjs items` writes them),
                     cycled; prints checks sent, yes / no / timed out and
                     their median / p90 / max ms
  --check-every-ms <n>  start-to-start spacing of the checks, default 250
                     (a check that overruns is followed at once)
  --check-burst      checks back to back (--check-every-ms 0)
  --check-with-chat  Chat generations back to back as well, on the same
                     worker, so the checks queue behind them
  --p99-ms <f>       jitter threshold, default 1.0
  --volume <f>       0.0-1.0, default 0.8. Amplitude only — the mixer does
                     the same work at any level — so the gate can be run
                     next to somebody who is asleep
  --json             also print a one-line JSON summary
  --dump-csv <path>  write the raw per-callback capture for re-analysis
  --jam              play the busiest plausible jam instead of the click
  --jam-swap         --jam, and swap the table from another thread every
                     350 ms while playing (the bar-ahead bass handshake)
                     (16 ticks a bar, every lane, a fill, a crash on the
                     one) at 240 BPM / 16ths
  --jam-move         --jam, and move the form while playing: bars 2-4 of
                     the form looped and a jump every 2 s. Combines with
                     --jam-swap.
  --jam-take         --jam, and record a take for the whole run (the
                     callback's ring, a synthetic 44.1 kHz mic, and a
                     writer thread on the disk). Combines with both.
  --jam-voice <dir>  --jam, with the bass and the keys coming from a folder
                     of recorded notes rather than from the synthesised
                     recipes. Combines with the others
  --jam-kit <dir>    --jam, with the drums coming from a folder of your
                     own WAVs (kick, snare, snare_soft, hat, hat_open,
                     ride, rim, crash) rather than a built-in kit. The
                     folder is decoded at the device's own rate once the
                     stream is open, handed to the callback inside the
                     table, and swapped and retired with it. Combines
                     with all three above.
  --harmony          run the free-play worker (harmony::worker: the note
                     model on a window every 0.55 s, key and chord per beat)
                     on an input ring fed with strummed chords in real time,
                     as the Hear what I play setting does while a jam plays. Needs
                     --features detect-tract to run the model.
  --late-pass        loop the post-Take pass (timing::late_grade: the note
                     verifier with --features detect-tract, the right-notes
                     pass, the bend curves) over a 30 s Take on a thread
                     demoted like yames-take-notes, for the whole run.
                     Combines with everything
  --song             play an imported SONG instead of the click or the
                     band: twelve bars at 240 with a 7/8 at bar 4 and a
                     tempo step at bar 5, every drum on every sixteenth,
                     a bass on every eighth and a chord on every beat
                     held a beat and a half. The one path where the
                     callback walks a table of sample positions rather
                     than counting ticks. Not with --jam
  --song-loop        --song, looping the four bars that span the 7/8 and
                     the tempo step, so the seam — both cursors back to
                     nought with the voices left ringing — happens every
                     few seconds for the whole run
  --song-take        --song, and record a take of it. `take.rs` does not
                     know whether it is recording a band or a song, and
                     this is the flag that checks that
  --hear-take        \"Hear bar N\" (c5b1): a fake 40 s Take (44.1 kHz, or
                     48 kHz on a 44.1 kHz device, so it is resampled) in
                     the last-heard slot, then for the whole run: the click
                     (or song) for 3 s, a stop, two bars of the Take handed
                     to the take slot as `hear_take` does it, played out or
                     cut by a Start half-way, alternately, and the click
                     again. Jitter and missed beats are measured over the
                     click's spans only (a hear-back records no callback
                     sample); allocations, frees and dropped notifications
                     over everything. Combines with --song-loop --song-take

exit 0 = pass, 1 = gate failure, 2 = setup error";

// ---------------------------------------------------------------------------
// Statistics
// ---------------------------------------------------------------------------

fn percentile(sorted: &[f64], q: f64) -> f64 {
    if sorted.is_empty() {
        return f64::NAN;
    }
    // Nearest-rank; with thousands of samples the interpolation choice is
    // noise, and nearest-rank never invents a value the stream did not
    // actually produce.
    let rank = (q * sorted.len() as f64).ceil() as usize;
    sorted[rank.saturating_sub(1).min(sorted.len() - 1)]
}

struct Report {
    callbacks: usize,
    excluded: usize,
    overflow: usize,
    sample_rate: u32,
    median_frames: u32,
    buffer_ms: f64,
    wall_s: f64,
    audio_s: f64,
    jitter_p50: f64,
    jitter_p95: f64,
    jitter_p99: f64,
    jitter_max: f64,
    max_gap_ms: f64,
    dropouts: usize,
    ticks_rendered: u64,
    ticks_expected: f64,
    missed_beats: u64,
}

fn analyse(
    all: &[CallbackSample],
    sample_rate: u32,
    overflow: usize,
    window_start_ns: u64,
    tick_interval_s: f64,
    click_spans: bool,
) -> Result<Report, String> {
    let w: Vec<CallbackSample> = all
        .iter()
        .copied()
        .filter(|s| s.entry_ns >= window_start_ns)
        .collect();
    if w.len() < 3 {
        return Err(format!(
            "only {} callbacks in the measurement window — did the stream start?",
            w.len()
        ));
    }

    let sr = sample_rate as f64;
    let mut abs_jitter_ms: Vec<f64> = Vec::with_capacity(w.len());
    let mut max_gap_ms = 0.0f64;
    let mut dropouts = 0usize;

    // `--hear-take`: the transport stops and starts again every few seconds,
    // and only a buffer the click (or song) plays records a sample — a stopped
    // or hear-back buffer returns before the probe's stamp, and the engine's
    // sample counter starts again from nought at every Start. So the run is
    // cut into spans where the counter goes back, every pair of callbacks is
    // taken inside one span only, and missed beats are counted span by span:
    // the time the DAC had no fresh samples while the click was meant to be
    // sounding. The stopped gaps between spans are not dropouts.
    let span_breaks = |a: &CallbackSample, b: &CallbackSample| click_spans && b.sample_pos <= a.sample_pos;

    for pair in w.windows(2) {
        let (a, b) = (pair[0], pair[1]);
        if span_breaks(&a, &b) {
            continue;
        }
        let delta_ms = (b.entry_ns.saturating_sub(a.entry_ns)) as f64 / 1e6;
        // The device drains the buffer `a` just filled at exactly
        // frames/sample_rate, so that is when `b` is due.
        let expected_ms = a.frames as f64 / sr * 1000.0;
        abs_jitter_ms.push((delta_ms - expected_ms).abs());
        if delta_ms > max_gap_ms {
            max_gap_ms = delta_ms;
        }
        if expected_ms > 0.0 && delta_ms > 2.0 * expected_ms {
            dropouts += 1;
        }
    }
    abs_jitter_ms.sort_by(|x, y| x.partial_cmp(y).unwrap());

    // One span for the standing modes; one per Start for `--hear-take`.
    let mut spans: Vec<(CallbackSample, CallbackSample)> = Vec::new();
    let mut open = w[0];
    for pair in w.windows(2) {
        if span_breaks(&pair[0], &pair[1]) {
            spans.push((open, pair[0]));
            open = pair[1];
        }
    }
    spans.push((open, w[w.len() - 1]));
    let mut wall_s = 0.0;
    let mut audio_s = 0.0;
    // Only each span's shortfall: a span whose stream prefilled (audio ahead
    // of wall) must not cancel another span's starvation (c5b1c, review L2).
    let mut starved_s = 0.0f64;
    for (first, last) in &spans {
        let span_wall_s = (last.entry_ns - first.entry_ns) as f64 / 1e9;
        let span_audio_s = (last.sample_pos.saturating_sub(first.sample_pos)) as f64 / sr;
        wall_s += span_wall_s;
        audio_s += span_audio_s;
        starved_s += (span_wall_s - span_audio_s).max(0.0);
    }
    let ticks_rendered: u64 = w.iter().map(|s| s.ticks as u64).sum();
    let ticks_expected = wall_s / tick_interval_s;
    // Time the DAC had no fresh samples, in ticks. Negative (audio clock
    // running fast) floors at zero. Summed over the spans and floored ONCE
    // (c5b1b, review L2): flooring span by span threw away up to a tick per
    // span. One span (every standing mode) is the formula it always was:
    // `0.0 + (w - a).max(0.0)` floors to what `(w - a)` floored and clamped did.
    let missed_beats = ((starved_s / tick_interval_s).floor()).max(0.0) as u64;

    let mut frames: Vec<u32> = w.iter().map(|s| s.frames).collect();
    frames.sort_unstable();
    let median_frames = frames[frames.len() / 2];

    Ok(Report {
        callbacks: w.len(),
        excluded: all.len() - w.len(),
        overflow,
        sample_rate,
        median_frames,
        buffer_ms: median_frames as f64 / sr * 1000.0,
        wall_s,
        audio_s,
        jitter_p50: percentile(&abs_jitter_ms, 0.50),
        jitter_p95: percentile(&abs_jitter_ms, 0.95),
        jitter_p99: percentile(&abs_jitter_ms, 0.99),
        jitter_max: abs_jitter_ms.last().copied().unwrap_or(f64::NAN),
        max_gap_ms,
        dropouts,
        ticks_rendered,
        ticks_expected,
        missed_beats,
    })
}

// ---------------------------------------------------------------------------
// LLM load generator
// ---------------------------------------------------------------------------

/// A realistic mini-report context — same shape `miniReport.ts` builds.
#[cfg_attr(not(feature = "coach-llm"), allow(dead_code))]
const LLM_CONTEXT: &str = "\
Accuracy: 78
SignedDev: -6.4
HitCompleteness: 0.81
Longest clean streak: 12
Tempo: 200 BPM, 16th notes
Give the player one concrete thing to fix.";

/// Only constructed on `coach-llm` builds; the default build's `start_llm`
/// always errors, so every field would otherwise read as dead code.
#[cfg_attr(not(feature = "coach-llm"), allow(dead_code))]
struct LlmRun {
    handle: Option<std::thread::JoinHandle<()>>,
    generations: Arc<AtomicU64>,
    failures: Arc<AtomicU64>,
    /// `--llm-load`: every load's start and end (`probe::now_ns`), so the
    /// report can count only the loads that fell inside the measured
    /// window, which the LLM thread cannot know the end of.
    load_spans: Arc<std::sync::Mutex<Vec<(u64, u64)>>>,
    /// `--llm-cancel`: turns that came back cancelled.
    cancels: Arc<AtomicU64>,
    backend: String,
    load_secs: f64,
    /// `--advice-check`: the check thread and what each check came to.
    check_handle: Option<std::thread::JoinHandle<()>>,
    check_log: Arc<std::sync::Mutex<Vec<CheckRecord>>>,
}

/// `--advice-check`'s plan, handed to `start_llm`.
#[cfg_attr(not(feature = "coach-llm"), allow(dead_code))]
struct CheckPlan {
    path: String,
    every_ms: u64,
    with_chat: bool,
}

/// What one relevance check came to, read as `readRelevance` reads it: only
/// an `answered` "yes" or "no" is a verdict.
#[derive(Clone, Copy, Debug, PartialEq)]
#[cfg_attr(not(feature = "coach-llm"), allow(dead_code))]
enum CheckVerdict {
    Yes,
    No,
    TimedOut,
    /// Truncated, dead end, no model, an error, or a word that is neither.
    Other,
}

#[derive(Clone, Copy, Debug)]
#[cfg_attr(not(feature = "coach-llm"), allow(dead_code))]
struct CheckRecord {
    /// `probe::now_ns` when `ask` was called.
    began_ns: u64,
    /// The call's wall time, queue included: what the frontend waits.
    wall_ms: f64,
    verdict: CheckVerdict,
}

/// The checks that STARTED inside the measured window `[start_ns, end_ns)`.
#[derive(Debug, Default, PartialEq)]
struct CheckStats {
    sent: u64,
    yes: u64,
    no: u64,
    timed_out: u64,
    other: u64,
    p50_ms: f64,
    p90_ms: f64,
    max_ms: f64,
}

fn check_stats(records: &[CheckRecord], start_ns: u64, end_ns: u64) -> CheckStats {
    let mut s = CheckStats::default();
    let mut ms: Vec<f64> = Vec::new();
    for r in records {
        if r.began_ns < start_ns || r.began_ns >= end_ns {
            continue;
        }
        s.sent += 1;
        match r.verdict {
            CheckVerdict::Yes => s.yes += 1,
            CheckVerdict::No => s.no += 1,
            CheckVerdict::TimedOut => s.timed_out += 1,
            CheckVerdict::Other => s.other += 1,
        }
        ms.push(r.wall_ms);
    }
    ms.sort_by(|a, b| a.total_cmp(b));
    s.p50_ms = percentile(&ms, 0.50);
    s.p90_ms = percentile(&ms, 0.90);
    s.max_ms = ms.last().copied().unwrap_or(f64::NAN);
    s
}

/// Why an `--advice-check` row measured nothing, if it did not: no check
/// started inside the window, or every one came back "other" (no model, an
/// error, a dead end). Such a row timed the click with the LLM idle, so it
/// is a setup error (exit 2), never a gate result.
fn checks_measured_nothing(s: &CheckStats) -> Option<String> {
    if s.sent == 0 {
        Some("no advice check started inside the measured window".into())
    } else if s.other == s.sent {
        Some(format!("all {} advice checks came back \"other\" (no model, an error or a dead end)", s.sent))
    } else {
        None
    }
}

/// `--advice-check`'s file: one `AskRequest` per line, read by the same
/// `Deserialize` the `coach_ask` command reads the frontend's request with.
#[cfg(feature = "coach-llm")]
fn load_checks(path: &str) -> Result<Vec<yames_lib::probe::AskRequest>, String> {
    let text = std::fs::read_to_string(path).map_err(|e| format!("--advice-check {path}: {e}"))?;
    let mut out = Vec::new();
    for (n, line) in text.lines().enumerate() {
        let line = line.trim();
        if line.is_empty() {
            continue;
        }
        let req: yames_lib::probe::AskRequest = serde_json::from_str(line)
            .map_err(|e| format!("--advice-check {path} line {}: {e}", n + 1))?;
        out.push(req);
    }
    if out.is_empty() {
        return Err(format!("--advice-check {path}: no requests in it"));
    }
    Ok(out)
}

/// `--llm-load`'s count, against the measured window.
#[derive(Debug, Default, PartialEq)]
struct LoadCount {
    /// Loads whose start fell inside the window.
    started_inside: u64,
    /// Loads that began and finished inside it: the ones the click was
    /// measured under from end to end.
    finished_inside: u64,
    /// Total time of the `finished_inside` loads.
    finished_ns: u64,
}

impl LoadCount {
    fn mean_secs(&self) -> f64 {
        if self.finished_inside == 0 {
            0.0
        } else {
            self.finished_ns as f64 / self.finished_inside as f64 / 1e9
        }
    }
}

/// Count the loads in `spans` (start, end) against the window
/// `[start_ns, end_ns)`. A load still running when the stream stopped
/// started inside but did not finish inside: half of it was not measured.
fn loads_in_window(spans: &[(u64, u64)], start_ns: u64, end_ns: u64) -> LoadCount {
    let mut count = LoadCount::default();
    for &(began, ended) in spans {
        if began < start_ns || began >= end_ns {
            continue;
        }
        count.started_inside += 1;
        if ended <= end_ns {
            count.finished_inside += 1;
            count.finished_ns += ended.saturating_sub(began);
        }
    }
    count
}

/// What the LLM thread does while the click runs.
#[derive(Clone, Copy, PartialEq)]
enum LlmMode {
    /// `--gguf`: `Chat` generations back to back (the heaviest kind).
    Generate,
    /// `--llm-load`: load, one Ask, unload, again.
    Load,
    /// `--llm-cancel`: Ask turns cancelled at random points.
    Cancel,
}

/// The Ask turn the probe sends: a static prefix the size DESIGN 5.5
/// budgets (about 900 tokens of system text and intent list), a context, a
/// question, and the choice grammar the registry will generate.
#[cfg(feature = "coach-llm")]
fn probe_ask(id: u64, prose: bool, prefix_variant: u64) -> yames_lib::probe::AskRequest {
    use yames_lib::probe::{AskMode, AskRequest};
    let mut prefix = format!(
        "Choose the one tool that answers the player's question (list {prefix_variant}). \
         Reply with one JSON object.\n\nTools:\n"
    );
    for i in 0..60 {
        prefix.push_str(&format!(
            "- tool_{i}: opens screen number {i} of the practice app and shows the player where it is, with a way back\n"
        ));
    }
    AskRequest {
        generation_id: id,
        mode: if prose { AskMode::Prose } else { AskMode::Choice },
        prefix,
        context: "Screen: Today. The player has one Path open: Alternate Picking, Step 7.".into(),
        question: if prose {
            "how do I keep my picking hand relaxed at speed?".into()
        } else {
            "open the step I was on".into()
        },
        grammar: (!prose).then(|| {
            "root ::= \"{\" ws \"\\\"tool\\\":\" ws tool ws \"}\"\n\
             tool ::= \"\\\"open_step\\\"\" | \"\\\"show_card\\\"\" | \"\\\"none\\\"\"\n\
             ws ::= \" \"?\n"
                .to_string()
        }),
        // The longest a caller may ask for: the probe measures the click
        // under the work, and a loaded machine must not turn the work into
        // timeouts.
        deadline_ms: Some(yames_lib::probe::ASK_MAX_DEADLINE_MS),
        // A stock model ignores it; `--router` loads its file under it.
        catalogue_version: Some(PROBE_CATALOGUE.to_string()),
    }
}

/// The catalogue version the probe's `--router` load and its requests share.
#[cfg(feature = "coach-llm")]
const PROBE_CATALOGUE: &str = "probe";

#[cfg(feature = "coach-llm")]
fn start_llm(
    path: &str,
    stop: Arc<AtomicBool>,
    mode: LlmMode,
    router: bool,
    window_open_ns: Arc<AtomicU64>,
    checks: Option<CheckPlan>,
) -> Result<LlmRun, String> {
    use std::time::Instant;
    use yames_lib::probe::{
        ask, cancel_generation, create_shared_engine, generate, load_model, load_router,
        unload_model, warm, AskOutcome, GenKind, CURRENT_BRAIN_FAMILY,
    };

    let p = std::path::PathBuf::from(path);
    if !p.exists() {
        return Err(format!("--gguf: no such file: {path}"));
    }
    // The probe points at a bare GGUF with no `model.json` marker beside
    // it, so the family the loader gates on is asserted here rather than
    // read off disk. The router is loaded as the app loads it, warm-up
    // included, under the version the probe's own requests carry.
    let load = move |engine: &yames_lib::probe::SharedCoachEngine,
                     p: &std::path::Path|
          -> Result<bool, String> {
        if router {
            load_router(engine, p, PROBE_CATALOGUE, "probe router", warm::epoch())
        } else {
            load_model(engine, p, Some(CURRENT_BRAIN_FAMILY), "probe model")
        }
    };

    let backend = if cfg!(feature = "coach-llm-vulkan") {
        "vulkan"
    } else if cfg!(feature = "coach-llm-metal") {
        "metal"
    } else {
        "cpu"
    };
    let gpu_layers = std::env::var("YAMES_LLM_GPU_LAYERS").unwrap_or_else(|_| "(unset)".into());
    eprintln!("[probe] loading {path} (backend={backend}, YAMES_LLM_GPU_LAYERS={gpu_layers})");

    let generations = Arc::new(AtomicU64::new(0));
    let failures = Arc::new(AtomicU64::new(0));
    let load_spans = Arc::new(std::sync::Mutex::new(Vec::new()));
    let cancels = Arc::new(AtomicU64::new(0));
    let check_log = Arc::new(std::sync::Mutex::new(Vec::with_capacity(4096)));
    let gens = generations.clone();
    let fails = failures.clone();
    let engine = create_shared_engine();

    if mode == LlmMode::Load {
        // The whole point: nothing loaded before the measured window opens.
        // The countdown is the window itself (`window_open_ns` stays 0 until
        // `main` stamps its start), not a guess at how long the device
        // setup takes.
        let spans = load_spans.clone();
        let handle = std::thread::Builder::new()
            .name("probe-llm".into())
            .spawn(move || {
                let nap = |d: std::time::Duration| {
                    let until = Instant::now() + d;
                    while Instant::now() < until && !stop.load(Ordering::Relaxed) {
                        std::thread::sleep(std::time::Duration::from_millis(20));
                    }
                };
                while window_open_ns.load(Ordering::Acquire) == 0 && !stop.load(Ordering::Relaxed) {
                    std::thread::sleep(std::time::Duration::from_millis(5));
                }
                let mut id = 1_000_000u64;
                while !stop.load(Ordering::Relaxed) {
                    let began = yames_lib::probe::now_ns();
                    match load(&engine, &p) {
                        Ok(true) => {
                            let ended = yames_lib::probe::now_ns();
                            spans.lock().unwrap_or_else(|e| e.into_inner()).push((began, ended));
                        }
                        other => {
                            fails.fetch_add(1, Ordering::Relaxed);
                            eprintln!("[probe] load failed: {other:?}");
                            nap(std::time::Duration::from_millis(500));
                            continue;
                        }
                    }
                    id += 1;
                    match ask(&engine, &probe_ask(id, false, 0)) {
                        Ok(AskOutcome::Answered { .. } | AskOutcome::Truncated { .. }) => {
                            gens.fetch_add(1, Ordering::Relaxed);
                        }
                        other => {
                            fails.fetch_add(1, Ordering::Relaxed);
                            eprintln!("[probe] ask after a load: {other:?}");
                        }
                    }
                    if let Err(e) = unload_model(&engine) {
                        eprintln!("[probe] unload failed: {e}");
                    }
                }
            })
            .map_err(|e| format!("failed to spawn LLM thread: {e}"))?;
        return Ok(LlmRun {
            handle: Some(handle),
            generations,
            failures,
            load_spans,
            cancels,
            backend: backend.to_string(),
            load_secs: 0.0,
            check_handle: None,
            check_log,
        });
    }

    // Load before the metronome starts: the gate is about *generation*
    // disturbing the click, and a 60 s window that begins mid-load would
    // measure a different thing every run.
    let started = Instant::now();
    if !load(&engine, &p)? {
        return Err(format!("model did not load: {path}"));
    }
    let load_secs = started.elapsed().as_secs_f64();
    eprintln!("[probe] model loaded in {load_secs:.1}s");

    if mode == LlmMode::Cancel {
        let n_cancels = cancels.clone();
        let handle = std::thread::Builder::new()
            .name("probe-llm".into())
            .spawn(move || {
                let mut rng = 0x9E37_79B9_7F4A_7C15_u64;
                let mut next = move || {
                    rng ^= rng << 13;
                    rng ^= rng >> 7;
                    rng ^= rng << 17;
                    rng
                };
                let mut id = 2_000_000u64;
                let mut variant = 0u64;
                while !stop.load(Ordering::Relaxed) {
                    id += 1;
                    // A new prefix every fourth turn, so the cancel also
                    // lands inside the prefix's own chunked decode.
                    if id % 4 == 0 {
                        variant += 1;
                    }
                    // The router is never asked for prose.
                    let prose = !router && next() % 2 == 0;
                    let req = probe_ask(id, prose, variant);
                    let e = engine.clone();
                    let turn = std::thread::Builder::new()
                        .name("probe-ask".into())
                        .spawn(move || ask(&e, &req))
                        .expect("spawn an ask");
                    // 0 to 1.5 s: in the queue, in the prompt, in the
                    // answer, or after it finished.
                    std::thread::sleep(std::time::Duration::from_millis(next() % 1_500));
                    cancel_generation(id);
                    match turn.join() {
                        Ok(Ok(AskOutcome::Cancelled)) => {
                            n_cancels.fetch_add(1, Ordering::Relaxed);
                        }
                        Ok(Ok(AskOutcome::Answered { .. } | AskOutcome::Truncated { .. })) => {
                            gens.fetch_add(1, Ordering::Relaxed);
                        }
                        other => {
                            fails.fetch_add(1, Ordering::Relaxed);
                            eprintln!("[probe] ask {id}: {other:?}");
                        }
                    }
                }
            })
            .map_err(|e| format!("failed to spawn LLM thread: {e}"))?;
        return Ok(LlmRun {
            handle: Some(handle),
            generations,
            failures,
            load_spans,
            cancels,
            backend: backend.to_string(),
            load_secs,
            check_handle: None,
            check_log,
        });
    }

    // `--advice-check`: the relevance check, one thread, one check at a time
    // (an Ask turn sends one), through `ask`, the function the `coach_ask`
    // command calls. The model is already loaded and the checks start now,
    // before the window opens, so the window is covered from its first
    // callback; the report counts the checks that started inside it.
    let mut run_chat = true;
    let check_handle = match checks {
        None => None,
        Some(plan) => {
            run_chat = plan.with_chat;
            let reqs = load_checks(&plan.path)?;
            let first = &reqs[0];
            eprintln!(
                "[probe] {} advice checks from {}: mode {:?}, prefix {} chars, grammar {:?}, \
                 deadline {:?} ms, catalogue {:?}; every {} ms{}",
                reqs.len(),
                plan.path,
                first.mode,
                first.prefix.chars().count(),
                first.grammar,
                first.deadline_ms,
                first.catalogue_version,
                plan.every_ms,
                if plan.with_chat { ", Chat generations beside them" } else { "" }
            );
            let e = engine.clone();
            let log = check_log.clone();
            let stop_c = stop.clone();
            let every = std::time::Duration::from_millis(plan.every_ms);
            let h = std::thread::Builder::new()
                .name("probe-check".into())
                .spawn(move || {
                    let mut id = 4_000_000u64;
                    let mut i = 0usize;
                    let mut next_at = Instant::now();
                    while !stop_c.load(Ordering::Relaxed) {
                        let now = Instant::now();
                        if now < next_at {
                            std::thread::sleep(next_at - now);
                            continue;
                        }
                        let mut req = reqs[i % reqs.len()].clone();
                        i += 1;
                        id += 1;
                        req.generation_id = id;
                        let began_ns = yames_lib::probe::now_ns();
                        let t = Instant::now();
                        // One every `every` start to start; a check that runs
                        // past it is followed at once.
                        next_at = t + every;
                        let out = ask(&e, &req);
                        let wall_ms = t.elapsed().as_secs_f64() * 1e3;
                        let verdict = match out {
                            Ok(AskOutcome::Answered { ref text, .. }) => {
                                match text.trim().to_ascii_lowercase().as_str() {
                                    "yes" => CheckVerdict::Yes,
                                    "no" => CheckVerdict::No,
                                    _ => {
                                        eprintln!("[probe] check {id}: answered {text:?}");
                                        CheckVerdict::Other
                                    }
                                }
                            }
                            Ok(AskOutcome::TimedOut) => CheckVerdict::TimedOut,
                            other => {
                                eprintln!("[probe] check {id}: {other:?}");
                                CheckVerdict::Other
                            }
                        };
                        log.lock()
                            .unwrap_or_else(|e| e.into_inner())
                            .push(CheckRecord { began_ns, wall_ms, verdict });
                    }
                })
                .map_err(|e| format!("failed to spawn the check thread: {e}"))?;
            Some(h)
        }
    };
    if !run_chat {
        return Ok(LlmRun {
            handle: None,
            generations,
            failures,
            load_spans,
            cancels,
            backend: backend.to_string(),
            load_secs,
            check_handle,
            check_log,
        });
    }

    let handle = std::thread::Builder::new()
        .name("probe-llm".into())
        .spawn(move || {
            // Since T04 the model lives on the coach's own inference thread,
            // which is lowered to below-normal priority once at spawn;
            // `generate` just queues a job there, so this loop measures the
            // shipping behaviour without any priority dance of its own.
            if router {
                // The router is asked nothing but choices (a `Chat` would be
                // the template and measure nothing): back to back, the
                // prefix cached after the first, as Ask's turns are.
                let mut id = 3_000_000u64;
                while !stop.load(Ordering::Relaxed) {
                    id += 1;
                    match ask(&engine, &probe_ask(id, false, 0)) {
                        Ok(AskOutcome::Answered { .. } | AskOutcome::Truncated { .. }) => {
                            gens.fetch_add(1, Ordering::Relaxed);
                        }
                        other => {
                            fails.fetch_add(1, Ordering::Relaxed);
                            eprintln!("[probe] router choice {id}: {other:?}");
                        }
                    }
                }
            } else {
                while !stop.load(Ordering::Relaxed) {
                    // `Chat` deliberately: it carries the 256-token budget,
                    // which is the longest generation the coach ever runs and
                    // therefore the heaviest thing the audio thread has to
                    // survive. (`Tip` would skip inference entirely on a CPU
                    // build — the AGENTS.md tier rule — and measure nothing.)
                    match generate(&engine, GenKind::Chat, LLM_CONTEXT) {
                        Ok(_) => {
                            gens.fetch_add(1, Ordering::Relaxed);
                        }
                        Err(e) => {
                            fails.fetch_add(1, Ordering::Relaxed);
                            eprintln!("[probe] generation failed: {e}");
                        }
                    }
                }
            }
        })
        .map_err(|e| format!("failed to spawn LLM thread: {e}"))?;

    Ok(LlmRun {
        handle: Some(handle),
        generations,
        failures,
        load_spans,
        cancels,
        backend: backend.to_string(),
        load_secs,
        check_handle,
        check_log,
    })
}

#[cfg(not(feature = "coach-llm"))]
fn start_llm(
    _path: &str,
    _stop: Arc<AtomicBool>,
    _mode: LlmMode,
    _router: bool,
    _window_open_ns: Arc<AtomicU64>,
    _checks: Option<CheckPlan>,
) -> Result<LlmRun, String> {
    Err("this binary was built without the coach-llm feature — rebuild with \
         `--features coach-llm` (or coach-llm-vulkan / coach-llm-metal), \
         or pass --no-llm"
        .into())
}

// ---------------------------------------------------------------------------

/// The busiest jam anyone could plausibly ask for, for `--jam`.
///
/// Sixteen ticks to the bar with every lane working, a fill on the last bar
/// of a four-bar form where every lane plays every tick, and a crash on the
/// one. The kick, the snare and the crash all ring out uncapped, so at 240
/// BPM this keeps dozens of voices alive at once — which is the thing the
/// gate has to cover. If the click survives this, it survives any groove the
/// library can hold.
fn busiest_jam() -> JamConfig {
    JamConfig {
        ticks_per_beat: 4,
        beats_per_bar: 4,
        bar: JamPattern {
            kick: vec![2, 0, 0, 1, 1, 0, 1, 0, 2, 0, 0, 1, 1, 0, 1, 0],
            snare: vec![0, 0, 3, 0, 2, 0, 0, 3, 0, 3, 0, 0, 2, 0, 3, 1],
            hat: vec![1, 3, 1, 3, 1, 3, 1, 3, 1, 3, 1, 3, 1, 3, 1, 3],
            // The wash on the last sixteenth of each beat, where a drummer
            // opens it. It is a lane of its own now (B5), and it rings four
            // ticks, so it is one more voice the mixer carries across the
            // bar line.
            hat_open: vec![0, 0, 0, 1, 0, 0, 0, 1, 0, 0, 0, 1, 0, 0, 0, 1],
            ride: vec![1, 0, 1, 0, 1, 0, 1, 0, 1, 0, 1, 0, 1, 0, 1, 0],
            crash: vec![0; 16],
            // The toms are their own lanes now, and a groove that uses them
            // is one more voice ringing uncapped per tick. Sparse here and
            // solid in the fill below, which is where a drummer puts them.
            tom_hi: vec![0, 0, 0, 0, 0, 0, 1, 0, 0, 0, 0, 0, 0, 0, 1, 0],
            tom_lo: vec![0, 0, 0, 0, 0, 0, 0, 1, 0, 0, 0, 0, 0, 0, 0, 1],
            // THE PERCUSSIONIST, all ten rows of them. Nobody writes a
            // groove with a shaker, a cabasa, a guiro, two congas, two
            // bongos, a cowbell, a tambourine AND claves in it — this is
            // the worst bar the table can describe, which is the only bar
            // the gate is about. Levels vary per row so each one reaches a
            // different layer of the set, and the two-round-robin voices
            // step through both.
            shaker: vec![2, 1, 1, 1, 2, 1, 1, 1, 2, 1, 1, 1, 2, 1, 1, 1],
            tambourine: vec![0, 0, 0, 0, 2, 0, 0, 0, 0, 0, 0, 0, 2, 0, 0, 0],
            cowbell: vec![2, 0, 0, 1, 0, 0, 2, 0, 0, 1, 0, 0, 2, 0, 0, 0],
            cabasa: vec![1, 2, 1, 2, 1, 2, 1, 2, 1, 2, 1, 2, 1, 2, 1, 2],
            claves: vec![2, 0, 0, 1, 0, 0, 1, 0, 0, 0, 2, 0, 0, 2, 0, 0],
            guiro: vec![0, 0, 1, 0, 0, 0, 2, 0, 0, 0, 1, 0, 0, 0, 2, 0],
            conga_hi: vec![0, 3, 0, 2, 0, 3, 0, 4, 0, 3, 0, 2, 0, 3, 0, 4],
            conga_lo: vec![1, 0, 2, 0, 1, 0, 2, 0, 1, 0, 2, 0, 1, 0, 2, 0],
            bongo_hi: vec![0, 0, 3, 0, 0, 2, 0, 0, 3, 0, 0, 2, 0, 0, 3, 0],
            bongo_lo: vec![0, 2, 0, 0, 1, 0, 0, 2, 0, 0, 1, 0, 0, 2, 0, 0],
            ..Default::default()
        },
        // Every lane on every tick: the worst bar the table can describe.
        // Every lane on every tick, at the LOUDEST LEVEL THERE IS: level 4
        // reaches the hardest layer the kit has and the ride's own bell, so
        // this is the worst bar the table can describe on a kit with four
        // layers as well as on one with a single sample.
        fill: Some(JamPattern {
            kick: vec![4; 16],
            snare: vec![4; 16],
            hat: vec![1; 16],
            hat_open: vec![1; 16],
            ride: vec![4; 16],
            crash: vec![0; 16],
            tom_hi: vec![4; 16],
            tom_lo: vec![4; 16],
            // And the percussionist on every tick of it, at the top level:
            // ten more voices spawning on every sixteenth, on top of a bar
            // that was already the worst one the table can hold. This is
            // what the caps in `jam.rs` are for and the number the gate
            // reports.
            shaker: vec![4; 16],
            tambourine: vec![4; 16],
            cowbell: vec![4; 16],
            cabasa: vec![4; 16],
            claves: vec![4; 16],
            guiro: vec![4; 16],
            conga_hi: vec![4; 16],
            conga_lo: vec![4; 16],
            bongo_hi: vec![4; 16],
            bongo_lo: vec![4; 16],
            ..Default::default()
        }),
        form_bars: 4,
        crash_on_one: true,
        intensity: 1.6,
        // The longest kit in the set: a 700 ms crash, a 400 ms ride and a
        // 330 ms open hat (`src-tauri/sounds/KITS.md`). Voices that ring
        // longer overlap more, and overlapping voices are what the mixer
        // pays for, so brushes is the kit that costs the callback the most
        // per tick — not the one anyone would pick for this groove.
        kit: "brushes".to_string(),
        // And a bass under it, on every tick. A note per sixteenth at
        // 240 BPM is nobody's bass line; it is the maximum rate the table
        // can ask the engine to spawn one, which is the number the gate is
        // about.
        bass: Some(JamBassLine {
            pitches: vec![40, 45, 47, 52, 40, 45, 47, 52, 38, 43, 45, 50, 38, 43, 45, 50],
            gain: 1.0,
            ..Default::default()
        }),
        // The practice windows only ever take work away, so the probe runs
        // without them: the busiest case is the band playing every bar.
        practice: None,
        fill_every: None,
        // And a comping voice over the top. Four notes on every eighth is
        // nobody's piano part; it is the maximum the table can ask for on
        // the one lane that SUSTAINS, and sustaining voices are what the
        // mixer pays for. Sixteen sixteenths of drums keep four to eight
        // voices alive; this adds eight more that are still ringing when
        // the next chord lands.
        keys: Some(JamKeysLine {
            voicings: (0..16)
                .map(|t| {
                    if t % 2 == 0 {
                        vec![55, 60, 64, 67]
                    } else {
                        Vec::new()
                    }
                })
                .collect(),
            gain: 1.5,
            ..Default::default()
        }),
        // Every lane as loud as the contract lets it be.
        mix: Some(JamMix {
            drums: 1.5,
            bass: 1.5,
            keys: 1.5,
            perc: 1.5,
        }),
        count_in_sound: None,
        bass_voice: None,
        keys_voice: None,
        custom_kit: None,
        // The cross-stick, so the probe covers the fallback chain as well:
        // every ghost in the groove above resolves through `rim`, which on
        // a kit without one is the softest snare there is.
        snare_ghost_is_rim: Some(true),
        ..Default::default()
    }
}

/// Ticks to a quarter note, as `song.rs` fixes it.
const SONG_TPQ: u32 = 960;

/// What `--song`'s seeks did to the synthesiser: how many were watched, how
/// many were followed by more than the limit of silence from the ring, and
/// the longest gap seen, in frames of audio.
#[derive(Default)]
struct SeekWatch {
    checked: AtomicU64,
    silent: AtomicU64,
    worst_frames: AtomicU64,
}

impl SeekWatch {
    /// Watch the ring after a seek was posted. `drained_before` is the epoch
    /// the callback had drained for just before the post, so the buffer that
    /// takes the seek is the one on which it moves.
    ///
    /// Two waits, each bounded by a wall clock only so a run that stops
    /// (a song that does not loop runs out; the transport stops) cannot hang
    /// the thread. Neither decides the verdict: that is the ring's playhead.
    fn after_seek(&self, ring: &SynthRing, drained_before: u64, limit: u64, stop: &AtomicBool) {
        use std::time::Instant;
        let give_up = Instant::now() + Duration::from_secs(2);
        // The buffer that takes the seek drains for the new epoch.
        let taken = loop {
            let w = ring.watch();
            if w.drained != drained_before {
                break w;
            }
            if stop.load(Ordering::Relaxed) || Instant::now() > give_up {
                // The transport was not running to take it. Nothing to check.
                return;
            }
            std::thread::sleep(Duration::from_millis(1));
        };
        self.checked.fetch_add(1, Ordering::Relaxed);
        loop {
            std::thread::sleep(Duration::from_millis(1));
            let w = ring.watch();
            let silent_for = w.play.saturating_sub(taken.play);
            if w.mixed > taken.mixed {
                self.worst_frames.fetch_max(silent_for, Ordering::Relaxed);
                return;
            }
            if silent_for > limit {
                self.worst_frames.fetch_max(silent_for, Ordering::Relaxed);
                self.silent.fetch_add(1, Ordering::Relaxed);
                eprintln!(
                    "[probe] a seek was followed by {silent_for} frames of audio with no \
                     synth mixed — the guitars did not come back"
                );
                return;
            }
            // The playhead went backwards (a Stop and Play, or another seek)
            // or the run is ending: this seek's window is over.
            if w.play < taken.play || stop.load(Ordering::Relaxed) || Instant::now() > give_up {
                return;
            }
        }
    }
}

/// The busiest song anyone could plausibly import, for `--song`.
///
/// Twelve bars at 240 BPM with a 7/8 at bar 4 and a tempo step to 180 on the
/// bar line of bar 5 — so the run crosses a meter change and a tempo change
/// over and over — with the file's own drums on every sixteenth, a bass note
/// on every eighth and a four-note chord on every beat held for a beat and a
/// half, so there is always a voicing still ringing when the next one lands.
///
/// It is the song shape of `busiest_jam` and it is written for the same
/// reason: the gate is about what the mixer carries, not about music. What it
/// adds over the jam is the thing only a song has — a table of absolute
/// sample positions, two cursors walking it, a tempo step inside it, and
/// (with `--song-loop`) a seam every four bars where both cursors go back to
/// nought while the voices do not.
fn probe_song(loops: bool) -> (SongTransport, SongBacking) {
    let mut bars = Vec::new();
    let mut tick = 0u32;
    for i in 0..12u32 {
        let (num, den) = if i == 4 { (7u32, 8u32) } else { (4, 4) };
        let len = SONG_TPQ * 4 / den * num;
        bars.push(SongBar {
            start_tick: tick,
            length_ticks: len,
            numerator: num,
            denominator: den,
        });
        tick += len;
    }
    let step_at = bars[5].start_tick;
    let mut drums = Vec::new();
    let mut bass = Vec::new();
    let mut keys = Vec::new();
    // Every drum this engine has a voice for, cycled over the sixteenths, so
    // the choke masks, the percussion set and the fallback chain are all in
    // the run rather than only the kick and the snare.
    const GM: [u8; 12] = [36, 42, 38, 46, 41, 44, 47, 49, 51, 53, 54, 56];
    // And a guitar, which is what W28 added and what a two-guitar tab is
    // made of: six notes a bar through the synthesiser, ringing across the
    // beat, so the ring the callback reads is never empty and the renderer
    // has real work to do under the measurement.
    let mut guitar = Vec::new();
    for bar in bars.iter() {
        let sixteenth = SONG_TPQ / 4;
        let mut at = bar.start_tick;
        let mut n = 0usize;
        while at < bar.start_tick + bar.length_ticks {
            drums.push(SongNote {
                tick: at,
                dur_ticks: sixteenth,
                midi: GM[n % GM.len()],
                velocity: 0.9,
            });
            // Two drums on most sixteenths: a kit plays a hand and a foot at
            // once, and two onsets on one sample is the case the cursor walk
            // has to get right.
            drums.push(SongNote {
                tick: at,
                dur_ticks: sixteenth,
                midi: GM[(n + 5) % GM.len()],
                velocity: 0.6,
            });
            n += 1;
            at += sixteenth;
        }
        let eighth = SONG_TPQ / 2;
        let mut at = bar.start_tick;
        while at < bar.start_tick + bar.length_ticks {
            bass.push(SongNote {
                tick: at,
                dur_ticks: eighth,
                midi: 40 + (at / eighth % 12) as u8,
                velocity: 0.9,
            });
            at += eighth;
        }
        let beat = SONG_TPQ * 4 / bar.denominator;
        let mut at = bar.start_tick;
        while at < bar.start_tick + bar.length_ticks {
            for note in [55u8, 60, 64, 67] {
                keys.push(SongNote {
                    tick: at,
                    // A beat and a half: the chord is still ringing when the
                    // next one starts, which is what makes the mixer carry
                    // eight voices of keys instead of four.
                    dur_ticks: beat + beat / 2,
                    midi: note,
                    velocity: 0.8,
                });
            }
            at += beat;
        }
        let beat = SONG_TPQ * 4 / bar.denominator;
        let mut at = bar.start_tick;
        let mut n = 0usize;
        while at < bar.start_tick + bar.length_ticks {
            for note in [52u8, 59, 64] {
                guitar.push(SongNote {
                    tick: at,
                    dur_ticks: beat + beat / 2,
                    midi: note + (n % 3) as u8,
                    velocity: 0.75,
                });
            }
            n += 1;
            at += beat;
        }
    }
    (
        SongTransport {
            ticks_per_quarter: SONG_TPQ,
            tempo_map: vec![
                SongTempo { tick: 0, bpm: 240.0 },
                SongTempo {
                    tick: step_at,
                    bpm: 180.0,
                },
            ],
            bars,
            // Four bars that span the 7/8 AND the tempo step, so a looping
            // run crosses both on every pass.
            range: if loops {
                SongRange {
                    start_bar: 3,
                    end_bar: 6,
                }
            } else {
                SongRange {
                    start_bar: 0,
                    end_bar: 11,
                }
            },
            loops,
            tempo_percent: 100,
            // A count-in is a few clicks at the start and nothing the gate
            // can see over sixty seconds; the run is about the piece.
            count_in_bars: 0,
            start_tick: 0,
            drums_as_written: false,
        },
        SongBacking {
            tracks: vec![
                SongTrack {
                    role: SongRole::Drums,
                    name: "drums".into(),
                    program: 0,
                    guide: false,
                    percussion: false,
                    bends: Vec::new(),
                    notes: drums,
                },
                SongTrack {
                    role: SongRole::Bass,
                    name: "bass".into(),
                    program: 0,
                    guide: false,
                    percussion: false,
                    bends: Vec::new(),
                    notes: bass,
                },
                SongTrack {
                    role: SongRole::Keys,
                    name: "keys".into(),
                    program: 0,
                    guide: false,
                    percussion: false,
                    bends: Vec::new(),
                    notes: keys,
                },
                SongTrack {
                    role: SongRole::Synth,
                    name: "guitar".into(),
                    // 30, overdriven guitar: the loudest, busiest voice in a
                    // General MIDI set, which is the one to measure.
                    program: 29,
                    guide: true,
                    percussion: false,
                    bends: Vec::new(),
                    notes: guitar,
                },
            ],
        },
    )
}

fn main() -> ExitCode {
    let args = match parse_args() {
        Ok(a) => a,
        Err(e) => {
            if e != "help" {
                eprintln!("error: {e}\n");
            }
            eprintln!("{USAGE}");
            return if e == "help" {
                ExitCode::SUCCESS
            } else {
                ExitCode::from(2)
            };
        }
    };

    if args.gguf.is_some() && args.no_llm {
        eprintln!("error: --gguf and --no-llm are mutually exclusive");
        return ExitCode::from(2);
    }
    if args.gguf.is_none() && !args.no_llm {
        eprintln!("error: pass either --gguf <path> or --no-llm");
        return ExitCode::from(2);
    }

    let tick_interval_s = 60.0 / args.bpm as f64 / args.subdivision as f64;
    let total_s = args.seconds + args.warmup_ms.div_ceil(1000);

    // ---- LLM first, so the model is warm before the window opens ----
    let stop = Arc::new(AtomicBool::new(false));
    // 0 until the measured window opens, then its start (`probe::now_ns`).
    let window_open_ns = Arc::new(AtomicU64::new(0));
    let mut llm: Option<LlmRun> = None;
    if let Some(ref path) = args.gguf {
        let mode = if args.llm_load {
            LlmMode::Load
        } else if args.llm_cancel {
            LlmMode::Cancel
        } else {
            LlmMode::Generate
        };
        // `--llm-load` starts loading when the measured window opens (main
        // stamps `window_open_ns` there), and the report counts only the
        // loads that began and finished inside the window.
        let checks = args.advice_check.as_ref().map(|p| CheckPlan {
            path: p.clone(),
            every_ms: args.check_every_ms,
            with_chat: args.check_with_chat,
        });
        match start_llm(path, stop.clone(), mode, args.router, window_open_ns.clone(), checks) {
            Ok(run) => llm = Some(run),
            Err(e) => {
                eprintln!("error: {e}");
                return ExitCode::from(2);
            }
        }
    }

    // ---- The post-Take pass, looped ----
    let late = args.late_pass.then(|| start_late_pass(stop.clone()));

    // ---- The free-play worker, as a jam with "Hear what I play" runs it ----
    let harmony = args.harmony.then(|| start_harmony(stop.clone()));

    // ---- Engine ----
    let capacity = (total_s as usize + 2) * MAX_CALLBACKS_PER_SEC;
    let cb_probe = Arc::new(CallbackProbe::new(capacity));
    let beat_log = create_beat_log();
    let state = create_shared_state();
    {
        let mut s = state.lock().unwrap();
        s.bpm = args.bpm;
        s.subdivision = args.subdivision;
        s.volume = args.volume;
        s.is_playing = true;
        // A 4/4 bar keeps the accent pattern (and therefore the voice mix)
        // representative; nothing here changes tick spacing.
        s.beat_groups = vec![4];
    }

    // Cloned for `--hear-take`, which reads the first beat after each Start.
    let mut engine = MetronomeEngine::new_with_probe(beat_log.clone(), cb_probe.clone());
    if args.jam {
        let cfg = busiest_jam();
        match compile_jam(&cfg) {
            Ok(table) => {
                eprintln!(
                    concat!(
                        "[probe] jam loaded: {} kit, {} ticks a bar, {} bars a chorus, ",
                        "fill on, crash on the one, bass on every tick; ",
                        "loudest sample {:.3} -> {:.3} after normalisation"
                    ),
                    cfg.kit,
                    table.ticks_per_bar(),
                    table.form_bars(),
                    table.peak_before,
                    table.peak_after,
                );
                engine.set_jam_table(Some(Arc::new(table)));
            }
            Err(e) => {
                eprintln!("error: the probe's own jam did not compile: {e}");
                return ExitCode::from(2);
            }
        }
    }
    // THREE TRIES AT THE DEVICE, not one.
    //
    // `start_headless` waits `AUDIO_SETUP_TIMEOUT` — two seconds — for the
    // audio thread to say whether it got a stream, and on a box where five
    // other agents are running `cargo build` that is not always enough to
    // enumerate the devices and decode the sound bank at the device's rate.
    // The engine is left startable by a failed setup (that is what
    // `AudioThreadExit` is for, and `a_failed_audio_setup_leaves_the_engine_
    // startable_again` is the test), so asking again is the honest fix for a
    // shared machine. A run that gets a stream on the second try is not a
    // worse measurement — the window has not opened yet.
    let mut started = Err("not attempted".to_string());
    for attempt in 1..=3 {
        started = engine.start_headless(state.clone());
        match started {
            Ok(()) => break,
            Err(ref e) => eprintln!("[probe] audio setup attempt {attempt}/3 failed: {e}"),
        }
    }
    if let Err(e) = started {
        eprintln!("error: audio engine did not start: {e}");
        return ExitCode::from(2);
    }
    // AND WAIT FOR THE STREAM ITSELF. A first attempt that timed out left its
    // audio thread running — still opening the device, `alive` already up —
    // so the second `start_headless` answers `Ok` at once ("a thread that is
    // already running is Ok") before any stream exists. Everything below
    // reads the output rate: the song and the kits are built at it and a
    // take refuses to start without it. Read too early it was nought, and
    // `--song-take` exited 2 ("the output device never reported a rate").
    // The rate is published when the stream is up, so that is what this
    // waits for; the bound only catches a device that never opens.
    {
        let give_up = std::time::Instant::now() + Duration::from_secs(30);
        while engine.output_sample_rate().is_none() {
            if std::time::Instant::now() > give_up {
                eprintln!("error: the audio thread started but no output stream ever opened");
                return ExitCode::from(2);
            }
            std::thread::sleep(Duration::from_millis(10));
        }
    }

    // `--capture`: a recording session (card #109) underneath: a 30 s Take
    // written to disk every 1.5 s and the sync chirp through the speech slot
    // every few seconds, the callback stamping each one's start.
    let capture = args.capture.then(|| start_capture(stop.clone(), engine.speech_slots(), engine.output_latency_handle()));

    // `--jam-kit`: the musician's own drums, decoded HERE rather than
    // above, because a folder is resampled to the output rate and the
    // output rate is not a thing anyone knows until the device has opened.
    // Installing it now also makes this a live handoff into a running
    // stream, which is more of a test than a table set before the first
    // buffer, not less. It lands inside the warm-up window the measurement
    // already excludes.
    let custom_kit: Option<Arc<KitBank>> = match args.jam_kit {
        Some(ref dir) => {
            let rate = engine.output_sample_rate().unwrap_or(48_000);
            let bank = match load_kit(std::path::Path::new(dir), rate) {
                Ok(b) => Arc::new(b),
                Err(e) => {
                    eprintln!("error: --jam-kit {dir}: {e}");
                    return ExitCode::from(2);
                }
            };
            eprintln!(
                "[probe] kit from {dir}: {} at {} Hz, {:.1} MB decoded",
                bank.found
                    .iter()
                    .map(|v| format!("{} {}x{}", v.voice, v.layers, v.rr))
                    .collect::<Vec<_>>()
                    .join(", "),
                bank.rate,
                bank.bytes as f64 / (1024.0 * 1024.0),
            );
            Some(bank)
        }
        None => None,
    };

    // `--song`: built HERE rather than before the stream, because a song's
    // tables are sample positions at the OUTPUT rate and the output rate is
    // not a thing anybody knows until the device has opened. Installing it
    // now also makes this a live handoff into a running stream, which is more
    // of a test than a table set before the first buffer, not less; it lands
    // inside the warm-up window the measurement already excludes.
    // The renderer thread and the ring it fills, held for the life of the
    // run: dropping the player stops and joins the thread, which is a thing
    // the end of `main` may do and the callback may not.
    let mut song_synth: Option<(SynthPlayer, Arc<SynthRing>)> = None;
    if args.song {
        let rate = engine.output_sample_rate().unwrap_or(48_000);
        let (transport, backing) = probe_song(args.song_loop);
        let sounds = SongSounds {
            // The reference decode, as `--jam` uses: it is built at
            // `JAM_REFERENCE_SR` rather than at the device's rate, so on a
            // 44.1 kHz box the probe's drums are a fraction of a semitone
            // sharp. That is a pitch the gate does not measure — the mixer
            // reads the same number of samples either way — and it saves the
            // run a second decode of the whole kit.
            bank: match reference_bank("brushes") {
                Ok(b) => b,
                Err(e) => {
                    eprintln!("error: the probe's song kit did not decode: {e}");
                    return ExitCode::from(2);
                }
            },
            perc: reference_perc(),
            // The synthesised recipes, as a checkout without the voice
            // folders plays. `--jam-voice` is the flag that covers recorded
            // banks, and it covers the same `SoundId::Voice` path.
            voices: JamVoices::default(),
        };
        let table = match compile_song(
            &transport,
            Some(&backing),
            sounds,
            rate,
            args.subdivision as u32,
        ) {
            Ok(t) => t,
            Err(e) => {
                eprintln!("error: the probe's own song did not compile: {e}");
                return ExitCode::from(2);
            }
        };
        eprintln!(
            "[probe] song loaded: {} bars of the range, one pass is {:.2} s at {} Hz, \
             {} clicks and {} band notes a pass, {} dropped, band held at {:.2}, \
             {}",
            table.bars().len(),
            table.pass_samples() as f64 / rate as f64,
            rate,
            table.ticks().len(),
            table.band().len(),
            table.dropped_notes,
            table.band_trim,
            if table.loops() {
                "looping"
            } else {
                "one pass then the transport stops"
            },
        );
        // ---- THE SYNTHESISER, AND THE THREAD FEEDING IT ----
        //
        // W28. This is the one thing on the callback that another thread
        // fills, so the gate has to cover it: without a renderer running, the
        // ring is empty and `ready()` returns 0 on every buffer, which is the
        // one path that costs nothing and proves nothing. The player is held
        // for the life of the run and dropped at the end, where joining a
        // thread is allowed.
        let table = Arc::new(table);
        song_synth = match (table.synth(), table.synth_score.clone()) {
            (Some(ring), Some(score)) => match load_font(None) {
                Ok(font) => {
                    // The callback has not run a buffer for this table yet,
                    // so the renderer may begin as soon as it is started.
                    match SynthPlayer::start(Arc::clone(ring), score, font, rate) {
                        Ok(player) => {
                            eprintln!(
                                "[probe] the song's guitar is on the synthesiser: \
                                 {} note-ons a pass, {} ms of lead into a {} frame ring",
                                table.synth_notes,
                                yames_lib::synth::SYNTH_LEAD_MS,
                                ring.capacity(),
                            );
                            Some((player, Arc::clone(ring)))
                        }
                        Err(e) => {
                            eprintln!("error: the probe's renderer would not start: {e}");
                            return ExitCode::from(2);
                        }
                    }
                }
                Err(e) => {
                    eprintln!("error: the probe's sound set did not load: {e}");
                    return ExitCode::from(2);
                }
            },
            _ => None,
        };
        engine.set_song_table(Some(table));
    }

    // WHICH PERCUSSION SET the band is playing, said out loud. The ten
    // rows in `busiest_jam` are silent on a checkout with no `sounds/perc`
    // in it, and a gate that measured a band with no percussionist without
    // saying so would be a gate reporting the wrong band.
    match perc_ids().first() {
        Some(id) => eprintln!("[probe] percussion set: {id}, under every kit"),
        None => eprintln!(
            "[probe] no percussion set is shipped: the ten percussion rows are SILENT"
        ),
    }

    // `--jam-voice`: recorded bass and keys, built HERE for the reason the
    // kit is decoded here — a bank's notes are built at the OUTPUT rate, and
    // the output rate is not a thing anyone knows until the device has
    // opened. One folder, asked for two ranges.
    let voices: JamVoices = match args.jam_voice {
        Some(ref dir) => {
            let rate = engine.output_sample_rate().unwrap_or(48_000);
            let path = std::path::Path::new(dir);
            let build = |low: u8, high: u8| -> Result<Arc<MelodicBank>, String> {
                load_voice_bank(path, rate, low, high).map(Arc::new)
            };
            let (bass, keys) = match (
                build(PROBE_BASS_RANGE.0, PROBE_BASS_RANGE.1),
                build(PROBE_KEYS_RANGE.0, PROBE_KEYS_RANGE.1),
            ) {
                (Ok(b), Ok(k)) => (b, k),
                (Err(e), _) | (_, Err(e)) => {
                    eprintln!("error: --jam-voice {dir}: {e}");
                    return ExitCode::from(2);
                }
            };
            for (what, bank) in [("bass", &bass), ("keys", &keys)] {
                eprintln!(
                    "[probe] {what} from {dir}: {} notes x {} layers x {} rr at {} Hz, \
                     {:.1} MB, {} ms release, furthest note {} semitones from its sample",
                    bank.notes(),
                    bank.layers(),
                    bank.rr(),
                    bank.rate,
                    bank.bytes as f64 / (1024.0 * 1024.0),
                    bank.release_frames * 1000 / bank.rate.max(1),
                    bank.worst_stretch,
                );
            }
            JamVoices {
                bass: Some(bass),
                keys: Some(keys),
            }
        }
        None => JamVoices::default(),
    };

    // Either flag means the table the stream opened with is the wrong one,
    // so it is recompiled and handed over live — which is more of a test
    // than a table set before the first buffer, not less. It lands inside
    // the warm-up window the measurement already excludes.
    if args.jam_kit.is_some() || args.jam_voice.is_some() {
        let bank = match custom_kit.clone() {
            Some(b) => b,
            None => match reference_bank(&busiest_jam().kit) {
                Ok(b) => b,
                Err(e) => {
                    eprintln!("error: the probe's kit did not decode: {e}");
                    return ExitCode::from(2);
                }
            },
        };
        match compile_jam_with_voices(&busiest_jam(), bank, voices.clone()) {
            Ok(table) => {
                eprintln!(
                    "[probe] jam recompiled on the folders it was given; loudest \
                     sample {:.3} -> {:.3} after normalisation",
                    table.peak_before, table.peak_after,
                );
                engine.set_jam_table(Some(Arc::new(table)));
            }
            Err(e) => {
                eprintln!("error: the probe's jam did not compile on those folders: {e}");
                return ExitCode::from(2);
            }
        }
    }

    eprintln!(
        "[probe] {} BPM / subdivision {} ({:.1} ticks/s, {:.2} ms apart), volume {:.2}, \
         warmup {} ms, window {} s",
        args.bpm,
        args.subdivision,
        1.0 / tick_interval_s,
        tick_interval_s * 1000.0,
        args.volume,
        args.warmup_ms,
        args.seconds,
    );

    // `--jam-swap`: another thread keeps replacing the table with one that
    // differs only in its bass, the way the UI does at every bar line where
    // the changes move. Each swap is deferred to the bar line by the engine
    // and the replaced table is retired back to this thread, so this run is
    // the one that measures the handoff, not just the mixing.
    let swapper = if args.jam_swap {
        let handoff = engine.jam_handoff();
        let stop_swaps = Arc::new(std::sync::atomic::AtomicBool::new(false));
        let flag = stop_swaps.clone();
        // Both tables carry the same kit, so a swap is the bar-ahead bass
        // handshake and not a kit change — and the `Arc<KitBank>` inside
        // them is the SAME one, which is what the cache achieves in the app
        // and what makes a swap a refcount bump rather than a decode.
        let bank = match custom_kit.clone() {
            Some(b) => b,
            None => reference_bank(&busiest_jam().kit).expect("the probe's kit decodes"),
        };
        let table_a = Arc::new(
            compile_jam_with_voices(&busiest_jam(), bank.clone(), voices.clone())
                .expect("compiled above"),
        );
        let mut cfg_b = busiest_jam();
        if let Some(ref mut b) = cfg_b.bass {
            b.gain = 0.9;
        }
        let table_b = Arc::new(
            compile_jam_with_voices(&cfg_b, bank, voices.clone())
                .expect("the probe's swap table did not compile"),
        );
        let swaps = Arc::new(std::sync::atomic::AtomicU64::new(0));
        let count = swaps.clone();
        let handle = std::thread::spawn(move || {
            let mut flip = false;
            while !flag.load(Ordering::Relaxed) {
                std::thread::sleep(Duration::from_millis(350));
                handoff.set(Some(if flip { table_a.clone() } else { table_b.clone() }));
                flip = !flip;
                count.fetch_add(1, Ordering::Relaxed);
            }
        });
        Some((handle, stop_swaps, swaps))
    } else {
        None
    };

    // `--jam-move`: the form itself moves while the stream runs. A loop over
    // the last three bars of the four-bar form, and a jump every two
    // seconds — two bars at 240 BPM — alternating between the first bar of
    // the loop and the fill, which is the bar where every lane plays every
    // tick. The bar line then runs the whole of the jump / loop / wrap rule
    // on the audio thread instead of a single add, and the jump is a
    // generation change the callback has to notice and consume.
    //
    // A jump command carries the loop with it: the contract's position is
    // both halves at once, so a command that named only the jump would be
    // asking for the loop to be taken away.
    const PROBE_LOOP: (u32, u32) = (1, 3);
    let mover = if args.jam_move {
        let handoff = engine.jam_handoff();
        handoff.set_position(JamPosition {
            jump: None,
            loop_bars: Some(PROBE_LOOP),
        });
        let stop_moves = Arc::new(AtomicBool::new(false));
        let flag = stop_moves.clone();
        let moves = Arc::new(AtomicU64::new(0));
        let count = moves.clone();
        let handle = std::thread::spawn(move || {
            let mut to_fill = true;
            while !flag.load(Ordering::Relaxed) {
                std::thread::sleep(Duration::from_secs(2));
                handoff.set_position(JamPosition {
                    jump: Some(if to_fill { PROBE_LOOP.1 } else { PROBE_LOOP.0 }),
                    loop_bars: Some(PROBE_LOOP),
                });
                to_fill = !to_fill;
                count.fetch_add(1, Ordering::Relaxed);
            }
        });
        Some((handle, stop_moves, moves))
    } else {
        None
    };

    // ---- A HAND ON A FADER, AND A SEEK, WHILE THE SONG PLAYS ----
    //
    // The brief's own conditions for the W28 gate. They are two different
    // things and both had to be in the run:
    //
    // * **A fader** is a gain the renderer picks up on its next block and
    //   turns into a channel volume. It changes nothing on the callback and
    //   invalidates nothing, so what it tests is that a write racing the
    //   renderer's read costs the audio thread nothing at all.
    // * **A seek** bumps the ring's epoch. The callback then throws the whole
    //   queue away in constant time and mixes no synth until the renderer has
    //   begun again — which is the one path where the callback does something
    //   about the synthesiser beyond adding two numbers, and the one the
    //   dropout count has to stay at zero across.
    //
    // * **And the guitars come back after every seek.** A seek that left the
    //   ring wedged (pre-merge review, W38 item 1) cost the callback nothing
    //   at all — it simply mixed no synth for the rest of the run — so none
    //   of the timing numbers could see it. After each seek this thread
    //   watches the ring's own counters: when the callback takes the seek
    //   (it drains for the new epoch), and when it next mixes a synth frame.
    //   The gap is measured on the ring's PLAYHEAD, in frames of audio, not
    //   on a wall clock, so a busy machine cannot fail it by being slow to
    //   schedule this thread. The probe's guitar plays on every beat and rings
    //   for a beat and a half, so there is a note everywhere a seek can land.
    let seek_rate = engine.output_sample_rate().unwrap_or(48_000) as u64;
    let seek_silence_limit = seek_rate / 10; // 100 ms of audio
    let seek_watch = Arc::new(SeekWatch::default());
    let song_hand = song_synth.as_ref().map(|(_, ring)| {
        let ring = Arc::clone(ring);
        let watch = Arc::clone(&seek_watch);
        // The transport's own seek, which is the whole of the path the
        // owner's click on the tab takes: `SongHandoff::seek` posts a sample,
        // the callback takes it with a swap, moves three cursors, cuts every
        // voice the sampled band has ringing and bumps the synthesiser's
        // ring. Driven from a thread here for the reason `--jam-move` is:
        // there is no command surface in a headless run.
        let handoff = engine.song_handoff();
        let seam = engine
            .song_handoff()
            .table()
            .map(|t| t.pass_samples())
            .unwrap_or(0);
        let stop = Arc::new(AtomicBool::new(false));
        let flag = stop.clone();
        let moves = Arc::new(AtomicU64::new(0));
        let count = moves.clone();
        let handle = std::thread::spawn(move || {
            let mut n = 0u64;
            while !flag.load(Ordering::Relaxed) {
                std::thread::sleep(Duration::from_millis(250));
                // The guitar's own fader, swept rather than stepped: a drag
                // is what a musician actually does to one.
                let gain = 0.2 + 0.8 * ((n % 8) as f32 / 8.0);
                ring.set_gain(3, gain);
                // And every three seconds, the cursor is dropped somewhere
                // else in the piece — forwards and backwards by turns, so a
                // seek that only ever went one way could not pass this.
                if n % 12 == 11 && seam > 0 {
                    let quarter = seam / 4;
                    let drained_before = ring.watch().drained;
                    handoff.seek(quarter * ((n / 12) % 4 + 1).min(3));
                    watch.after_seek(&ring, drained_before, seek_silence_limit, &flag);
                    // And a second click the moment the guitars are back —
                    // a player clicking along the tab, which is when the
                    // review expected the wedge to be likeliest.
                    //
                    // This DETECTS a wedge; it does not reliably CAUSE one.
                    // The race needs the seek to land while the renderer is
                    // inside one 256-frame chunk, a few per cent of each
                    // buffer here, and 60 seeks on the old ring (2026-09-29)
                    // never hit it. `synth::tests` drives that interleaving
                    // by hand, which is the proof; this is the net.
                    let drained_before = ring.watch().drained;
                    handoff.seek(quarter * ((n / 12 + 2) % 4));
                    watch.after_seek(&ring, drained_before, seek_silence_limit, &flag);
                }
                n += 1;
                count.fetch_add(1, Ordering::Relaxed);
            }
        });
        (handle, stop, moves)
    });

    // `--jam-take`: record a take for the whole run.
    //
    // This is the one place the audio callback does work on behalf of the
    // filesystem, so it is the one the gate has to cover: every buffer is
    // copied into a lock-free ring, and a writer thread drains it, resamples
    // a synthetic 44.1 kHz "mic" against the output rate, mixes the two and
    // writes 16-bit PCM to disk for the length of the measurement. The mic
    // is synthetic because the probe runs headless with no input stream;
    // what matters for the gate is that the writer is doing a take's real
    // work — the resampler, the mix and the disk — while the stream runs.
    let taker = if args.take {
        let handoff = engine.take_handoff();
        let out_sr = match engine.output_sample_rate() {
            Some(sr) => sr,
            None => {
                eprintln!("error: the output device never reported a rate, so --jam-take \
                           has nothing to record");
                return ExitCode::from(2);
            }
        };
        let dir = std::env::temp_dir().join(format!("yames-probe-takes-{}", std::process::id()));
        let mic = Arc::new(TakeRing::new(44_100 * 4));
        // W30 — a take made of everything this computer plays. A REAL capture
        // on a real endpoint, because the thing under test is what a second
        // device's callback and a busier writer thread do to the first
        // device's callback, and a synthetic ring would measure neither.
        let loopback = if args.loopback {
            match yames_lib::probe::open_loopback(None) {
                Ok(capture) => {
                    let f = capture.format().clone();
                    eprintln!(
                        "[probe] recording everything {} plays — {} Hz, {} channel(s)",
                        f.device, f.sample_rate, f.channels
                    );
                    Some(yames_lib::probe::TakeLoopback {
                        ring: capture.ring(),
                        sample_rate: f.sample_rate,
                        channels: f.channels,
                        device: f.device,
                        capture: Some(capture),
                    })
                }
                Err(e) => {
                    eprintln!("error: could not listen to this computer: {e}");
                    return ExitCode::from(2);
                }
            }
        } else {
            None
        };
        let loopback_mic = if args.loopback { None } else { Some((mic.clone(), 44_100)) };
        let mut session = TakeSession::default();
        if let Err(e) = session.start(TakeStart {
            app_data: &dir,
            jam_id: "probe",
            handoff: &handoff,
            loopback,
            mic: loopback_mic,
            out_sr,
            // The probe measures the writer, not the alignment: a synthetic
            // mic has no round trip to correct and there is no device change
            // to watch for in a headless run.
            round_trip_us: 0,
            out_sr_watch: Some(engine.output_sample_rate_handle()),
            owns_input: false,
            // The probe measures the callback and the writer, not the
            // review. The stamp is still written — that is the thing under
            // test — and nothing reads it back.
            position: None,
        }) {
            eprintln!("error: could not start the probe's take: {e}");
            return ExitCode::from(2);
        }
        eprintln!("[probe] recording a take into {}", dir.display());

        // The synthetic mic: 44.1 kHz of a quiet tone, pushed in
        // callback-sized chunks, so the writer's resampler and its mix both
        // run for real rather than short-circuiting on matching rates.
        let stop_mic = Arc::new(AtomicBool::new(false));
        let flag = stop_mic.clone();
        let mic_thread = std::thread::spawn(move || {
            let mut phase = 0.0f32;
            let step = std::f32::consts::TAU * 440.0 / 44_100.0;
            while !flag.load(Ordering::Relaxed) {
                let chunk: Vec<f32> = (0..441)
                    .map(|_| {
                        phase += step;
                        0.1 * phase.sin()
                    })
                    .collect();
                mic.push(&chunk);
                std::thread::sleep(Duration::from_millis(10));
            }
        });
        Some((session, handoff, stop_mic, mic_thread, dir))
    } else {
        None
    };

    // `--hear-take`: the last heard Take, filled before the run.
    let heard = args.hear_take.then(|| fake_heard_take(engine.output_sample_rate().unwrap_or(48_000)));

    std::thread::sleep(Duration::from_millis(args.warmup_ms));
    let window_start_ns = yames_lib::probe::now_ns();
    window_open_ns.store(window_start_ns.max(1), Ordering::Release);
    let hear_summary = match heard {
        None => {
            std::thread::sleep(Duration::from_secs(args.seconds));
            None
        }
        Some(heard) => {
            // The hear-back loop, here on the main thread because it is the
            // one that owns the engine's start and stop, as a command does.
            let handoff = engine.take_handoff();
            let end = std::time::Instant::now() + Duration::from_secs(args.seconds);
            let left = || end.saturating_duration_since(std::time::Instant::now());
            let mut h = HearSummary { held_bytes: heard.held_bytes(), ..HearSummary::default() };
            let mut k = 0u32;
            loop {
                // The click, for three seconds.
                std::thread::sleep(left().min(Duration::from_secs(3)));
                if left().is_zero() {
                    break;
                }
                // Stop, as `set_playing(false)` does.
                engine.stop();
                state.lock().unwrap().is_playing = false;
                std::thread::sleep(left().min(Duration::from_millis(100)));
                // The span that just ended opened with a Start after a
                // hear-back: its first logged beat must be what any Start's
                // is, beat 0 on the downbeat, no subdivision (c5b1b, review
                // Q8: the real callback, with a hear-back cut from its slot).
                if let Some(&at) = h.starts_ns.last() {
                    // The log was emptied at that Start (below), so a beat of
                    // the span before cannot be taken for its first, however
                    // late the device sounds it (c5b1c: a Bluetooth output's
                    // 100 ms and more put one past `at`).
                    let log = beat_log.lock().unwrap_or_else(|e| e.into_inner());
                    let first = log.iter().find(|b| b.ts_ns >= at);
                    h.first_beats_checked += 1;
                    if !first.is_some_and(|b| b.beat_index == 0 && b.is_downbeat && b.subdivision_index == 0) {
                        h.first_beats_wrong += 1;
                    }
                }
                // Two bars handed in, as `hear_take` does it: the copy first,
                // then the hand-over under the state's lock.
                let from = 1 + (2 * k) % (FAKE_TAKE_BARS - 1);
                let started = match heard.slice(1, from, from + 1) {
                    Ok(slice) => {
                        let s = state.lock().unwrap();
                        if s.is_playing {
                            None
                        } else {
                            heard.start(&handoff, slice).ok()
                        }
                    }
                    Err(_) => None,
                };
                match started {
                    // Played out (and left in the slot finished, as the
                    // screen would leave it), or cut half-way by the Start.
                    Some(back) if k % 2 == 0 => {
                        std::thread::sleep(left().min(Duration::from_millis(back.length_ms + 250)));
                        h.played_out += 1;
                    }
                    Some(back) => {
                        std::thread::sleep(left().min(Duration::from_millis(back.length_ms / 2)));
                        h.cut_by_start += 1;
                    }
                    None => h.refused += 1,
                }
                // A Start, as `set_playing(true)` does it: the hear-back out
                // of the take slot first, under the state's lock, then the
                // transport. Stamped as it is asked for, so the time to the
                // first click buffer after it is measured (review L2).
                // The beat log is emptied first: the stopped span's beats were
                // pushed by the event loop long before (100 ms and more since
                // `engine.stop`), and nothing else in the probe reads it.
                beat_log.lock().unwrap_or_else(|e| e.into_inner()).clear();
                h.starts_ns.push(yames_lib::probe::now_ns());
                {
                    let mut s = state.lock().unwrap();
                    heard.cut(&handoff);
                    s.is_playing = true;
                }
                if let Err(e) = engine.start_headless(state.clone()) {
                    eprintln!("error: the click did not start again after a hear-back: {e}");
                    return ExitCode::from(2);
                }
                k += 1;
                if left().is_zero() {
                    break;
                }
            }
            Some(h)
        }
    };

    // The take stops BEFORE the engine, so the writer's last drain is of a
    // ring the callback is still alive to have filled.
    let take_summary = match taker {
        Some((mut session, handoff, stop_mic, mic_thread, dir)) => {
            stop_mic.store(true, Ordering::Relaxed);
            let _ = mic_thread.join();
            let recorded = session.stop(&handoff);
            let summary = match recorded {
                Ok(Some(t)) => {
                    let bytes = std::fs::metadata(&t.path).map(|m| m.len()).unwrap_or(0);
                    Some(format!("{:.1} s, {} bytes", t.duration_sec, bytes))
                }
                Ok(None) => Some("nothing was recorded".to_string()),
                Err(e) => Some(format!("failed: {e}")),
            };
            let _ = std::fs::remove_dir_all(&dir);
            summary
        }
        None => None,
    };

    // The measured window is every callback from `window_start_ns` until
    // the stream stops here.
    let window_end_ns = yames_lib::probe::now_ns();
    engine.shutdown();
    stop.store(true, Ordering::Relaxed);
    let swaps_done = match swapper {
        Some((handle, stop_swaps, swaps)) => {
            stop_swaps.store(true, Ordering::Relaxed);
            let _ = handle.join();
            swaps.load(Ordering::Relaxed)
        }
        None => 0,
    };
    let moves_done = match mover {
        Some((handle, stop_moves, moves)) => {
            stop_moves.store(true, Ordering::Relaxed);
            let _ = handle.join();
            moves.load(Ordering::Relaxed)
        }
        None => 0,
    };
    let song_moves = match song_hand {
        Some((handle, stop, moves)) => {
            stop.store(true, Ordering::Relaxed);
            let _ = handle.join();
            moves.load(Ordering::Relaxed)
        }
        None => 0,
    };
    // The renderer, stopped and joined HERE — on the way out, on a thread
    // that may block — and not left to a destructor somewhere the stream is
    // still running.
    drop(song_synth);

    let samples = cb_probe.snapshot();
    let sample_rate = cb_probe.sample_rate();
    let overflow = cb_probe.overflow();
    // Read AFTER `shutdown`, which joins the audio thread, so nothing can
    // still be pushing while these are read.
    let dropped_notifications = engine.dropped_notifications();
    let cb_allocs = CB_ALLOCS.load(Ordering::Relaxed);
    let cb_alloc_bytes = CB_ALLOC_BYTES.load(Ordering::Relaxed);
    let cb_frees = CB_FREES.load(Ordering::Relaxed);

    // Joining can take one generation (up to a few seconds); do it after
    // the audio measurement is already captured.
    let late_summary = late.map(|(handle, passes, ms)| {
        let _ = handle.join();
        let n = passes.load(Ordering::Relaxed);
        (n, if n > 0 { ms.load(Ordering::Relaxed) as f64 / n as f64 } else { 0.0 })
    });
    let capture_summary = capture.map(|h| h.join().unwrap_or((0, 0, 0)));
    let harmony_summary = harmony.map(|(feeder, worker)| {
        let alive = worker.is_alive();
        let (writes, turned_away) = feeder.join().unwrap_or((0, 0));
        (worker.stop(), alive, writes, turned_away)
    });
    let llm_summary = llm.take().map(|mut run| {
        if let Some(h) = run.handle.take() {
            let _ = h.join();
        }
        let checks = run.check_handle.take().map(|h| {
            let _ = h.join();
            let log = run.check_log.lock().unwrap_or_else(|e| e.into_inner());
            check_stats(&log, window_start_ns, window_end_ns)
        });
        let spans = run.load_spans.lock().unwrap_or_else(|e| e.into_inner()).clone();
        (
            run.backend,
            run.load_secs,
            run.generations.load(Ordering::Relaxed),
            run.failures.load(Ordering::Relaxed),
            loads_in_window(&spans, window_start_ns, window_end_ns),
            run.cancels.load(Ordering::Relaxed),
            checks,
        )
    });

    if sample_rate == 0 {
        eprintln!("error: the audio stream never started (no output device?)");
        return ExitCode::from(2);
    }

    // Which scheduling the callback thread measured here actually had
    // (Windows: MMCSS "Pro Audio", the TIME_CRITICAL fallback, or neither).
    // Informational, not a gate; always 0/0/0 off Windows.
    let (prio_mmcss, prio_fallback, prio_failed) = yames_lib::probe::callback_priority_counts();
    eprintln!(
        "[probe] callback thread priority: mmcss={prio_mmcss} fallback={prio_fallback} \
         failed={prio_failed}"
    );

    if let Some(ref path) = args.dump_csv {
        // Raw capture, so a run can be re-analysed without re-running it
        // (and so a surprising percentile can be traced to real samples
        // rather than argued about).
        let mut out = String::with_capacity(samples.len() * 40);
        out.push_str("entry_ns,frames,sample_pos,ticks,in_window\n");
        for s in &samples {
            out.push_str(&format!(
                "{},{},{},{},{}\n",
                s.entry_ns,
                s.frames,
                s.sample_pos,
                s.ticks,
                u8::from(s.entry_ns >= window_start_ns)
            ));
        }
        match std::fs::write(path, out) {
            Ok(()) => eprintln!("[probe] wrote {} callbacks to {path}", samples.len()),
            Err(e) => eprintln!("[probe] could not write {path}: {e}"),
        }
    }

    let report = match analyse(
        &samples,
        sample_rate,
        overflow,
        window_start_ns,
        tick_interval_s,
        args.hear_take,
    ) {
        Ok(r) => r,
        Err(e) => {
            eprintln!("error: {e}");
            return ExitCode::from(2);
        }
    };

    // ---- Output ----
    let mut mode = match &llm_summary {
        None => "baseline (--no-llm)".to_string(),
        Some((backend, ..)) => format!(
            "LLM backend={backend} YAMES_LLM_GPU_LAYERS={}{}",
            std::env::var("YAMES_LLM_GPU_LAYERS").unwrap_or_else(|_| "(unset)".into()),
            if args.llm_load {
                " + --llm-load"
            } else if args.llm_cancel {
                " + --llm-cancel"
            } else {
                ""
            }
        ) + if args.router { " + --router" } else { "" },
    };
    if args.advice_check.is_some() {
        if args.check_every_ms == 0 {
            mode.push_str(" + --advice-check (back to back)");
        } else {
            mode.push_str(&format!(" + --advice-check (every {} ms)", args.check_every_ms));
        }
        mode.push_str(if args.check_with_chat { " + Chat generations" } else { ", no Chat" });
    }
    // A pasted report has to say whether the band was playing. Two runs
    // whose only difference is `--jam` were otherwise indistinguishable on
    // the page, which is exactly the pair anyone compares.
    // The level is on the line because a quiet run and a loud one are
    // otherwise indistinguishable on the page, and somebody reading a
    // pasted report deserves to know the band was turned down.
    mode.push_str(&format!(" @ volume {:.2}", args.volume));
    if args.jam {
        mode.push_str(" + --jam");
    }
    if args.jam_swap {
        mode.push_str(&format!("-swap ({swaps_done} table swaps while playing)"));
    }
    if args.jam_move {
        mode.push_str(&format!(
            " + --jam-move (bars {}-{} looped, {moves_done} jumps while playing)",
            PROBE_LOOP.0 + 1,
            PROBE_LOOP.1 + 1
        ));
    }
    if song_moves > 0 {
        mode.push_str(&format!(
            " + a fader moved {song_moves} times and two quick seeks every three seconds"
        ));
    }
    if args.song {
        mode.push_str(if args.song_loop {
            " + --song-loop (bars 4-7, a 7/8 and a tempo step, looping)"
        } else {
            " + --song (twelve bars, a 7/8 and a tempo step)"
        });
    }
    if let Some(ref t) = take_summary {
        mode.push_str(&format!(
            " + --{}-take ({t})",
            if args.song { "song" } else { "jam" }
        ));
    }
    // Last, because `--jam-swap` is spelled by appending "-swap" to the
    // "--jam" above it and anything in between turns it into nonsense.
    if let Some(ref dir) = args.jam_voice {
        mode.push_str(&format!(" + --jam-voice ({dir})"));
    }
    if let Some(ref dir) = args.jam_kit {
        mode.push_str(&format!(" + --jam-kit ({dir})"));
    }
    if args.late_pass {
        mode.push_str(" + --late-pass");
    }
    if args.harmony {
        mode.push_str(" + --harmony");
    }
    if args.capture {
        mode.push_str(" + --capture");
    }
    if args.hear_take {
        mode.push_str(" + --hear-take");
    }

    println!("\n=== click-jitter-probe ===");
    println!("mode              {mode}");
    if let Some(h) = &hear_summary {
        println!(
            "hear-backs        {} played out, {} cut by a Start, {} refused; {} click spans; the held Take {} bytes",
            h.played_out,
            h.cut_by_start,
            h.refused,
            h.played_out + h.cut_by_start + 1,
            h.held_bytes
        );
        match start_to_first_click_ms(&samples, &h.starts_ns) {
            Some(ms) => println!("start to click    {ms:.2} ms at most, over {} Starts (advisory)", h.starts_ns.len()),
            None => println!("start to click    no Start was followed by a click buffer"),
        }
    }
    if let Some((takes, played, asked)) = &capture_summary {
        println!("capture           {takes} Takes written, {played} of {asked} chirps played and stamped");
    }
    if let Some((n, ms)) = &late_summary {
        println!("late passes       {n} over a 30 s Take, {ms:.0} ms each (verifier {})", if yames_lib::detect::model::enabled() { "on" } else { "off: no model in this build" });
    }
    if let Some((summary, alive, writes, turned_away)) = &harmony_summary {
        match summary {
            Some(s) => println!(
                "harmony worker    read {:.1} s of input, {} beats, key {:?}, {} ({} of {} input buffers turned away by its lock)",
                s.reading.heard_s,
                s.beats,
                s.reading.key_state,
                if *alive { "still listening at the end" } else { "ENDED BY ITSELF (no model in this build, or it fell behind)" },
                turned_away,
                writes
            ),
            None => println!("harmony worker    said nothing"),
        }
    }
    if let Some((.., Some(c))) = &llm_summary {
        println!(
            "advice checks     {} started inside the window: {} yes, {} no, {} timed out, {} other",
            c.sent, c.yes, c.no, c.timed_out, c.other
        );
        println!(
            "check ms          median {:.1}, p90 {:.1}, max {:.1} (wall time of the ask call, queue included)",
            c.p50_ms, c.p90_ms, c.max_ms
        );
    }
    if let Some((_, load_secs, gens, fails, loads, cancels, _)) = &llm_summary {
        if args.llm_load {
            println!(
                "model loads       {} started inside the window, {} began and finished inside it \
                 ({:.2} s each on average)",
                loads.started_inside,
                loads.finished_inside,
                loads.mean_secs()
            );
        } else {
            println!("model load        {load_secs:.1} s");
        }
        if args.llm_cancel {
            println!("ask turns         {cancels} cancelled, {gens} finished first, {fails} failed");
        } else {
            println!("generations       {gens} completed, {fails} failed (whole run, not only the window)");
        }
    }
    println!(
        "stream            {} Hz, {} frames/callback ({:.2} ms)",
        report.sample_rate, report.median_frames, report.buffer_ms
    );
    println!(
        "window            {:.2} s wall / {:.2} s audio, {} callbacks ({} start-up excluded)",
        report.wall_s, report.audio_s, report.callbacks, report.excluded
    );
    if report.overflow > 0 {
        println!("arena overflow    {} callbacks DROPPED", report.overflow);
    }
    println!(
        "ticks             {} rendered, {:.1} expected",
        report.ticks_rendered, report.ticks_expected
    );
    if args.song {
        // The expected figure above is `window / (60 / bpm / subdivision)`,
        // and a song does not tick at `--bpm`: it ticks where its own map
        // says, through a meter change and a tempo step. Say so rather than
        // let somebody read a mismatch as a fault.
        println!(
            "                  (--song: the ticks come from the song's map, not from \
             --bpm {}, so 'expected' does not apply)",
            args.bpm
        );
    }
    println!("--- callback-to-callback jitter (|Δwall − buffer period|) ---");
    println!("p50               {:.4} ms", report.jitter_p50);
    println!("p95               {:.4} ms", report.jitter_p95);
    println!("p99               {:.4} ms", report.jitter_p99);
    println!("max               {:.4} ms", report.jitter_max);
    println!("max gap           {:.4} ms", report.max_gap_ms);
    println!("dropouts (>2×buf) {}", report.dropouts);
    println!("missed beats      {}", report.missed_beats);
    println!("--- inside the callback (this binary's global allocator) ---");
    println!("allocations       {cb_allocs} ({cb_alloc_bytes} bytes)");
    println!("frees             {cb_frees}");
    println!("dropped beats     {dropped_notifications} (beat queue full)");
    let seeks_checked = seek_watch.checked.load(Ordering::Relaxed);
    let silent_seeks = seek_watch.silent.load(Ordering::Relaxed);
    if song_moves > 0 {
        println!("--- the synthesiser after a seek (frames of audio, not wall time) ---");
        println!(
            "seeks watched     {seeks_checked}, longest wait for synth {:.1} ms of audio",
            seek_watch.worst_frames.load(Ordering::Relaxed) as f64 * 1000.0 / seek_rate as f64
        );
        println!("silent seeks      {silent_seeks} (over {} ms with no synth)", seek_silence_limit * 1000 / seek_rate);
    }

    let jitter_ok = report.jitter_p99 < args.p99_ms;
    let beats_ok = report.missed_beats == 0;
    let arena_ok = report.overflow == 0;
    let alloc_ok = cb_allocs == 0 && cb_frees == 0;
    let queue_ok = dropped_notifications == 0;
    // Hard, like the three above: a seek that silences the guitars is a
    // fault the timing numbers are blind to.
    let seek_ok = silent_seeks == 0;
    // `--hear-take` (c5b1b, review Q8): every Start after a hear-back opens
    // as any Start does. Hard for the click; printed only under a song, whose
    // first logged beat this probe has not been taught to read.
    let start_wrong = hear_summary
        .as_ref()
        .map_or(0, |h| h.first_beats_wrong as usize + starts_not_from_zero(&samples, &h.starts_ns));
    let start_ok = start_wrong == 0 || args.song;
    println!("--- gate (ROADMAP §4) ---");
    println!(
        "p99 < {:.2} ms      {}",
        args.p99_ms,
        if jitter_ok { "PASS" } else { "FAIL" }
    );
    println!(
        "missed beats = 0  {}",
        if beats_ok { "PASS" } else { "FAIL" }
    );
    println!(
        "callback heap = 0 {}",
        if alloc_ok { "PASS" } else { "FAIL" }
    );
    // Not folded into the line above: a dropped beat is a SCORING fault, not
    // a timing one. The click was heard; the analyzer was not told about it,
    // and the player is marked down for a beat they played.
    println!(
        "dropped beats = 0 {}",
        if queue_ok { "PASS" } else { "FAIL" }
    );
    if song_moves > 0 {
        println!(
            "silent seeks = 0  {}",
            if seek_ok { "PASS" } else { "FAIL" }
        );
    }
    if let Some(h) = &hear_summary {
        println!(
            "starts as fresh   {}  ({} wrong of {} first beats and {} Starts{})",
            if start_wrong == 0 { "PASS" } else if args.song { "ADVISORY" } else { "FAIL" },
            start_wrong,
            h.first_beats_checked,
            h.starts_ns.len(),
            if args.song { "; a song's run, not gated" } else { "" }
        );
    }
    if !arena_ok {
        println!("arena overflow    FAIL (statistics are truncated)");
    }

    if args.json {
        println!(
            "JSON {{\"mode\":\"{}\",\"sample_rate\":{},\"frames\":{},\"callbacks\":{},\
\"p50_ms\":{:.5},\"p95_ms\":{:.5},\"p99_ms\":{:.5},\"max_ms\":{:.5},\
\"max_gap_ms\":{:.5},\"dropouts\":{},\"missed_beats\":{},\
\"callback_allocs\":{},\"callback_alloc_bytes\":{},\"callback_frees\":{},\
\"dropped_notifications\":{},\"silent_seeks\":{},\"pass\":{}}}",
            mode,
            report.sample_rate,
            report.median_frames,
            report.callbacks,
            report.jitter_p50,
            report.jitter_p95,
            report.jitter_p99,
            report.jitter_max,
            report.max_gap_ms,
            report.dropouts,
            report.missed_beats,
            cb_allocs,
            cb_alloc_bytes,
            cb_frees,
            dropped_notifications,
            silent_seeks,
            jitter_ok && beats_ok && arena_ok && alloc_ok && queue_ok && seek_ok && start_ok
        );
    }

    if let Some((.., Some(c))) = &llm_summary {
        if let Some(why) = checks_measured_nothing(c) {
            println!("\nRESULT SETUP ERROR: {why}; this row measured the click with the checks idle");
            return ExitCode::from(2);
        }
    }
    if jitter_ok && beats_ok && arena_ok && alloc_ok && queue_ok && seek_ok && start_ok {
        println!("\nRESULT PASS");
        ExitCode::SUCCESS
    } else {
        println!("\nRESULT FAIL");
        ExitCode::from(1)
    }
}

/// `--harmony`: the app's free-play worker (`Worker::start`: the shared note
/// model, the app's pauses, its own demoted thread) on a ring that a feeder
/// thread fills the way the input callback does: every 5 ms, `try_lock`, write
/// what is due or drop it. The audio is a strummed C, A minor, F, G, two beats
/// each at 120 BPM. Returns the feeder (writes, buffers turned away) and the worker.
fn start_harmony(stop: Arc<AtomicBool>) -> (std::thread::JoinHandle<(u64, u64)>, yames_lib::harmony::worker::Worker) {
    use std::sync::Mutex;
    const RATE: u32 = 48_000;
    let ring = Arc::new(Mutex::new(yames_lib::audio_input::RingBuffer::new(RATE as usize * 4)));
    let worker = yames_lib::harmony::worker::Worker::start(ring.clone(), RATE, None, 0.5, |_| {}).expect("spawn the harmony worker");
    let feeder = std::thread::Builder::new()
        .name("probe-harmony-input".into())
        .spawn(move || {
            const CHORDS: [[f64; 4]; 4] = [[48.0, 52.0, 55.0, 60.0], [45.0, 52.0, 57.0, 60.0], [41.0, 48.0, 53.0, 57.0], [43.0, 50.0, 55.0, 59.0]];
            let (start, mut written, mut writes, mut turned_away) = (std::time::Instant::now(), 0usize, 0u64, 0u64);
            let mut block: Vec<f32> = Vec::with_capacity(RATE as usize);
            while !stop.load(Ordering::Relaxed) {
                std::thread::sleep(std::time::Duration::from_millis(5));
                let due = (start.elapsed().as_secs_f64() * RATE as f64) as usize;
                block.clear();
                for i in written..due {
                    let beat = i / (RATE as usize / 2);
                    let tt = (i % (RATE as usize / 2)) as f64 / RATE as f64;
                    let t = i as f64 / RATE as f64;
                    let v: f64 = CHORDS[(beat / 2) % 4].iter().map(|m| (2.0 * std::f64::consts::PI * 440.0 * 2f64.powf((m - 69.0) / 12.0) * t).sin()).sum();
                    block.push((0.2 * (-tt * 4.0).exp() * v) as f32);
                }
                written = due;
                writes += 1;
                match ring.try_lock() {
                    Ok(mut r) => r.write(&block),
                    Err(_) => turned_away += 1,
                }
            }
            (writes, turned_away)
        })
        .expect("spawn the harmony input");
    (feeder, worker)
}

// ---------------------------------------------------------------------------
// `--hear-take` (c5b1)
// ---------------------------------------------------------------------------

/// Complete bars in the fake Take: 40 s at 120 BPM in 4/4 after a one-bar
/// count-in.
const FAKE_TAKE_BARS: u32 = 19;

#[derive(Default)]
struct HearSummary {
    played_out: u64,
    cut_by_start: u64,
    refused: u64,
    held_bytes: usize,
    /// `now_ns` as each Start was asked for (before the cut).
    starts_ns: Vec<u64>,
    /// Spans after a hear-back's Start whose first logged beat was read, and
    /// those where it was not beat 0 on the downbeat.
    first_beats_checked: u64,
    first_beats_wrong: u64,
}

/// The longest time, ms, from a Start being asked for to the first callback
/// the click recorded after it: "a Start always wins" as a number (review
/// L2). Only a click buffer records a sample, so a hear-back's buffer, or the
/// silent one a cut can leave (review L3), is inside it. `None` when no Start
/// was followed by a click buffer.
fn start_to_first_click_ms(all: &[CallbackSample], starts_ns: &[u64]) -> Option<f64> {
    starts_ns
        .iter()
        .filter_map(|&at| all.iter().find(|s| s.entry_ns >= at).map(|s| (s.entry_ns - at) as f64 / 1e6))
        .reduce(f64::max)
}

/// Starts whose first click buffer did not open at sample 0 of the engine's
/// counter: a hear-back's buffers left the counters where a Start does not
/// (c5b1b, review Q8). A Start with no click buffer after it is not counted.
fn starts_not_from_zero(all: &[CallbackSample], starts_ns: &[u64]) -> usize {
    starts_ns
        .iter()
        .filter_map(|&at| all.iter().find(|s| s.entry_ns >= at))
        .filter(|s| s.sample_pos != 0)
        .count()
}

/// The last heard Take, as the pitch pass leaves it: 40 s at a rate that is
/// NOT the output's (so the callback resamples it, as it does a Take heard
/// through an input running at another rate), a quiet pluck on every beat,
/// the bars two seconds long from 2 s.
fn fake_heard_take(output_rate: u32) -> Arc<HeardTakeSlot> {
    let rate = if output_rate == 44_100 { 48_000u32 } else { 44_100 };
    let samples: Vec<f32> = (0..rate as usize * 40)
        .map(|i| {
            let t = i as f32 / rate as f32;
            let since_beat = t % 0.5;
            0.1 * (-since_beat * 8.0).exp() * (std::f32::consts::TAU * 196.0 * t).sin()
        })
        .collect();
    let bars: Vec<(f64, f64)> = (0..FAKE_TAKE_BARS)
        .map(|k| (2000.0 + k as f64 * 2000.0, 4000.0 + k as f64 * 2000.0))
        .collect();
    let slot = HeardTakeSlot::new();
    let take = HeardTake::new(1, CapturedAudio { samples, rate, first_ns: 0, detection_delay_ns: 0 }, 0.0, &bars);
    slot.keep(take, slot.epoch());
    slot
}

/// `--late-pass`: a 30 s Take of plucked notes (eighths at 120 BPM, some
/// bent, some with vibrato) graded over and over by `timing::late_grade`, the
/// function the `yames-take-notes` thread runs, on a thread demoted the same
/// way. Returns the thread, the passes done and their total milliseconds.
fn start_late_pass(stop: Arc<AtomicBool>) -> (std::thread::JoinHandle<()>, Arc<AtomicU64>, Arc<AtomicU64>) {
    use yames_lib::instrument::Instrument;
    use yames_lib::pitch::ScoreNote;
    use yames_lib::score::notes::TakeAudio;
    use yames_lib::score::verify::NoteDetail;
    use yames_lib::score::{ExpectedOnset, PlayedOnset, ScheduleRun, ScoreSchedule};
    let passes = Arc::new(AtomicU64::new(0));
    let total_ms = Arc::new(AtomicU64::new(0));
    let (p, t) = (passes.clone(), total_ms.clone());
    let handle = std::thread::Builder::new()
        .name("probe-late-pass".into())
        .spawn(move || {
            yames_lib::probe::lower_current_thread_priority();
            const RATE: u32 = 48_000;
            let q_ms = 500.0;
            let first = 1_000.0;
            let n = 112u32;
            let mut samples = vec![0.0f32; RATE as usize * 30];
            let mut onsets = Vec::new();
            let mut pitches = Vec::new();
            let mut details = Vec::new();
            for i in 0..n {
                let midi = 52.0 + (i % 12) as f64;
                let bent = i % 8 == 3;
                let start = ((first + i as f64 * q_ms / 2.0) * RATE as f64 / 1000.0) as usize;
                let mut phase = 0.0f64;
                for k in 0..(RATE as usize / 4) {
                    let Some(s) = samples.get_mut(start + k) else { break };
                    let tt = k as f64 / RATE as f64;
                    let m = midi + if bent { 2.0 * (tt / 0.08).min(1.0) } else { 0.0 } + if i % 8 == 6 { 0.3 * (2.0 * std::f64::consts::PI * 5.5 * tt).sin() } else { 0.0 };
                    phase += 440.0 * 2f64.powf((m - 69.0) / 12.0) / RATE as f64;
                    let w = 2.0 * std::f64::consts::PI * phase;
                    *s += (0.5 * (-tt * 6.0).exp() * (w.sin() + 0.5 * (2.0 * w).sin() + 0.25 * (3.0 * w).sin())) as f32;
                }
                onsets.push(ExpectedOnset { id: i, beat: i as f64 / 2.0, note_ids: vec![i], soft: false, accent: false });
                pitches.push(ScoreNote { id: i, midi });
                details.push(NoteDetail {
                    id: i,
                    dur_beats: 0.5,
                    bend: if bent { 2.0 } else { 0.0 },
                    string: 3,
                    tech: if bent { vec!["bend".into()] } else if i % 8 == 6 { vec!["vibrato".into()] } else { vec![] },
                    bend_shape: None,
                });
            }
            let schedule = ScoreSchedule { onsets, length_beats: n as f64 / 2.0, loops: false };
            let mut run = ScheduleRun::new(schedule).with_lag_correction(true).with_note_pitches(pitches).with_note_details(details);
            for b in 0..(n / 2 + 4) {
                run.note_quarter_in_bar(b % 4 == 0, first + b as f64 * q_ms, 4);
            }
            for i in 0..n {
                run.note_onset(PlayedOnset { time_ms: first + i as f64 * q_ms / 2.0 + 25.0, amplitude: 0.5, confidence: 1.0 });
            }
            let weights = Instrument::ElectricGuitar.profile().score_weights;
            let take = TakeAudio { samples: &samples, rate: RATE, start_ms: 0.0, detection_delay_ms: 25.0 };
            while !stop.load(Ordering::Relaxed) {
                let started = std::time::Instant::now();
                let _ = std::hint::black_box(yames_lib::probe::late_grade(&run, &weights, &take));
                t.fetch_add(started.elapsed().as_millis() as u64, Ordering::Relaxed);
                p.fetch_add(1, Ordering::Relaxed);
            }
        })
        .expect("spawn the late pass");
    (handle, passes, total_ms)
}

/// `--capture`: a recording session's disk writes and sync chirps under the
/// click. Returns (Takes written, chirps stamped, chirps asked for).
fn start_capture(
    stop: Arc<AtomicBool>,
    slots: yames_lib::probe::SpeechSlots,
    latency: Arc<AtomicU64>,
) -> std::thread::JoinHandle<(u64, u64, u64)> {
    std::thread::Builder::new()
        .name("probe-capture".into())
        .spawn(move || {
            yames_lib::probe::lower_current_thread_priority();
            let root = std::env::temp_dir().join(format!("yames-probe-capture-{}", std::process::id()));
            let c = yames_lib::capture::global();
            if let Err(e) = c.start(&root, serde_json::json!({"probe": true}), Some(1 << 40)) {
                eprintln!("[probe] capture did not start: {e}");
                return (0, 0, 0);
            }
            let samples: Vec<f32> = (0..48_000 * 30).map(|i| ((i as f32) * 0.01).sin() * 0.1).collect();
            let (mut takes, mut played, mut asked, mut n) = (0u64, 0u64, 0u64, 0u64);
            while !stop.load(Ordering::Relaxed) {
                if c.write_take(&samples, 48_000, yames_lib::probe::now_ns(), serde_json::json!({"capture": {"kind": "take"}})).is_some() {
                    takes += 1;
                }
                if n % 3 == 0 {
                    asked += 1;
                    let r = yames_lib::capture::play_chirp(&slots, &latency, "start");
                    if r["played"] == true {
                        played += 1;
                    }
                }
                n += 1;
                std::thread::sleep(Duration::from_millis(1500));
            }
            c.end();
            let _ = std::fs::remove_dir_all(&root);
            (takes, played, asked)
        })
        .expect("spawn the capture")
}

#[cfg(test)]
mod tests {
    use super::{analyse, loads_in_window, start_to_first_click_ms, starts_not_from_zero, CallbackSample, LoadCount};
    use super::{check_stats, checks_measured_nothing, CheckRecord, CheckVerdict};

    fn cb(entry_ns: u64, sample_pos: u64) -> CallbackSample {
        CallbackSample { entry_ns, frames: 100, sample_pos, ticks: 0 }
    }

    /// Review L2 (c5b1b): `--hear-take`'s spans are summed and floored once.
    /// Two spans each 0.6 of a tick short are one missed beat between them;
    /// flooring span by span counted none.
    #[test]
    fn missed_beats_are_floored_once_across_the_spans() {
        // 1 kHz, a tick every 100 ms; each span 1 s of wall, 0.94 s of audio
        let mut all = Vec::new();
        for span_start_ns in [0u64, 2_000_000_000] {
            for i in 0..=10u64 {
                all.push(cb(span_start_ns + i * 100_000_000, i * 94));
            }
        }
        let r = analyse(&all, 1_000, 0, 0, 0.1, true).unwrap();
        assert!((r.wall_s - 2.0).abs() < 1e-9, "{}", r.wall_s);
        assert!((r.audio_s - 1.88).abs() < 1e-9, "{}", r.audio_s);
        assert_eq!(r.missed_beats, 1);
        // One span (a standing mode) is the formula it always was.
        let one: Vec<CallbackSample> = all[..11].to_vec();
        let r = analyse(&one, 1_000, 0, 0, 0.1, false).unwrap();
        assert_eq!(r.missed_beats, ((1.0f64 - 0.94) / 0.1).floor() as u64);
    }

    /// Review L2 (c5b1c): a span that ran AHEAD (its stream prefilled) does
    /// not cancel another span's starvation; and one span, starved or ahead,
    /// is exactly the old formula.
    #[test]
    fn a_span_ahead_does_not_hide_another_spans_starvation() {
        // 1 kHz, a tick every 100 ms. Span 1: 1 s of wall, 0.85 s of audio
        // (1.5 ticks short). Span 2: 1 s of wall, 1.10 s of audio (1 tick ahead).
        let mut all = Vec::new();
        for i in 0..=10u64 {
            all.push(cb(i * 100_000_000, i * 85));
        }
        for i in 0..=10u64 {
            all.push(cb(2_000_000_000 + i * 100_000_000, i * 110));
        }
        let r = analyse(&all, 1_000, 0, 0, 0.1, true).unwrap();
        // the signed sum read 0.05 s short, which floored to none
        assert_eq!(r.missed_beats, 1);
        let old = |w: f64, a: f64| (((w - a) / 0.1).floor()).max(0.0) as u64;
        for span in [&all[..11], &all[11..]] {
            let r = analyse(span, 1_000, 0, 0, 0.1, false).unwrap();
            assert_eq!(r.missed_beats, old(r.wall_s, r.audio_s));
        }
        assert_eq!(analyse(&all[..11], 1_000, 0, 0, 0.1, false).unwrap().missed_beats, 1);
        assert_eq!(analyse(&all[11..], 1_000, 0, 0, 0.1, false).unwrap().missed_beats, 0);
    }

    /// Review L2: the time from a Start to the first click buffer after it.
    #[test]
    fn the_start_to_click_time_is_the_longest_over_the_starts() {
        let ms = 1_000_000u64;
        let all = [cb(10 * ms, 0), cb(25 * ms, 1), cb(100 * ms, 0), cb(140 * ms, 5)];
        // 5 ms after the first Start, 10 ms after the second
        assert_eq!(start_to_first_click_ms(&all, &[20 * ms, 90 * ms]), Some(10.0));
        assert_eq!(start_to_first_click_ms(&all, &[200 * ms]), None);
        assert_eq!(start_to_first_click_ms(&all, &[]), None);
        // the first click buffer after each Start opens at sample 0 ...
        assert_eq!(starts_not_from_zero(&all, &[5 * ms, 90 * ms]), 0);
        // ... and one that does not is counted
        assert_eq!(starts_not_from_zero(&all, &[20 * ms, 90 * ms]), 1);
        assert_eq!(starts_not_from_zero(&all, &[200 * ms]), 0);
    }

    /// `--llm-load` counts a load only against the window it was measured
    /// in: one before it (a slow device setup) is not counted, one still
    /// running at the end started inside but did not finish inside.
    #[test]
    fn loads_are_counted_against_the_measured_window() {
        let spans = [
            (50, 150),    // began before the window: not counted at all
            (100, 400),   // inside
            (400, 700),   // inside
            (700, 1_200), // began inside, still loading when the stream stopped
            (1_000, 1_000), // began exactly at the end: outside
        ];
        assert_eq!(
            loads_in_window(&spans, 100, 1_000),
            LoadCount { started_inside: 3, finished_inside: 2, finished_ns: 600 }
        );
        assert_eq!(loads_in_window(&spans, 100, 1_000).mean_secs(), 300e-9);
        assert_eq!(loads_in_window(&[], 100, 1_000).mean_secs(), 0.0);
    }

    /// `--advice-check` counts the checks that started inside the window,
    /// each verdict once, and its times over exactly those.
    #[test]
    fn checks_are_counted_against_the_measured_window() {
        let r = |began_ns, wall_ms, verdict| CheckRecord { began_ns, wall_ms, verdict };
        let log = [
            r(50, 900.0, CheckVerdict::Yes),           // before the window
            r(100, 40.0, CheckVerdict::Yes),
            r(200, 60.0, CheckVerdict::No),
            r(300, 2_001.0, CheckVerdict::TimedOut),
            r(400, 50.0, CheckVerdict::Other),
            r(1_000, 5.0, CheckVerdict::No),           // at the end: outside
        ];
        let s = check_stats(&log, 100, 1_000);
        assert_eq!((s.sent, s.yes, s.no, s.timed_out, s.other), (4, 1, 1, 1, 1));
        assert_eq!(s.p50_ms, 50.0);
        assert_eq!(s.p90_ms, 2_001.0);
        assert_eq!(s.max_ms, 2_001.0);
        assert_eq!(check_stats(&[], 100, 1_000).sent, 0);
        // a row whose checks did nothing is a setup error, not a gate result
        assert_eq!(checks_measured_nothing(&s), None);
        assert!(checks_measured_nothing(&check_stats(&[], 100, 1_000)).is_some());
        let idle = [r(100, 1.0, CheckVerdict::Other), r(200, 1.0, CheckVerdict::Other)];
        assert!(checks_measured_nothing(&check_stats(&idle, 100, 1_000)).is_some());
        let one_real = [r(100, 1.0, CheckVerdict::Other), r(200, 2_001.0, CheckVerdict::TimedOut)];
        assert_eq!(checks_measured_nothing(&check_stats(&one_real, 100, 1_000)), None);
    }
}
