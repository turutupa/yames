//! Songs' clock (`ScheduleRun::with_song_clock` / `note_song_beat`, 7ebe0bfb)
//! against the clock it replaced (`note_quarter_in_bar`, bac9df9a), and the
//! seeks it was written for.
//!
//! The transport is simulated the way `timing.rs` sees it: one notification
//! per metrical beat carrying the written tick, the loop pass and the start of
//! the buffer it was rendered in; the analyzer's 5 ms loop drains beats and
//! onsets as they arrive and calls `settle` between them.

use super::*;

const TPQ: u32 = TICKS_PER_QUARTER;

/// xorshift64*, so every scenario is the same on every run.
struct Rng(u64);

impl Rng {
    fn new(seed: u64) -> Self {
        Self(seed.wrapping_mul(0x9E37_79B9_7F4A_7C15) | 1)
    }
    fn next(&mut self) -> u64 {
        self.0 ^= self.0 >> 12;
        self.0 ^= self.0 << 25;
        self.0 ^= self.0 >> 27;
        self.0.wrapping_mul(0x2545_F491_4F6C_DD1D)
    }
    fn unit(&mut self) -> f64 {
        (self.next() >> 11) as f64 / (1u64 << 53) as f64
    }
    fn pick<T: Copy>(&mut self, of: &[T]) -> T {
        of[(self.next() % of.len() as u64) as usize]
    }
    fn chance(&mut self, p: f64) -> bool {
        self.unit() < p
    }
}

/// A range of a song in quarter-note meters: each bar is (quarters, bpm).
#[derive(Clone)]
struct Piece {
    bars: Vec<(u32, f64)>,
    schedule: ScoreSchedule,
}

impl Piece {
    fn quarters(&self) -> u32 {
        self.bars.iter().map(|b| b.0).sum()
    }
    /// (bar beat, beats in the bar, bpm) of quarter `q` of a pass.
    fn quarter(&self, q: u32) -> (u32, u32, f64) {
        let mut at = 0;
        for &(per_bar, bpm) in &self.bars {
            if q < at + per_bar {
                return (q - at, per_bar, bpm);
            }
            at += per_bar;
        }
        unreachable!("quarter {q} is past the range")
    }
}

/// One notification, as `BeatTick::song_position` carries it.
#[derive(Clone, Copy, Debug)]
struct Beat {
    tick: u32,
    pass: u32,
    buffer_ns: u64,
    wall_ms: f64,
    bar_beat: u32,
    per_bar: u32,
}

/// What the transport did: its beats, and when each written onset sounded
/// (pass, id, ms) for whoever wants to play along.
#[derive(Default)]
struct Timeline {
    beats: Vec<Beat>,
    notes: Vec<(u32, u32, f64)>,
    /// Where the clock is when the next segment starts.
    cursor_ms: f64,
}

const RANGE_START: u32 = 7 * 4 * TPQ;

impl Timeline {
    fn starting_at(ms: f64) -> Self {
        Self { cursor_ms: ms, ..Self::default() }
    }

    /// The transport plays from `from_q` (quarters into the range, may be
    /// fractional) to `to_q` on engine pass `pass`; `lap` is the pass the
    /// grade should report the notes on.
    fn play(&mut self, piece: &Piece, from_q: f64, to_q: f64, pass: u32, lap: u32) {
        let total = piece.quarters() as f64;
        let to_q = to_q.min(total);
        // Wall time of a fractional quarter of this segment.
        let start_ms = self.cursor_ms;
        let time_of = |q: f64| -> f64 {
            let mut t = start_ms;
            let mut at = from_q;
            while at < q - 1e-12 {
                let whole = at.floor();
                let next = (whole + 1.0).min(q);
                let (_, _, bpm) = piece.quarter(whole as u32);
                t += (next - at) * 60_000.0 / bpm;
                at = next;
            }
            t
        };
        let mut q = from_q.ceil() as u32;
        while (q as f64) < to_q {
            let (bar_beat, per_bar, _) = piece.quarter(q);
            let wall_ms = time_of(q as f64);
            self.beats.push(Beat {
                tick: RANGE_START + q * TPQ,
                pass,
                // A buffer of 256 frames at 48 kHz is ~5 ms; it started a
                // little before its beat sounds.
                buffer_ns: ((wall_ms - 8.0) * 1e6) as u64,
                wall_ms,
                bar_beat,
                per_bar,
            });
            q += 1;
        }
        for o in &piece.schedule.onsets {
            if o.beat >= from_q - 1e-9 && o.beat < to_q - 1e-9 {
                self.notes.push((lap, o.id, time_of(o.beat)));
            }
        }
        self.cursor_ms = time_of(to_q);
    }
}

/// Played onsets: the written notes at `lag` ± `jitter`, some dropped, some
/// added, and a little noodling before the first beat.
struct Player {
    lag_ms: f64,
    jitter_ms: f64,
    drop: f64,
    extra: f64,
    count_in_noodles: bool,
}

impl Player {
    const CLEAN: Player = Player { lag_ms: 0.0, jitter_ms: 0.0, drop: 0.0, extra: 0.0, count_in_noodles: false };

    fn play(&self, timeline: &Timeline, rng: &mut Rng, skip: &[(u32, u32)]) -> Vec<PlayedOnset> {
        let mut out = Vec::new();
        if self.count_in_noodles {
            if let Some(first) = timeline.beats.first() {
                out.push(PlayedOnset { time_ms: first.wall_ms - 900.0, amplitude: 0.3, confidence: 0.8 });
                out.push(PlayedOnset { time_ms: first.wall_ms - 430.0, amplitude: 0.3, confidence: 0.8 });
            }
        }
        for &(lap, id, t) in &timeline.notes {
            if skip.contains(&(lap, id)) || rng.chance(self.drop) {
                continue;
            }
            let jitter = (rng.unit() * 2.0 - 1.0) * self.jitter_ms;
            out.push(PlayedOnset {
                time_ms: t + self.lag_ms + jitter,
                amplitude: 0.4 + 0.5 * rng.unit() as f32,
                confidence: 0.7 + 0.3 * rng.unit() as f32,
            });
            if rng.chance(self.extra) {
                out.push(PlayedOnset { time_ms: t + self.lag_ms + 140.0, amplitude: 0.3, confidence: 0.7 });
            }
        }
        out.sort_by(|a, b| a.time_ms.total_cmp(&b.time_ms));
        out
    }
}

/// How the run hears about beats: the old way or the new.
#[derive(Clone, Copy)]
enum Clock {
    /// `note_quarter_in_bar`, as `timing.rs` called it before 7ebe0bfb (a
    /// song tick's `is_downbeat` is `sub == 0`, so every beat is one).
    Quarters,
    /// `note_song_beat`.
    Song,
}

/// The analyzer's loop over a run: beats as they reach the beat log, onsets a
/// detector's latency after they were played, `settle` every 5 ms.
fn drive(mut run: ScheduleRun, clock: Clock, beats: &[Beat], played: &[PlayedOnset]) -> (Vec<LiveOnset>, ScheduleReport) {
    let first = beats.iter().map(|b| b.wall_ms).fold(f64::MAX, f64::min);
    let end = beats
        .iter()
        .map(|b| b.wall_ms)
        .chain(played.iter().map(|p| p.time_ms))
        .fold(f64::MIN, f64::max)
        + 6000.0;
    let (mut b, mut p) = (0, 0);
    let mut live = Vec::new();
    let mut now = first.min(played.first().map_or(f64::MAX, |p| p.time_ms)) - 50.0;
    while now <= end {
        // A beat is logged once it is heard; a note once the detector has it.
        while b < beats.len() && beats[b].wall_ms + 2.0 <= now {
            let x = beats[b];
            match clock {
                Clock::Quarters => run.note_quarter_in_bar(true, x.wall_ms, x.per_bar),
                Clock::Song => run.note_song_beat(x.tick, x.pass, x.buffer_ns, x.wall_ms, x.bar_beat, x.per_bar),
            }
            b += 1;
        }
        while p < played.len() && played[p].time_ms + 25.0 <= now {
            run.note_onset(played[p]);
            p += 1;
        }
        run.settle(now, &mut live);
        now += 5.0;
    }
    let report = run.report(&weights_for_songs()).expect("a beat map");
    (live, report)
}

fn weights_for_songs() -> ScoreWeights {
    crate::instrument::Instrument::ElectricGuitar.profile().score_weights
}

fn song_clock(start_q: f64, quarter_ms: f64, fence_ns: u64) -> Option<(SongScoreClock, u64)> {
    Some((
        SongScoreClock {
            range_start_tick: RANGE_START,
            start_tick: RANGE_START + (start_q * TPQ as f64).round() as u32,
            quarter_ms,
            seek_after_ns: Some(fence_ns),
        },
        fence_ns,
    ))
}

fn close(a: f64, b: f64) -> bool {
    (a - b).abs() <= 1e-6 * a.abs().max(b.abs()).max(1.0)
}

fn same_opt(a: Option<f64>, b: Option<f64>) -> bool {
    match (a, b) {
        (Some(a), Some(b)) => close(a, b),
        (None, None) => true,
        _ => false,
    }
}

/// Every verdict, live and final, the same. The differences, if any.
fn differences(old: &(Vec<LiveOnset>, ScheduleReport), new: &(Vec<LiveOnset>, ScheduleReport)) -> Vec<String> {
    let (old_live, old) = old;
    let (new_live, new) = new;
    let mut out = Vec::new();
    let row = |l: &LiveOnset| (l.pass, l.id, l.state);
    let (a, b): (Vec<_>, Vec<_>) = (old_live.iter().map(row).collect(), new_live.iter().map(row).collect());
    if a != b {
        out.push(format!("live verdicts {a:?} vs {b:?}"));
    }
    for (a, b) in old_live.iter().zip(new_live) {
        if !same_opt(a.deviation_ms, b.deviation_ms) {
            out.push(format!("live deviation {a:?} vs {b:?}"));
        }
    }
    let res = |r: &OnsetResult| (r.pass, r.id, r.state, r.accent_heard);
    let (a, b): (Vec<_>, Vec<_>) = (old.results.iter().map(res).collect(), new.results.iter().map(res).collect());
    if a != b {
        out.push(format!("results {a:?} vs {b:?}"));
    }
    for (a, b) in old.results.iter().zip(&new.results) {
        if !same_opt(a.deviation_ms, b.deviation_ms) {
            out.push(format!("deviation {a:?} vs {b:?}"));
        }
    }
    if old.extras.len() != new.extras.len()
        || old.extras.iter().zip(&new.extras).any(|(a, b)| a.pass != b.pass || !close(a.beat, b.beat))
    {
        out.push(format!("extras {:?} vs {:?}", old.extras, new.extras));
    }
    if old.passes != new.passes {
        out.push(format!("passes {} vs {}", old.passes, new.passes));
    }
    for (name, a, b) in [
        ("score", old.score, new.score),
        ("interval_consistency", old.interval_consistency, new.interval_consistency),
        ("grid_alignment", old.grid_alignment, new.grid_alignment),
        ("hit_completeness", old.hit_completeness, new.hit_completeness),
        ("onset_efficiency", old.onset_efficiency, new.onset_efficiency),
    ] {
        if (a - b).abs() > 1e-3 {
            out.push(format!("{name} {a} vs {b}"));
        }
    }
    let (a, b) = (format!("{:.3?}", old.grade), format!("{:.3?}", new.grade));
    if a != b {
        out.push(format!("grade {a} vs {b}"));
    }
    out
}

/// A written part: per quarter one of a few figures, ids in order.
fn written(rng: &mut Rng, quarters: u32, loops: bool) -> ScoreSchedule {
    const FIGURES: &[&[f64]] = &[
        &[0.0],
        &[0.0, 0.5],
        &[0.0, 0.25, 0.5, 0.75],
        &[0.0, 0.75],
        &[0.5],
        &[],
        &[0.0, 0.5, 0.75],
    ];
    let mut onsets = Vec::new();
    for q in 0..quarters {
        for &f in rng.pick(FIGURES) {
            let id = onsets.len() as u32;
            onsets.push(ExpectedOnset {
                id,
                beat: q as f64 + f,
                note_ids: vec![id],
                soft: id % 7 == 3,
                accent: id % 5 == 0,
            });
        }
    }
    ScoreSchedule { onsets, length_beats: quarters as f64, loops }
}

fn piece(rng: &mut Rng, loops: bool) -> Piece {
    let base = rng.pick(&[60.0, 84.0, 120.0, 150.0, 200.0]);
    let bar_count = rng.pick(&[2usize, 4, 6]);
    let per_bar = rng.pick(&[4u32, 3, 2, 5]);
    let step_at = rng.pick(&[usize::MAX, 1, 3]);
    let step = rng.pick(&[0.8, 1.25]);
    let bars: Vec<(u32, f64)> = (0..bar_count)
        .map(|i| (per_bar, if i >= step_at { base * step } else { base }))
        .collect();
    let quarters = bars.iter().map(|b| b.0).sum();
    let schedule = written(rng, quarters, loops);
    Piece { bars, schedule }
}

// ──────────────────────────────────────────────────────────────────────
// 1. A plain play grades exactly as it did before the song clock
// ──────────────────────────────────────────────────────────────────────

/// Plain plays — from the top of the range, no seek — through both clocks:
/// quarter meters with tempo steps, loops of up to four passes, stops anywhere
/// in the last pass (just after a loop's seam too), and players who drag, rush,
/// drop and add notes. `opening_quarter_ms` is what the song clock is told the
/// range's first quarter lasts; `None` sends the range's real tempo, as the
/// frontend does.
fn plain_plays(opening_quarter_ms: Option<f64>) -> (usize, Vec<String>) {
    let mut checked = 0;
    let mut failures = Vec::new();
    for seed in 0..240u64 {
        let mut rng = Rng::new(seed);
        let loops = rng.chance(0.5);
        let piece = piece(&mut rng, loops);
        let quarters = piece.quarters() as f64;
        let passes = if loops { rng.pick(&[1u32, 2, 3, 4]) } else { 1 };
        // Where the player pressed Stop: the end, or somewhere in the last pass.
        let stop_q = if rng.chance(0.3) { rng.pick(&[1.0, 2.5, quarters - 0.5]).max(0.5) } else { quarters };
        let mut timeline = Timeline::starting_at(2000.0);
        for pass in 0..passes {
            let to = if pass + 1 == passes { stop_q } else { quarters };
            timeline.play(&piece, 0.0, to, pass, pass);
        }
        let player = Player {
            lag_ms: rng.pick(&[0.0, 25.0, 60.0, 110.0, -15.0]),
            jitter_ms: rng.pick(&[0.0, 8.0, 20.0]),
            drop: rng.pick(&[0.0, 0.1, 0.3]),
            extra: rng.pick(&[0.0, 0.05]),
            count_in_noodles: rng.chance(0.5),
        };
        let played = player.play(&timeline, &mut rng, &[]);
        if played.is_empty() || timeline.beats.is_empty() {
            continue;
        }
        // A Take stopped on its first beat is timed at the song's tempo, not
        // 120: `a_take_stopped_on_its_first_beat_is_timed_at_the_songs_tempo`.
        if opening_quarter_ms.is_none() && timeline.beats.len() < 2 {
            continue;
        }
        let seed_ms = rng.pick(&[None, Some(30.0), Some(player.lag_ms)]);
        let correct_lag = rng.chance(0.25);
        let quarter_ms = opening_quarter_ms.unwrap_or(60_000.0 / piece.bars[0].1);
        let make = || {
            ScheduleRun::new(piece.schedule.clone())
                .with_calibration_seed(seed_ms)
                .with_lag_correction(correct_lag)
        };
        // Loaded before Play, as `useSongSchedulePush` does while stopped.
        let new_run = make().with_song_clock(Some((
            SongScoreClock { range_start_tick: RANGE_START, start_tick: RANGE_START, quarter_ms, seek_after_ns: None },
            1,
        )));
        let old = drive(make(), Clock::Quarters, &timeline.beats, &played);
        let new = drive(new_run, Clock::Song, &timeline.beats, &played);
        assert!(!old.1.results.is_empty(), "seed {seed}: nothing graded");
        let label = format!("seed {seed} (loops {loops}, {passes} passes, stop {stop_q}, {:?})", piece.bars);
        if opening_quarter_ms.is_some() {
            failures.extend(differences(&old, &new).into_iter().map(|d| format!("{label}: {d}")));
        } else {
            // The reports must be identical. A live verdict may differ only on
            // a note of the first quarter, which `settle` can decide while one
            // beat is logged: its window is then sized from the tempo the
            // clock assumes (the old one 120 BPM, the new one the song's).
            let reports = differences(&(Vec::new(), old.1.clone()), &(Vec::new(), new.1.clone()));
            failures.extend(reports.into_iter().map(|d| format!("{label}: {d}")));
            let key = |l: &LiveOnset| (l.pass, l.id);
            if old.0.iter().map(key).collect::<Vec<_>>() != new.0.iter().map(key).collect::<Vec<_>>() {
                failures.push(format!("{label}: live rows differ"));
            }
            for (a, b) in old.0.iter().zip(&new.0) {
                let same = a.state == b.state && same_opt(a.deviation_ms, b.deviation_ms);
                let first_quarter = b.pass == 0 && piece.schedule.onsets[b.id as usize].beat < 1.0;
                if !same && !first_quarter {
                    failures.push(format!("{label}: live {a:?} vs {b:?}"));
                }
            }
        }
        checked += 1;
    }
    (checked, failures)
}

/// With the old clock's own fallback for the opening quarter, the song clock
/// gives every verdict, live and final, exactly as the quarter count did.
#[test]
fn a_plain_song_play_grades_the_same_on_the_song_clock_as_on_the_quarter_count() {
    let (checked, failures) = plain_plays(Some(500.0));
    assert!(failures.is_empty(), "{} differences:\n{}", failures.len(), failures.join("\n"));
    assert!(checked >= 200, "only {checked} scenarios ran");
}

/// With the tempo the frontend really sends, the final report is still
/// identical, and so is every live verdict after the first quarter. One in the
/// first quarter can change when it is decided before the second beat is
/// logged: the old clock sized its window for 120 BPM whatever the song's
/// tempo, the song clock for the song's (seeds 33, 75, 195, 228 of 240: a note
/// 45 ms early at 150 BPM is outside the 40 ms window the report uses too).
#[test]
fn a_plain_song_play_at_the_songs_tempo_reports_the_same_and_lights_the_same_after_the_first_beat() {
    let (checked, failures) = plain_plays(None);
    assert!(failures.is_empty(), "{} differences:\n{}", failures.len(), failures.join("\n"));
    assert!(checked >= 200, "only {checked} scenarios ran");
}

/// The other way a plain play grades differently: a Take stopped while only
/// its first beat was logged. The quarter count had no second beat to read a
/// tempo from and assumed 120 BPM; the song clock uses the range's tempo,
/// which `useSongsSession` sends as `quarterMs`.
#[test]
fn a_take_stopped_on_its_first_beat_is_timed_at_the_songs_tempo() {
    // 60 BPM, eighths: the "and" of beat 1 is at 500 ms, not 250.
    let schedule = ScoreSchedule { onsets: (0..4).map(|i| ExpectedOnset { id: i, beat: i as f64 / 2.0, note_ids: vec![i], soft: false, accent: false }).collect(), length_beats: 2.0, loops: false };
    let beats = [Beat { tick: RANGE_START, pass: 0, buffer_ns: 10, wall_ms: 1000.0, bar_beat: 0, per_bar: 4 }];
    let played: Vec<PlayedOnset> = [1000.0, 1500.0].iter().map(|&t| PlayedOnset { time_ms: t, amplitude: 0.6, confidence: 1.0 }).collect();
    let new = ScheduleRun::new(schedule.clone()).with_song_clock(song_clock(0.0, 1000.0, 1));
    let (_, new) = drive(new, Clock::Song, &beats, &played);
    let (_, old) = drive(ScheduleRun::new(schedule), Clock::Quarters, &beats, &played);
    assert_eq!(graded(&new)[..2], [(0, 0, OnsetState::Hit), (0, 1, OnsetState::Hit)]);
    assert!(new.results[1].deviation_ms.unwrap().abs() < 1e-6);
    assert!(old.results[1].deviation_ms.map_or(true, |d| d.abs() > 200.0), "{:?}", old.results[1]);
}

// ──────────────────────────────────────────────────────────────────────
// 2. The seeks it was written for
// ──────────────────────────────────────────────────────────────────────

/// Sixteen bars of 4/4 at 100 BPM, eighths, the first note of bar 1 on beat 2
/// (a pickup rest), so a seek before the first note can be asked for.
fn sixteen_bars(loops: bool) -> Piece {
    let quarters = 64u32;
    let onsets = (2..quarters * 2)
        .map(|i| ExpectedOnset { id: i - 2, beat: i as f64 / 2.0, note_ids: vec![i - 2], soft: false, accent: false })
        .collect();
    Piece {
        bars: vec![(4, 100.0); 16],
        schedule: ScoreSchedule { onsets, length_beats: quarters as f64, loops },
    }
}

fn ids_from(piece: &Piece, beat: f64) -> Vec<u32> {
    piece.schedule.onsets.iter().filter(|o| o.beat >= beat - 1e-9).map(|o| o.id).collect()
}

/// Beats from before the seek still in the beat log: rendered in buffers that
/// began before the seek was acknowledged, some of them sounding after it.
fn stale(piece: &Piece, from_q: u32, count: u32, pass: u32, fence_ns: u64, wall_ms: f64) -> Vec<Beat> {
    (0..count)
        .map(|i| {
            let (bar_beat, per_bar, _) = piece.quarter(from_q + i);
            Beat {
                tick: RANGE_START + (from_q + i) * TPQ,
                pass,
                buffer_ns: fence_ns - 1 - i as u64,
                wall_ms: wall_ms + i as f64 * 120.0,
                bar_beat,
                per_bar,
            }
        })
        .collect()
}

fn graded(report: &ScheduleReport) -> Vec<(u32, u32, OnsetState)> {
    report.results.iter().map(|r| (r.pass, r.id, r.state)).collect()
}

/// The run a seek loads: a new schedule, fenced at the seek's acknowledgement.
fn seeked_run(piece: &Piece, at_q: f64, fence_ns: u64) -> ScheduleRun {
    ScheduleRun::new(piece.schedule.clone())
        .with_song_clock(song_clock(at_q, 600.0, fence_ns))
        .with_calibration_seed(Some(40.0))
}

/// Every note from the clicked tick on is owed and heard, none before it is
/// asked for, and the live verdicts agree.
fn assert_grades_from(label: &str, piece: &Piece, at_q: f64, live: &[LiveOnset], report: &ScheduleReport, missing: &[(u32, u32)]) {
    let want: Vec<(u32, u32, OnsetState)> = ids_from(piece, at_q)
        .into_iter()
        .map(|id| (0, id, if missing.contains(&(0, id)) { OnsetState::Miss } else { OnsetState::Hit }))
        .collect();
    assert_eq!(graded(report), want, "{label}: report");
    // Live verdicts stop at the last beat the transport logged: the end of a
    // song logs no beat after it, so the notes inside its last beat are only
    // in the report (`settle`'s rule, the same on either clock).
    let last_beat = piece.quarters() as f64 - 1.0;
    let live_want: Vec<_> = want
        .iter()
        .copied()
        .filter(|&(_, id, _)| piece.schedule.onsets[id as usize].beat <= last_beat)
        .collect();
    let live_rows: Vec<_> = live.iter().map(|l| (l.pass, l.id, l.state)).collect();
    assert_eq!(live_rows, live_want, "{label}: live");
    for r in report.results.iter().filter(|r| r.state == OnsetState::Hit) {
        // Songs' report is uncorrected: the player's 40 ms is in it.
        assert!((r.deviation_ms.unwrap() - 40.0).abs() < 1.0, "{label}: {r:?}");
    }
    for l in live.iter().filter(|l| l.state == OnsetState::Hit) {
        assert!(l.deviation_ms.unwrap().abs() < 3.0, "{label}: live lag not taken out {l:?}");
    }
}

const DRAGGING: Player = Player { lag_ms: 40.0, ..Player::CLEAN };

/// A click on bar 6 beat 3's "and" while bar 2 plays.
#[test]
fn a_seek_during_graded_playback_grades_from_the_clicked_eighth() {
    let piece = sixteen_bars(false);
    let at_q = 5.0 * 4.0 + 2.5;
    let fence = 50_000_000_000;
    let mut beats = stale(&piece, 5, 3, 0, fence, 50_000.0);
    let mut timeline = Timeline::starting_at(50_020.0);
    timeline.play(&piece, at_q, 64.0, 0, 0);
    beats.extend(timeline.beats.iter().copied());
    let missing = [(0, 60), (0, 61)];
    let played = DRAGGING.play(&timeline, &mut Rng::new(1), &missing);
    let (live, report) = drive(seeked_run(&piece, at_q, fence), Clock::Song, &beats, &played);
    assert_eq!(report.results[0].id, 43, "bar 6 beat 3's and is the 44th eighth");
    assert_grades_from("mid-bar seek", &piece, at_q, &live, &report, &missing);
}

/// A seek to a bar line grades exactly as Play from that bar on a range that
/// starts there would have: same verdicts, same deviations, same score.
#[test]
fn a_seek_to_a_bar_grades_as_a_fresh_play_from_that_bar() {
    let piece = sixteen_bars(false);
    let bar = 9u32;
    let at_q = bar as f64 * 4.0;
    let fence = 70_000_000_000;
    let mut beats = stale(&piece, 2, 4, 0, fence, 70_000.0);
    let mut timeline = Timeline::starting_at(70_030.0);
    timeline.play(&piece, at_q, 64.0, 0, 0);
    beats.extend(timeline.beats.iter().copied());
    let player = Player { lag_ms: 35.0, jitter_ms: 12.0, drop: 0.1, extra: 0.05, count_in_noodles: false };
    let played = player.play(&timeline, &mut Rng::new(9), &[]);
    let (_, seeked) = drive(seeked_run(&piece, at_q, fence), Clock::Song, &beats, &played);

    // The same bars as their own range, through the old clock.
    let offset = ids_from(&piece, at_q)[0];
    let tail = ScoreSchedule {
        onsets: piece
            .schedule
            .onsets
            .iter()
            .filter(|o| o.beat >= at_q)
            .map(|o| ExpectedOnset { id: o.id - offset, beat: o.beat - at_q, ..o.clone() })
            .collect(),
        length_beats: 64.0 - at_q,
        loops: false,
    };
    let fresh_beats: Vec<Beat> = timeline.beats.clone();
    let fresh = ScheduleRun::new(tail).with_calibration_seed(Some(40.0));
    let (_, fresh) = drive(fresh, Clock::Quarters, &fresh_beats, &played);
    let shifted: Vec<_> = fresh.results.iter().map(|r| (r.pass, r.id + offset, r.state)).collect();
    assert_eq!(graded(&seeked), shifted);
    for (a, b) in seeked.results.iter().zip(&fresh.results) {
        assert!(same_opt(a.deviation_ms, b.deviation_ms), "{a:?} vs {b:?}");
    }
    assert!((seeked.score - fresh.score).abs() < 1e-3, "{} vs {}", seeked.score, fresh.score);
    assert_eq!(format!("{:.3?}", seeked.grade), format!("{:.3?}", fresh.grade));
}

/// A loop played three times round, a note dropped in the second: each pass
/// is graded on its own pass number, from the top of the portion.
#[test]
fn loop_passes_are_graded_each_from_the_top_of_the_portion() {
    let mut piece = sixteen_bars(true);
    piece.bars.truncate(2);
    piece.schedule.length_beats = 8.0;
    piece.schedule.onsets.retain(|o| o.beat < 8.0);
    let mut timeline = Timeline::starting_at(3000.0);
    for pass in 0..3 {
        timeline.play(&piece, 0.0, 8.0, pass, pass);
    }
    let missing = [(1, 5)];
    let played = DRAGGING.play(&timeline, &mut Rng::new(2), &missing);
    let run = ScheduleRun::new(piece.schedule.clone())
        .with_song_clock(song_clock(0.0, 600.0, 1))
        .with_calibration_seed(Some(40.0));
    let (live, report) = drive(run, Clock::Song, &timeline.beats, &played);
    let want: Vec<_> = (0..3u32)
        .flat_map(|p| (0..14u32).map(move |id| (p, id, if (p, id) == (1, 5) { OnsetState::Miss } else { OnsetState::Hit })))
        .collect();
    assert_eq!(graded(&report), want);
    assert_eq!(report.passes, 3);
    // The last eighth of the last pass is after the last logged beat.
    assert_eq!(live.iter().map(|l| (l.pass, l.id, l.state)).collect::<Vec<_>>(), want[..want.len() - 1]);
}

/// A click into the middle of a looping portion while the transport is on its
/// fifth time round: the rest of that pass is pass 0 from the clicked note,
/// then every pass after it is whole.
#[test]
fn a_seek_into_the_middle_of_a_loop_grades_the_rest_of_that_pass_then_whole_passes() {
    let mut piece = sixteen_bars(true);
    piece.bars.truncate(4);
    piece.schedule.length_beats = 16.0;
    piece.schedule.onsets.retain(|o| o.beat < 16.0);
    let at_q = 9.5;
    let fence = 90_000_000_000;
    // The buffer before the fence still held pass 4's bar 1.
    let mut beats = stale(&piece, 1, 2, 4, fence, 90_000.0);
    let mut timeline = Timeline::starting_at(90_010.0);
    timeline.play(&piece, at_q, 16.0, 4, 0);
    timeline.play(&piece, 0.0, 16.0, 5, 1);
    timeline.play(&piece, 0.0, 16.0, 6, 2);
    beats.extend(timeline.beats.iter().copied());
    let missing = [(0, 10), (2, 0)];
    let played = DRAGGING.play(&timeline, &mut Rng::new(3), &missing);
    let (live, report) = drive(seeked_run(&piece, at_q, fence), Clock::Song, &beats, &played);
    let all: Vec<u32> = piece.schedule.onsets.iter().map(|o| o.id).collect();
    let want: Vec<_> = ids_from(&piece, at_q)
        .into_iter()
        .map(|id| (0, id))
        .chain(all.iter().map(|&id| (1, id)))
        .chain(all.iter().map(|&id| (2, id)))
        .map(|(p, id)| (p, id, if missing.contains(&(p, id)) { OnsetState::Miss } else { OnsetState::Hit }))
        .collect();
    assert_eq!(report.results[0].id, 17, "beat 9.5 is the 18th eighth after the rest");
    assert_eq!(graded(&report), want);
    assert_eq!(report.passes, 3);
    // The last eighth of the last pass is after the last logged beat.
    assert_eq!(live.iter().map(|l| (l.pass, l.id, l.state)).collect::<Vec<_>>(), want[..want.len() - 1]);
    for r in report.results.iter().filter(|r| r.state == OnsetState::Hit) {
        assert!((r.deviation_ms.unwrap() - 40.0).abs() < 1.0, "{r:?}");
    }
}

/// A seek past the last note of a looping portion owes nothing until the loop
/// comes round. A player who comes in a little early on the next pass's
/// downbeat is heard once, on that pass, not again as an extra on the empty
/// one before it (review F1: at 25 ms early the score was 92, not 100).
#[test]
fn an_early_downbeat_after_a_seek_past_the_last_note_counts_once() {
    // Two bars of 4/4 at 100 BPM, quarter notes on beats 0 to 5, the last
    // two beats empty; the click lands on beat 6.
    let schedule = ScoreSchedule {
        onsets: (0..6).map(|id| ExpectedOnset { id, beat: id as f64, note_ids: vec![id], soft: false, accent: false }).collect(),
        length_beats: 8.0,
        loops: true,
    };
    let piece = Piece { bars: vec![(4, 100.0); 2], schedule };
    for early in [10.0, 25.0, 0.0] {
        let fence = 60_000_000_000;
        let mut timeline = Timeline::starting_at(60_010.0);
        timeline.play(&piece, 6.0, 8.0, 3, 0);
        timeline.play(&piece, 0.0, 8.0, 4, 1);
        let played = Player { lag_ms: -early, ..Player::CLEAN }.play(&timeline, &mut Rng::new(11), &[]);
        let run = ScheduleRun::new(piece.schedule.clone()).with_song_clock(song_clock(6.0, 600.0, fence));
        let (_, report) = drive(run, Clock::Song, &timeline.beats, &played);
        let want: Vec<_> = (0..6).map(|id| (1, id, OnsetState::Hit)).collect();
        assert_eq!(graded(&report), want, "{early} ms early");
        assert!(report.extras.is_empty(), "{early} ms early: extras {:?}", report.extras);
        assert_eq!(report.grade.extra, 0, "{early} ms early");
        // And it scores as the same pass played from the top: Songs' report
        // keeps the player's lean in it, so 25 ms early is not 100 there either.
        let mut from_top = Timeline::starting_at(60_010.0);
        from_top.play(&piece, 0.0, 8.0, 0, 0);
        let played_top = Player { lag_ms: -early, ..Player::CLEAN }.play(&from_top, &mut Rng::new(11), &[]);
        let plain = ScheduleRun::new(piece.schedule.clone()).with_song_clock(song_clock(0.0, 600.0, 1));
        let (_, plain) = drive(plain, Clock::Song, &from_top.beats, &played_top);
        assert!((report.score - plain.score).abs() < 1e-3, "{early} ms early: score {} vs {} from the top", report.score, plain.score);
    }
}

/// A player who sits out the whole last pass of a loop while the transport
/// plays it, then stops. Today, as before Astra, that pass is not graded: the
/// passes run to the player's last note. Pinned here so that a change to it
/// (review F2, the owner's call) is made on purpose.
#[test]
fn a_last_pass_sat_out_entirely_is_not_graded() {
    let mut piece = sixteen_bars(true);
    piece.bars.truncate(2);
    piece.schedule.length_beats = 8.0;
    piece.schedule.onsets.retain(|o| o.beat < 8.0);
    let mut timeline = Timeline::starting_at(3000.0);
    for pass in 0..3 {
        timeline.play(&piece, 0.0, 8.0, pass, pass);
    }
    let sat_out: Vec<(u32, u32)> = piece.schedule.onsets.iter().map(|o| (2, o.id)).collect();
    let played = DRAGGING.play(&timeline, &mut Rng::new(12), &sat_out);
    let make = || ScheduleRun::new(piece.schedule.clone()).with_calibration_seed(Some(40.0));
    let (_, new) = drive(make().with_song_clock(song_clock(0.0, 600.0, 1)), Clock::Song, &timeline.beats, &played);
    let (_, old) = drive(make(), Clock::Quarters, &timeline.beats, &played);
    for (name, report) in [("song clock", &new), ("quarter count", &old)] {
        assert_eq!(report.passes, 2, "{name}");
        assert!(report.results.iter().all(|r| r.pass < 2 && r.state == OnsetState::Hit), "{name}: {:?}", report.results);
        assert_eq!(report.results.len(), 2 * piece.schedule.onsets.len(), "{name}");
        assert_eq!(report.grade.missed, 0, "{name}");
    }
}

/// Back from bar 12 to bar 3. The beat log still holds bar 12's beats, which
/// sound after the seek and carry later ticks than anything after it.
#[test]
fn a_backward_seek_grades_from_the_earlier_bar_and_ignores_the_later_one() {
    let piece = sixteen_bars(false);
    let at_q = 2.0 * 4.0;
    let fence = 30_000_000_000;
    let mut timeline = Timeline::starting_at(30_015.0);
    timeline.play(&piece, at_q, 64.0, 0, 0);
    // Interleaved: a stale beat arrives after the first new one.
    let mut beats = vec![timeline.beats[0]];
    beats.extend(stale(&piece, 44, 3, 0, fence, 30_020.0));
    beats.extend(timeline.beats[1..].iter().copied());
    beats.sort_by(|a, b| a.wall_ms.total_cmp(&b.wall_ms));
    let played = DRAGGING.play(&timeline, &mut Rng::new(4), &[]);
    let (live, report) = drive(seeked_run(&piece, at_q, fence), Clock::Song, &beats, &played);
    assert_eq!(report.results[0].id, 14);
    assert_grades_from("backward seek", &piece, at_q, &live, &report, &[]);
}

/// Three clicks inside a tenth of a second: bar 8, bar 2, bar 13. Only the
/// last one's schedule is loaded (`useSongsSession` drops a push a newer click
/// has overtaken), and the first two positions' beats are older than its fence.
#[test]
fn rapid_seeks_grade_from_the_last_click() {
    let piece = sixteen_bars(false);
    let at_q = 12.0 * 4.0 + 1.0;
    let fence = 40_000_000_000;
    let mut beats = stale(&piece, 28, 1, 0, fence - 60_000_000, 40_000.0);
    beats.extend(stale(&piece, 4, 2, 0, fence, 40_030.0));
    let mut timeline = Timeline::starting_at(40_040.0);
    timeline.play(&piece, at_q, 64.0, 0, 0);
    beats.extend(timeline.beats.iter().copied());
    beats.sort_by(|a, b| a.wall_ms.total_cmp(&b.wall_ms));
    let played = DRAGGING.play(&timeline, &mut Rng::new(5), &[(0, 100)]);
    let (live, report) = drive(seeked_run(&piece, at_q, fence), Clock::Song, &beats, &played);
    assert_eq!(report.results[0].id, 96);
    assert_grades_from("rapid seeks", &piece, at_q, &live, &report, &[(0, 100)]);
}

/// A seek to bar 1 beat 1, before the first written note (beat 2): every note
/// is owed, the first one included, and the grade is that of a plain play.
#[test]
fn a_seek_before_the_first_note_owes_every_note_and_grades_as_a_plain_play() {
    let piece = sixteen_bars(false);
    let at_q = 0.5;
    let fence = 20_000_000_000;
    let mut timeline = Timeline::starting_at(20_010.0);
    timeline.play(&piece, at_q, 64.0, 0, 0);
    let mut beats = stale(&piece, 30, 2, 0, fence, 20_000.0);
    beats.extend(timeline.beats.iter().copied());
    let player = Player { lag_ms: 40.0, jitter_ms: 6.0, drop: 0.05, extra: 0.0, count_in_noodles: false };
    let played = player.play(&timeline, &mut Rng::new(6), &[]);
    let (_, report) = drive(seeked_run(&piece, at_q, fence), Clock::Song, &beats, &played);
    assert_eq!(report.results.len(), piece.schedule.onsets.len());
    assert_eq!(report.results[0].id, 0);
    // The beats are those of a play from the top, minus the first one.
    let plain = drive(
        ScheduleRun::new(piece.schedule.clone()).with_calibration_seed(Some(40.0)),
        Clock::Quarters,
        &{
            let mut from_top = Timeline::starting_at(20_010.0 - 300.0);
            from_top.play(&piece, 0.0, 64.0, 0, 0);
            from_top.beats
        },
        &played,
    );
    assert_eq!(graded(&report), graded(&plain.1));
    for (a, b) in report.results.iter().zip(&plain.1.results) {
        assert!(same_opt(a.deviation_ms, b.deviation_ms), "{a:?} vs {b:?}");
    }
}

/// Bar 1 of 6/8 is six eighths, not six quarters. The quarter count read each
/// eighth as a quarter, so a 6/8 song was graded against the wrong time from
/// its second beat on; the song clock reads the written tick.
#[test]
fn a_compound_meter_is_graded_on_its_written_eighths() {
    // Two bars of 6/8 at a dotted-quarter of 60: an eighth is 333 ms.
    let onsets: Vec<ExpectedOnset> =
        (0..12).map(|i| ExpectedOnset { id: i, beat: i as f64 / 2.0, note_ids: vec![i], soft: false, accent: false }).collect();
    let schedule = ScoreSchedule { onsets, length_beats: 6.0, loops: false };
    let eighth = 1000.0 / 3.0;
    let beats: Vec<Beat> = (0..12u32)
        .map(|i| Beat {
            tick: RANGE_START + i * TPQ / 2,
            pass: 0,
            buffer_ns: 1_000_000 + i as u64,
            wall_ms: 1000.0 + i as f64 * eighth,
            bar_beat: i % 6,
            per_bar: 6,
        })
        .collect();
    let played: Vec<PlayedOnset> =
        (0..12).map(|i| PlayedOnset { time_ms: 1000.0 + i as f64 * eighth, amplitude: 0.6, confidence: 1.0 }).collect();
    let run = ScheduleRun::new(schedule.clone()).with_song_clock(song_clock(0.0, 2.0 * eighth, 1));
    let (_, report) = drive(run, Clock::Song, &beats, &played);
    assert!(report.results.iter().all(|r| r.state == OnsetState::Hit), "{:?}", report.results);
    assert!(report.results.iter().all(|r| r.deviation_ms.unwrap().abs() < 1e-6));
}

// ──────────────────────────────────────────────────────────────────────
// 3. 6c4e82e0: the lag is read from the notes that are owed
// ──────────────────────────────────────────────────────────────────────

/// Sixteenths at 200 BPM (75 ms apart), and a click on bar 2's downbeat.
fn sixteenths_at_200() -> Piece {
    let onsets: Vec<ExpectedOnset> =
        (0..128).map(|i| ExpectedOnset { id: i, beat: i as f64 / 4.0, note_ids: vec![i], soft: false, accent: false }).collect();
    Piece { bars: vec![(4, 200.0); 8], schedule: ScoreSchedule { onsets, length_beats: 32.0, loops: false } }
}

/// After a seek into a run of sixteenths the player comes in 20 ms early. The
/// written notes just before the clicked one were never owed; read into the
/// live lag they line up with the player's notes a sixteenth later, and with
/// the estimator's prior (30 ms) the lag came out a whole sixteenth off
/// (+55 ms), which moves every live verdict by 75 ms.
#[test]
fn the_live_lag_after_a_seek_ignores_the_notes_before_it() {
    let piece = sixteenths_at_200();
    let at_q = 4.0;
    let fence = 10_000_000_000;
    let mut timeline = Timeline::starting_at(10_000.0);
    timeline.play(&piece, at_q, 32.0, 0, 0);
    let played = Player { lag_ms: -20.0, ..Player::CLEAN }.play(&timeline, &mut Rng::new(7), &[]);
    let mut run = ScheduleRun::new(piece.schedule.clone()).with_song_clock(song_clock(at_q, 300.0, fence));
    for b in &timeline.beats {
        run.note_song_beat(b.tick, b.pass, b.buffer_ns, b.wall_ms, b.bar_beat, b.per_bar);
    }
    // The first ten notes after the seek: enough to read a lag from.
    for p in played.iter().take(10) {
        run.note_onset(*p);
    }
    let mut live = Vec::new();
    run.settle(played[9].time_ms + 50.0, &mut live);
    assert!(run.live_lag_settled);
    assert!((run.live_lag_ms + 20.0).abs() < 3.0, "live lag {}", run.live_lag_ms);
}

/// The same rule for the report's own lag (`measure_take_lag`), which reads
/// every written note of the pass, from beat 0. A run of thirty-seconds at
/// 150 BPM (50 ms apart) from bar 2, played dead on: with the skipped notes
/// in, the estimate was one thirty-second late (+50 ms). Only a Session Take
/// corrects its report and a Session Take has no song clock, so today this
/// half of the commit keeps the two estimates reading the same notes rather
/// than changing a grade anyone sees.
#[test]
fn the_take_lag_after_a_seek_ignores_the_notes_before_it() {
    let onsets: Vec<ExpectedOnset> =
        (0..256).map(|i| ExpectedOnset { id: i, beat: i as f64 / 8.0, note_ids: vec![i], soft: false, accent: false }).collect();
    let piece = Piece { bars: vec![(4, 150.0); 8], schedule: ScoreSchedule { onsets, length_beats: 32.0, loops: false } };
    let at_q = 4.0;
    let mut timeline = Timeline::starting_at(10_000.0);
    timeline.play(&piece, at_q, at_q + 2.0, 0, 0);
    let played = Player::CLEAN.play(&timeline, &mut Rng::new(8), &[]);
    let mut run = ScheduleRun::new(piece.schedule.clone()).with_song_clock(song_clock(at_q, 400.0, 1));
    for b in &timeline.beats {
        run.note_song_beat(b.tick, b.pass, b.buffer_ns, b.wall_ms, b.bar_beat, b.per_bar);
    }
    for p in &played {
        run.note_onset(*p);
    }
    let lag = measure_take_lag(&run.schedule, &run.beats, &run.played, None).unwrap();
    assert!(lag.abs() < 3.0, "take lag {lag}");
}
