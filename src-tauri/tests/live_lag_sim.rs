//! Simulation: how long the live loop waits for a note before it scores a
//! tick, on rigs of every lag (Personal board card #158).
//!
//! The live analysis loop (`TimingAnalyzer::start`, `timing.rs`) holds each
//! tick until `tick + window + 30 ms` (plus, since #158, what a stored lag
//! over 30 ms says the rig is behind) and then pairs it with the nearest
//! note inside the window of `tick + calibration`. A note's stamp is the
//! moment it was played plus the rig's whole lag, so on a slow rig a late
//! note can reach the loop after its tick has been scored without it.
//!
//! Everything here drives the REAL loop, on its own thread, in REAL time:
//! each tick is put in the beat log at its own time, as the engine does, and
//! each note in the onset log at its stamp, as the detector does. A timeline
//! laid out in the past (as the density-cap tests in `timing.rs` do) would
//! have every deadline already met and say nothing about this one.
//!
//! What is modelled: the player. Each tick of the click gets one note,
//! played `lean + sd * N(0, 1)` ms after it, stamped the rig's lag after
//! that, its attack 24.5 ms before the stamp (an acoustic note). The click
//! is the grid the player plays (quarters, eighths or sixteenths), so the
//! notes are all on real ticks; [`a_slow_rig_with_a_stored_lag_keeps_its_late_notes`]
//! covers invented (virtual) ticks.
//!
//! Real time on a busy machine: a driver that wakes late puts a note in late,
//! and a starved loop releases a tick late. Both are measured per cell (the
//! table's `push>5` and `rel` columns) rather than assumed away. Seeded, so
//! two runs differ only by scheduling.
//!
//! `cargo test --release --test live_lag_sim -- --ignored --nocapture`
//! prints the table; `LAG_SIM_OUT=<file>` writes it there too,
//! `LAG_SIM_JOBS` sets how many cells run at once (48), `LAG_SIM_RETRIES`
//! how often a cell the driver was late in is run again (4), `LAG_SIM_ONLY`
//! which cells run (`player/lag/pattern/stored;...`, all by default). The two tests that
//! are not ignored are short and always run.

use std::sync::mpsc;
use std::sync::{Arc, Mutex};
use std::time::Duration;

use yames_lib::instrument::Instrument;
use yames_lib::onset::Onset;
use yames_lib::probe::now_ns;
use yames_lib::session::CoachMode;
use yames_lib::session_log::{Classification, MatchReason, Xorshift64};
use yames_lib::timing::{create_beat_log, tempo_aware_window_ms, BeatTick, TimingAnalyzer};

const DETECTOR_DELAY_NS: u64 = 24_500_000;
/// The first four quarters are the loop's warm-up grace: never scored.
const GRACE_QUARTERS: u32 = 4;

#[derive(Clone, Copy, Debug)]
struct Player {
    name: &'static str,
    lean_ms: f64,
    sd_ms: f64,
}

const PLAYERS: [Player; 4] = [
    Player { name: "tight", lean_ms: 0.0, sd_ms: 8.0 },
    Player { name: "ordinary", lean_ms: 0.0, sd_ms: 15.0 },
    Player { name: "loose", lean_ms: 0.0, sd_ms: 25.0 },
    Player { name: "loose+10", lean_ms: 10.0, sd_ms: 30.0 },
];

#[derive(Clone, Copy, Debug)]
struct Pattern {
    name: &'static str,
    bpm: f64,
    divisor: u8,
    quarters: u32,
}

const PATTERNS: [Pattern; 7] = [
    Pattern { name: "q80", bpm: 80.0, divisor: 1, quarters: 52 },
    Pattern { name: "q110", bpm: 110.0, divisor: 1, quarters: 52 },
    Pattern { name: "q140", bpm: 140.0, divisor: 1, quarters: 52 },
    Pattern { name: "e80", bpm: 80.0, divisor: 2, quarters: 28 },
    Pattern { name: "e110", bpm: 110.0, divisor: 2, quarters: 28 },
    Pattern { name: "e140", bpm: 140.0, divisor: 2, quarters: 28 },
    Pattern { name: "s100", bpm: 100.0, divisor: 4, quarters: 16 },
];

const LAGS_MS: [f64; 8] = [30.0, 45.0, 60.0, 85.0, 100.0, 110.0, 130.0, 150.0];

#[derive(Clone, Copy, Debug, PartialEq)]
enum Stored {
    Exact,
    High10,
    Low10,
    Absent,
}

impl Stored {
    fn figure(self, lag_ms: f64) -> Option<f64> {
        match self {
            Stored::Exact => Some(lag_ms),
            Stored::High10 => Some(lag_ms + 10.0),
            Stored::Low10 => Some(lag_ms - 10.0),
            Stored::Absent => None,
        }
    }
    fn name(self) -> &'static str {
        match self {
            Stored::Exact => "exact",
            Stored::High10 => "+10",
            Stored::Low10 => "-10",
            Stored::Absent => "none",
        }
    }
}

const STORED: [Stored; 4] = [Stored::Exact, Stored::High10, Stored::Low10, Stored::Absent];

/// One note the simulated player played.
#[derive(Clone, Debug)]
struct Note {
    quarter: u32,
    tick_ns: u64,
    /// When it was played: `tick + d`.
    played_ns: u64,
    stamp_ns: u64,
    /// Late (+) or early (-) of its tick, ms.
    d_ms: f64,
}

/// A note as the run left it.
#[derive(Clone, Debug, Default)]
struct NoteOutcome {
    paired: bool,
    /// The scored tick's feedback had this note's tick: its calibration and
    /// window, to say whether the note was inside the window.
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

struct Run {
    notes: Vec<Note>,
    outcomes: Vec<NoteOutcome>,
    /// `feedback - tick` of every scored tick, ns: when the loop let it go.
    releases_ns: Vec<u64>,
    /// How late the driver put events in, ns.
    push_late_ns: Vec<u64>,
    /// The note's own tick's matching window, ms.
    window_ms: f64,
    /// Every scored tick's classification, in order.
    classifications: Vec<String>,
    /// The quarter (from 0) the loop first went from active to resting on.
    rested_on_quarter: Option<u32>,
    /// Every activity transition, and the quarter it was on.
    transitions: Vec<(String, u32)>,
}

/// Drive the real loop with `notes` on a click of `pattern`, each tick and
/// each note put in at its own time. `played(quarter, slot) -> Option<d_ms>`
/// says whether a note is played on that tick, and how late.
fn drive(
    pattern: Pattern,
    lag_ms: f64,
    stored_ms: Option<f64>,
    acoustic: bool,
    mut played: impl FnMut(u32, u8) -> Option<f64>,
) -> Run {
    let quarter_ms = 60_000.0 / pattern.bpm;
    let quarter_ns = (quarter_ms * 1e6) as u64;
    let click = pattern.divisor.max(1);
    let step_ns = quarter_ns / click as u64;
    let lag_ns = (lag_ms * 1e6) as u64;

    let beat_log = create_beat_log();
    let mut analyzer = TimingAnalyzer::new(beat_log.clone());
    let feedback: Arc<Mutex<Vec<Feedback>>> = Arc::new(Mutex::new(Vec::new()));
    let seen = feedback.clone();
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
        |_seg, _emit_ui| {},
        |_| {},
        |_| {},
        |_| {},
    );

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
        for s in 0..click {
            let ts = base_ns + q as u64 * quarter_ns + s as u64 * step_ns;
            ticks.push(BeatTick {
                song_position: None,
                ts_ns: ts,
                beat_index: q,
                is_downbeat: s == 0 && q % 4 == 0,
                expected_interval_ms: quarter_ms,
                subdivision_index: s,
                subdivision_total: click,
                beats_per_bar: 4,
                bar_beat: q % 4,
            });
            if let Some(d_ms) = played(q, s) {
                let played_ns = (ts as i64 + (d_ms * 1e6) as i64) as u64;
                notes.push(Note {
                    quarter: q,
                    tick_ns: ts,
                    played_ns,
                    stamp_ns: played_ns + lag_ns,
                    d_ms,
                });
            }
        }
    }
    // The telemetry indexes onsets in the order they reach the loop.
    notes.sort_by_key(|n| n.stamp_ns);

    // Events in time order: a tick at its time, a note at its stamp.
    enum Ev {
        Tick(usize),
        Note(usize),
    }
    let mut events: Vec<(u64, Ev)> = ticks
        .iter()
        .enumerate()
        .map(|(i, t)| (t.ts_ns, Ev::Tick(i)))
        .chain(notes.iter().enumerate().map(|(i, n)| (n.stamp_ns, Ev::Note(i))))
        .collect();
    events.sort_by_key(|(t, _)| *t);

    let mut push_late_ns = Vec::with_capacity(events.len());
    for (at, ev) in &events {
        wait_until(*at);
        push_late_ns.push(now_ns().saturating_sub(*at));
        match ev {
            Ev::Tick(i) => beat_log.lock().unwrap().push_back(ticks[*i].clone()),
            Ev::Note(i) => {
                let n = &notes[*i];
                analyzer.log_onset(Onset {
                    rhythm_ts_ns: acoustic.then(|| n.stamp_ns - DETECTOR_DELAY_NS),
                    ts_ns: n.stamp_ns,
                    amplitude: 0.6,
                    centroid: 900.0,
                    confidence: 1.0,
                });
            }
        }
    }
    // Every tick released on its own deadline (the longest wait there is
    // is 80 + 30 + 120 ms), not by the stop's flush.
    let last = events.last().map_or(base_ns, |(t, _)| *t);
    wait_until(last + 400_000_000);
    analyzer.stop();
    let tel = analyzer.drain_telemetry();
    let feedback = feedback.lock().unwrap().clone();

    assert_eq!(tel.detected_onsets.len(), notes.len(), "the loop did not see every note");
    assert_eq!(tel.matches.len(), tel.expected_beats.len(), "one match per expected beat");

    let tick_of_wall = |wall_ms: u64| -> u64 {
        // The tick nearest that wall time.
        let mono = mono0_ns as i128 + (wall_ms as i128 - wall0_ms as i128) * 1_000_000;
        ticks
            .iter()
            .min_by_key(|t| (t.ts_ns as i128 - mono).unsigned_abs())
            .map(|t| t.ts_ns)
            .unwrap()
    };

    let rested_on_quarter = tel
        .activity_transitions
        .iter()
        .find(|t| t.transition == "active→resting")
        .map(|t| ((tick_of_wall(t.timestamp_ms) - base_ns) / quarter_ns) as u32);
    let transitions: Vec<(String, u32)> = tel
        .activity_transitions
        .iter()
        .map(|t| (t.transition.clone(), ((tick_of_wall(t.timestamp_ms).saturating_sub(base_ns)) / quarter_ns) as u32))
        .collect();
    let mut outcomes = vec![NoteOutcome::default(); notes.len()];
    let mut releases_ns = Vec::new();
    let mut fb_iter = feedback.iter();
    for (beat, m) in tel.expected_beats.iter().zip(&tel.matches) {
        // A note over the density cap gets a match and no feedback.
        let capped = m.classification == Classification::Skipped && m.reason == MatchReason::InsideWindow;
        if capped {
            continue;
        }
        let fb = fb_iter.next().expect("a feedback per scored tick");
        assert_eq!(fb.beat_index, m.beat_index, "feedback and matches out of step");
        let tick_ns = tick_of_wall(beat.timestamp_ms);
        releases_ns.push(fb.at_ns.saturating_sub(tick_ns));
        // The note of this tick, paired or not, gets the tick's calibration.
        for (n, o) in notes.iter().zip(outcomes.iter_mut()) {
            if n.tick_ns == tick_ns {
                o.calibration_ms = Some(fb.calibration_ms);
            }
        }
        if let Some(&i) = m.onset_indices.first() {
            let o = &mut outcomes[i as usize];
            o.paired = true;
            o.deviation_ms = Some(fb.deviation_ms);
            o.verdict_ns = Some(fb.at_ns);
        }
    }
    Run {
        notes,
        outcomes,
        releases_ns,
        push_late_ns,
        window_ms: tempo_aware_window_ms(quarter_ms / click as f64),
        classifications: feedback.iter().map(|f| f.classification.clone()).collect(),
        rested_on_quarter,
        transitions,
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

#[derive(Clone, Debug)]
struct CellResult {
    player: &'static str,
    lag_ms: f64,
    pattern: &'static str,
    stored: &'static str,
    played: usize,
    paired: usize,
    /// Not paired, though `stamp - (tick + calibration)` was inside the
    /// window: the loss this card is about.
    missed_inside: usize,
    dev: [f64; 3],
    verdict: [f64; 2],
    release_med_ms: f64,
    release_p95_ms: f64,
    push_late_over_5ms: usize,
    attempts: u32,
    push_late_max_ms: f64,
}

fn run_cell_once(player: Player, lag_ms: f64, pattern: Pattern, stored: Stored, seed: u64) -> CellResult {
    let mut rng = Xorshift64::new(seed);
    for _ in 0..8 {
        rng.next_u64();
    }
    let run = drive(pattern, lag_ms, stored.figure(lag_ms), true, |_, _| {
        Some(player.lean_ms + player.sd_ms * rng.next_gauss() as f64)
    });
    let mut played = 0;
    let mut paired = 0;
    let mut missed_inside = 0;
    let mut devs = Vec::new();
    let mut verdicts = Vec::new();
    for (n, o) in run.notes.iter().zip(&run.outcomes) {
        if n.quarter < GRACE_QUARTERS {
            continue;
        }
        played += 1;
        if o.paired {
            paired += 1;
            devs.push(o.deviation_ms.unwrap());
            verdicts.push((o.verdict_ns.unwrap() as f64 - n.played_ns as f64) / 1e6);
        } else if let Some(cal) = o.calibration_ms {
            let off = (n.stamp_ns as f64 - n.tick_ns as f64) / 1e6 - cal;
            if off.abs() < run.window_ms {
                missed_inside += 1;
            }
        }
    }
    devs.sort_by(f64::total_cmp);
    verdicts.sort_by(f64::total_cmp);
    let mut rel: Vec<f64> = run.releases_ns.iter().map(|&r| r as f64 / 1e6).collect();
    rel.sort_by(f64::total_cmp);
    let late: Vec<f64> = run.push_late_ns.iter().map(|&l| l as f64 / 1e6).collect();
    CellResult {
        player: player.name,
        lag_ms,
        pattern: pattern.name,
        stored: stored.name(),
        played,
        paired,
        missed_inside,
        dev: [percentile(&devs, 0.1), percentile(&devs, 0.5), percentile(&devs, 0.9)],
        verdict: [percentile(&verdicts, 0.5), percentile(&verdicts, 0.95)],
        release_med_ms: percentile(&rel, 0.5),
        release_p95_ms: percentile(&rel, 0.95),
        push_late_over_5ms: late.iter().filter(|&&l| l > 5.0).count(),
        push_late_max_ms: late.iter().copied().fold(0.0, f64::max),
        attempts: 1,
    }
}

/// [`run_cell_once`] again, the same notes, while the driver put a tick or
/// a note in more than 5 ms late (a busy machine: a note put in late is a
/// slower rig than the cell says), up to `LAG_SIM_RETRIES` (4) times in
/// all. The cleanest attempt is kept, and the table says how clean it was.
fn run_cell(player: Player, lag_ms: f64, pattern: Pattern, stored: Stored, seed: u64) -> CellResult {
    let tries: u32 = std::env::var("LAG_SIM_RETRIES").ok().and_then(|s| s.parse().ok()).unwrap_or(4);
    let mut best: Option<CellResult> = None;
    for attempt in 1..=tries.max(1) {
        let mut r = run_cell_once(player, lag_ms, pattern, stored, seed);
        r.attempts = attempt;
        let clean = r.push_late_over_5ms == 0;
        let better = best
            .as_ref()
            .is_none_or(|b| (r.push_late_over_5ms, r.push_late_max_ms) < (b.push_late_over_5ms, b.push_late_max_ms));
        if better {
            best = Some(r);
        }
        if clean {
            break;
        }
    }
    best.unwrap()
}

/// The whole table, before and after alike (the loop under test is
/// whichever the crate was built with). Slow: about 5 h of music, run 48
/// cells at a time.
#[test]
#[ignore]
fn live_lag_table() {
    let jobs: usize = std::env::var("LAG_SIM_JOBS").ok().and_then(|s| s.parse().ok()).unwrap_or(48);
    let mut cells = Vec::new();
    for (pi, &player) in PLAYERS.iter().enumerate() {
        for &lag in &LAGS_MS {
            for &pattern in &PATTERNS {
                for &stored in &STORED {
                    // The same notes for a player and pattern whatever the
                    // rig and the stored figure: the cells differ only by
                    // what is being compared.
                    let notes_seed = 0x5EED_0000 + (pi as u64) * 1000 + pattern.bpm as u64 * 10 + pattern.divisor as u64;
                    cells.push((player, lag, pattern, stored, notes_seed));
                }
            }
        }
    }
    // `LAG_SIM_ONLY=player/lag/pattern/stored;...` runs those cells alone
    // (a cell the driver was late in, again on a quieter machine).
    if let Ok(only) = std::env::var("LAG_SIM_ONLY") {
        let wanted: Vec<String> = only.split(';').map(|c| c.trim().to_string()).filter(|c| !c.is_empty()).collect();
        cells.retain(|(p, lag, pat, st, _)| wanted.contains(&format!("{}/{}/{}/{}", p.name, lag, pat.name, st.name())));
    }
    // Longest first, so the pool ends together.
    cells.sort_by(|a, b| {
        let len = |p: &Pattern| p.quarters as f64 * 60.0 / p.bpm;
        len(&b.2).total_cmp(&len(&a.2))
    });
    let queue = Arc::new(Mutex::new(cells.into_iter().enumerate().collect::<Vec<_>>()));
    let (tx, rx) = mpsc::channel::<(usize, CellResult)>();
    let mut handles = Vec::new();
    for _ in 0..jobs {
        let queue = queue.clone();
        let tx = tx.clone();
        handles.push(std::thread::spawn(move || loop {
            let Some((i, (player, lag, pattern, stored, s))) = queue.lock().unwrap().pop() else { return };
            let r = run_cell(player, lag, pattern, stored, s);
            let _ = tx.send((i, r));
        }));
    }
    drop(tx);
    let mut results: Vec<(usize, CellResult)> = rx.iter().collect();
    for h in handles {
        h.join().unwrap();
    }
    results.sort_by(|a, b| {
        let key = |r: &CellResult| {
            (
                PLAYERS.iter().position(|p| p.name == r.player).unwrap(),
                (r.lag_ms * 10.0) as i64,
                PATTERNS.iter().position(|p| p.name == r.pattern).unwrap(),
                STORED.iter().position(|s| s.name() == r.stored).unwrap(),
            )
        };
        key(&a.1).cmp(&key(&b.1))
    });

    let mut out = String::new();
    out.push_str(
        "player\tlag\tpattern\tstored\tplayed\tpaired\tmissed_in_window\tdev_p10\tdev_p50\tdev_p90\tverdict_p50\tverdict_p95\trelease_p50\trelease_p95\tpush>5\tpush_max\tattempts\n",
    );
    for (_, r) in &results {
        out.push_str(&format!(
            "{}\t{}\t{}\t{}\t{}\t{}\t{}\t{:.1}\t{:.1}\t{:.1}\t{:.1}\t{:.1}\t{:.1}\t{:.1}\t{}\t{:.1}\t{}\n",
            r.player,
            r.lag_ms,
            r.pattern,
            r.stored,
            r.played,
            r.paired,
            r.missed_inside,
            r.dev[0],
            r.dev[1],
            r.dev[2],
            r.verdict[0],
            r.verdict[1],
            r.release_med_ms,
            r.release_p95_ms,
            r.push_late_over_5ms,
            r.push_late_max_ms,
            r.attempts,
        ));
    }
    print!("{out}");
    if let Ok(path) = std::env::var("LAG_SIM_OUT") {
        std::fs::write(path, &out).unwrap();
    }
}

// ── Always on ────────────────────────────────────────────────────────

/// A 100 ms rig with that lag stored, a player 25 ms late on every note,
/// sixteenths over a quarter click at 90 BPM (so three in four ticks are
/// ones the loop invents). Each note reaches the loop 125 ms after its tick;
/// the window of `tick + calibration` takes it, but a loop that lets the
/// tick go at `tick + 80 + 30` has scored it 15 ms before. With the wait
/// following the stored lag the tick is held to `tick + 80 + 100`.
///
/// Fails without the fix whatever the load: a late driver or a starved
/// loop can only make a note later still. With it there are 55 ms to spare.
#[test]
fn a_slow_rig_with_a_stored_lag_keeps_its_late_notes() {
    let pattern = Pattern { name: "s90", bpm: 90.0, divisor: 1, quarters: 16 };
    // The click is quarters; the player plays sixteenths.
    let run = drive_sixteenths_over_quarters(pattern, 100.0, Some(100.0), 25.0);
    let (mut real, mut real_paired, mut invented, mut invented_paired) = (0, 0, 0, 0);
    for (n, o) in run.0.iter().zip(&run.1) {
        // Past the grace, and past the first two quarters after it, which
        // is how long the grid takes to lock sixteenths.
        if n.quarter < GRACE_QUARTERS + 2 {
            continue;
        }
        if n.slot == 0 {
            real += 1;
            real_paired += o.paired as usize;
        } else {
            invented += 1;
            invented_paired += o.paired as usize;
        }
    }
    assert!(
        real_paired * 10 >= real * 9,
        "notes on real ticks lost on a slow rig with a stored lag: {real_paired} of {real} paired"
    );
    assert!(
        invented_paired * 10 >= invented * 9,
        "notes on invented ticks lost on a slow rig with a stored lag: {invented_paired} of {invented} paired"
    );
}

struct SlotNote {
    quarter: u32,
    slot: u8,
}

/// Sixteenths over a quarter click, every note `late_ms` late, in real
/// time. Returns each note and whether it was paired.
fn drive_sixteenths_over_quarters(
    pattern: Pattern,
    lag_ms: f64,
    stored_ms: Option<f64>,
    late_ms: f64,
) -> (Vec<SlotNote>, Vec<NoteOutcome>) {
    let quarter_ms = 60_000.0 / pattern.bpm;
    let quarter_ns = (quarter_ms * 1e6) as u64;
    let step_ns = quarter_ns / 4;
    let lag_ns = (lag_ms * 1e6) as u64;
    let late_ns = (late_ms * 1e6) as u64;

    let beat_log = create_beat_log();
    let mut analyzer = TimingAnalyzer::new(beat_log.clone());
    analyzer.start(
        Instrument::ElectricGuitar.profile(),
        "sim".to_string(),
        None,
        stored_ms,
        CoachMode::Default,
        |_| {},
        |_seg, _emit_ui| {},
        |_| {},
        |_| {},
        |_| {},
    );
    let base_ns = now_ns() + 200_000_000;
    let mut events: Vec<(u64, Option<usize>)> = Vec::new();
    let mut notes = Vec::new();
    let mut stamps = Vec::new();
    for q in 0..pattern.quarters {
        let anchor = base_ns + q as u64 * quarter_ns;
        events.push((anchor, None));
        for s in 0..4u8 {
            let stamp = anchor + s as u64 * step_ns + late_ns + lag_ns;
            events.push((stamp, Some(notes.len())));
            notes.push(SlotNote { quarter: q, slot: s });
            stamps.push(stamp);
        }
    }
    events.sort_by_key(|e| e.0);
    let mut q_next = 0u32;
    for (at, ev) in &events {
        wait_until(*at);
        match ev {
            None => {
                let q = q_next;
                q_next += 1;
                beat_log.lock().unwrap().push_back(BeatTick {
                    song_position: None,
                    ts_ns: *at,
                    beat_index: q,
                    is_downbeat: q % 4 == 0,
                    expected_interval_ms: quarter_ms,
                    subdivision_index: 0,
                    subdivision_total: 1,
                    beats_per_bar: 4,
                    bar_beat: q % 4,
                });
            }
            Some(i) => analyzer.log_onset(Onset {
                rhythm_ts_ns: Some(stamps[*i] - DETECTOR_DELAY_NS),
                ts_ns: stamps[*i],
                amplitude: 0.6,
                centroid: 900.0,
                confidence: 1.0,
            }),
        }
    }
    wait_until(events.last().unwrap().0 + 400_000_000);
    analyzer.stop();
    let tel = analyzer.drain_telemetry();
    // Onsets reach the loop in stamp order, which is the order pushed.
    let mut outcomes = vec![NoteOutcome::default(); notes.len()];
    for m in &tel.matches {
        if let Some(&i) = m.onset_indices.first() {
            outcomes[i as usize].paired = true;
        }
    }
    (notes, outcomes)
}

/// A fast rig's verdicts are not held a moment longer: with a stored lag of
/// 30 ms (or less, or none) every tick is let go `window + 30 ms` after it,
/// as it always was. So is a MIDI session's whatever is stored: no rig's lag
/// applies to a MIDI note. Measured on the real loop: no tick's feedback may
/// come before that, and the median tick's must come within 10 ms of it (the
/// loop wakes every 5 ms). A wait that moved by 10 ms or more fails it.
///
/// Under load a starved loop is late for reasons of its own (one tick in a
/// dozen 18 ms late was seen on a busy DGX); hence the median, and a run
/// whose median is late is run again, up to five times. Never early: that
/// would be a moved deadline too, and is checked on every run.
#[test]
fn a_fast_rig_is_released_when_it_always_was() {
    for (stored, acoustic) in [(Some(30.0), true), (Some(25.0), true), (None, true), (Some(110.0), false)] {
        let pattern = Pattern { name: "q120", bpm: 120.0, divisor: 1, quarters: 12 };
        // window at 120 BPM quarters: 80 ms (capped); wait 30 ms.
        let expected_ms = tempo_aware_window_ms(500.0) + 30.0;
        let mut last = Vec::new();
        let mut ok = false;
        for _attempt in 0..5 {
            let run = drive(pattern, 30.0, stored, acoustic, |_, _| Some(0.0));
            let rel: Vec<f64> = run.releases_ns.iter().map(|&r| r as f64 / 1e6).collect();
            assert!(rel.len() >= 10, "too few ticks scored: {rel:?}");
            for &r in &rel {
                assert!(r >= expected_ms, "a tick let go early ({r:.1} ms < {expected_ms} ms): {rel:?}");
            }
            let mut sorted = rel.clone();
            sorted.sort_by(f64::total_cmp);
            if sorted[sorted.len() / 2] < expected_ms + 10.0 {
                ok = true;
                break;
            }
            last = rel;
        }
        assert!(
            ok,
            "ticks let go later than window + 30 ms (stored {stored:?}, acoustic {acoustic}): {last:?}"
        );
    }
}

/// The early side, on the slowest rig honoured: 150 ms stored, every note
/// 40 ms early, quarters at 80 BPM. Each note reaches the loop 110 ms after
/// its tick and waits 120 ms there for the tick to be let go (80 + 150). It
/// must still be there: nothing may prune or spend a note before the tick
/// it belongs to has been scored.
#[test]
fn an_early_note_waits_for_its_tick_on_the_slowest_rig() {
    let pattern = Pattern { name: "q80", bpm: 80.0, divisor: 1, quarters: 14 };
    let run = drive(pattern, 150.0, Some(150.0), true, |_, _| Some(-40.0));
    let (mut played, mut paired) = (0, 0);
    for (n, o) in run.notes.iter().zip(&run.outcomes) {
        if n.quarter < GRACE_QUARTERS {
            continue;
        }
        played += 1;
        paired += o.paired as usize;
    }
    assert!(
        paired * 10 >= played * 9,
        "early notes lost before their tick was scored: {paired} of {played} paired"
    );
}

/// A player who stops is let rest when they would on a fast rig. The loop
/// rests after two silent ticks once the last note was scored 500 ms before
/// (`RESTING_DEBOUNCE_MS`), and reads that from when the note was SCORED,
/// which a stored lag holds later. Quarters at 180 BPM (333 ms), the player
/// stops after ten: on a 30 ms rig the second silent tick (quarter 11) is
/// 556 ms after the last note was scored, and the loop rests there; on a
/// 100 ms rig with its lag stored it is 486 ms unless the extra wait is
/// taken back off, and the rest comes a tick late. (100, not 110: over
/// `GRID_LAG_MAX_MS` the grid reads these notes 85 ms after the click,
/// a sixteenth at 180 BPM, and locks sixteenths, before and after alike.)
#[test]
fn a_slow_rig_rests_when_a_fast_one_does() {
    let pattern = Pattern { name: "q180", bpm: 180.0, divisor: 1, quarters: 16 };
    let rested = |lag: f64, stored: Option<f64>| -> Option<u32> {
        // Starvation can only make the rest later (a note scored late reads
        // as less silence): three runs, the earliest kept.
        let mut earliest: Option<u32> = None;
        for _ in 0..3 {
            let run = drive(pattern, lag, stored, true, |q, _| (q < 10).then_some(0.0));
            eprintln!("lag {lag} stored {stored:?}: {:?} {:?}", run.classifications, run.transitions);
            let q = run.rested_on_quarter;
            earliest = match (earliest, q) {
                (Some(e), Some(q)) => Some(e.min(q)),
                (e, q) => e.or(q),
            };
            if earliest == Some(11) {
                break;
            }
        }
        earliest
    };
    let fast = rested(30.0, None);
    assert_eq!(fast, Some(11), "a fast rig rests on the second silent tick");
    assert_eq!(rested(100.0, Some(100.0)), fast, "a slow rig with its lag stored rests later than a fast one");
}
