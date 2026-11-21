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
    std::env::var("YAMES_TECH_MODEL").ok().filter(|v| !v.is_empty())
}

#[cfg(feature = "detect-tract")]
pub fn load(path: &str) -> Result<Box<dyn TechModel>, String> {
    let bytes = std::fs::read(path).map_err(|e| format!("technique model `{path}`: {e}"))?;
    tract_backend::TractTech::from_nnef(&bytes).map(|m| Box::new(m) as Box<dyn TechModel>).map_err(|e| format!("technique model `{path}`: {e}"))
}

#[cfg(not(feature = "detect-tract"))]
pub fn load(path: &str) -> Result<Box<dyn TechModel>, String> {
    Err(format!("technique model `{path}`: this build has no tract runtime (feature `detect-tract`)"))
}

/// The process's one classifier, loaded on first use when [`asked`], and
/// kept. `f` gets `None` when it is not asked for or would not load (said once
/// on stderr and remembered). The lock is held while `f` runs.
pub fn with_shared<R>(f: impl FnOnce(Option<&mut Box<dyn TechModel>>) -> R) -> R {
    type Slot = std::sync::Mutex<Option<Option<Box<dyn TechModel>>>>;
    static SHARED: Slot = std::sync::Mutex::new(None);
    let Some(path) = asked() else { return f(None) };
    let mut slot = SHARED.lock().unwrap_or_else(|e| e.into_inner());
    if slot.is_none() {
        *slot = Some(match load(&path) {
            Ok(m) => Some(m),
            Err(e) => {
                eprintln!("[yames] {e}");
                None
            }
        });
    }
    f(slot.as_mut().and_then(|m| m.as_mut()))
}

#[cfg(feature = "detect-tract")]
mod tract_backend {
    use super::{TechModel, WINDOW};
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
            Ok(Self { plan })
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
            if v.len() != 7 || v.iter().any(|x| !x.is_finite()) {
                return Err(format!("the technique model answered {v:?}"));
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
}
