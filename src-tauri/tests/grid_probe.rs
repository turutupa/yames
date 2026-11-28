//! The rhythm grid, measured: raw lag x tempo x rhythm.
//!
//! `RhythmInference` decides which subdivision a player is on from where
//! their notes fall against the click. Where they fall depends on the rig's
//! lag as much as on the playing, so a change to the inference is only
//! understood once it has been run over the whole range of lags, tempos and
//! rhythms. This probe is that run. It asserts nothing; it writes one line a
//! case, and `scripts/grid-probe-table.py` turns two outputs into a table
//! (`grid-probe-bands.py` into one number a band of lags,
//! `grid-probe-compare.py` into better / same / worse counts).
//!
//!   GRID_PROBE_OUT=<file> cargo test --release --test grid_probe -- --ignored
//!
//! **Raw lag** is `onset.ts_ns - tick.ts_ns` for a note struck exactly on the
//! audible click: aubio's detection delay (24.5 ms), the input buffer and the
//! poll (about 5 ms), the interface's input latency, and whatever of the
//! output latency the engine's tick stamp does not cover. An acoustic rig
//! cannot be under about 30 ms (`score::NOMINAL_LAG_MS`); an ordinary one is
//! 30 to 75.
//!
//! Three layers:
//!   * `ts`: synthetic note times through the real refractory gate and the
//!     inference, wired as the analyzer wires them. Every click, with and
//!     without human jitter.
//!   * `audio`: rendered guitar (the fixtures' synth, and the native pluck
//!     recording) through the real `OnsetCore`, polled as its thread polls
//!     it, with the lock fed back into the detector's refractory.
//!   * `d1`: the three D1 session logs of finding 30, shifted in time.
//!
//! `GRID_PROBE_SHIFT` says how the tree under test hands an acoustic onset
//! to the inference: `none` (the stamp as it is) or `delay` (the stamp minus
//! the detector's own delay, `Onset::rhythm_ts_ns`: what the analyzer hands
//! over since the fix wave).
//!
//! `GRID_PROBE_CAL` gives the run a calibration cache entry, as a session
//! on a rig the player has used before has: `exact` (the cached lag is the
//! rig's raw lag) or a number of ms it is wrong by (`40`, `-30`). Unset: no
//! entry. The cached lag goes through the analyzer's own `GridLag`; the
//! matcher, whose matched notes can make it give the cache up, is
//! modelled here (`Rig::hear`: the median of sixteen, seeded with the cache,
//! of each stamp against the nearest point of the grid in force inside the
//! matcher's window, one note a point, none in the first four beats), since
//! the matcher itself runs only in the live loop. The model is note by note
//! where the loop is tick by tick, so the note at which a cache is given up
//! can be up to a beat from the loop's.
#![allow(dead_code)]

#[path = "pitch_fixtures/synth.rs"]
mod synth;
#[path = "audio_fixtures/signals.rs"]
mod signals;

use std::fmt::Write as _;
use std::path::PathBuf;

use signals::{render, Noise, Note, Pattern, Tone};
use yames_lib::audio_input::RingBuffer;
use yames_lib::instrument::Instrument;
use yames_lib::onset::{Onset, OnsetCore, TempoContext};
use yames_lib::session_log::Xorshift64;
use yames_lib::timing::{tempo_aware_window_ms, BeatTick, GateDecision, GridLag, RefractoryGate, RhythmInference};

const RATE: u32 = 48_000;
const BASE_NS: u64 = 5_000_000_000;
const LEAD_MS: f64 = 1_000.0;
const BARS: u32 = 14;
/// What an on-time note's stamp is late by in the `audio` layer with no
/// interface latency at all (measured: the median the layer reports).
const STAMP_FLOOR_MS: f64 = 24.0;

fn tick(ts_ns: u64, q: u32, s: u8, total: u8, quarter_ms: f64) -> BeatTick {
    BeatTick {
        song_position: None, /*SP*/
        ts_ns,
        beat_index: q,
        is_downbeat: s == 0 && q % 4 == 0,
        expected_interval_ms: quarter_ms,
        subdivision_index: s,
        subdivision_total: total,
        beats_per_bar: 4,
        bar_beat: q % 4,
    }
}

#[derive(Clone, Copy, PartialEq, Debug)]
enum Rhythm {
    Quarters,
    Eighths,
    Triplets,
    Sixteenths,
    Sextuplets,
    ThreeThreeTwo,
    OffbeatEighths,
    Gallop,
    /// A note every two beats.
    HalfNotes,
    /// One note a beat on the second sixteenth: off the beat on purpose.
    ESixteenths,
    /// One note a beat on the second sextuplet.
    SixthOffbeat,
    /// Three bars of quarters, three of sixteenths, eight of quarters: does
    /// the lock follow the player there and back?
    QuartersSixteenthsQuarters,
    /// No grid at all: notes at random gaps. Any lock is a false one.
    /// Its first note is struck on the first click, so at the one raw lag
    /// the grid takes off exactly (the detector's delay, or any lag with a
    /// correct cache) every run starts with a note on the grid: that phase
    /// false-locks more than the others, in every tree.
    Noodle,
    /// The same, starting anywhere in the first beat, sequence `n`: random
    /// playing with no phase the grid can prefer. Not in the first probe's
    /// outputs (`ALL` is what those hold).
    NoodleFree(u8),
}

impl Rhythm {
    const ALL: [Rhythm; 13] = [
        Rhythm::Quarters,
        Rhythm::Eighths,
        Rhythm::Triplets,
        Rhythm::Sixteenths,
        Rhythm::Sextuplets,
        Rhythm::ThreeThreeTwo,
        Rhythm::OffbeatEighths,
        Rhythm::Gallop,
        Rhythm::HalfNotes,
        Rhythm::ESixteenths,
        Rhythm::SixthOffbeat,
        Rhythm::QuartersSixteenthsQuarters,
        Rhythm::Noodle,
    ];

    fn name(self) -> &'static str {
        match self {
            Rhythm::Quarters => "quarters",
            Rhythm::Eighths => "8ths",
            Rhythm::Triplets => "triplets",
            Rhythm::Sixteenths => "16ths",
            Rhythm::Sextuplets => "sextuplets",
            Rhythm::ThreeThreeTwo => "3-3-2",
            Rhythm::OffbeatEighths => "offbeat-8ths",
            Rhythm::Gallop => "gallop",
            Rhythm::HalfNotes => "half-notes",
            Rhythm::ESixteenths => "e-16ths",
            Rhythm::SixthOffbeat => "sixth-offbeat",
            Rhythm::QuartersSixteenthsQuarters => "q-16-q",
            Rhythm::Noodle => "noodle",
            Rhythm::NoodleFree(_) => "noodle-free",
        }
    }

    fn is_noodle(self) -> bool {
        matches!(self, Rhythm::Noodle | Rhythm::NoodleFree(_))
    }

    /// The grid the player is on in bar `bar`.
    fn expected(self, bar: u32) -> u8 {
        match self {
            Rhythm::Quarters | Rhythm::HalfNotes => 1,
            Rhythm::Eighths | Rhythm::ThreeThreeTwo | Rhythm::OffbeatEighths => 2,
            Rhythm::Triplets => 3,
            Rhythm::Sixteenths | Rhythm::Gallop | Rhythm::ESixteenths => 4,
            Rhythm::Sextuplets | Rhythm::SixthOffbeat => 6,
            Rhythm::QuartersSixteenthsQuarters => {
                if (3..6).contains(&bar) { 4 } else { 1 }
            }
            Rhythm::Noodle | Rhythm::NoodleFree(_) => 0,
        }
    }

    /// Note positions of one bar, in beats from its start.
    fn bar(self, bar: u32) -> Vec<f64> {
        let every = |n: u32| (0..4 * n).map(|i| i as f64 / n as f64).collect::<Vec<_>>();
        match self {
            Rhythm::Quarters => every(1),
            Rhythm::Eighths => every(2),
            Rhythm::Triplets => every(3),
            Rhythm::Sixteenths => every(4),
            Rhythm::Sextuplets => every(6),
            Rhythm::ThreeThreeTwo => vec![0.0, 1.5, 3.0],
            Rhythm::OffbeatEighths => vec![0.5, 1.5, 2.5, 3.5],
            Rhythm::Gallop => (0..4).flat_map(|b| [b as f64, b as f64 + 0.5, b as f64 + 0.75]).collect(),
            Rhythm::HalfNotes => vec![0.0, 2.0],
            Rhythm::ESixteenths => (0..4).map(|b| b as f64 + 0.25).collect(),
            Rhythm::SixthOffbeat => (0..4).map(|b| b as f64 + 1.0 / 6.0).collect(),
            Rhythm::QuartersSixteenthsQuarters => every(self.expected(bar) as u32),
            Rhythm::Noodle | Rhythm::NoodleFree(_) => Vec::new(),
        }
    }
}

/// When each note is struck, ms from the first click, with `jitter_ms` of
/// Gaussian spread: a player's hands, not the rig.
fn struck(rhythm: Rhythm, bpm: u32, jitter_ms: f64, seed: u64) -> Vec<f64> {
    let quarter_ms = 60_000.0 / bpm as f64;
    let mut rng = Xorshift64::new(match rhythm {
        Rhythm::NoodleFree(n) => seed ^ (0xF4EE_0000 + n as u64 * 0x9E37),
        _ => seed,
    });
    let mut out = Vec::new();
    if rhythm.is_noodle() {
        // Gaps anywhere from a fast sixteenth to a slow half note.
        let mut t = match rhythm {
            Rhythm::NoodleFree(_) => (rng.next_u64() % 1000) as f64 * quarter_ms / 1000.0,
            _ => 0.0,
        };
        while t < BARS as f64 * 4.0 * quarter_ms {
            out.push(t);
            t += 110.0 + (rng.next_u64() % 890) as f64;
        }
        return out;
    }
    for bar in 0..BARS {
        for beat in rhythm.bar(bar) {
            let nominal = (bar as f64 * 4.0 + beat) * quarter_ms;
            let j = if jitter_ms > 0.0 { rng.next_gauss() as f64 * jitter_ms } else { 0.0 };
            out.push(nominal + j);
        }
    }
    out.sort_by(|a, b| a.total_cmp(b));
    out
}

/// What the inference believed as each quarter went by.
struct Seen {
    /// (locked, divisor) at each quarter's own tick.
    at_quarter: Vec<(bool, u8)>,
    locked: Vec<u8>,
    played: usize,
    heard: usize,
    raw_lags: Vec<f64>,
    /// The note at which a cached lag was given up (`Rig::hear`).
    gave_up_at: Option<usize>,
}

impl Seen {
    fn gave_up(&self) -> String {
        self.gave_up_at.map(|n| format!(" gaveup {n}")).unwrap_or_default()
    }

    /// One cell of the table.
    ///   `C`  the right grid locked, and never a wrong one
    ///   `c`  the right grid at the end, after a wrong one on the way
    ///   `U`  nothing locked (the app scores against the click's own grid)
    ///   `1`..`6`  that wrong grid locked at the end
    /// then the share of the quarters, after the first three bars, on the
    /// right lock and on a wrong one.
    fn cell(&self, rhythm: Rhythm) -> String {
        let Some(&(locked, divisor)) = self.at_quarter.last() else {
            return "?".into();
        };
        let last_bar = (self.at_quarter.len() as u32 - 1) / 4;
        let want = rhythm.expected(last_bar);
        let mut good = 0usize;
        let mut bad = 0usize;
        let mut total = 0usize;
        for (q, &(l, d)) in self.at_quarter.iter().enumerate().skip(12) {
            total += 1;
            let w = rhythm.expected(q as u32 / 4);
            good += usize::from(l && d == w);
            bad += usize::from(l && d != w);
        }
        if rhythm.is_noodle() {
            let verdict = if locked { divisor.to_string() } else { "C".to_string() };
            return format!(
                "{verdict} good {:.2} bad {:.2} locked {:?} heard {}/{} rawlag 0.0{}",
                1.0 - bad as f64 / total.max(1) as f64,
                bad as f64 / total.max(1) as f64,
                self.locked,
                self.heard,
                self.played,
                self.gave_up(),
            );
        }
        let ever_wrong = bad > 0
            || (rhythm != Rhythm::QuartersSixteenthsQuarters && self.locked.iter().any(|&d| d != want));
        let verdict = match (locked, divisor == want, ever_wrong) {
            (false, _, _) => "U".to_string(),
            (true, true, false) => "C".to_string(),
            (true, true, true) => "c".to_string(),
            (true, false, _) => divisor.to_string(),
        };
        let mut lags = self.raw_lags.clone();
        lags.sort_by(|a, b| a.total_cmp(b));
        let median = lags.get(lags.len() / 2).copied().unwrap_or(f64::NAN);
        format!(
            "{verdict} good {:.2} bad {:.2} locked {:?} heard {}/{} rawlag {:.1}{}",
            good as f64 / total.max(1) as f64,
            bad as f64 / total.max(1) as f64,
            self.locked,
            self.heard,
            self.played,
            median,
            self.gave_up(),
        )
    }
}

/// How this tree hands an acoustic onset to the inference, ms earlier than
/// its stamp.
fn shift_ms() -> f64 {
    match std::env::var("GRID_PROBE_SHIFT").as_deref() {
        Ok("delay") => {
            OnsetCore::new(&Instrument::ElectricGuitar.profile(), RATE).detection_delay_ns() as f64 / 1e6
        }
        Ok("none") | Err(_) => 0.0,
        Ok(other) => other.parse().expect("GRID_PROBE_SHIFT: none, delay or a number of ms"),
    }
}

/// The cached lag this run starts with, for a rig whose raw lag is `lag_ms`.
fn cached_lag(lag_ms: f64) -> Option<f64> {
    match std::env::var("GRID_PROBE_CAL").as_deref() {
        Err(_) | Ok("") | Ok("none") => None,
        Ok("exact") => Some(lag_ms),
        Ok(wrong_by) => Some(lag_ms + wrong_by.parse::<f64>().expect("GRID_PROBE_CAL: exact, or ms the cache is wrong by")),
    }
}

/// One session's rig, as the analyzer holds it: what comes off a stamp for
/// the grid, and the running calibration that can overrule a cached lag.
struct Rig {
    shift: f64,
    grid_lag: GridLag,
    calibration: std::collections::VecDeque<f64>,
    calibration_ms: f64,
    /// When the cache was given up, in notes heard. `None`: never.
    gave_up_at: Option<usize>,
    heard: usize,
    /// The quarter ticks seen: the matcher scores nothing on the first four.
    quarters: usize,
    /// The grid point the last matched note was on, and how far from it.
    last_match: Option<(i64, f64)>,
}

impl Rig {
    /// After each refit, as the analysis loop does: a cached lag that has
    /// locked a finer grid than the notes need without it is given up.
    fn after_refit(&mut self, inference: &mut RhythmInference) {
        if !self.grid_lag.uses_cache() {
            return;
        }
        if let Some(later_ns) = self.grid_lag.overruled_by_the_window(inference) {
            inference.restart_on_a_later_clock(later_ns);
            inference.refit();
        }
        if !self.grid_lag.uses_cache() {
            self.gave_up_at = Some(self.heard);
        }
    }

    fn new(shift: f64, lag_ms: f64) -> Self {
        let cached = cached_lag(lag_ms);
        Rig {
            shift,
            grid_lag: GridLag::from_cache(cached),
            calibration: cached.map(|c| std::iter::repeat(c).take(16).collect()).unwrap_or_default(),
            calibration_ms: cached.unwrap_or(0.0),
            gave_up_at: None,
            heard: 0,
            quarters: 0,
            last_match: None,
        }
    }

    /// Hand one detected onset to the inference: on its stamp (`shift` 0),
    /// or as the analyzer does, its attack or the cached lag before it. Then
    /// the matcher's part: the stamp against the nearest point of the grid
    /// in force, the calibration's median, and the cache's fate.
    fn hear(&mut self, inference: &mut RhythmInference, stamp_ns: u64, last_quarter_ns: Option<u64>) {
        self.heard += 1;
        if self.shift == 0.0 {
            inference.push_onset(stamp_ns);
            return;
        }
        let onset = Onset {
            rhythm_ts_ns: Some(stamp_ns.saturating_sub((self.shift * 1e6) as u64)),
            ts_ns: stamp_ns,
            amplitude: 0.6,
            centroid: 0.0,
            confidence: 1.0,
        };
        inference.push_onset(self.grid_lag.grid_ts_ns(&onset));
        let quarter_ms = inference.last_beat_interval_ms();
        let Some(quarter_ns) = last_quarter_ns.filter(|_| quarter_ms > 0.0 && self.quarters > 4) else { return };
        let step_ms = inference.effective_interval_ms(quarter_ms);
        let from_quarter_ms = (stamp_ns as f64 - quarter_ns as f64) / 1e6;
        let point_ms = ((from_quarter_ms - self.calibration_ms) / step_ms).round() * step_ms;
        let raw_offset_ms = from_quarter_ms - point_ms;
        let distance_ms = (raw_offset_ms - self.calibration_ms).abs();
        if distance_ms > tempo_aware_window_ms(step_ms) {
            return;
        }
        // One note a grid point, the nearest: a second onset on the same
        // point (a double trigger) replaces the first only if it is nearer.
        let point_ns = quarter_ns as i64 + (point_ms * 1e6).round() as i64;
        let mut replaces = false;
        if let Some((last_point_ns, last_distance_ms)) = self.last_match {
            if (point_ns - last_point_ns).abs() < 2_000_000 {
                if distance_ms >= last_distance_ms {
                    return;
                }
                self.calibration.pop_back();
                replaces = true;
            }
        }
        self.last_match = Some((point_ns, distance_ms));
        self.calibration.push_back(raw_offset_ms);
        while self.calibration.len() > 16 {
            self.calibration.pop_front();
        }
        let mut sorted: Vec<f64> = self.calibration.iter().copied().collect();
        sorted.sort_by(|a, b| a.total_cmp(b));
        let mid = sorted.len() / 2;
        self.calibration_ms = if sorted.len() % 2 == 0 { (sorted[mid - 1] + sorted[mid]) / 2.0 } else { sorted[mid] };
        // (`GridLag` has heard this point's first onset already; it is told
        // of one note a point, as the loop tells it.)
        if !replaces && self.grid_lag.disagrees_with(raw_offset_ms) {
            if let Some(later_ns) = self.grid_lag.take_restart() {
                inference.restart_on_a_later_clock(later_ns);
            }
            self.gave_up_at = Some(self.heard);
        }
    }
}

fn ns(ms: f64) -> u64 {
    BASE_NS + ((LEAD_MS + ms) * 1e6).round().max(0.0) as u64
}

/// The live loop's wiring after each batch of events: publish the lock to
/// the detector's refractory.
fn publish(inference: &RhythmInference, tempo: &TempoContext) {
    let q = inference.last_beat_interval_ms();
    if inference.is_locked() && q > 0.0 {
        tempo.set_played_interval_ms(Some(inference.effective_interval_ms(q) as f32));
    } else {
        tempo.set_played_interval_ms(None);
    }
}

fn note_lock(inference: &RhythmInference, locked: &mut Vec<u8>) {
    if inference.is_locked() && !locked.contains(&inference.current_divisor()) {
        locked.push(inference.current_divisor());
    }
}

/// Layer `ts`: note times, the refractory gate, the inference.
fn run_ts(rhythm: Rhythm, click: u8, bpm: u32, lag_ms: f64, jitter_ms: f64, seed: u64, shift: f64) -> Seen {
    let profile = Instrument::ElectricGuitar.profile();
    let quarter_ms = 60_000.0 / bpm as f64;
    let notes = struck(rhythm, bpm, jitter_ms, seed);
    // (time, tick or note)
    let mut events: Vec<(u64, Option<(u32, u8)>)> = Vec::new();
    for q in 0..BARS * 4 {
        for s in 0..click {
            events.push((ns(q as f64 * quarter_ms + s as f64 * quarter_ms / click as f64), Some((q, s))));
        }
    }
    for &t in &notes {
        events.push((ns(t + lag_ms), None));
    }
    events.sort();

    let tempo = TempoContext::new(bpm as u16, click);
    let mut gate = RefractoryGate::new();
    let mut inference = RhythmInference::new();
    let mut seen = Seen { at_quarter: Vec::new(), locked: Vec::new(), played: notes.len(), heard: 0, raw_lags: vec![lag_ms], gave_up_at: None };
    let mut rig = Rig::new(shift, lag_ms);
    let mut last_quarter = None;
    for (ts, what) in events {
        match what {
            Some((q, s)) => {
                if s == 0 {
                    last_quarter = Some(ts);
                    rig.quarters += 1;
                }
                inference.update_reference(&tick(ts, q, s, click, quarter_ms));
                inference.refit();
                rig.after_refit(&mut inference);
                if s == 0 {
                    seen.at_quarter.push((inference.is_locked(), inference.current_divisor()));
                }
            }
            None => {
                let decision =
                    gate.admit(ts, 0.6, tempo.detection_interval_ms(), profile.refractory_floor_ms);
                if decision != GateDecision::Blocked {
                    seen.heard += 1;
                    rig.hear(&mut inference, ts, last_quarter);
                }
                inference.refit();
                rig.after_refit(&mut inference);
                if trace() {
                    let beats = (ts as f64 - ns(lag_ms) as f64) / 1e6 / quarter_ms;
                    println!(
                        "note at beat {beats:7.3} {decision:?} -> locked {} divisor {} refractory interval {:.0} ms",
                        inference.is_locked(),
                        inference.current_divisor(),
                        tempo.detection_interval_ms()
                    );
                }
            }
        }
        note_lock(&inference, &mut seen.locked);
        publish(&inference, &tempo);
    }
    seen.gave_up_at = rig.gave_up_at;
    seen
}

#[derive(Clone, Copy, PartialEq, Debug)]
enum Source {
    Synth,
    Pluck,
}

fn pluck_recording() -> Vec<f32> {
    let path = PathBuf::from(env!("CARGO_MANIFEST_DIR")).join("tests/highbpm_fixtures/native-pluck-52.f32le");
    match std::fs::read(&path) {
        Ok(bytes) => bytes.chunks_exact(4).map(|b| f32::from_le_bytes(b.try_into().unwrap())).collect(),
        // The pre-fix tree does not carry the recording; the probe is handed it.
        Err(_) => {
            let alt = std::env::var("GRID_PROBE_PLUCK").expect("no native pluck recording: set GRID_PROBE_PLUCK");
            std::fs::read(alt).unwrap().chunks_exact(4).map(|b| f32::from_le_bytes(b.try_into().unwrap())).collect()
        }
    }
}

fn audio(source: Source, notes: &[f64], len_ms: f64, pluck: &[f32], seed: u64) -> Vec<f32> {
    match source {
        Source::Synth => {
            let list: Vec<Note> = notes
                .iter()
                .enumerate()
                .map(|(i, &t)| Note { at_ms: LEAD_MS + t, midi: Pattern::Chromatic.midi(i), gain: 1.0 })
                .collect();
            render(Tone::Clean, &list, len_ms, 0.5, Noise::DI, RATE, seed)
        }
        Source::Pluck => {
            // The recording at every note, cut by the next pick with 3 ms of fade.
            let mut out = vec![0.0f32; (len_ms * RATE as f64 / 1000.0) as usize];
            let fade = RATE as usize * 3 / 1000;
            for (i, &t) in notes.iter().enumerate() {
                let start = ((LEAD_MS + t) * RATE as f64 / 1000.0).round().max(0.0) as usize;
                let until = notes
                    .get(i + 1)
                    .map(|&n| ((LEAD_MS + n) * RATE as f64 / 1000.0).round() as usize)
                    .unwrap_or(usize::MAX);
                let len = pluck.len().min(until.saturating_sub(start));
                for k in 0..len {
                    let g = if k + fade >= len && len < pluck.len() { (len - k) as f32 / fade as f32 } else { 1.0 };
                    if let Some(slot) = out.get_mut(start + k) {
                        *slot = pluck[k] * g;
                    }
                }
            }
            out
        }
    }
}

/// Layer `audio`: samples through the real detector, polled as its thread
/// polls it; every onset to the inference; the lock back to the detector.
fn run_audio(samples: &[f32], notes: &[f64], bpm: u32, lag_ms: f64, shift: f64) -> Seen {
    let quarter_ms = 60_000.0 / bpm as f64;
    let profile = Instrument::ElectricGuitar.profile();
    let tempo = TempoContext::new(bpm as u16, 1);
    let mut core = OnsetCore::new(&profile, RATE);
    let mut ring = RingBuffer::new(RATE as usize * 4);
    let mut rng = synth::Rng::new(0x5EED_F00D);
    let mut inference = RhythmInference::new();
    let mut seen = Seen { at_quarter: Vec::new(), locked: Vec::new(), played: notes.len(), heard: 0, raw_lags: Vec::new(), gave_up_at: None };
    let mut rig = Rig::new(shift, lag_ms);
    let mut last_quarter = None;

    // The click of quarter `q`, on the detector's clock: a note struck on it
    // and stamped at the floor is `lag_ms` after it.
    let tick_ms = |q: u32| LEAD_MS + q as f64 * quarter_ms + STAMP_FLOOR_MS - lag_ms;
    let mut next_tick = 0u32;
    let total_ms = samples.len() as f64 * 1000.0 / RATE as f64;
    let (mut written, mut t) = (0usize, 0.0f64);
    let input_frames = 256usize;
    let mut batch: Vec<Onset> = Vec::new();
    while t < total_ms {
        t += 5.2 + rng.bipolar() * 0.6;
        let due = ((t * RATE as f64 / 1000.0) as usize / input_frames) * input_frames;
        while written < due.min(samples.len()) {
            let end = (written + input_frames).min(samples.len());
            ring.write(&samples[written..end]);
            written = end;
        }
        core.pull(&ring);
        let mut sink = |o: Onset| batch.push(o);
        core.process(BASE_NS + (t * 1e6) as u64, &tempo, &mut sink);
        for o in batch.drain(..) {
            seen.heard += 1;
            let stamp_ms = (o.ts_ns - BASE_NS) as f64 / 1e6;
            // Against the note it is nearest to, for the reported raw lag.
            let nearest = notes
                .iter()
                .map(|&n| stamp_ms - (LEAD_MS + n))
                .filter(|d| *d > -20.0)
                .fold(f64::INFINITY, f64::min);
            if nearest.is_finite() {
                seen.raw_lags.push(nearest - STAMP_FLOOR_MS + lag_ms);
            }
            rig.hear(&mut inference, o.ts_ns, last_quarter);
        }
        // The engine logs a tick ahead of its sound; by the time the loop
        // runs, every tick up to now is in the log.
        let mut anchor = false;
        while next_tick < BARS * 4 && tick_ms(next_tick) <= t {
            let ts = BASE_NS + (tick_ms(next_tick) * 1e6).max(0.0) as u64;
            inference.update_reference(&tick(ts, next_tick, 0, 1, quarter_ms));
            last_quarter = Some(ts);
            rig.quarters += 1;
            next_tick += 1;
            anchor = true;
        }
        inference.refit();
        rig.after_refit(&mut inference);
        if anchor {
            seen.at_quarter.push((inference.is_locked(), inference.current_divisor()));
        }
        note_lock(&inference, &mut seen.locked);
        publish(&inference, &tempo);
    }
    seen.gave_up_at = rig.gave_up_at;
    seen
}

#[derive(serde::Deserialize)]
#[serde(rename_all = "camelCase")]
struct D1Log {
    bpm: u16,
    expected_beats: Vec<D1Beat>,
    detected_onsets: Vec<D1Onset>,
}
#[derive(serde::Deserialize)]
#[serde(rename_all = "camelCase")]
struct D1Beat {
    index: u32,
    timestamp_ms: u64,
}
#[derive(serde::Deserialize)]
#[serde(rename_all = "camelCase")]
struct D1Onset {
    timestamp_ms: u64,
}

/// Layer `d1`: finding 30's own logs, every onset moved by `offset_ms`.
fn run_d1(out: &mut String, shift: f64) {
    let dir = PathBuf::from(env!("CARGO_MANIFEST_DIR")).join("tests/highbpm_fixtures/d1_one_note_a_beat");
    let dir = std::env::var("GRID_PROBE_D1").map(PathBuf::from).unwrap_or(dir);
    let Ok(read) = std::fs::read_dir(&dir) else { return };
    let mut paths: Vec<PathBuf> = read.map(|e| e.unwrap().path()).filter(|p| p.extension().is_some_and(|e| e == "json")).collect();
    paths.sort();
    for (run, path) in paths.iter().enumerate() {
        let log: D1Log = serde_json::from_str(&std::fs::read_to_string(path).unwrap()).unwrap();
        let quarter_ms = 60_000.0 / log.bpm as f64;
        let mut quarters: Vec<u64> = Vec::new();
        let mut last = None;
        for b in &log.expected_beats {
            if last != Some(b.index) {
                quarters.push(b.timestamp_ms);
                last = Some(b.index);
            }
        }
        let t0 = quarters[0];
        for offset in (-60i64..=60).step_by(5) {
            let mut events: Vec<(i64, bool)> = quarters.iter().map(|&q| ((q - t0) as i64 + 2_000, true)).collect();
            let mut lags: Vec<f64> = Vec::new();
            for o in &log.detected_onsets {
                let t = o.timestamp_ms as i64 - t0 as i64 + 2_000 + offset;
                let phase = (t - 2_000).rem_euclid(quarter_ms as i64);
                lags.push(if phase as f64 > quarter_ms / 2.0 { phase as f64 - quarter_ms } else { phase as f64 });
                events.push((t, false));
            }
            events.sort();
            lags.sort_by(|a, b| a.total_cmp(b));
            let mut inference = RhythmInference::new();
            let mut locked = Vec::new();
            let mut q = 0u32;
            for (t, is_tick) in events {
                let t_ns = (t.max(0) as u64) * 1_000_000;
                if is_tick {
                    inference.update_reference(&tick(t_ns, q, 0, 1, quarter_ms));
                    q += 1;
                } else {
                    // The logs are replayed at their own lag, moved in time: no
                    // cache entry is modelled for them.
                    inference.push_onset(t_ns.saturating_sub((shift * 1e6) as u64));
                }
                inference.refit();
                note_lock(&inference, &mut locked);
            }
            let verdict = match (inference.is_locked(), inference.current_divisor()) {
                (false, _) => "U".to_string(),
                (true, 1) if locked == [1] => "C".to_string(),
                (true, 1) => "c".to_string(),
                (true, d) => d.to_string(),
            };
            writeln!(
                out,
                "d1 run{} click1 quarters bpm{} jit0 seed0 lag{:.0} -> {verdict} locked {locked:?} rawlag {:.1}",
                run + 1,
                log.bpm,
                lags[lags.len() / 2],
                lags[lags.len() / 2],
            )
            .unwrap();
        }
    }
}

const TEMPOS: [u32; 8] = [60, 80, 100, 120, 140, 160, 180, 200];

fn trace() -> bool {
    std::env::var("GRID_PROBE_TRACE").is_ok()
}

/// One `ts` case, note by note: what the gate did with each note and what
/// was locked after it.
///
///   GRID_PROBE_TRACE="gallop 1 80 10 0 60" cargo test --release --test grid_probe trace -- --ignored --nocapture
///
/// (rhythm, click, bpm, jitter ms, seed, raw lag ms; `GRID_PROBE_SHIFT` and
/// `GRID_PROBE_CAL` as for the probe.)
#[test]
#[ignore = "a trace of one probe case: see the comment"]
fn grid_probe_trace() {
    let Ok(spec) = std::env::var("GRID_PROBE_TRACE") else { return };
    let f: Vec<&str> = spec.split_whitespace().collect();
    let rhythm = Rhythm::ALL.into_iter().find(|r| r.name() == f[0]).expect("a rhythm's name");
    let (click, bpm, jitter, seed, lag): (u8, u32, f64, u64, f64) =
        (f[1].parse().unwrap(), f[2].parse().unwrap(), f[3].parse().unwrap(), f[4].parse().unwrap(), f[5].parse().unwrap());
    let seen = run_ts(rhythm, click, bpm, lag, jitter, 0x9E37_79B9 + seed * 7919 + bpm as u64, shift_ms());
    println!("{}", seen.cell(rhythm));
}

#[test]
#[ignore = "a measurement, not a gate: GRID_PROBE_OUT=<file> cargo test --release --test grid_probe -- --ignored"]
fn grid_probe() {
    let shift = shift_ms();
    let mut out = String::new();
    writeln!(out, "# shift {shift:.2} ms").unwrap();

    // ── ts ──────────────────────────────────────────────────────────
    for click in [1u8, 2, 4] {
        for rhythm in Rhythm::ALL.into_iter().chain([Rhythm::NoodleFree(0)]) {
            for bpm in TEMPOS {
                for (jitter, seeds) in [(0.0, 1u64), (10.0, 3)] {
                    for seed in 0..seeds {
                        for lag in (0..=120).step_by(5) {
                            let seen = run_ts(rhythm, click, bpm, lag as f64, jitter, 0x9E37_79B9 + seed * 7919 + bpm as u64, shift);
                            writeln!(
                                out,
                                "ts - click{click} {} bpm{bpm} jit{jitter:.0} seed{seed} lag{lag} -> {}",
                                rhythm.name(),
                                seen.cell(rhythm)
                            )
                            .unwrap();
                        }
                    }
                }
            }
        }
    }

    // ── d1 ──────────────────────────────────────────────────────────
    run_d1(&mut out, shift);

    // ── audio ───────────────────────────────────────────────────────
    if std::env::var("GRID_PROBE_AUDIO").as_deref() != Ok("0") {
        let pluck = pluck_recording();
        let mut cases: Vec<(Source, Rhythm, u32, f64)> = Vec::new();
        for rhythm in Rhythm::ALL.into_iter().chain((0..4).map(Rhythm::NoodleFree)) {
            for bpm in TEMPOS {
                cases.push((Source::Synth, rhythm, bpm, 0.0));
                cases.push((Source::Synth, rhythm, bpm, 10.0));
                cases.push((Source::Pluck, rhythm, bpm, 0.0));
            }
        }
        let threads = std::env::var("GRID_PROBE_THREADS").ok().and_then(|s| s.parse().ok()).unwrap_or(4usize);
        let chunks: Vec<Vec<(Source, Rhythm, u32, f64)>> =
            (0..threads).map(|k| cases.iter().skip(k).step_by(threads).copied().collect()).collect();
        let pluck = &pluck;
        let lines: Vec<String> = std::thread::scope(|scope| {
            let handles: Vec<_> = chunks
                .into_iter()
                .map(|chunk| {
                    scope.spawn(move || {
                        let mut lines = String::new();
                        for (source, rhythm, bpm, jitter) in chunk {
                            let notes = struck(rhythm, bpm, jitter, 0xA0D10 + bpm as u64);
                            let len_ms = LEAD_MS + BARS as f64 * 4.0 * 60_000.0 / bpm as f64 + 300.0;
                            let samples = audio(source, &notes, len_ms, pluck, 11 + bpm as u64);
                            for lag in (0..=120).step_by(5) {
                                let seen = run_audio(&samples, &notes, bpm, lag as f64, shift);
                                writeln!(
                                    lines,
                                    "audio {} click1 {} bpm{bpm} jit{jitter:.0} seed{} lag{lag} -> {}",
                                    if source == Source::Synth { "synth" } else { "pluck" },
                                    rhythm.name(),
                                    if let Rhythm::NoodleFree(n) = rhythm { n } else { 0 },
                                    seen.cell(rhythm)
                                )
                                .unwrap();
                            }
                        }
                        lines
                    })
                })
                .collect();
            handles.into_iter().map(|h| h.join().unwrap()).collect()
        });
        let mut all: Vec<&str> = lines.iter().flat_map(|l| l.lines()).collect();
        all.sort();
        for line in all {
            writeln!(out, "{line}").unwrap();
        }
    }

    match std::env::var("GRID_PROBE_OUT") {
        Ok(path) => std::fs::write(&path, out).unwrap_or_else(|e| panic!("write {path}: {e}")),
        Err(_) => print!("{out}"),
    }
}
