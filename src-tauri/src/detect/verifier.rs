//! Score-informed note verification: did THIS pitch start near THIS time?
//!
//! Yames knows what should be played, so it does not transcribe. For every
//! written note it asks the model's posteriors one question, in the window
//! the timing matcher would give that note:
//!
//!   1. An ATTACK is a peak of the broadband envelope inside the note's
//!      window (0.4 of the gap to the nearest other written onset). Windows of
//!      neighbouring onsets cannot overlap, so an attack answers one onset.
//!   2. With an attack, each written pitch is HEARD if it is sounding over the
//!      middle of the note, or if its own onset fired and no neighbouring
//!      semitone's fired harder. If a neighbour did, the note was WRONG and
//!      the pitch that started is reported. Sounding is not starting: a
//!      pitch already sounding as strongly just before (a string left ringing)
//!      needs its own start here, and a chord tone needs the chord to have
//!      been struck (a real attack, or one of its strings plainly starting)
//!      and, written to ring, still to sound a quarter second on.
//!      Short of that it is UNSURE, never HEARD (card #116).
//!   3. Without an attack (hammer-ons, pull-offs, slides) the written pitch is
//!      HEARD if it sounds after and did not before.
//!   4. Anything in between is UNSURE: "couldn't tell". It is never a miss and
//!      never blocks a pass (owner decision 4, plans/detection/PROGRESS.md).
//!
//! This is a port of the research prototype (`prototypes/bench/verifier.py`,
//! rule v2) with the same thresholds, plus the UNSURE band, which the
//! prototype did not have. Every threshold is a constant below, and the whole
//! decision is deterministic: the same audio gives the same verdicts.

use super::flux::FLUX_HOP;
use super::model::{Posteriors, MIDI_LOW, MODEL_RATE, PITCHES};

/// The pitch range evidence is kept over: C2 to G#6, a guitar and a bit.
pub const P_LO: i32 = 36;
pub const P_HI: i32 = 92;
const NP: usize = (P_HI - P_LO + 1) as usize;

/// "Sounding": the note posterior's mean over the middle of the note.
pub const ACT_THRESHOLD: f32 = 0.40;
/// "Just started", on the soft path.
pub const RISE_THRESHOLD: f32 = 0.30;
/// A broadband peak this strong against the Take's typical pick is an attack.
pub const ATTACK_THRESHOLD: f32 = 0.12;
/// A neighbouring pitch's onset this strong, with the written one's under
/// [`RIVAL_RATIO`] of it, means the neighbour was played instead.
const RIVAL_ONSET: f32 = 0.5;
const RIVAL_RATIO: f32 = 0.85;
/// A pitch whose "sounding" just before the attack is this share of its
/// "sounding" over the note was already ringing: it counts as started only
/// with its own "just started" at [`RESTRIKE_RISE`] or more.
const RINGING_SHARE: f32 = 0.7;
const RESTRIKE_RISE: f32 = 0.25;
/// A chord was struck if its attack is this strong against the Take's typical
/// pick, or one of its written pitches shows "just started" at
/// [`STRUM_RISE`]. A noise bump under a ringing chord is neither.
const STRUM_ATTACK: f32 = 0.2;
const STRUM_RISE: f32 = 0.6;
/// A chord tone written to last this long (seconds) whose "sounding" over
/// 0.25 to 0.5 s after the attack is under [`CHOKED_ACT`] was choked at once.
const CHOKED_MIN_DUR: f64 = 0.6;
const CHOKED_ACT: f32 = 0.04;
/// Rang on, not played (card #119): with no attack at all where a note is
/// written, its pitch plainly sounding before ([`RINGING_SHARE`] of the
/// "sounding" threshold, and of its own level over the note), and its own
/// "just started" under this, nothing started there: it only rang on from
/// the stroke before. That is a note left out, said as such, not "couldn't
/// tell". A chord tone also needs its chord unstruck by the strum rule (no
/// string of it plainly starting, [`STRUM_RISE`]): on a microphone a left-out
/// chord's strings show "just started" up to 0.3 to 0.45 from noise alone.
/// It needs the stroke it rings from: the last written note of the same
/// pitch, unbent, started [`RANG_ON_AFTER`] or more before (a quick repeat on
/// one string, funk sixteenths, can be re-picked under its own ring with
/// little to show), is not still written to sound (a unison on another
/// string, an overlapping voice: that one may be all that is heard), and no
/// note one to four semitones away is written in between (a trill, or a
/// hammer-on and a pull-off back: legato returns to a pitch with no attack),
/// nor its octave (a model can read an octave's sound in this pitch's column).
/// Anything short of that stays unsure; a bent note never takes this path.
const RANG_ON_RISE: f32 = 0.10;
const RANG_ON_AFTER: f64 = 0.25;
/// Evidence over this share of a threshold, but short of it, is "couldn't
/// tell" rather than "no".
const UNSURE_SHARE: f32 = 0.5;

/// An experiment, off unless `YAMES_VERIFY_SOFT_RISE=<rise>` is set (card
/// #141, `plans/ml/results/t1-legato-recall.md`): a note written as a
/// hammer-on or pull-off, with no attack, whose own pitch plainly started
/// (its "just started" at `<rise>` or more, 0.3 to 0.9) and is at least
/// [`SOFT_RESCUE_ACT`] of the "sounding" threshold over the note, did not
/// sound before (`pre` under half of `act`) and no neighbouring semitone
/// started harder, is HEARD. It is the attack path's "the written pitch
/// started here" (rise 0.5, act 0.4 of the threshold) for the soft path,
/// where a quick, quiet hammer-on's "sounding" output has not caught up
/// within the note. Read once per process.
pub fn soft_rise_rescue() -> Option<f32> {
    static V: std::sync::OnceLock<Option<f32>> = std::sync::OnceLock::new();
    *V.get_or_init(|| std::env::var("YAMES_VERIFY_SOFT_RISE").ok().and_then(|v| v.trim().parse::<f32>().ok()).filter(|r| (0.3..=0.9).contains(r)))
}
const SOFT_RESCUE_ACT: f32 = 0.4;

/// PROTOTYPE, off by default (ML track legs 7 and 8, card #138; v2 after the
/// review in `plans/ml/results/octave-onset-rule.md`). Needs a second review
/// before it is turned on anywhere. `YAMES_VERIFY_OCTAVE_ONSET` is a comma
/// list: `own=<t>` and/or `ratio=<r>` turn it on, `partner=<p>` (default
/// 0.5), `nineteen`, `probe`. A chord tone with a written tone of its chord
/// 12, 24 or 36 semitones BELOW it (with `nineteen`, also 19 or 31: the
/// lower string's third harmonic) that is sounding over the note and plainly
/// started (its onset output reaches `p` within [`OCTAVE_WINDOW_S`] of the
/// strum) counts as heard only if its own onset output there reaches
/// `max(t, r x the partner's)`. Otherwise UNSURE, never NO or WRONG. A
/// string struck dead under its octave (the G string of a G chord: G2's
/// second harmonic is G3) reads as sounding in its column with no start of
/// its own. `probe` records the evidence on each such chord tone
/// ([`Verdict::octave`]) and changes nothing. Read once per process; unset,
/// empty or nothing parsable: off, and the verifier is unchanged.
pub const OCTAVE_ONSET_ENV: &str = "YAMES_VERIFY_OCTAVE_ONSET";
/// Either side of the strum's attack (the verdict's; on the soft path, the
/// start it found) the rule reads onsets over, at most half the gap to the
/// nearest other written onset.
pub const OCTAVE_WINDOW_S: f64 = 0.04;

#[derive(Debug, Clone, Copy, Default, PartialEq)]
pub struct OctaveRule {
    /// Own onset output under this: doubted.
    pub own: Option<f32>,
    /// Own onset output under this share of the partner's: doubted.
    pub ratio: Option<f32>,
    /// A partner below counts as started at this onset output.
    pub partner: f32,
    /// Also a partner 19 or 31 semitones below.
    pub nineteen: bool,
    /// Record [`Verdict::octave`]; with no `own`/`ratio`, change nothing.
    pub probe: bool,
}

impl OctaveRule {
    pub fn on(&self) -> bool {
        self.own.is_some() || self.ratio.is_some()
    }
    pub fn parse(v: &str) -> Self {
        Self::parse_noting(v).0
    }

    /// [`OctaveRule::parse`], and what it could not use (an unknown key, a
    /// value that is not a level).
    pub fn parse_noting(v: &str) -> (Self, Vec<String>) {
        let mut r = OctaveRule { partner: 0.5, ..Default::default() };
        let mut unused = Vec::new();
        for part in v.split(',').map(str::trim).filter(|p| !p.is_empty()) {
            let ok = match part.split_once('=') {
                Some(("own", x)) => {
                    r.own = level(x);
                    r.own.is_some()
                }
                Some(("ratio", x)) => {
                    r.ratio = level(x);
                    r.ratio.is_some()
                }
                // 0 is allowed here: any sounding partner below counts as started
                Some(("partner", x)) => match x.trim().parse::<f32>().ok().filter(|t| t.is_finite() && *t >= 0.0) {
                    Some(t) => {
                        r.partner = t;
                        true
                    }
                    None => false,
                },
                None if part == "nineteen" => {
                    r.nineteen = true;
                    true
                }
                None if part == "probe" => {
                    r.probe = true;
                    true
                }
                _ => false,
            };
            if !ok {
                unused.push(part.to_string());
            }
        }
        (r, unused)
    }
}

/// The octave-onset rule as the environment asked for it, read once.
/// One rule for the whole process (a bench run measures one setting; two
/// note models in one process share it). Unit tests never read it: they run
/// with the rule off whatever the environment says.
pub fn octave_rule() -> OctaveRule {
    if cfg!(test) {
        return OctaveRule::default();
    }
    static V: std::sync::OnceLock<OctaveRule> = std::sync::OnceLock::new();
    *V.get_or_init(|| {
        let raw = std::env::var(OCTAVE_ONSET_ENV).unwrap_or_default();
        let (r, unused) = OctaveRule::parse_noting(&raw);
        if !unused.is_empty() {
            eprintln!("verifier: {OCTAVE_ONSET_ENV}: ignored {unused:?} (keys: own=, ratio=, partner=, nineteen, probe)");
        }
        if r.on() || r.probe {
            eprintln!("verifier: {OCTAVE_ONSET_ENV} prototype {r:?}");
        } else if !raw.trim().is_empty() {
            eprintln!("verifier: {OCTAVE_ONSET_ENV}={raw:?} turns nothing on: the rule is off");
        }
        r
    })
}

/// A level as the environment gives it: a number above 0, else none.
fn level(v: &str) -> Option<f32> {
    v.trim().parse::<f32>().ok().filter(|t| t.is_finite() && *t > 0.0)
}


/// What the model saw, cut to the guitar's range, with the attack envelope.
pub struct Evidence {
    pub frames: usize,
    /// Seconds between frames.
    pub dt: f64,
    /// `frames x NP`: this pitch is sounding.
    pub act: Vec<f32>,
    /// `frames x NP`: this pitch just started.
    pub rise: Vec<f32>,
    /// `frames x NP`: the model's onset output alone (`rise` also counts a
    /// climbing note posterior as a start). Read only by the octave-onset
    /// rule.
    pub onset: Vec<f32>,
    pub flux: Vec<f32>,
    pub flux_dt: f64,
}

impl Evidence {
    pub fn new(p: &Posteriors, flux: Vec<f32>) -> Self {
        let lo = (P_LO - MIDI_LOW) as usize;
        let mut act = vec![0.0f32; p.frames * NP];
        let mut rise = vec![0.0f32; p.frames * NP];
        for k in 0..p.frames {
            act[k * NP..(k + 1) * NP].copy_from_slice(&p.note[k * PITCHES + lo..k * PITCHES + lo + NP]);
            rise[k * NP..(k + 1) * NP].copy_from_slice(&p.onset[k * PITCHES + lo..k * PITCHES + lo + NP]);
        }
        let onset = rise.clone();
        // a note posterior that climbs is a start too, where the onset output is unsure
        for k in 1..p.frames.saturating_sub(1) {
            for c in 0..NP {
                let d = (act[(k + 1) * NP + c] - act[(k - 1) * NP + c]).max(0.0);
                let r = &mut rise[k * NP + c];
                *r = r.max(0.8 * d);
            }
        }
        Self {
            frames: p.frames,
            dt: Posteriors::frame_seconds(),
            act,
            rise,
            onset,
            flux,
            flux_dt: FLUX_HOP as f64 / MODEL_RATE as f64,
        }
    }

    fn col(midi: f64) -> usize {
        (midi.round() as i32 - P_LO).clamp(0, NP as i32 - 1) as usize
    }

    /// Mean of `act` in column `col` over frames `[i0, i1)`, at least two.
    fn mean_act(&self, i0: i64, i1: i64, col: usize) -> f32 {
        let i0 = i0.max(0);
        let i1 = i1.max(i0 + 2).min(self.frames as i64);
        if i1 <= i0 {
            return 0.0;
        }
        let mut s = 0.0f32;
        for k in i0..i1 {
            s += self.act[k as usize * NP + col];
        }
        s / (i1 - i0) as f32
    }
}

/// One written note, placed in the audio.
#[derive(Debug, Clone)]
pub struct Expected {
    pub note_id: u32,
    /// Seconds into the audio where the grid says it is due.
    pub t: f64,
    pub midi: f64,
    /// Seconds it is written to last.
    pub dur: f64,
    /// More than one note at its tick.
    pub chord: bool,
    /// Semitones it is bent up, 0 for none.
    pub bend: f64,
    /// Written as a hammer-on or pull-off (not a tap or a slide): only
    /// [`soft_rise_rescue`] reads it.
    pub legato: bool,
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, serde::Serialize, serde::Deserialize)]
#[serde(rename_all = "camelCase")]
pub enum Heard {
    /// The written pitch started here.
    Yes,
    /// Nothing of it: no attack and the pitch did not appear.
    No,
    /// Something was played here and it was another pitch.
    Wrong,
    /// The evidence is short of a verdict either way.
    Unsure,
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, serde::Serialize, serde::Deserialize)]
#[serde(rename_all = "camelCase")]
pub enum How {
    /// Anchored on a broadband attack.
    Pick,
    /// No attack: the pitch itself rose.
    Soft,
    None,
}

#[derive(Debug, Clone, serde::Serialize)]
#[serde(rename_all = "camelCase")]
pub struct Verdict {
    pub note_id: u32,
    pub heard: Heard,
    /// When it started, seconds on the grid's clock (the lag taken out).
    pub t: Option<f64>,
    /// "Sounding" over the note, and just before it.
    pub act: f32,
    pub pre: f32,
    /// "Just started", peak in the window.
    pub rise: f32,
    /// Broadband attack strength against the Take's typical pick; 0 for none.
    pub attack: f32,
    /// The pitch that sounded instead, when one did.
    pub alt_midi: Option<i32>,
    pub how: How,
    /// The octave-onset rule's evidence (prototype; only with the rule on or
    /// `probe`): own onset output, the highest of a sounding octave partner
    /// below, of a sounding 19/31 partner below (-1: none). Recorded on the
    /// attack path for every chord tone with such a partner, on the soft path
    /// only where the tone was heard: not a firing rate for soft notes.
    #[serde(skip_serializing_if = "Option::is_none")]
    pub octave: Option<[f32; 3]>,
}

struct Attacks {
    times: Vec<f64>,
    strength: Vec<f32>,
    scale: f32,
}

fn max_filter(x: &[f32], size: usize) -> Vec<f32> {
    let half = size / 2;
    (0..x.len())
        .map(|i| {
            let lo = i.saturating_sub(half);
            let hi = (i + half + 1).min(x.len());
            x[lo..hi].iter().cloned().fold(f32::MIN, f32::max)
        })
        .collect()
}

/// Peaks of the envelope, scaled so 1.0 is a typical pick of this Take: the
/// median of as many of the strongest peaks as half the onsets the score
/// expects.
fn pick_attacks(ev: &Evidence, n_expected: usize) -> Attacks {
    let mx = max_filter(&ev.flux, 7);
    let idx: Vec<usize> = (0..ev.flux.len()).filter(|&i| ev.flux[i] == mx[i] && ev.flux[i] > 0.0).collect();
    if idx.is_empty() {
        return Attacks { times: vec![], strength: vec![], scale: 1.0 };
    }
    let mut vals: Vec<f32> = idx.iter().map(|&i| ev.flux[i]).collect();
    vals.sort_by(|a, b| b.total_cmp(a));
    let top = &vals[..vals.len().min((n_expected / 2).max(4))];
    // numpy's median: the mean of the middle two for an even count
    let m = top.len();
    let median = if m % 2 == 1 { top[m / 2] } else { 0.5 * (top[m / 2 - 1] + top[m / 2]) };
    let scale = median + 1e-9;
    Attacks {
        times: idx.iter().map(|&i| i as f64 * ev.flux_dt).collect(),
        strength: idx.iter().map(|&i| ev.flux[i] / scale).collect(),
        scale,
    }
}

/// One constant offset between the grid and the audio: the shift at which the
/// written onsets sit on the most broadband attack.
fn estimate_lag(ev: &Evidence, grid: &[f64], scale: f32, lo: f64, hi: f64) -> f64 {
    let smooth: Vec<f32> = max_filter(&ev.flux, 5).iter().map(|v| (v / scale).min(1.0)).collect();
    if smooth.is_empty() || grid.is_empty() {
        return 0.0;
    }
    let (mut best, mut best_score) = (0.0, f64::MIN);
    let mut lag = lo;
    while lag < hi {
        let mut s = 0.0f64;
        for t in grid {
            let i = (((t + lag) / ev.flux_dt).round() as i64).clamp(0, smooth.len() as i64 - 1) as usize;
            s += smooth[i] as f64;
        }
        let score = s / grid.len() as f64;
        if score > best_score {
            best = lag;
            best_score = score;
        }
        lag += 0.003;
    }
    best
}

/// Where the lag is searched, seconds: the range the timing matcher's own
/// estimate lives in (`score::estimate_constant_lag_ms`).
pub const LAG_RANGE_S: (f64, f64) = (-0.06, 0.16);

pub struct Verified {
    pub verdicts: Vec<Verdict>,
    /// The offset between the grid and the audio that was used, seconds.
    pub lag: f64,
    /// Broadband attacks found, seconds into the audio, with their strength.
    pub attacks: Vec<(f64, f32)>,
}

/// Verify every expected note. `lag`: `None` to estimate it from the audio.
pub fn verify(ev: &Evidence, expected: &[Expected], lag: Option<f64>) -> Verified {
    verify_rules(ev, expected, lag, soft_rise_rescue(), octave_rule())
}

/// [`verify`] with the soft-path rescue at `soft_rise` (`None`: off).
pub fn verify_with(ev: &Evidence, expected: &[Expected], lag: Option<f64>, soft_rise: Option<f32>) -> Verified {
    verify_rules(ev, expected, lag, soft_rise, OctaveRule::default())
}

/// [`verify_with`] with the octave-onset rule given (prototype).
pub fn verify_rules(ev: &Evidence, expected: &[Expected], lag: Option<f64>, soft_rise: Option<f32>, octave: OctaveRule) -> Verified {
    let mut grid: Vec<f64> = expected.iter().map(|e| (e.t * 1e4).round() / 1e4).collect();
    grid.sort_by(|a, b| a.total_cmp(b));
    grid.dedup();
    let attacks = pick_attacks(ev, grid.len());
    let lag = lag.unwrap_or_else(|| estimate_lag(ev, &grid, attacks.scale, LAG_RANGE_S.0, LAG_RANGE_S.1));
    let dt = ev.dt;
    let frames = ev.frames as i64;

    let gap_of = |t: f64| -> f64 {
        grid.iter().map(|g| (g - t).abs()).filter(|d| *d > 1e-3).fold(f64::MAX, f64::min).min(if grid.len() > 1 { f64::MAX } else { 0.5 })
    };
    let gap_of = |t: f64| -> f64 {
        let g = gap_of(t);
        if g == f64::MAX {
            0.5
        } else {
            g
        }
    };
    let key = |t: f64| ((t * 1e4).round()) as i64;

    // one attack per written onset: the strongest inside its own window
    let mut attack_of: std::collections::HashMap<i64, (f64, f32)> = std::collections::HashMap::new();
    for &t in &grid {
        let w = (0.4 * gap_of(t)).clamp(0.025, 0.10);
        let mut best: Option<(f64, f32)> = None;
        for (at, st) in attacks.times.iter().zip(&attacks.strength) {
            if *at >= t + lag - w && *at <= t + lag + w && *st >= ATTACK_THRESHOLD && best.is_none_or(|b| *st > b.1) {
                best = Some((*at, *st));
            }
        }
        if let Some(b) = best {
            attack_of.insert(key(t), b);
        }
    }

    // "Just started" at a note's own pitch, peak inside its attack window:
    // (first frame, last frame, peak, the peak's offset from the first).
    let rise_in = |e: &Expected| -> (i64, i64, f32, i64) {
        let w = (0.4 * gap_of(e.t)).clamp(0.025, 0.10);
        let c = Evidence::col(e.midi);
        let i0 = (((e.t + lag - w) / dt).floor() as i64).max(0);
        let i1 = (((e.t + lag + w) / dt).ceil() as i64).min(frames - 1);
        let (mut peak, mut rk) = (0.0f32, 0i64);
        if i1 > i0 {
            peak = f32::MIN;
            for k in i0..=i1 {
                let v = ev.rise[k as usize * NP + c];
                if v > peak {
                    peak = v;
                    rk = k - i0;
                }
            }
        }
        (i0, i1, peak, rk)
    };
    // the clearest start of any written pitch of each chord: one string that
    // plainly started says the chord was struck, however soft the strum
    let mut chord_rise: std::collections::HashMap<i64, f32> = std::collections::HashMap::new();
    for e in expected.iter().filter(|e| e.chord) {
        let r = chord_rise.entry(key(e.t)).or_insert(0.0);
        *r = r.max(rise_in(e).2);
    }

    // the stroke a pitch can have rung on from: the last written note of the
    // same pitch before this one (by time, not id: a looped Take repeats ids),
    // well before, unbent, written to have ended, with no legato neighbour
    // written in between (nor its octave: the column can read an octave's sound)
    let rings_from_stroke_before = |e: &Expected| {
        let earlier = || expected.iter().filter(|o| o.t < e.t - 1e-3);
        let same = || earlier().filter(|o| (o.midi - e.midi).abs() < 0.5);
        let Some(last) = same().max_by(|a, b| a.t.total_cmp(&b.t)) else { return false };
        last.bend <= 0.0
            && last.t <= e.t - RANG_ON_AFTER + 1e-6
            && same().all(|o| o.t + o.dur <= e.t + 0.03)
            && !earlier().any(|o| {
                // a legato neighbour, or the octave a model can hear this pitch in
                let apart = (o.midi - e.midi).abs().round();
                o.t > last.t + 1e-3 && ((1.0..=4.0).contains(&apart) || apart == 12.0)
            })
    };

    let fr = |t: f64| (t / dt).round() as i64;
    let mut verdicts = Vec::with_capacity(expected.len());
    for e in expected {
        let gap = gap_of(e.t);
        let g = gap.min(e.dur.max(0.05));
        let (mut a0, mut a1) = ((0.30 * g).clamp(0.015, 0.04), (0.85 * g).clamp(0.045, 0.15));
        if e.chord {
            // a strum takes tens of ms to cross the strings: listen after it has
            a0 = 0.05;
            a1 = (0.85 * g).clamp(0.09, 0.20);
        }
        let c = Evidence::col(e.midi);
        let rounded = (e.t * 1e4).round() / 1e4;
        let next = grid.iter().cloned().find(|x| *x > rounded + 1e-3);
        // on the soft path, never listen into the next written note: without an
        // attack to anchor on, a repeat of this pitch there would answer for it
        let limit = next.map(|n| n + lag - 0.15 * gap_of(n)).unwrap_or(1e9);
        let sounding = |t0: f64, col: usize, capped: bool| -> f32 {
            let end = if capped { (t0 + a1).min(limit) } else { t0 + a1 };
            ev.mean_act(fr(t0 + a0), fr(end), col)
        };
        let before = |t0: f64| -> f32 { ev.mean_act(fr(t0 - a1), fr(t0 - a0), c) };

        let (i0, i1, rise_peak, rk) = rise_in(e);
        // a chord with no attack worth the name and no string of it plainly
        // starting: the strum is not there, whatever is still ringing
        let strum_unclear = |attack: f32| e.chord && attack < STRUM_ATTACK && chord_rise.get(&key(e.t)).copied().unwrap_or(0.0) < STRUM_RISE;
        let t_rise = ((i0 + rk).clamp(0, (frames - 1).max(0))) as f64 * dt;
        // the octave-onset rule (prototype, off unless asked): a tone of this
        // chord an octave below sounds over the note and plainly started, and
        // this pitch's own onset output does not show. (fires, probe)
        let octave_check = |t0: f64, capped: bool| -> (bool, Option<[f32; 3]>) {
            if !e.chord || !(octave.on() || octave.probe) {
                return (false, None);
            }
            // centred on the attack the verdict reads (soft path: the start it found),
            // never reaching halfway to the next or previous written onset
            let w = OCTAVE_WINDOW_S.min(0.5 * gap);
            let j0 = fr(t0 - w).max(0);
            let j1 = fr(t0 + w).min(frames - 1);
            if j1 < j0 {
                return (false, None);
            }
            let peak = |col: usize| (j0..=j1).map(|k| ev.onset[k as usize * NP + col]).fold(0.0f32, f32::max);
            let own = peak(c);
            let (mut oct, mut fifth) = (-1.0f32, -1.0f32);
            for o in expected {
                if o.note_id == e.note_id || key(o.t) != key(e.t) || o.midi.round() < P_LO as f64 || o.midi.round() > P_HI as f64 {
                    continue;
                }
                let below = (e.midi - o.midi).round() as i32;
                let (is_oct, is_19) = (matches!(below, 12 | 24 | 36), matches!(below, 19 | 31));
                if !(is_oct || is_19) {
                    continue;
                }
                let col = Evidence::col(o.midi);
                if sounding(t0, col, capped) < ACT_THRESHOLD {
                    continue;
                }
                let p = peak(col);
                if is_oct {
                    oct = oct.max(p);
                } else {
                    fifth = fifth.max(p);
                }
            }
            if oct < 0.0 && fifth < 0.0 {
                return (false, None);
            }
            let partner = if octave.nineteen { oct.max(fifth) } else { oct };
            let need = octave.own.unwrap_or(0.0).max(octave.ratio.unwrap_or(0.0) * partner);
            (octave.on() && partner >= octave.partner && own < need, Some([own, oct, fifth]))
        };
        let mut octave_probe = None;

        let mut alt_midi = None;
        let (heard, how, t_est, act, pre, strength);
        if let Some(&(t_a, st)) = attack_of.get(&key(e.t)) {
            strength = st;
            let mut a = sounding(t_a, c, false);
            if e.bend > 0.0 {
                // a bent note leaves its fret's pitch: accept where it was bent to
                let target = Evidence::col(e.midi + e.bend.round());
                a = a
                    .max(ev.mean_act(fr(t_a + 0.5 * g), fr(t_a + 0.9 * g), target))
                    .max(ev.mean_act(fr(t_a + 0.01), fr(t_a + 0.05), c));
            }
            act = a;
            pre = before(t_a);
            let mut yes = act >= ACT_THRESHOLD;
            let mut rival_pitch = None;
            if !e.chord && e.bend <= 0.0 && i1 > i0 {
                // The onset output is sharp in time where the sustained one is
                // not (it takes about 100 ms to move, so at sixteenths it
                // neither drops for one wrong note nor rises fully for one
                // right one). So ask which pitch STARTED at this attack.
                let (mut rival, mut rival_col) = (0.0f32, c);
                for d in [-2i32, -1, 1, 2] {
                    let cc = c as i32 + d;
                    if cc < 0 || cc >= NP as i32 {
                        continue;
                    }
                    for k in i0..=i1 {
                        let v = ev.rise[k as usize * NP + cc as usize];
                        if v > rival {
                            rival = v;
                            rival_col = cc as usize;
                        }
                    }
                }
                if rival >= RIVAL_ONSET && rise_peak < RIVAL_RATIO * rival {
                    yes = false; // a neighbouring pitch started here instead
                    rival_pitch = Some(P_LO + rival_col as i32);
                } else if rise_peak >= 0.5 && rise_peak >= RIVAL_RATIO * rival && act >= 0.4 * ACT_THRESHOLD {
                    yes = true; // the written pitch started here
                }
            }
            // Sounding is not starting. A pitch already sounding about as
            // strongly before the attack (a string left ringing from the
            // stroke before) counts only if its own start shows here; and a
            // chord tone only if the chord was struck. Short of that it is
            // "couldn't tell": never a miss, never credit (card #116).
            let ringing = pre >= RINGING_SHARE * act && rise_peak < RESTRIKE_RISE;
            // A chord tone written to ring that is gone a quarter second in
            // started and stopped at once: a dead or choked string.
            let choked = e.chord
                && e.bend <= 0.0
                && e.dur >= CHOKED_MIN_DUR
                && fr(t_a + 0.5) <= frames // the audio goes on that long
                && ev.mean_act(fr(t_a + 0.25), fr(t_a + 0.5), c) < CHOKED_ACT;
            let (octave_fires, probe) = octave_check(t_a, false);
            octave_probe = probe;
            let doubt = yes && (ringing || strum_unclear(st) || choked || octave_fires);
            if yes && !doubt {
                heard = Heard::Yes;
                how = How::Pick;
                t_est = Some(t_a);
            } else if doubt {
                heard = Heard::Unsure;
                how = How::None;
                t_est = None;
            } else {
                how = How::None;
                t_est = None;
                // which pitch did sound over the note, if any
                let j0 = fr(t_a + a0).max(0);
                let j1 = fr(t_a + a1).max(j0 + 2).min(frames);
                let mut best = (0.0f32, c);
                if j1 > j0 && !e.chord {
                    for cc in 0..NP {
                        let m = ev.mean_act(j0, j1, cc);
                        if m > best.0 {
                            best = (m, cc);
                        }
                    }
                }
                if let Some(p) = rival_pitch {
                    alt_midi = Some(p);
                    heard = Heard::Wrong;
                } else if best.0 >= ACT_THRESHOLD && best.1.abs_diff(c) == 12 {
                    // The written pitch's octave: the model's own commonest
                    // slip (a strong second harmonic, a string's octave
                    // ringing in sympathy), so not evidence of a wrong note.
                    // "Couldn't tell" (owner decision 4), with what was read.
                    alt_midi = Some(P_LO + best.1 as i32);
                    heard = Heard::Unsure;
                } else if best.0 >= ACT_THRESHOLD && best.1 != c {
                    alt_midi = Some(P_LO + best.1 as i32);
                    heard = Heard::Wrong;
                } else if e.chord && act < UNSURE_SHARE * ACT_THRESHOLD {
                    // the strum was there and this string was not in it
                    heard = Heard::No;
                } else {
                    // an attack with no clear pitch behind it: a muted or
                    // dead note, or one the model could not read
                    heard = Heard::Unsure;
                }
            }
        } else {
            strength = 0.0;
            act = sounding(t_rise, c, true);
            pre = before(t_rise);
            // started here: it sounds after and did not before. A sharp rise is
            // one way to know; a pitch that was absent and is now present (a
            // slide arriving, a gentle hammer-on) is the other.
            let mut yes = act >= ACT_THRESHOLD && pre < 0.5 * act && (rise_peak >= RISE_THRESHOLD || pre < 0.5 * ACT_THRESHOLD);
            if let Some(need) = soft_rise.filter(|_| !yes && e.legato && !e.chord && e.bend <= 0.0 && i1 > i0) {
                // a neighbouring semitone (or two) that started harder in the window answers instead
                let rival = [-2i32, -1, 1, 2]
                    .iter()
                    .filter_map(|d| usize::try_from(c as i32 + d).ok().filter(|cc| *cc < NP))
                    .flat_map(|cc| (i0..=i1).map(move |k| ev.rise[k as usize * NP + cc]))
                    .fold(0.0f32, f32::max);
                yes = rise_peak >= need && act >= SOFT_RESCUE_ACT * ACT_THRESHOLD && pre < 0.5 * act && rise_peak >= rival;
            }
            let (octave_fires, probe) = if yes { octave_check(t_rise, true) } else { (false, None) };
            octave_probe = probe;
            if yes && (strum_unclear(0.0) || octave_fires) {
                // a chord tone with no attack and no string plainly starting
                // (or, with the octave-onset rule, under its sounding octave
                // with no start of its own)
                how = How::None;
                t_est = None;
                heard = Heard::Unsure;
            } else if yes {
                heard = Heard::Yes;
                how = How::Soft;
                t_est = Some(t_rise);
            } else {
                how = How::None;
                t_est = None;
                // no attack, no trace of a start, and the pitch was as loud
                // before: the string rang on from the stroke before (#119)
                let rang_on = e.bend <= 0.0
                    && pre >= RINGING_SHARE * act
                    && pre >= RINGING_SHARE * ACT_THRESHOLD
                    && rise_peak < RANG_ON_RISE
                    && (!e.chord || strum_unclear(0.0))
                    && rings_from_stroke_before(e);
                heard = if act >= UNSURE_SHARE * ACT_THRESHOLD && !rang_on {
                    // the pitch is there, or half there, and nothing says
                    // whether it STARTED here: a repeat with no attack but
                    // a trace of a start, a weak capture
                    Heard::Unsure
                } else {
                    Heard::No
                };
            }
        }
        verdicts.push(Verdict {
            note_id: e.note_id,
            heard,
            t: t_est.map(|t| t - lag),
            act,
            pre,
            rise: rise_peak.max(0.0),
            attack: strength,
            alt_midi,
            how,
            octave: octave_probe,
        });
    }
    Verified {
        verdicts,
        lag,
        attacks: attacks.times.iter().cloned().zip(attacks.strength.iter().cloned()).collect(),
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    /// Posteriors built by hand: `notes` are `(start s, end s, midi, picked)`.
    fn evidence(seconds: f64, notes: &[(f64, f64, i32, bool)]) -> Evidence {
        let dt = Posteriors::frame_seconds();
        let frames = (seconds / dt) as usize + 1;
        let mut p = Posteriors { frames, note: vec![0.02; frames * PITCHES], onset: vec![0.01; frames * PITCHES] };
        let flux_dt = FLUX_HOP as f64 / MODEL_RATE as f64;
        let mut flux = vec![0.0f32; (seconds / flux_dt) as usize + 1];
        for &(t0, t1, midi, picked) in notes {
            let c = (midi - MIDI_LOW) as usize;
            for k in (t0 / dt) as usize..((t1 / dt) as usize).min(frames) {
                p.note[k * PITCHES + c] = 0.85;
            }
            let k0 = (t0 / dt).round() as usize;
            p.onset[k0 * PITCHES + c] = 0.9;
            if picked {
                flux[(t0 / flux_dt).round() as usize] = 3.0;
            }
        }
        Evidence::new(&p, flux)
    }

    fn want(id: u32, t: f64, midi: i32) -> Expected {
        Expected { note_id: id, t, midi: midi as f64, dur: 0.25, chord: false, bend: 0.0, legato: false }
    }

    #[test]
    fn picked_notes_are_heard_and_a_wrong_one_is_named() {
        // four picked eighths; the third is a semitone sharp
        let ev = evidence(3.0, &[(0.5, 0.75, 60, true), (0.75, 1.0, 62, true), (1.0, 1.25, 65, true), (1.25, 1.5, 65, true)]);
        let exp = [want(0, 0.5, 60), want(1, 0.75, 62), want(2, 1.0, 64), want(3, 1.25, 65)];
        let v = verify(&ev, &exp, None);
        // one-frame pulses leave the lag free by a couple of envelope frames
        assert!(v.lag.abs() < 0.018, "lag {}", v.lag);
        let heard: Vec<Heard> = v.verdicts.iter().map(|x| x.heard).collect();
        assert_eq!(heard, [Heard::Yes, Heard::Yes, Heard::Wrong, Heard::Yes]);
        assert_eq!(v.verdicts[2].alt_midi, Some(65));
        assert!(v.verdicts.iter().filter(|x| x.heard == Heard::Yes).all(|x| x.how == How::Pick));
    }

    /// Review of M4, item 4: the model reading a note an octave out (its
    /// commonest slip) is "couldn't tell", not a wrong note; any other pitch
    /// still is one.
    #[test]
    fn the_written_pitch_an_octave_out_is_unsure_not_wrong() {
        for (played, verdict) in [(76, Heard::Unsure), (52, Heard::Unsure), (71, Heard::Wrong)] {
            let ev = evidence(3.0, &[(0.5, 0.75, 60, true), (0.75, 1.0, 62, true), (1.0, 1.25, played, true), (1.25, 1.5, 65, true)]);
            let exp = [want(0, 0.5, 60), want(1, 0.75, 62), want(2, 1.0, 64), want(3, 1.25, 65)];
            let v = verify(&ev, &exp, Some(0.0));
            assert_eq!(v.verdicts[2].heard, verdict, "64 written, {played} read");
            assert_eq!(v.verdicts[2].alt_midi, Some(played));
        }
    }

    /// Card #141: a quick, quiet hammer-on whose "sounding" output stays at
    /// 0.25 (under the 0.40 threshold) but whose own start is plain (0.6) is
    /// heard with the soft-path rescue on, only if it is written legato,
    /// and only if no neighbouring semitone started harder; off, it stays
    /// "couldn't tell".
    #[test]
    fn the_soft_rise_rescue_hears_a_quiet_hammer_on_written_legato() {
        let build = |rival: bool| {
            let mut ev = evidence(3.0, &[(0.5, 0.75, 60, true), (1.25, 1.5, 64, true)]);
            let dt = ev.dt;
            let c = Evidence::col(62.0);
            for k in (0.75 / dt) as usize..(1.0 / dt) as usize {
                ev.act[k * NP + c] = 0.25;
            }
            ev.rise[(0.75 / dt).round() as usize * NP + c] = 0.6;
            if rival {
                ev.rise[(0.76 / dt).round() as usize * NP + c + 1] = 0.8;
            }
            ev
        };
        let legato = |l: bool| [want(0, 0.5, 60), Expected { legato: l, ..want(1, 0.75, 62) }, want(3, 1.25, 64)];
        let ev = build(false);
        assert_eq!(verify_with(&ev, &legato(true), Some(0.0), None).verdicts[1].heard, Heard::Unsure, "off");
        let on = verify_with(&ev, &legato(true), Some(0.0), Some(0.5)).verdicts[1].clone();
        assert_eq!((on.heard, on.how), (Heard::Yes, How::Soft));
        assert_eq!(verify_with(&ev, &legato(true), Some(0.0), Some(0.7)).verdicts[1].heard, Heard::Unsure, "rise under the bar");
        assert_eq!(verify_with(&ev, &legato(false), Some(0.0), Some(0.5)).verdicts[1].heard, Heard::Unsure, "not written legato");
        assert_eq!(verify_with(&build(true), &legato(true), Some(0.0), Some(0.5)).verdicts[1].heard, Heard::Unsure, "a neighbour started harder");
        // too quiet, sounding before, a chord tone: each stays as it was
        let mut quiet = build(false);
        let c = Evidence::col(62.0);
        for k in (0.75 / quiet.dt) as usize..(1.0 / quiet.dt) as usize {
            quiet.act[k * NP + c] = 0.10;
        }
        assert_eq!(verify_with(&quiet, &legato(true), Some(0.0), Some(0.5)).verdicts[1].heard, Heard::No, "act under 0.16");
        let mut before = build(false);
        for k in (0.55 / before.dt) as usize..(0.74 / before.dt) as usize {
            before.act[k * NP + c] = 0.25;
        }
        assert_ne!(verify_with(&before, &legato(true), Some(0.0), Some(0.5)).verdicts[1].heard, Heard::Yes, "it sounded before");
        let chord = [want(0, 0.5, 60), Expected { legato: true, chord: true, ..want(1, 0.75, 62) }, want(3, 1.25, 64)];
        assert_ne!(verify_with(&ev, &chord, Some(0.0), Some(0.5)).verdicts[1].heard, Heard::Yes, "a chord tone");
    }

    #[test]
    fn a_hammer_on_with_no_attack_is_heard_on_the_soft_path() {
        let ev = evidence(3.0, &[(0.5, 0.75, 60, true), (0.75, 1.0, 62, false), (1.0, 1.25, 60, true), (1.25, 1.5, 62, true)]);
        let exp = [want(0, 0.5, 60), want(1, 0.75, 62), want(2, 1.0, 60), want(3, 1.25, 62)];
        let v = verify(&ev, &exp, Some(0.0));
        assert_eq!(v.verdicts[1].heard, Heard::Yes);
        assert_eq!(v.verdicts[1].how, How::Soft);
        assert!((v.verdicts[1].t.unwrap() - 0.75).abs() < 0.02);
    }

    #[test]
    fn a_note_left_out_is_not_heard_and_a_ringing_one_is_unsure() {
        // the second note is left out entirely; the fourth is written again
        // while the third's pitch is simply still ringing, with no attack
        let ev = evidence(3.0, &[(0.5, 0.7, 60, true), (1.0, 1.6, 64, true)]);
        let exp = [want(0, 0.5, 60), want(1, 0.75, 62), want(2, 1.0, 64), want(3, 1.25, 64)];
        let v = verify(&ev, &exp, Some(0.0));
        assert_eq!(v.verdicts[1].heard, Heard::No);
        assert_eq!(v.verdicts[2].heard, Heard::Yes);
        // card #119: no attack and no trace of a start: it only rang on
        assert_eq!(v.verdicts[3].heard, Heard::No, "rang on, not played: {:?}", v.verdicts[3]);
        // a trace of a start (a soft re-pick the attack envelope missed) is
        // not enough to credit it, nor to call it missed
        let mut ev = evidence(3.0, &[(0.5, 0.7, 60, true), (1.0, 1.6, 64, true)]);
        let k = (1.25 / ev.dt).round() as usize;
        ev.rise[k * NP + Evidence::col(64.0)] = 0.2;
        assert_eq!(verify(&ev, &exp, Some(0.0)).verdicts[3].heard, Heard::Unsure);
        // rung on from a stroke too close before (a quick repeat on one
        // string can be re-picked under its own ring with little to show)
        let ev = evidence(3.0, &[(0.5, 0.7, 60, true), (1.1, 1.6, 64, true)]);
        let quick = [want(0, 0.5, 60), Expected { dur: 0.15, ..want(2, 1.1, 64) }, want(3, 1.25, 64)];
        let v = verify(&ev, &quick, Some(0.0));
        assert_eq!(v.verdicts[2].heard, Heard::Unsure, "{:?}", v.verdicts[2]);
        // the pitch is still written to sound from another note (a unison on
        // another string): that may be all that is heard
        let ev = evidence(3.0, &[(0.5, 0.7, 60, true), (1.0, 1.6, 64, true)]);
        let held = [want(0, 0.5, 60), Expected { dur: 0.6, ..want(2, 1.0, 64) }, want(3, 1.25, 64)];
        let v = verify(&ev, &held, Some(0.0));
        assert_eq!(v.verdicts[2].heard, Heard::Unsure, "{:?}", v.verdicts[2]);
        // a pull-off back to it after a hammer-on in between: legato, unsure
        let ev = evidence(3.0, &[(0.5, 0.7, 60, true), (1.0, 1.6, 64, true), (1.12, 1.24, 66, false)]);
        let trill = [want(0, 0.5, 60), Expected { dur: 0.12, ..want(2, 1.0, 64) }, Expected { dur: 0.12, ..want(4, 1.12, 66) }, want(3, 1.25, 64)];
        let v = verify(&ev, &trill, Some(0.0));
        assert_eq!(v.verdicts[3].heard, Heard::Unsure, "{:?}", v.verdicts[3]);
        // its octave written in between: the column may be reading that
        let ev = evidence(3.0, &[(0.5, 0.7, 60, true), (1.0, 1.6, 64, true), (1.12, 1.24, 52, true)]);
        let octave = [want(0, 0.5, 60), Expected { dur: 0.12, ..want(2, 1.0, 64) }, Expected { dur: 0.12, ..want(4, 1.12, 52) }, want(3, 1.25, 64)];
        let v = verify(&ev, &octave, Some(0.0));
        assert_eq!(v.verdicts[3].heard, Heard::Unsure, "{:?}", v.verdicts[3]);
        // barely there before (a weak capture): unsure, not left out
        let mut ev = evidence(3.0, &[(0.5, 0.7, 60, true), (1.0, 1.6, 64, true)]);
        for k in 0..ev.frames {
            let v = &mut ev.act[k * NP + Evidence::col(64.0)];
            if *v > 0.5 {
                *v = 0.22;
            }
        }
        assert_eq!(verify(&ev, &exp, Some(0.0)).verdicts[3].heard, Heard::Unsure);
    }

    /// Card #116: sounding is not starting. A pitch still ringing from the
    /// stroke before is not credited for an attack that started something
    /// else; picked again, with its own start, it is.
    #[test]
    fn a_ringing_pitch_needs_its_own_start() {
        // 60 rings on from 0.5 s while 64 is picked at 1.0, where 60 is written
        let ev = evidence(3.0, &[(0.5, 1.6, 60, true), (1.0, 1.25, 64, true), (1.5, 1.75, 67, true)]);
        let exp = [want(0, 0.5, 60), want(1, 1.0, 60), want(2, 1.5, 67)];
        let v = verify(&ev, &exp, Some(0.0));
        assert_eq!(v.verdicts[1].heard, Heard::Unsure, "ringing, not started: {:?}", v.verdicts[1]);
        // the same, but 60 is picked again at 1.0
        let ev = evidence(3.0, &[(0.5, 1.6, 60, true), (1.0, 1.6, 60, true), (1.5, 1.75, 67, true)]);
        let v = verify(&ev, &exp, Some(0.0));
        assert_eq!(v.verdicts[1].heard, Heard::Yes);
        assert_eq!(v.verdicts[1].how, How::Pick);
    }

    /// Card #116: a chord left out while the one before rings on, under a
    /// noise bump that passes for an attack, is not heard; strummed again, it is.
    #[test]
    fn a_chord_left_out_while_the_last_rings_is_not_heard() {
        let chord = [52, 55, 59];
        let mut notes = vec![];
        for m in chord {
            notes.push((0.5, 2.2, m, true)); // struck at 0.5 s, rings to 2.2 s
            notes.push((1.5, 2.2, m, true)); // struck again at 1.5 s
        }
        let mut ev = evidence(3.0, &notes);
        ev.flux[(1.0 / ev.flux_dt).round() as usize] = 0.45; // a bump at 1.0 s
        let exp: Vec<Expected> = [0.5, 1.0, 1.5]
            .iter()
            .enumerate()
            .flat_map(|(k, &t)| chord.iter().enumerate().map(move |(j, &m)| Expected { note_id: (3 * k + j) as u32, t, midi: m as f64, dur: 0.5, chord: true, bend: 0.0, legato: false }))
            .collect();
        let v = verify(&ev, &exp, Some(0.0));
        let heard: Vec<Heard> = v.verdicts.iter().map(|x| x.heard).collect();
        assert!(v.verdicts[3].attack > 0.0, "the bump passes for an attack");
        assert_eq!(heard[0..3], [Heard::Yes; 3]);
        assert_eq!(heard[3..6], [Heard::Unsure; 3], "left out, still ringing: {:?}", &v.verdicts[3..6]);
        assert_eq!(heard[6..9], [Heard::Yes; 3]);
    }

    /// Card #116: a chord tone written to ring that is gone at once (a dead
    /// string in the strum: it sounds over the attack, then stops) is
    /// "couldn't tell", not heard.
    #[test]
    fn a_choked_chord_tone_is_unsure() {
        let ev = evidence(3.0, &[(0.5, 1.8, 52, true), (0.5, 0.72, 55, true), (0.5, 1.8, 59, true), (2.0, 2.5, 64, true)]);
        let exp: Vec<Expected> = [52, 55, 59]
            .iter()
            .enumerate()
            .map(|(j, &m)| Expected { note_id: j as u32, t: 0.5, midi: m as f64, dur: 1.2, chord: true, bend: 0.0, legato: false })
            .chain([want(3, 2.0, 64)])
            .collect();
        let v = verify(&ev, &exp, Some(0.0));
        let heard: Vec<Heard> = v.verdicts.iter().map(|x| x.heard).collect();
        assert_eq!(heard, [Heard::Yes, Heard::Unsure, Heard::Yes, Heard::Yes]);
        // written short, it is simply heard
        let short: Vec<Expected> = exp.iter().map(|e| Expected { dur: if e.chord { 0.25 } else { e.dur }, ..e.clone() }).collect();
        assert_eq!(verify(&ev, &short, Some(0.0)).verdicts[1].heard, Heard::Yes);
        // a long chord right at the end of the audio is not taken for choked
        let ev = evidence(0.74, &[(0.5, 0.74, 52, true), (0.5, 0.74, 55, true), (0.5, 0.74, 59, true)]);
        let v = verify(&ev, &exp[0..3], Some(0.0));
        assert!(v.verdicts.iter().all(|x| x.heard == Heard::Yes), "{:?}", v.verdicts);
    }

    /// Card #116: a chord whose pitches appear under a bump too weak to be a
    /// strum, or under no attack at all, with no string plainly starting, is
    /// "couldn't tell"; one string plainly starting says it was struck.
    #[test]
    fn a_chord_with_no_clear_strum_is_unsure() {
        let chord = [52, 55, 59];
        for (bump, one_clear, want_heard) in [(0.45, false, Heard::Unsure), (0.0, false, Heard::Unsure), (0.45, true, Heard::Yes)] {
            let mut notes = vec![];
            for (t, ms) in [(0.5, [40, 43, 47]), (1.0, [41, 44, 48]), (2.5, [42, 45, 49])] {
                for m in ms {
                    notes.push((t, t + 0.45, m, true));
                }
            }
            for m in chord {
                notes.push((2.0, 2.45, m, false)); // fresh pitches, not ringing before
            }
            let mut ev = evidence(3.5, &notes);
            ev.flux[(2.0 / ev.flux_dt).round() as usize] = bump as f32;
            // no string's own start is clear: cap "just started" around 2.0 s
            let dt = Posteriors::frame_seconds();
            for (j, m) in chord.iter().enumerate() {
                let cap = if one_clear && j == 0 { 0.7 } else { 0.4 };
                for k in (1.8 / dt) as usize..(2.2 / dt) as usize {
                    let r = &mut ev.rise[k * NP + (m - P_LO) as usize];
                    *r = r.min(cap);
                }
            }
            let mut exp = vec![];
            for (k, (t, ms)) in [(0.5, [40, 43, 47]), (1.0, [41, 44, 48]), (2.0, chord), (2.5, [42, 45, 49])].iter().enumerate() {
                for (j, m) in ms.iter().enumerate() {
                    exp.push(Expected { note_id: (3 * k + j) as u32, t: *t, midi: *m as f64, dur: 0.45, chord: true, bend: 0.0, legato: false });
                }
            }
            let v = verify(&ev, &exp, Some(0.0));
            let at2: Vec<Heard> = v.verdicts[6..9].iter().map(|x| x.heard).collect();
            assert_eq!(at2, [want_heard; 3], "bump {bump}, one clear {one_clear}: {:?}", &v.verdicts[6..9]);
            assert!(v.verdicts[0..6].iter().chain(&v.verdicts[9..12]).all(|x| x.heard == Heard::Yes));
        }
    }

    #[test]
    fn an_attack_with_no_pitch_is_unsure_not_wrong() {
        let mut ev = evidence(3.0, &[(0.5, 0.75, 60, true), (1.0, 1.25, 64, true), (1.25, 1.5, 65, true), (1.5, 1.75, 67, true)]);
        // a dead note at 0.75 s: an attack and nothing behind it
        let i = (0.75 / ev.flux_dt).round() as usize;
        ev.flux[i] = 3.0;
        let exp = [want(0, 0.5, 60), want(1, 0.75, 62), want(2, 1.0, 64), want(3, 1.25, 65), want(4, 1.5, 67)];
        let v = verify(&ev, &exp, Some(0.0));
        assert_eq!(v.verdicts[1].heard, Heard::Unsure);
        assert!(v.verdicts[1].attack > 0.5);
    }

    /// G2 G3 G4 B3 strummed at 1 s; `quiet` columns get onset output (and
    /// "just started") of at most `to`: a string with no start of its own.
    fn octave_chord(quiet: &[(i32, f32)], extra: &[(f64, f64, i32, bool)]) -> (Evidence, Vec<Expected>) {
        let mut notes = vec![(1.0, 2.0, 43, true), (1.0, 2.0, 55, true), (1.0, 2.0, 67, true), (1.0, 2.0, 59, true)];
        notes.extend_from_slice(extra);
        let mut ev = evidence(3.0, &notes);
        for &(midi, to) in quiet {
            let c = Evidence::col(midi as f64);
            for k in 0..ev.frames {
                ev.onset[k * NP + c] = ev.onset[k * NP + c].min(to);
                ev.rise[k * NP + c] = ev.rise[k * NP + c].min(to);
            }
        }
        let exp = notes.iter().enumerate().map(|(i, n)| Expected { chord: true, dur: 1.0, ..want(i as u32, 1.0, n.2) }).collect();
        (ev, exp)
    }

    fn heard(ev: &Evidence, exp: &[Expected], rule: OctaveRule) -> Vec<Heard> {
        verify_rules(ev, exp, Some(0.0), None, rule).verdicts.iter().map(|v| v.heard).collect()
    }

    fn rule(v: &str) -> OctaveRule {
        OctaveRule::parse(v)
    }

    #[test]
    fn the_octave_onset_rule_doubts_a_tone_with_no_start_over_a_started_octave_below() {
        let (ev, exp) = octave_chord(&[(55, 0.15)], &[]);
        let off = heard(&ev, &exp, OctaveRule::default());
        assert_eq!(off, [Heard::Yes; 4], "off: as without the rule");
        assert_eq!(verify_with(&ev, &exp, Some(0.0), None).verdicts.iter().map(|v| v.heard).collect::<Vec<_>>(), off, "verify_with: rule off");
        // G3 doubted; G2 has nothing below it, G4 started (its partners below
        // started too, but its own onset is plain), B3 has no octave below
        assert_eq!(heard(&ev, &exp, rule("own=0.25")), [Heard::Yes, Heard::Unsure, Heard::Yes, Heard::Yes]);
        assert_eq!(heard(&ev, &exp, rule("own=0.1"))[1], Heard::Yes, "a level its own start reaches");
        // the climbing note posterior does not count as its own start
        let (mut ev2, _) = octave_chord(&[(55, 0.15)], &[]);
        let c = Evidence::col(55.0);
        ev2.rise[(1.0 / ev2.dt).round() as usize * NP + c] = 0.9;
        assert_eq!(heard(&ev2, &exp, rule("own=0.25"))[1], Heard::Unsure);
    }

    #[test]
    fn the_partner_below_must_have_started_and_be_sounding() {
        // G2 with no start of its own either: G3 is not doubted (and neither is G2)
        let (ev, exp) = octave_chord(&[(55, 0.15), (43, 0.15)], &[]);
        assert_eq!(heard(&ev, &exp, rule("own=0.25"))[..2], [Heard::Yes, Heard::Yes]);
        assert_eq!(heard(&ev, &exp, rule("own=0.25,partner=0.1"))[1], Heard::Unsure, "a lower partner level");
        // G2 struck but gone at once (not sounding over the note): not a partner
        let (mut ev, exp) = octave_chord(&[(55, 0.15)], &[]);
        let g2 = Evidence::col(43.0);
        for k in ((1.03 / ev.dt) as usize)..ev.frames {
            ev.act[k * NP + g2] = 0.02;
        }
        assert_eq!(heard(&ev, &exp, rule("own=0.25"))[1], Heard::Yes);
        // and it is because G2 is no partner, not because the rule did not run
        let v = verify_rules(&ev, &exp, Some(0.0), None, rule("own=0.25,probe"));
        assert!(v.verdicts[1].octave.is_none_or(|o| o[1] < 0.0), "{:?}", v.verdicts[1].octave);
    }

    #[test]
    fn the_rule_reads_around_the_attack_not_the_written_time() {
        // a downstrum 30 ms late: G2 at +30 ms, G3 at +44, G4 +58, B3 +72 (written at 1.0)
        let notes = [(1.030, 2.0, 43, true), (1.044, 2.0, 55, true), (1.058, 2.0, 67, true), (1.072, 2.0, 59, true)];
        let ev = evidence(3.0, &notes);
        let exp: Vec<Expected> = notes.iter().enumerate().map(|(i, n)| Expected { chord: true, dur: 1.0, ..want(i as u32, 1.0, n.2) }).collect();
        assert_eq!(heard(&ev, &exp, rule("own=0.25")), [Heard::Yes; 4], "G3 started 14 ms after G2: its own start is in the window");
    }

    #[test]
    fn the_rule_works_with_a_lag_and_on_the_soft_path() {
        // the whole Take 30 ms late, lag known
        let notes = [(1.03, 2.0, 43, true), (1.03, 2.0, 55, true), (1.03, 2.0, 67, true), (1.03, 2.0, 59, true)];
        let mut ev = evidence(3.0, &notes);
        let c = Evidence::col(55.0);
        for k in 0..ev.frames {
            ev.onset[k * NP + c] = ev.onset[k * NP + c].min(0.15);
            ev.rise[k * NP + c] = ev.rise[k * NP + c].min(0.15);
        }
        let exp: Vec<Expected> = notes.iter().enumerate().map(|(i, n)| Expected { chord: true, dur: 1.0, ..want(i as u32, 1.0, n.2) }).collect();
        let v = |r| verify_rules(&ev, &exp, Some(0.03), None, r).verdicts.iter().map(|v| v.heard).collect::<Vec<_>>();
        assert_eq!(v(OctaveRule::default())[1], Heard::Yes);
        assert_eq!(v(rule("own=0.25"))[1], Heard::Unsure);
        // no attack at all (nothing picked): the soft path, the same call
        let soft = [(1.0, 2.0, 43, false), (1.0, 2.0, 55, false), (1.0, 2.0, 67, false), (1.0, 2.0, 59, false)];
        let mut ev = evidence(3.0, &soft);
        for k in 0..ev.frames {
            ev.onset[k * NP + c] = ev.onset[k * NP + c].min(0.15);
            ev.rise[k * NP + c] = ev.rise[k * NP + c].min(0.15);
        }
        let exp: Vec<Expected> = soft.iter().enumerate().map(|(i, n)| Expected { chord: true, dur: 1.0, ..want(i as u32, 1.0, n.2) }).collect();
        let off = verify_rules(&ev, &exp, Some(0.0), None, OctaveRule::default());
        let on = verify_rules(&ev, &exp, Some(0.0), None, rule("own=0.25"));
        assert_eq!((off.verdicts[1].heard, off.verdicts[1].how), (Heard::Yes, How::Soft), "{:?}", off.verdicts[1]);
        assert_eq!(on.verdicts[1].heard, Heard::Unsure);
        assert_eq!(on.verdicts[0].heard, Heard::Yes, "G2: nothing below it");
    }

    #[test]
    fn the_ratio_form_compares_with_the_partner() {
        let (ev, exp) = octave_chord(&[(55, 0.3)], &[]);
        assert_eq!(heard(&ev, &exp, rule("ratio=0.5"))[1], Heard::Unsure, "0.3 under 0.5 x 0.9");
        assert_eq!(heard(&ev, &exp, rule("ratio=0.3"))[1], Heard::Yes, "0.3 over 0.3 x 0.9");
        assert_eq!(heard(&ev, &exp, rule("own=0.2,ratio=0.3"))[1], Heard::Yes);
        assert_eq!(heard(&ev, &exp, rule("own=0.35,ratio=0.3"))[1], Heard::Unsure, "the larger of the two");
    }

    #[test]
    fn nineteen_adds_the_lower_strings_third_harmonic() {
        // D4 (62) is 19 above G2 (43)
        let (ev, exp) = octave_chord(&[(62, 0.15)], &[(1.0, 2.0, 62, true)]);
        assert_eq!(heard(&ev, &exp, rule("own=0.25"))[4], Heard::Yes);
        assert_eq!(heard(&ev, &exp, rule("own=0.25,nineteen"))[4], Heard::Unsure);
    }

    #[test]
    fn probe_records_and_changes_nothing() {
        let (ev, exp) = octave_chord(&[(55, 0.15)], &[]);
        let v = verify_rules(&ev, &exp, Some(0.0), None, rule("probe"));
        assert_eq!(v.verdicts.iter().map(|v| v.heard).collect::<Vec<_>>(), [Heard::Yes; 4]);
        let [own, oct, fifth] = v.verdicts[1].octave.unwrap();
        assert!((own - 0.15).abs() < 1e-6 && oct > 0.85 && fifth < 0.0, "{own} {oct} {fifth}");
        assert_eq!(v.verdicts[0].octave, None, "G2: nothing below");
        assert_eq!(verify_rules(&ev, &exp, Some(0.0), None, OctaveRule::default()).verdicts[1].octave, None, "off: not recorded");
    }

    #[test]
    fn the_octave_onset_rule_parses_its_settings() {
        assert_eq!(OctaveRule::parse(""), OctaveRule { partner: 0.5, ..Default::default() });
        assert!(!OctaveRule::parse("").on() && !OctaveRule::parse("own=0,ratio=x,partner=-1").on());
        let r = OctaveRule::parse(" own=0.25 , ratio=0.4,partner=0.3,nineteen,probe,junk=1 ");
        assert_eq!((r.own, r.ratio, r.partner, r.nineteen, r.probe), (Some(0.25), Some(0.4), 0.3, true, true));
        assert_eq!(OctaveRule::parse("partner=nan").partner, 0.5);
        assert_eq!(OctaveRule::parse("partner=0").partner, 0.0, "0: any sounding partner below");
        let (r, unused) = OctaveRule::parse_noting("onset:0.25");
        assert!(!r.on() && unused == ["onset:0.25"], "v1 syntax is reported, not silently off");
        assert_eq!(OctaveRule::parse_noting("own=0.3,junk=1,own2").1, ["junk=1", "own2"]);
        for (v, want) in [("0.25", Some(0.25)), ("", None), ("0", None), ("-1", None), ("x", None), ("nan", None), ("inf", None)] {
            assert_eq!(level(v), want, "{v}");
        }
    }

    #[test]
    fn the_lag_is_found_from_the_attacks() {
        let late = 0.045;
        let ev = evidence(
            4.0,
            &[(0.5 + late, 0.75 + late, 60, true), (0.75 + late, 1.0 + late, 62, true), (1.0 + late, 1.25 + late, 64, true), (1.5 + late, 1.75 + late, 65, true), (2.25 + late, 2.5 + late, 67, true)],
        );
        let exp = [want(0, 0.5, 60), want(1, 0.75, 62), want(2, 1.0, 64), want(3, 1.5, 65), want(4, 2.25, 67)];
        let v = verify(&ev, &exp, None);
        assert!((v.lag - late).abs() < 0.018, "lag {} against {late}", v.lag);
        assert!(v.verdicts.iter().all(|x| x.heard == Heard::Yes));
        // and the times come back on the grid's clock
        assert!((v.verdicts[3].t.unwrap() - 1.5).abs() < 0.018);
    }
}
