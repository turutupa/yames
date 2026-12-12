//! Simulation: how long the live loop waits for a note before it pairs a
//! tick, on rigs of every lag (Personal board card #158).
//!
//! The live analysis loop (`TimingAnalyzer::start`, `timing.rs`) releases
//! each tick at `tick + window + 30 ms`, and pairs it with the nearest note
//! inside the window of `tick + calibration`. A note's stamp is the moment
//! it was played plus the rig's whole lag, so on a slow rig a late note can
//! reach the loop after its tick has been paired without it. Since #158 the
//! PAIRING waits `stored lag - 45 ms` more (0 to 105 ms); everything else
//! still runs at the release.
//!
//! Everything here drives the REAL loop, on its own thread, in REAL time:
//! each tick is put in the beat log at its own time, as the engine does, and
//! each note in the onset log when it would reach the loop (its stamp, or
//! later: `arrival`). A timeline laid out in the past (as the density-cap
//! tests in `timing.rs` do) would have every deadline already met and say
//! nothing about this one.
//!
//! What is modelled: the player. Each position the pattern plays gets one
//! note, played `lean + sd * N(0, 1)` ms after it, stamped the rig's lag
//! after that, its attack 24.5 ms before the stamp (an acoustic note). A
//! note belongs to its own position; it counts as paired only when the loop
//! paired it with a tick AT that position (an invented tick there, where the
//! click does not play it), not with whatever tick was nearest.
//!
//! Real time on a busy machine: a driver that wakes late puts a note in late
//! (a slower rig than the cell says), and a starved loop pairs a tick late
//! (which helps the note). Both are measured per cell, and a cell with
//! either is run again (`LAG_SIM_RETRIES`, 4 in all); the table says how
//! clean the kept run was. Seeded, so two runs differ only by scheduling:
//! cells whose code is the same before and after (no stored lag, or one of
//! 45 ms or under) show how much that is.
//!
//! `cargo test --test live_lag_sim -- --ignored --nocapture` prints the
//! table; `LAG_SIM_OUT=<file>` writes it there too, `LAG_SIM_JOBS` sets how
//! many cells run at once (128), `LAG_SIM_ONLY` which cells
//! (`player/lag/pattern/stored/arrival;...`, all by default), and
//! `LAG_SIM_EXPECT=wave3` says the loop under test has no extra wait (for
//! the starvation check). The tests that are not ignored are short and
//! always run.

use std::sync::mpsc;
use std::sync::{Arc, Mutex};
use std::time::Duration;

use yames_lib::instrument::Instrument;
use yames_lib::onset::{Onset, TempoContext};
use yames_lib::score::{ExpectedOnset, ScoreSchedule};
use yames_lib::probe::now_ns;
use yames_lib::session::CoachMode;
use yames_lib::session_log::{Classification, MatchReason, SegmentEndReason, Xorshift64};
use yames_lib::timing::{create_beat_log, tempo_aware_window_ms, BeatTick, TimingAnalyzer};

const DETECTOR_DELAY_NS: u64 = 24_500_000;
/// The first four quarters are the loop's warm-up grace: never scored.
const GRACE_QUARTERS: u32 = 4;
/// How close (ms) a scored tick's logged time must be to a note's own
/// position to be that position's tick. Positions here are 125 ms apart or
/// more; the telemetry's wall clock is whole milliseconds.
const SAME_POSITION_MS: f64 = 4.0;

#[derive(Clone, Copy, Debug)]
struct Player {
    name: &'static str,
    lean_ms: f64,
    sd_ms: f64,
}

const PLAYERS: [Player; 5] = [
    Player { name: "tight", lean_ms: 0.0, sd_ms: 8.0 },
    Player { name: "rushing", lean_ms: -12.0, sd_ms: 18.0 },
    Player { name: "ordinary", lean_ms: 0.0, sd_ms: 15.0 },
    Player { name: "loose", lean_ms: 0.0, sd_ms: 25.0 },
    Player { name: "loose+10", lean_ms: 10.0, sd_ms: 30.0 },
];

/// A click and what is played over it, a quarter at a time.
#[derive(Clone, Copy, Debug)]
struct Pattern {
    name: &'static str,
    bpm: f64,
    /// Ticks the click plays per quarter (`subdivision_total`).
    click: u8,
    /// Where in each quarter a note is played, as a fraction of it.
    played: &'static [f64],
    quarters: u32,
}

const ONE: &[f64] = &[0.0];
const TWO: &[f64] = &[0.0, 0.5];
const FOUR: &[f64] = &[0.0, 0.25, 0.5, 0.75];
const SWUNG: &[f64] = &[0.0, 2.0 / 3.0];

const PATTERNS: [Pattern; 16] = [
    // The click plays every note's tick.
    Pattern { name: "q80", bpm: 80.0, click: 1, played: ONE, quarters: 52 },
    Pattern { name: "q110", bpm: 110.0, click: 1, played: ONE, quarters: 52 },
    Pattern { name: "q140", bpm: 140.0, click: 1, played: ONE, quarters: 52 },
    Pattern { name: "e80", bpm: 80.0, click: 2, played: TWO, quarters: 28 },
    Pattern { name: "e110", bpm: 110.0, click: 2, played: TWO, quarters: 28 },
    Pattern { name: "e140", bpm: 140.0, click: 2, played: TWO, quarters: 28 },
    Pattern { name: "s100", bpm: 100.0, click: 4, played: FOUR, quarters: 16 },
    // A quarter click: the loop invents the other positions.
    Pattern { name: "Qe80", bpm: 80.0, click: 1, played: TWO, quarters: 28 },
    Pattern { name: "Qe110", bpm: 110.0, click: 1, played: TWO, quarters: 28 },
    Pattern { name: "Qe140", bpm: 140.0, click: 1, played: TWO, quarters: 28 },
    Pattern { name: "Qs80", bpm: 80.0, click: 1, played: FOUR, quarters: 16 },
    Pattern { name: "Qs110", bpm: 110.0, click: 1, played: FOUR, quarters: 16 },
    Pattern { name: "Qs140", bpm: 140.0, click: 1, played: FOUR, quarters: 16 },
    Pattern { name: "Qw80", bpm: 80.0, click: 1, played: SWUNG, quarters: 28 },
    Pattern { name: "Qw110", bpm: 110.0, click: 1, played: SWUNG, quarters: 28 },
    Pattern { name: "Qw140", bpm: 140.0, click: 1, played: SWUNG, quarters: 28 },
];

const LAGS_MS: [f64; 9] = [30.0, 45.0, 60.0, 75.0, 85.0, 100.0, 110.0, 130.0, 150.0];

/// What the calibration cache hands the session, against the rig's lag.
#[derive(Clone, Copy, Debug, PartialEq)]
enum Stored {
    Off(f64),
    /// A fixed figure whatever the rig (a stale cache).
    Fixed(f64),
    Absent,
}

impl Stored {
    fn figure(self, lag_ms: f64) -> Option<f64> {
        match self {
            Stored::Off(off) => Some(lag_ms + off),
            Stored::Fixed(ms) => Some(ms),
            Stored::Absent => None,
        }
    }
    fn name(self) -> String {
        match self {
            Stored::Off(off) if off == 0.0 => "exact".into(),
            Stored::Off(off) => format!("{off:+}"),
            Stored::Fixed(ms) => format!("={ms}"),
            Stored::Absent => "none".into(),
        }
    }
}

const STORED: [Stored; 6] =
    [Stored::Off(0.0), Stored::Off(10.0), Stored::Off(-10.0), Stored::Off(40.0), Stored::Off(-40.0), Stored::Absent];

/// The extra wait the loop under test is expected to add to the pairing,
/// ms, for the starvation check (`LAG_SIM_EXPECT=wave3`: none).
fn expected_extra_ms(stored: Option<f64>) -> f64 {
    if std::env::var("LAG_SIM_EXPECT").is_ok_and(|v| v == "wave3") {
        return 0.0;
    }
    match stored.filter(|s| s.is_finite()) {
        Some(s) => (s.min(150.0) - 45.0).max(0.0),
        None => 0.0,
    }
}

/// One note the simulated player played.
#[derive(Clone, Debug)]
struct Note {
    quarter: u32,
    /// Its place in the quarter (index into `Pattern::played`).
    slot: usize,
    /// Its own position: the tick it is meant for, real or not.
    position_ns: u64,
    /// When it was played: `position + d`.
    played_ns: u64,
    stamp_ns: u64,
    /// When it reaches the loop: the stamp, or later.
    arrives_ns: u64,
}

/// A note as the run left it.
#[derive(Clone, Debug, Default)]
struct NoteOutcome {
    /// Paired with the tick at its own position.
    own: bool,
    /// Paired with some other tick.
    other: bool,
    /// The calibration its own tick was scored with, when it was scored.
    calibration_ms: Option<f64>,
    deviation_ms: Option<f64>,
    verdict_ns: Option<u64>,
}

#[derive(Clone, Debug)]
struct Feedback {
    at_ns: u64,
    beat_index: u32,
    deviation_ms: f64,
    calibration_ms: f64,
    classification: String,
}

#[derive(Clone, Debug, Default)]
struct Run {
    notes: Vec<Note>,
    outcomes: Vec<NoteOutcome>,
    /// `feedback - tick` of every scored tick, ns, with the tick's time.
    releases: Vec<(u64, u64)>,
    /// Miss verdicts on scored ticks no note was meant for (past the grace).
    phantom_misses: usize,
    /// How late the driver put events in, ns.
    push_late_ns: Vec<u64>,
    /// The matching window of a note's own grid, ms.
    window_ms: f64,
    /// Every scored tick's classification, in order.
    classifications: Vec<String>,
    /// Every activity transition, and the quarter it was on.
    transitions: Vec<(String, u32)>,
    /// The grid the inference reported, each time it did: (when, divisor,
    /// locked).
    grids: Vec<(u64, u8, bool)>,
    /// Segments closed: (reason, notes matched in it).
    segments: Vec<(SegmentEndReason, u32)>,
    /// The first tick's time.
    first_tick_ns: u64,
    /// Live verdicts of a loaded score: (when, onset id).
    verdicts: Vec<(u64, u32)>,
    /// What the tempo context said the player plays, each time it changed:
    /// (when, interval ms).
    tempo_changes: Vec<(u64, Option<f32>)>,
    /// Whether a Take grade was there after the stop.
    graded: bool,
    /// The base the ticks were laid from.
    base_ns: u64,
    /// How late a thread asking to sleep 5 ms at a time woke, all run, ms,
    /// sorted: what the machine did to a thread like the loop's.
    canary_late_ms: Vec<f64>,
}

/// Which close a run asks for.
#[derive(Clone, Copy, Debug, PartialEq)]
enum Close {
    /// `close_open_segment`, as the coach asks after a stop.
    User,
    /// `notify_settings_change`.
    Settings,
    /// A listen demo starting (`start_demo`).
    Demo,
}

/// What a run does besides play:
///   * `close`: that close, that long after the last tick, and (unless
///     `stop_with_close`) a `close_open_segment` 500 ms after it, which must
///     find nothing left to close;
///   * `stop_with_close`: `stop()` straight after the close, in the same pass;
///   * `stop_after_ms`: stop that long after the last tick (400 ms after the
///     last event otherwise, when everything has been paired on its own);
///   * `extra_onsets`: onsets put in at their own time as they are;
///   * `schedule`: a score loaded before the start (a Take);
///   * `tempo_context`: the analyzer publishes to one, watched every ms.
#[derive(Clone, Default)]
struct Extras {
    close: Option<(Close, f64)>,
    stop_with_close: bool,
    stop_after_ms: Option<f64>,
    extra_onsets: Vec<Onset>,
    schedule: Option<ScoreSchedule>,
    tempo_context: bool,
}

/// Drive the real loop with `pattern` on a rig `lag_ms` behind, every tick
/// and every note put in at its own time. `played(quarter, slot) ->
/// Option<d_ms>` says whether that note is played, and how late. `acoustic`
/// false is a MIDI note (stamp = note, nothing to take off).
fn drive(
    pattern: Pattern,
    lag_ms: f64,
    stored_ms: Option<f64>,
    acoustic: bool,
    arrival_ms: f64,
    extras: Extras,
    mut played: impl FnMut(u32, usize) -> Option<f64>,
) -> Run {
    let quarter_ms = 60_000.0 / pattern.bpm;
    let quarter_ns = (quarter_ms * 1e6) as u64;
    let click = pattern.click.max(1);
    let step_ns = quarter_ns / click as u64;
    let lag_ns = (lag_ms * 1e6) as u64;
    let arrival_ns = (arrival_ms * 1e6) as u64;

    let beat_log = create_beat_log();
    let mut analyzer = TimingAnalyzer::new(beat_log.clone());
    if let Some(schedule) = extras.schedule.clone() {
        analyzer.load_score_schedule(schedule);
    }
    let tempo_ctx = extras.tempo_context.then(|| Arc::new(TempoContext::new(pattern.bpm as u16, click)));
    if let Some(ctx) = tempo_ctx.as_ref() {
        analyzer.set_tempo_context(ctx.clone());
    }
    let feedback: Arc<Mutex<Vec<Feedback>>> = Arc::new(Mutex::new(Vec::new()));
    let grids: Arc<Mutex<Vec<(u64, u8, bool)>>> = Arc::new(Mutex::new(Vec::new()));
    let segments: Arc<Mutex<Vec<(SegmentEndReason, u32)>>> = Arc::new(Mutex::new(Vec::new()));
    let verdicts: Arc<Mutex<Vec<(u64, u32)>>> = Arc::new(Mutex::new(Vec::new()));
    let (seen, grid_seen, seg_seen, verdict_seen) = (feedback.clone(), grids.clone(), segments.clone(), verdicts.clone());
    analyzer.start(
        Instrument::ElectricGuitar.profile(),
        "sim".to_string(),
        None,
        stored_ms,
        CoachMode::Default,
        move |fb| {
            seen.lock().unwrap().push(Feedback {
                at_ns: now_ns(),
                beat_index: fb.beat_index,
                deviation_ms: fb.deviation_ms,
                calibration_ms: fb.calibration_offset_ms,
                classification: fb.classification.clone(),
            });
        },
        move |seg, _emit_ui| seg_seen.lock().unwrap().push((seg.end_reason, seg.onset_count)),
        |_| {},
        move |g| grid_seen.lock().unwrap().push((now_ns(), g.divisor, g.locked)),
        move |v| verdict_seen.lock().unwrap().push((now_ns(), v.id)),
    );
    // The tempo context, watched every millisecond until the stop.
    let watching = Arc::new(std::sync::atomic::AtomicBool::new(true));
    // A canary: a thread that sleeps 5 ms at a time, as the loop does, and
    // notes how late it woke.
    let canary = {
        let watching = watching.clone();
        std::thread::spawn(move || {
            let mut late = Vec::new();
            while watching.load(std::sync::atomic::Ordering::SeqCst) {
                let t0 = now_ns();
                std::thread::sleep(Duration::from_millis(5));
                late.push((now_ns().saturating_sub(t0) as f64 / 1e6 - 5.0).max(0.0));
            }
            late.sort_by(f64::total_cmp);
            late
        })
    };
    let watcher = tempo_ctx.clone().map(|ctx| {
        let watching = watching.clone();
        std::thread::spawn(move || {
            let mut changes: Vec<(u64, Option<f32>)> = Vec::new();
            let mut last = ctx.played_interval_ms();
            while watching.load(std::sync::atomic::Ordering::SeqCst) {
                let now = ctx.played_interval_ms();
                if now != last {
                    changes.push((now_ns(), now));
                    last = now;
                }
                std::thread::sleep(Duration::from_millis(1));
            }
            changes
        })
    });

    // Wall and monotonic clocks read together, to put the telemetry's
    // wall-clock beats back on the ticks (as the loop converts them).
    let wall0_ms = std::time::SystemTime::now()
        .duration_since(std::time::UNIX_EPOCH)
        .unwrap()
        .as_millis() as u64;
    let mono0_ns = now_ns();
    let base_ns = mono0_ns + 200_000_000;

    let mut ticks: Vec<BeatTick> = Vec::new();
    let mut notes: Vec<Note> = Vec::new();
    for q in 0..pattern.quarters {
        let anchor = base_ns + q as u64 * quarter_ns;
        for s in 0..click {
            ticks.push(BeatTick {
                song_position: None,
                ts_ns: anchor + s as u64 * step_ns,
                beat_index: q,
                is_downbeat: s == 0 && q % 4 == 0,
                expected_interval_ms: quarter_ms,
                subdivision_index: s,
                subdivision_total: click,
                beats_per_bar: 4,
                bar_beat: q % 4,
            });
        }
        for (slot, &frac) in pattern.played.iter().enumerate() {
            if let Some(d_ms) = played(q, slot) {
                let position_ns = anchor + (quarter_ns as f64 * frac) as u64;
                let played_ns = (position_ns as i64 + (d_ms * 1e6) as i64) as u64;
                let stamp_ns = played_ns + lag_ns;
                notes.push(Note { quarter: q, slot, position_ns, played_ns, stamp_ns, arrives_ns: stamp_ns + arrival_ns });
            }
        }
    }
    // The telemetry indexes onsets in the order they reach the loop.
    notes.sort_by_key(|n| n.arrives_ns);
    let first_tick_ns = ticks.first().map_or(base_ns, |t| t.ts_ns);
    let last_tick_ns = ticks.last().map_or(base_ns, |t| t.ts_ns);

    // Events in time order: a tick at its time, a note when it arrives.
    enum Ev {
        Tick(usize),
        Note(usize),
        Extra(usize),
        Close(Close),
        Stop,
    }
    let mut events: Vec<(u64, Ev)> = ticks
        .iter()
        .enumerate()
        .map(|(i, t)| (t.ts_ns, Ev::Tick(i)))
        .chain(notes.iter().enumerate().map(|(i, n)| (n.arrives_ns, Ev::Note(i))))
        .chain(extras.extra_onsets.iter().enumerate().map(|(i, o)| (o.ts_ns, Ev::Extra(i))))
        .collect();
    if let Some((kind, after_ms)) = extras.close {
        let first = last_tick_ns + (after_ms * 1e6) as u64;
        events.push((first, Ev::Close(kind)));
        if extras.stop_with_close {
            events.push((first, Ev::Stop));
        } else {
            events.push((first + 500_000_000, Ev::Close(Close::User)));
        }
    }
    if let Some(after_ms) = extras.stop_after_ms {
        events.push((last_tick_ns + (after_ms * 1e6) as u64, Ev::Stop));
    }
    // Stable: a stop laid at the close's own time comes after it.
    events.sort_by_key(|(t, _)| *t);
    let mut onset_order: Vec<Option<usize>> = Vec::new();

    let mut push_late_ns = Vec::with_capacity(events.len());
    for (at, ev) in &events {
        wait_until(*at);
        push_late_ns.push(now_ns().saturating_sub(*at));
        match ev {
            Ev::Tick(i) => beat_log.lock().unwrap().push_back(ticks[*i].clone()),
            Ev::Note(i) => {
                let n = &notes[*i];
                onset_order.push(Some(*i));
                analyzer.log_onset(Onset {
                    rhythm_ts_ns: acoustic.then(|| n.stamp_ns - DETECTOR_DELAY_NS),
                    ts_ns: n.stamp_ns,
                    amplitude: 0.6,
                    centroid: 900.0,
                    confidence: 1.0,
                });
            }
            Ev::Extra(i) => {
                onset_order.push(None);
                analyzer.log_onset(extras.extra_onsets[*i].clone());
            }
            Ev::Close(Close::User) => analyzer.close_open_segment(),
            Ev::Close(Close::Settings) => analyzer.notify_settings_change(),
            Ev::Close(Close::Demo) => {
                analyzer.start_demo(Some(50));
                analyzer.end_demo(false);
            }
            Ev::Stop => break,
        }
    }
    if !events.iter().any(|(_, e)| matches!(e, Ev::Stop)) {
        // Every tick paired on its own deadline (the longest wait there is
        // is 80 + 30 + 105 ms), not by the stop's flush.
        let last = events.last().map_or(base_ns, |(t, _)| *t);
        wait_until(last + 400_000_000);
    }
    analyzer.stop();
    watching.store(false, std::sync::atomic::Ordering::SeqCst);
    let tempo_changes = watcher.map(|w| w.join().unwrap()).unwrap_or_default();
    let canary_late_ms = canary.join().unwrap();
    let graded = analyzer.take_grade_slot().lock().unwrap().is_some();
    let tel = analyzer.drain_telemetry();
    let feedback = feedback.lock().unwrap().clone();

    assert_eq!(tel.detected_onsets.len(), onset_order.len(), "the loop did not see every onset");
    assert_eq!(tel.matches.len(), tel.expected_beats.len(), "one match per expected beat");

    let mono_of_wall = |wall_ms: u64| -> i128 { mono0_ns as i128 + (wall_ms as i128 - wall0_ms as i128) * 1_000_000 };
    // Every position something was meant for: the click's ticks and the
    // notes' own positions.
    let mut positions: Vec<u64> = ticks.iter().map(|t| t.ts_ns).chain(notes.iter().map(|n| n.position_ns)).collect();
    positions.sort_unstable();
    positions.dedup();
    let position_of_wall = |wall_ms: u64| -> Option<u64> {
        let mono = mono_of_wall(wall_ms);
        positions
            .iter()
            .copied()
            .min_by_key(|&p| (p as i128 - mono).unsigned_abs())
            .filter(|&p| ((p as i128 - mono).unsigned_abs() as f64) <= SAME_POSITION_MS * 1e6)
    };

    let transitions: Vec<(String, u32)> = tel
        .activity_transitions
        .iter()
        .map(|t| {
            let q = ((mono_of_wall(t.timestamp_ms) - base_ns as i128).max(0) as u64 + quarter_ns / 2) / quarter_ns;
            (t.transition.clone(), q as u32)
        })
        .collect();
    let mut outcomes = vec![NoteOutcome::default(); notes.len()];
    let mut releases = Vec::new();
    let mut phantom_misses = 0;
    let grace_end_ns = base_ns + GRACE_QUARTERS as u64 * quarter_ns;
    let mut fb_iter = feedback.iter();
    for (beat, m) in tel.expected_beats.iter().zip(&tel.matches) {
        // A note over the density cap gets a match and no feedback.
        let capped = m.classification == Classification::Skipped && m.reason == MatchReason::InsideWindow;
        if capped {
            continue;
        }
        let fb = fb_iter.next().expect("a feedback per scored tick");
        assert_eq!(fb.beat_index, m.beat_index, "feedback and matches out of step");
        let position = position_of_wall(beat.timestamp_ms);
        let mut meant = false;
        if let Some(p) = position {
            releases.push((p, fb.at_ns.saturating_sub(p)));
            for (n, o) in notes.iter().zip(outcomes.iter_mut()) {
                if n.position_ns == p {
                    o.calibration_ms = Some(fb.calibration_ms);
                    meant = true;
                }
            }
        }
        // A tick no note was meant for (an invented position the player
        // does not play, or a click tick between the notes) called a miss.
        let at = mono_of_wall(beat.timestamp_ms);
        if !meant && at >= grace_end_ns as i128 && fb.classification == "miss" {
            phantom_misses += 1;
        }
        if let Some(&i) = m.onset_indices.first() {
            if let Some(Some(n)) = onset_order.get(i as usize) {
                let o = &mut outcomes[*n];
                if position == Some(notes[*n].position_ns) {
                    o.own = true;
                    o.deviation_ms = Some(fb.deviation_ms);
                    o.verdict_ns = Some(fb.at_ns);
                } else {
                    o.other = true;
                }
            }
        }
    }
    let smallest_gap = pattern
        .played
        .windows(2)
        .map(|w| w[1] - w[0])
        .chain(pattern.played.last().map(|l| 1.0 - l))
        .fold(1.0f64, f64::min);
    // The grid that holds every played position: a quarter's divisor whose
    // step fits the smallest gap (swung eighths: thirds).
    let divisor = (1.0 / smallest_gap).round().max(1.0);
    let segments = segments.lock().unwrap().clone();
    let grids = grids.lock().unwrap().clone();
    let verdicts = verdicts.lock().unwrap().clone();
    Run {
        notes,
        outcomes,
        releases,
        phantom_misses,
        push_late_ns,
        window_ms: tempo_aware_window_ms(quarter_ms / divisor),
        classifications: feedback.iter().map(|f| f.classification.clone()).collect(),
        transitions,
        grids,
        segments,
        first_tick_ns,
        verdicts,
        tempo_changes,
        graded,
        base_ns,
        canary_late_ms,
    }
}

fn wait_until(t_ns: u64) {
    loop {
        let now = now_ns();
        if now >= t_ns {
            return;
        }
        std::thread::sleep(Duration::from_nanos(t_ns - now));
    }
}

fn percentile(sorted: &[f64], p: f64) -> f64 {
    if sorted.is_empty() {
        return f64::NAN;
    }
    let i = ((sorted.len() - 1) as f64 * p).round() as usize;
    sorted[i]
}

/// How much later than expected (window + 30 + the expected extra) the
/// loop paired each tick, ms: a starved loop, which pairs late and so
/// helps a late note.
fn pairing_lateness_ms(run: &Run, quarter_ms: f64, stored: Option<f64>) -> Vec<f64> {
    let extra = expected_extra_ms(stored);
    lateness_against(run, quarter_ms, &|_| extra)
}

/// [`pairing_lateness_ms`] with the expected extra wait given per quarter
/// (from the first tick), for a run whose wait changes by design.
fn lateness_against(run: &Run, quarter_ms: f64, expect: &dyn Fn(u32) -> f64) -> Vec<f64> {
    let base = tempo_aware_window_ms(quarter_ms) + 30.0;
    let quarter_ns = (quarter_ms * 1e6) as u64;
    let mut late: Vec<f64> = run
        .releases
        .iter()
        .map(|&(at, r)| {
            let q = (at.saturating_sub(run.first_tick_ns) / quarter_ns.max(1)) as u32;
            r as f64 / 1e6 - base - expect(q)
        })
        .collect();
    late.sort_by(f64::total_cmp);
    late
}

#[derive(Clone, Debug)]
struct CellResult {
    player: &'static str,
    lag_ms: f64,
    pattern: &'static str,
    stored: String,
    arrival_ms: f64,
    played: usize,
    own: usize,
    other: usize,
    /// Not paired with its own tick, though its own tick was scored and
    /// `stamp - (position + calibration)` was inside the window: the loss
    /// this card is about.
    missed_inside: usize,
    /// Notes whose own position was never scored as a tick.
    unscored: usize,
    phantom_misses: usize,
    dev: [f64; 3],
    verdict: [f64; 2],
    release_med_ms: f64,
    pairing_late_p95_ms: f64,
    pairing_late_p50_ms: f64,
    /// Ticks paired more than 5 ms before the stored figure's wait says
    /// (the running calibration lowered it), of `ticks`.
    lowered: usize,
    ticks: usize,
    push_late_over_5ms: usize,
    push_late_max_ms: f64,
    grid: String,
    attempts: u32,
}

fn run_cell_once(player: Player, lag_ms: f64, pattern: Pattern, stored: Stored, arrival_ms: f64, seed: u64) -> CellResult {
    let mut rng = Xorshift64::new(seed);
    for _ in 0..8 {
        rng.next_u64();
    }
    let figure = stored.figure(lag_ms);
    let run = drive(pattern, lag_ms, figure, true, arrival_ms, Extras::default(), |_, _| {
        Some(player.lean_ms + player.sd_ms * rng.next_gauss() as f64)
    });
    let (mut played, mut own, mut other, mut missed_inside, mut unscored) = (0, 0, 0, 0, 0);
    let mut devs = Vec::new();
    let mut verdicts = Vec::new();
    for (n, o) in run.notes.iter().zip(&run.outcomes) {
        if n.quarter < GRACE_QUARTERS {
            continue;
        }
        played += 1;
        if o.own {
            own += 1;
            devs.push(o.deviation_ms.unwrap());
            verdicts.push((o.verdict_ns.unwrap() as f64 - n.played_ns as f64) / 1e6);
            continue;
        }
        other += o.other as usize;
        match o.calibration_ms {
            Some(cal) => {
                let off = (n.stamp_ns as f64 - n.position_ns as f64) / 1e6 - cal;
                if off.abs() < run.window_ms {
                    missed_inside += 1;
                }
            }
            None => unscored += 1,
        }
    }
    devs.sort_by(f64::total_cmp);
    verdicts.sort_by(f64::total_cmp);
    let mut rel: Vec<f64> = run.releases.iter().map(|&(_, r)| r as f64 / 1e6).collect();
    rel.sort_by(f64::total_cmp);
    let late_pairing = pairing_lateness_ms(&run, 60_000.0 / pattern.bpm, figure);
    let late: Vec<f64> = run.push_late_ns.iter().map(|&l| l as f64 / 1e6).collect();
    let grid = run
        .grids
        .last()
        .map_or("-".to_string(), |&(_, d, locked)| format!("{d}{}", if locked { "L" } else { "u" }));
    CellResult {
        player: player.name,
        lag_ms,
        pattern: pattern.name,
        stored: stored.name(),
        arrival_ms,
        played,
        own,
        other,
        missed_inside,
        unscored,
        phantom_misses: run.phantom_misses,
        dev: [percentile(&devs, 0.1), percentile(&devs, 0.5), percentile(&devs, 0.9)],
        verdict: [percentile(&verdicts, 0.5), percentile(&verdicts, 0.95)],
        release_med_ms: percentile(&rel, 0.5),
        pairing_late_p95_ms: percentile(&late_pairing, 0.95),
        pairing_late_p50_ms: percentile(&late_pairing, 0.5),
        lowered: late_pairing.iter().filter(|&&l| l < -5.0).count(),
        ticks: late_pairing.len(),
        push_late_over_5ms: late.iter().filter(|&&l| l > 5.0).count(),
        push_late_max_ms: late.iter().copied().fold(0.0, f64::max),
        grid,
        attempts: 1,
    }
}

/// A cell is clean when the driver put nothing in more than 5 ms late and
/// the loop paired no tick (p95) more than 15 ms later than its median.
fn dirt(r: &CellResult) -> (usize, i64) {
    let spread = r.pairing_late_p95_ms - r.pairing_late_p50_ms;
    let starved = if spread.is_finite() { (spread - 15.0).max(0.0) as i64 } else { 0 };
    (r.push_late_over_5ms, starved)
}

/// [`run_cell_once`] again, the same notes, while it was not clean, up to
/// `LAG_SIM_RETRIES` (4) times in all. The cleanest attempt is kept.
fn run_cell(player: Player, lag_ms: f64, pattern: Pattern, stored: Stored, arrival_ms: f64, seed: u64) -> CellResult {
    let tries: u32 = std::env::var("LAG_SIM_RETRIES").ok().and_then(|s| s.parse().ok()).unwrap_or(4);
    let mut best: Option<CellResult> = None;
    for attempt in 1..=tries.max(1) {
        let mut r = run_cell_once(player, lag_ms, pattern, stored, arrival_ms, seed);
        r.attempts = attempt;
        let d = dirt(&r);
        if best.as_ref().is_none_or(|b| d < dirt(b)) {
            best = Some(r);
        }
        if d == (0, 0) {
            break;
        }
    }
    best.unwrap()
}

/// The whole table, before and after alike (the loop under test is
/// whichever the crate was built with). Slow: about 25 h of music, run 128
/// cells at a time.
#[test]
#[ignore]
fn live_lag_table() {
    let jobs: usize = std::env::var("LAG_SIM_JOBS").ok().and_then(|s| s.parse().ok()).unwrap_or(128);
    let mut cells: Vec<(Player, f64, Pattern, Stored, f64, u64)> = Vec::new();
    for (pi, &player) in PLAYERS.iter().enumerate() {
        for (ti, &pattern) in PATTERNS.iter().enumerate() {
            // The same notes for a player and pattern whatever the rig, the
            // stored figure and the arrival: the cells differ only by what
            // is being compared.
            let seed = 0x5EED_0000 + (pi as u64) * 1000 + ti as u64;
            for &lag in &LAGS_MS {
                for &stored in &STORED {
                    cells.push((player, lag, pattern, stored, 0.0, seed));
                }
                for arrival in [10.0, 20.0] {
                    for stored in [Stored::Off(0.0), Stored::Absent] {
                        cells.push((player, lag, pattern, stored, arrival, seed));
                    }
                }
            }
            // Stale caches: a 110 figure on a rig that is 45 now, a 45 one
            // on a rig that is 110 now.
            cells.push((player, 45.0, pattern, Stored::Fixed(110.0), 0.0, seed));
            cells.push((player, 110.0, pattern, Stored::Fixed(45.0), 0.0, seed));
        }
    }
    if let Ok(only) = std::env::var("LAG_SIM_ONLY") {
        let wanted: Vec<String> = only.split(';').map(|c| c.trim().to_string()).filter(|c| !c.is_empty()).collect();
        cells.retain(|(p, lag, pat, st, arr, _)| wanted.contains(&format!("{}/{}/{}/{}/{}", p.name, lag, pat.name, st.name(), arr)));
    }
    // Longest first, so the pool ends together.
    cells.sort_by(|a, b| {
        let len = |p: &Pattern| p.quarters as f64 * 60.0 / p.bpm;
        len(&b.2).total_cmp(&len(&a.2))
    });
    let queue = Arc::new(Mutex::new(cells.into_iter().rev().collect::<Vec<_>>()));
    let (tx, rx) = mpsc::channel::<CellResult>();
    let mut handles = Vec::new();
    for _ in 0..jobs {
        let queue = queue.clone();
        let tx = tx.clone();
        handles.push(std::thread::spawn(move || loop {
            let Some((player, lag, pattern, stored, arrival, seed)) = queue.lock().unwrap().pop() else { return };
            let _ = tx.send(run_cell(player, lag, pattern, stored, arrival, seed));
        }));
    }
    drop(tx);
    let mut results: Vec<CellResult> = rx.iter().collect();
    for h in handles {
        h.join().unwrap();
    }
    results.sort_by(|a, b| {
        let key = |r: &CellResult| {
            (
                PLAYERS.iter().position(|p| p.name == r.player).unwrap(),
                (r.lag_ms * 10.0) as i64,
                PATTERNS.iter().position(|p| p.name == r.pattern).unwrap(),
                r.stored.clone(),
                (r.arrival_ms * 10.0) as i64,
            )
        };
        key(a).cmp(&key(b))
    });

    let mut out = String::new();
    out.push_str("player\tlag\tpattern\tstored\tarrival\tplayed\town\tother\tmissed_in_window\tunscored\tphantom_miss\tdev_p10\tdev_p50\tdev_p90\tverdict_p50\tverdict_p95\trelease_p50\tpairing_late_p95\tlowered\tticks\tpush>5\tpush_max\tgrid\tattempts\n");
    for r in &results {
        out.push_str(&format!(
            "{}\t{}\t{}\t{}\t{}\t{}\t{}\t{}\t{}\t{}\t{}\t{:.1}\t{:.1}\t{:.1}\t{:.1}\t{:.1}\t{:.1}\t{:.1}\t{}\t{}\t{}\t{:.1}\t{}\t{}\n",
            r.player,
            r.lag_ms,
            r.pattern,
            r.stored,
            r.arrival_ms,
            r.played,
            r.own,
            r.other,
            r.missed_inside,
            r.unscored,
            r.phantom_misses,
            r.dev[0],
            r.dev[1],
            r.dev[2],
            r.verdict[0],
            r.verdict[1],
            r.release_med_ms,
            r.pairing_late_p95_ms,
            r.lowered,
            r.ticks,
            r.push_late_over_5ms,
            r.push_late_max_ms,
            r.grid,
            r.attempts,
        ));
    }
    print!("{out}");
    if let Ok(path) = std::env::var("LAG_SIM_OUT") {
        std::fs::write(path, &out).unwrap();
    }
}

// ── Always on ────────────────────────────────────────────────────────
//
// Real time on a shared machine. Two things make a run say nothing: the
// driver putting a tick or a note in late (a note late is a slower rig than
// the test says), and the loop pairing ticks late (a starved loop, which
// lets a late note in). A run is CLEAN when no event went in more than
// 10 ms late, a canary thread woke on time, and the pairings were on time
// (`is_clean`). Each test runs until
// a clean run decides it, up to `LAG_SIM_TRIES` (10) times. A run that is
// not clean decides nothing when it passes; when it fails its assertion,
// and no clean run comes, the test fails with THAT assertion. Only when no
// run was clean and none failed does it say the machine was too busy (at a
// load of 120 on 20 cores threads were seen to wait over a second).

fn tries() -> u32 {
    std::env::var("LAG_SIM_TRIES").ok().and_then(|s| s.parse().ok()).unwrap_or(10)
}

/// What the test expects of the extra wait, per quarter from the first
/// tick, ms.
type Expect<'a> = &'a dyn Fn(u32) -> f64;

/// Whether a run can be read: see above. Three things, all needed: the
/// driver on time (no event more than 10 ms late); a canary thread that
/// sleeps 5 ms at a time, as the loop does, woken on time (p99 within 8 ms:
/// a starved machine, measured apart from the code under test, so a loop
/// starved all run long cannot read clean); and the pairings on time, p95
/// within the slack of the LATEST the test expects and of the run's own
/// median (ticks paired early never count against a run).
fn is_clean(run: &Run, quarter_ms: f64, expect: Expect, slack_ms: f64) -> bool {
    let driver_ok = run.push_late_ns.iter().all(|&l| l <= 10_000_000);
    let canary_ok = percentile(&run.canary_late_ms, 0.99) <= 8.0;
    let late = lateness_against(run, quarter_ms, expect);
    let p95 = percentile(&late, 0.95);
    driver_ok && canary_ok && p95 <= slack_ms && p95 - percentile(&late, 0.5) <= slack_ms
}

/// Run `f` until a clean run, and give it to `check`: see above.
fn on_a_clean_run(
    quarter_ms: f64,
    expect: Expect,
    slack_ms: f64,
    mut f: impl FnMut() -> Run,
    check: impl Fn(&Run) -> Result<(), String>,
) {
    let mut busy = Vec::new();
    // The failure of the least starved unclean run (pairing p95 over what is
    // expected), so that a starved run's failure does not stand for them.
    let mut failed_unclean: Option<(f64, String)> = None;
    for _ in 0..tries() {
        let run = f();
        let verdict = check(&run);
        if is_clean(&run, quarter_ms, expect, slack_ms) {
            if let Err(why) = verdict {
                panic!("{why}");
            }
            return;
        }
        let late = lateness_against(&run, quarter_ms, expect);
        if let Err(why) = verdict {
            let p95 = percentile(&late, 0.95);
            if failed_unclean.as_ref().is_none_or(|(best, _)| p95 < *best) {
                failed_unclean = Some((p95, why));
            }
        }
        busy.push((
            run.push_late_ns.iter().max().copied().unwrap_or(0) / 1_000_000,
            percentile(&run.canary_late_ms, 0.99).round(),
            percentile(&late, 0.95).round(),
            (percentile(&late, 0.95) - percentile(&late, 0.5)).round(),
        ));
    }
    if let Some((_, why)) = failed_unclean {
        panic!("{why} (no run was clean; per run: driver's latest push ms, canary p99 ms, pairing p95 over expected, over median: {busy:?})");
    }
    panic!("no clean run: the machine was too busy (per run: driver's latest push ms, canary p99 ms, pairing p95 over expected ms, p95 over median ms): {busy:?}");
}

fn flat(ms: f64) -> impl Fn(u32) -> f64 {
    move |_| ms
}

/// Notes on their own positions, past the grace, `(own, played)`.
fn own_paired(run: &Run, from_quarter: u32, skip_last: usize) -> (usize, usize) {
    let mut by_time: Vec<(&Note, &NoteOutcome)> =
        run.notes.iter().zip(&run.outcomes).filter(|(n, _)| n.quarter >= from_quarter).collect();
    by_time.sort_by_key(|(n, _)| n.position_ns);
    let keep = by_time.len().saturating_sub(skip_last);
    let kept = &by_time[..keep];
    (kept.iter().filter(|(_, o)| o.own).count(), kept.len())
}

/// A 100 ms rig with that lag stored (the pairing waits 55 ms more), a
/// player 25 ms late on every note, sixteenths over a quarter click at 90
/// BPM (three in four ticks are ones the loop invents). Each note reaches
/// the loop 125 ms after its position; the window of `position +
/// calibration` takes it, but a loop that pairs at `position + 80 + 30` has
/// paired that tick 15 ms before. With the wait, at `+ 165`: 40 to spare.
/// Fails on wave3 (on a clean run, slack 12 ms).
#[test]
fn a_slow_rig_with_a_stored_lag_keeps_its_late_notes() {
    const PATTERN: Pattern = Pattern { name: "Qs90", bpm: 90.0, click: 1, played: FOUR, quarters: 16 };
    on_a_clean_run(
        60_000.0 / 90.0,
        &flat(55.0),
        12.0,
        || drive(PATTERN, 100.0, Some(100.0), true, 0.0, Extras::default(), |_, _| Some(25.0)),
        |run| {
            let (mut real, mut real_paired, mut invented, mut invented_paired) = (0, 0, 0, 0);
            for (n, o) in run.notes.iter().zip(&run.outcomes) {
                // Past the grace, and past the first two quarters after it,
                // which is how long the grid takes to lock sixteenths.
                if n.quarter < GRACE_QUARTERS + 2 {
                    continue;
                }
                if n.slot == 0 {
                    real += 1;
                    real_paired += o.own as usize;
                } else {
                    invented += 1;
                    invented_paired += o.own as usize;
                }
            }
            if real_paired * 10 < real * 9 {
                return Err(format!("notes on real ticks lost on a slow rig with a stored lag: {real_paired} of {real} paired"));
            }
            if invented_paired * 10 < invented * 9 {
                return Err(format!(
                    "notes on invented ticks lost on a slow rig with a stored lag: {invented_paired} of {invented} paired"
                ));
            }
            Ok(())
        },
    );
}

/// A rig stored at 45 ms or under (or with nothing stored) is paired when it
/// always was, `window + 30 ms` after its tick; so is a MIDI session's
/// whatever is stored, since no rig's lag applies to a MIDI note, and one
/// with a single acoustic onset (a bleed through the microphone) in it.
/// Measured on the real loop, on a clean run: no tick's feedback before
/// that, and the median within 20 ms of it. The exact figure, to the
/// nanosecond, is `a_rig_stored_at_45_ms_or_under_is_paired_exactly_as_before`;
/// this one fails if the live loop holds any of these 20 ms or more.
#[test]
fn a_fast_rig_is_released_when_it_always_was() {
    const PATTERN: Pattern = Pattern { name: "q120", bpm: 120.0, click: 1, played: ONE, quarters: 12 };
    let expected_ms = tempo_aware_window_ms(500.0) + 30.0;
    for (stored, acoustic, bleed) in
        [(Some(30.0), true, false), (Some(45.0), true, false), (None, true, false), (Some(110.0), false, false), (Some(110.0), false, true)]
    {
        on_a_clean_run(
            500.0,
            &flat(0.0),
            40.0,
            || {
                let mut extras = Extras::default();
                if bleed {
                    // Half a beat after the seventh tick.
                    let at = now_ns() + 200_000_000 + 6 * 500_000_000 + 250_000_000;
                    extras.extra_onsets.push(acoustic_onset(at));
                }
                drive(PATTERN, 30.0, stored, acoustic, 0.0, extras, |_, _| Some(0.0))
            },
            |run| {
                let mut rel: Vec<f64> = run.releases.iter().map(|&(_, r)| r as f64 / 1e6).collect();
                rel.sort_by(f64::total_cmp);
                if rel.len() < 10 {
                    return Err(format!("too few ticks scored: {rel:?}"));
                }
                if rel[0] < expected_ms {
                    return Err(format!("a tick paired early ({} ms < {expected_ms} ms): {rel:?}", rel[0]));
                }
                if rel[rel.len() / 2] >= expected_ms + 20.0 {
                    return Err(format!(
                        "ticks paired later than window + 30 ms (stored {stored:?}, acoustic {acoustic}, bleed {bleed}): {rel:?}"
                    ));
                }
                // With a bleed: none of the ticks after it waits either.
                if bleed && rel[rel.len() - 2] >= expected_ms + 20.0 {
                    return Err(format!("a bleed onset made a MIDI session wait: {rel:?}"));
                }
                Ok(())
            },
        );
    }
}

fn acoustic_onset(at: u64) -> Onset {
    Onset { rhythm_ts_ns: Some(at - DETECTOR_DELAY_NS), ts_ns: at, amplitude: 0.2, centroid: 900.0, confidence: 0.5 }
}

/// The early side, on the slowest rig honoured: 150 ms stored, every note
/// 20 ms early, quarters at 80 BPM. Each note reaches the loop 130 ms after
/// its tick: 20 ms after a loop that pairs at `tick + 80 + 30` has paired
/// it (so this fails on wave3 on a clean run, slack 15 ms), and 85 ms
/// before this one does (`+ 80 + 30 + 105`). It guards that a note can wait
/// that long in the loop's pending notes and still be there, unspent and
/// unpruned, when its tick is paired.
#[test]
fn an_early_note_waits_for_its_tick_on_the_slowest_rig() {
    const PATTERN: Pattern = Pattern { name: "q80", bpm: 80.0, click: 1, played: ONE, quarters: 14 };
    on_a_clean_run(
        750.0,
        &flat(105.0),
        15.0,
        || drive(PATTERN, 150.0, Some(150.0), true, 0.0, Extras::default(), |_, _| Some(-20.0)),
        |run| {
            let (paired, played) = own_paired(run, GRACE_QUARTERS, 0);
            if paired * 10 < played * 9 {
                return Err(format!("early notes lost before their tick was paired: {paired} of {played} paired"));
            }
            Ok(())
        },
    );
}

/// The quarter a player who stops after ten quarters is let rest on, on a
/// rig `lag` behind with `stored`, read from a clean run (slack 10 ms: a
/// note scored late reads as less silence, and the margins are 15 to 25).
/// `midi_then_guitar`: the notes are MIDI, and five acoustic onsets come
/// between the ticks after the stop (five of the last eight onsets heard,
/// a majority), so the wait is taken up after the MIDI notes were scored.
fn rests_on(bpm: f64, lag: f64, stored: Option<f64>, midi_then_guitar: bool) -> Option<u32> {
    // 24 quarters, the stop at 10, the resting by 12.
    let pattern = Pattern { name: "rest", bpm, click: 1, played: ONE, quarters: 24 };
    let quarter_ms = 60_000.0 / bpm;
    let quarter_ns = (quarter_ms * 1e6) as u64;
    // The latest wait any tick may have (ticks paired earlier never count).
    let wait = expected_extra_ms(stored);
    let expect = move |_: u32| wait;
    let rested = std::cell::Cell::new(None);
    on_a_clean_run(
        quarter_ms,
        &expect,
        10.0,
        || {
            let mut extras = Extras::default();
            if midi_then_guitar {
                // Around half a beat after the eleventh tick, far from both
                // of its neighbours.
                let mid = now_ns() + 200_000_000 + 10 * quarter_ns + quarter_ns / 2;
                for k in 0..5u64 {
                    extras.extra_onsets.push(acoustic_onset(mid - 24_000_000 + k * 12_000_000));
                }
            }
            drive(pattern, lag, stored, !midi_then_guitar, 0.0, extras, |q, _| (q < 10).then_some(0.0))
        },
        |run| {
            rested.set(run.transitions.iter().find(|(t, _)| t == "active→resting").map(|&(_, q)| q));
            Ok(())
        },
    );
    rested.get()
}

/// A player who stops is let rest when they would on a fast rig. The loop
/// rests after two silent ticks once the last note was scored 500 ms before
/// (`RESTING_DEBOUNCE_MS`), and reads that from when the note was SCORED,
/// which the pairing's wait holds later on a slow rig: the resting check
/// takes back off what that tick waited. Two tempos, so that it bites both
/// ways (on a 100 ms rig with that stored, the wait is 55 ms):
///   * 190 BPM (316 ms): on a fast rig the second silent tick is 522 ms
///     after the last note was scored, and the loop rests on it (quarter
///     11); not taken back off, 467 ms, and it rests a tick late;
///   * 205 BPM (293 ms): on a fast rig the second silent tick is 475 ms
///     after, and it rests on the third (quarter 12); taken off twice,
///     530 ms, and it rests a tick early.
///
/// (Passes on wave3 too, which has no wait to take off: it guards the
/// taking off. 100, not 110: over `GRID_LAG_MAX_MS` the grid reads these
/// notes late and can lock a finer grid, before and after alike.)
#[test]
fn a_slow_rig_rests_when_a_fast_one_does() {
    let fast = rests_on(190.0, 30.0, None, false);
    assert_eq!(fast, Some(11), "a fast rig rests on the second silent tick at 190 BPM");
    assert_eq!(rests_on(190.0, 100.0, Some(100.0), false), fast, "190 BPM: a slow rig rests later than a fast one");
    let fast = rests_on(205.0, 30.0, None, false);
    assert_eq!(fast, Some(12), "a fast rig rests on the third silent tick at 205 BPM");
    assert_eq!(rests_on(205.0, 100.0, Some(100.0), false), fast, "205 BPM: a slow rig rests earlier than a fast one");
}

/// MIDI notes scored with no wait, then a guitar (five acoustic onsets)
/// after the player stops: that takes the wait up for the ticks after it,
/// but the resting check must not take off a wait the MIDI notes never
/// had. Stored 75 (the cache's figure also seeds the calibration, and a
/// MIDI note must still be inside the window of it): a wait of 30 ms. At
/// 202 BPM (297 ms) the second silent tick is 484 ms after the last note
/// was scored and a fast rig rests on the third (quarter 12); 30 ms taken
/// off that wrongly, 514, and it rests on the second.
#[test]
fn a_midi_note_scored_before_the_wait_is_not_compensated() {
    let fast = rests_on(202.0, 30.0, None, false);
    assert_eq!(fast, Some(12), "a fast rig rests on the third silent tick at 202 BPM");
    assert_eq!(rests_on(202.0, 0.0, Some(75.0), true), fast, "MIDI then guitar: rests earlier than a fast rig");
}

/// MIDI notes are not the rig's: however many are matched, the running
/// calibration made of them never lowers a stored figure. A keyboard on
/// the click (MIDI, matched, the calibration walks to 0) while the
/// microphone hears two acoustic onsets a beat between the ticks (so the
/// stored figure's wait applies): stored 75, a wait of 30 ms, all session.
/// Counted as the rig's, sixteen MIDI notes would bring it to 0.
#[test]
fn midi_notes_never_lower_the_wait() {
    const PATTERN: Pattern = Pattern { name: "q120", bpm: 120.0, click: 1, played: ONE, quarters: 30 };
    on_a_clean_run(
        500.0,
        &flat(30.0),
        15.0,
        || {
            let mut extras = Extras::default();
            let base = now_ns() + 200_000_000;
            for q in 0..30u64 {
                extras.extra_onsets.push(acoustic_onset(base + q * 500_000_000 + 200_000_000));
                extras.extra_onsets.push(acoustic_onset(base + q * 500_000_000 + 300_000_000));
            }
            drive(PATTERN, 0.0, Some(75.0), false, 0.0, extras, |_, _| Some(0.0))
        },
        |run| {
            // Every tick from quarter 22 on, past sixteen matched notes.
            let base = tempo_aware_window_ms(500.0) + 30.0;
            let mut tail: Vec<f64> = run
                .releases
                .iter()
                .filter(|&&(at, _)| (at - run.first_tick_ns) / 500_000_000 >= 22)
                .map(|&(_, r)| r as f64 / 1e6 - base)
                .collect();
            tail.sort_by(f64::total_cmp);
            if tail.is_empty() || percentile(&tail, 0.5) < 22.0 {
                return Err(format!("MIDI notes lowered the wait: ticks from quarter 22 waited {tail:?} ms past the release; want ~30"));
            }
            Ok(())
        },
    );
}

/// The things that need no note happen when a tick is RELEASED, whatever
/// the rig: the grid's refit and its report, the detector's tempo, the
/// Take's beat map, invented ticks. The first grid report comes in the
/// first pass that releases a tick, `window + 30 ms` after it, on a 110 ms
/// rig with that stored (pairing 65 ms later) as on any other: within 20 ms
/// of it on a clean run.
#[test]
fn what_needs_no_note_runs_at_the_release() {
    const PATTERN: Pattern = Pattern { name: "q120", bpm: 120.0, click: 1, played: ONE, quarters: 8 };
    let expected_ms = tempo_aware_window_ms(500.0) + 30.0;
    on_a_clean_run(
        500.0,
        &flat(65.0),
        15.0,
        || drive(PATTERN, 110.0, Some(110.0), true, 0.0, Extras::default(), |_, _| Some(0.0)),
        |run| {
            let first = run.grids.first().map(|&(at, _, _)| (at as f64 - run.first_tick_ns as f64) / 1e6);
            let Some(first) = first else { return Err("no grid report".into()) };
            if first < expected_ms {
                return Err(format!("the grid reported before the first tick was released: {first:.1} ms"));
            }
            if first >= expected_ms + 20.0 {
                return Err(format!("the first grid report came {first:.1} ms after the first tick, not at its release ({expected_ms} ms)"));
            }
            Ok(())
        },
    );
}

/// The detector is told the player's grid (`TempoContext`) at a tick's
/// RELEASE, not its pairing: sixteenths over a quarter click at 90 BPM on a
/// 100 ms rig with that stored (pairing 55 ms after the release). The
/// published interval changes in a pass that releases a tick: `window + 30`
/// (110 ms) after some position of the sixteenth grid, so 110 ms past a
/// sixteenth step (167 ms) and not 165 (−2).
#[test]
fn the_detector_is_told_the_grid_at_the_release() {
    const PATTERN: Pattern = Pattern { name: "Qs90", bpm: 90.0, click: 1, played: FOUR, quarters: 12 };
    let step_ns = (60_000.0 / 90.0 / 4.0 * 1e6) as u64;
    on_a_clean_run(
        60_000.0 / 90.0,
        &flat(55.0),
        15.0,
        || {
            let extras = Extras { tempo_context: true, ..Extras::default() };
            drive(PATTERN, 100.0, Some(100.0), true, 0.0, extras, |_, _| Some(0.0))
        },
        |run| {
            let Some(&(at, _)) = run.tempo_changes.iter().find(|(_, v)| v.is_some()) else {
                return Err(format!("the detector was never told a grid: {:?}", run.tempo_changes));
            };
            let into_step_ms = (at.saturating_sub(run.base_ns) % step_ns) as f64 / 1e6;
            if (105.0..140.0).contains(&into_step_ms) {
                Ok(())
            } else {
                Err(format!("the detector was told the grid {into_step_ms:.1} ms into a sixteenth step, not ~110 (its release)"))
            }
        },
    );
}

/// A Take's beat map, and so its live verdicts, follow the RELEASE: on a
/// 100 ms rig with that stored, a score of eighths over a quarter click at
/// 120 BPM. A note on the "and" can only be judged once the quarter after
/// it is in the beat map; released at `+ 110`, judged then; logged at the
/// pairing instead, `+ 165`.
#[test]
fn a_takes_live_verdicts_follow_the_release() {
    const PATTERN: Pattern = Pattern { name: "Qe120", bpm: 120.0, click: 1, played: TWO, quarters: 12 };
    let schedule = ScoreSchedule {
        onsets: (0..24)
            .map(|i| ExpectedOnset { id: i, beat: i as f64 * 0.5, note_ids: vec![i], soft: false, accent: false })
            .collect(),
        length_beats: 12.0,
        loops: false,
    };
    on_a_clean_run(
        500.0,
        &flat(55.0),
        15.0,
        || {
            let extras = Extras { schedule: Some(schedule.clone()), ..Extras::default() };
            drive(PATTERN, 100.0, Some(100.0), true, 0.0, extras, |_, _| Some(0.0))
        },
        |run| {
            // For each "and": its verdict, against the quarter after it.
            let mut after: Vec<f64> = run
                .verdicts
                .iter()
                .filter(|(_, id)| id % 2 == 1 && *id < 22)
                .map(|&(at, id)| {
                    let next_quarter = run.base_ns + (id as u64 / 2 + 1) * 500_000_000;
                    (at as f64 - next_quarter as f64) / 1e6
                })
                .collect();
            after.sort_by(f64::total_cmp);
            if after.len() < 6 {
                return Err(format!("too few verdicts on the \"and\": {:?}", run.verdicts));
            }
            let median = percentile(&after, 0.5);
            if median < 140.0 {
                Ok(())
            } else {
                Err(format!("verdicts on the \"and\" came {median:.1} ms after the next quarter (median), not at its release (~110): {after:?}"))
            }
        },
    );
}

/// A close holds every tick wave3's held: on a 110 ms rig with that stored,
/// eighths at 140 BPM, a close 150 ms after the last tick finds that tick
/// released (at +110) and still waiting to be paired (until +175). It is
/// paired first, with the note that has arrived (at +105), into the
/// segment that closes; and no stray one-note segment opens after it (a
/// second close 500 ms later finds nothing to close): every note the loop
/// paired is in the segment that closed. (Every note 5 ms early, so it has
/// arrived by the release on any loop; wave3 pairs fewer of them on this
/// rig, but every one it pairs is in the closed segment too.) For each of
/// the three closes.
fn a_close_keeps_the_ticks_waiting(kind: Close, reason: SegmentEndReason) {
    const PATTERN: Pattern = Pattern { name: "e140", bpm: 140.0, click: 2, played: TWO, quarters: 12 };
    on_a_clean_run(
        60_000.0 / 140.0,
        &flat(65.0),
        15.0,
        || {
            let extras = Extras { close: Some((kind, 150.0)), ..Extras::default() };
            drive(PATTERN, 110.0, Some(110.0), true, 0.0, extras, |_, _| Some(-5.0))
        },
        |run| {
            let paired = run.outcomes.iter().filter(|o| o.own || o.other).count() as u32;
            let last_paired = run.outcomes.last().is_some_and(|o| o.own);
            if run.segments.len() == 1 && run.segments[0] == (reason, paired) && paired > 0 && last_paired {
                Ok(())
            } else {
                Err(format!(
                    "{kind:?}: {paired} notes paired (the last one: {last_paired}); segments closed: {:?} (want one {reason:?} holding every one)",
                    run.segments
                ))
            }
        },
    );
}

#[test]
fn a_close_keeps_the_ticks_waiting_to_be_paired() {
    a_close_keeps_the_ticks_waiting(Close::User, SegmentEndReason::UserStopped);
}

#[test]
fn a_settings_change_keeps_the_ticks_waiting_to_be_paired() {
    a_close_keeps_the_ticks_waiting(Close::Settings, SegmentEndReason::SettingsChange);
}

#[test]
fn a_listen_demo_keeps_the_ticks_waiting_to_be_paired() {
    a_close_keeps_the_ticks_waiting(Close::Demo, SegmentEndReason::UserStopped);
}

/// A close and a stop in the same pass, with a tick waiting to be paired: a
/// Take on a 110 ms rig with that stored, the coach's close and the stop
/// 150 ms after the last tick. The closed segment (with every paired note)
/// and the Take's grade must both be there; wave3 handled such a close
/// before the stop's last pass, and so must this.
#[test]
fn a_close_with_the_stop_is_not_lost() {
    const PATTERN: Pattern = Pattern { name: "e140", bpm: 140.0, click: 2, played: TWO, quarters: 12 };
    let schedule = ScoreSchedule {
        onsets: (0..24)
            .map(|i| ExpectedOnset { id: i, beat: i as f64 * 0.5, note_ids: vec![i], soft: false, accent: false })
            .collect(),
        length_beats: 12.0,
        loops: false,
    };
    on_a_clean_run(
        60_000.0 / 140.0,
        &flat(65.0),
        15.0,
        || {
            let extras = Extras {
                close: Some((Close::User, 150.0)),
                stop_with_close: true,
                schedule: Some(schedule.clone()),
                ..Extras::default()
            };
            drive(PATTERN, 110.0, Some(110.0), true, 0.0, extras, |_, _| Some(-5.0))
        },
        |run| {
            let paired = run.outcomes.iter().filter(|o| o.own || o.other).count() as u32;
            let closed: Vec<_> = run.segments.iter().filter(|(r, _)| *r == SegmentEndReason::UserStopped).collect();
            if closed.len() == 1 && closed[0].1 == paired && paired > 0 && run.graded {
                Ok(())
            } else {
                Err(format!(
                    "close with the stop: {paired} notes paired; segments closed: {:?}; Take graded: {}",
                    run.segments, run.graded
                ))
            }
        },
    );
}

/// The stop flushes both queues: sixteenths at 140 BPM (107 ms) on a 110 ms
/// rig with that stored, the stop 60 ms after the last tick. The last tick
/// is still held (released at +110), the one before is released and waiting
/// to be paired (until +68). Both are scored at the stop, every tick has its
/// feedback, and every note but the last (it reaches the loop at +105,
/// after the stop) is paired with its own tick.
#[test]
fn the_stop_flushes_both_queues() {
    const PATTERN: Pattern = Pattern { name: "s140", bpm: 140.0, click: 4, played: FOUR, quarters: 10 };
    on_a_clean_run(
        60_000.0 / 140.0,
        &flat(65.0),
        15.0,
        || {
            let extras = Extras { stop_after_ms: Some(60.0), ..Extras::default() };
            drive(PATTERN, 110.0, Some(110.0), true, 0.0, extras, |_, _| Some(-5.0))
        },
        |run| {
            let ticks = PATTERN.quarters as usize * PATTERN.click as usize;
            if run.classifications.len() != ticks {
                return Err(format!("{} ticks scored of {ticks}", run.classifications.len()));
            }
            let (paired, played) = own_paired(run, GRACE_QUARTERS, 1);
            if paired * 10 < played * 9 {
                return Err(format!("{paired} of {played} notes paired before a stop"));
            }
            let second_last = {
                let mut v: Vec<(&Note, &NoteOutcome)> = run.notes.iter().zip(&run.outcomes).collect();
                v.sort_by_key(|(n, _)| n.position_ns);
                v.len().checked_sub(2).map(|i| v[i].1.own)
            };
            if second_last != Some(true) {
                return Err("the note waiting to be paired at the stop was lost".into());
            }
            Ok(())
        },
    );
}

/// A stored figure the rig no longer has (110 stored, the rig is 45 now)
/// stops holding the pairing once sixteen real notes say so: the wait comes
/// down to what `running + 20` (65 ms) says, 20 ms; before them it is the
/// stored figure's, 65 (no earlier: the cache's seed entries are not the
/// rig's, so not one tick of quarters 4 to 18 waits under 40). One the rig
/// has outgrown (45 stored, the rig is 110) is never raised.
#[test]
fn a_stale_stored_lag_stops_delaying_a_rig_that_has_become_fast() {
    const PATTERN: Pattern = Pattern { name: "q120", bpm: 120.0, click: 1, played: ONE, quarters: 30 };
    let base_ms = tempo_aware_window_ms(500.0) + 30.0;
    let waits = |run: &Run, from_q: u64, to_q: u64| -> Vec<f64> {
        let quarter_ns = 500_000_000u64;
        let mut rel: Vec<f64> = run
            .releases
            .iter()
            .filter(|&&(at, _)| ((at - run.first_tick_ns) / quarter_ns) >= from_q && ((at - run.first_tick_ns) / quarter_ns) < to_q)
            .map(|&(_, r)| r as f64 / 1e6 - base_ms)
            .collect();
        rel.sort_by(f64::total_cmp);
        rel
    };
    on_a_clean_run(
        500.0,
        &flat(65.0),
        15.0,
        || drive(PATTERN, 45.0, Some(110.0), true, 0.0, Extras::default(), |_, _| Some(0.0)),
        |high| {
            // Past the grace and 16 notes (quarter 20), and a margin.
            let late_on = percentile(&waits(high, 22, 30), 0.5);
            let early = waits(high, 4, 19);
            let lowered_early = early.iter().filter(|&&w| w < 40.0).count();
            if (15.0..35.0).contains(&late_on) && lowered_early <= 1 && percentile(&early, 0.5) >= 55.0 {
                Ok(())
            } else {
                Err(format!(
                    "stale high: waits in quarters 4-18 {early:?} ({lowered_early} under 40 ms), median from quarter 22 {late_on:.1} ms; want ~65 throughout, then ~20"
                ))
            }
        },
    );
    on_a_clean_run(
        500.0,
        &flat(0.0),
        15.0,
        || drive(PATTERN, 110.0, Some(45.0), true, 0.0, Extras::default(), |_, _| Some(0.0)),
        |low| {
            let never_raised = percentile(&waits(low, 4, 30), 0.5);
            if never_raised < 12.0 {
                Ok(())
            } else {
                Err(format!("stale low: pairing wait {never_raised:.1} ms; want ~0"))
            }
        },
    );
}

/// A tick logged before a close but not yet released pairs at its release
/// from then on, as wave3 paired it: the coach reads what the stop left a
/// fixed 100 ms after it (`useSegmentCoach`). On a 150 ms rig with that
/// stored (a wait of 105 ms), quarters at 120 BPM, the close 50 ms after
/// the last tick: that tick is released at +110 and must be paired then,
/// within 100 ms of the close (at +150), not at +215.
#[test]
fn a_tick_logged_before_a_close_pairs_at_its_release() {
    const PATTERN: Pattern = Pattern { name: "q120", bpm: 120.0, click: 1, played: ONE, quarters: 10 };
    on_a_clean_run(
        500.0,
        &flat(105.0),
        15.0,
        || {
            let extras = Extras { close: Some((Close::User, 50.0)), ..Extras::default() };
            drive(PATTERN, 150.0, Some(150.0), true, 0.0, extras, |_, _| Some(-20.0))
        },
        |run| {
            let last = run.releases.iter().max_by_key(|(at, _)| *at).map(|&(_, r)| r as f64 / 1e6);
            match last {
                Some(r) if r <= 150.0 => Ok(()),
                other => Err(format!("the last tick, logged before the close (at +50), was paired at {other:?} ms; want within 100 ms of the close")),
            }
        },
    );
}

/// A guitar that comes in after the grace on the slowest rig honoured: 150
/// ms stored (a wait of 105 ms), quarters at 80 BPM, nothing played until
/// quarter 6. The wait applies from the first acoustic onset heard, so
/// every note from the second on keeps its own tick. The FIRST note does
/// not: it reaches the loop at +150, and its tick, released at +110 with
/// nothing yet heard to say a rig is playing, was paired without it.
#[test]
fn a_guitar_entering_late_on_a_slow_rig_keeps_its_ticks_from_the_second_note() {
    const PATTERN: Pattern = Pattern { name: "q80", bpm: 80.0, click: 1, played: ONE, quarters: 16 };
    on_a_clean_run(
        750.0,
        &flat(105.0),
        15.0,
        || drive(PATTERN, 150.0, Some(150.0), true, 0.0, Extras::default(), |q, _| (q >= 6).then_some(0.0)),
        |run| {
            let mut by_time: Vec<(&Note, &NoteOutcome)> = run.notes.iter().zip(&run.outcomes).collect();
            by_time.sort_by_key(|(n, _)| n.position_ns);
            let first = by_time.first().map(|(_, o)| o.own);
            let rest: Vec<bool> = by_time.iter().skip(1).map(|(_, o)| o.own).collect();
            if rest.iter().all(|&own| own) && first == Some(false) {
                Ok(())
            } else {
                Err(format!("entering late on a 150 ms rig: first note paired {first:?} (expected: lost), the rest {rest:?} (expected: all paired)"))
            }
        },
    );
}

/// A MIDI instrument the microphone also hears: each note is a MIDI onset
/// on the click and an acoustic twin 30 ms later, half the onsets heard.
/// Half is not a majority: the wait stays off, as for any MIDI session
/// (stored 75, which would make it 30 ms), and every tick is paired when it
/// always was.
#[test]
fn a_midi_instrument_with_an_audible_twin_keeps_todays_wait() {
    const PATTERN: Pattern = Pattern { name: "q120", bpm: 120.0, click: 1, played: ONE, quarters: 16 };
    let expected_ms = tempo_aware_window_ms(500.0) + 30.0;
    on_a_clean_run(
        500.0,
        &flat(0.0),
        15.0,
        || {
            let mut extras = Extras::default();
            let base = now_ns() + 200_000_000;
            for q in 0..16u64 {
                extras.extra_onsets.push(acoustic_onset(base + q * 500_000_000 + 30_000_000));
            }
            drive(PATTERN, 0.0, Some(75.0), false, 0.0, extras, |_, _| Some(0.0))
        },
        |run| {
            let mut rel: Vec<f64> = run.releases.iter().map(|&(_, r)| r as f64 / 1e6).collect();
            rel.sort_by(f64::total_cmp);
            if rel.len() >= 12 && rel[rel.len() * 9 / 10] < expected_ms + 15.0 {
                Ok(())
            } else {
                Err(format!("a MIDI instrument with an audible twin waited: pairing times {rel:?} ms after the tick; want ~{expected_ms}"))
            }
        },
    );
}
