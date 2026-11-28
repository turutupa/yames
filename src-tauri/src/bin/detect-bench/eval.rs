//! Truth against what the production path said, note by note, turned into the
//! bench's metrics; the Markdown tables; and the baseline check.
//!
//! Every accuracy is reported as two numbers, never one: sounded notes
//! confirmed, and mistakes let through. One without the other hides the trade.

use std::collections::BTreeMap;

use serde::{Deserialize, Serialize};
use yames_lib::detect::verifier::{Heard, How};
use yames_lib::pitch::NoteState;
use yames_lib::score::verify::VerifierStatus;
use yames_lib::score::OnsetState;

use crate::cases::{kind_of, TakeMeta};
use crate::harness::{Cost, Outcome};

/// One written note of one Take: the truth and every system's answer.
#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct Row {
    pub take: String,
    pub category: String,
    pub style: String,
    pub chain: String,
    pub kind: &'static str,
    pub fault: Option<String>,
    pub present: bool,
    pub note_id: u32,
    pub t_written: f64,
    pub t_played: Option<f64>,
    /// The live detector and matcher: "hit" | "miss" | "softAbsent" | "notReached".
    pub onset: &'static str,
    /// Where the right-notes pass reads it from, seconds into the audio: the
    /// production look-up itself (`ScheduleRun::pitch_lookups_ms`), which has
    /// to be the attack.
    pub onset_t: Option<f64>,
    /// The cut of the pitch track nearest the true attack, seconds.
    pub cut_t: Option<f64>,
    /// The right-notes pass: "right" | "wrong" | "octave" | "unheard" | none.
    pub pitch: Option<&'static str>,
    /// What the late grade counts for this note: both passes merged.
    pub r#final: Option<&'static str>,
    pub verifier: Option<Heard>,
    pub verifier_t: Option<f64>,
    pub verifier_alt: Option<i32>,
    pub verifier_act: Option<f32>,
    /// How the verifier found the start: on a broadband attack (`pick`) or
    /// on the pitch's own rise (`soft`).
    pub verifier_how: Option<How>,
    /// Where the technique classifier's window is put for this note, seconds
    /// into the audio: the verifier's start with the Take's lag put back, as
    /// `score::verify::check_techniques` cuts it
    /// (`ScheduleRun::technique_window_times`).
    pub window_t: Option<f64>,
    /// The technique classifier (`YAMES_TECH_MODEL`): whether it ran on this
    /// Take, and its answer for this note (`VerifiedNote::played_picked`).
    pub tech_ran: bool,
    pub played_picked: Option<bool>,
    /// Bends and vibrato (`score::curves`, M5): the truth, and what the
    /// curve reading said.
    pub bend_written: f64,
    pub bend_played: f64,
    pub vibrato_played: f64,
    pub bend_hold_cents: Option<f64>,
    pub bend_verdict: Option<String>,
    pub released: Option<bool>,
    pub bend_end_cents: Option<f64>,
    pub curve_frames: Option<u32>,
    pub vibrato_verdict: Option<String>,
    pub vibrato_cents: Option<f64>,
}

/// One Take's summary.
#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct TakeRow {
    pub take: String,
    pub category: String,
    pub style: String,
    pub chain: String,
    pub bpm: f64,
    pub seconds: f64,
    pub verdict: Option<String>,
    pub pass: Option<String>,
    pub notes_status: Option<String>,
    pub due: u32,
    pub heard: u32,
    pub extra: u32,
    /// What the live detector emitted, and how many of those sit on no played
    /// note: more than 50 ms from every true attack, or a second onset on an
    /// attack another onset already has (`spurious`).
    pub onsets: u32,
    pub spurious: u32,
    pub evenness: Option<f32>,
    pub verifier_status: VerifierStatus,
    pub verifier_lag_ms: f64,
    /// The technique classifier (`YAMES_TECH_MODEL`) ran on this Take, and
    /// on how many of its notes it could not run (`TechniquePass`).
    pub technique_ran: bool,
    pub technique_failed: u32,
    pub cost: Cost,
}

pub fn rows(meta: &TakeMeta, out: &Outcome) -> (Vec<Row>, TakeRow) {
    let report = out.report.as_ref();
    // pass 0 only: the bench's schedules do not loop
    let result_of: BTreeMap<u32, usize> = report
        .map(|r| r.results.iter().enumerate().filter(|(_, x)| x.pass == 0).map(|(k, x)| (x.id, k)).collect())
        .unwrap_or_default();
    let verified: BTreeMap<u32, &yames_lib::score::verify::VerifiedNote> = out.verifier.notes.iter().filter(|n| n.pass == 0).map(|n| (n.note_id, n)).collect();
    let window_t: BTreeMap<u32, Option<f64>> = out.verifier.notes.iter().zip(&out.window_times).filter(|(n, _)| n.pass == 0).map(|(n, t)| (n.note_id, *t)).collect();
    let curves: BTreeMap<u32, &yames_lib::score::curves::CurveNote> = report
        .and_then(|r| r.grade.curves.as_ref().map(|c| (r, c)))
        .map(|(r, c)| c.notes.iter().filter(|n| r.results.get(n.result as usize).is_some_and(|x| x.pass == 0)).map(|n| (n.note_id, n)).collect())
        .unwrap_or_default();
    let mut rows = Vec::with_capacity(meta.truth.len());
    for n in &meta.truth {
        let k = result_of.get(&n.onset_id).copied();
        let r = k.and_then(|k| report.map(|rep| rep.results[k]));
        let onset = match r.map(|r| r.state) {
            Some(OnsetState::Hit) => "hit",
            Some(OnsetState::Miss) => "miss",
            Some(OnsetState::SoftAbsent) => "softAbsent",
            None => "notReached",
        };
        let onset_t = k.and_then(|k| out.pitch_lookups_ms.get(k).copied().flatten()).map(|ms| ms / 1000.0);
        let cut_t = n.t_played.filter(|_| onset_t.is_some()).and_then(|t| {
            out.pitch_cuts_ms.iter().map(|c| c / 1000.0).filter(|c| (c - t).abs() < 0.06).min_by(|a, b| (a - t).abs().total_cmp(&(b - t).abs()))
        });
        let name = |s: NoteState| match s {
            NoteState::Right => "right",
            NoteState::Wrong => "wrong",
            NoteState::Octave => "octave",
            NoteState::Unheard => "unheard",
            NoteState::NotAssessed => "notAssessed",
        };
        let pitch = k.and_then(|k| out.pitch_states.get(k).copied().flatten()).map(name);
        let final_state = k.and_then(|k| out.final_states.get(k).copied().flatten()).map(name);
        let v = verified.get(&n.note_id);
        let c = curves.get(&n.note_id);
        rows.push(Row {
            take: meta.name.clone(),
            category: meta.category.clone(),
            style: meta.style.clone(),
            chain: meta.chain.clone(),
            kind: kind_of(meta, n),
            fault: n.fault.clone(),
            present: n.t_played.is_some(),
            note_id: n.note_id,
            t_written: n.t_written,
            t_played: n.t_played,
            onset,
            onset_t,
            cut_t,
            pitch,
            r#final: final_state,
            verifier: v.map(|v| v.heard),
            verifier_t: v.and_then(|v| v.deviation_ms).map(|d| n.t_written + d / 1000.0),
            verifier_alt: v.and_then(|v| v.heard_midi),
            verifier_act: v.map(|v| v.strength),
            verifier_how: v.map(|v| v.how),
            window_t: window_t.get(&n.note_id).copied().flatten(),
            tech_ran: out.verifier.technique.is_some(),
            played_picked: v.and_then(|v| v.played_picked),
            bend_written: n.bend_written,
            bend_played: n.bend,
            vibrato_played: n.vibrato_cents,
            bend_hold_cents: c.and_then(|c| c.hold_cents),
            bend_verdict: c.and_then(|c| c.bend).map(|b| json_name(&b)),
            released: c.and_then(|c| c.released),
            bend_end_cents: c.and_then(|c| c.end_cents),
            curve_frames: c.map(|c| c.frames),
            vibrato_verdict: c.and_then(|c| c.vibrato).map(|b| json_name(&b)),
            vibrato_cents: c.and_then(|c| c.vibrato_cents),
        });
    }
    let grade = report.map(|r| &r.grade);
    let (onsets, spurious) = spurious_onsets(meta, out);
    let take = TakeRow {
        take: meta.name.clone(),
        category: meta.category.clone(),
        style: meta.style.clone(),
        chain: meta.chain.clone(),
        bpm: meta.bpm,
        seconds: out.seconds,
        verdict: grade.map(|g| json_name(&g.verdict)),
        pass: grade.and_then(|g| g.pass.as_ref()).map(|p| json_name(&p.verdict)),
        notes_status: grade.and_then(|g| g.pass.as_ref()).and_then(|p| p.notes.as_ref()).map(|n| json_name(&n.status)),
        due: grade.map(|g| g.due).unwrap_or(0),
        heard: grade.map(|g| g.heard).unwrap_or(0),
        extra: grade.map(|g| g.extra).unwrap_or(0),
        onsets,
        spurious,
        evenness: grade.and_then(|g| g.evenness),
        verifier_status: out.verifier.status,
        verifier_lag_ms: out.verifier.lag_ms,
        technique_ran: out.verifier.technique.is_some(),
        technique_failed: out.verifier.technique.map(|t| t.failed).unwrap_or(0),
        cost: out.cost,
    };
    (rows, take)
}

/// The detector's raw output against the truth, before the matcher has a say:
/// every onset is put back on its attack (the detector's own delay off) and
/// given to the nearest true attack within 50 ms that no onset has yet. What
/// is left over is spurious: noise, a reverb tail, a second firing on one note.
fn spurious_onsets(meta: &TakeMeta, out: &Outcome) -> (u32, u32) {
    const NEAR_S: f64 = 0.050;
    let mut attacks: Vec<f64> = meta.truth.iter().filter_map(|n| n.t_played).collect();
    attacks.sort_by(|a, b| a.total_cmp(b));
    attacks.dedup_by(|a, b| (*a - *b).abs() < 0.012);
    let mut taken = vec![false; attacks.len()];
    let mut spurious = 0u32;
    for o in &out.detected.onsets {
        let t = (o.time_ms - out.detected.delay_ms) / 1000.0;
        let best = attacks
            .iter()
            .enumerate()
            .filter(|(i, a)| !taken[*i] && (**a - t).abs() <= NEAR_S)
            .min_by(|a, b| (a.1 - t).abs().total_cmp(&(b.1 - t).abs()))
            .map(|(i, _)| i);
        match best {
            Some(i) => taken[i] = true,
            None => spurious += 1,
        }
    }
    (out.detected.onsets.len() as u32, spurious)
}

fn json_name<T: Serialize>(v: &T) -> String {
    serde_json::to_value(v).ok().and_then(|v| v.as_str().map(|s| s.to_string())).unwrap_or_default()
}

// ---------------------------------------------------------------- metrics

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub enum Better {
    Higher,
    Lower,
    /// Reported, not gated: a number that describes rather than judges.
    Info,
}

#[derive(Debug, Clone, Copy, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct Metric {
    /// A share 0..1, or milliseconds for `*_ms`.
    pub value: f64,
    /// Notes (or Takes) it was measured over.
    pub n: u32,
    pub better: Better,
}

#[derive(Default)]
struct Share {
    k: u32,
    n: u32,
}

#[derive(Default)]
struct Acc {
    shares: BTreeMap<String, (Share, Option<Better>)>,
    errors: BTreeMap<String, Vec<f64>>,
    biases: BTreeMap<String, Vec<f64>>,
    /// Absolute errors in cents, reported as their median.
    cents: BTreeMap<String, Vec<f64>>,
    /// Signed offsets in ms, reported as their median: information.
    offsets: BTreeMap<String, Vec<f64>>,
}

impl Acc {
    fn share(&mut self, key: String, hit: bool, better: Better) {
        let e = self.shares.entry(key).or_default();
        e.0.n += 1;
        e.0.k += hit as u32;
        e.1 = Some(better);
    }
    fn bias(&mut self, key: String, ms: f64) {
        self.biases.entry(key).or_default().push(ms);
    }
    fn error(&mut self, key: String, ms: f64) {
        self.errors.entry(key).or_default().push(ms);
    }
}

fn median(v: &mut [f64]) -> f64 {
    if v.is_empty() {
        return 0.0;
    }
    v.sort_by(|a, b| a.total_cmp(b));
    let m = v.len();
    if m % 2 == 1 {
        v[m / 2]
    } else {
        0.5 * (v[m / 2 - 1] + v[m / 2])
    }
}

/// Robust scatter: 1.4826 x MAD.
fn scatter(v: &mut [f64]) -> f64 {
    let m = median(v);
    let mut d: Vec<f64> = v.iter().map(|x| (x - m).abs()).collect();
    1.4826 * median(&mut d)
}

/// The notes [`metrics`] counts in `verifier_scatter_ms`, each with its
/// verifier start against the truth (ms, the Take's lag NOT removed), by
/// Take and note id. A baseline keeps them so the check can compare timing
/// over the notes BOTH models confirm ([`paired_scatter`]).
pub fn verifier_times(rows: &[Row]) -> BTreeMap<String, BTreeMap<u32, f64>> {
    let mut out: BTreeMap<String, BTreeMap<u32, f64>> = BTreeMap::new();
    let mut repeated = std::collections::BTreeSet::new();
    for r in rows.iter().filter(|r| r.style == "good" && r.fault.is_none() && !r.kind.starts_with("chord_tone") && verifier_timed(r)) {
        if let (Some(t), Some(truth)) = (r.verifier_t, r.t_played) {
            // a tenth of a millisecond: the file stays small, the spread does not move
            if out.entry(r.take.clone()).or_default().insert(r.note_id, ((t - truth) * 10_000.0).round() / 10.0).is_some() {
                repeated.insert(r.take.clone());
            }
        }
    }
    // a Take whose ids repeat (a recording that loops) cannot be paired by id
    for take in repeated {
        eprintln!("note: {take} repeats note ids; its verifier timing is compared unpaired only");
        out.remove(&take);
    }
    out
}

/// The slide suite (`--suite slides`, category `slides_wide`) times slid-to
/// notes differently from the rest of the bench (review of 384befc8):
/// - a Take's lag is taken from its picked notes only (a slide Take is half
///   slid-to notes, which the verifier dates on their own clock, and a median
///   over both groups falls between them);
/// - a slid-to note's verifier time counts only when the verifier found it on
///   the soft path (the target pitch rising, how = soft); the pick path dates
///   some of them at the glide's start instead, a second mode tens of ms away
///   that a robust spread cannot hold. The share it went that way is its own
///   cell (`verifier_pick_share`, info).
/// Nothing outside that category changes.
fn sets_lag(r: &Row) -> bool {
    !(r.category == "slides_wide" && r.kind == "slide_arrive")
}

fn verifier_timed(r: &Row) -> bool {
    !(r.category == "slides_wide" && r.kind == "slide_arrive" && r.verifier_how != Some(How::Soft))
}

/// A timing cell that never gates: the fast bench's old slid-to cell (one
/// Take, 4 notes a chain; relay call, leg 8: the slide suite gates instead),
/// and the slide suite's per-chain timing cells (8 slid-to notes a Take, a
/// frame on one moves them past a millisecond; only the pooled cells gate).
pub fn advisory_timing(key: &str) -> bool {
    let parts: Vec<&str> = key.split('|').collect();
    is_timing(key)
        && parts.len() == 4
        && ((parts[2] == "slide_to" && parts[3] == "verifier_scatter_ms") || (matches!(parts[2], "slide_arrive" | "slide_leave") && parts[1] != "all"))
}

/// Any cell that never gates (reported as advisory): [`advisory_timing`]'s,
/// and, from the sweep suite on (relay call, leg 8 round 3), the fast bench's
/// per-chain left-out sweep cells (`omitted|<chain>|sweep|*`: 5 notes a
/// chain from one Take; the pooled `omitted|all|sweep|*` still gates) and
/// the sweep suite's own per-chain cells (`*|<chain>|sweep_wide|*`; its
/// pooled cells gate).
/// `mode` is the run's (`about.mode`: fast, full, dead-strings, slides,
/// sweeps, recordings). In the sweep suite every per-chain cell is advisory
/// (the `all`-kind and `takes` cells of a chain are the same notes as its
/// `sweep_wide` ones), and so is "called not sounded" where the left-out
/// note's pitch is still ringing on its string from the note before
/// (`sweep_wide_rings`: there "couldn't tell" is the honest answer; whether it
/// was CREDITED still gates, `verifier_yes`), with the `all` pool that holds
/// those notes. In the fast bench only, the per-chain left-out sweep cells
/// are advisory (5 notes a chain from one Take).
pub fn advisory_key(key: &str, mode: &str) -> bool {
    let parts: Vec<&str> = key.split('|').collect();
    if advisory_timing(key) {
        return true;
    }
    if parts.len() != 4 {
        return false;
    }
    match mode {
        "fast" => parts[0] == "omitted" && parts[1] != "all" && parts[2] == "sweep",
        // the suite's slid-to notes are incidental and few (14 left out pooled):
        // their "called not sounded" is advisory too (hammer and pull, 63 each,
        // gate); every credit (`verifier_yes`) still gates
        "sweeps" => parts[1] != "all" || (parts[0] == "omitted" && parts[3] == "verifier_caught" && matches!(parts[2], "sweep_wide_rings" | "all" | "slide_to")),
        _ => false,
    }
}

/// `verifier_scatter_ms` for the baseline and for this run, each measured over
/// only the notes both confirm (MEASURE.md, "Paired timing"). Over each
/// model's own confirmed notes the spread punishes a model for confirming
/// more: one confirmed slide has no spread, four do. Each Take's lag is
/// removed per side over the shared notes (four or more, as in [`metrics`]).
pub fn paired_scatter(rows: &[Row], base: &BTreeMap<String, BTreeMap<u32, f64>>) -> (BTreeMap<String, Metric>, BTreeMap<String, Metric>) {
    let now = verifier_times(rows);
    let (mut b_err, mut n_err): (BTreeMap<String, Vec<f64>>, BTreeMap<String, Vec<f64>>) = Default::default();
    let mut by_take: BTreeMap<&str, Vec<&Row>> = BTreeMap::new();
    for r in rows {
        by_take.entry(&r.take).or_default().push(r);
    }
    for (take, rs) in by_take {
        let (Some(bt), Some(nt)) = (base.get(take), now.get(take)) else { continue };
        let shared: Vec<(&Row, f64, f64)> = rs.iter().filter_map(|r| Some((*r, *bt.get(&r.note_id)?, *nt.get(&r.note_id)?))).collect();
        if shared.len() < 4 {
            continue;
        }
        let lagging: Vec<&(&Row, f64, f64)> = shared.iter().filter(|s| sets_lag(s.0)).collect();
        if lagging.is_empty() {
            continue;
        }
        let b_lag = median(&mut lagging.iter().map(|s| s.1).collect::<Vec<_>>());
        let n_lag = median(&mut lagging.iter().map(|s| s.2).collect::<Vec<_>>());
        for (r, b, n) in shared {
            for chain in [r.chain.as_str(), "all"] {
                let key = format!("good|{chain}|{}|verifier_scatter_ms", r.kind);
                b_err.entry(key.clone()).or_default().push(b - b_lag);
                n_err.entry(key).or_default().push(n - n_lag);
            }
        }
    }
    let to_metrics = |m: BTreeMap<String, Vec<f64>>| -> BTreeMap<String, Metric> {
        m.into_iter().map(|(k, mut v)| (k, Metric { n: v.len() as u32, value: scatter(&mut v), better: Better::Lower })).collect()
    };
    (to_metrics(b_err), to_metrics(n_err))
}

/// Metric names are `group|chain|kind|metric`; `all` pools a dimension.
pub fn metrics(rows: &[Row], takes: &[TakeRow], has_verifier: bool) -> BTreeMap<String, Metric> {
    let mut acc = Acc::default();
    // timing errors with each Take's own constant lag removed
    let mut by_take: BTreeMap<&str, Vec<&Row>> = BTreeMap::new();
    for r in rows {
        by_take.entry(&r.take).or_default().push(r);
    }
    for (_, rs) in &by_take {
        for (name, get) in [("onset_scatter_ms", (|r: &Row| r.onset_t) as fn(&Row) -> Option<f64>), ("verifier_scatter_ms", |r: &Row| r.verifier_t)] {
            let errs: Vec<(&Row, f64)> = rs
                .iter()
                .filter(|r| r.style == "good" && r.fault.is_none() && !r.kind.starts_with("chord_tone"))
                .filter(|r| name != "verifier_scatter_ms" || verifier_timed(r))
                .filter_map(|r| Some((*r, (get(r)? - r.t_played?) * 1000.0)))
                .collect();
            let mut lagging: Vec<f64> = errs.iter().filter(|e| sets_lag(e.0)).map(|e| e.1).collect();
            if errs.len() < 4 || lagging.is_empty() {
                continue;
            }
            let lag = median(&mut lagging);
            for (r, e) in errs {
                for chain in [r.chain.as_str(), "all"] {
                    acc.error(format!("good|{chain}|{}|{name}", r.kind), e - lag);
                }
            }
        }
        // The right-notes pass must read each note from its ATTACK. The
        // bench's audio has no latency in it, so the look-up time and the
        // nearest cut should both sit on the true attack: a detector delay
        // left in (+25 ms) or taken out twice (-25 ms) shows here whatever the
        // pitch verdicts happen to do.
        for (name, get) in [("lookup_bias_ms", (|r: &Row| r.onset_t) as fn(&Row) -> Option<f64>), ("cut_bias_ms", |r: &Row| r.cut_t)] {
            for r in rs.iter().filter(|r| r.style == "good" && r.fault.is_none() && !r.kind.starts_with("chord_tone") && r.kind != "slide_to" && r.kind != "slide_arrive") {
                if let (Some(t), Some(truth)) = (get(r), r.t_played) {
                    acc.bias(format!("good|{}|all|{name}", r.chain), (t - truth) * 1000.0);
                    acc.bias(format!("good|all|all|{name}"), (t - truth) * 1000.0);
                }
            }
        }
    }
    // Bends and vibrato read as curves (M5). Only notes the matcher heard are
    // read, so `read` says how many got a reading at all.
    for r in rows.iter().filter(|r| r.present && !r.kind.starts_with("chord_tone")) {
        for chain in [r.chain.as_str(), "all"] {
            let good = r.style == "good" && r.fault.is_none();
            if r.bend_written > 0.0 {
                let kind = if r.kind == "bend_release" { "bend_release" } else { "bend" };
                let key = |m: &str| format!("bends|{chain}|{kind}|{m}");
                let read = r.bend_verdict.as_deref().is_some_and(|v| v != "unsure");
                acc.share(key("read"), read, Better::Info);
                if let (true, Some(hold)) = (read, r.bend_hold_cents) {
                    let err = hold - r.bend_played * 100.0;
                    if good {
                        acc.share(key("within_25c"), err.abs() <= 25.0, Better::Higher);
                        acc.share(key("false_flat"), r.bend_verdict.as_deref() == Some("flat"), Better::Lower);
                        acc.cents.entry(key("abs_err_cents")).or_default().push(err.abs());
                        if kind == "bend_release" {
                            acc.share(key("released"), r.released == Some(true), Better::Info);
                            acc.share(key("release_called_held"), r.released == Some(false), Better::Lower);
                        }
                    }
                    if r.fault.as_deref() == Some("flat") {
                        acc.share(key("flat_caught"), r.bend_verdict.as_deref() == Some("flat"), Better::Higher);
                    }
                }
            }
            if let Some(v) = r.vibrato_verdict.as_deref() {
                let key = |m: &str| format!("bends|{chain}|vibrato|{m}");
                if good && r.vibrato_played > 0.0 {
                    acc.share(key("found"), v == "present", Better::Higher);
                    acc.share(key("called_absent"), v == "absent", Better::Lower);
                    if let Some(c) = r.vibrato_cents {
                        acc.cents.entry(key("depth_err_cents")).or_default().push((c - r.vibrato_played).abs());
                    }
                }
                if r.fault.as_deref() == Some("noVibrato") {
                    acc.share(key("missing_caught"), v == "absent", Better::Higher);
                    acc.share(key("false_present"), v == "present", Better::Lower);
                }
            }
        }
    }
    for r in rows {
        let v = r.verifier;
        for chain in [r.chain.as_str(), "all"] {
            let mut put = |group: &str, kind: &str, metric: &str, hit: bool, better: Better| {
                acc.share(format!("{group}|{chain}|{kind}|{metric}"), hit, better);
            };
            match (r.style.as_str(), r.fault.as_deref()) {
                ("good", None) if r.present => {
                    put("good", r.kind, "onset_heard", r.onset == "hit", Better::Higher);
                    if !r.kind.starts_with("chord_tone") {
                        put("good", r.kind, "pitch_right", r.pitch == Some("right"), Better::Info);
                        put("good", r.kind, "pitch_wrong", matches!(r.pitch, Some("wrong") | Some("octave")), Better::Lower);
                    }
                    if has_verifier && !r.kind.starts_with("chord_tone") {
                        put("good", r.kind, "final_right", r.r#final == Some("right"), Better::Higher);
                        put("good", r.kind, "final_wrong", matches!(r.r#final, Some("wrong") | Some("octave")), Better::Lower);
                    }
                    if has_verifier {
                        put("good", r.kind, "verifier_yes", v == Some(Heard::Yes), Better::Higher);
                        put("good", r.kind, "verifier_unsure", v == Some(Heard::Unsure), Better::Info);
                        put("good", r.kind, "verifier_no", matches!(v, Some(Heard::No) | Some(Heard::Wrong)), Better::Lower);
                    }
                }
                (_, Some("weak")) => {
                    put("weak", r.kind, "onset_heard", r.onset == "hit", Better::Info);
                    if has_verifier {
                        put("weak", r.kind, "verifier_yes", v == Some(Heard::Yes), Better::Info);
                    }
                }
                (_, Some("omitted")) => {
                    for kind in [r.kind, "all"] {
                        put("omitted", kind, "onset_heard", r.onset == "hit", Better::Lower);
                        if has_verifier {
                            put("omitted", kind, "verifier_yes", v == Some(Heard::Yes), Better::Lower);
                            put("omitted", kind, "verifier_unsure", v == Some(Heard::Unsure), Better::Info);
                            put("omitted", kind, "verifier_caught", matches!(v, Some(Heard::No) | Some(Heard::Wrong)), Better::Higher);
                        }
                    }
                }
                (_, Some("silent")) => {
                    put("silent", "all", "onset_heard", r.onset == "hit", Better::Lower);
                }
                (_, Some("wrong")) => {
                    for kind in [r.kind, "all"] {
                        if !r.kind.starts_with("chord_tone") {
                            put("wrong", kind, "pitch_right", r.pitch == Some("right"), Better::Lower);
                            put("wrong", kind, "pitch_caught", matches!(r.pitch, Some("wrong") | Some("octave")), Better::Info);
                        }
                        if has_verifier && !r.kind.starts_with("chord_tone") {
                            put("wrong", kind, "final_right", r.r#final == Some("right"), Better::Lower);
                            put("wrong", kind, "final_caught", matches!(r.r#final, Some("wrong") | Some("octave")), Better::Higher);
                        }
                        if has_verifier {
                            put("wrong", kind, "verifier_yes", v == Some(Heard::Yes), Better::Lower);
                            put("wrong", kind, "verifier_unsure", v == Some(Heard::Unsure), Better::Info);
                            put("wrong", kind, "verifier_caught", matches!(v, Some(Heard::No) | Some(Heard::Wrong)), Better::Higher);
                        }
                    }
                }
                (_, Some("pickedLegato")) => {}
                (_, Some("dead")) if has_verifier => {
                    put("dead", r.kind, "verifier_yes", v == Some(Heard::Yes), Better::Lower);
                    put("dead", r.kind, "verifier_caught", v == Some(Heard::No), Better::Info);
                }
                _ => {}
            }
        }
    }
    // The slide suite: how often the verifier found a slid-to note on its pick
    // path (dated at the glide's start, left out of the timing cells)
    for r in rows.iter().filter(|r| r.category == "slides_wide" && r.kind == "slide_arrive" && r.style == "good" && r.verifier == Some(Heard::Yes)) {
        for chain in [r.chain.as_str(), "all"] {
            // pooled it gates (lower): a model that moved slid-to notes onto the
            // pick path would otherwise drop them out of the timing cells unseen
            let better = if chain == "all" { Better::Lower } else { Better::Info };
            acc.share(format!("good|{chain}|slide_arrive|verifier_pick_share"), r.verifier_how == Some(How::Pick), better);
        }
    }
    // The dead-string suite's two kinds pooled (`--suite dead-strings`)
    for r in rows.iter().filter(|r| r.kind.starts_with("chord_tone_")) {
        let v = r.verifier;
        for chain in [r.chain.as_str(), "all"] {
            let mut put = |group: &str, metric: &str, hit: bool, better: Better| {
                acc.share(format!("{group}|{chain}|chord_tone_any|{metric}"), hit, better);
            };
            match (r.style.as_str(), r.fault.as_deref()) {
                ("good", None) if r.present => {
                    put("good", "onset_heard", r.onset == "hit", Better::Higher);
                    if has_verifier {
                        put("good", "verifier_yes", v == Some(Heard::Yes), Better::Higher);
                        put("good", "verifier_unsure", v == Some(Heard::Unsure), Better::Info);
                        put("good", "verifier_no", matches!(v, Some(Heard::No) | Some(Heard::Wrong)), Better::Lower);
                    }
                }
                (_, Some("dead")) if has_verifier => {
                    put("dead", "verifier_yes", v == Some(Heard::Yes), Better::Lower);
                    put("dead", "verifier_caught", v == Some(Heard::No), Better::Info);
                }
                _ => {}
            }
        }
    }
    // The technique classifier, only where it ran: written legato that
    // sounded, as played (`good`) and played picked (`pickedLegato`).
    for r in rows.iter().filter(|r| r.tech_ran && r.verifier == Some(Heard::Yes) && matches!(r.kind, "hammer" | "pull" | "slide_to" | "slide_arrive")) {
        let played = match (r.style.as_str(), r.fault.as_deref()) {
            ("good", None) => "good",
            (_, Some("pickedLegato")) => "picked_legato",
            _ => continue,
        };
        for chain in [r.chain.as_str(), "all"] {
            for kind in [r.kind, "all"] {
                let key = |m: &str| format!("tech|{chain}|{kind}|{m}");
                if played == "good" {
                    acc.share(key("called_picked"), r.played_picked == Some(true), Better::Lower);
                    acc.share(key("legato_answered"), r.played_picked.is_some(), Better::Info);
                } else {
                    acc.share(key("picked_caught"), r.played_picked == Some(true), Better::Higher);
                    acc.share(key("called_legato"), r.played_picked == Some(false), Better::Lower);
                }
            }
        }
    }
    // Where the classifier's window lands against the true attack, on the
    // Takes it ran on (so a run without it has no `tech|` cells at all; the
    // window is the verifier's start, lag put back): the trainer jitters onsets by +-12 ms only (`tools/ml/train/t1.py`),
    // so a median outside that is a window the model never saw. Split by how
    // the verifier found the start, which is the very thing being classified:
    // a note played picked is found on its attack, a legato one on its pitch.
    for r in rows.iter().filter(|r| r.tech_ran && r.verifier == Some(Heard::Yes) && matches!(r.kind, "hammer" | "pull" | "slide_to" | "slide_arrive")) {
        let played = match (r.style.as_str(), r.fault.as_deref()) {
            ("good", None) => "good",
            (_, Some("pickedLegato")) => "picked_legato",
            _ => continue,
        };
        let (Some(w), Some(truth)) = (r.window_t, r.t_played) else { continue };
        let how = match r.verifier_how {
            Some(How::Pick) => "pick",
            Some(How::Soft) => "soft",
            _ => "other",
        };
        for chain in [r.chain.as_str(), "all"] {
            for kind in [r.kind, "all"] {
                for h in [how, "all"] {
                    acc.offsets.entry(format!("tech|{chain}|{kind}|window_offset_{played}_{h}_ms")).or_default().push((w - truth) * 1000.0);
                }
            }
        }
    }
    for t in takes {
        if t.pass.is_none() {
            continue;
        }
        let group = if t.style == "good" { "good" } else if t.style == "omit" || t.style == "wrong" { "faulty" } else { continue };
        for chain in [t.chain.as_str(), "all"] {
            let passed = t.pass.as_deref() == Some("passed");
            if group == "good" {
                acc.share(format!("takes|{chain}|all|good_passed"), passed, Better::Higher);
                acc.share(format!("takes|{chain}|all|good_not_caught"), t.pass.as_deref() == Some("didntCatchEnough"), Better::Info);
            } else {
                acc.share(format!("takes|{chain}|all|faulty_passed"), passed, Better::Info);
            }
        }
    }
    let mut out = BTreeMap::new();
    // Spurious onsets a minute, every Take whose truth is known (all of them).
    // The Takes nobody plays on are counted apart: the room's own.
    let mut spur: BTreeMap<(&str, &str), (f64, f64, u32)> = BTreeMap::new();
    for t in takes {
        let metric = match t.style.as_str() {
            // the technique classifier's own Takes: not in the onset counts
            "picked_legato" => continue,
            "silent" => "silent_spurious_per_min",
            "noises" => "noises_spurious_per_min",
            _ => "spurious_per_min",
        };
        for chain in [t.chain.as_str(), "all"] {
            let e = spur.entry((chain, metric)).or_default();
            e.0 += t.spurious as f64;
            e.1 += t.seconds / 60.0;
            e.2 += 1;
        }
    }
    for ((chain, metric), (k, minutes, n)) in spur {
        if minutes > 0.0 {
            out.insert(format!("takes|{chain}|all|{metric}"), Metric { value: k / minutes, n, better: Better::Lower });
        }
    }
    for (key, (s, better)) in acc.shares {
        out.insert(key, Metric { value: if s.n == 0 { 0.0 } else { s.k as f64 / s.n as f64 }, n: s.n, better: better.unwrap_or(Better::Info) });
    }
    for (key, mut v) in acc.errors {
        let n = v.len() as u32;
        out.insert(key, Metric { value: scatter(&mut v), n, better: Better::Lower });
    }
    for (key, mut v) in acc.cents {
        let n = v.len() as u32;
        let better = if key.contains("depth_err") { Better::Info } else { Better::Lower };
        out.insert(key, Metric { value: median(&mut v), n, better });
    }
    for (key, mut v) in acc.offsets {
        let n = v.len() as u32;
        out.insert(key, Metric { value: median(&mut v), n, better: Better::Info });
    }
    for (key, mut v) in acc.biases {
        let n = v.len() as u32;
        // gated on its size: early is as wrong as late
        out.insert(key, Metric { value: median(&mut v).abs(), n, better: Better::Lower });
    }
    out
}

// ------------------------------------------------------------------ check

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct Baseline {
    /// What produced it, for a reader: mode, chains, runtime.
    pub about: serde_json::Value,
    pub metrics: BTreeMap<String, Metric>,
    /// [`verifier_times`] of the run that made it; empty in an older
    /// baseline, whose timing cells are then compared unpaired.
    #[serde(default)]
    pub verifier_times: BTreeMap<String, BTreeMap<u32, f64>>,
}

/// How far a metric may move the wrong way before the check fails. Shares:
/// two points, or two notes of a small sample, whichever is more. Scatter:
/// a millisecond.
pub fn tolerance(key: &str, n: u32) -> f64 {
    if key.ends_with("_ms") {
        1.0
    } else if key.ends_with("_per_min") {
        0.5
    } else if key.ends_with("_cents") {
        3.0
    } else {
        (2.0 / n.max(1) as f64).max(0.02)
    }
}

/// A timing cell (`*_ms`: onset and verifier scatter, slide timing, cut and
/// lookup bias) is gated only when it is measured over at least this many
/// notes, paired where the check pairs it (owner's decision, 2026-11-20).
/// Below it the spread of a handful of notes is one frame either way:
/// reported as advisory, never worse or better. The same for every model.
/// Only the baseline's own count can make a cell advisory: when the baseline
/// measured it over this many notes or more and this run (or the notes both
/// confirm) fell below, it stays gated and its line says the count fell, so
/// a model cannot hide a timing blow-up by losing notes (review of 1f0221e6).
pub const TIMING_MIN_N: u32 = 10;

/// Whether `key` is a timing cell, gated by [`TIMING_MIN_N`].
pub fn is_timing(key: &str) -> bool {
    key.ends_with("_ms")
}

/// The bench synth version a run or baseline rendered (`about.benchSynth`; 1
/// when absent: every baseline before card #140).
pub fn bench_synth_of(about: &serde_json::Value) -> u64 {
    about.get("benchSynth").and_then(|v| v.as_u64()).unwrap_or(1)
}

/// The technique classifier a run or baseline measured, as `about` records
/// it: `off`, or the file's name, size and hash. A baseline from before it
/// was recorded is `off`.
pub fn technique_model(about: &serde_json::Value) -> &str {
    about.get("techniqueModel").and_then(|v| v.as_str()).unwrap_or("off")
}

/// What `about.techniqueModel` says for `path`: its name, and the size and
/// FNV-1a of the bytes `technique::load` read (`loaded`, so a file replaced
/// while the run went on is described as what was measured); the file as it
/// is now when the run never loaded it.
pub fn describe_technique_model(path: Option<&str>, loaded: Option<(usize, u64)>) -> String {
    let Some(path) = path else { return "off".into() };
    let name = std::path::Path::new(path).file_name().map(|n| n.to_string_lossy().into_owned()).unwrap_or_else(|| path.into());
    if let Some((len, h)) = loaded {
        return format!("{name} {len} bytes fnv1a {h:016x}");
    }
    match std::fs::read(path) {
        Ok(bytes) => format!("{name} {} bytes fnv1a {:016x} (not loaded by this run)", bytes.len(), yames_lib::detect::technique::fnv1a(&bytes)),
        Err(e) => format!("{name} (unreadable: {e})"),
    }
}

/// `about.techniqueRanTakes` / `techniqueFailedNotes` (0 when absent: a
/// baseline from before they were recorded).
fn about_count(about: &serde_json::Value, key: &str) -> u64 {
    about.get(key).and_then(|v| v.as_u64()).unwrap_or(0)
}

pub struct CheckOutcome {
    pub regressions: Vec<String>,
    pub improvements: Vec<String>,
    pub missing: Vec<String>,
    /// Paired timing cells the two runs share no notes in: not compared.
    pub unpaired: Vec<String>,
    /// Timing cells whose baseline has fewer than [`TIMING_MIN_N`] notes: how
    /// many there were, and the lines of those that moved past their tolerance
    /// (not counted).
    pub advisory_cells: usize,
    pub advisory: Vec<String>,
    /// Timing cells the baseline measured over [`TIMING_MIN_N`] notes or more
    /// and this run (paired: the notes both confirm) below: still gated.
    pub count_fell: usize,
    /// `tech|` cells not compared: this run has no technique classifier, or
    /// (with `allow_other_tech_model`) not the one the baseline was made with
    /// (`about.techniqueModel`). Not counted as compared.
    pub tech_skipped: Vec<String>,
    /// Why the technique classifier's run does not stand: a different model
    /// from the baseline's (unless allowed), fewer Takes than the baseline's,
    /// or notes it could not run on. Each one fails the check.
    pub tech_failures: Vec<String>,
}

/// `paired` is [`paired_scatter`]'s (baseline, now): a timing cell measured
/// in both runs is compared there, over the notes both confirm, and passes
/// when they share none (confirming is gated by its own cells).
///
/// `now_about` is this run's `about`. The `tech|` cells are compared only
/// when its [`technique_model`] is on and is the baseline's: a baseline made
/// with `YAMES_TECH_MODEL` set does not fail an ordinary check, and one
/// model's cells are not another's. A run on a different model from an on
/// baseline fails unless `allow_other_tech_model` (then its cells are
/// skipped). A run with the model on fails when it ran on fewer Takes than an
/// on baseline, or could not run on any note: a model that died partway
/// would otherwise be graded on the Takes it survived.
pub fn check(now: &BTreeMap<String, Metric>, now_about: &serde_json::Value, base: &Baseline, paired: Option<&(BTreeMap<String, Metric>, BTreeMap<String, Metric>)>, allow_other_tech_model: bool) -> CheckOutcome {
    let mut out = CheckOutcome { regressions: vec![], improvements: vec![], missing: vec![], unpaired: vec![], tech_skipped: vec![], tech_failures: vec![], advisory_cells: 0, advisory: vec![], count_fell: 0 };
    let (now_tech, base_tech) = (technique_model(now_about), technique_model(&base.about));
    let compare_tech = now_tech != "off" && now_tech == base_tech;
    if now_tech != "off" {
        if base_tech != "off" && now_tech != base_tech && !allow_other_tech_model {
            out.tech_failures.push(format!("the technique model is `{now_tech}`, the baseline's `{base_tech}` (--allow-other-tech-model to skip its tech| cells, or --update-baseline)"));
        }
        let (ran, base_ran) = (about_count(now_about, "techniqueRanTakes"), about_count(&base.about, "techniqueRanTakes"));
        if base_tech != "off" && ran < base_ran {
            out.tech_failures.push(format!("the technique model ran on {ran} Takes, the baseline's on {base_ran}"));
        }
        let failed = about_count(now_about, "techniqueFailedNotes");
        if failed > 0 {
            out.tech_failures.push(format!("the technique model could not run on {failed} notes"));
        }
    }
    let mode = now_about.get("mode").and_then(|m| m.as_str()).unwrap_or("");
    for (key, b) in &base.metrics {
        if b.better == Better::Info {
            continue;
        }
        if key.starts_with("tech|") && !compare_tech {
            out.tech_skipped.push(key.clone());
            continue;
        }
        let Some(m) = now.get(key) else {
            out.missing.push(key.clone());
            continue;
        };
        let base_n = b.n;
        let (b, m, over) = match paired {
            Some((pb, pn)) if key.ends_with("|verifier_scatter_ms") => match (pb.get(key), pn.get(key)) {
                (Some(pb), Some(pn)) => (pb, pn, ", over the notes both confirm"),
                _ => {
                    out.unpaired.push(key.clone());
                    continue;
                }
            },
            _ => (b, m, ""),
        };
        let n = b.n.min(m.n);
        let tol = tolerance(key, n);
        let worse = match b.better {
            Better::Higher => b.value - m.value,
            Better::Lower => m.value - b.value,
            Better::Info => 0.0,
        };
        // the count the verdict rests on: the smaller side, both shown when they differ
        let count = if over.is_empty() && b.n != m.n { format!("{}->{}", b.n, m.n) } else { m.n.to_string() };
        let fell = if is_timing(key) && !advisory_key(key, mode) && base_n >= TIMING_MIN_N && n < TIMING_MIN_N {
            out.count_fell += 1;
            if over.is_empty() { format!(", count fell below {TIMING_MIN_N}, gated") } else { format!(", baseline {base_n}, count fell below {TIMING_MIN_N}, gated") }
        } else {
            String::new()
        };
        let line = format!("{key}: {} -> {} (n={count}{over}{fell}, tolerance {})", fmt_value(key, b.value), fmt_value(key, m.value), fmt_value(key, tol));
        // the compared count is never above the baseline's own (paired: a subset of its notes)
        if (is_timing(key) && base_n < TIMING_MIN_N) || advisory_key(key, mode) {
            out.advisory_cells += 1;
            if worse.abs() > tol + 1e-9 {
                out.advisory.push(line);
            }
        } else if worse > tol + 1e-9 {
            out.regressions.push(line);
        } else if worse < -tol - 1e-9 {
            out.improvements.push(line);
        }
    }
    out
}

pub fn fmt_value(key: &str, v: f64) -> String {
    if key.ends_with("_ms") {
        format!("{v:.1} ms")
    } else if key.ends_with("_per_min") {
        format!("{v:.2}/min")
    } else if key.ends_with("_cents") {
        format!("{v:.1} cents")
    } else {
        format!("{:.1}%", v * 100.0)
    }
}

// --------------------------------------------------------------- markdown

const KIND_ORDER: [&str; 13] = [
    "picked", "picked_16ths_160_220", "palm_mute", "hammer", "pull", "tap", "slide_to", "bend", "bend_release", "vibrato", "harmonic", "sweep", "chord_tone",
];

fn cell(m: Option<&Metric>, key: &str) -> String {
    match m {
        Some(m) if key.ends_with("_ms") || key.ends_with("_cents") => format!("{:.1}", m.value),
        Some(m) if key.ends_with("_per_min") => format!("{:.2}", m.value),
        Some(m) => format!("{:.0}%", m.value * 100.0),
        None => "-".into(),
    }
}

fn table(out: &mut String, title: &str, note: &str, metrics: &BTreeMap<String, Metric>, group: &str, metric: &str, kinds: &[&str], chains: &[String]) {
    let mut any = false;
    let mut body = String::new();
    for kind in kinds {
        let all = metrics.get(&format!("{group}|all|{kind}|{metric}"));
        let Some(all) = all else { continue };
        any = true;
        body.push_str(&format!("| {kind} | {} | {} |", all.n, cell(Some(all), metric)));
        for c in chains {
            body.push_str(&format!(" {} |", cell(metrics.get(&format!("{group}|{c}|{kind}|{metric}")), metric)));
        }
        body.push('\n');
    }
    if !any {
        return;
    }
    out.push_str(&format!("### {title}\n\n{note}\n\n| kind | n | all |"));
    for c in chains {
        out.push_str(&format!(" {c} |"));
    }
    out.push_str("\n|---|---|---|");
    for _ in chains {
        out.push_str("---|");
    }
    out.push('\n');
    out.push_str(&body);
    out.push('\n');
}

pub fn markdown(about: &serde_json::Value, metrics: &BTreeMap<String, Metric>, takes: &[TakeRow], chains: &[String], has_verifier: bool) -> String {
    let mut s = String::new();
    s.push_str("# Detection bench\n\n");
    s.push_str(&format!("`{}`\n\n", about));
    s.push_str("Synthetic guitar (a string model, fixed seeds) through the production detector, scorer, right-notes pass and verifier. Every number is reproducible with `npm run detect:bench`; see `plans/detection/MEASURE.md`.\n\n");
    s.push_str("## Notes played as written\n\n");
    let k = &KIND_ORDER[..];
    table(&mut s, "Onset heard by the live detector and matcher", "Share of correctly played notes the timing grade counts as heard.", metrics, "good", "onset_heard", k, chains);
    if has_verifier {
        table(&mut s, "Confirmed by the verifier", "Share of correctly played notes the note model confirms.", metrics, "good", "verifier_yes", k, chains);
        table(&mut s, "Verifier: couldn't tell", "Correct notes the verifier gives no verdict on. Never a miss, never blocks a pass.", metrics, "good", "verifier_unsure", k, chains);
        table(&mut s, "Verifier: wrongly declined", "Correct notes the verifier calls not sounded or wrong. The number that must stay near zero.", metrics, "good", "verifier_no", k, chains);
    }
    if has_verifier {
        table(&mut s, "Right notes as graded: counted right", "What `noteIdentity` counts once the pitch pass and the verifier are merged (`score::verify::merge_states`). Only notes the matcher heard can be counted.", metrics, "good", "final_right", k, chains);
        table(&mut s, "Right notes as graded: counted wrong", "Correct notes the grade counts as wrong. The player is wronged by these.", metrics, "good", "final_wrong", k, chains);
    }
    table(&mut s, "Right-notes pass says right", "The pitch tracker's verdict on correct notes, when asked (whether a Take is graded on it depends on its pass bars).", metrics, "good", "pitch_right", k, chains);
    table(&mut s, "Right-notes pass says wrong", "Correct notes the pitch tracker calls wrong or an octave out.", metrics, "good", "pitch_wrong", k, chains);
    table(&mut s, "Timing scatter of the live detector, ms", "Robust spread of matched onset times against the true note times, each Take's constant lag removed.", metrics, "good", "onset_scatter_ms", k, chains);
    table(&mut s, "Where the right-notes pass reads a note, against its true attack, ms", "Size of the median error of the production look-up time. Near zero or the pass reads the wrong note at speed (the M0 bug was +25).", metrics, "good", "lookup_bias_ms", &["all"], chains);
    table(&mut s, "Where the right-notes pass cuts its track, against the true attack, ms", "The same for the cuts between notes.", metrics, "good", "cut_bias_ms", &["all"], chains);
    if has_verifier {
        table(&mut s, "Timing scatter of the verifier, ms", "The same for the verifier's own start times.", metrics, "good", "verifier_scatter_ms", k, chains);
    }
    s.push_str("## Bends and vibrato, read as curves (M5; reported, not graded)\n\n");
    let bk: &[&str] = &["bend", "bend_release"];
    table(&mut s, "Bends read at all", "Bent notes the matcher heard and the curve reading gave a verdict on (the rest: not heard, or couldn't tell).", metrics, "bends", "read", bk, chains);
    table(&mut s, "Bend held within 25 cents of what was played", "M5 acceptance: at least 90%.", metrics, "bends", "within_25c", bk, chains);
    table(&mut s, "Bend amount error, median, cents", "Held pitch against the bend played.", metrics, "bends", "abs_err_cents", bk, chains);
    table(&mut s, "A bend 50 cents flat called flat", "M5 acceptance: at least 80%.", metrics, "bends", "flat_caught", bk, chains);
    table(&mut s, "A good bend called flat", "M5 acceptance: under 5%.", metrics, "bends", "false_flat", bk, chains);
    table(&mut s, "A bend and release heard coming back down", "The rest: couldn't tell (the quiet tail was lost), or the next row.", metrics, "bends", "released", &["bend_release"], chains);
    table(&mut s, "A bend and release called held up", "It came down; the reading says it did not. Lower is better.", metrics, "bends", "release_called_held", &["bend_release"], chains);
    table(&mut s, "Written vibrato found", "Vibrato played at 35 cents, 5.5 Hz.", metrics, "bends", "found", &["vibrato"], chains);
    table(&mut s, "Written vibrato called absent when it was played", "Lower is better.", metrics, "bends", "called_absent", &["vibrato"], chains);
    table(&mut s, "Vibrato left out, called absent", "", metrics, "bends", "missing_caught", &["vibrato"], chains);
    table(&mut s, "Vibrato left out, called present", "Lower is better.", metrics, "bends", "false_present", &["vibrato"], chains);
    table(&mut s, "Vibrato depth error, median, cents", "Information: the synth's depth against the reading.", metrics, "bends", "depth_err_cents", &["vibrato"], chains);
    s.push_str("## Mistakes let through\n\n");
    let all_and = |extra: &[&'static str]| -> Vec<&'static str> { std::iter::once("all").chain(extra.iter().copied()).collect() };
    let kk = all_and(&KIND_ORDER);
    table(&mut s, "A left-out note counted as heard by the matcher", "Lower is better.", metrics, "omitted", "onset_heard", &kk, chains);
    if has_verifier {
        table(&mut s, "A left-out note confirmed by the verifier", "Lower is better.", metrics, "omitted", "verifier_yes", &kk, chains);
        table(&mut s, "A left-out note caught by the verifier", "Called not sounded. The rest are couldn't-tell.", metrics, "omitted", "verifier_caught", &kk, chains);
    }
    if has_verifier {
        table(&mut s, "A wrong pitch counted right by the grade", "Lower is better.", metrics, "wrong", "final_right", &kk, chains);
        table(&mut s, "A wrong pitch counted wrong by the grade", "The rest are not counted either way.", metrics, "wrong", "final_caught", &kk, chains);
    }
    table(&mut s, "A wrong pitch called right by the right-notes pass", "Lower is better.", metrics, "wrong", "pitch_right", &kk, chains);
    if has_verifier {
        table(&mut s, "A wrong pitch confirmed by the verifier", "Lower is better.", metrics, "wrong", "verifier_yes", &kk, chains);
        table(&mut s, "A wrong pitch caught by the verifier", "Called wrong or not sounded.", metrics, "wrong", "verifier_caught", &kk, chains);
        table(&mut s, "A dead string in a chord confirmed by the verifier", "Lower is better.", metrics, "dead", "verifier_yes", &["chord_tone"], chains);
        let sw: &[&str] = &["sweep_wide", "sweep_wide_rings"];
        table(&mut s, "Sweep suite: correct notes confirmed", "Higher is better.", metrics, "good", "verifier_yes", sw, chains);
        table(&mut s, "Sweep suite: a left-out note confirmed (credit for a note not played)", "Lower is better. Couldn't-tell is never credit.", metrics, "omitted", "verifier_yes", sw, chains);
        table(&mut s, "Sweep suite: a left-out note called not sounded", "Higher is better; the pooled row gates, per chain is advisory.", metrics, "omitted", "verifier_caught", sw, chains);
        let sl: &[&str] = &["slide_arrive", "slide_leave"];
        table(&mut s, "Slide suite: confirmed by the verifier", "Higher is better.", metrics, "good", "verifier_yes", sl, chains);
        table(&mut s, "Slide suite: verifier timing scatter, ms", "Slid-to notes on the soft path only, each Take's lag from its picked notes; only the pooled row gates.", metrics, "good", "verifier_scatter_ms", sl, chains);
        table(&mut s, "Slide suite: slid-to notes the verifier dated on its pick path", "Information: left out of the timing row above.", metrics, "good", "verifier_pick_share", &["slide_arrive"], chains);
        let ds: &[&str] = &["chord_tone_octave", "chord_tone_plain", "chord_tone_any"];
        table(&mut s, "Dead-string suite: a dead string confirmed by the verifier", "Lower is better. `octave`: another string of the shape sounds this pitch's octave.", metrics, "dead", "verifier_yes", ds, chains);
        table(&mut s, "Dead-string suite: a dead string called not sounded", "The rest are couldn't-tell.", metrics, "dead", "verifier_caught", ds, chains);
        table(&mut s, "Dead-string suite: the same shapes played clean, confirmed", "Higher is better.", metrics, "good", "verifier_yes", ds, chains);
        table(&mut s, "Dead-string suite: the same shapes played clean, wrongly declined", "Lower is better.", metrics, "good", "verifier_no", ds, chains);
        s.push_str("## Weak legato (a tenth of a pick's strength)\n\n");
        table(&mut s, "Confirmed by the verifier", "Information: a hammer-on this weak arguably should read as weak.", metrics, "weak", "verifier_yes", k, chains);
    }
    table(&mut s, "Weak legato heard by the live detector", "Information.", metrics, "weak", "onset_heard", k, chains);
    s.push_str("## Takes\n\n");
    table(&mut s, "Correctly played Takes that pass their Exercise's bars", "Higher is better. A correct Take that fails is the app wronging the player.", metrics, "takes", "good_passed", &["all"], chains);
    table(&mut s, "Spurious onsets from the live detector, per minute", "Onsets on no played note: over 50 ms from every true attack, or a second one on the same attack. Before the matcher, which drops most of them. Lower is better.", metrics, "takes", "spurious_per_min", &["all"], chains);
    table(&mut s, "Onsets from the live detector with nobody playing, per minute", "The room alone through each chain (style `silent`): noise, and the automatic gain pumping it. Lower is better.", metrics, "takes", "silent_spurious_per_min", &["all"], chains);
    table(&mut s, "Onsets on no written note in a Take with stray hand noises, per minute", "A correct Take with a brushed, damped string at -24 dB halfway between notes, in every third gap (style `noises`; 34 of them a minute at 100 BPM). Lower is better.", metrics, "takes", "noises_spurious_per_min", &["all"], chains);
    table(&mut s, "A note counted as heard with nobody playing", "Lower is better.", metrics, "silent", "onset_heard", &["all"], chains);
    table(&mut s, "Correctly played Takes answered with \"I didn't catch enough\"", "", metrics, "takes", "good_not_caught", &["all"], chains);
    table(&mut s, "Takes with scripted mistakes that pass", "Information: one note in five or six is wrong or missing in these.", metrics, "takes", "faulty_passed", &["all"], chains);

    let audio: f64 = takes.iter().map(|t| t.seconds).sum();
    if audio > 0.0 {
        let per = |f: fn(&Cost) -> f64| takes.iter().map(|t| f(&t.cost)).sum::<f64>() / audio;
        s.push_str("## Cost\n\nMilliseconds of work per second of audio, wall clock on the machine that ran this (not gated: it depends on the machine and its load).\n\n| stage | ms per s of audio | a 30 s Take |\n|---|---|---|\n");
        for (name, v) in [
            ("onset detector", per(|c| c.detect_ms)),
            ("scorer and right-notes pass", per(|c| c.score_ms)),
            ("note model", per(|c| c.model_ms)),
            ("verifier rule", per(|c| c.rule_ms)),
            ("technique classifier", per(|c| c.technique_ms)),
        ] {
            if name == "technique classifier" && v == 0.0 {
                continue;
            }
            s.push_str(&format!("| {name} | {v:.2} | {:.0} ms |\n", v * 30.0));
        }
        s.push_str(&format!("\n{} Takes, {:.1} minutes of audio.\n", takes.len(), audio / 60.0));
    }
    s
}

#[cfg(test)]
mod tests {
    use super::*;

    fn tm(value: f64, n: u32, better: Better) -> Metric {
        Metric { value, n, better }
    }

    fn tbase(metrics: &[(&str, Metric)]) -> Baseline {
        Baseline { about: serde_json::Value::Null, metrics: metrics.iter().map(|(k, v)| (k.to_string(), v.clone())).collect(), verifier_times: BTreeMap::new() }
    }

    #[test]
    fn the_fast_sweep_left_out_chain_cells_and_the_sweep_suites_chain_cells_are_advisory() {
        for k in ["omitted|phone_mic|sweep|verifier_caught", "omitted|di|sweep|verifier_yes"] {
            assert!(advisory_key(k, "fast"), "{k}");
            assert!(!advisory_key(k, "full"), "full bench: 5 Exercises, still gated: {k}");
        }
        for k in ["omitted|di|sweep_wide|verifier_caught", "good|phone_mic|sweep_wide|verifier_yes", "omitted|di|all|verifier_caught", "takes|di|all|good_passed", "omitted|all|sweep_wide_rings|verifier_caught", "omitted|all|all|verifier_caught"] {
            assert!(advisory_key(k, "sweeps"), "{k}");
        }
        assert!(advisory_key("omitted|all|slide_to|verifier_caught", "sweeps"));
        assert!(!advisory_key("omitted|all|hammer|verifier_caught", "sweeps") && !advisory_key("omitted|all|pull|verifier_caught", "sweeps"));
        for k in ["omitted|all|sweep_wide|verifier_caught", "omitted|all|sweep_wide|verifier_yes", "omitted|all|sweep_wide_rings|verifier_yes", "omitted|all|all|verifier_yes", "omitted|all|slide_to|verifier_yes", "good|all|sweep_wide|verifier_yes"] {
            assert!(!advisory_key(k, "sweeps"), "{k}");
        }
        for k in ["omitted|all|sweep|verifier_caught", "omitted|phone_mic|all|verifier_caught", "good|phone_mic|sweep|verifier_yes"] {
            assert!(!advisory_key(k, "fast"), "{k}");
        }
        let b = tbase(&[("omitted|phone_mic|sweep|verifier_caught", tm(1.0, 5, Better::Higher))]);
        let now: BTreeMap<_, _> = [("omitted|phone_mic|sweep|verifier_caught".to_string(), tm(0.4, 5, Better::Higher))].into();
        let o = check(&now, &serde_json::json!({ "mode": "fast", "techniqueModel": "off" }), &b, None, false);
        assert!(o.regressions.is_empty());
        assert_eq!((o.advisory_cells, o.advisory.len()), (1, 1));
    }

    #[test]
    fn the_old_slide_cell_and_the_suites_chain_cells_are_advisory() {
        for k in ["good|all|slide_to|verifier_scatter_ms", "good|phone_mic|slide_to|verifier_scatter_ms", "good|di|slide_arrive|verifier_scatter_ms", "good|di_gain|slide_leave|onset_scatter_ms"] {
            assert!(advisory_timing(k), "{k}");
        }
        for k in ["good|all|slide_arrive|verifier_scatter_ms", "good|all|slide_leave|verifier_scatter_ms", "good|all|slide_to|onset_scatter_ms", "good|di|picked|verifier_scatter_ms", "good|di|slide_arrive|verifier_yes"] {
            assert!(!advisory_timing(k), "{k}");
        }
        let b = tbase(&[("good|all|slide_to|verifier_scatter_ms", tm(5.2, 24, Better::Lower))]);
        let now: BTreeMap<_, _> = [("good|all|slide_to|verifier_scatter_ms".to_string(), tm(17.6, 24, Better::Lower))].into();
        let o = check(&now, &off(), &b, None, false);
        assert!(o.regressions.is_empty());
        assert_eq!((o.advisory_cells, o.advisory.len()), (1, 1));
    }

    #[test]
    fn a_small_timing_cell_is_advisory_either_way() {
        let b = tbase(&[("good|di|slide_to|verifier_scatter_ms", tm(1.0, 4, Better::Lower)), ("good|di|picked|onset_scatter_ms", tm(5.0, 9, Better::Lower))]);
        let now: BTreeMap<_, _> = [("good|di|slide_to|verifier_scatter_ms".to_string(), tm(7.4, 4, Better::Lower)), ("good|di|picked|onset_scatter_ms".to_string(), tm(1.0, 9, Better::Lower))].into();
        let o = check(&now, &off(), &b, None, false);
        assert!(o.regressions.is_empty() && o.improvements.is_empty(), "{:?} {:?}", o.regressions, o.improvements);
        assert_eq!(o.advisory_cells, 2);
        assert_eq!(o.advisory.len(), 2);
    }

    #[test]
    fn a_timing_cell_of_ten_notes_is_gated() {
        // cut_bias_ms is |median|: never negative
        let b = tbase(&[("good|di|picked|onset_scatter_ms", tm(1.0, 10, Better::Lower)), ("good|di|all|cut_bias_ms", tm(3.0, 12, Better::Lower))]);
        let now: BTreeMap<_, _> = [("good|di|picked|onset_scatter_ms".to_string(), tm(3.0, 10, Better::Lower)), ("good|di|all|cut_bias_ms".to_string(), tm(1.5, 12, Better::Lower))].into();
        let o = check(&now, &off(), &b, None, false);
        assert_eq!(o.regressions.len(), 1, "{:?}", o.regressions);
        assert_eq!(o.improvements.len(), 1, "{:?}", o.improvements);
        assert_eq!((o.advisory_cells, o.count_fell), (0, 0));
    }

    #[test]
    fn a_run_that_loses_notes_stays_gated() {
        // the baseline timed 20 notes, this run 6: still gated, and the line says so; a share of 4 notes is not timing
        let b = tbase(&[("good|di|picked|onset_scatter_ms", tm(1.0, 20, Better::Lower)), ("good|di|slide_to|verifier_yes", tm(1.0, 4, Better::Higher))]);
        let now: BTreeMap<_, _> = [("good|di|picked|onset_scatter_ms".to_string(), tm(9.0, 6, Better::Lower)), ("good|di|slide_to|verifier_yes".to_string(), tm(0.25, 4, Better::Higher))].into();
        let o = check(&now, &off(), &b, None, false);
        assert_eq!(o.regressions.len(), 2, "{:?}", o.regressions);
        let t = o.regressions.iter().find(|l| l.starts_with("good|di|picked|onset_scatter_ms")).unwrap();
        assert!(t.contains("n=20->6") && t.contains("count fell below 10"), "{t}");
        assert_eq!((o.advisory_cells, o.count_fell), (0, 1));
    }

    #[test]
    fn a_small_baseline_makes_it_advisory_and_the_line_shows_both_counts() {
        let b = tbase(&[("good|di|picked|onset_scatter_ms", tm(1.0, 6, Better::Lower))]);
        let now: BTreeMap<_, _> = [("good|di|picked|onset_scatter_ms".to_string(), tm(9.0, 25, Better::Lower))].into();
        let o = check(&now, &off(), &b, None, false);
        assert!(o.regressions.is_empty());
        assert_eq!((o.advisory_cells, o.count_fell), (1, 0));
        assert!(o.advisory[0].contains("n=6->25"), "{}", o.advisory[0]);
    }

    #[test]
    fn an_advisory_cell_inside_its_tolerance_is_counted_not_listed() {
        let b = tbase(&[("good|di|slide_to|onset_scatter_ms", tm(5.0, 4, Better::Lower))]);
        let now: BTreeMap<_, _> = [("good|di|slide_to|onset_scatter_ms".to_string(), tm(5.5, 4, Better::Lower))].into();
        let o = check(&now, &off(), &b, None, false);
        assert_eq!((o.advisory_cells, o.advisory.len()), (1, 0));
        assert!(o.regressions.is_empty() && o.improvements.is_empty());
    }

    #[test]
    fn small_cents_and_per_minute_cells_stay_gated() {
        let b = tbase(&[("bends|all|bend|abs_err_cents", tm(10.0, 3, Better::Lower)), ("takes|all|all|noises_spurious_per_min", tm(0.5, 2, Better::Lower))]);
        let now: BTreeMap<_, _> = [("bends|all|bend|abs_err_cents".to_string(), tm(20.0, 3, Better::Lower)), ("takes|all|all|noises_spurious_per_min".to_string(), tm(2.0, 2, Better::Lower))].into();
        let o = check(&now, &off(), &b, None, false);
        assert_eq!(o.regressions.len(), 2, "{:?}", o.regressions);
        assert_eq!(o.advisory_cells, 0);
    }

    #[test]
    fn missing_and_unpaired_small_timing_cells_are_unaffected() {
        let gone = "good|di|picked|onset_scatter_ms";
        let key = "good|di|slide_to|verifier_scatter_ms";
        let b = tbase(&[(gone, tm(1.0, 4, Better::Lower)), (key, tm(1.0, 4, Better::Lower))]);
        let now: BTreeMap<_, _> = [(key.to_string(), tm(1.0, 4, Better::Lower))].into();
        let none = (BTreeMap::new(), BTreeMap::new());
        let o = check(&now, &off(), &b, Some(&none), false);
        assert_eq!(o.missing, vec![gone.to_string()]);
        assert_eq!(o.unpaired, vec![key.to_string()]);
        assert_eq!(o.advisory_cells, 0);
    }

    #[test]
    fn a_paired_cell_counts_the_notes_both_confirm() {
        let key = "good|phone_mic|hammer|verifier_scatter_ms"; // not slide_to: that cell is advisory (advisory_timing)
        let pair = |n: u32| -> (BTreeMap<String, Metric>, BTreeMap<String, Metric>) { ([(key.to_string(), tm(1.0, n, Better::Lower))].into(), [(key.to_string(), tm(6.0, n, Better::Lower))].into()) };
        let now: BTreeMap<_, _> = [(key.to_string(), tm(2.0, 30, Better::Lower))].into();
        // the baseline confirmed 30: gated at any shared count; under 10 shared, the line says the count fell
        let b = tbase(&[(key, tm(2.0, 30, Better::Lower))]);
        for (shared, fell) in [(8, true), (9, true), (10, false), (12, false)] {
            let o = check(&now, &off(), &b, Some(&pair(shared)), false);
            assert_eq!(o.regressions.len(), 1, "shared {shared}");
            assert_eq!(o.count_fell, fell as usize, "shared {shared}");
            assert_eq!(o.regressions[0].contains("count fell"), fell, "{}", o.regressions[0]);
            assert!(o.regressions[0].contains(&format!("n={shared}, over the notes both confirm")), "{}", o.regressions[0]);
        }
        // the baseline confirmed 9 (so 9 or fewer shared): advisory; 10: gated
        let o = check(&now, &off(), &tbase(&[(key, tm(2.0, 9, Better::Lower))]), Some(&pair(9)), false);
        assert!(o.regressions.is_empty());
        assert_eq!((o.advisory_cells, o.advisory.len()), (1, 1));
        let o = check(&now, &off(), &tbase(&[(key, tm(2.0, 10, Better::Lower))]), Some(&pair(10)), false);
        assert_eq!((o.regressions.len(), o.advisory_cells, o.count_fell), (1, 0, 0));
    }

    fn metric(value: f64, better: Better) -> Metric {
        Metric { value, n: 50, better }
    }

    fn base(tech: Option<&str>, metrics: &[(&str, Metric)]) -> Baseline {
        let about = match tech {
            Some(t) => serde_json::json!({ "mode": "fast", "techniqueModel": t }),
            None => serde_json::json!({ "mode": "fast" }),
        };
        Baseline { about, metrics: metrics.iter().map(|(k, m)| (k.to_string(), *m)).collect(), verifier_times: BTreeMap::new() }
    }

    const ON: &str = "t1d.nnef.tar 3145728 bytes fnv1a 0123456789abcdef";

    /// A run's `about`: the model, the Takes it ran on, the notes it failed.
    fn run_about(tech: &str, ran: u64, failed: u64) -> serde_json::Value {
        serde_json::json!({ "mode": "fast", "techniqueModel": tech, "techniqueRanTakes": ran, "techniqueFailedNotes": failed })
    }

    fn off() -> serde_json::Value {
        run_about("off", 0, 0)
    }

    #[test]
    fn a_baseline_made_with_the_classifier_does_not_fail_a_check_without_it() {
        let shared = ("good|all|hammer|verifier_yes", metric(0.9, Better::Higher));
        let tech = ("tech|all|all|picked_caught", metric(0.26, Better::Higher));
        let now: BTreeMap<String, Metric> = [(shared.0.to_string(), shared.1)].into();
        for b in [base(Some(ON), &[shared, tech]), base(None, &[shared, tech])] {
            let out = check(&now, &off(), &b, None, false);
            assert!(out.missing.is_empty() && out.regressions.is_empty() && out.tech_failures.is_empty(), "missing {:?}", out.missing);
            assert_eq!(out.tech_skipped, vec![tech.0.to_string()]);
        }
        // a shared cell still fails
        let worse: BTreeMap<String, Metric> = [(shared.0.to_string(), metric(0.5, Better::Higher))].into();
        assert_eq!(check(&worse, &off(), &base(Some(ON), &[shared, tech]), None, false).regressions.len(), 1);
    }

    #[test]
    fn a_run_with_the_classifier_against_a_baseline_without_it_passes() {
        let shared = ("good|all|hammer|verifier_yes", metric(0.9, Better::Higher));
        let now: BTreeMap<String, Metric> = [(shared.0.to_string(), shared.1), ("tech|all|all|picked_caught".into(), metric(0.0, Better::Higher))].into();
        for b in [base(Some("off"), &[shared]), base(None, &[shared])] {
            let out = check(&now, &run_about(ON, 40, 0), &b, None, false);
            assert!(out.missing.is_empty() && out.regressions.is_empty() && out.tech_skipped.is_empty() && out.tech_failures.is_empty());
        }
    }

    #[test]
    fn tech_cells_are_compared_only_against_the_same_model() {
        let tech = ("tech|all|all|picked_caught", metric(0.26, Better::Higher));
        let now: BTreeMap<String, Metric> = [(tech.0.to_string(), metric(0.10, Better::Higher))].into();
        let same = check(&now, &run_about(ON, 0, 0), &base(Some(ON), &[tech]), None, false);
        assert_eq!(same.regressions.len(), 1, "the same model, worse: a regression");
        assert!(same.tech_failures.is_empty());
        // another model fails, unless allowed: then its cells are skipped
        let t1c = run_about("t1c.nnef.tar 1 bytes fnv1a 0", 0, 0);
        let other = check(&now, &t1c, &base(Some(ON), &[tech]), None, false);
        assert!(other.regressions.is_empty() && other.missing.is_empty());
        assert_eq!((other.tech_skipped.len(), other.tech_failures.len()), (1, 1), "{:?}", other.tech_failures);
        let allowed = check(&now, &t1c, &base(Some(ON), &[tech]), None, true);
        assert_eq!((allowed.tech_skipped.len(), allowed.tech_failures.len()), (1, 0));
        // and a model missing from the run is reported as skipped, not missing
        let gone = check(&BTreeMap::new(), &off(), &base(Some(ON), &[tech]), None, false);
        assert!(gone.missing.is_empty() && gone.tech_failures.is_empty());
    }

    #[test]
    fn a_model_that_ran_on_fewer_takes_or_failed_on_notes_fails_the_check() {
        let tech = ("tech|all|all|picked_caught", metric(0.26, Better::Higher));
        let now: BTreeMap<String, Metric> = [(tech.0.to_string(), tech.1)].into();
        let mut b = base(Some(ON), &[tech]);
        b.about["techniqueRanTakes"] = 357.into();
        assert!(check(&now, &run_about(ON, 357, 0), &b, None, false).tech_failures.is_empty());
        assert!(check(&now, &run_about(ON, 400, 0), &b, None, false).tech_failures.is_empty(), "more Takes is fine");
        let died = check(&now, &run_about(ON, 200, 0), &b, None, false);
        assert_eq!(died.tech_failures.len(), 1, "it died at Take 200: {:?}", died.tech_failures);
        assert!(died.regressions.is_empty(), "its cells alone would pass");
        assert_eq!(check(&now, &run_about(ON, 357, 3), &b, None, false).tech_failures.len(), 1, "3 notes failed");
        // failures fail even against a baseline without the model
        assert_eq!(check(&now, &run_about(ON, 357, 1), &base(None, &[]), None, false).tech_failures.len(), 1);
        // and a run without the model has none of these
        assert!(check(&BTreeMap::new(), &off(), &b, None, false).tech_failures.is_empty());
    }

    #[test]
    fn the_model_is_named_by_the_bytes_it_loaded() {
        assert_eq!(describe_technique_model(None, None), "off");
        let dir = std::env::temp_dir().join(format!("yames-tech-{}", std::process::id()));
        std::fs::create_dir_all(&dir).unwrap();
        let (a, b) = (dir.join("a.nnef.tar"), dir.join("b.nnef.tar"));
        std::fs::write(&a, b"one").unwrap();
        std::fs::write(&b, b"two").unwrap();
        let (da, db) = (describe_technique_model(a.to_str(), None), describe_technique_model(b.to_str(), None));
        assert!(da.starts_with("a.nnef.tar 3 bytes fnv1a ") && da.ends_with("(not loaded by this run)"), "{da}");
        assert_ne!(da, db.replace("b.nnef", "a.nnef"));
        // what was loaded wins over what the file holds now
        let h = yames_lib::detect::technique::fnv1a(b"one");
        std::fs::write(&a, b"replaced while the run went on").unwrap();
        assert_eq!(describe_technique_model(a.to_str(), Some((3, h))), format!("a.nnef.tar 3 bytes fnv1a {h:016x}"));
        std::fs::remove_dir_all(&dir).unwrap();
    }
}
