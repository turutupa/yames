//! The bench's Takes: real Exercises from the shipped Path packs
//! (`src/paths/packs/*.json`, which is the app's own tab DSL compiled), plus a
//! few written here for what the packs cannot write yet (harmonics, a bend
//! with its release, the speed drills). Each is looped to a Take's length and
//! played by `synth` with human scatter and scripted mistakes, and the truth
//! of how it was played is kept note by note.
//!
//! The JSON shapes (`TakeMeta`, `TruthNote`) are the research prototype's
//! `*.truth.json`, so a folder of recordings prepared by
//! `tools/detect-bench/*.py` (public datasets, the owner's corpus) loads
//! through the same types.

use std::collections::BTreeMap;
use std::path::Path;

use serde::{Deserialize, Serialize};
use yames_lib::score::pass::PassBar;
use yames_lib::score::{ExpectedOnset, ScoreSchedule};

use crate::synth::{self, Note, Rng};

/// Silence before beat 0: the count-in.
pub const LEAD_S: f64 = 2.0;

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct TruthNote {
    pub note_id: u32,
    pub onset_id: u32,
    pub beat: f64,
    pub t_written: f64,
    /// `None`: written and not played.
    pub t_played: Option<f64>,
    pub dur: f64,
    #[serde(default)]
    pub string: u8,
    pub midi_written: f64,
    pub midi_played: Option<f64>,
    #[serde(default)]
    pub tech: Vec<String>,
    #[serde(default)]
    pub legato: bool,
    #[serde(default = "one")]
    pub chord_size: u32,
    /// Semitones actually bent.
    #[serde(default)]
    pub bend: f64,
    #[serde(default)]
    pub bend_written: f64,
    #[serde(default)]
    pub release: bool,
    /// Vibrato actually played, cents either way.
    #[serde(default)]
    pub vibrato_cents: f64,
    /// "omitted" | "wrong" | "weak" | "dead" | "flat" | "noVibrato" | "silent"
    #[serde(default)]
    pub fault: Option<String>,
}

fn one() -> u32 {
    1
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct TakeMeta {
    pub name: String,
    pub category: String,
    pub style: String,
    pub chain: String,
    #[serde(default)]
    pub pack: String,
    #[serde(default)]
    pub exercise: String,
    #[serde(default)]
    pub title: String,
    pub bpm: f64,
    #[serde(default = "four")]
    pub beats_per_bar: f64,
    pub lead_s: f64,
    pub seconds: f64,
    #[serde(default)]
    pub flags: Vec<String>,
    pub truth: Vec<TruthNote>,
    pub schedule: ScoreSchedule,
    #[serde(default)]
    pub pass_bars: Vec<PassBar>,
    /// Where the audio is, for a sidecar that is not beside its recording
    /// (several descriptions of one file). Absolute, or relative to the sidecar.
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub audio: Option<String>,
}

fn four() -> f64 {
    4.0
}

/// A Take to run: its description, and its audio or where to find it.
pub struct Case {
    pub meta: TakeMeta,
    pub source: Source,
}

pub enum Source {
    /// Rendered when the case runs: the notes, the chain and the seed.
    Synth { notes: Vec<Note>, seed: u64 },
    File(std::path::PathBuf),
}

// ------------------------------------------------------------------ packs

#[derive(Debug, Clone, Deserialize)]
pub struct PackNote {
    pub string: u8,
    pub midi: f64,
    pub tick: i64,
    pub dur: i64,
    #[serde(default)]
    pub tech: Vec<String>,
    #[serde(default)]
    pub pick: Option<String>,
    #[serde(default)]
    pub bend: Option<f64>,
    #[serde(default)]
    pub accent: Option<bool>,
    /// Bench-only: the bend comes back down inside the note.
    #[serde(default)]
    pub release: bool,
}

#[derive(Debug, Clone, Deserialize)]
struct Meter {
    numerator: u32,
    denominator: u32,
}

#[derive(Debug, Clone, Deserialize)]
struct Rung {
    bpm: f64,
}

#[derive(Debug, Clone, Deserialize, Default)]
#[serde(rename_all = "camelCase")]
struct Tempo {
    #[serde(default)]
    rungs: Vec<Rung>,
    #[serde(default)]
    pass_at_bpm: Option<f64>,
}

#[derive(Debug, Clone, Deserialize, Default)]
struct Detection {
    #[serde(default)]
    flags: Vec<String>,
}

#[derive(Debug, Clone, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct Exercise {
    pub id: String,
    #[serde(default)]
    pub title: String,
    #[serde(default)]
    grading: Option<String>,
    meter: Meter,
    pub bars: u32,
    pub notes: Vec<PackNote>,
    #[serde(default)]
    tempo: Tempo,
    #[serde(default)]
    pub pass_bars: Vec<PassBar>,
    #[serde(default)]
    detection: Detection,
}

#[derive(Deserialize)]
struct Step {
    exercises: Vec<Exercise>,
}

#[derive(Deserialize)]
struct Pack {
    steps: Vec<Step>,
}

impl Exercise {
    fn techs(&self) -> std::collections::BTreeSet<&str> {
        self.notes.iter().flat_map(|n| n.tech.iter().map(|t| t.as_str())).collect()
    }
    fn flag(&self, f: &str) -> bool {
        self.detection.flags.iter().any(|x| x == f)
    }
    fn has_chords(&self) -> bool {
        let mut ticks: BTreeMap<i64, u32> = BTreeMap::new();
        for n in &self.notes {
            *ticks.entry(n.tick).or_default() += 1;
        }
        ticks.values().filter(|c| **c >= 3).count() >= 2
    }
    fn bar_ticks(&self) -> i64 {
        (self.meter.numerator as f64 * 960.0 * 4.0 / self.meter.denominator as f64).round() as i64
    }
    fn take_bars(&self) -> u32 {
        let asked = self.pass_bars.iter().map(|b| b.over_bars).max().unwrap_or(0);
        self.bars.max(1).max(asked.max(8) + 2)
    }
}

/// (category, pack, how many in the full bench, predicate, top tempo?)
type Pick = (&'static str, &'static str, usize, fn(&Exercise) -> bool, bool);

const SELECT: &[Pick] = &[
    ("picked", "alternate-picking", 3, |e| e.detection.flags.is_empty() && e.techs().is_empty(), false),
    ("picked_fast", "alternate-picking", 3, |e| e.flag("fastPicking") && e.techs().is_empty(), true),
    ("picked_fast", "shred", 2, |e| e.flag("fastPicking") && e.techs().is_empty(), true),
    ("legato", "legato", 5, |e| e.techs().contains("hammer") || e.techs().contains("pull"), false),
    ("legato_fast", "legato", 3, |e| (e.techs().contains("hammer") || e.techs().contains("pull")) && e.flag("fastPicking"), true),
    ("tapping", "tapping", 4, |e| e.techs().contains("tap"), false),
    ("slides", "blues-pentatonics", 3, |e| e.techs().contains("slide"), false),
    ("slides", "sweep-picking", 1, |e| e.techs().contains("slide"), false),
    ("bends", "blues-pentatonics", 4, |e| e.techs().contains("bend"), false),
    ("vibrato", "blues-pentatonics", 2, |e| e.techs().contains("vibrato") && !e.techs().contains("bend"), false),
    ("palm_mute", "metal-rhythm", 4, |e| e.techs().contains("palmMute"), false),
    ("chords", "first-chords", 3, |e| e.has_chords(), false),
    ("chords", "chords-in-a-key", 2, |e| e.has_chords(), false),
    ("chords", "triads", 2, |e| e.has_chords(), false),
    ("sweeps", "sweep-picking", 5, |e| e.flag("fastSweep"), false),
];

fn styles(category: &str) -> &'static [&'static str] {
    match category {
        "picked" => &["good", "sloppy", "omit", "wrong", "silent", "noises"],
        "picked_fast" => &["good", "omit", "wrong"],
        "legato" => &["good", "weak", "omit", "wrong", "picked_legato"],
        "legato_fast" => &["good", "weak"],
        "tapping" => &["good", "weak", "omit", "wrong"],
        "slides" => &["good", "omit", "wrong", "picked_legato"],
        "bends" => &["good", "flat", "omit"],
        "bend_release" => &["good", "flat"],
        "vibrato" => &["good", "no_vibrato"],
        "palm_mute" => &["good", "omit", "wrong"],
        "chords" => &["good", "dead_string", "omit", "wrong"],
        "sweeps" => &["good", "ringing", "omit", "wrong"],
        "harmonics" => &["good", "omit", "wrong"],
        "drill16" => &["good", "omit", "wrong"],
        _ => &["good"],
    }
}

fn plain(string: u8, fret: i32, tick: i64, dur: i64) -> PackNote {
    PackNote {
        string,
        midi: (synth::STANDARD_TUNING[string as usize - 1] + fret) as f64,
        tick,
        dur,
        tech: vec![],
        pick: None,
        bend: None,
        accent: None,
        release: false,
    }
}

fn bars_of(names: &[(&str, f64, u32)]) -> Vec<PassBar> {
    names
        .iter()
        .map(|(m, v, over)| PassBar {
            metric: (*m).into(),
            min: if *m == "extraNotes" { None } else { Some(*v) },
            max: if *m == "extraNotes" { Some(*v) } else { None },
            over_bars: *over,
        })
        .collect()
}

fn written(id: &str, title: &str, bars: u32, notes: Vec<PackNote>, bpm: f64, pass_bars: Vec<PassBar>, flags: &[&str]) -> Exercise {
    Exercise {
        id: id.into(),
        title: title.into(),
        grading: Some("graded".into()),
        meter: Meter { numerator: 4, denominator: 4 },
        bars,
        notes,
        tempo: Tempo { rungs: vec![Rung { bpm }], pass_at_bpm: Some(bpm) },
        pass_bars,
        detection: Detection { flags: flags.iter().map(|s| s.to_string()).collect() },
    }
}

/// Sixteenths on one string, then across two: the speed drill.
fn drill(bpm: f64) -> Exercise {
    let notes = (0..32i64)
        .map(|i| {
            let string = if i < 16 || (i / 4) % 2 == 0 { 2 } else { 1 };
            plain(string, 5 + (i % 4) as i32, i * 240, 240)
        })
        .collect();
    let bars = bars_of(&[("timingEvenness", 0.85, 4), ("notesHeard", 0.9, 4), ("extraNotes", 3.0, 4), ("noteIdentity", 0.9, 4)]);
    written(&format!("drill16.{bpm}"), &format!("Sixteenths at {bpm}"), 2, notes, bpm, bars, &["fastPicking"])
}

/// Natural harmonics at the 12th and 7th frets, quarters.
fn harmonics() -> Exercise {
    let spots: [(u8, i32); 8] = [(3, 12), (2, 12), (1, 12), (2, 12), (3, 7), (2, 7), (1, 7), (2, 7)];
    let notes = spots
        .iter()
        .enumerate()
        .map(|(i, (s, f))| {
            // a 7th-fret harmonic sounds an octave and a fifth above the open string
            let mut n = plain(*s, if *f == 12 { 12 } else { 19 }, i as i64 * 960, 960);
            n.tech = vec!["harmonic".into()];
            n
        })
        .collect();
    let bars = bars_of(&[("timingEvenness", 0.85, 4), ("notesHeard", 0.9, 4), ("extraNotes", 3.0, 4), ("noteIdentity", 0.9, 4)]);
    written("bench.harmonics", "Natural harmonics", 2, notes, 90.0, bars, &[])
}

/// A whole-tone bend held and let back down, then a half-tone one: halves.
fn bend_release() -> Exercise {
    let mut notes = Vec::new();
    for (i, (fret, bend)) in [(7, 2.0), (7, 1.0), (8, 2.0), (8, 1.0)].iter().enumerate() {
        let mut n = plain(3, *fret, i as i64 * 1920, 1920);
        n.tech = vec!["bend".into()];
        n.bend = Some(*bend);
        n.release = true;
        notes.push(n);
    }
    let bars = bars_of(&[("notesHeard", 0.9, 4), ("extraNotes", 4.0, 4)]);
    written("bench.bend-release", "Bend and release", 2, notes, 80.0, bars, &["bendPitch"])
}

fn load_pack(packs: &Path, id: &str) -> Result<Pack, String> {
    let path = packs.join(format!("{id}.json"));
    let raw = std::fs::read_to_string(&path).map_err(|e| format!("{}: {e}", path.display()))?;
    serde_json::from_str(&raw).map_err(|e| format!("{}: {e}", path.display()))
}

pub struct Mode {
    /// The fast subset: one Exercise per kind, shorter Takes.
    pub fast: bool,
    pub chains: Vec<String>,
}

/// Every synthetic Take of the bench, in a fixed order with fixed seeds.
pub fn synthetic(packs: &Path, mode: &Mode) -> Result<Vec<Case>, String> {
    let mut chosen: Vec<(&'static str, String, Exercise, f64)> = Vec::new();
    let mut seen_cat: BTreeMap<&str, usize> = BTreeMap::new();
    for (category, pack_id, count, pred, top) in SELECT {
        let pack = load_pack(packs, pack_id)?;
        let want = if mode.fast {
            // one Exercise per category, from the first pack that names it
            if seen_cat.get(category).copied().unwrap_or(0) >= 1 {
                0
            } else {
                1
            }
        } else {
            *count
        };
        let mut got = 0;
        for step in &pack.steps {
            for ex in &step.exercises {
                if got >= want || ex.grading.as_deref() != Some("graded") || ex.notes.is_empty() {
                    continue;
                }
                if chosen.iter().any(|c| c.2.id == ex.id && c.0 == *category) || !pred(ex) {
                    continue;
                }
                let top_bpm = ex.tempo.rungs.iter().map(|r| r.bpm).fold(0.0, f64::max);
                let bpm = if *top { top_bpm } else { ex.tempo.pass_at_bpm.unwrap_or_else(|| ex.tempo.rungs.first().map(|r| r.bpm).unwrap_or(90.0)) };
                chosen.push((category, pack_id.to_string(), ex.clone(), bpm));
                got += 1;
            }
        }
        *seen_cat.entry(category).or_default() += got;
    }
    chosen.push(("harmonics", "bench".into(), harmonics(), 90.0));
    chosen.push(("bend_release", "bench".into(), bend_release(), 80.0));
    let drills: &[f64] = if mode.fast { &[160.0, 200.0] } else { &[160.0, 180.0, 200.0, 220.0] };
    for bpm in drills {
        chosen.push(("drill16", "bench".into(), drill(*bpm), *bpm));
    }

    let max_take_s = if mode.fast { 12.0 } else { 22.0 };
    let mut cases = Vec::new();
    for (idx, (category, pack_id, ex, bpm)) in chosen.iter().enumerate() {
        for style in styles(category) {
            let seed = 100 + idx as u64;
            let (notes, truth, schedule, seconds, beats_per_bar) = build_take(ex, *bpm, style, seed, category, max_take_s);
            for chain in &mode.chains {
                let name = format!("{idx:02}_{category}_{style}_{chain}");
                cases.push(Case {
                    meta: TakeMeta {
                        name,
                        category: category.to_string(),
                        style: style.to_string(),
                        chain: chain.clone(),
                        pack: pack_id.clone(),
                        exercise: ex.id.clone(),
                        title: ex.title.clone(),
                        bpm: *bpm,
                        beats_per_bar,
                        lead_s: LEAD_S,
                        seconds,
                        flags: ex.detection.flags.clone(),
                        truth: truth.clone(),
                        schedule: schedule.clone(),
                        pass_bars: ex.pass_bars.clone(),
                        audio: None,
                    },
                    source: Source::Synth { notes: notes.clone(), seed },
                });
            }
        }
    }
    Ok(cases)
}

/// A chord shape, low E string first (`None`: not played), the string struck
/// dead in the `dead_string` style (1 = high E), and its name.
type Shape = ([Option<i32>; 6], u8, &'static str);

const G: [Option<i32>; 6] = [Some(3), Some(2), Some(0), Some(0), Some(0), Some(3)];
const C: [Option<i32>; 6] = [None, Some(3), Some(2), Some(0), Some(1), Some(0)];
const D: [Option<i32>; 6] = [None, None, Some(0), Some(2), Some(3), Some(2)];
const E: [Option<i32>; 6] = [Some(0), Some(2), Some(2), Some(1), Some(0), Some(0)];
const A: [Option<i32>; 6] = [None, Some(0), Some(2), Some(2), Some(2), Some(0)];
const AM: [Option<i32>; 6] = [None, Some(0), Some(2), Some(2), Some(1), Some(0)];
const EM: [Option<i32>; 6] = [Some(0), Some(2), Some(2), Some(0), Some(0), Some(0)];
const F: [Option<i32>; 6] = [Some(1), Some(3), Some(3), Some(2), Some(1), Some(1)];
const DM: [Option<i32>; 6] = [None, None, Some(0), Some(2), Some(3), Some(1)];
const BM: [Option<i32>; 6] = [None, Some(2), Some(4), Some(4), Some(3), Some(2)];

/// The dead-string suite's three progressions (tempo, strums: one a half
/// note). The dead string is an inner one, and in 22 of the 30 strums its
/// pitch is an octave of another string of the shape (the bench's original
/// case, the G string of a G chord, is the first): `chord_tone_octave`.
/// The rest are `chord_tone_plain`. The third progression plays each shape
/// clean, then with the dead string, so the dead string also stops its own
/// ring from the strum before.
fn dead_string_progressions() -> Vec<(&'static str, f64, Vec<Shape>)> {
    vec![
        ("bench.dead-strings.a", 80.0, vec![
            (G, 3, "G"), (C, 2, "C"), (D, 3, "D"), (EM, 4, "Em"), (AM, 3, "Am"), (E, 3, "E"),
            (F, 4, "F"), (DM, 2, "Dm"), (A, 2, "A"), (G, 4, "G"), (C, 4, "C"), (BM, 3, "Bm"),
        ]),
        ("bench.dead-strings.b", 100.0, vec![
            (E, 4, "E"), (A, 4, "A"), (D, 2, "D"), (G, 5, "G"), (AM, 2, "Am"), (C, 3, "C"),
            (EM, 3, "Em"), (F, 3, "F"), (BM, 4, "Bm"), (E, 2, "E"), (A, 3, "A"), (F, 2, "F"),
        ]),
        ("bench.dead-strings.c", 70.0, vec![
            (G, 0, "G"), (G, 3, "G"), (C, 0, "C"), (C, 2, "C"), (E, 0, "E"), (E, 4, "E"),
            (AM, 0, "Am"), (AM, 3, "Am"), (D, 0, "D"), (D, 2, "D"), (F, 0, "F"), (F, 4, "F"),
        ]),
    ]
}

/// The dead-string suite (`detect-bench run --suite dead-strings`, leg 7 of
/// the ML track): more dead strings than the fast bench's one Take (2 dead
/// notes a chain, one of them the octave case), rendered the same way (the
/// `dead` technique of `synth`: a thump, gone at once). Its own cells
/// (`chord_tone_octave`, `chord_tone_plain`) and its own baseline
/// (`baselines/dead-strings.json`), so the fast and full bench and their
/// baselines are untouched.
pub fn dead_strings(mode: &Mode) -> Vec<Case> {
    let mut cases = Vec::new();
    for (idx, (id, bpm, shapes)) in dead_string_progressions().into_iter().enumerate() {
        let mut notes = Vec::new();
        for (k, (frets, dead, _)) in shapes.iter().enumerate() {
            for (i, fret) in frets.iter().enumerate() {
                let Some(fret) = fret else { continue };
                let string = 6 - i as u8;
                let mut n = plain(string, *fret, k as i64 * 1920, 1920);
                if string == *dead {
                    n.tech = vec![DEAD_MARK.into()];
                }
                notes.push(n);
            }
        }
        let bars = shapes.len().div_ceil(2) as u32;
        let ex = written(id, "Chords with a dead string", bars, notes, bpm, vec![], &[]);
        for style in ["good", "dead_string"] {
            let seed = 700 + idx as u64;
            let (notes, truth, schedule, seconds, beats_per_bar) = build_take(&ex, bpm, style, seed, "dead_strings", 0.0);
            for chain in &mode.chains {
                cases.push(Case {
                    meta: TakeMeta {
                        name: format!("ds{idx}_dead_strings_{style}_{chain}"),
                        category: "dead_strings".into(),
                        style: style.into(),
                        chain: chain.clone(),
                        pack: "bench".into(),
                        exercise: ex.id.clone(),
                        title: ex.title.clone(),
                        bpm,
                        beats_per_bar,
                        lead_s: LEAD_S,
                        seconds,
                        flags: vec![],
                        truth: truth.clone(),
                        schedule: schedule.clone(),
                        pass_bars: vec![],
                        audio: None,
                    },
                    source: Source::Synth { notes: notes.clone(), seed },
                });
            }
        }
    }
    cases
}

/// The sweep suite's Exercises (leg 8, relay call round 3): pack Exercises
/// from `sweep-picking`, each at its pass tempo and a faster rung.
const SWEEP_SUITE: &[&str] = &["triads.triad-rolls", "five-strings.am-five", "six-strings.minor-six", "moving-shapes.am-dm"];

/// The sweep suite (`detect-bench run --suite sweeps`): the fast bench's
/// left-out sweep cells rest on one Take (5 left-out notes a chain). Four
/// pack sweep Exercises at two tempos each, styles `good` and `omit` (every
/// sixth single note left out, the rest ringing, as the fast bench's sweep
/// Takes), every chain: 112 Takes. Own kind (`sweep_wide`, every note of
/// these Takes) and baseline (`baselines/sweeps-synth2.json`); per-chain
/// cells advisory, pooled cells gate (`eval::advisory_key`).
pub fn sweeps(packs: &Path, mode: &Mode) -> Result<Vec<Case>, String> {
    let pack = load_pack(packs, "sweep-picking")?;
    let mut cases = Vec::new();
    let mut idx = 0u64;
    for id in SWEEP_SUITE {
        let ex = pack.steps.iter().flat_map(|s| s.exercises.iter()).find(|e| e.id == *id).ok_or_else(|| format!("sweep-picking: no Exercise {id}"))?;
        let pass = ex.tempo.pass_at_bpm.unwrap_or(90.0);
        let top = ex.tempo.rungs.iter().map(|r| r.bpm).fold(pass, f64::max);
        // the pass tempo and the rung nearest 1.25 x it (not above the top)
        let fast = ex.tempo.rungs.iter().map(|r| r.bpm).filter(|b| *b > pass).min_by(|a, b| (a - 1.25 * pass).abs().total_cmp(&(b - 1.25 * pass).abs())).unwrap_or(top);
        for bpm in [pass, fast] {
            for style in ["good", "omit"] {
                let seed = 900 + idx;
                let (notes, truth, schedule, seconds, beats_per_bar) = build_take(ex, bpm, style, seed, "sweeps_wide", 12.0);
                for chain in &mode.chains {
                    cases.push(Case {
                        meta: TakeMeta {
                            name: format!("sw{idx}_sweeps_wide_{style}_{chain}"),
                            category: "sweeps_wide".into(),
                            style: style.into(),
                            chain: chain.clone(),
                            pack: "sweep-picking".into(),
                            exercise: ex.id.clone(),
                            title: ex.title.clone(),
                            bpm,
                            beats_per_bar,
                            lead_s: LEAD_S,
                            seconds,
                            flags: ex.detection.flags.clone(),
                            truth: truth.clone(),
                            schedule: schedule.clone(),
                            pass_bars: ex.pass_bars.clone(),
                            audio: None,
                        },
                        source: Source::Synth { notes: notes.clone(), seed },
                    });
                }
            }
            idx += 1;
        }
    }
    Ok(cases)
}

/// The slide suite's four phrases (leg 8, relay call 1): (id, tempo, ticks a
/// note, bars, the pairs). A pair is (string, fret picked, fret slid to): the
/// first note is picked and marked `slide` (as the app's tab writes it, on the
/// note the slide leaves), the second is the slid-to note, no attack of its own.
fn slide_phrases() -> Vec<(&'static str, f64, i64, u32, Vec<(u8, i32, i32)>)> {
    vec![
        // quarters, middle strings, slides of two and three frets, up and down
        ("bench.slides.a", 70.0, 960, 4, vec![(3, 5, 7), (2, 8, 6), (1, 5, 7), (4, 7, 9), (3, 9, 7), (2, 5, 8), (1, 10, 8), (4, 5, 3)]),
        // eighths at a moderate tempo
        ("bench.slides.b", 100.0, 480, 2, vec![(2, 5, 7), (3, 7, 9), (1, 8, 10), (2, 10, 8), (3, 4, 6), (1, 12, 10), (4, 9, 7), (2, 3, 5)]),
        // eighths, quick
        ("bench.slides.c", 130.0, 480, 2, vec![(1, 5, 7), (2, 6, 8), (3, 7, 5), (1, 8, 10), (2, 10, 12), (3, 9, 7), (4, 5, 7), (2, 7, 5)]),
        // low strings, long slides (five frets)
        ("bench.slides.d", 90.0, 480, 2, vec![(6, 3, 8), (5, 7, 2), (6, 8, 3), (5, 2, 7), (6, 5, 10), (5, 10, 5), (4, 2, 7), (5, 3, 8)]),
    ]
}

/// The slide suite (`detect-bench run --suite slides`, leg 8): the fast
/// bench's slid-to timing cell rests on one Take (4 slid-to notes a chain,
/// 24 paired), and one frame on a few of them decides it. Four phrases written
/// here (32 slides a chain: slid-to and slid-from notes, quarters and eighths,
/// 70 to 130 BPM, every string, one to five frets, up and down), style `good`,
/// every chain: 28 Takes. Own kinds (`slide_arrive`, the slid-to note;
/// `slide_leave`, the picked note a slide leaves) and own baseline
/// (`baselines/slides-synth2.json`), so no fast-bench cell moves.
pub fn slides(mode: &Mode) -> Vec<Case> {
    let mut cases = Vec::new();
    for (idx, (id, bpm, step, bars, pairs)) in slide_phrases().into_iter().enumerate() {
        let mut notes = Vec::new();
        for (k, (string, from, to)) in pairs.iter().enumerate() {
            let tick = 2 * k as i64 * step;
            let mut leave = plain(*string, *from, tick, step);
            leave.tech = vec!["slide".into()];
            notes.push(leave);
            notes.push(plain(*string, *to, tick + step, step));
        }
        let ex = written(id, "Slides", bars, notes, bpm, vec![], &[]);
        let seed = 800 + idx as u64;
        let (notes, truth, schedule, seconds, beats_per_bar) = build_take(&ex, bpm, "good", seed, "slides_wide", 0.0);
        for chain in &mode.chains {
            cases.push(Case {
                meta: TakeMeta {
                    name: format!("sl{idx}_slides_wide_good_{chain}"),
                    category: "slides_wide".into(),
                    style: "good".into(),
                    chain: chain.clone(),
                    pack: "bench".into(),
                    exercise: ex.id.clone(),
                    title: ex.title.clone(),
                    bpm,
                    beats_per_bar,
                    lead_s: LEAD_S,
                    seconds,
                    flags: vec![],
                    truth: truth.clone(),
                    schedule: schedule.clone(),
                    pass_bars: vec![],
                    audio: None,
                },
                source: Source::Synth { notes: notes.clone(), seed },
            });
        }
    }
    cases
}

/// Written on the string the dead-string suite strikes dead; never reaches
/// the synth, the truth or the engine.
const DEAD_MARK: &str = "benchDeadHere";

/// The written notes looped to a Take, and the truth of how they were played.
fn build_take(ex: &Exercise, bpm: f64, style: &str, seed: u64, category: &str, max_take_s: f64) -> (Vec<Note>, Vec<TruthNote>, ScoreSchedule, f64, f64) {
    let mut rng = Rng::new(seed);
    let bt = ex.bar_ticks();
    let beats_per_bar = bt as f64 / 960.0;
    let q = 60.0 / bpm;
    let mut bars = ex.take_bars();
    while bars > ex.bars.max(2) && bars as f64 * beats_per_bar * q > max_take_s {
        bars -= 1;
    }
    let pass_ticks = bt * ex.bars as i64;
    let passes = bars.div_ceil(ex.bars.max(1));
    let mut written: Vec<PackNote> = Vec::new();
    for p in 0..passes as i64 {
        for n in &ex.notes {
            let tick = n.tick + p * pass_ticks;
            if tick < bars as i64 * bt {
                written.push(PackNote { tick, ..n.clone() });
            }
        }
    }
    written.sort_by(|a, b| a.tick.cmp(&b.tick).then(b.string.cmp(&a.string)));

    // onsets: notes sharing a tick are one (src/songs/schedule.ts)
    let mut ticks: Vec<i64> = written.iter().map(|n| n.tick).collect();
    ticks.dedup();
    let onset_of: BTreeMap<i64, u32> = ticks.iter().enumerate().map(|(i, t)| (*t, i as u32)).collect();
    let sigma = if style == "sloppy" { 0.025 } else { 0.006 };
    let jitter: BTreeMap<i64, f64> = ticks.iter().map(|t| (*t, (rng.normal() * sigma).clamp(-3.0 * sigma, 3.0 * sigma))).collect();

    let mut notes: Vec<Note> = Vec::new();
    let mut truth: Vec<TruthNote> = Vec::new();
    let mut prev_on_string: BTreeMap<u8, usize> = BTreeMap::new();
    let (mut single_count, mut chord_count, mut bends_seen) = (0u32, 0u32, 0u32);
    for (nid, n) in written.iter().enumerate() {
        let group: Vec<usize> = (0..written.len()).filter(|i| written[*i].tick == n.tick).collect();
        let chord = group.len() > 1;
        let first_of_group = group[0] == nid;
        let middle_of_group = group[group.len() / 2] == nid;
        let mut tech = n.tech.clone();
        let dead_here = tech.iter().any(|x| x == DEAD_MARK);
        tech.retain(|x| x != DEAD_MARK);
        let t_written = LEAD_S + n.tick as f64 / 960.0 * q;
        let mut t = t_written + jitter[&n.tick];
        if chord {
            // a strum: low strings first on a downstroke, a few ms apart
            let down = n.pick.as_deref().unwrap_or("d") == "d";
            let mut order = group.clone();
            order.sort_by_key(|i| if down { -(written[*i].string as i32) } else { written[*i].string as i32 });
            t += 0.007 * order.iter().position(|i| *i == nid).unwrap_or(0) as f64;
        }
        let dur = n.dur as f64 / 960.0 * q;
        let mut slide_from = None;
        if let Some(pi) = prev_on_string.get(&n.string) {
            let prev = &written[*pi];
            if prev.tech.iter().any(|x| x == "slide") && prev.tick < n.tick {
                slide_from = Some(prev.midi);
                tech.retain(|x| x != "slide");
                tech.push("slide".into());
            }
        }
        let has = |tech: &[String], t: &str| tech.iter().any(|x| x == t);
        let legato = has(&tech, "hammer") || has(&tech, "pull") || has(&tech, "tap") || slide_from.is_some();
        let mut present = true;
        let mut midi_played = n.midi;
        let vel = rng.uniform(0.8, 1.0);
        let mut legato_strength = 0.45;
        let mut ring = has(&tech, "letRing");
        let bend_written = if has(&tech, "bend") { n.bend.unwrap_or(0.0) } else { 0.0 };
        let mut bend = bend_written;
        let mut vibrato = if has(&tech, "vibrato") { 35.0 } else { 0.0 };
        let mut fault: Option<&str> = None;
        if style == "weak" && legato {
            legato_strength = 0.10;
            fault = Some("weak");
        }
        // Written legato, played picked: every hammer-on, pull-off and
        // slid-to note gets its own attack. Only the technique classifier
        // (`YAMES_TECH_MODEL`) is measured on it (`tech|...|picked_caught`).
        let mut played_tech = tech.clone();
        let mut played_slide_from = slide_from;
        if style == "picked_legato" && legato {
            played_tech.retain(|x| !matches!(x.as_str(), "hammer" | "pull" | "tap" | "slide"));
            played_slide_from = None;
            fault = Some("pickedLegato");
        }
        // Nobody plays: the room alone, through the chain. What the detector
        // fires on here is the room's noise or the automatic gain's pumping.
        if style == "silent" {
            present = false;
            fault = Some("silent");
        }
        if style == "omit" && !chord {
            single_count += 1;
            // the sweep suite turns the phase each pass, so a loop of 12 or 24
            // notes does not leave out the same note every time (review of dc8867c0)
            let phase = if category == "sweeps_wide" { (n.tick / pass_ticks.max(1)) as u32 } else { 0 };
            if (single_count + phase) % 6 == 3 {
                present = false;
                fault = Some("omitted");
            }
        }
        if (style == "omit" || style == "wrong" || style == "dead_string") && chord && first_of_group {
            chord_count += 1;
        }
        if style == "omit" && chord && chord_count % 5 == 3 {
            present = false;
            fault = Some("omitted");
        }
        if style == "wrong" && !chord {
            single_count += 1;
            if single_count % 5 == 2 {
                midi_played += if (single_count / 5) % 2 == 0 { 1.0 } else { 2.0 };
                fault = Some("wrong");
            }
        }
        if style == "wrong" && chord && chord_count % 4 == 2 && middle_of_group {
            midi_played += 1.0;
            fault = Some("wrong");
        }
        if style == "dead_string" && category == "dead_strings" && dead_here {
            tech.push("dead".into());
            fault = Some("dead");
        }
        if style == "dead_string" && category != "dead_strings" && chord && chord_count % 3 == 1 && middle_of_group {
            tech.push("dead".into());
            fault = Some("dead");
        }
        if style == "flat" && bend > 0.0 {
            if bends_seen % 2 == 0 {
                bend -= 0.5; // a quarter-tone short of the target
                fault = Some("flat");
            }
        }
        if bend_written > 0.0 {
            bends_seen += 1;
        }
        if style == "no_vibrato" && vibrato > 0.0 {
            vibrato = 0.0;
            fault = Some("noVibrato");
        }
        if style == "ringing" || ((category == "sweeps" || category == "sweeps_wide") && style != "good") || category == "chords" || category == "dead_strings" {
            ring = true;
        }
        notes.push(Note {
            t,
            dur,
            string: n.string,
            midi: midi_played,
            tech: if fault == Some("pickedLegato") { played_tech } else { tech.clone() },
            vel,
            legato_strength,
            bend,
            bend_ms: (dur * 1000.0 * if n.release { 0.3 } else { 0.45 }).min(180.0),
            release: n.release,
            prebend: false,
            slide_from: if fault == Some("pickedLegato") { played_slide_from } else { slide_from },
            slide_ms: (dur * 1000.0 * 0.4).min(70.0),
            vibrato_cents: vibrato,
            ring,
            present,
        });
        truth.push(TruthNote {
            note_id: nid as u32,
            onset_id: onset_of[&n.tick],
            beat: n.tick as f64 / 960.0,
            t_written,
            t_played: present.then_some(t),
            dur,
            string: n.string,
            midi_written: n.midi,
            midi_played: present.then_some(midi_played),
            tech,
            legato,
            chord_size: group.len() as u32,
            bend,
            bend_written,
            release: n.release,
            vibrato_cents: vibrato,
            fault: fault.map(|s| s.to_string()),
        });
        prev_on_string.insert(n.string, nid);
    }

    // Stray sounds a hand makes between notes: a brushed, damped string at a
    // sixteenth of a pick's strength (-24 dB), halfway between two written
    // notes, in every third gap. Played, not written: an onset on one of them
    // is spurious.
    if style == "noises" {
        let attacks: Vec<(f64, u8)> = notes.iter().map(|n| (n.t, n.string)).collect();
        for (k, w) in attacks.windows(2).enumerate() {
            if k % 3 != 1 || w[1].0 - w[0].0 < 0.16 {
                continue;
            }
            let string = if w[0].1 >= 4 { w[0].1 - 2 } else { w[0].1 + 2 };
            notes.push(Note {
                t: 0.5 * (w[0].0 + w[1].0),
                dur: 0.05,
                string,
                midi: 52.0 + 5.0 * (6 - string) as f64,
                tech: vec!["dead".into()],
                vel: 0.06,
                legato_strength: 0.45,
                bend: 0.0,
                bend_ms: 0.0,
                release: false,
                prebend: false,
                slide_from: None,
                slide_ms: 0.0,
                vibrato_cents: 0.0,
                ring: false,
                present: true,
            });
        }
        notes.sort_by(|a, b| a.t.total_cmp(&b.t));
    }

    let onsets: Vec<ExpectedOnset> = ticks
        .iter()
        .map(|t| {
            let src: Vec<&PackNote> = written.iter().filter(|m| m.tick == *t).collect();
            ExpectedOnset {
                id: onset_of[t],
                beat: *t as f64 / 960.0,
                note_ids: truth.iter().filter(|x| x.onset_id == onset_of[t]).map(|x| x.note_id).collect(),
                soft: src.iter().all(|m| m.tech.iter().any(|x| x == "hammer" || x == "pull")),
                accent: src.iter().any(|m| m.accent.unwrap_or(false)),
            }
        })
        .collect();
    let schedule = ScoreSchedule { onsets, length_beats: bars as f64 * beats_per_bar, loops: false };
    let seconds = LEAD_S + bars as f64 * beats_per_bar * q + 1.2;
    (notes, truth, schedule, seconds, beats_per_bar)
}

/// Recordings with sidecars: every `*.truth.json` under `dir`, its WAV beside
/// it, and the pass bars from `*.job.json` when there is one.
pub fn from_dir(dir: &Path, only: Option<&str>) -> Result<Vec<Case>, String> {
    let mut paths: Vec<std::path::PathBuf> = Vec::new();
    let mut stack = vec![dir.to_path_buf()];
    while let Some(d) = stack.pop() {
        for entry in std::fs::read_dir(&d).map_err(|e| format!("{}: {e}", d.display()))? {
            let p = entry.map_err(|e| e.to_string())?.path();
            if p.is_dir() {
                stack.push(p);
            } else if p.file_name().and_then(|n| n.to_str()).is_some_and(|n| n.ends_with(".truth.json") && only.is_none_or(|o| n.contains(o))) {
                paths.push(p);
            }
        }
    }
    paths.sort();
    let mut cases = Vec::new();
    for p in paths {
        let raw = std::fs::read_to_string(&p).map_err(|e| format!("{}: {e}", p.display()))?;
        let mut meta: TakeMeta = serde_json::from_str(&raw).map_err(|e| format!("{}: {e}", p.display()))?;
        let base = p.to_string_lossy().trim_end_matches(".truth.json").to_string();
        if meta.pass_bars.is_empty() {
            if let Ok(job) = std::fs::read_to_string(format!("{base}.job.json")) {
                if let Ok(v) = serde_json::from_str::<serde_json::Value>(&job) {
                    if let Some(bars) = v.get("passBars") {
                        meta.pass_bars = serde_json::from_value(bars.clone()).unwrap_or_default();
                    }
                }
            }
        }
        let named = meta.audio.as_ref().map(|a| {
            let a = std::path::PathBuf::from(a);
            if a.is_absolute() {
                a
            } else {
                p.parent().unwrap_or(Path::new(".")).join(a)
            }
        });
        let audio = named.filter(|a| a.exists()).or_else(|| ["wav", "flac"].iter().map(|ext| std::path::PathBuf::from(format!("{base}.{ext}"))).find(|a| a.exists()));
        let Some(audio) = audio else {
            return Err(format!("{base}: no .wav or .flac beside the sidecar"));
        };
        cases.push(Case { meta, source: Source::File(audio) });
    }
    Ok(cases)
}

/// The kind a truth note is tallied under.
pub fn kind_of(meta: &TakeMeta, n: &TruthNote) -> &'static str {
    let has = |t: &str| n.tech.iter().any(|x| x == t);
    let legato_tech = n.tech.iter().any(|t| matches!(t.as_str(), "hammer" | "pull" | "tap" | "slide"));
    if meta.category == "sweeps_wide" && n.chord_size <= 1 && !legato_tech {
        // is the same pitch still ringing on this string from its last played note?
        // (the omit style lets notes ring: a left-out note there is physically heard)
        let prev = meta.truth.iter().filter(|o| o.string == n.string && o.t_written < n.t_written - 1e-6 && o.t_played.is_some()).max_by(|a, b| a.t_written.total_cmp(&b.t_written));
        // only the omit style lets notes ring; in good Takes every note is plain `sweep_wide`
        let rings = meta.style != "good" && prev.is_some_and(|o| o.midi_played.is_some_and(|m| (m - n.midi_written).abs() < 0.5));
        return if rings { "sweep_wide_rings" } else { "sweep_wide" };
    }
    if meta.category == "slides_wide" && n.tech.iter().any(|t| t == "slide") {
        // the slide suite's own cells
        return if n.legato { "slide_arrive" } else { "slide_leave" };
    }
    if n.chord_size > 1 && meta.category == "dead_strings" {
        // the dead-string suite's own cells: is another string of the shape
        // an octave (or two) of this one, as written?
        let octave = meta.truth.iter().any(|o| {
            let apart = (o.midi_written - n.midi_written).abs().round() as i32;
            o.note_id != n.note_id && o.onset_id == n.onset_id && apart > 0 && apart % 12 == 0
        });
        if octave {
            "chord_tone_octave"
        } else {
            "chord_tone_plain"
        }
    } else if n.chord_size > 1 {
        "chord_tone"
    } else if has("hammer") {
        "hammer"
    } else if has("pull") {
        "pull"
    } else if has("tap") {
        "tap"
    } else if has("slide") && n.legato {
        "slide_to"
    } else if has("bend") && n.release {
        "bend_release"
    } else if has("bend") {
        "bend"
    } else if has("harmonic") {
        "harmonic"
    } else if has("vibrato") {
        "vibrato"
    } else if has("palmMute") {
        "palm_mute"
    } else if meta.category == "sweeps" {
        "sweep"
    } else if meta.category == "drill16" {
        "picked_16ths_160_220"
    } else {
        "picked"
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn the_sweep_suite_has_its_own_cells() {
        let packs = Path::new(env!("CARGO_MANIFEST_DIR")).parent().unwrap().join("src/paths/packs");
        let cases = sweeps(&packs, &Mode { fast: true, chains: vec!["di".into()] }).unwrap();
        assert_eq!(cases.len(), 16, "four Exercises, two tempos, two styles");
        let left_out: usize = cases.iter().map(|c| c.meta.truth.iter().filter(|n| n.fault.as_deref() == Some("omitted")).count()).sum();
        assert_eq!(left_out, 80, "left-out notes a chain");
        // the omit phase turns each pass: more than one position of each loop is left out
        let positions: std::collections::BTreeSet<(String, u8, i64)> = cases
            .iter()
            .flat_map(|c| c.meta.truth.iter().filter(|n| n.fault.is_some()).map(move |n| (c.meta.exercise.clone(), n.string, (n.midi_written as i64))))
            .collect();
        assert!(positions.len() >= 25, "{} distinct left-out notes", positions.len());
        for c in &cases {
            assert!(c.meta.truth.iter().all(|n| n.chord_size > 1 || n.legato || matches!(kind_of(&c.meta, n), "sweep_wide" | "sweep_wide_rings") || n.tech.iter().any(|t| t == "slide")));
            assert_eq!(c.meta.style == "good", c.meta.truth.iter().all(|n| n.fault.is_none()), "{}", c.meta.name);
        }
    }

    #[test]
    fn the_slide_suite_has_its_own_cells() {
        let cases = slides(&Mode { fast: true, chains: vec!["di".into(), "phone_mic".into()] });
        assert_eq!(cases.len(), 8, "four phrases, two chains");
        for c in &cases {
            let kinds: Vec<&str> = c.meta.truth.iter().map(|n| kind_of(&c.meta, n)).collect();
            let arrive = kinds.iter().filter(|k| **k == "slide_arrive").count();
            assert_eq!(arrive, 8, "{}: {kinds:?}", c.meta.name);
            assert_eq!(kinds.iter().filter(|k| **k == "slide_leave").count(), 8, "{}", c.meta.name);
            assert!(kinds.iter().all(|k| *k == "slide_arrive" || *k == "slide_leave"), "{kinds:?}");
            assert!(c.meta.truth.iter().all(|n| n.fault.is_none() && n.t_played.is_some()));
        }
        // a slid-to note is legato with no attack of its own
        let a = cases[0].meta.truth.iter().find(|n| kind_of(&cases[0].meta, n) == "slide_arrive").unwrap();
        assert!(a.legato && a.tech.iter().any(|t| t == "slide"));
    }

    #[test]
    fn the_dead_string_suite_has_its_own_cells() {
        let cases = dead_strings(&Mode { fast: true, chains: vec!["di".into()] });
        assert_eq!(cases.len(), 6, "three progressions, good and dead_string");
        let (mut octave, mut plain, mut clean_dead) = (0, 0, 0);
        for c in &cases {
            for n in &c.meta.truth {
                assert!(!n.tech.iter().any(|t| t == DEAD_MARK), "the mark never reaches the truth");
                assert!(n.chord_size > 1, "every note is a chord tone");
                let kind = kind_of(&c.meta, n);
                assert!(kind == "chord_tone_octave" || kind == "chord_tone_plain", "{kind}");
                match (c.meta.style.as_str(), n.fault.as_deref()) {
                    ("dead_string", Some("dead")) => {
                        assert!(n.tech.iter().any(|t| t == "dead") && (2..=5).contains(&n.string));
                        if kind == "chord_tone_octave" {
                            octave += 1
                        } else {
                            plain += 1
                        }
                    }
                    ("good", Some(_)) => clean_dead += 1,
                    _ => {}
                }
            }
        }
        assert_eq!((octave, plain, clean_dead), (22, 8, 0));
        // the bench's original case comes first: the G string of a G chord, an octave of two others
        let first = &cases.iter().find(|c| c.meta.style == "dead_string").unwrap().meta;
        let g3 = first.truth.iter().find(|n| n.fault.is_some()).unwrap();
        assert_eq!((g3.string, g3.midi_written as i32, kind_of(first, g3)), (3, 55, "chord_tone_octave"));
    }
}
