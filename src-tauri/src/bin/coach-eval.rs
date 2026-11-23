//! The tool eval's model half (DESIGN C3b; leg c3b1a): generate only.
//!
//!   coach-eval --gguf <model.gguf> --requests <requests.jsonl> --outcomes <outcomes.jsonl>
//!
//! Reads one `coach::AskRequest` per line (as `scripts/coach-eval.mjs`
//! writes them: the request plus the item's `id`), loads the model the way the
//! app's selector does (`load_model`), runs each request through the same Ask
//! path as the `coach_ask` command (`coach::ask`: its grammar precheck, its
//! deadline, the cached prefix), and writes one outcome per line: the
//! `AskOutcome` as the webview gets it (`status`, `text`, `promptMs`,
//! `totalMs`, `prefixCached`) plus `id`, or `{"status":"error","error":...}`
//! for a request Rust refused. Scoring is the script's.
//!
//! Needs `--features coach-llm` (or a GPU backend); without it the binary
//! says so and exits 2. The CPU build is what the smoke run uses.
//!
//! Leg advw: how long a generation holds the worker, and what that does to an
//! Ask turn sent behind it:
//!
//!   coach-eval --gguf <model.gguf> --generate <report|summary|chat|tip> \
//!     --context <file> [--repeat N] [--behind <requests.jsonl> [--behind-after-ms M]]
//!
//! Runs the generation `N` times (default 10) through `coach::generate`, the
//! path `coach_generate` takes, and prints each wall time and the median, p90
//! and max. With `--behind`, a request from the file (cycled) is sent through
//! `coach::ask` `M` ms (default 200) after each generation starts, its deadline
//! raised to 60 s so it waits as long as the worker is held; its wall time
//! (queue and run together) and status are printed beside the generation's.

#[cfg(feature = "coach-llm")]
fn percentile(sorted: &[f64], p: f64) -> f64 {
    if sorted.is_empty() {
        return f64::NAN;
    }
    let i = ((sorted.len() as f64 - 1.0) * p).round() as usize;
    sorted[i.min(sorted.len() - 1)]
}

#[cfg(feature = "coach-llm")]
fn summary(label: &str, ms: &[f64]) {
    let mut sorted = ms.to_vec();
    sorted.sort_by(|a, b| a.partial_cmp(b).unwrap_or(std::cmp::Ordering::Equal));
    eprintln!(
        "[coach-eval] {label}: n {} median {:.0} ms, p90 {:.0} ms, max {:.0} ms",
        sorted.len(),
        percentile(&sorted, 0.5),
        percentile(&sorted, 0.9),
        sorted.last().copied().unwrap_or(f64::NAN)
    );
}

/// Leg advw's mode: the generation's hold on the worker, and an Ask turn behind it.
#[cfg(feature = "coach-llm")]
fn run_generate(gguf: &str, kind: &str, context: &str, repeat: usize, behind: Option<&str>, after_ms: u64) -> Result<(), String> {
    use std::time::{Duration, Instant};
    use yames_lib::probe::{ask, create_shared_engine, generate, load_model, AskRequest, GenKind, CURRENT_BRAIN_FAMILY};

    let kind = match kind {
        "report" => GenKind::Report,
        "summary" => GenKind::Summary,
        "chat" => GenKind::Chat,
        "tip" => GenKind::Tip,
        other => return Err(format!("--generate: unknown kind {other}")),
    };
    let context = std::fs::read_to_string(context).map_err(|e| format!("{context}: {e}"))?;
    let mut checks: Vec<serde_json::Value> = Vec::new();
    if let Some(path) = behind {
        for line in std::fs::read_to_string(path).map_err(|e| format!("{path}: {e}"))?.lines() {
            if line.trim().is_empty() {
                continue;
            }
            let mut value: serde_json::Value = serde_json::from_str(line).map_err(|e| format!("{path}: {e}"))?;
            if let Some(map) = value.as_object_mut() {
                map.insert("deadlineMs".into(), serde_json::json!(60_000));
            }
            checks.push(value);
        }
        if checks.is_empty() {
            return Err(format!("{path}: no requests"));
        }
    }

    let engine = create_shared_engine();
    let started = Instant::now();
    if !load_model(&engine, std::path::Path::new(gguf), Some(CURRENT_BRAIN_FAMILY), "eval model")? {
        return Err(format!("the model did not load: {gguf}"));
    }
    eprintln!("[coach-eval] loaded {gguf} in {:.1} s", started.elapsed().as_secs_f64());
    // One generation first, unmeasured: the first decode pays for warming the backend.
    let _ = generate(&engine, kind, &context);

    let mut gen_ms = Vec::new();
    let mut ask_ms = Vec::new();
    for i in 0..repeat {
        let t0 = Instant::now();
        let worker = {
            let engine = engine.clone();
            let context = context.clone();
            std::thread::spawn(move || {
                let out = generate(&engine, kind, &context);
                (t0.elapsed().as_secs_f64() * 1000.0, out)
            })
        };
        let mut behind_line = String::new();
        if !checks.is_empty() {
            std::thread::sleep(Duration::from_millis(after_ms));
            let mut value = checks[i % checks.len()].clone();
            if let Some(map) = value.as_object_mut() {
                map.insert("generationId".into(), serde_json::json!(9_000_000 + i as u64));
            }
            let req: AskRequest = serde_json::from_value(value).map_err(|e| e.to_string())?;
            let t1 = Instant::now();
            let outcome = ask(&engine, &req);
            let waited = t1.elapsed().as_secs_f64() * 1000.0;
            ask_ms.push(waited);
            let status = match &outcome {
                Ok(o) => serde_json::to_value(o).ok().and_then(|v| v.get("status").and_then(|s| s.as_str()).map(str::to_string)).unwrap_or_default(),
                Err(e) => format!("error {e}"),
            };
            behind_line = format!(", the turn behind it (sent at +{after_ms} ms) {waited:.0} ms, {status}");
        }
        let (ms, out) = worker.join().map_err(|_| "the generation thread panicked".to_string())?;
        gen_ms.push(ms);
        let words = out.as_deref().map(|s| s.split_whitespace().count()).unwrap_or(0);
        eprintln!("[coach-eval] {} {i}: {ms:.0} ms, {words} words{behind_line}", if out.is_ok() { "ok" } else { "failed" });
    }
    summary("generation", &gen_ms);
    if !ask_ms.is_empty() {
        summary("turn behind it", &ask_ms);
    }
    Ok(())
}

use std::process::ExitCode;

#[cfg(not(feature = "coach-llm"))]
fn main() -> ExitCode {
    eprintln!("coach-eval: this build has no LLM; build with --features coach-llm");
    ExitCode::from(2)
}

#[cfg(feature = "coach-llm")]
fn main() -> ExitCode {
    match run() {
        Ok(()) => ExitCode::SUCCESS,
        Err(e) => {
            eprintln!("coach-eval: {e}");
            ExitCode::from(2)
        }
    }
}

#[cfg(feature = "coach-llm")]
fn run() -> Result<(), String> {
    use std::io::{BufRead, Write};
    use std::time::Instant;
    use yames_lib::probe::{ask, create_shared_engine, load_model, AskRequest, CURRENT_BRAIN_FAMILY};

    let mut gguf = None;
    let mut requests = None;
    let mut outcomes = None;
    let mut gen_kind: Option<String> = None;
    let mut context: Option<String> = None;
    let mut repeat = 10usize;
    let mut behind: Option<String> = None;
    let mut after_ms = 200u64;
    let mut args = std::env::args().skip(1);
    while let Some(a) = args.next() {
        match a.as_str() {
            "--gguf" => gguf = args.next(),
            "--requests" => requests = args.next(),
            "--outcomes" => outcomes = args.next(),
            "--generate" => gen_kind = args.next(),
            "--context" => context = args.next(),
            "--repeat" => repeat = args.next().and_then(|v| v.parse().ok()).ok_or("--repeat needs a number")?,
            "--behind" => behind = args.next(),
            "--behind-after-ms" => after_ms = args.next().and_then(|v| v.parse().ok()).ok_or("--behind-after-ms needs a number")?,
            other => return Err(format!("unknown argument {other}")),
        }
    }
    if let Some(kind) = gen_kind {
        let (Some(gguf), Some(context)) = (gguf, context) else {
            return Err("usage: coach-eval --gguf <file> --generate <kind> --context <file> [--repeat N] [--behind <jsonl>]".into());
        };
        return run_generate(&gguf, &kind, &context, repeat, behind.as_deref(), after_ms);
    }
    let (Some(gguf), Some(requests), Some(outcomes)) = (gguf, requests, outcomes) else {
        return Err("usage: coach-eval --gguf <file> --requests <jsonl> --outcomes <jsonl>".into());
    };

    let engine = create_shared_engine();
    let started = Instant::now();
    // A bare GGUF has no `model.json` beside it: the family is asserted, as the probe does.
    if !load_model(&engine, std::path::Path::new(&gguf), Some(CURRENT_BRAIN_FAMILY), "eval model")? {
        return Err(format!("the model did not load: {gguf}"));
    }
    eprintln!("[coach-eval] loaded {gguf} in {:.1} s", started.elapsed().as_secs_f64());

    let input = std::fs::File::open(&requests).map_err(|e| format!("{requests}: {e}"))?;
    let mut out = std::io::BufWriter::new(std::fs::File::create(&outcomes).map_err(|e| format!("{outcomes}: {e}"))?);
    let mut n = 0usize;
    for line in std::io::BufReader::new(input).lines() {
        let line = line.map_err(|e| e.to_string())?;
        if line.trim().is_empty() {
            continue;
        }
        let value: serde_json::Value = serde_json::from_str(&line).map_err(|e| format!("request {n}: {e}"))?;
        let id = value.get("id").and_then(|v| v.as_str()).unwrap_or("").to_string();
        let req: AskRequest = serde_json::from_value(value).map_err(|e| format!("request {id}: {e}"))?;
        let mut outcome = match ask(&engine, &req) {
            Ok(o) => serde_json::to_value(&o).map_err(|e| e.to_string())?,
            Err(e) => serde_json::json!({ "status": "error", "error": e }),
        };
        if let Some(map) = outcome.as_object_mut() {
            map.insert("id".into(), serde_json::Value::String(id.clone()));
        }
        writeln!(out, "{outcome}").map_err(|e| e.to_string())?;
        out.flush().map_err(|e| e.to_string())?;
        n += 1;
        eprintln!("[coach-eval] {n} {id}: {}", outcome.get("status").and_then(|s| s.as_str()).unwrap_or("?"));
    }
    eprintln!("[coach-eval] {n} requests in {:.1} s", started.elapsed().as_secs_f64());
    Ok(())
}
