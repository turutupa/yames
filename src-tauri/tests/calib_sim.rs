//! Simulation: does the calibration cache converge, and can it be wrecked?
//!
//! The cache is one number per `(instrument, input)`: the rig's lag. This
//! plays simulated players through simulated sessions and follows the number
//! from session to session, written two ways:
//!
//!   * **new**: the real `LagEvidence` (the session's estimate) handed to the
//!     real `SessionWriter` and `CalibrationCache`, as the analysis loop and
//!     `start_evaluation` do it;
//!   * **old**: the matcher's running median at the moment 16 notes had been
//!     matched, overwriting the entry, once a session (what shipped before).
//!
//! What is real and what is modelled: the evidence, the estimate, the
//! cross-session rules and the cache are the shipped code. The matcher is a
//! model of the live loop's (it runs only on the analysis thread, in real
//! time): the same window (`tempo_aware_window_ms`), the same 16-note
//! running median seeded with sixteen copies of the cache, the nearest grid
//! point to the note, one note a point. The grid it scores is the grid the
//! player plays (a lock is assumed); the rhythm inference is not in it.
//! Players are Gaussian around their own lean, plus flubs; nobody's hands are.
//!
//! `cargo test --release --test calib_sim -- --nocapture` prints the tables;
//! `CALIB_SIM_OUT=<file>` writes them there too. The assertions are the bar:
//! convergence within three sessions, no single session moving a settled
//! entry more than 7 ms, recovery from any change of rig within three.

use std::collections::VecDeque;
use std::fmt::Write as _;

use yames_lib::calibration_cache::{CalibrationCache, SessionWriter};
use yames_lib::instrument::Instrument;
use yames_lib::lag_evidence::{LagEvidence, MatchedNote};
use yames_lib::score::{
    match_attempt_calibrated, BeatMap, CalibrationPolicy, ExpectedOnset, PlayedOnset, ScoreSchedule,
};
use yames_lib::session_log::Xorshift64;
use yames_lib::timing::tempo_aware_window_ms;

/// A bar that is checked after the table is out, so that a run that misses
/// it still shows its numbers.
macro_rules! bar {
    ($missed:expr, $cond:expr, $($why:tt)+) => {
        if !$cond {
            $missed.push(format!($($why)+));
        }
    };
}

const INSTRUMENT: &str = "electric-guitar";
const DEVICE: &str = "sim";

struct Rng(Xorshift64);

impl Rng {
    fn new(seed: u64) -> Self {
        let mut rng = Xorshift64::new(seed.wrapping_mul(0x9E37_79B9_7F4A_7C15) ^ 0xD1B5_4A32_D192_ED03);
        for _ in 0..8 {
            rng.next_u64();
        }
        Self(rng)
    }
    fn unit(&mut self) -> f64 {
        self.0.next_f32() as f64
    }
    fn between(&mut self, lo: f64, hi: f64) -> f64 {
        lo + (hi - lo) * self.unit()
    }
    fn gauss(&mut self, sd: f64) -> f64 {
        self.0.next_gauss() as f64 * sd
    }
    fn pick<T: Copy>(&mut self, of: &[T]) -> T {
        of[((self.unit() * of.len() as f64) as usize).min(of.len() - 1)]
    }
}

/// How one person plays, session after session.
#[derive(Clone, Copy)]
struct Player {
    /// Note-to-note spread, ms (sd).
    spread: f64,
    /// Where they habitually sit against the click, ms (+ is behind).
    lean: f64,
    /// How much that moves from one day to the next, ms (sd).
    lean_by_day: f64,
    /// Share of notes that are flubs, 40 to 120 ms out either way.
    flubs: f64,
    /// The warm-up: this many notes, this much later, this much looser.
    warm_up_notes: usize,
    warm_up_late: f64,
    warm_up_spread: f64,
}

impl Player {
    fn random(rng: &mut Rng, spread: f64) -> Self {
        Self {
            spread,
            lean: rng.gauss(8.0),
            lean_by_day: 4.0,
            flubs: 0.03,
            warm_up_notes: rng.between(12.0, 40.0) as usize,
            warm_up_late: rng.between(-10.0, 35.0),
            warm_up_spread: rng.between(25.0, 45.0),
        }
    }
}

/// One stretch of a session: a tempo, how many notes a beat, how many beats,
/// and where in the beat the notes are (`None`: every position).
#[derive(Clone, Copy)]
struct Stretch {
    bpm: f64,
    per_beat: u32,
    beats: u32,
    /// The one position of the grid played, when it is one note a beat.
    only: Option<u32>,
    /// The grid the matcher scores; `per_beat` unless nothing locked.
    scored_per_beat: u32,
}

fn stretch(bpm: f64, per_beat: u32, beats: u32) -> Stretch {
    Stretch { bpm, per_beat, beats, only: None, scored_per_beat: per_beat }
}

/// What makes this session unlike the player's ordinary one.
#[derive(Clone, Copy, Default)]
struct Today {
    /// Added to the lean for the whole session.
    lean: f64,
    /// Added to the lean, growing from 0 to this over the session.
    drift: f64,
    /// Replaces the spread.
    spread: Option<f64>,
}

/// An ordinary practice session: four to seven stretches, mostly quarters and
/// eighths, some triplets and sixteenths, 60 to 170 BPM.
///
/// It opens on quarters or eighths at 60 to 120: people warm up on something
/// plain. (A session that opens on fast sixteenths is `opens_fast`; under
/// the old writer its first 16 notes could be paired one grid step out, and
/// that was what got stored.)
fn ordinary(rng: &mut Rng) -> Vec<Stretch> {
    let n = rng.between(3.0, 7.0) as usize;
    let mut stretches = vec![stretch(rng.between(60.0, 120.0).round(), rng.pick(&[1, 2]), 4 * rng.between(4.0, 17.0) as u32)];
    stretches.extend(opens_fast(rng, n));
    stretches
}

/// `n` stretches of anything, in any order.
fn opens_fast(rng: &mut Rng, n: usize) -> Vec<Stretch> {
    (0..n)
        .map(|_| {
            let per_beat = rng.pick(&[1, 1, 2, 2, 2, 2, 3, 4]);
            let bpm = rng.between(60.0, 170.0).round();
            stretch(bpm, per_beat, 4 * rng.between(4.0, 17.0) as u32)
        })
        .collect()
}

struct Outcome {
    /// The old writer's figure: the running median as 16 notes were matched.
    old_write: Option<f64>,
    matched: usize,
    heard: usize,
}

/// Play one session on a rig `rig_ms` behind, the matcher seeded with
/// `seed_ms`. `on_estimate` gets what the loop would hand the cache.
fn play(
    rng: &mut Rng,
    player: &Player,
    today: Today,
    rig_ms: f64,
    stretches: &[Stretch],
    seed_ms: Option<f64>,
    mut on_estimate: impl FnMut(Option<yames_lib::lag_evidence::LagEstimate>),
) -> Outcome {
    let mut evidence = LagEvidence::new();
    let mut calibration: VecDeque<f64> = VecDeque::new();
    let mut calibration_ms = 0.0;
    if let Some(seed) = seed_ms {
        calibration.extend(std::iter::repeat(seed).take(16));
        calibration_ms = seed;
    }
    let lean_today = player.lean + rng.gauss(player.lean_by_day) + today.lean;
    let total_notes: usize = stretches.iter().map(|s| (s.beats * if s.only.is_some() { 1 } else { s.per_beat }) as usize).sum();
    let mut outcome = Outcome { old_write: None, matched: 0, heard: 0 };
    let mut played = 0usize;
    let mut start_ms = 10_000.0;
    let ns = |ms: f64| (ms * 1e6).round().max(0.0) as u64;
    for s in stretches {
        let quarter_ms = 60_000.0 / s.bpm;
        let step_ms = quarter_ms / s.scored_per_beat as f64;
        let window_ms = tempo_aware_window_ms(step_ms);
        let mut last_point: Option<i64> = None;
        for beat in 0..s.beats {
            let tick_ms = start_ms + beat as f64 * quarter_ms;
            evidence.tick(ns(tick_ms), quarter_ms, step_ms);
            for position in 0..s.per_beat {
                if s.only.is_some_and(|only| only != position) {
                    continue;
                }
                let warming = played < player.warm_up_notes;
                let spread = if warming { player.warm_up_spread } else { today.spread.unwrap_or(player.spread) };
                let mut off_ms = lean_today + rng.gauss(spread);
                if warming {
                    off_ms += player.warm_up_late;
                }
                off_ms += today.drift * played as f64 / total_notes.max(1) as f64;
                if rng.unit() < player.flubs {
                    off_ms += rng.between(40.0, 120.0) * if rng.unit() < 0.5 { -1.0 } else { 1.0 };
                }
                played += 1;
                let stamp_ms = tick_ms + position as f64 * quarter_ms / s.per_beat as f64 + rig_ms + off_ms;
                outcome.heard += 1;
                evidence.heard(ns(stamp_ms));
                // The matcher: the nearest point of the scored grid to the
                // note as the calibration reads it, inside the window.
                let from_start_ms = stamp_ms - start_ms;
                let point = ((from_start_ms - calibration_ms) / step_ms).round() as i64;
                let raw_ms = from_start_ms - point as f64 * step_ms;
                if (raw_ms - calibration_ms).abs() >= window_ms || last_point == Some(point) {
                    continue;
                }
                last_point = Some(point);
                outcome.matched += 1;
                calibration.push_back(raw_ms);
                while calibration.len() > 16 {
                    calibration.pop_front();
                }
                let mut sorted: Vec<f64> = calibration.iter().copied().collect();
                sorted.sort_by(|a, b| a.total_cmp(b));
                calibration_ms = (sorted[(sorted.len() - 1) / 2] + sorted[sorted.len() / 2]) / 2.0;
                if outcome.matched == 16 {
                    outcome.old_write = Some(calibration_ms);
                }
                evidence.matched(MatchedNote {
                    offset_ms: raw_ms,
                    step_ms,
                    acoustic: true,
                    confidence: if rng.unit() < 0.05 { 0.3 } else { 0.9 },
                    rival: false,
                });
            }
            if let Some(estimate) = evidence.hand_over(false) {
                on_estimate(estimate);
            }
        }
        start_ms += s.beats as f64 * quarter_ms + 3_000.0;
    }
    if let Some(estimate) = evidence.hand_over(true) {
        on_estimate(estimate);
    }
    outcome
}

/// A rig's cache under both writers.
struct Rig {
    new: CalibrationCache,
    old: Option<f64>,
}

impl Rig {
    fn fresh() -> Self {
        Self { new: CalibrationCache::default(), old: None }
    }
    fn stored(&self) -> Option<f64> {
        self.new.lookup(INSTRUMENT, DEVICE).map(|e| e.offset_ms)
    }
    /// One session under each writer, on the same notes as far as the two
    /// seeds let them be the same.
    fn session(&mut self, seed: u64, player: &Player, today: Today, rig_ms: f64, stretches: &[Stretch]) {
        let mut writer = SessionWriter::new(&self.new, INSTRUMENT, DEVICE);
        let cache = &mut self.new;
        let seeded = cache.lookup(INSTRUMENT, DEVICE).map(|e| e.offset_ms);
        play(&mut Rng::new(seed), player, today, rig_ms, stretches, seeded, |estimate| {
            writer.hand_over(cache, estimate.as_ref());
        });
        let outcome = play(&mut Rng::new(seed), player, today, rig_ms, stretches, self.old, |_| {});
        if let Some(written) = outcome.old_write {
            self.old = Some(written);
        }
    }
}

fn quantile(sorted: &[f64], q: f64) -> f64 {
    if sorted.is_empty() {
        return f64::NAN;
    }
    sorted[((sorted.len() - 1) as f64 * q).round() as usize]
}

/// `|stored - truth|` over a population: median, p90, p99, max, and how many
/// have nothing stored.
fn row(errors: &[Option<f64>]) -> String {
    let mut have: Vec<f64> = errors.iter().flatten().map(|e| e.abs()).collect();
    have.sort_by(|a, b| a.total_cmp(b));
    format!(
        "{:5.1} {:5.1} {:5.1} {:6.1} {:4}",
        quantile(&have, 0.5),
        quantile(&have, 0.9),
        quantile(&have, 0.99),
        quantile(&have, 1.0),
        errors.len() - have.len()
    )
}

fn players() -> usize {
    std::env::var("CALIB_SIM_PLAYERS").ok().and_then(|v| v.parse().ok()).unwrap_or(150)
}

fn emit(out: &str) {
    println!("{out}");
    if let Ok(path) = std::env::var("CALIB_SIM_OUT") {
        use std::io::Write as _;
        let mut file = std::fs::OpenOptions::new().create(true).append(true).open(path).unwrap();
        file.write_all(out.as_bytes()).unwrap();
    }
}

/// A new rig, ordinary sessions with a sloppy warm-up: how far the stored
/// lag is from the truth (the rig plus the player's habitual lean) after
/// each session.
#[test]
fn the_cache_converges_within_a_few_sessions() {
    let mut out = String::new();
    let mut missed: Vec<String> = Vec::new();
    writeln!(out, "\n## Convergence: |stored - (rig + habitual lean)| after each session, ms").unwrap();
    writeln!(out, "spread session |  new: med   p90   p99    max none |  old: med   p90   p99    max none").unwrap();
    for spread in [8.0, 15.0, 25.0] {
        let sessions = 10;
        let mut new_err: Vec<Vec<Option<f64>>> = vec![Vec::new(); sessions];
        let mut old_err: Vec<Vec<Option<f64>>> = vec![Vec::new(); sessions];
        for p in 0..players() as u64 {
            let mut rng = Rng::new(1_000 + p + spread as u64 * 7_919);
            let player = Player::random(&mut rng, spread);
            let rig_ms = rng.between(28.0, 95.0);
            let truth = rig_ms + player.lean;
            let mut rig = Rig::fresh();
            for s in 0..sessions {
                let stretches = ordinary(&mut rng);
                rig.session(rng.0.next_u64(), &player, Today::default(), rig_ms, &stretches);
                new_err[s].push(rig.stored().map(|v| v - truth));
                old_err[s].push(rig.old.map(|v| v - truth));
            }
        }
        for s in 0..sessions {
            writeln!(out, "{spread:6} {:7} | {} | {}", s + 1, row(&new_err[s]), row(&old_err[s])).unwrap();
        }
        // The bar. From the third session on: 99 in 100 within 8 ms, nobody
        // past 12, and it stays there.
        for s in 2..sessions {
            let mut have: Vec<f64> = new_err[s].iter().flatten().map(|e| e.abs()).collect();
            have.sort_by(|a, b| a.total_cmp(b));
            bar!(missed, have.len() * 100 >= new_err[s].len() * 98, "spread {spread}, session {}: too many with nothing stored", s + 1);
            bar!(missed, quantile(&have, 0.99) <= 8.0, "spread {spread}, session {}: p99 {}", s + 1, quantile(&have, 0.99));
            bar!(missed, quantile(&have, 1.0) <= 12.0, "spread {spread}, session {}: max {}", s + 1, quantile(&have, 1.0));
            let mut old: Vec<f64> = old_err[s].iter().flatten().map(|e| e.abs()).collect();
            old.sort_by(|a, b| a.total_cmp(b));
            bar!(missed, quantile(&have, 0.9) < quantile(&old, 0.9), "spread {spread}, session {}: no better than the old writer", s + 1);
        }
    }
    emit(&out);
    assert!(missed.is_empty(), "{}", missed.join("\n"));
}

/// Six ordinary sessions, then the rig behind the same name changes. How many
/// sessions until the stored lag is within 8 ms of the new truth.
#[test]
fn a_change_of_rig_is_followed_within_three_sessions() {
    let mut out = String::new();
    let mut missed: Vec<String> = Vec::new();
    writeln!(out, "\n## A change of rig behind the same name: sessions until within 8 ms of the new truth").unwrap();
    writeln!(out, "(of {} players each; `never` is not within 8 sessions)", players()).unwrap();
    writeln!(out, "the last two columns: how far out after the third session, ms (p95, max), new then old").unwrap();
    writeln!(out, "change ms |  new: 1    2    3   4+ never |  old: 1    2    3   4+ never |  new p95   max |  old p95   max").unwrap();
    for change in [-90.0, -60.0, -40.0, -30.0, -20.0, -10.0, 10.0, 20.0, 30.0, 40.0, 60.0, 90.0, 120.0] {
        let mut new_took = [0usize; 5];
        let mut old_took = [0usize; 5];
        let (mut new_third, mut old_third): (Vec<f64>, Vec<f64>) = (Vec::new(), Vec::new());
        for p in 0..players() as u64 {
            let mut rng = Rng::new(50_000 + p + (change as i64 + 500) as u64 * 104_729);
            let player = Player::random(&mut rng, rng_spread(p));
            let before = if change < 0.0 { rng.between(30.0, 60.0) - change } else { rng.between(30.0, 60.0) };
            let after = before + change;
            let mut rig = Rig::fresh();
            for _ in 0..6 {
                let stretches = ordinary(&mut rng);
                rig.session(rng.0.next_u64(), &player, Today::default(), before, &stretches);
            }
            let truth = after + player.lean;
            let (mut new_at, mut old_at) = (None, None);
            for s in 0..8 {
                let stretches = ordinary(&mut rng);
                rig.session(rng.0.next_u64(), &player, Today::default(), after, &stretches);
                if new_at.is_none() && rig.stored().is_some_and(|v| (v - truth).abs() <= 8.0) {
                    new_at = Some(s);
                }
                if old_at.is_none() && rig.old.is_some_and(|v| (v - truth).abs() <= 8.0) {
                    old_at = Some(s);
                }
                if s == 2 {
                    new_third.push(rig.stored().map_or(f64::INFINITY, |v| (v - truth).abs()));
                    old_third.push(rig.old.map_or(f64::INFINITY, |v| (v - truth).abs()));
                }
            }
            new_took[new_at.map_or(4, |s: usize| s.min(3))] += 1;
            old_took[old_at.map_or(4, |s: usize| s.min(3))] += 1;
        }
        let cells = |took: &[usize; 5]| took.iter().map(|n| format!("{n:4}")).collect::<Vec<_>>().join(" ");
        new_third.sort_by(|a, b| a.total_cmp(b));
        old_third.sort_by(|a, b| a.total_cmp(b));
        writeln!(
            out,
            "{change:9} | {}  | {}  | {:8.1} {:5.1} | {:8.1} {:5.1}",
            cells(&new_took),
            cells(&old_took),
            quantile(&new_third, 0.95),
            quantile(&new_third, 1.0),
            quantile(&old_third, 0.95),
            quantile(&old_third, 1.0)
        )
        .unwrap();
        // The bar, for changes that leave the rig inside what is stored at
        // all (to 200 ms): after three sessions 19 players in 20 are within
        // 12 ms, and everybody gets there.
        if change <= 90.0 {
            bar!(missed, quantile(&new_third, 0.95) <= 12.0, "a change of {change} ms: p95 {:.1} ms out after three sessions", quantile(&new_third, 0.95));
            bar!(missed, new_took[4] == 0, "a change of {change} ms: {} players never there", new_took[4]);
        }
    }
    emit(&out);
    assert!(missed.is_empty(), "{}", missed.join("\n"));
}

fn rng_spread(p: u64) -> f64 {
    [8.0, 15.0, 25.0][(p % 3) as usize]
}

/// Six ordinary sessions, one bad one, then ordinary ones again. How far the
/// stored lag is from the truth right after the bad session and after the
/// next two.
#[test]
fn one_bad_session_cannot_wreck_the_cache() {
    type Bad = (&'static str, fn(&mut Rng) -> (Today, Vec<Stretch>));
    let bad: [Bad; 9] = [
        ("played 20 ms behind all session", |rng| (Today { lean: 20.0, ..Today::default() }, ordinary(rng))),
        ("played 35 ms behind all session", |rng| (Today { lean: 35.0, ..Today::default() }, ordinary(rng))),
        ("played 35 ms ahead all session", |rng| (Today { lean: -35.0, ..Today::default() }, ordinary(rng))),
        ("noodling over the click (spread 70)", |rng| (Today { spread: Some(70.0), ..Today::default() }, ordinary(rng))),
        ("very loose (spread 40)", |rng| (Today { spread: Some(40.0), ..Today::default() }, ordinary(rng))),
        ("tiring: 40 ms later by the end", |rng| (Today { drift: 40.0, ..Today::default() }, ordinary(rng))),
        ("five bars and out", |_| (Today::default(), vec![stretch(100.0, 1, 20)])),
        ("opens on fast playing, no warm-up", |rng| (Today::default(), opens_fast(rng, 5))),
        ("only the 'e', 150 BPM, nothing locked", |_| {
            (Today::default(), vec![Stretch { bpm: 150.0, per_beat: 4, beats: 240, only: Some(1), scored_per_beat: 1 }])
        }),
    ];
    let mut out = String::new();
    let mut missed: Vec<String> = Vec::new();
    writeln!(out, "\n## One bad session after six ordinary ones: |stored - truth|, ms (max over {} players; p90 in brackets)", players()).unwrap();
    writeln!(out, "{:40} | new: before  after   +1    +2 | old: before  after   +1    +2", "the bad session").unwrap();
    for (b, (name, make)) in bad.iter().enumerate() {
        let mut new: [Vec<f64>; 4] = Default::default();
        let mut old: [Vec<f64>; 4] = Default::default();
        let mut moved_most: f64 = 0.0;
        for p in 0..players() as u64 {
            let mut rng = Rng::new(900_000 + p + b as u64 * 15_485_863);
            let player = Player::random(&mut rng, rng_spread(p));
            let rig_ms = rng.between(28.0, 95.0);
            let truth = rig_ms + player.lean;
            let mut rig = Rig::fresh();
            for _ in 0..6 {
                let stretches = ordinary(&mut rng);
                rig.session(rng.0.next_u64(), &player, Today::default(), rig_ms, &stretches);
            }
            let note = |rig: &Rig, at: usize, new: &mut [Vec<f64>; 4], old: &mut [Vec<f64>; 4]| {
                new[at].push(rig.stored().map_or(f64::NAN, |v| (v - truth).abs()));
                old[at].push(rig.old.map_or(f64::NAN, |v| (v - truth).abs()));
            };
            note(&rig, 0, &mut new, &mut old);
            let before = rig.stored();
            let (today, stretches) = make(&mut rng);
            rig.session(rng.0.next_u64(), &player, today, rig_ms, &stretches);
            note(&rig, 1, &mut new, &mut old);
            if let (Some(before), Some(after)) = (before, rig.stored()) {
                moved_most = moved_most.max((after - before).abs());
            }
            for at in 2..4 {
                let stretches = ordinary(&mut rng);
                rig.session(rng.0.next_u64(), &player, Today::default(), rig_ms, &stretches);
                note(&rig, at, &mut new, &mut old);
            }
        }
        let cell = |v: &mut Vec<f64>| {
            v.retain(|e| e.is_finite());
            v.sort_by(|a, b| a.total_cmp(b));
            format!("{:4.1}({:4.1})", quantile(v, 1.0), quantile(v, 0.9))
        };
        let new_cells: Vec<String> = new.iter_mut().map(cell).collect();
        let old_cells: Vec<String> = old.iter_mut().map(cell).collect();
        writeln!(out, "{name:40} | {} | {}", new_cells.join(" "), old_cells.join(" ")).unwrap();
        // The bar: whatever the session, the stored lag moved 7 ms at most
        // (a quarter of the 25 ms that counts as near, and a little for the
        // estimate's own error), and two ordinary sessions later nobody is
        // past 12 ms.
        bar!(missed, moved_most <= 7.0, "{name}: one session moved the stored lag {moved_most:.1} ms");
        bar!(missed, quantile(&new[3], 1.0) <= 12.0, "{name}: {} ms out two sessions later", quantile(&new[3], 1.0));
    }
    emit(&out);
    assert!(missed.is_empty(), "{}", missed.join("\n"));
}

/// A first session on a rig more than the matcher's window behind, with
/// nothing stored. The matcher starts at 0 and its window is 80 ms: it pairs
/// nothing until one early note lands inside it, and from that note on its
/// median is the rig's (unseeded, one note is the whole median). Where no
/// note does, the notes against the click are what there is, and they need a
/// second session.
#[test]
fn a_new_rig_far_behind_the_click_gets_an_entry() {
    let mut out = String::new();
    let mut missed: Vec<String> = Vec::new();
    writeln!(out, "\n## A new rig past the matcher's 80 ms window, nothing stored").unwrap();
    writeln!(out, "rig ms | new: stored after 1 (of {0}), within 8 ms; after 2 | old: stored after 2, within 8 ms", players()).unwrap();
    for rig_ms in [95.0, 110.0, 130.0, 150.0] {
        let (mut new_1, mut new_ok_1, mut new_ok_2, mut old_2, mut old_ok_2) = (0, 0, 0, 0, 0);
        for p in 0..players() as u64 {
            let mut rng = Rng::new(7_000_000 + p + rig_ms as u64 * 31);
            let player = Player::random(&mut rng, rng_spread(p));
            let truth = rig_ms + player.lean;
            let mut rig = Rig::fresh();
            for s in 0..2 {
                // Quarters and eighths at tempos where an eighth is a coarse
                // step: what a first session is.
                let stretches: Vec<Stretch> = (0..5).map(|_| stretch(rng.between(60.0, 110.0).round(), rng.pick(&[1, 2]), 48)).collect();
                rig.session(rng.0.next_u64(), &player, Today::default(), rig_ms, &stretches);
                let ok = rig.stored().is_some_and(|v| (v - truth).abs() <= 8.0);
                if s == 0 {
                    new_1 += rig.stored().is_some() as usize;
                    new_ok_1 += ok as usize;
                } else {
                    new_ok_2 += ok as usize;
                    old_2 += rig.old.is_some() as usize;
                    old_ok_2 += rig.old.is_some_and(|v| (v - truth).abs() <= 8.0) as usize;
                }
            }
        }
        writeln!(out, "{rig_ms:6} | {new_1:4} {new_ok_1:4} {new_ok_2:4} | {old_2:4} {old_ok_2:4}").unwrap();
        // 150 is where a loose player's notes start to pass 200, the most
        // that is stored.
        let needed = if rig_ms < 150.0 { 95 } else { 85 };
        bar!(missed, new_ok_2 * 100 >= players() * needed, "rig {rig_ms}: {new_ok_2} of {} right after two sessions", players());
    }
    emit(&out);
    assert!(missed.is_empty(), "{}", missed.join("\n"));
}

/// Forty sessions of whatever comes: ordinary ones, bad ones, fast ones the
/// evidence cannot use, and the rig changing twice. The stored lag is never
/// further from the truth than a change of rig put it, and three ordinary
/// sessions on one rig always bring it within 10 ms.
#[test]
fn the_cache_never_diverges() {
    let mut missed: Vec<String> = Vec::new();
    let mut settled: Vec<f64> = Vec::new();
    for p in 0..players() as u64 {
        let mut rng = Rng::new(31_000_000 + p);
        let player = Player::random(&mut rng, rng_spread(p));
        let mut rig_ms = rng.between(28.0, 95.0);
        let mut rig = Rig::fresh();
        let mut ordinary_run = 0;
        for s in 0..40 {
            if s == 13 || s == 27 {
                rig_ms = rng.between(25.0, 140.0);
                ordinary_run = 0;
            }
            let kind = rng.unit();
            let (today, stretches, is_ordinary) = if kind < 0.6 {
                (Today::default(), ordinary(&mut rng), true)
            } else if kind < 0.7 {
                (Today { lean: rng.between(-40.0, 40.0), ..Today::default() }, ordinary(&mut rng), false)
            } else if kind < 0.8 {
                (Today { spread: Some(rng.between(35.0, 80.0)), ..Today::default() }, ordinary(&mut rng), false)
            } else if kind < 0.9 {
                // Nothing but fast sixteenths and sextuplets.
                (Today::default(), (0..4).map(|_| stretch(rng.between(120.0, 180.0).round(), rng.pick(&[4, 6]), 64)).collect(), false)
            } else {
                (Today { drift: rng.between(-40.0, 40.0), ..Today::default() }, vec![stretch(rng.between(60.0, 120.0).round(), 1, rng.between(8.0, 200.0) as u32)], false)
            };
            rig.session(rng.0.next_u64(), &player, today, rig_ms, &stretches);
            if let Some(stored) = rig.stored() {
                bar!(missed, stored.is_finite() && (0.0..=200.0).contains(&stored), "player {p}, session {s}: stored {stored}");
            }
            ordinary_run = if is_ordinary { ordinary_run + 1 } else { 0 };
            if ordinary_run >= 3 {
                let err = rig.stored().map_or(f64::INFINITY, |v| (v - (rig_ms + player.lean)).abs());
                settled.push(err);
                // Divergence would be an error that grows: after three
                // ordinary sessions on one rig nobody is further out than
                // one session's estimate can be from a neighbour's.
                bar!(missed, err <= 25.0, "player {p}, session {s}: {err:.1} ms out after three ordinary sessions on a {rig_ms:.0} ms rig");
            }
        }
    }
    settled.sort_by(|a, b| a.total_cmp(b));
    let past_ten = settled.iter().filter(|e| **e > 10.0).count();
    bar!(missed, past_ten * 100 <= settled.len(), "{past_ten} of {} checks past 10 ms", settled.len());
    emit(&format!(
        "\n## Forty mixed sessions, two changes of rig, {} players\nAfter three ordinary sessions in a row on one rig ({} checks), |stored - truth| ms: median {:.1}, p90 {:.1}, p99 {:.1}, max {:.1}; past 10 ms: {past_ten}\n",
        players(),
        settled.len(),
        quantile(&settled, 0.5),
        quantile(&settled, 0.9),
        quantile(&settled, 0.99),
        quantile(&settled, 1.0),
    ));
    assert!(missed.is_empty(), "{} missed, the first: {}", missed.len(), missed[0]);
}

/// What an error in the stored lag costs a Session Take: the Take's deviations
/// are measured from the stored lag (`CalibrationPolicy::Auto`), so a stored
/// lag that is off moves every note by that much.
#[test]
fn what_a_stored_lag_that_is_off_costs_a_take() {
    let weights = Instrument::ElectricGuitar.profile().default_score_weights;
    let bpm = 100.0;
    let quarter_ms = 60_000.0 / bpm;
    let schedule = ScoreSchedule {
        onsets: (0..64).map(|i| ExpectedOnset { id: i, beat: i as f64 * 0.5, note_ids: vec![i], soft: false, accent: false }).collect(),
        length_beats: 32.0,
        loops: false,
    };
    let beats = BeatMap::from_quarter_times((0..34).map(|q| 1_000.0 + q as f64 * quarter_ms).collect());
    let rig_ms = 45.0;
    let mut out = String::new();
    writeln!(out, "\n## A Take of 64 eighths at 100 BPM on a 45 ms rig: score by how far off the stored lag is").unwrap();
    writeln!(out, "(mean of 200 Takes; the player's spread in ms across)").unwrap();
    writeln!(out, "stored off by |  spread 8  spread 15  spread 25").unwrap();
    let mut exact = [0.0f64; 3];
    for off in [0.0, 3.0, -3.0, 5.0, -5.0, 10.0, -10.0, 15.0, -15.0, 20.0, 30.0] {
        let mut cells = Vec::new();
        for (i, spread) in [8.0, 15.0, 25.0].into_iter().enumerate() {
            let mut total = 0.0;
            for take in 0..200u64 {
                let mut rng = Rng::new(88_000 + take + spread as u64 * 1_000);
                let played: Vec<PlayedOnset> = (0..64)
                    .map(|i| PlayedOnset { time_ms: 1_000.0 + i as f64 * quarter_ms / 2.0 + rig_ms + rng.gauss(spread), amplitude: 0.6, confidence: 0.9 })
                    .collect();
                let report = match_attempt_calibrated(&schedule, &beats, &played, &weights, CalibrationPolicy::Auto { seed_ms: Some(rig_ms + off) }, &[]);
                total += report.score as f64;
            }
            let mean = total / 200.0;
            if off == 0.0 {
                exact[i] = mean;
            }
            cells.push(format!("{mean:9.1}"));
            // A stored lag nearer the truth never scores a Take lower.
            assert!(mean <= exact[i] + 0.5, "off {off}, spread {spread}: {mean} against {} exact", exact[i]);
        }
        writeln!(out, "{off:13} | {}", cells.join(" ")).unwrap();
    }
    emit(&out);
}
