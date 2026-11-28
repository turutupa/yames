//! `detect-bench`: every detection number Yames claims, measured through the
//! production code path, the same way every time.
//!
//!   detect-bench run    the bench: per technique x per capture chain, JSON
//!                       and Markdown out, and `--check` against a committed
//!                       baseline
//!   detect-bench replay one recording (a WAV, or a Take the app kept) through
//!                       the same path, as JSON and a page to look at
//!   detect-bench render the synthetic Takes written out as WAVs with sidecars
//!   detect-bench cost   the note model's CPU time per minute of audio
//!
//! `plans/detection/MEASURE.md` is the manual. `npm run detect:bench -- ...`
//! is this binary built in release with the note model on.

mod cases;
mod eval;
mod harmony;
mod harness;
mod replay;
mod synth;

use std::collections::BTreeMap;
use std::path::{Path, PathBuf};
use std::process::ExitCode;
use std::sync::atomic::{AtomicUsize, Ordering};
use std::sync::Mutex;

use serde_json::json;
use yames_lib::detect::model;
use yames_lib::pitch::{decode_mono_file, ScoreNote};
use yames_lib::score::verify::NoteDetail;

use cases::{Case, Mode, Source, TakeMeta};
use harness::{run_take, Job, Options};

const USAGE: &str = "\
usage:
  detect-bench run [--fast | --full | --suite dead-strings|slides|sweeps] [--chains a,b,..] [--dir <folder>]... [--only <substr>]
                   [--out <dir>] [--notes] [--jobs N] [--no-model]
                   [--check] [--update-baseline] [--baseline <file>] [--allow-other-tech-model]
                   [--tech-shift-ms <ms> | <chain>=<ms>,..]   (an experiment: the technique window moved)
                   [--dump-tech <file.jsonl>]   (a diagnosis: each legato/picked note's technique window, as cut)
                   [--dump-verdicts <file.jsonl>]   (a diagnosis: each note's raw verifier evidence, card #141)
                   [--bench-finger soft]   (an experiment: the synth's hammer-ons and pull-offs with a fingertip's attack)
                   [--bench-synth 1|2]   (the synth's version; 2 picks a slide's start note, MEASURE.md)
  detect-bench replay <audio> [--job <sidecar.json>] [--out <dir>] [--no-model]
  detect-bench render <out-dir> [--fast | --full | --suite dead-strings|slides|sweeps] [--chains a,b,..] [--only <substr>]
  detect-bench cost [--seconds N] [--runtime tract|ort]
  detect-bench parity [--fast | --full] [--chains a,b,..] [--only <substr>] [--a tract] [--b ort]
  detect-bench harmony --guitarset <dir> [--limit N] [--jobs N] [--out <dir>]
";

struct Args(Vec<String>);

impl Args {
    fn flag(&mut self, name: &str) -> bool {
        match self.0.iter().position(|a| a == name) {
            Some(i) => {
                self.0.remove(i);
                true
            }
            None => false,
        }
    }
    fn value(&mut self, name: &str) -> Option<String> {
        let i = self.0.iter().position(|a| a == name)?;
        if i + 1 >= self.0.len() {
            return None;
        }
        self.0.remove(i);
        Some(self.0.remove(i))
    }
    fn values(&mut self, name: &str) -> Vec<String> {
        let mut out = Vec::new();
        while let Some(v) = self.value(name) {
            out.push(v);
        }
        out
    }
}

fn repo_root() -> PathBuf {
    Path::new(env!("CARGO_MANIFEST_DIR")).parent().map(|p| p.to_path_buf()).unwrap_or_else(|| PathBuf::from("."))
}

fn job_of(meta: &TakeMeta) -> Job {
    Job {
        audio: String::new(),
        bpm: meta.bpm,
        first_beat_ms: meta.lead_s * 1000.0,
        beats_per_bar: Some(meta.beats_per_bar.round().max(1.0) as u32),
        quarters_ms: Vec::new(),
        instrument: None,
        schedule: Some(meta.schedule.clone()),
        pitches: meta.truth.iter().map(|n| ScoreNote { id: n.note_id, midi: n.midi_written }).collect(),
        details: meta
            .truth
            .iter()
            .map(|n| NoteDetail {
                id: n.note_id,
                dur_beats: n.dur * meta.bpm / 60.0,
                bend: n.bend_written,
                string: n.string,
                // the bench marks the slid-TO note; the app's DSL marks the one it leaves
                tech: n.tech.iter().filter(|t| *t != "slide" && *t != "dead").cloned().collect(),
                bend_shape: (n.bend_written > 0.0 && n.release).then_some(yames_lib::score::curves::BendShape::Release),
            })
            .collect::<Vec<_>>()
            .pipe(|d| mark_slides(meta, d)),
        pass_bars: meta.pass_bars.clone(),
        input_frames: None,
        subdivision: None,
    }
}

trait Pipe: Sized {
    fn pipe<R>(self, f: impl FnOnce(Self) -> R) -> R {
        f(self)
    }
}
impl<T> Pipe for T {}

/// Put the `slide` mark where the app's own notes carry it: on the note the
/// slide LEAVES (the previous note on the same string).
fn mark_slides(meta: &TakeMeta, mut details: Vec<NoteDetail>) -> Vec<NoteDetail> {
    let mut last_on_string: BTreeMap<u8, usize> = BTreeMap::new();
    for (i, n) in meta.truth.iter().enumerate() {
        if n.legato && n.tech.iter().any(|t| t == "slide") {
            if let Some(p) = last_on_string.get(&n.string) {
                details[*p].tech.push("slide".into());
            }
        }
        last_on_string.insert(n.string, i);
    }
    details
}

fn audio_of(case: &Case) -> Result<(Vec<f32>, u32), String> {
    match &case.source {
        Source::Synth { notes, seed } => {
            let dry = synth::render_strings(notes, case.meta.seconds, *seed);
            Ok((synth::capture(&dry, &case.meta.chain, *seed)?, synth::SR))
        }
        Source::File(path) => decode_mono_file(path),
    }
}

fn collect_cases(args: &mut Args) -> Result<(Vec<Case>, String, Vec<String>), String> {
    let full = args.flag("--full");
    let _ = args.flag("--fast");
    // the bench synth's version (card #140): every subcommand that renders Takes takes it
    match args.value("--bench-synth").as_deref() {
        None => {}
        Some("1") => synth::BENCH_SYNTH.store(1, Ordering::Relaxed),
        Some("2") => synth::BENCH_SYNTH.store(2, Ordering::Relaxed),
        Some(v) => return Err(format!("--bench-synth {v}: 1 or 2")),
    }
    let chains: Vec<String> = match args.value("--chains") {
        Some(c) => c.split(',').map(|s| s.to_string()).collect(),
        None => synth::CHAINS.iter().map(|s| s.to_string()).collect(),
    };
    let only = args.value("--only");
    let dirs = args.values("--dir");
    let suite = args.value("--suite");
    let mut cases = Vec::new();
    let mode_name;
    if let Some(suite) = suite {
        // a suite of its own: its own Takes, cells and baseline (MEASURE.md)
        let mode = Mode { fast: !full, chains: chains.clone() };
        cases = match (suite.as_str(), dirs.is_empty()) {
            ("dead-strings", true) => cases::dead_strings(&mode),
            ("slides", true) => cases::slides(&mode),
            ("sweeps", true) => cases::sweeps(&repo_root().join("src/paths/packs"), &mode)?,
            _ => return Err(format!("unknown suite `{suite}` (there are `dead-strings`, `slides` and `sweeps`, without --dir)")),
        };
        mode_name = suite;
        if let Some(o) = &only {
            cases.retain(|c| c.meta.name.contains(o.as_str()));
        }
    } else if dirs.is_empty() {
        mode_name = if full { "full" } else { "fast" }.to_string();
        let packs = repo_root().join("src/paths/packs");
        cases = cases::synthetic(&packs, &Mode { fast: !full, chains: chains.clone() })?;
        if let Some(o) = &only {
            cases.retain(|c| c.meta.name.contains(o.as_str()));
        }
    } else {
        mode_name = "recordings".to_string();
        for d in &dirs {
            cases.extend(cases::from_dir(Path::new(d), only.as_deref())?);
        }
    }
    let mut seen: Vec<String> = Vec::new();
    for c in &cases {
        if !seen.contains(&c.meta.chain) {
            seen.push(c.meta.chain.clone());
        }
    }
    Ok((cases, mode_name, seen))
}

fn dump_verdict_rows(w: &Mutex<std::io::BufWriter<std::fs::File>>, rows: &[eval::Row], out: &harness::Outcome, a: &yames_lib::detect::Analysis) {
    use std::io::Write;
    // note ids repeat across passes: the rows are pass 0's (`eval::rows`), so are the verdicts
    let by_id: BTreeMap<u32, &yames_lib::detect::verifier::Verdict> = out.verifier.notes.iter().zip(&out.verdicts).filter(|(n, _)| n.pass == 0).map(|(_, v)| (v.note_id, v)).collect();
    let lag = out.verifier.lag_ms / 1000.0;
    let ev = &a.evidence;
    // the verifier's scale, as `verifier::pick_attacks` makes it: the median of the strongest local peaks (7-wide),
    // as many as half the written onsets, at least 4
    let scale = {
        let f = &ev.flux;
        let mut peaks: Vec<f32> = (0..f.len()).filter(|&i| f[i] > 0.0 && f[i.saturating_sub(3)..(i + 4).min(f.len())].iter().all(|x| *x <= f[i])).map(|i| f[i]).collect();
        peaks.sort_by(|a, b| b.total_cmp(a));
        let onsets: std::collections::BTreeSet<i64> = out.verifier.notes.iter().map(|n| (n.onset_id as i64) << 20 | n.pass as i64).collect();
        let top = &peaks[..peaks.len().min((onsets.len() / 2).max(4))];
        let m = top.len();
        if m == 0 { 1.0 } else if m % 2 == 1 { top[m / 2] } else { 0.5 * (top[m / 2 - 1] + top[m / 2]) }
    } + 1e-9;
    let mut lines = Vec::new();
    for r in rows {
        let Some(v) = by_id.get(&r.note_id) else { continue };
        // the strongest flux peak within 30 ms of the true attack (as the audio has it), raw and against the
        // Take's typical pick (the verifier's scale is not kept: made again below, as `verifier::pick_attacks` makes it)
        let peak_near = r.t_played.map(|t| {
            let (i0, i1) = (((t - 0.03) / ev.flux_dt).floor().max(0.0) as usize, (((t + 0.03) / ev.flux_dt).ceil() as usize).min(ev.flux.len()));
            ev.flux[i0.min(i1)..i1].iter().cloned().fold(0.0f32, f32::max)
        });
        lines.push(json!({
            "take": r.take, "category": r.category, "style": r.style, "chain": r.chain, "kind": r.kind, "fault": r.fault,
            "present": r.present, "noteId": r.note_id, "tWritten": r.t_written, "tPlayed": r.t_played, "onset": r.onset,
            "heard": v.heard, "how": v.how, "act": v.act, "pre": v.pre, "rise": v.rise, "attack": v.attack, "alt": v.alt_midi,
            "vt": v.t, "lag": lag, "fluxNear": peak_near.map(|p| p / scale),
        }).to_string());
    }
    let mut w = w.lock().unwrap();
    for l in lines {
        let _ = writeln!(w, "{l}");
    }
}

fn dump_tech_rows(w: &Mutex<std::io::BufWriter<std::fs::File>>, rows: &[eval::Row], audio: &[f32]) {
    use std::io::Write;
    use yames_lib::detect::technique::window_at;
    let mut lines = Vec::new();
    for r in rows {
        if !matches!(r.category.as_str(), "legato" | "legato_fast" | "tapping" | "slides" | "slides_wide" | "picked") || !matches!(r.style.as_str(), "good" | "picked_legato") {
            continue;
        }
        let at_truth = r.t_played.map(|t| window_at(audio, t));
        let at_window = r.window_t.map(|t| window_at(audio, t));
        lines.push(json!({
            "take": r.take, "category": r.category, "style": r.style, "chain": r.chain, "kind": r.kind, "fault": r.fault,
            "noteId": r.note_id, "tPlayed": r.t_played, "windowT": r.window_t, "verifier": r.verifier, "how": r.verifier_how,
            "playedPicked": r.played_picked, "techRan": r.tech_ran, "window": at_window, "truthWindow": at_truth,
        }).to_string());
    }
    let mut w = w.lock().unwrap();
    for l in lines {
        let _ = writeln!(w, "{l}");
    }
}

fn run(mut args: Args) -> Result<ExitCode, String> {
    let check = args.flag("--check");
    let update = args.flag("--update-baseline");
    let allow_other_tech_model = args.flag("--allow-other-tech-model");
    // An experiment: the technique classifier's window moved, for every chain
    // (`--tech-shift-ms 10`) or some (`di=10,di_gain=10`).
    let tech_shift_arg = args.value("--tech-shift-ms");
    let tech_shift: Vec<(Option<String>, f64)> = match &tech_shift_arg {
        None => Vec::new(),
        Some(v) => v
            .split(',')
            .map(|p| match p.split_once('=') {
                Some((c, ms)) => ms.trim().parse().map(|ms| (Some(c.trim().to_string()), ms)),
                None => p.trim().parse().map(|ms| (None, ms)),
            })
            .collect::<Result<_, _>>()
            .map_err(|e| format!("--tech-shift-ms {v}: {e}"))?,
    };
    let shift_for = |chain: &str| tech_shift.iter().find(|(c, _)| c.as_deref().is_none_or(|c| c == chain)).map(|s| s.1).unwrap_or(0.0);
    let want_notes = args.flag("--notes");
    match args.value("--bench-finger").as_deref() {
        None => {}
        Some("soft") => synth::SOFT_FINGER.store(true, std::sync::atomic::Ordering::Relaxed),
        Some(v) => return Err(format!("--bench-finger {v}: only `soft`")),
    }
    // A diagnosis (T1, `plans/ml/results/t1-di-diagnosis.md`): every note of
    // the legato, fast legato, tapping, slides and picked Takes (good and picked_legato) with the
    // window the technique classifier reads, cut as `check_techniques` cuts
    // it, and the window at the true attack.
    let dump_tech: Option<Mutex<std::io::BufWriter<std::fs::File>>> = match args.value("--dump-tech") {
        None => None,
        Some(p) => Some(Mutex::new(std::io::BufWriter::new(std::fs::File::create(&p).map_err(|e| format!("{p}: {e}"))?))),
    };
    // A diagnosis (card #141): every note's raw verifier verdict (act, pre,
    // rise, attack, how) next to its truth, and the strongest flux peak near
    // the true attack whatever its strength.
    let dump_verdicts: Option<Mutex<std::io::BufWriter<std::fs::File>>> = match args.value("--dump-verdicts") {
        None => None,
        Some(p) => {
            harness::KEEP_VERDICTS.store(true, Ordering::Relaxed);
            Some(Mutex::new(std::io::BufWriter::new(std::fs::File::create(&p).map_err(|e| format!("{p}: {e}"))?)))
        }
    };
    let no_model = args.flag("--no-model");
    let jobs: usize = args.value("--jobs").and_then(|v| v.parse().ok()).unwrap_or_else(|| (std::thread::available_parallelism().map(|n| n.get()).unwrap_or(4) / 2).clamp(1, 8));
    let out_dir = args.value("--out").map(PathBuf::from);
    let baseline_arg = args.value("--baseline").map(PathBuf::from);
    let only = args.0.iter().position(|a| a == "--only").and_then(|i| args.0.get(i + 1).cloned());
    let (cases, mode_name, chains) = collect_cases(&mut args)?;
    if let Some(extra) = args.0.first() {
        return Err(format!("unknown argument `{extra}`\n{USAGE}"));
    }
    let has_model = model::compiled() && !no_model;
    // The free-play engine's cases (M7): synthetic runs only, and they need
    // the note model, so a `--no-model` run and its baseline have none.
    let harmony_chains: Vec<String> = if mode_name == "recordings" || mode_name == "dead-strings" || mode_name == "slides" || mode_name == "sweeps" || !has_model { Vec::new() } else if chains.is_empty() { synth::CHAINS.iter().map(|c| c.to_string()).collect() } else { chains.clone() };
    let want_harmony = !harmony_chains.is_empty() && only.as_deref().is_none_or(|o| "harmony".contains(o) || o.contains("harmony"));
    if cases.is_empty() && !want_harmony {
        return Err("no Takes to run".into());
    }
    if !has_model {
        eprintln!("note: running WITHOUT the note model (build with `--features detect-tract`, or drop `--no-model`); verifier metrics are left out");
    }
    let out_dir = out_dir.unwrap_or_else(|| repo_root().join(".detect-bench").join(&mode_name));
    std::fs::create_dir_all(&out_dir).map_err(|e| format!("{}: {e}", out_dir.display()))?;

    let started = std::time::Instant::now();
    let next = AtomicUsize::new(0);
    let results: Mutex<Vec<(usize, Vec<eval::Row>, eval::TakeRow)>> = Mutex::new(Vec::new());
    let failure: Mutex<Option<String>> = Mutex::new(None);
    std::thread::scope(|scope| {
        for _ in 0..jobs.min(cases.len()) {
            scope.spawn(|| {
                let mut model = if has_model {
                    match model::load() {
                        Ok(m) => Some(m),
                        Err(e) => {
                            *failure.lock().unwrap() = Some(format!("the note model did not load: {e}"));
                            return;
                        }
                    }
                } else {
                    None
                };
                loop {
                    let i = next.fetch_add(1, Ordering::SeqCst);
                    if i >= cases.len() || failure.lock().unwrap().is_some() {
                        break;
                    }
                    let case = &cases[i];
                    let (samples, rate) = match audio_of(case) {
                        Ok(a) => a,
                        Err(e) => {
                            *failure.lock().unwrap() = Some(format!("{}: {e}", case.meta.name));
                            break;
                        }
                    };
                    let job = job_of(&case.meta);
                    let out = run_take(&samples, rate, &job, model.as_mut(), &Options { keep_track: false, tech_shift_ms: shift_for(&case.meta.chain) });
                    let (rows, take) = eval::rows(&case.meta, &out);
                    if let (Some(w), Some(a)) = (&dump_tech, &out.analysis) {
                        dump_tech_rows(w, &rows, &a.audio);
                    }
                    if let (Some(w), Some(a)) = (&dump_verdicts, &out.analysis) {
                        dump_verdict_rows(w, &rows, &out, a);
                    }
                    let mut r = results.lock().unwrap();
                    r.push((i, rows, take));
                    if r.len() % 50 == 0 {
                        eprintln!("{}/{} Takes after {:.0} s", r.len(), cases.len(), started.elapsed().as_secs_f64());
                    }
                }
            });
        }
    });
    if let Some(e) = failure.into_inner().unwrap() {
        return Err(e);
    }
    let mut results = results.into_inner().unwrap();
    results.sort_by_key(|r| r.0);
    let rows: Vec<eval::Row> = results.iter().flat_map(|r| r.1.iter().cloned()).collect();
    let takes: Vec<eval::TakeRow> = results.iter().map(|r| r.2.clone()).collect();
    let mut metrics = eval::metrics(&rows, &takes, has_model);
    if want_harmony {
        let only_harmony = only.as_deref().filter(|o| o.contains("harmony_"));
        metrics.extend(harmony::run_synthetic(&harmony_chains, mode_name == "fast", jobs, only_harmony)?);
        eprintln!("free-play cases done after {:.0} s", started.elapsed().as_secs_f64());
    }

    let about = json!({
        "mode": mode_name,
        "takes": takes.len(),
        "notes": rows.len(),
        "chains": chains,
        // a shifted window is not the model's own measurement: never compared as it
        "techniqueModel": eval::describe_technique_model(yames_lib::detect::technique::asked().as_deref(), yames_lib::detect::technique::loaded_bytes())
            + &tech_shift_arg.as_ref().map(|v| format!(" (window shifted {v} ms)")).unwrap_or_default(),
        "benchSynth": synth::bench_synth(),
        // the verifier's experiment (card #141): recorded, so a run with it on is told apart
        "verifySoftRise": yames_lib::detect::verifier::soft_rise_rescue(),
        "benchFinger": if synth::SOFT_FINGER.load(std::sync::atomic::Ordering::Relaxed) { "soft" } else { "synth" },
        "techniqueRanTakes": takes.iter().filter(|t| t.technique_ran).count(),
        "techniqueFailedNotes": takes.iter().map(|t| t.technique_failed as u64).sum::<u64>(),
        "noteModel": if !has_model { "none".to_string() } else if let Some(p) = yames_lib::detect::candidate::asked() { format!("candidate {p}") } else { "basic-pitch icassp-2022".to_string() },
    });
    let doc = json!({ "about": about, "metrics": metrics, "takes": takes });
    let write = |name: &str, body: String| -> Result<(), String> {
        let p = out_dir.join(name);
        std::fs::write(&p, body).map_err(|e| format!("{}: {e}", p.display()))
    };
    write("results.json", serde_json::to_string_pretty(&doc).map_err(|e| e.to_string())?)?;
    write("results.md", eval::markdown(&about, &metrics, &takes, &chains, has_model) + &harmony::markdown(&metrics))?;
    if want_notes {
        let mut body = String::new();
        for r in &rows {
            body.push_str(&serde_json::to_string(r).map_err(|e| e.to_string())?);
            body.push('\n');
        }
        write("notes.jsonl", body)?;
    }
    eprintln!("{} Takes, {} notes in {:.0} s -> {}", takes.len(), rows.len(), started.elapsed().as_secs_f64(), out_dir.display());

    // each bench synth version has its own baselines: v1 `fast.json`, v2 `fast-synth2.json`
    let synth_suffix = if mode_name != "recordings" && synth::bench_synth() >= 2 { format!("-synth{}", synth::bench_synth()) } else { String::new() };
    let baseline_path = baseline_arg.unwrap_or_else(|| repo_root().join("plans/detection/baselines").join(format!("{mode_name}{synth_suffix}{}.json", if has_model { "" } else { "-no-model" })));
    if update {
        // never overwrite one synth version's baseline with another's
        if let Ok(raw) = std::fs::read_to_string(&baseline_path) {
            if let Ok(old) = serde_json::from_str::<eval::Baseline>(&raw) {
                if mode_name != "recordings" && eval::bench_synth_of(&old.about) != eval::bench_synth_of(&about) {
                    return Err(format!("{}: a bench synth {} baseline, this run is {}: not overwritten", baseline_path.display(), eval::bench_synth_of(&old.about), eval::bench_synth_of(&about)));
                }
            }
        }
        let base = eval::Baseline { about: about.clone(), metrics: metrics.clone(), verifier_times: eval::verifier_times(&rows) };
        if let Some(parent) = baseline_path.parent() {
            std::fs::create_dir_all(parent).map_err(|e| e.to_string())?;
        }
        // one metric a line, four decimals: a diff of this file reads as a list of what moved
        let mut body = format!("{{\n\"about\": {},\n\"metrics\": {{\n", base.about);
        let n = base.metrics.len();
        for (i, (k, m)) in base.metrics.iter().enumerate() {
            let better = serde_json::to_string(&m.better).map_err(|e| e.to_string())?;
            body.push_str(&format!("{}: {{\"value\": {:.4}, \"n\": {}, \"better\": {}}}{}\n", serde_json::to_string(k).map_err(|e| e.to_string())?, m.value, m.n, better, if i + 1 < n { "," } else { "" }));
        }
        // the confirmed notes' verifier times, one Take a line, for the
        // paired timing check (`eval::paired_scatter`)
        body.push_str("},\n\"verifierTimes\": {\n");
        let n = base.verifier_times.len();
        for (i, (take, times)) in base.verifier_times.iter().enumerate() {
            let times = serde_json::to_string(times).map_err(|e| e.to_string())?;
            body.push_str(&format!("{}: {times}{}\n", serde_json::to_string(take).map_err(|e| e.to_string())?, if i + 1 < n { "," } else { "" }));
        }
        body.push_str("}\n}\n");
        std::fs::write(&baseline_path, body).map_err(|e| format!("{}: {e}", baseline_path.display()))?;
        eprintln!("baseline written: {}", baseline_path.display());
    }
    if check {
        let raw = std::fs::read_to_string(&baseline_path).map_err(|e| format!("{}: {e} (run with --update-baseline to make one)", baseline_path.display()))?;
        let base: eval::Baseline = serde_json::from_str(&raw).map_err(|e| format!("{}: {e}", baseline_path.display()))?;
        // a baseline rendered by another synth version is other audio: never compared
        let (now_synth, base_synth) = (eval::bench_synth_of(&about), eval::bench_synth_of(&base.about));
        if mode_name != "recordings" && now_synth != base_synth {
            return Err(format!("{}: made with bench synth {base_synth}, this run is {now_synth} (pass --bench-synth {base_synth}, or the other version's baseline)", baseline_path.display()));
        }
        // timing over the notes both models confirm, when the baseline kept them
        let paired = (!base.verifier_times.is_empty()).then(|| eval::paired_scatter(&rows, &base.verifier_times));
        let outcome = eval::check(&metrics, &about, &base, paired.as_ref(), allow_other_tech_model);
        for line in &outcome.improvements {
            println!("better   {line}");
        }
        for key in &outcome.missing {
            println!("missing  {key}: in the baseline, not measured by this run");
        }
        for key in &outcome.unpaired {
            println!("unpaired {key}: no confirmed note shared with the baseline, timing not compared");
        }
        for line in &outcome.advisory {
            println!("advisory {line}: the baseline timed fewer than {} notes, or an advisory slide cell (MEASURE.md), not gated", eval::TIMING_MIN_N);
        }
        if !outcome.tech_skipped.is_empty() {
            println!(
                "skipped  {} gated tech| cells: the baseline's technique model is `{}`, this run's `{}`",
                outcome.tech_skipped.len(),
                eval::technique_model(&base.about),
                eval::technique_model(&about)
            );
        }
        for line in &outcome.regressions {
            println!("WORSE    {line}");
        }
        for line in &outcome.tech_failures {
            println!("FAILED   {line}");
        }
        // the skipped tech| cells were not compared
        let gated = base.metrics.values().filter(|m| m.better != eval::Better::Info).count() - outcome.tech_skipped.len() - outcome.advisory_cells;
        println!(
            "{} gated metrics against {} ({} timing cells under {} notes in the baseline advisory, {} gated though this run's count fell below it): {} worse, {} better, {} missing, {} timing cells unpaired",
            gated,
            baseline_path.display(),
            outcome.advisory_cells,
            eval::TIMING_MIN_N,
            outcome.count_fell,
            outcome.regressions.len(),
            outcome.improvements.len(),
            outcome.missing.len(),
            outcome.unpaired.len()
        );
        if !outcome.regressions.is_empty() || !outcome.missing.is_empty() || !outcome.tech_failures.is_empty() {
            return Ok(ExitCode::from(1));
        }
        if !outcome.improvements.is_empty() {
            println!("(improvements are not failures; re-run with --update-baseline to keep them)");
        }
    }
    Ok(ExitCode::SUCCESS)
}

/// The free-play engine on GuitarSet (`MEASURE.md`, "Free play").
fn harmony_cmd(mut args: Args) -> Result<ExitCode, String> {
    let root = args.value("--guitarset").map(PathBuf::from).ok_or_else(|| USAGE.to_string())?;
    let jobs: usize = args.value("--jobs").and_then(|v| v.parse().ok()).unwrap_or(4);
    let limit = args.value("--limit").and_then(|v| v.parse().ok());
    let out_dir = args.value("--out").map(PathBuf::from).unwrap_or_else(|| repo_root().join(".detect-bench").join("harmony-guitarset"));
    if !model::compiled() {
        return Err("the free-play engine reads notes from the note model: build with `--features detect-tract`".into());
    }
    std::fs::create_dir_all(&out_dir).map_err(|e| format!("{}: {e}", out_dir.display()))?;
    let metrics = harmony::run_guitarset(&root, jobs, limit)?;
    let md = format!("# Free play on GuitarSet\n\n`gs_mic` is the microphone recording through the note model; `gs_annotation` is the annotated notes through the same engine (a perfect capture layer).\n\n{}", harmony::markdown(&metrics));
    std::fs::write(out_dir.join("results.md"), &md).map_err(|e| e.to_string())?;
    std::fs::write(out_dir.join("results.json"), serde_json::to_string_pretty(&json!({ "metrics": metrics })).map_err(|e| e.to_string())?).map_err(|e| e.to_string())?;
    print!("{md}");
    Ok(ExitCode::SUCCESS)
}

fn render(mut args: Args) -> Result<ExitCode, String> {
    if args.0.is_empty() {
        return Err(USAGE.into());
    }
    let out_dir = PathBuf::from(args.0.remove(0));
    let (cases, _, _) = collect_cases(&mut args)?;
    std::fs::create_dir_all(&out_dir).map_err(|e| e.to_string())?;
    // the audio's synth version, beside the Takes (card #140)
    std::fs::write(out_dir.join("bench-synth.json"), json!({ "benchSynth": synth::bench_synth() }).to_string()).map_err(|e| e.to_string())?;
    for case in &cases {
        let (samples, rate) = audio_of(case)?;
        let wav = out_dir.join(format!("{}.wav", case.meta.name));
        write_wav(&wav, &samples, rate)?;
        let mut job = job_of(&case.meta);
        job.audio = format!("{}.wav", case.meta.name);
        std::fs::write(out_dir.join(format!("{}.job.json", case.meta.name)), serde_json::to_string(&job).map_err(|e| e.to_string())?).map_err(|e| e.to_string())?;
        std::fs::write(out_dir.join(format!("{}.truth.json", case.meta.name)), serde_json::to_string(&case.meta).map_err(|e| e.to_string())?).map_err(|e| e.to_string())?;
    }
    eprintln!("{} Takes written to {}", cases.len(), out_dir.display());
    Ok(ExitCode::SUCCESS)
}

fn write_wav(path: &Path, samples: &[f32], rate: u32) -> Result<(), String> {
    let spec = hound::WavSpec { channels: 1, sample_rate: rate, bits_per_sample: 16, sample_format: hound::SampleFormat::Int };
    let mut w = hound::WavWriter::create(path, spec).map_err(|e| format!("{}: {e}", path.display()))?;
    for s in samples {
        w.write_sample((s.clamp(-1.0, 1.0) * 32767.0) as i16).map_err(|e| e.to_string())?;
    }
    w.finalize().map_err(|e| e.to_string())
}

fn replay_cmd(mut args: Args) -> Result<ExitCode, String> {
    let no_model = args.flag("--no-model");
    let job_path = args.value("--job").map(PathBuf::from);
    let out_dir = args.value("--out").map(PathBuf::from);
    if args.0.len() != 1 {
        return Err(USAGE.into());
    }
    let mut audio = PathBuf::from(&args.0[0]);
    // `replay take.job.json` works too: the sidecar names its audio
    let mut job_path = job_path;
    if audio.extension().and_then(|e| e.to_str()) == Some("json") {
        job_path = Some(audio.clone());
    } else if job_path.is_none() {
        let beside = PathBuf::from(format!("{}.job.json", audio.with_extension("").display()));
        if beside.exists() {
            job_path = Some(beside);
        }
    }
    let job: Job = match &job_path {
        Some(p) => {
            let raw = std::fs::read_to_string(p).map_err(|e| format!("{}: {e}", p.display()))?;
            let job: Job = serde_json::from_str(&raw).map_err(|e| format!("{}: {e}", p.display()))?;
            if audio.extension().and_then(|e| e.to_str()) == Some("json") {
                let named = PathBuf::from(&job.audio);
                audio = if named.is_absolute() { named } else { p.parent().unwrap_or(Path::new(".")).join(named) };
            }
            job
        }
        None => Job { bpm: 120.0, ..Job::default() },
    };
    let (samples, rate) = decode_mono_file(&audio)?;
    let mut loaded = if model::compiled() && !no_model { Some(model::load()?) } else { None };
    let out = run_take(&samples, rate, &job, loaded.as_mut(), &Options { keep_track: true, tech_shift_ms: 0.0 });
    let doc = replay::document(&samples, rate, &job, &out, &audio.display().to_string());
    let out_dir = out_dir.unwrap_or_else(|| audio.parent().unwrap_or(Path::new(".")).to_path_buf());
    std::fs::create_dir_all(&out_dir).map_err(|e| e.to_string())?;
    let stem = audio.file_stem().and_then(|s| s.to_str()).unwrap_or("take");
    let json_path = out_dir.join(format!("{stem}.replay.json"));
    let html_path = out_dir.join(format!("{stem}.replay.html"));
    std::fs::write(&json_path, serde_json::to_string(&doc).map_err(|e| e.to_string())?).map_err(|e| e.to_string())?;
    std::fs::write(&html_path, replay::html(&doc)).map_err(|e| e.to_string())?;
    // the short version on stdout
    if let Some(report) = &out.report {
        let g = &report.grade;
        println!("verdict {:?}  due {} heard {} missed {} extra {}  evenness {:?}  lag {:.1} ms", g.verdict, g.due, g.heard, g.missed, g.extra, g.evenness, g.calibration.offset_ms);
        if let Some(p) = &g.pass {
            println!("pass {:?}  not assessed {:?}", p.verdict, p.not_assessed);
        }
        for k in &out.verifier.kinds {
            println!("verifier {:?}: due {} sounded {} not sounded {} wrong {} couldn't tell {}", k.kind, k.due, k.sounded, k.not_sounded, k.wrong, k.unsure);
        }
    } else {
        println!("{} onsets in {:.1} s (no schedule given: free play)", out.detected.onsets.len(), out.seconds);
    }
    println!("{}\n{}", json_path.display(), html_path.display());
    Ok(ExitCode::SUCCESS)
}

/// CPU seconds this thread has used, where the platform says.
fn thread_cpu_s() -> Option<f64> {
    #[cfg(unix)]
    {
        let mut ts = libc::timespec { tv_sec: 0, tv_nsec: 0 };
        // SAFETY: a plain clock read into a local.
        if unsafe { libc::clock_gettime(libc::CLOCK_THREAD_CPUTIME_ID, &mut ts) } == 0 {
            return Some(ts.tv_sec as f64 + ts.tv_nsec as f64 / 1e9);
        }
    }
    None
}

fn cost(mut args: Args) -> Result<ExitCode, String> {
    let seconds: f64 = args.value("--seconds").and_then(|v| v.parse().ok()).unwrap_or(60.0);
    // a minute of the bench's own playing: sixteenths on the DI chain
    let packs = repo_root().join("src/paths/packs");
    let cases = cases::synthetic(&packs, &Mode { fast: true, chains: vec!["di".into()] })?;
    let case = cases.iter().find(|c| c.meta.category == "picked" && c.meta.style == "good").ok_or("no picked Take")?;
    let (one, rate) = audio_of(case)?;
    let mut samples = Vec::new();
    while (samples.len() as f64) < seconds * rate as f64 {
        samples.extend_from_slice(&one);
    }
    samples.truncate((seconds * rate as f64) as usize);
    // Loading (reading the archive, optimising the graph): what the first
    // verifier run of a session pays unless the model was warmed
    // (`model::warm_in_background`). The second load is the same work with
    // the code and the allocator warm.
    let runtime = args.value("--runtime");
    let load = |name: &Option<String>| match name {
        Some(name) => model::load_runtime(name),
        None => model::load(),
    };
    let (lc, lw) = (thread_cpu_s(), std::time::Instant::now());
    let mut m = load(&runtime)?;
    let (load_cpu, load_wall) = (thread_cpu_s().zip(lc).map(|(a, b)| a - b), lw.elapsed().as_secs_f64());
    let lw = std::time::Instant::now();
    drop(load(&runtime)?);
    let reload_wall = lw.elapsed().as_secs_f64();
    // The first window through a fresh model against a later one.
    let silence = vec![0.0f32; model::WINDOW_SAMPLES];
    let lw = std::time::Instant::now();
    m.infer(&silence)?;
    let first_window = lw.elapsed().as_secs_f64();
    let lw = std::time::Instant::now();
    m.infer(&silence)?;
    let later_window = lw.elapsed().as_secs_f64();
    let _ = yames_lib::detect::analyse(m.as_mut(), &samples[..rate as usize * 2], rate)?; // warm
    let (c0, w0) = (thread_cpu_s(), std::time::Instant::now());
    let a = yames_lib::detect::analyse(m.as_mut(), &samples, rate)?;
    let (cpu, wall) = (thread_cpu_s().zip(c0).map(|(a, b)| a - b), w0.elapsed().as_secs_f64());
    let per_min = |s: f64| s * 60.0 / a.seconds;
    // The other half of the post-Take pass: the shipped pitch track, which the
    // right-notes pass and the curves share (`score::notes::LateScratch`).
    let t0 = std::time::Instant::now();
    let _ = std::hint::black_box(yames_lib::pitch::track(&samples, rate, &yames_lib::pitch::PitchConfig::guitar()));
    let track_wall = t0.elapsed().as_secs_f64();
    // the same pass with a model that answers zeros at once: what is left
    // of the cost is resampling and the envelope, so the difference is the
    // model alone
    struct Zeros;
    impl model::NoteModel for Zeros {
        fn infer(&mut self, _: &[f32]) -> Result<model::WindowOut, String> {
            let n = model::WINDOW_FRAMES * model::PITCHES;
            Ok(model::WindowOut { note: vec![0.0; n], onset: vec![0.0; n] })
        }
        fn runtime(&self) -> &'static str {
            "zeros"
        }
    }
    let c1 = thread_cpu_s();
    let _ = yames_lib::detect::analyse(&mut Zeros, &samples, rate)?;
    let overhead = thread_cpu_s().zip(c1).map(|(a, b)| a - b);
    let model_cpu = cpu.zip(overhead).map(|(a, b)| a - b);
    // The technique classifier, when `YAMES_TECH_MODEL` asks for it: one
    // window per onset at four onsets a second, after a resample of its own
    // (what `score::verify::check_techniques` does once per Take).
    let technique = match yames_lib::detect::technique::asked() {
        None => serde_json::Value::Null,
        // an error is reported here, as the app falls back silently: the
        // rest of `cost` does not depend on it
        Some(path) => (|| -> Result<serde_json::Value, String> {
            use yames_lib::detect::technique;
            let lw = std::time::Instant::now();
            let mut t = technique::load(&path)?;
            let load_wall = lw.elapsed().as_secs_f64();
            // the verifier reads the audio `analyse` already resampled
            // (`Analysis::audio`), so there is no resample of its own
            let onsets: Vec<f64> = (0..(a.seconds * 4.0) as usize).map(|k| 0.1 + k as f64 * 0.25).collect();
            let c1 = thread_cpu_s();
            for at in &onsets {
                std::hint::black_box(t.classify(&technique::window_at(&a.audio, *at))?);
            }
            let c2 = thread_cpu_s();
            let classify = c2.zip(c1).map(|(a, b)| a - b);
            Ok(json!({
                "model": path,
                "loadWallSeconds": load_wall,
                "onsets": onsets.len(),
                "cpuMsPerOnset": classify.map(|c| c * 1000.0 / onsets.len().max(1) as f64),
                "cpuSecondsPerMinuteOfAudioAt4OnsetsPerSecond": classify.map(per_min),
            }))
        })()
        .unwrap_or_else(|e| json!({ "model": path, "error": e })),
    };
    println!("{}", json!({
        "technique": technique,
        "pitchTrackWallSeconds": track_wall,
        "trackerGradeAtSeconds": track_wall,
        "fullGradeAtSeconds": track_wall + wall,
        "modelLoadWallSeconds": load_wall,
        "modelLoadCpuSeconds": load_cpu,
        "modelReloadWallSeconds": reload_wall,
        "firstWindowWallSeconds": first_window,
        "laterWindowWallSeconds": later_window,
        "runtime": m.runtime(),
        "audioSeconds": a.seconds,
        "wallSeconds": wall,
        "cpuSecondsThisThread": cpu,
        "wallSecondsPerMinuteOfAudio": per_min(wall),
        "cpuSecondsPerMinuteOfAudio": cpu.map(per_min),
        "timesRealTime": a.seconds / wall,
        "modelOnlyCpuSecondsPerMinuteOfAudio": model_cpu.map(per_min),
        "note": "resample + model + envelope, one intra-op thread; CPU time is this thread's own, so it holds on a busy machine",
    }));
    Ok(ExitCode::SUCCESS)
}

/// The largest posterior difference `parity` lets through. The two runtimes
/// measured 1.8e-4 apart at most (`plans/detection/RUNTIME.md`).
const PARITY_MAX_ABS_DIFF: f32 = 1e-3;

/// Two runtimes over the same audio: the largest difference between their
/// posteriors, how many values land on different sides of the verifier's
/// thresholds, and how many notes the verifier or the late grade calls
/// differently (`plans/detection/RUNTIME.md`). Exits 1 when a posterior
/// differs by more than [`PARITY_MAX_ABS_DIFF`], when either runtime gave a
/// value that is not a finite number, or when any verdict differs. A
/// posterior that merely crosses a threshold is reported, not failed on:
/// what the player sees is the verdict.
fn parity(mut args: Args) -> Result<ExitCode, String> {
    let a_name = args.value("--a").unwrap_or_else(|| "tract".into());
    let b_name = args.value("--b").unwrap_or_else(|| "ort".into());
    let (cases, mode_name, _) = collect_cases(&mut args)?;
    let mut a = model::load_runtime(&a_name)?;
    let mut b = model::load_runtime(&b_name)?;
    let (mut max_note, mut max_onset, mut sum, mut values, mut non_finite) = (0.0f32, 0.0f32, 0.0f64, 0usize, 0usize);
    let mut flips = [0usize; 3];
    const CUTS: [f32; 3] = [0.3, 0.5, 0.7];
    let (mut ta, mut tb, mut seconds) = (0.0f64, 0.0f64, 0.0f64);
    let (mut notes, mut verdict_flips, mut grade_flips) = (0usize, 0usize, 0usize);
    let mut flipped_in: Vec<String> = Vec::new();
    let started = std::time::Instant::now();
    for (i, case) in cases.iter().enumerate() {
        let (samples, rate) = audio_of(case)?;
        let job = job_of(&case.meta);
        let oa = run_take(&samples, rate, &job, Some(&mut a), &Options { keep_track: false, tech_shift_ms: 0.0 });
        let ob = run_take(&samples, rate, &job, Some(&mut b), &Options { keep_track: false, tech_shift_ms: 0.0 });
        ta += oa.cost.model_ms / 1000.0;
        tb += ob.cost.model_ms / 1000.0;
        let (Some(pa), Some(pb)) = (oa.analysis.as_ref(), ob.analysis.as_ref()) else {
            return Err(format!("{}: a runtime gave no posteriors", case.meta.name));
        };
        seconds += pa.seconds;
        for (xs, ys, max) in [(&pa.posteriors.note, &pb.posteriors.note, &mut max_note), (&pa.posteriors.onset, &pb.posteriors.onset, &mut max_onset)] {
            if xs.len() != ys.len() {
                return Err(format!("{}: {} vs {} values", case.meta.name, xs.len(), ys.len()));
            }
            for (x, y) in xs.iter().zip(ys.iter()) {
                values += 1;
                // counted apart: `f32::max` drops a NaN, so it would never
                // show in the maximum
                if !x.is_finite() || !y.is_finite() {
                    non_finite += 1;
                    continue;
                }
                let d = (x - y).abs();
                *max = max.max(d);
                sum += d as f64;
                for (k, c) in CUTS.iter().enumerate() {
                    if (*x >= *c) != (*y >= *c) {
                        flips[k] += 1;
                    }
                }
            }
        }
        // The verdicts: what the verifier says of each note (and the pitch
        // it heard instead), and the right-notes state the late grade counts.
        let said = |o: &harness::Outcome| -> Vec<_> { o.verifier.notes.iter().map(|n| (n.result, n.heard, n.heard_midi)).collect() };
        let (va, vb) = (said(&oa), said(&ob));
        notes += va.len().max(vb.len());
        let v = if oa.verifier.status != ob.verifier.status || va.len() != vb.len() {
            va.len().max(vb.len()).max(1)
        } else {
            va.iter().zip(&vb).filter(|(x, y)| x != y).count()
        };
        let g = if oa.final_states.len() != ob.final_states.len() {
            oa.final_states.len().max(ob.final_states.len()).max(1)
        } else {
            oa.final_states.iter().zip(&ob.final_states).filter(|(x, y)| x != y).count()
        };
        if v + g > 0 && flipped_in.len() < 20 {
            flipped_in.push(case.meta.name.clone());
        }
        verdict_flips += v;
        grade_flips += g;
        if (i + 1) % 100 == 0 {
            eprintln!("{}/{} Takes after {:.0} s", i + 1, cases.len(), started.elapsed().as_secs_f64());
        }
    }
    let ok = non_finite == 0 && max_note <= PARITY_MAX_ABS_DIFF && max_onset <= PARITY_MAX_ABS_DIFF && verdict_flips == 0 && grade_flips == 0;
    println!("{}", serde_json::to_string_pretty(&json!({
        "mode": mode_name,
        "takes": cases.len(),
        "audioSeconds": seconds,
        "a": a.runtime(),
        "b": b.runtime(),
        "values": values,
        "nonFiniteValues": non_finite,
        "maxAbsDiffNote": max_note,
        "maxAbsDiffOnset": max_onset,
        "maxAbsDiffAllowed": PARITY_MAX_ABS_DIFF,
        "meanAbsDiff": sum / values.max(1) as f64,
        "thresholdFlips": { "0.3": flips[0], "0.5": flips[1], "0.7": flips[2] },
        "verifiedNotes": notes,
        "verifierVerdictFlips": verdict_flips,
        "lateGradeNoteFlips": grade_flips,
        "takesWithAFlip": flipped_in,
        "benchSynth": synth::bench_synth(),
        "parity": if ok { "ok" } else { "FAILED" },
        "wallSecondsPerMinuteA": ta * 60.0 / seconds,
        "wallSecondsPerMinuteB": tb * 60.0 / seconds,
        "note": "each Take through the whole bench path on both runtimes: posteriors (resample + model, the verifier's input), the verifier's verdicts and the late grade's note states; wall time includes resampling and the envelope",
    })).map_err(|e| e.to_string())?);
    if !ok {
        eprintln!("parity FAILED: {non_finite} non-finite value(s), max abs diff {} (allowed {PARITY_MAX_ABS_DIFF}), {verdict_flips} verifier verdict(s) and {grade_flips} late-grade note state(s) differ", max_note.max(max_onset));
        return Ok(ExitCode::from(1));
    }
    Ok(ExitCode::SUCCESS)
}

fn main() -> ExitCode {
    let mut argv: Vec<String> = std::env::args().skip(1).collect();
    if argv.is_empty() {
        eprint!("{USAGE}");
        return ExitCode::from(2);
    }
    let cmd = argv.remove(0);
    let args = Args(argv);
    let result = match cmd.as_str() {
        "run" => run(args),
        "replay" => replay_cmd(args),
        "render" => render(args),
        "cost" => cost(args),
        "parity" => parity(args),
        "harmony" => harmony_cmd(args),
        _ => Err(USAGE.to_string()),
    };
    match result {
        Ok(code) => code,
        Err(e) => {
            eprintln!("{e}");
            ExitCode::from(2)
        }
    }
}
