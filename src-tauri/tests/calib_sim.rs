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
//! What is real and what is modelled. The evidence, the estimate, the
//! cross-session rules and the cache are the shipped code. The matcher is a
//! model of the live loop's (which runs only on the analysis thread, in real
//! time): the same window (`tempo_aware_window_ms`), the same 16-note
//! running median seeded with sixteen copies of the cache, the nearest grid
//! point to the note, one note a point, and the loop's deadline (a note
//! stamped more than `window + 30 ms` after its tick is too late for it,
//! and since card #158 the pairing's wait on top, from the cache's figure
//! the session started with: `timing::held_tick_extra_wait_ns`).
//! What the model does NOT have: the rhythm inference. The grid it scores is
//! the grid the player plays, from the first note of a stretch (in the app a
//! lock takes eight notes and can be wrong); the four-beat grace and the
//! density cap are not in it.
//!
//! Players are Gaussian around the day's lean, plus flubs and double
//! triggers. Nobody's hands are, and three things here are assumptions, not
//! measurements, so they are varied and the tables say which is which:
//!   * how much a player's lean moves from one session to the next
//!     (`lean_by_day`, sd 4, 8 or 12 ms);
//!   * whether the first notes of a session are late and loose (`warm_up`).
//!     The old writer read exactly those notes, so with the warm-up on, its
//!     column is this assumption handed back; with it off, it is the old
//!     writer at its best;
//!   * that every session is long enough to say something (a few hundred
//!     notes), unless the table says otherwise.
//!
//! `cargo test --release --test calib_sim -- --nocapture` prints the tables;
//! `CALIB_SIM_OUT=<file>` writes them there too, `CALIB_SIM_PLAYERS` sets
//! the population (150). The bars are checked after each table is out.

use std::collections::VecDeque;
use std::fmt::Write as _;

use yames_lib::calibration_cache::{CalibrationCache, SessionWriter};
use yames_lib::instrument::Instrument;
use yames_lib::lag_evidence::{LagEvidence, MatchedNote};
use yames_lib::score::{
    match_attempt_calibrated, BeatMap, CalibrationPolicy, ExpectedOnset, PlayedOnset, ScoreSchedule,
};
use yames_lib::session_log::Xorshift64;
use yames_lib::timing::{held_tick_extra_wait_ns, tempo_aware_window_ms};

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

/// The two things about players that are assumed, not measured.
#[derive(Clone, Copy)]
struct Assumed {
    /// How much a player's lean moves from one session to the next, ms (sd).
    lean_by_day: f64,
    /// Whether a session's first 12 to 40 notes are late (by -10 to +35 ms)
    /// and loose (sd 25 to 45).
    warm_up: bool,
}

/// The rigs simulated, ms behind the click: what has been measured (30 to
/// 85). Past that the matcher itself loses notes (its deadline, the module
/// doc), whatever is stored; `a_rig_at_the_matchers_deadline` shows it.
const RIGS: (f64, f64) = (28.0, 85.0);

const AS_ASSUMED: Assumed = Assumed { lean_by_day: 4.0, warm_up: true };

impl Player {
    fn random(rng: &mut Rng, spread: f64, assumed: Assumed) -> Self {
        let warm_up = (rng.between(12.0, 40.0) as usize, rng.between(-10.0, 35.0), rng.between(25.0, 45.0));
        Self {
            spread,
            lean: rng.gauss(8.0),
            lean_by_day: assumed.lean_by_day,
            flubs: 0.03,
            warm_up_notes: if assumed.warm_up { warm_up.0 } else { 0 },
            warm_up_late: warm_up.1,
            warm_up_spread: warm_up.2,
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
    /// The rig's lag plus the lean the player had in this session: what a
    /// stored lag is read against.
    lag_today: f64,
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
    let mut outcome = Outcome { old_write: None, matched: 0, lag_today: rig_ms + lean_today };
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
                evidence.heard(ns(stamp_ms));
                // One note in fifty is heard twice (a double trigger 15 to
                // 35 ms on): two notes in the window, a pairing that was a
                // choice.
                let rival = rng.unit() < 0.02;
                if rival {
                    evidence.heard(ns(stamp_ms + rng.between(15.0, 35.0)));
                }
                // The matcher: the nearest point of the scored grid to the
                // note as the calibration reads it, inside the window, and
                // not after the loop has scored that point (the quarter's
                // window and 30 ms after the point itself, wherever the
                // calibration is).
                let from_start_ms = stamp_ms - start_ms;
                let point = ((from_start_ms - calibration_ms) / step_ms).round() as i64;
                let raw_ms = from_start_ms - point as f64 * step_ms;
                // The pairing's wait (card #158): the stored figure's, or the
                // running calibration's + 20 where that is lower, once it is
                // made of sixteen real notes.
                let extra_ms =
                    held_tick_extra_wait_ns(seed_ms, (outcome.matched >= 16).then_some(calibration_ms)) as f64 / 1e6;
                if (raw_ms - calibration_ms).abs() >= window_ms
                    || raw_ms > tempo_aware_window_ms(quarter_ms) + 30.0 + extra_ms
                    || last_point == Some(point)
                {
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
                    rival,
                    tick_ns: ns(start_ms + point as f64 * step_ms),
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
    fn session(&mut self, seed: u64, player: &Player, today: Today, rig_ms: f64, stretches: &[Stretch]) -> f64 {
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
        outcome.lag_today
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

fn sorted_abs(errors: &[Option<f64>]) -> Vec<f64> {
    let mut have: Vec<f64> = errors.iter().flatten().map(|e| e.abs()).collect();
    have.sort_by(|a, b| a.total_cmp(b));
    have
}

/// A new rig and ten ordinary sessions: how far the stored lag is from the
/// truth (the rig plus the player's habitual lean) after each, and how far
/// from the lag the NEXT session actually has, which is what its readers get.
#[test]
fn the_cache_converges_within_a_few_sessions() {
    let mut out = String::new();
    let mut missed: Vec<String> = Vec::new();
    writeln!(out, "\n## Convergence on a new rig: |stored - (rig + habitual lean)| after each session, ms").unwrap();
    writeln!(out, "(players of spread 8, 15 and 25 ms mixed; `none`: players with nothing stored)").unwrap();
    for assumed in [
        AS_ASSUMED,
        Assumed { lean_by_day: 4.0, warm_up: false },
        Assumed { lean_by_day: 8.0, warm_up: true },
        Assumed { lean_by_day: 8.0, warm_up: false },
        Assumed { lean_by_day: 12.0, warm_up: true },
        Assumed { lean_by_day: 12.0, warm_up: false },
    ] {
        let sessions = 10;
        let mut new_err: Vec<Vec<Option<f64>>> = vec![Vec::new(); sessions];
        let mut old_err: Vec<Vec<Option<f64>>> = vec![Vec::new(); sessions];
        // Against the next session's own lag, from the sixth session on.
        let (mut new_next, mut old_next): (Vec<Option<f64>>, Vec<Option<f64>>) = (Vec::new(), Vec::new());
        for p in 0..players() as u64 {
            let mut rng = Rng::new(1_000 + p);
            let player = Player::random(&mut rng, rng_spread(p), assumed);
            let rig_ms = rng.between(RIGS.0, RIGS.1);
            let truth = rig_ms + player.lean;
            let mut rig = Rig::fresh();
            for s in 0..sessions {
                let stretches = ordinary(&mut rng);
                let (new_before, old_before) = (rig.stored(), rig.old);
                let lag_today = rig.session(rng.0.next_u64(), &player, Today::default(), rig_ms, &stretches);
                if s >= 5 {
                    new_next.push(new_before.map(|v| v - lag_today));
                    old_next.push(old_before.map(|v| v - lag_today));
                }
                new_err[s].push(rig.stored().map(|v| v - truth));
                old_err[s].push(rig.old.map(|v| v - truth));
            }
        }
        writeln!(
            out,
            "\nthe day's lean moves sd {} ms; the first notes of a session {}",
            assumed.lean_by_day,
            if assumed.warm_up { "are late and loose (assumed)" } else { "are like the rest" }
        )
        .unwrap();
        writeln!(out, "session |  new: med   p90   p99    max none |  old: med   p90   p99    max none").unwrap();
        for s in [0, 1, 2, 5, 9] {
            writeln!(out, "{:7} | {} | {}", s + 1, row(&new_err[s]), row(&old_err[s])).unwrap();
        }
        let (new_next, old_next) = (sorted_abs(&new_next), sorted_abs(&old_next));
        writeln!(
            out,
            "against the lag the next session really has (sessions 6 to 10): new med {:.1} p90 {:.1} | old med {:.1} p90 {:.1}",
            quantile(&new_next, 0.5),
            quantile(&new_next, 0.9),
            quantile(&old_next, 0.5),
            quantile(&old_next, 0.9)
        )
        .unwrap();
        // The bars. Whatever is assumed, the new writer is the nearer one,
        // to the truth and to the next session, from the third session on.
        for s in 2..sessions {
            let (new, old) = (sorted_abs(&new_err[s]), sorted_abs(&old_err[s]));
            bar!(missed, new.len() * 100 >= new_err[s].len() * 98, "{}: session {}: too many with nothing stored", assumed.lean_by_day, s + 1);
            bar!(missed, quantile(&new, 0.5) < quantile(&old, 0.5) && quantile(&new, 0.9) < quantile(&old, 0.9), "day sd {} warm-up {}: session {}: no better than the old writer", assumed.lean_by_day, assumed.warm_up, s + 1);
            // Where the lean moves 4 ms a day: nine in ten within 6 ms, 99 in
            // 100 within 10, nobody past 15, and it stays there. (The tail is
            // the loosest players on the loosest rigs: the matcher's
            // deadline, in the module doc.)
            if assumed.lean_by_day == 4.0 {
                bar!(missed, quantile(&new, 0.9) <= 6.0, "warm-up {}: session {}: p90 {:.1}", assumed.warm_up, s + 1, quantile(&new, 0.9));
                bar!(missed, quantile(&new, 0.99) <= 10.0, "warm-up {}: session {}: p99 {:.1}", assumed.warm_up, s + 1, quantile(&new, 0.99));
                bar!(missed, quantile(&new, 1.0) <= 15.0, "warm-up {}: session {}: max {:.1}", assumed.warm_up, s + 1, quantile(&new, 1.0));
            }
        }
        bar!(missed, quantile(&new_next, 0.9) < quantile(&old_next, 0.9), "day sd {} warm-up {}: the next session is no better served", assumed.lean_by_day, assumed.warm_up);
    }
    emit(&out);
    assert!(missed.is_empty(), "{}", missed.join("\n"));
}

/// Six ordinary sessions, then the rig behind the same name changes. How far
/// the stored lag is from the new truth in each of the sessions after: what
/// that session was SEEDED with (its readers' view), which is the measure on
/// which the old writer, rewriting every session, was quick.
#[test]
fn a_change_of_rig_is_followed() {
    let mut out = String::new();
    let mut missed: Vec<String> = Vec::new();
    writeln!(out, "\n## A change of rig behind the same name: how far out the 2nd, 3rd and 4th session after it is seeded, ms").unwrap();
    writeln!(out, "(median and p90 over {} players; the 1st session after a change is seeded with the old rig's lag under either writer)", players()).unwrap();
    for assumed in [AS_ASSUMED, Assumed { lean_by_day: 4.0, warm_up: false }, Assumed { lean_by_day: 8.0, warm_up: true }] {
        writeln!(out, "\nthe day's lean moves sd {} ms; warm-up {}", assumed.lean_by_day, if assumed.warm_up { "assumed" } else { "not assumed" }).unwrap();
        writeln!(out, "change ms | new: 2nd       3rd       4th      | old: 2nd       3rd       4th").unwrap();
        for change in [-90.0, -60.0, -40.0, -30.0, -20.0, -10.0, 10.0, 20.0, 30.0, 40.0, 55.0] {
            let mut new: [Vec<f64>; 3] = Default::default();
            let mut old: [Vec<f64>; 3] = Default::default();
            for p in 0..players() as u64 {
                let mut rng = Rng::new(50_000 + p + (change as i64 + 500) as u64 * 104_729);
                let player = Player::random(&mut rng, rng_spread(p), assumed);
                // Both rigs inside what the matcher follows (see `RIGS`).
                let before = if change < 0.0 { rng.between(28.0, 50.0) - change } else { rng.between(25.0, 35.0) };
                let after = before + change;
                let mut rig = Rig::fresh();
                for _ in 0..6 {
                    let stretches = ordinary(&mut rng);
                    rig.session(rng.0.next_u64(), &player, Today::default(), before, &stretches);
                }
                let truth = after + player.lean;
                for s in 0..4 {
                    if s > 0 {
                        new[s - 1].push(rig.stored().map_or(f64::INFINITY, |v| (v - truth).abs()));
                        old[s - 1].push(rig.old.map_or(f64::INFINITY, |v| (v - truth).abs()));
                    }
                    let stretches = ordinary(&mut rng);
                    rig.session(rng.0.next_u64(), &player, Today::default(), after, &stretches);
                }
            }
            let cells = |v: &mut [Vec<f64>; 3]| {
                v.iter_mut()
                    .map(|v| {
                        v.sort_by(|a, b| a.total_cmp(b));
                        format!("{:4.1}/{:4.1}", quantile(v, 0.5), quantile(v, 0.9))
                    })
                    .collect::<Vec<_>>()
                    .join(" ")
            };
            writeln!(out, "{change:9} | {} | {}", cells(&mut new), cells(&mut old)).unwrap();
            // The bars. A change of 40 ms or more is followed at once: the
            // second session after it is seeded within 12 ms for nine
            // players in ten. One of 30 is at the edge of what counts as
            // large (25 ms from the stored lag, less the day's lean): at
            // once for half the players at least, and for nine in ten by
            // the third session. A small one slowly: within 15 ms by the
            // third session, nine in ten. And nobody is left with nothing.
            if assumed.lean_by_day == 4.0 && assumed.warm_up {
                let p90 = |v: &Vec<f64>| quantile(v, 0.9);
                if change.abs() >= 40.0 {
                    bar!(missed, p90(&new[0]) <= 12.0, "a change of {change} ms: the second session is seeded {:.1} ms out (p90)", p90(&new[0]));
                } else if change.abs() >= 30.0 {
                    bar!(missed, quantile(&new[0], 0.5) <= 10.0, "a change of {change} ms: the second session is seeded {:.1} ms out (median)", quantile(&new[0], 0.5));
                    bar!(missed, p90(&new[1]) <= 12.0, "a change of {change} ms: the third session is seeded {:.1} ms out (p90)", p90(&new[1]));
                } else {
                    bar!(missed, p90(&new[1]) <= 15.0, "a change of {change} ms: the third session is seeded {:.1} ms out (p90)", p90(&new[1]));
                }
                bar!(missed, quantile(&new[2], 1.0).is_finite(), "a change of {change} ms: somebody has nothing stored");
            }
        }
    }
    emit(&out);
    assert!(missed.is_empty(), "{}", missed.join("\n"));
}

fn rng_spread(p: u64) -> f64 {
    [8.0, 15.0, 25.0][(p % 3) as usize]
}

type Bad = (&'static str, fn(&mut Rng) -> (Today, Vec<Stretch>));

/// Sessions that are bad evidence: loose, short, or opening on fast
/// playing. The estimate should refuse them, or the cache barely move.
const SLOPPY: [Bad; 4] = [
    ("noodling over the click (spread 70)", |rng| (Today { spread: Some(70.0), ..Today::default() }, ordinary(rng))),
    ("very loose (spread 40)", |rng| (Today { spread: Some(40.0), ..Today::default() }, ordinary(rng))),
    ("five bars and out", |_| (Today::default(), vec![stretch(100.0, 1, 20)])),
    ("opens on fast playing, no warm-up", |rng| (Today::default(), opens_fast(rng, 5))),
];

/// An off day: the whole session tight and steady, but somewhere this player
/// is not as a rule (their lean moves 4 ms from day to day in this table).
/// Up to 25 ms out the cache moves a quarter of the way. Past that, nothing
/// in one session tells it from a rig that moved, and the cache takes it as
/// one; what is checked is that the next sessions take it back.
const OFF_DAY: [Bad; 5] = [
    ("played 12 ms behind all session", |rng| (Today { lean: 12.0, ..Today::default() }, ordinary(rng))),
    ("played 20 ms behind all session", |rng| (Today { lean: 20.0, ..Today::default() }, ordinary(rng))),
    ("played 35 ms behind all session", |rng| (Today { lean: 35.0, ..Today::default() }, ordinary(rng))),
    ("played 35 ms ahead all session", |rng| (Today { lean: -35.0, ..Today::default() }, ordinary(rng))),
    ("tiring: 40 ms later by the end", |rng| (Today { drift: 40.0, ..Today::default() }, ordinary(rng))),
];

/// One figure between the clicks from the first note to the last, with
/// nothing locked: it reads as a far slower rig, and must not be believed
/// from one session.
const FIGURES: [Bad; 2] = [
    ("only the 'e', 150 BPM, nothing locked", |_| {
        (Today::default(), vec![Stretch { bpm: 150.0, per_beat: 4, beats: 240, only: Some(1), scored_per_beat: 1 }])
    }),
    ("only the 'and', 190 BPM, nothing locked", |_| {
        (Today::default(), vec![Stretch { bpm: 190.0, per_beat: 2, beats: 240, only: Some(1), scored_per_beat: 1 }])
    }),
];

/// Six ordinary sessions, `times` bad ones, then ordinary ones again. Per
/// column: the largest and the p90 `|stored - truth|` over the players, and
/// how many have nothing stored. The return also has the furthest any one
/// bad session moved the stored lag, and how many it moved past 25 ms.
fn after_bad_sessions(index: usize, make: fn(&mut Rng) -> (Today, Vec<Stretch>), times: usize) -> ([Vec<f64>; 4], [Vec<f64>; 4], (f64, usize), usize, usize) {
    let mut slowest_back = 0usize;
    let mut new: [Vec<f64>; 4] = Default::default();
    let mut old: [Vec<f64>; 4] = Default::default();
    let mut moved_most: (f64, usize) = (0.0, 0);
    let mut lost = 0usize;
    for p in 0..players() as u64 {
        let mut rng = Rng::new(900_000 + p + index as u64 * 15_485_863 + times as u64 * 7);
        let player = Player::random(&mut rng, rng_spread(p), AS_ASSUMED);
        let rig_ms = rng.between(RIGS.0, RIGS.1);
        let truth = rig_ms + player.lean;
        let mut rig = Rig::fresh();
        for _ in 0..6 {
            let stretches = ordinary(&mut rng);
            rig.session(rng.0.next_u64(), &player, Today::default(), rig_ms, &stretches);
        }
        let mut note = |rig: &Rig, at: usize| {
            lost += rig.stored().is_none() as usize;
            new[at].push(rig.stored().map_or(f64::INFINITY, |v| (v - truth).abs()));
            old[at].push(rig.old.map_or(f64::INFINITY, |v| (v - truth).abs()));
        };
        note(&rig, 0);
        for _ in 0..times {
            let before = rig.stored();
            let (today, stretches) = make(&mut rng);
            rig.session(rng.0.next_u64(), &player, today, rig_ms, &stretches);
            if let (Some(before), Some(after)) = (before, rig.stored()) {
                moved_most.0 = moved_most.0.max((after - before).abs());
                moved_most.1 += ((after - before).abs() > 25.0) as usize;
            }
        }
        note(&rig, 1);
        let mut back = rig.stored().is_some_and(|v| (v - truth).abs() <= 25.0).then_some(0);
        for at in 2..4 {
            let stretches = ordinary(&mut rng);
            rig.session(rng.0.next_u64(), &player, Today::default(), rig_ms, &stretches);
            note(&rig, at);
            if back.is_none() && rig.stored().is_some_and(|v| (v - truth).abs() <= 25.0) {
                back = Some(at - 1);
            }
        }
        // Then on, until it is back within 25 ms (BACK_WITHIN sessions at
        // the most; one past that is "not back").
        let mut after = 2;
        while back.is_none() && after < BACK_WITHIN + 1 {
            let stretches = ordinary(&mut rng);
            rig.session(rng.0.next_u64(), &player, Today::default(), rig_ms, &stretches);
            after += 1;
            if rig.stored().is_some_and(|v| (v - truth).abs() <= 25.0) {
                back = Some(after);
            }
        }
        slowest_back = slowest_back.max(back.unwrap_or(BACK_WITHIN + 1));
    }
    for v in new.iter_mut().chain(old.iter_mut()) {
        v.sort_by(|a, b| a.total_cmp(b));
    }
    (new, old, moved_most, lost, slowest_back)
}

/// How many ordinary sessions after bad ones every player's stored lag must
/// be back within 25 ms by. The slowest are the loosest players (spread 25)
/// after two sessions of one figure between the clicks: the click's reading
/// of a loose player is refused more often than not, and a later-reading
/// figure needs 96 notes over agreeing sessions to be undone at once. At
/// 600 players the slowest of them takes 12.
const BACK_WITHIN: usize = 12;

fn bad_cells(v: &[Vec<f64>; 4]) -> String {
    let cells = v.iter().map(|v| format!("{:5.1}({:4.1})", quantile(v, 1.0), quantile(v, 0.9))).collect::<Vec<_>>().join(" ");
    format!("{cells} {:4}", v[3].iter().filter(|e| **e > 25.0).count())
}

#[test]
fn one_bad_session_cannot_wreck_the_cache() {
    let mut out = String::new();
    let mut missed: Vec<String> = Vec::new();
    let head = |out: &mut String, title: &str, what: &str| {
        writeln!(out, "\n## {title}: |stored - truth|, ms: the largest over {} players (p90 in brackets)", players()).unwrap();
        writeln!(out, "`moved`: the furthest one such session moved any player's stored lag; `>25`: players it moved more than 25 ms; `out`: players still more than 25 ms out at +2; `back`: the most ordinary sessions any player took to be back within 25 ms (0: never left; {} : not within {BACK_WITHIN})", BACK_WITHIN + 1).unwrap();
        writeln!(out, "{what:40} | moved >25 | new: before      after       +1          +2          out back | old: before      after       +1          +2          out").unwrap();
    };
    head(&mut out, "One sloppy session after six ordinary ones", "the session");
    for (b, (name, make)) in SLOPPY.iter().enumerate() {
        let (new, old, moved, lost, back) = after_bad_sessions(b, *make, 1);
        writeln!(out, "{name:40} | {:5.1} {:3} | {} {back:4} | {}", moved.0, moved.1, bad_cells(&new), bad_cells(&old)).unwrap();
        bar!(missed, back <= BACK_WITHIN, "{name}: somebody is not back within 25 ms {BACK_WITHIN} sessions later");
        // The bar: the stored lag moved 7 ms at most (a quarter of the 25 ms
        // that is still near, and the estimate's own error), nobody lost
        // their entry, and two ordinary sessions later nobody is further out
        // than the worst was before it.
        bar!(missed, moved.0 <= 7.0, "{name}: one session moved the stored lag {:.1} ms", moved.0);
        bar!(missed, lost == 0, "{name}: {lost} entries lost");
        bar!(missed, quantile(&new[3], 1.0) <= quantile(&new[0], 1.0) + 3.0, "{name}: {:.1} ms out two sessions later", quantile(&new[3], 1.0));
    }
    head(&mut out, "One off day after six ordinary sessions (and two in a row)", "the session");
    for (b, (name, make)) in OFF_DAY.iter().enumerate() {
        for times in [1, 2] {
            let (new, old, moved, lost, back) = after_bad_sessions(50 + b, *make, times);
            writeln!(out, "{:40} | {:5.1} {:3} | {} {back:4} | {}", format!("{name} x{times}"), moved.0, moved.1, bad_cells(&new), bad_cells(&old)).unwrap();
            bar!(missed, back <= BACK_WITHIN, "{name} x{times}: somebody is not back within 25 ms {BACK_WITHIN} sessions later");
            // The bars: nobody's entry is lost, and two ordinary sessions
            // later nine players in ten are within 10 ms again (15 after
            // two such days in a row). A day 12 ms
            // out moves at most one entry in fifty as a rig would have.
            bar!(missed, lost == 0, "{name} x{times}: {lost} entries lost");
            // (Two days in a row are, by the rule, where the player is now:
            // coming back from them takes a session longer.)
            let within = if times == 1 { 10.0 } else { 15.0 };
            bar!(missed, quantile(&new[3], 0.9) <= within, "{name} x{times}: p90 {:.1} ms out two sessions later", quantile(&new[3], 0.9));
            if name.contains("12 ms") && times == 1 {
                bar!(missed, moved.1 * 50 <= players(), "{name}: {} players' entries replaced", moved.1);
            }
        }
    }
    head(&mut out, "One figure between the clicks all session (and two sessions of it in a row)", "the session");
    for (b, (name, make)) in FIGURES.iter().enumerate() {
        for times in [1, 2] {
            let (new, old, moved, lost, back) = after_bad_sessions(100 + b, *make, times);
            writeln!(out, "{:40} | {:5.1} {:3} | {} {back:4} | {}", format!("{name} x{times}"), moved.0, moved.1, bad_cells(&new), bad_cells(&old)).unwrap();
            bar!(missed, back <= BACK_WITHIN, "{name} x{times}: somebody is not back within 25 ms {BACK_WITHIN} sessions later");
            // The bars: one such session moves nothing. Two in a row can be
            // believed (as two sessions on a slower rig would be); nine
            // players in ten are back within 10 ms two ordinary sessions
            // later.
            if times == 1 {
                bar!(missed, moved.0 <= 7.0, "{name}: one session moved the stored lag {:.1} ms", moved.0);
            }
            bar!(missed, lost == 0, "{name} x{times}: {lost} entries lost");
            bar!(missed, quantile(&new[3], 0.9) <= 10.0, "{name} x{times}: p90 {:.1} ms out two sessions later", quantile(&new[3], 0.9));
        }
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
fn a_rig_at_the_matchers_deadline() {
    let mut out = String::new();
    let mut missed: Vec<String> = Vec::new();
    writeln!(out, "\n## A new rig at and past what the matcher follows, nothing stored").unwrap();
    writeln!(out, "rig ms | new: stored after 1 (of {0}), within 8 ms; within 8 after 2 | old: stored after 2, within 8 ms", players()).unwrap();
    for rig_ms in [85.0, 95.0, 110.0, 130.0, 150.0] {
        let (mut new_1, mut new_ok_1, mut new_ok_2, mut old_2, mut old_ok_2) = (0, 0, 0, 0, 0);
        for p in 0..players() as u64 {
            let mut rng = Rng::new(7_000_000 + p + rig_ms as u64 * 31);
            let player = Player::random(&mut rng, rng_spread(p), AS_ASSUMED);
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
        // The bar: more of them right after two sessions than under the old
        // writer. (How many depends on the loop's deadline: past 110 ms a
        // note is too late for its tick whatever the calibration, so the
        // matched notes are the early tail and their median is early. That
        // is the matcher's, not the cache's; see the write-up.)
        bar!(missed, new_ok_2 > old_ok_2, "rig {rig_ms}: {new_ok_2} right after two sessions, {old_ok_2} under the old writer");
    }
    // The same rigs behind a name that had a 40 ms one: the stored lag is
    // what the matcher is seeded with, and it is 55 to 110 ms out. The
    // matcher half follows such a session, or not at all; either way it is
    // read against the click.
    writeln!(out, "\nThe same rigs replacing a 40 ms one (six sessions stored): within 8 ms of the new rig after the 1st, 2nd, 3rd and 4th session on it (of {0}); the old writer after the 4th", players()).unwrap();
    writeln!(out, "rig ms |  1st  2nd  3rd  4th  (4th: signed error p10/p50/p90 ms) | old 4th").unwrap();
    for rig_ms in [95.0, 110.0, 130.0, 150.0] {
        let mut ok = [0usize; 4];
        let mut old_ok = 0usize;
        let mut errors: Vec<f64> = Vec::new();
        for p in 0..players() as u64 {
            let mut rng = Rng::new(7_500_000 + p + rig_ms as u64 * 37);
            let player = Player::random(&mut rng, rng_spread(p), AS_ASSUMED);
            let mut rig = Rig::fresh();
            for _ in 0..6 {
                let stretches = ordinary(&mut rng);
                rig.session(rng.0.next_u64(), &player, Today::default(), 40.0, &stretches);
            }
            let truth = rig_ms + player.lean;
            for s in 0..4 {
                let stretches = ordinary(&mut rng);
                rig.session(rng.0.next_u64(), &player, Today::default(), rig_ms, &stretches);
                ok[s] += rig.stored().is_some_and(|v| (v - truth).abs() <= 8.0) as usize;
            }
            errors.push(rig.stored().map_or(f64::INFINITY, |v| v - truth));
            old_ok += rig.old.is_some_and(|v| (v - truth).abs() <= 8.0) as usize;
        }
        errors.sort_by(|a, b| a.total_cmp(b));
        writeln!(out, "{rig_ms:6} | {:4} {:4} {:4} {:4}  ({:6.1} {:6.1} {:6.1}) | {old_ok:4}", ok[0], ok[1], ok[2], ok[3], quantile(&errors, 0.1), quantile(&errors, 0.5), quantile(&errors, 0.9)).unwrap();
        // The bar: more right after four sessions than under the old writer,
        // and six in ten at least. (Not nine: where the matcher does follow
        // such a rig, its deadline cuts the late notes and what it pairs is
        // early; see the write-up.)
        bar!(missed, ok[3] > old_ok && ok[3] * 10 >= players() * 6, "a 40 ms rig replaced by a {rig_ms} ms one: {} of {} right after four sessions, {old_ok} under the old writer", ok[3], players());
    }
    emit(&out);
    assert!(missed.is_empty(), "{}", missed.join("\n"));
}

/// A player who plays nothing but fast subdivisions, on grids too fine to be
/// evidence a lag can be made from: a stored lag is kept as it is (and kept
/// from running out, which `calibration_cache`'s tests show), and none is
/// ever made.
#[test]
fn fast_playing_alone_keeps_an_entry_and_never_makes_one() {
    let mut out = String::new();
    let mut missed: Vec<String> = Vec::new();
    let fast = |rng: &mut Rng| -> Vec<Stretch> { (0..4).map(|_| stretch(rng.between(100.0, 150.0).round(), 4, 64)).collect() };
    let (mut made, mut kept_err, mut moved) = (0usize, Vec::new(), 0usize);
    for p in 0..players() as u64 {
        let mut rng = Rng::new(61_000_000 + p);
        let player = Player::random(&mut rng, rng_spread(p), AS_ASSUMED);
        let rig_ms = rng.between(RIGS.0, RIGS.1);
        // Nothing stored, six fast sessions.
        let mut rig = Rig::fresh();
        for _ in 0..6 {
            let stretches = fast(&mut rng);
            rig.session(rng.0.next_u64(), &player, Today::default(), rig_ms, &stretches);
        }
        made += rig.new.stored(INSTRUMENT, DEVICE).is_some() as usize;
        // A right entry from three ordinary sessions, then six fast ones.
        let mut rig = Rig::fresh();
        for _ in 0..3 {
            let stretches = ordinary(&mut rng);
            rig.session(rng.0.next_u64(), &player, Today::default(), rig_ms, &stretches);
        }
        let before = rig.stored();
        for _ in 0..6 {
            let stretches = fast(&mut rng);
            rig.session(rng.0.next_u64(), &player, Today::default(), rig_ms, &stretches);
        }
        moved += (rig.stored() != before) as usize;
        kept_err.push(rig.stored().map_or(f64::INFINITY, |v| (v - rig_ms - player.lean).abs()));
    }
    kept_err.sort_by(|a, b| a.total_cmp(b));
    writeln!(out, "\n## Nothing but sixteenths at 100 to 150 BPM, six sessions, {} players", players()).unwrap();
    writeln!(out, "with nothing stored: {made} got an entry").unwrap();
    writeln!(
        out,
        "with a lag stored: {moved} had it moved by the fast sessions; it ended median {:.1}, p90 {:.1}, max {:.1} ms from the truth",
        quantile(&kept_err, 0.5),
        quantile(&kept_err, 0.9),
        quantile(&kept_err, 1.0)
    )
    .unwrap();
    bar!(missed, made == 0, "{made} entries made from fine-grid notes alone");
    bar!(missed, moved == 0, "{moved} stored lags moved by fine-grid notes alone");
    emit(&out);
    assert!(missed.is_empty(), "{}", missed.join("\n"));
}

/// Forty sessions of whatever comes: ordinary ones, sloppy ones, off days,
/// figures between the clicks, fast ones the evidence cannot use, and the rig
/// changing twice. The stored lag is always a figure a rig can have, and
/// three ordinary sessions in a row on one rig bring it back: 98 times in
/// 100 within 10 ms, never past 25.
#[test]
fn the_cache_never_diverges() {
    let mut missed: Vec<String> = Vec::new();
    let mut settled: Vec<f64> = Vec::new();
    for p in 0..players() as u64 {
        let mut rng = Rng::new(31_000_000 + p);
        let player = Player::random(&mut rng, rng_spread(p), AS_ASSUMED);
        let mut rig_ms = rng.between(RIGS.0, RIGS.1);
        let mut rig = Rig::fresh();
        let mut ordinary_run = 0;
        for s in 0..40 {
            if s == 13 || s == 27 {
                rig_ms = rng.between(RIGS.0, RIGS.1);
                ordinary_run = 0;
            }
            let kind = rng.unit();
            let (today, stretches, is_ordinary) = if kind < 0.6 {
                (Today::default(), ordinary(&mut rng), true)
            } else if kind < 0.8 {
                let (today, stretches) = rng.pick(&SLOPPY).1(&mut rng);
                (today, stretches, false)
            } else if kind < 0.9 {
                let (today, stretches) = if rng.unit() < 0.7 { rng.pick(&OFF_DAY).1(&mut rng) } else { rng.pick(&FIGURES).1(&mut rng) };
                (today, stretches, false)
            } else {
                // Nothing but fast sixteenths and sextuplets.
                (Today::default(), (0..4).map(|_| stretch(rng.between(120.0, 180.0).round(), rng.pick(&[4, 6]), 64)).collect(), false)
            };
            rig.session(rng.0.next_u64(), &player, today, rig_ms, &stretches);
            if let Some(stored) = rig.stored() {
                bar!(missed, stored.is_finite() && (0.0..=200.0).contains(&stored), "player {p}, session {s}: stored {stored}");
            }
            ordinary_run = if is_ordinary { ordinary_run + 1 } else { 0 };
            if ordinary_run >= 3 {
                let err = rig.stored().map_or(f64::INFINITY, |v| (v - (rig_ms + player.lean)).abs());
                settled.push(err);
                bar!(missed, err <= 25.0, "player {p}, session {s}: {err:.1} ms out after three ordinary sessions on a {rig_ms:.0} ms rig");
            }
        }
    }
    settled.sort_by(|a, b| a.total_cmp(b));
    let past_ten = settled.iter().filter(|e| **e > 10.0).count();
    bar!(missed, past_ten * 50 <= settled.len(), "{past_ten} of {} checks past 10 ms", settled.len());
    emit(&format!(
        "\n## Forty mixed sessions (6 in 10 ordinary, 2 sloppy, 1 an off day or a figure between the clicks, 1 all fast), two changes of rig, {} players\nAfter three ordinary sessions in a row on one rig ({} checks), |stored - truth| ms: median {:.1}, p90 {:.1}, p99 {:.1}, max {:.1}; past 10 ms: {past_ten}\n",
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


