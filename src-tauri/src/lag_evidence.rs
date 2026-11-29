//! What one session can say about its rig's lag, for the calibration cache.
//!
//! The cache (`calibration_cache`) holds one number per `(instrument, input)`:
//! how far behind the logged click a note on the click is stamped. Three
//! things read it at the start of a session: the matcher (its first beats are
//! judged against it), a Session Take's scoring (deviations are measured from
//! it, `score::CalibrationPolicy`), and the rhythm grid (`timing::GridLag`).
//!
//! It used to be written once a session, from the matcher's running median at
//! the moment 16 notes had been matched: the warm-up. This module is what it
//! is written from now. It gathers two kinds of evidence over the whole
//! session and gives one robust figure, or none.
//!
//! **Matched notes** ([`LagEvidence::matched`]): `stamp - tick` of a note the
//! matcher paired with a tick, kept only when
//!   * the warm-up is over ([`WARM_UP_NOTES`] matched notes have gone by);
//!   * it is an acoustic note (a MIDI note carries no audio rig's lag, and
//!     must not be written under an audio input's name);
//!   * the detector heard it clearly ([`MIN_ONSET_CONFIDENCE`]);
//!   * the pairing is the only one possible: no other note was in this
//!     tick's window, and the grid being scored is no finer than
//!     [`MIN_STEP_MS`], so the matching window (80 ms at most) reaches no
//!     other tick whatever the matcher's calibration was.
//!
//! Notes on a finer grid, down to [`FINE_MIN_STEP_MS`], are kept apart
//! (`LagSource::FineGrid`). Their pairing is only as good as the calibration
//! the matcher had: one that was a grid step out pairs every note with the
//! tick next door, tightly. So all they can do is keep a stored lag they
//! agree with from running out: a session of fast sixteenths keeps a right
//! entry fresh and cannot make or move one.
//!
//! **Notes against the click** ([`LagEvidence::heard`], [`LagEvidence::tick`]):
//! every acoustic note's distance from the quarter click before it, folded
//! onto a step of at least [`FOLD_MIN_MS`]. This asks the matcher nothing, so
//! it still works when the matcher, seeded with a cache that is far off,
//! pairs nothing at all, or pairs only some notes (a rig at the matcher's
//! deadline, where only the early notes arrive in time; a matcher walking in
//! from a far seed). It is used only then (not `followed`): on a session the
//! matcher follows, the matcher's own pairing is the better evidence,
//! because it knows the grid. Both the count and the notes are taken only
//! while the grid being scored is a coarse one ([`MIN_STEP_MS`]): on a finer
//! one the matcher's pairings prove nothing either way, and a figure that
//! sits between the clicks would fold onto a lag no rig has.
//!
//! Each kind becomes an estimate the same way ([`estimate_of`]): the median
//! after outliers are dropped, refused outright when the notes are too few,
//! too spread, a mixture, drifting, or outside what a rig can be.
//!
//! One thing the estimate inherits from the matcher and does not correct:
//! the loop scores a tick `window + 30 ms` after the tick itself, wherever
//! its calibration is, so on a rig some 85 ms behind the latest notes of a
//! loose player arrive after their tick is gone. The matched notes are then
//! cut on the late side and their median is a few ms early (the matcher's
//! own running median is cut the same way).

use std::collections::VecDeque;

/// The matcher's calibration window: a session's first matched notes, which
/// are the warm-up and are not evidence. (The cache used to be written from
/// exactly these.)
pub const WARM_UP_NOTES: usize = 16;
/// The finest grid step a matched note is evidence on, ms. The matching
/// window is `min(0.4 * step, 80)`: from 180 ms it is 72 ms or more each
/// side of a tick and still 36 ms short of half-way to the next, so a note in
/// it belongs to that tick and no other. Quarters at any tempo, eighths to
/// 166 BPM, triplets to 111, sixteenths to 83.
pub const MIN_STEP_MS: f64 = 180.0;
/// The finest grid step whose matched notes are kept at all, ms (as
/// `LagSource::FineGrid`): sixteenths to 150 BPM, sextuplets to 100.
pub const FINE_MIN_STEP_MS: f64 = 100.0;
/// The detector's confidence under which a note is not a clear one (its own
/// "hard to hear you" level, `onset::Onset::confidence`).
pub const MIN_ONSET_CONFIDENCE: f32 = 0.5;
/// The smallest step notes are folded onto against the click, ms. A lag is
/// read in `[-FOLD_EARLY_MS, step - FOLD_EARLY_MS)`: 300 reads to 260, so a
/// player spread around the top of [`LAG_RANGE_MS`] does not wrap.
pub const FOLD_MIN_MS: f64 = 300.0;
/// How far ahead of a click a note still belongs to it, ms.
pub const FOLD_EARLY_MS: f64 = 40.0;
/// How many notes an estimate needs at the least.
pub const ESTIMATE_MIN_NOTES: usize = 32;
/// How many notes a provisional estimate needs: one that is only good for a
/// rig with nothing stored at all, where the alternative is no entry (the
/// figure the cache used to be written from had 16 notes too, and they were
/// the warm-up).
pub const PROVISIONAL_MIN_NOTES: usize = 16;
/// The spread past which an estimate is refused, ms: half the notes within
/// this of their median (the measure `timing::GRID_LAG_EVIDENCE_SPREAD_MS`
/// uses, and its value). A player on the click who spreads 25 ms is 17;
/// playing over the click paired with whatever tick is nearest is 40.
pub const ESTIMATE_MAX_SPREAD_MS: f64 = 20.0;
/// The standard error of the median past which an estimate is refused, ms:
/// a loose player needs more notes than a tight one for the same figure.
pub const ESTIMATE_MAX_ERROR_MS: f64 = 4.0;
/// How far the medians of the first and second half of the notes may be
/// apart, ms. Past it the session was not one rig, or one player, throughout.
pub const ESTIMATE_MAX_DRIFT_MS: f64 = 12.0;
/// The share of the notes that must be left after outliers are dropped.
/// Under it there was more than one cluster, and the median of a mixture is
/// nobody's lag.
pub const ESTIMATE_MIN_KEPT: f64 = 0.7;
/// What a stored lag can be, ms: the lean of a player who rushes at the
/// bottom, a Bluetooth output at the top.
pub const LAG_RANGE_MS: (f64, f64) = (0.0, 200.0);
/// The newest notes kept, of each kind.
pub const SAMPLES_KEPT: usize = 1024;
/// A session's estimate is handed over again each time this many more notes
/// are in it, so that a session that never ends cleanly is not lost.
pub const HAND_OVER_EVERY_NOTES: usize = 64;
/// The matcher follows a session when the clicks in whose beat it paired a
/// note are at least this share of the clicks that had a note against them,
/// while a coarse grid was scored. By clicks, not notes: a strummed chord is
/// several onsets and one pairing, and eighths are two pairings a click.
pub const FOLLOWED_FROM: f64 = 0.7;

/// Where an estimate came from.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum LagSource {
    /// Notes the matcher paired with a tick of a coarse grid.
    Matched,
    /// Notes the matcher paired on a finer grid: good for refining a stored
    /// lag they agree with, and for nothing else.
    FineGrid,
    /// Notes against the click, in a session the matcher could not follow.
    Click,
}

/// A session's figure for the rig's lag.
#[derive(Debug, Clone, Copy, PartialEq)]
pub struct LagEstimate {
    /// The median `stamp - tick`, ms, outliers dropped.
    pub offset_ms: f64,
    /// Half the notes are within this of the median, ms.
    pub spread_ms: f64,
    /// The notes it rests on, outliers not counted. Under
    /// [`ESTIMATE_MIN_NOTES`] it is provisional.
    pub notes: u32,
    pub source: LagSource,
}

/// One note the matcher paired with a tick.
#[derive(Debug, Clone, Copy, PartialEq)]
pub struct MatchedNote {
    /// `stamp - tick`, ms, before any calibration.
    pub offset_ms: f64,
    /// The step of the grid the tick is on, ms.
    pub step_ms: f64,
    /// An audio onset (`Onset::rhythm_ts_ns` is `Some`), not MIDI or injected.
    pub acoustic: bool,
    /// The detector's confidence in the onset.
    pub confidence: f32,
    /// Another note was inside this tick's window.
    pub rival: bool,
    /// The tick it was paired with, ns.
    pub tick_ns: u64,
}

fn median_of(sorted: &[f64]) -> f64 {
    (sorted[(sorted.len() - 1) / 2] + sorted[sorted.len() / 2]) / 2.0
}

fn median_and_spread(values: &[f64]) -> (f64, f64) {
    let mut sorted = values.to_vec();
    sorted.sort_by(|a, b| a.total_cmp(b));
    let median = median_of(&sorted);
    for v in &mut sorted {
        *v = (*v - median).abs();
    }
    sorted.sort_by(|a, b| a.total_cmp(b));
    (median, median_of(&sorted))
}

/// The estimate a run of `stamp - tick` gives, oldest first, or `None` when
/// it gives none (the module's last paragraph).
pub fn estimate_of(offsets_ms: &[f64], source: LagSource) -> Option<LagEstimate> {
    estimate_from(offsets_ms, source, ESTIMATE_MIN_NOTES)
}

fn estimate_from(offsets_ms: &[f64], source: LagSource, least: usize) -> Option<LagEstimate> {
    if offsets_ms.len() < least || offsets_ms.iter().any(|v| !v.is_finite()) {
        return None;
    }
    // Outliers: past three standard deviations as the spread reads them
    // (1.4826 MAD), and never nearer than 15 ms, so that a very tight
    // player's ordinary notes are not thrown out.
    let (first_median, first_spread) = median_and_spread(offsets_ms);
    let reach = (3.0 * 1.4826 * first_spread).max(15.0);
    let kept: Vec<f64> = offsets_ms.iter().copied().filter(|v| (v - first_median).abs() <= reach).collect();
    if kept.len() < least || (kept.len() as f64) < ESTIMATE_MIN_KEPT * offsets_ms.len() as f64 {
        return None;
    }
    let (offset_ms, spread_ms) = median_and_spread(&kept);
    if spread_ms > ESTIMATE_MAX_SPREAD_MS {
        return None;
    }
    // The standard error of a median of n normal values is 1.2533 sd / sqrt(n).
    let error_ms = 1.2533 * 1.4826 * spread_ms / (kept.len() as f64).sqrt();
    if error_ms > ESTIMATE_MAX_ERROR_MS {
        return None;
    }
    let (early, late) = kept.split_at(kept.len() / 2);
    if (median_and_spread(early).0 - median_and_spread(late).0).abs() > ESTIMATE_MAX_DRIFT_MS {
        return None;
    }
    if !(LAG_RANGE_MS.0..=LAG_RANGE_MS.1).contains(&offset_ms) {
        return None;
    }
    Some(LagEstimate { offset_ms, spread_ms, notes: kept.len() as u32, source })
}

/// How many notes against the click are read at a time, and how far on the
/// next reading starts.
const STRETCH_NOTES: usize = 48;
const STRETCH_STEP: usize = 16;
/// How far apart two stretches' figures may be, ms, before the session is
/// saying two things.
const STRETCHES_AGREE_MS: f64 = 15.0;

/// The estimate notes against the click give, oldest first: from the
/// stretches of the session that each read as one tight cluster, when they
/// all read the same. A session is not one figure throughout: the stretches
/// of triplets or sixteenths fold into several clusters and are left out,
/// and the quarters and eighths around them still say what the rig is. Two
/// steady stretches that disagree (one on the click, one on the "e" alone)
/// are no estimate: nothing here can tell which was on the click.
fn steady_stretches(offsets_ms: &[f64]) -> Option<LagEstimate> {
    let mut steady = vec![false; offsets_ms.len()];
    let mut first: Option<f64> = None;
    let mut start = 0;
    while start + STRETCH_NOTES <= offsets_ms.len() {
        if let Some(stretch) = estimate_of(&offsets_ms[start..start + STRETCH_NOTES], LagSource::Click) {
            if (stretch.offset_ms - *first.get_or_insert(stretch.offset_ms)).abs() > STRETCHES_AGREE_MS {
                return None;
            }
            steady[start..start + STRETCH_NOTES].fill(true);
        }
        start += STRETCH_STEP;
    }
    let kept: Vec<f64> = offsets_ms.iter().zip(&steady).filter(|(_, &s)| s).map(|(v, _)| *v).collect();
    estimate_of(&kept, LagSource::Click)
}

/// A session's evidence. Fed by the analysis loop; decides nothing in it.
#[derive(Debug, Clone, Default)]
pub struct LagEvidence {
    /// Notes the matcher has paired, of any kind.
    matched_seen: usize,
    /// Quarter clicks, while a coarse grid was scored, in whose beat the
    /// matcher paired an acoustic note; and the last such click.
    clicks_matched: usize,
    last_click_matched_ns: u64,
    /// `stamp - tick` of the matched notes that are evidence, oldest first.
    matched: VecDeque<f64>,
    /// The same on a finer grid.
    matched_fine: VecDeque<f64>,
    /// The last quarter clicks: time (ns), the quarter's length (ms), and
    /// whether the grid scored from it was a coarse one.
    clicks: VecDeque<(u64, f64, bool)>,
    /// Acoustic stamps not yet put against a click, oldest first.
    unplaced: VecDeque<u64>,
    /// Acoustic notes put against a click while a coarse grid was scored.
    placed: usize,
    /// Such clicks with at least one note against them, and the last one.
    clicks_played: usize,
    last_click_played_ns: u64,
    /// Their distance from that click, folded, oldest first.
    against_click: VecDeque<f64>,
    /// Evidence notes of both kinds counted so far, and that count at the
    /// last hand-over.
    counted: usize,
    handed_over_at: Option<usize>,
    /// Whether the last hand-over was an estimate.
    handed_over_one: bool,
}

impl LagEvidence {
    pub fn new() -> Self {
        Self::default()
    }

    /// A note the matcher paired with a tick.
    pub fn matched(&mut self, note: MatchedNote) {
        self.matched_seen += 1;
        if !note.acoustic {
            return;
        }
        let coarse = note.step_ms >= MIN_STEP_MS;
        if coarse {
            // The click whose beat the tick is in: the last one at or before
            // it (the loop hands the clicks of a pass over before it pairs).
            let click_ns = self.clicks.iter().rev().map(|c| c.0).find(|&c| c <= note.tick_ns).unwrap_or(note.tick_ns);
            if click_ns != self.last_click_matched_ns {
                self.last_click_matched_ns = click_ns;
                self.clicks_matched += 1;
            }
        }
        if self.matched_seen <= WARM_UP_NOTES
            || note.rival
            || note.confidence < MIN_ONSET_CONFIDENCE
            || !(note.step_ms >= FINE_MIN_STEP_MS)
            || !note.offset_ms.is_finite()
        {
            return;
        }
        let kept = if coarse { &mut self.matched } else { &mut self.matched_fine };
        if kept.len() == SAMPLES_KEPT {
            kept.pop_front();
        }
        kept.push_back(note.offset_ms);
        self.counted += 1;
    }

    /// An acoustic onset's stamp, as the detector hands it over.
    pub fn heard(&mut self, stamp_ns: u64) {
        if self.unplaced.len() == 64 {
            self.unplaced.pop_front();
        }
        self.unplaced.push_back(stamp_ns);
        self.place();
    }

    /// A quarter click (`subdivision_index` 0), in order, and the step of
    /// the grid the matcher scores from it (`RhythmInference::
    /// effective_interval_ms`).
    pub fn tick(&mut self, tick_ns: u64, quarter_ms: f64, scored_step_ms: f64) {
        if !(quarter_ms > 0.0 && quarter_ms < 60_000.0) || self.clicks.back().is_some_and(|&(last, _, _)| tick_ns <= last) {
            return;
        }
        if self.clicks.len() == 8 {
            self.clicks.pop_front();
        }
        self.clicks.push_back((tick_ns, quarter_ms, scored_step_ms >= MIN_STEP_MS));
        self.place();
    }

    /// Put each waiting note against the click it follows: the last one at
    /// most [`FOLD_EARLY_MS`] after it. A note past that click's own beat
    /// waits for the next click, and is dropped if the next one does not
    /// claim it (the click stopped, or the tempo changed under it).
    fn place(&mut self) {
        let early_ns = (FOLD_EARLY_MS * 1e6) as u64;
        while let Some(&stamp_ns) = self.unplaced.front() {
            let Some(last) = self.clicks.len().checked_sub(1) else { return };
            let Some(at) = self.clicks.iter().rposition(|&(tick_ns, _, _)| tick_ns.saturating_sub(early_ns) <= stamp_ns) else {
                // Before every click known.
                self.unplaced.pop_front();
                continue;
            };
            let (tick_ns, quarter_ms, coarse) = self.clicks[at];
            let beat_ends_ns = tick_ns.saturating_add((quarter_ms * 1e6) as u64).saturating_sub(early_ns);
            if stamp_ns >= beat_ends_ns {
                if at == last {
                    return;
                }
                self.unplaced.pop_front();
                continue;
            }
            self.unplaced.pop_front();
            if !coarse {
                continue;
            }
            self.placed += 1;
            if self.last_click_played_ns != tick_ns {
                self.last_click_played_ns = tick_ns;
                self.clicks_played += 1;
            }
            if self.placed <= WARM_UP_NOTES || quarter_ms < FOLD_MIN_MS {
                continue;
            }
            // The finest of quarter, eighth and sixteenth that is still
            // FOLD_MIN_MS long: a note on any position of it folds onto the
            // rig's lag, and a note off it folds somewhere else and shows as
            // a second cluster.
            let step_ms = [4.0, 2.0, 1.0].iter().map(|d| quarter_ms / d).find(|&s| s >= FOLD_MIN_MS).unwrap_or(quarter_ms);
            let from_click_ms = (stamp_ns as f64 - tick_ns as f64) / 1e6;
            let folded_ms = (from_click_ms + FOLD_EARLY_MS).rem_euclid(step_ms) - FOLD_EARLY_MS;
            if self.against_click.len() == SAMPLES_KEPT {
                self.against_click.pop_front();
            }
            self.against_click.push_back(folded_ms);
            self.counted += 1;
        }
    }

    /// Whether the matcher follows this session: while it scored a coarse
    /// grid it paired a note in [`FOLLOWED_FROM`] of the beats that had one.
    /// Short of that it pairs some notes and loses others (a rig at its
    /// deadline, where only the early notes arrive in time; a matcher seeded
    /// far off that walks in part of the way), and what it pairs is not a
    /// fair sample of anything: the session is read against the click.
    pub fn followed(&self) -> bool {
        self.clicks_matched as f64 >= FOLLOWED_FROM * self.clicks_played as f64
    }

    /// The session's estimate so far. Followed: from the matcher's
    /// coarse-grid notes; failing that a provisional one from fewer of them;
    /// failing that from its fine-grid ones. Not followed: from the notes
    /// against the click.
    pub fn estimate(&self) -> Option<LagEstimate> {
        let offsets = |samples: &VecDeque<f64>| samples.iter().copied().collect::<Vec<f64>>();
        if !self.followed() {
            return steady_stretches(&offsets(&self.against_click));
        }
        let coarse = offsets(&self.matched);
        estimate_of(&coarse, LagSource::Matched)
            .or_else(|| estimate_from(&coarse, LagSource::Matched, PROVISIONAL_MIN_NOTES))
            .or_else(|| estimate_of(&offsets(&self.matched_fine), LagSource::FineGrid))
    }

    /// The estimate to hand to the cache now, if it is time: `Some(None)` is
    /// "this session no longer has one" after it had. Asked once a pass of
    /// the loop; answers when there is a first estimate, when
    /// [`HAND_OVER_EVERY_NOTES`] more notes are in since the last, or when
    /// `closing`.
    pub fn hand_over(&mut self, closing: bool) -> Option<Option<LagEstimate>> {
        let due = match self.handed_over_at {
            None => self.counted >= PROVISIONAL_MIN_NOTES,
            // With nothing handed over yet the next few notes may be the
            // ones that make an estimate: look again soon.
            Some(at) => self.counted >= at + if self.handed_over_one { HAND_OVER_EVERY_NOTES } else { 8 },
        };
        if !due && !(closing && self.handed_over_at != Some(self.counted)) {
            return None;
        }
        self.handed_over_at = Some(self.counted);
        let estimate = self.estimate();
        if estimate.is_none() && !self.handed_over_one {
            return None;
        }
        self.handed_over_one = estimate.is_some();
        Some(estimate)
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    fn note(offset_ms: f64) -> MatchedNote {
        MatchedNote { offset_ms, step_ms: 500.0, acoustic: true, confidence: 1.0, rival: false, tick_ns: 0 }
    }

    /// Offsets spread evenly `spread` either side of `centre`.
    fn spread_around(centre: f64, spread: f64, n: usize) -> Vec<f64> {
        (0..n).map(|i| centre + spread * (2.0 * ((i * 7) % n) as f64 / (n - 1) as f64 - 1.0)).collect()
    }

    fn evidence_of(notes: impl IntoIterator<Item = MatchedNote>) -> LagEvidence {
        let mut evidence = LagEvidence::new();
        for n in notes {
            evidence.matched(n);
        }
        evidence
    }

    #[test]
    fn the_warm_up_is_not_evidence() {
        // Sixteen notes 40 ms late, then the session proper at 30.
        let warm_up = (0..WARM_UP_NOTES).map(|_| note(70.0));
        let rest = spread_around(30.0, 10.0, 40).into_iter().map(note);
        let estimate = evidence_of(warm_up.chain(rest)).estimate().expect("40 clear notes");
        assert!((estimate.offset_ms - 30.0).abs() < 1.0, "{estimate:?}");
        assert_eq!(estimate.notes, 40);
        // And sixteen notes alone, which is what the cache was written from,
        // are no estimate at all.
        assert_eq!(evidence_of((0..WARM_UP_NOTES + 8).map(|_| note(70.0))).estimate(), None);
    }

    #[test]
    fn sixteen_clear_notes_after_the_warm_up_are_a_provisional_estimate() {
        let session = |after: usize| evidence_of((0..WARM_UP_NOTES).map(|_| note(70.0)).chain(spread_around(30.0, 6.0, after.max(2)).into_iter().take(after).map(note)));
        assert_eq!(session(15).estimate(), None);
        let provisional = session(16).estimate().expect("sixteen tight notes");
        assert!((provisional.notes as usize) < ESTIMATE_MIN_NOTES);
        assert!((provisional.offset_ms - 30.0).abs() < 3.0, "{provisional:?}");
        // Loose ones are not: the same error bar as any estimate.
        let loose = evidence_of((0..WARM_UP_NOTES).map(|_| note(70.0)).chain(spread_around(30.0, 30.0, 16).into_iter().map(note)));
        assert_eq!(loose.estimate(), None);
    }

    #[test]
    fn only_clear_acoustic_notes_with_one_possible_tick_are_evidence() {
        let good = || (0..WARM_UP_NOTES).map(|_| note(30.0)).chain(spread_around(30.0, 10.0, 40).into_iter().map(note));
        assert!(evidence_of(good()).estimate().is_some());
        let with = |change: fn(MatchedNote) -> MatchedNote| evidence_of(good().map(change)).estimate();
        assert_eq!(with(|n| MatchedNote { acoustic: false, ..n }), None, "MIDI");
        assert_eq!(with(|n| MatchedNote { confidence: 0.4, ..n }), None, "a faint onset");
        assert_eq!(with(|n| MatchedNote { rival: true, ..n }), None, "two notes in one window");
        let fine = with(|n| MatchedNote { step_ms: 125.0, ..n }).expect("sixteenths at 120 BPM");
        assert_eq!(fine.source, LagSource::FineGrid, "good for refining only");
        assert_eq!(with(|n| MatchedNote { step_ms: 90.0, ..n }), None, "sixteenths at 167 BPM");
        assert_eq!(with(|n| MatchedNote { step_ms: f64::NAN, ..n }), None);
        assert!(with(|n| MatchedNote { step_ms: 187.5, ..n }).is_some(), "eighths at 160 BPM");
    }

    #[test]
    fn midi_notes_among_acoustic_ones_do_not_move_the_estimate() {
        let mut notes: Vec<MatchedNote> = (0..WARM_UP_NOTES).map(|_| note(40.0)).collect();
        for offset in spread_around(40.0, 8.0, 48) {
            notes.push(note(offset));
            notes.push(MatchedNote { acoustic: false, ..note(3.0) });
        }
        let estimate = evidence_of(notes).estimate().unwrap();
        assert!((estimate.offset_ms - 40.0).abs() < 1.0, "{estimate:?}");
    }

    #[test]
    fn the_estimate_is_the_median_with_outliers_dropped() {
        let mut offsets = spread_around(45.0, 12.0, 60);
        // A fifth of the notes 70 ms out: flubs, paired all the same.
        offsets.extend((0..15).map(|_| 115.0));
        let estimate = estimate_of(&offsets, LagSource::Matched).unwrap();
        assert!((estimate.offset_ms - 45.0).abs() < 1.5, "{estimate:?}");
        assert_eq!(estimate.notes, 60);
        // A very tight player whose notes sit at two places 8 ms apart: both
        // are their ordinary notes, not outliers (three spreads of theirs is
        // 4 ms; no note nearer than 15 ms is dropped).
        let tight: Vec<f64> = (0..100).map(|i| if i % 20 < 13 { 40.0 } else { 48.0 } + (i % 3) as f64 * 0.5).collect();
        let estimate = estimate_of(&tight, LagSource::Matched).expect("all 100 notes");
        assert_eq!(estimate.notes, 100);
    }

    #[test]
    fn too_few_too_spread_mixed_drifting_or_impossible_is_no_estimate() {
        let of = |offsets: &[f64]| estimate_of(offsets, LagSource::Matched);
        assert!(of(&spread_around(45.0, 12.0, 32)).is_some());
        assert_eq!(of(&spread_around(45.0, 12.0, 31)), None, "too few");
        assert_eq!(of(&spread_around(45.0, 75.0, 200)), None, "playing over the click");
        // Spread 25 over a thousand notes: the median's error is small, the
        // notes are still too loose to be one figure.
        let loose: Vec<f64> = (0..1000).map(|i| 45.0 + ((i * 37) % 100) as f64 - 49.5).collect();
        assert_eq!(of(&loose), None, "too spread, however many");
        // Spread 18: fine with enough notes, refused with few (its error).
        assert!(of(&spread_around(45.0, 36.0, 120)).is_some());
        assert_eq!(of(&spread_around(45.0, 36.0, 40)), None, "too loose for 40 notes");
        // Two clusters, 60/40: the median of a mixture.
        let mut mixed = spread_around(30.0, 5.0, 60);
        mixed.extend(spread_around(180.0, 5.0, 40));
        assert_eq!(of(&mixed), None, "two clusters");
        // One rig for the first half, another for the second.
        let mut moved = spread_around(30.0, 5.0, 40);
        moved.extend(spread_around(50.0, 5.0, 40));
        assert_eq!(of(&moved), None, "the rig moved under the session");
        assert_eq!(of(&spread_around(-25.0, 5.0, 60)), None, "ahead of the click");
        assert_eq!(of(&spread_around(230.0, 5.0, 60)), None, "past any rig");
        let mut broken = spread_around(45.0, 12.0, 40);
        broken[3] = f64::NAN;
        assert_eq!(of(&broken), None);
    }

    const MS: u64 = 1_000_000;

    /// A session against a quarter click: `positions` of each beat are
    /// played, stamped `lag_ms` late. `paired`: the step of the grid the
    /// matcher scores, when it pairs the notes; quarters, and none of them
    /// paired, otherwise.
    fn against_a_click(quarter_ms: u64, beats: u64, positions: &[f64], lag_ms: i64, paired: Option<f64>) -> LagEvidence {
        let mut evidence = LagEvidence::new();
        for beat in 0..beats {
            let tick = (10_000 + beat * quarter_ms) * MS;
            evidence.tick(tick, quarter_ms as f64, paired.unwrap_or(quarter_ms as f64));
            for (i, position) in positions.iter().enumerate() {
                let jitter = ((beat as i64 * 5 + i as i64 * 3) % 9) - 4;
                let stamp = tick as i64 + (position * quarter_ms as f64) as i64 * MS as i64 + (lag_ms + jitter) * MS as i64;
                evidence.heard(stamp as u64);
                if let Some(step_ms) = paired {
                    evidence.matched(MatchedNote { step_ms, tick_ns: tick + (position * quarter_ms as f64) as u64 * MS, ..note(lag_ms as f64) });
                }
            }
        }
        evidence
    }

    #[test]
    fn a_session_the_matcher_cannot_follow_is_read_against_the_click() {
        // Quarters at 100 BPM on a rig 130 ms behind: past the matcher's
        // 80 ms window with no cache, and with one that says 30.
        let evidence = against_a_click(600, 80, &[0.0], 130, None);
        assert!(!evidence.followed());
        let estimate = evidence.estimate().expect("80 quarters");
        assert_eq!(estimate.source, LagSource::Click);
        assert!((estimate.offset_ms - 130.0).abs() < 2.0, "{estimate:?}");
        // Eighths fold onto the same figure, and so do off-beat eighths alone.
        for positions in [&[0.0, 0.5][..], &[0.5][..]] {
            let estimate = against_a_click(600, 80, positions, 130, None).estimate().expect("eighths");
            assert!((estimate.offset_ms - 130.0).abs() < 2.0, "{positions:?} {estimate:?}");
        }
    }

    #[test]
    fn notes_against_the_click_are_not_asked_while_the_matcher_follows() {
        // Quarters at 100 BPM with a pickup on the "a" of every beat that
        // the matcher, scoring quarters, does not pair. Against the click
        // the pickups are a second cluster and the two are a mixture; the
        // matcher's own quarters say 40, and that is the estimate.
        let mut evidence = LagEvidence::new();
        for beat in 0..80u64 {
            let tick = (10_000 + beat * 600) * MS;
            evidence.tick(tick, 600.0, 600.0);
            evidence.heard(tick + 40 * MS);
            evidence.matched(MatchedNote { tick_ns: tick, ..note(40.0) });
            evidence.heard(tick + 490 * MS);
        }
        assert!(evidence.followed());
        let estimate = evidence.estimate().expect("the matched quarters");
        assert_eq!(estimate.source, LagSource::Matched);
        assert!((estimate.offset_ms - 40.0).abs() < 1.0);
        assert_eq!(steady_stretches(&evidence.against_click.iter().copied().collect::<Vec<_>>()), None, "the setup: the click alone reads a mixture");
        // One note a beat on the "e" at 150 BPM, paired on sixteenths: against
        // the click alone it would be one tight cluster 100 ms past the
        // rig's lag, a figure a rig could have. On a fine grid it is not
        // even gathered.
        let on_the_e = against_a_click(400, 120, &[0.25], 40, Some(100.0));
        assert!(on_the_e.followed());
        assert!(on_the_e.against_click.is_empty());
        assert_eq!(on_the_e.estimate().map(|e| e.source), Some(LagSource::FineGrid));
        // The same notes with nothing paired and quarters scored: that is the
        // one figure the click's reading gets wrong (140, for a rig at 40).
        // The cache treats it as the weak evidence it is.
        let unpaired = against_a_click(400, 120, &[0.25], 40, None).estimate().unwrap();
        assert_eq!(unpaired.source, LagSource::Click);
        assert!((unpaired.offset_ms - 140.0).abs() < 2.0, "{unpaired:?}");
    }

    #[test]
    fn a_session_the_matcher_half_follows_is_read_against_the_click() {
        // A loose player on a rig 110 ms behind, at the matcher's deadline:
        // the beats they play late arrive after their tick is gone, the
        // others are paired. The paired notes are tight, and early: not the
        // figure.
        let mut evidence = LagEvidence::new();
        for beat in 0..200u64 {
            let tick = (10_000 + beat * 600) * MS;
            evidence.tick(tick, 600.0, 600.0);
            // Eighths; the beat's lean goes from 20 ms early to 20 late.
            let lean = (beat as i64 * 7) % 41 - 20;
            for (eighth, jitter) in [(0u64, -3i64), (300, 3)] {
                let lag_ms = 110 + lean + jitter;
                evidence.heard(tick + eighth * MS + lag_ms as u64 * MS);
                if lag_ms <= 110 {
                    evidence.matched(MatchedNote { step_ms: 300.0, tick_ns: tick + eighth * MS, ..note(lag_ms as f64) });
                }
            }
        }
        // About half the beats with a note paired: not followed. The paired
        // notes alone say about 99.
        assert!(!evidence.followed());
        assert!(estimate_of(&evidence.matched.iter().copied().collect::<Vec<_>>(), LagSource::Matched).unwrap().offset_ms < 101.0);
        // Against the click every note is there, and their median is the rig's.
        let estimate = evidence.estimate().expect("400 eighths against the click");
        assert_eq!(estimate.source, LagSource::Click);
        assert!((estimate.offset_ms - 110.0).abs() <= 2.0, "{estimate:?}");
    }

    #[test]
    fn a_few_plain_notes_count_before_any_number_of_fast_ones() {
        // Twenty quarters after the warm-up, then sixteenths: the session's
        // estimate stays the provisional one from the quarters. (Were it the
        // fine-grid one, a rig with nothing stored would lose the entry the
        // quarters had just given it.)
        let quarters = (0..WARM_UP_NOTES + 20).map(|i| note(40.0 + (i % 5) as f64));
        let sixteenths = (0..200).map(|i| MatchedNote { step_ms: 125.0, ..note(44.0 + (i % 5) as f64) });
        let estimate = evidence_of(quarters.chain(sixteenths)).estimate().unwrap();
        assert_eq!((estimate.source, estimate.notes), (LagSource::Matched, 20));
    }

    #[test]
    fn a_strummed_chord_is_one_pairing_not_a_starved_matcher() {
        // Four onsets a beat (a strum heard string by string), one paired.
        let mut evidence = LagEvidence::new();
        for beat in 0..80u64 {
            let tick = (10_000 + beat * 600) * MS;
            evidence.tick(tick, 600.0, 600.0);
            for string in 0..4 {
                evidence.heard(tick + (40 + 12 * string) * MS);
            }
            evidence.matched(MatchedNote { rival: true, tick_ns: tick, ..note(40.0) });
        }
        assert!(evidence.followed(), "a quarter of the onsets paired, and every click");
    }

    #[test]
    fn eighths_the_matcher_pairs_are_its_evidence_not_the_clicks() {
        let evidence = against_a_click(600, 80, &[0.0, 0.5], 40, Some(300.0));
        assert!(evidence.followed());
        let estimate = evidence.estimate().unwrap();
        assert_eq!(estimate.source, LagSource::Matched);
        assert!((estimate.offset_ms - 40.0).abs() < 1.0);
    }

    #[test]
    fn a_figure_the_fold_does_not_hold_is_no_estimate() {
        // Triplets at 100 BPM, unpaired: on the 300 ms fold they are three
        // clusters. Sixteenths: two.
        assert_eq!(against_a_click(600, 80, &[0.0, 1.0 / 3.0, 2.0 / 3.0], 130, None).estimate(), None);
        assert_eq!(against_a_click(600, 80, &[0.0, 0.25, 0.5, 0.75], 130, None).estimate(), None);
        // Off-beat eighths alone at 200 BPM, where the fold is the quarter:
        // one cluster, 150 ms past the lag, which no rig is.
        assert_eq!(against_a_click(300, 120, &[0.5], 70, None).estimate(), None);
    }

    #[test]
    fn a_session_of_several_figures_is_read_from_its_steady_stretches() {
        let centred = |centre: f64, n: usize| spread_around(centre, 6.0, n);
        // Quarters (one cluster at 130), then triplets (three), then
        // eighths (one, at 130 again).
        let mut session = centred(130.0, 64);
        for i in 0..192 {
            session.push([130.0, 30.0, 230.0][i % 3] + (i % 5) as f64);
        }
        session.extend(centred(131.0, 64));
        let estimate = steady_stretches(&session).expect("two steady stretches that agree");
        assert!((estimate.offset_ms - 130.0).abs() < 2.0, "{estimate:?}");
        assert!(estimate.notes >= 96, "{estimate:?}");
        // Read as one run it is a mixture, and no estimate.
        assert_eq!(estimate_of(&session, LagSource::Click), None);
        // A stretch on the click and a stretch on the "e" alone: two steady
        // figures, and nothing to say which is the rig.
        let mut two = centred(40.0, 64);
        two.extend(centred(140.0, 64));
        assert_eq!(steady_stretches(&two), None);
        // The same, stretch by stretch in turn: no drift between the halves,
        // and their median (57) is neither.
        let turns: Vec<f64> = (0..4).flat_map(|t| centred(if t % 2 == 0 { 40.0 } else { 75.0 }, 48)).collect();
        assert_eq!(steady_stretches(&turns), None);
        // No steady stretch at all.
        let triplets: Vec<f64> = (0..200).map(|i| [130.0, 30.0, 230.0][i % 3]).collect();
        assert_eq!(steady_stretches(&triplets), None);
    }

    #[test]
    fn a_session_not_followed_is_read_from_its_steady_stretches_after_the_warm_up() {
        // Quarters at 100 BPM on a rig 130 ms behind, nothing paired: the
        // first sixteen notes (the warm-up) 10 ms later, then 64 quarters,
        // 64 beats of triplets (three clusters on the fold), 64 quarters.
        let mut evidence = LagEvidence::new();
        let mut beat = 0u64;
        let mut play = |evidence: &mut LagEvidence, beats: u64, positions: &[u64], lag_ms: u64| {
            for _ in 0..beats {
                let tick = (10_000 + beat * 600) * MS;
                evidence.tick(tick, 600.0, 600.0);
                for (i, at) in positions.iter().enumerate() {
                    let jitter = (beat + i as u64) % 5;
                    evidence.heard(tick + (at + lag_ms + jitter) * MS);
                }
                beat += 1;
            }
        };
        play(&mut evidence, 16, &[0], 140);
        play(&mut evidence, 64, &[0], 130);
        play(&mut evidence, 64, &[0, 200, 400], 130);
        play(&mut evidence, 64, &[0], 130);
        assert!(!evidence.followed());
        let estimate = evidence.estimate().expect("the quarters' stretches");
        assert_eq!(estimate.source, LagSource::Click);
        assert!((estimate.offset_ms - 132.0).abs() < 2.0, "{estimate:?}");
        assert!(estimate.notes >= 96, "{estimate:?}");
        // Not one note of the warm-up is gathered (they are 140 to 144).
        assert!(evidence.against_click.iter().take(64).all(|v| *v < 136.0), "the warm-up is not gathered");
    }

    #[test]
    fn a_note_after_the_click_stopped_is_dropped_not_misplaced() {
        let mut evidence = LagEvidence::new();
        evidence.tick(10_000 * MS, 600.0, 600.0);
        evidence.heard(10_030 * MS);
        assert_eq!(evidence.placed, 1);
        // Two seconds on, no click since: it waits.
        evidence.heard(12_000 * MS);
        assert_eq!((evidence.placed, evidence.unplaced.len()), (1, 1));
        // The click comes back later still: the old note is nobody's.
        evidence.tick(20_000 * MS, 600.0, 600.0);
        assert_eq!((evidence.placed, evidence.unplaced.len()), (1, 0));
        evidence.heard(20_030 * MS);
        assert_eq!(evidence.placed, 2);
    }

    #[test]
    fn the_estimate_is_handed_over_as_it_grows_and_once_more_at_the_close() {
        let mut evidence = LagEvidence::new();
        let mut handed = Vec::new();
        for i in 0..WARM_UP_NOTES + 150 {
            evidence.matched(note(40.0 + (i % 7) as f64));
            if let Some(estimate) = evidence.hand_over(false) {
                handed.push(estimate.map(|e| e.notes));
            }
        }
        assert_eq!(handed, vec![Some(16), Some(80), Some(144)], "at the first (provisional) estimate and every 64 notes after");
        assert_eq!(evidence.hand_over(true).map(|e| e.map(|e| e.notes)), Some(Some(150)));
        assert_eq!(evidence.hand_over(true), None, "nothing new since");
    }

    #[test]
    fn a_session_that_loses_its_estimate_says_so_once() {
        let mut evidence = LagEvidence::new();
        for offset in spread_around(40.0, 5.0, WARM_UP_NOTES + 32) {
            evidence.matched(note(offset));
        }
        assert!(matches!(evidence.hand_over(false), Some(Some(e)) if e.notes == 32));
        // The rig moves: the session is two halves now.
        for offset in spread_around(90.0, 5.0, 64) {
            evidence.matched(note(offset));
        }
        assert_eq!(evidence.hand_over(false), Some(None));
        assert_eq!(evidence.hand_over(true), None);
        // A session that never had one hands nothing over.
        let mut none = LagEvidence::new();
        for offset in spread_around(40.0, 70.0, 200) {
            none.matched(note(offset));
            assert_eq!(none.hand_over(false), None);
        }
        assert_eq!(none.hand_over(true), None);
    }
}
