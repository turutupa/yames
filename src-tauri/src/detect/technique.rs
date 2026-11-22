//! A technique classifier (T1, `tools/ml/t1.py`), read from a file, asked one
//! question by the verifier: "the Exercise says hammer-on, pull-off or slide;
//! was that note picked instead?"
//!
//! `YAMES_TECH_MODEL=<file.nnef.tar>` turns it on (`tools/t1-nnef` writes the
//! archive: one onset's window in, 4,096 samples at 22,050 Hz from 46 ms
//! before the onset; seven class probabilities out, [`CLASSES`]). No shipped
//! build sets the variable, so no shipped build runs it; with it unset nothing
//! here is loaded or called. It is measured through the production path
//! (`detect-bench run`, `plans/ml/PROGRESS.md`, T1-2) like a candidate note
//! model (`candidate.rs`).
//!
//! It only ever adds a report: a legato note it calls picked with
//! p >= [`SURE`] is counted in its kind's `picked` tally
//! (`score::verify::KindTally`). It never changes a verdict or a grade, and
//! below the threshold it says nothing.

use super::model::MODEL_RATE;

/// The classes, in the model's output order (`tools/ml/factory/takes.py`).
pub const CLASSES: [&str; 7] = ["picked", "hammer", "pull", "slide", "tap", "palm_mute", "harmonic"];
/// Samples in, at [`MODEL_RATE`], and how many of them come before the onset.
pub const WINDOW: usize = 4096;
pub const PRE: usize = 1014;
/// The verifier's threshold: below it the classifier says nothing.
pub const SURE: f32 = 0.9;

/// One onset's class probabilities.
pub trait TechModel: Send {
    fn classify(&mut self, window: &[f32]) -> Result<[f32; 7], String>;
}

/// What the classifier said about one legato note.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum Answer {
    /// Picked, with p >= [`SURE`]: the written legato was not played legato.
    Picked,
    /// Hammer, pull, slide or tap together at p >= [`SURE`]: as written.
    Legato,
    /// Neither: it says nothing.
    Unsure,
}

pub fn answer(p: &[f32; 7]) -> Answer {
    if p[0] >= SURE {
        Answer::Picked
    } else if p[1] + p[2] + p[3] + p[4] >= SURE {
        Answer::Legato
    } else {
        Answer::Unsure
    }
}

/// The window for an onset at `t` seconds into `audio` (mono, [`MODEL_RATE`]),
/// zeros where it runs past either end.
pub fn window_at(audio: &[f32], t: f64) -> Vec<f32> {
    let start = (t * MODEL_RATE as f64).round() as i64 - PRE as i64;
    (0..WINDOW as i64)
        .map(|k| {
            let i = start + k;
            if i >= 0 && (i as usize) < audio.len() {
                audio[i as usize]
            } else {
                0.0
            }
        })
        .collect()
}

/// The file asked for, if any.
pub fn asked() -> Option<String> {
    asked_from(std::env::var("YAMES_TECH_MODEL").ok())
}

/// [`asked`] given the variable's value: unset and empty are both off.
pub fn asked_from(value: Option<String>) -> Option<String> {
    value.filter(|v| !v.is_empty())
}

/// FNV-1a of `bytes`: enough to tell two archives apart, not a security hash.
pub fn fnv1a(bytes: &[u8]) -> u64 {
    bytes.iter().fold(0xcbf2_9ce4_8422_2325u64, |h, b| (h ^ *b as u64).wrapping_mul(0x100_0000_01b3))
}

/// The size and [`fnv1a`] of the bytes [`load`] last read, whether or not
/// they made a model: what a run measured, even if the file is replaced
/// while it runs (`detect-bench`'s `about.techniqueModel`).
pub fn loaded_bytes() -> Option<(usize, u64)> {
    *LOADED.lock().unwrap_or_else(|e| e.into_inner())
}

static LOADED: std::sync::Mutex<Option<(usize, u64)>> = std::sync::Mutex::new(None);

#[cfg(feature = "detect-tract")]
pub fn load(path: &str) -> Result<Box<dyn TechModel>, String> {
    let bytes = std::fs::read(path).map_err(|e| format!("technique model `{path}`: {e}"))?;
    *LOADED.lock().unwrap_or_else(|e| e.into_inner()) = Some((bytes.len(), fnv1a(&bytes)));
    tract_backend::TractTech::from_nnef(&bytes).map(|m| Box::new(m) as Box<dyn TechModel>).map_err(|e| format!("technique model `{path}`: {e}"))
}

#[cfg(not(feature = "detect-tract"))]
pub fn load(path: &str) -> Result<Box<dyn TechModel>, String> {
    Err(format!("technique model `{path}`: this build has no tract runtime (feature `detect-tract`)"))
}

/// Not yet asked for; asked for and absent (`Some(None)`); or loaded.
pub(crate) type Slot = std::sync::Mutex<Option<Option<Box<dyn TechModel>>>>;

static SHARED: Slot = std::sync::Mutex::new(None);

/// The process's one classifier, loaded on first use when [`asked`], and
/// kept. `None` when it is not asked for, would not load (said once on stderr
/// and remembered) or panicked; otherwise `f`'s answer. The lock is held while
/// `f` runs, so `f` should be the classify calls and nothing else.
///
/// A panic in the classifier, loading or running, ends here: it retires this
/// model only (`Some(None)`, said once) and is not passed on. The caller is
/// inside the note model's lock (`detect::model::with_shared`), whose catch
/// would otherwise retire the note model for the rest of the process.
pub fn with_shared<R>(f: impl FnOnce(&mut dyn TechModel) -> R) -> Option<R> {
    with_slot(&SHARED, asked(), |p| load(p), f)
}

/// Load the classifier now, when it is asked for and not loaded yet. For the
/// note model's warm-up thread (`detect::model::warm_in_background`).
pub fn warm() {
    let _ = with_shared(|_| ());
}

/// [`with_shared`] over a given slot, path and loader.
pub(crate) fn with_slot<R>(
    slot: &Slot,
    path: Option<String>,
    load: impl FnOnce(&str) -> Result<Box<dyn TechModel>, String>,
    f: impl FnOnce(&mut dyn TechModel) -> R,
) -> Option<R> {
    use std::panic::{catch_unwind, AssertUnwindSafe};
    let path = path?;
    let mut slot = slot.lock().unwrap_or_else(|e| e.into_inner());
    let model = slot.get_or_insert_with(|| match catch_unwind(AssertUnwindSafe(|| load(&path))) {
        Ok(Ok(m)) => Some(m),
        Ok(Err(e)) => {
            eprintln!("[yames] {e}");
            None
        }
        Err(_) => {
            eprintln!("[yames] the technique model `{path}` panicked while loading; it is off for this session");
            None
        }
    });
    let m = model.as_mut()?;
    match catch_unwind(AssertUnwindSafe(|| f(m.as_mut()))) {
        Ok(r) => Some(r),
        Err(_) => {
            eprintln!("[yames] the technique model panicked while running; it is off for this session");
            // Left where it is rather than dropped, as the note model is
            // (`model::with_slot`): its state is whatever the panic left.
            if let Some(broken) = slot.replace(None).flatten() {
                std::mem::forget(broken);
            }
            None
        }
    }
}

/// Whether `p` reads as seven class probabilities: each in [0, 1] and summing
/// to 1, within float error. Logits of the same shape (a graph exported
/// without its softmax) do not.
pub fn is_probabilities(p: &[f32]) -> bool {
    const EPS: f32 = 1e-4;
    p.len() == 7 && p.iter().all(|v| v.is_finite() && (-EPS..=1.0 + EPS).contains(v)) && (p.iter().sum::<f32>() - 1.0).abs() <= 1e-3
}

#[cfg(feature = "detect-tract")]
mod tract_backend {
    use super::{is_probabilities, TechModel, WINDOW};
    use tract_nnef::prelude::*;

    pub struct TractTech {
        plan: std::sync::Arc<TypedRunnableModel>,
    }

    impl TractTech {
        pub fn from_nnef(archive: &[u8]) -> Result<Self, String> {
            let e = |e: TractError| format!("{e:?}");
            let model = tract_nnef::nnef().model_for_read(&mut std::io::Cursor::new(archive)).map_err(e)?;
            if model.input_outlets().map_err(e)?.len() != 1 || model.output_outlets().map_err(e)?.len() != 1 {
                return Err("a technique model has one input and one output".into());
            }
            let input = model.input_fact(0).map_err(e)?;
            if input.shape.as_concrete() != Some(&[1, WINDOW][..]) {
                return Err(format!("the technique model's input is {input:?}, not 1 x {WINDOW}"));
            }
            let output = model.output_fact(0).map_err(e)?;
            if output.shape.as_concrete() != Some(&[1, 7][..]) {
                return Err(format!("the technique model's output is {output:?}, not 1 x 7"));
            }
            let plan = model.into_optimized().map_err(e)?.into_runnable().map_err(e)?;
            let mut me = Self { plan };
            // Probe it once: an archive whose answers are not probabilities
            // (logits, say) would otherwise load and fill the tallies.
            let mut noise = 0x2545_f491_u32;
            let probe: Vec<f32> = (0..WINDOW)
                .map(|_| {
                    noise ^= noise << 13;
                    noise ^= noise >> 17;
                    noise ^= noise << 5;
                    (noise as f32 / u32::MAX as f32 - 0.5) * 0.2
                })
                .collect();
            for w in [vec![0.0f32; WINDOW], probe] {
                me.classify(&w)?;
            }
            Ok(me)
        }
    }

    impl TechModel for TractTech {
        fn classify(&mut self, window: &[f32]) -> Result<[f32; 7], String> {
            let e = |e: TractError| format!("{e:?}");
            let input = Tensor::from_shape(&[1, WINDOW], window).map_err(e)?;
            let out = self.plan.run(tvec!(input.into())).map_err(e)?;
            let t = out.first().ok_or("the technique model gave no output")?;
            let plain = t.try_as_plain_ram().map_err(e)?;
            let v = plain.as_slice::<f32>().map_err(e)?;
            let mut p = [0f32; 7];
            if !is_probabilities(v) {
                return Err(format!("the technique model answered {v:?}, not seven class probabilities"));
            }
            p.copy_from_slice(v);
            Ok(p)
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn it_answers_only_above_the_threshold() {
        assert_eq!(answer(&[0.95, 0.01, 0.01, 0.01, 0.0, 0.01, 0.01]), Answer::Picked);
        assert_eq!(answer(&[0.05, 0.5, 0.3, 0.1, 0.02, 0.02, 0.01]), Answer::Legato);
        assert_eq!(answer(&[0.89, 0.1, 0.0, 0.0, 0.0, 0.01, 0.0]), Answer::Unsure);
        assert_eq!(answer(&[0.3, 0.3, 0.1, 0.0, 0.0, 0.3, 0.0]), Answer::Unsure);
        // a palm mute or harmonic is neither claim
        assert_eq!(answer(&[0.0, 0.0, 0.0, 0.0, 0.0, 0.95, 0.05]), Answer::Unsure);
    }

    #[test]
    fn the_window_starts_46_ms_before_the_onset_and_pads_with_zeros() {
        let audio: Vec<f32> = (0..10_000).map(|i| i as f32).collect();
        let w = window_at(&audio, 2000.0 / MODEL_RATE as f64);
        assert_eq!(w.len(), WINDOW);
        assert_eq!(w[0], (2000 - PRE) as f32);
        assert_eq!(w[PRE], 2000.0);
        let early = window_at(&audio, 0.0);
        assert!(early[..PRE].iter().all(|v| *v == 0.0) && early[PRE] == 0.0 && early[PRE + 1] == 1.0);
        let late = window_at(&audio, 9_900.0 / MODEL_RATE as f64);
        assert!(late[PRE + 100..].iter().all(|v| *v == 0.0));
    }

    #[test]
    fn a_missing_file_does_not_load() {
        assert!(load("/nonexistent/t1.nnef.tar").is_err());
    }

    #[test]
    fn the_classes_are_the_trainers_in_its_order() {
        let src = include_str!("../../../tools/ml/factory/takes.py");
        let line = src.lines().find(|l| l.starts_with("CLASSES = (")).expect("takes.py names its CLASSES");
        let names: Vec<&str> = line.split('"').skip(1).step_by(2).collect();
        assert_eq!(names, CLASSES, "tools/ml/factory/takes.py reordered the classes: {line}");
    }

    #[test]
    fn probabilities_are_told_from_logits() {
        assert!(is_probabilities(&[0.95, 0.01, 0.01, 0.01, 0.0, 0.01, 0.01]));
        assert!(is_probabilities(&[1.0 / 7.0; 7]));
        assert!(!is_probabilities(&[2.1, -0.3, 0.4, 0.1, -1.0, 0.2, 0.0]), "logits");
        assert!(!is_probabilities(&[0.5, 0.0, 0.0, 0.0, 0.0, 0.0, 0.0]), "does not sum to 1");
        assert!(!is_probabilities(&[0.9, 0.1, 0.0, 0.0, 0.0, 0.0]), "six");
        assert!(!is_probabilities(&[f32::NAN, 0.0, 0.0, 0.0, 0.0, 0.0, 1.0]));
    }

    struct Panics(std::sync::Arc<std::sync::atomic::AtomicUsize>);
    impl TechModel for Panics {
        fn classify(&mut self, _: &[f32]) -> Result<[f32; 7], String> {
            self.0.fetch_add(1, std::sync::atomic::Ordering::SeqCst);
            panic!("the test technique model panics")
        }
    }

    #[test]
    fn a_panic_while_running_retires_the_classifier_and_stops_here() {
        use std::sync::atomic::{AtomicUsize, Ordering};
        let slot: Slot = std::sync::Mutex::new(None);
        let (runs, loads) = (std::sync::Arc::new(AtomicUsize::new(0)), AtomicUsize::new(0));
        for _ in 0..3 {
            let got = with_slot(
                &slot,
                Some("t1.nnef.tar".into()),
                |_| {
                    loads.fetch_add(1, Ordering::SeqCst);
                    Ok(Box::new(Panics(runs.clone())) as Box<dyn TechModel>)
                },
                |m| m.classify(&[0.0; WINDOW]),
            );
            assert!(got.is_none(), "no answer, and no panic reaches the caller");
        }
        assert_eq!((loads.load(Ordering::SeqCst), runs.load(Ordering::SeqCst)), (1, 1), "loaded once, run once");
        assert!(matches!(*slot.lock().unwrap(), Some(None)));
    }

    #[test]
    fn a_panic_while_loading_is_a_failed_load() {
        let slot: Slot = std::sync::Mutex::new(None);
        let loads = std::sync::atomic::AtomicUsize::new(0);
        for _ in 0..2 {
            let got = with_slot(
                &slot,
                Some("t1.nnef.tar".into()),
                |_| {
                    loads.fetch_add(1, std::sync::atomic::Ordering::SeqCst);
                    panic!("the test loader panics")
                },
                |_| (),
            );
            assert!(got.is_none());
        }
        assert_eq!(loads.load(std::sync::atomic::Ordering::SeqCst), 1);
    }

    #[test]
    fn unset_and_empty_are_off() {
        assert_eq!(asked_from(None), None);
        assert_eq!(asked_from(Some(String::new())), None);
        assert_eq!(asked_from(Some("t1d.nnef.tar".into())).as_deref(), Some("t1d.nnef.tar"));
    }

    #[test]
    fn not_asked_is_not_loaded() {
        let slot: Slot = std::sync::Mutex::new(None);
        let got = with_slot(&slot, None, |_| panic!("loaded without being asked"), |_| ());
        assert!(got.is_none());
        assert!(slot.lock().unwrap().is_none(), "not even a failed load is remembered");
    }

    /// A one-file tar (ustar) of `graph.nnef`: what `tools/t1-nnef` writes,
    /// minus the weights.
    #[cfg(feature = "detect-tract")]
    fn nnef_archive(graph: &str) -> Vec<u8> {
        let mut h = [0u8; 512];
        let field = |h: &mut [u8; 512], at: usize, v: &[u8]| h[at..at + v.len()].copy_from_slice(v);
        field(&mut h, 0, b"graph.nnef");
        field(&mut h, 100, b"0000644\0");
        field(&mut h, 108, b"0000000\0");
        field(&mut h, 116, b"0000000\0");
        field(&mut h, 124, format!("{:011o}\0", graph.len()).as_bytes());
        field(&mut h, 136, b"00000000000\0");
        field(&mut h, 148, b"        ");
        h[156] = b'0';
        field(&mut h, 257, b"ustar\000");
        let sum: u32 = h.iter().map(|b| *b as u32).sum();
        field(&mut h, 148, format!("{sum:06o}\0 ").as_bytes());
        let mut out = h.to_vec();
        out.extend_from_slice(graph.as_bytes());
        out.resize(512 + graph.len().div_ceil(512) * 512 + 1024, 0);
        out
    }

    #[cfg(feature = "detect-tract")]
    #[test]
    fn an_archive_that_answers_logits_does_not_load() {
        let graph = |last: &str| {
            format!(
                "version 1.0;\ngraph G(input) -> (output)\n{{\n  input = external<scalar>(shape = [1, {WINDOW}]);\n  s = slice(input, axes = [1], begin = [0], end = [7]);\n  output = {last};\n}}\n"
            )
        };
        // the same seven numbers, through a softmax and not
        let ok = tract_backend::TractTech::from_nnef(&nnef_archive(&graph("softmax(s, axes = [1])")));
        assert!(ok.is_ok(), "a softmax output loads: {:?}", ok.err());
        let logits = tract_backend::TractTech::from_nnef(&nnef_archive(&graph("add(mul(s, 3.0), 2.0)")));
        let err = logits.err().expect("logits are refused at load");
        assert!(err.contains("probabilities"), "{err}");
    }
}
