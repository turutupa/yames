//! `t1.onnx` -> `t1.nnef.tar` (input fixed to `[1, 4096]`: one onset's
//! window, 46 ms before to 140 ms after at 22,050 Hz; output `technique`,
//! seven class probabilities), read back the way the app reads an archive,
//! checked against the ONNX on tract, then timed: one window at a time, one
//! thread, as the post-Take pass would run it once per written onset.

use std::time::Instant;
use tract_onnx::prelude::*;
use tract_onnx::tract_core::internal::bail;

const WINDOW: usize = 4096;
const TOLERANCE: f32 = 1e-4;

fn window(seed: &mut u32, case: usize) -> Tensor {
    let mut x = vec![0f32; WINDOW];
    for (i, v) in x.iter_mut().enumerate() {
        *seed ^= *seed << 13;
        *seed ^= *seed >> 17;
        *seed ^= *seed << 5;
        let noise = (*seed as f32 / u32::MAX as f32 - 0.5) * 0.02;
        let t = i as f32 / 22_050.0;
        let env = if i > 1000 { (-(i as f32 - 1000.0) / 4000.0).exp() } else { 0.05 };
        let tone: f32 = (1..6).map(|h| (2.0 * std::f32::consts::PI * 110.0 * (case as f32 + 1.0) * h as f32 * t).sin() / h as f32).sum();
        *v = 0.3 * env * tone + noise;
    }
    tract_ndarray::Array2::from_shape_vec((1, WINDOW), x).unwrap().into()
}

fn main() -> TractResult<()> {
    let mut args = std::env::args().skip(1);
    let (Some(onnx_path), Some(nnef_path)) = (args.next(), args.next()) else { bail!("usage: t1-nnef <t1.onnx> <t1.nnef.tar> [runs]") };
    let runs: usize = args.next().map(|s| s.parse().unwrap()).unwrap_or(2000);
    let typed = tract_onnx::onnx().model_for_path(&onnx_path)?.with_input_fact(0, f32::fact([1, WINDOW]).into())?.into_typed()?.into_decluttered()?;
    tract_nnef::nnef().write_to_tar(&typed, std::fs::File::create(&nnef_path)?)?;
    eprintln!("wrote {} ({} bytes)", nnef_path, std::fs::metadata(&nnef_path)?.len());

    let t0 = Instant::now();
    let bytes = std::fs::read(&nnef_path)?;
    let nnef = tract_nnef::nnef().model_for_read(&mut std::io::Cursor::new(bytes))?.into_optimized()?.into_runnable()?;
    let load_ms = t0.elapsed().as_secs_f64() * 1e3;
    let reference = tract_onnx::onnx().model_for_path(&onnx_path)?.with_input_fact(0, f32::fact([1, WINDOW]).into())?.into_optimized()?.into_runnable()?;

    let mut seed = 0x2545_f491_u32;
    let mut worst = 0f32;
    let inputs: Vec<Tensor> = (0..8).map(|c| window(&mut seed, c)).collect();
    for x in &inputs {
        let a = nnef.run(tvec!(x.clone().into()))?;
        let b = reference.run(tvec!(x.clone().into()))?;
        let (a, b) = (a[0].try_as_plain_ram()?, b[0].try_as_plain_ram()?);
        let (a, b) = (a.as_slice::<f32>()?, b.as_slice::<f32>()?);
        for (p, q) in a.iter().zip(b) {
            worst = worst.max((p - q).abs());
        }
    }
    eprintln!("NNEF vs ONNX (both on tract): max abs diff {worst:e} over {} windows", inputs.len());
    if worst > TOLERANCE {
        bail!("the archive does not match the ONNX file");
    }
    for x in inputs.iter().take(20) {
        nnef.run(tvec!(x.clone().into()))?; // warm
    }
    let t = Instant::now();
    for k in 0..runs {
        nnef.run(tvec!(inputs[k % inputs.len()].clone().into()))?;
    }
    let per = t.elapsed().as_secs_f64() * 1e3 / runs as f64;
    println!("{{\"loadMs\": {load_ms:.1}, \"msPerOnset\": {per:.4}, \"msPerMinuteAt4OnsetsPerSecond\": {:.1}, \"runs\": {runs}}}", per * 240.0);
    Ok(())
}
