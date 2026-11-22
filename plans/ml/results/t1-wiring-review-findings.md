# T1-2 wiring review: findings (independent, read-only)

Branch `mvp-ml-t1` at b9ab1cd1, against `mvp-ml`. Diff read: `src-tauri/src/detect/{technique.rs,mod.rs}`,
`src-tauri/src/score/verify.rs`, `src-tauri/src/bin/detect-bench/{cases,eval,main}.rs`, `src/ipc.ts`. I also read the
callers (`timing.rs` `late_grade_staged`, `detect/model.rs` `with_slot`, `bin/detect-bench/harness.rs`), the trainer
front end and data loader (`tools/ml/t1.py`, `tools/ml/train/t1.py`, `tools/ml/factory/takes.py`), and `pitch::to_analysis_rate`.
I ran the six new tests with `--features detect-tract` and the variable unset. All 6 passed.

**Counts:** 1 bug, 4 risks, 6 nits.

---

## Bugs

### B1. A panic in the technique model takes down the note verifier for the rest of the process
- **Where:** `src-tauri/src/score/verify.rs:382` (the call), `src-tauri/src/detect/technique.rs:89-104` (`with_shared`: no
  `catch_unwind` around `load` or `f`), `src-tauri/src/detect/model.rs:231-243`, `src-tauri/src/timing.rs:3181-3187`.
- **Severity:** bug. It only happens with the flag set, but it breaks the "never a panic, never a failed Take" promise.
- **Scenario:** `check_techniques` runs inside the closure given to `detect::model::with_shared`. If tract panics, either
  while loading (`model_for_read` / `into_optimized` on an archive it does not like; tract has `unwrap`s on some
  malformed-graph paths) or in `plan.run`, the panic leaves the technique slot. `model::with_slot` catches it around
  all of `f`, assumes the note model is broken, and retires it with `slot.replace(None)` plus `mem::forget`. It then
  re-raises the panic. `late_grade_staged` catches that and marks this Take `VerifierStatus::Failed`. From then on,
  every later Take in the process gets `NoModel`, so the note verifier is gone until the app restarts. The
  `into_inner` recovery the request describes never helps, because the outer catch has already retired the note model.
  The technique model also stays loaded, so it would panic again if anything reached it.
- **Fix:** add a catch inside `technique::with_shared`. Wrap `load` in `catch_unwind` and treat a panic as a failed load
  (`Some(None)`, said once). Wrap the technique work in `catch_unwind(AssertUnwindSafe(..))` too. On a panic, retire
  only the technique slot (`*slot = Some(None)`), reset every `played_picked` to `None` (or work on a copy and apply it
  only on success), and return `None`. Add a test with a `Fake` whose `classify` panics. It should assert that
  `verify_analysed` still returns `Ran` with the same verdicts, and that `detect::model`'s slot is untouched.

---

## Risks

### R1. A baseline written with `YAMES_TECH_MODEL` set makes every later flag-off `detect:check` fail
- **Where:** `src-tauri/src/bin/detect-bench/eval.rs:506-514` (the `tech|` cells are `Better::Lower` / `Better::Higher`,
  so they are gated), `eval.rs:621-623` (a gated cell absent from the run counts as missing),
  `src-tauri/src/bin/detect-bench/main.rs:260-266` (`about` does not record the technique model), `main.rs:337`
  (missing fails the check).
- **Scenario:** someone exports the variable in their shell and refreshes the baseline. The baseline now holds about
  28 gated `tech|…` cells. The next ordinary `npm run detect:check`, in CI or by a teammate without the variable,
  reports those cells as missing and exits non-zero. The reverse case is safe, because new cells are not gated.
- **Fix:** do one of these:
  - make the `tech|` cells `Better::Info` until T1 has a gate of its own;
  - have the baseline writer refuse to run (or strip `tech|`) when `technique::asked()` is `Some`;
  - record `"techniqueModel"` in `about` and skip `tech|` cells when run and baseline disagree.

### R2. The output is not checked to be probabilities
- **Where:** `src-tauri/src/detect/technique.rs:144` (checks only that there are 7 values and they are finite), plus the
  shape checks in `from_nnef`.
- **Scenario:** `tools/ml/t1.py:111-125` exports with softmax (`_ForExport`), and I confirmed that. But a `t1x.nnef.tar`
  converted from a raw `T1` (`torch.onnx.export(model, …)`, or an older ONNX) gives logits of the same `[1, 7]` shape.
  It loads and passes every check. Then `p[0] >= 0.9` fires on any picked logit above 0.9, so `played_picked=true`
  and the `picked` tallies fill up, and the `tech|` bench cells look like a model result.
- **Fix:** in `classify` (or once at load, on a zero or noise window), reject output unless every value is in
  [-1e-4, 1 + 1e-4] and the sum is within 1e-3 of 1.

### R3. Where the window lands is not measured against training
- **Where:** `src-tauri/src/score/verify.rs:243-245`, `src-tauri/src/detect/verifier.rs:388, 507, 532`.
- **What I verified:**
  - `Verdict::t` is `t_est - lag`, so `t + lag` is the time in `audio.samples`. Because `Expected::t` is
    `(due - start_ms)/1000`, that time is also measured from `samples[0]`.
  - `PRE`=1014 and `WINDOW`=4096 match `tools/ml/t1.py` (46.0 ms before, 139.8 ms after).
  - The rounding (`round(t*rate) - PRE`) and the zero padding at both ends match `train/t1.py:100-110`.
  - For slid-to notes the training onset is the arrival (`takes.py:360`). That matches the verifier's `t_rise` (the
    target pitch's rise frame).
- **What is left:** the verifier's `t` has two sources.
  - A note it heard as picked (`How::Pick`) gets a broadband-flux peak time: centred 1,024-point frames, hop 128,
    superflux lag 2 (`flux.rs`).
  - A note it heard as soft gets a note-model frame (11.6 ms grid).
  
  Neither source is shown to sit within the trainer's ±12 ms jitter of the true onset (`train/t1.py:3-4`). The two
  sources are also split by the very thing being classified. A picked-played note gets the flux clock, and a legato
  note gets the frame clock. So a systematic flux offset would hurt exactly the `picked_caught` case. `t1-bench.md`
  shows `picked_caught` at 0% of 12 on `di` and `di_gain` for every run, against 17-75% through the mics. That is
  consistent with a window offset, though it does not prove one. Inference also asks about onsets the trainer drops:
  any onset with a different-class onset within 40 ms (`train/t1.py:41, 50-62`), as in fast runs.
- **Fix:** add an Info cell per kind and per `how`:
  `tech|<chain>|<kind>|window_offset_ms = median((verifier_t + lag) - t_played)`. Gate it with a `_ms` bias like
  `lookup_bias_ms` before trusting `picked_caught`. If it sits outside about ±10 ms for `How::Pick`, correct it in
  `check_techniques` or widen the training jitter.

### R4. The bench's `--jobs` threads queue on the one technique lock, and the wait is counted as rule time
- **Where:** `src-tauri/src/detect/technique.rs:90-92` (one process-wide `Mutex`), `src-tauri/src/score/verify.rs:243`
  (the resample happens lazily inside the lock), `src-tauri/src/bin/detect-bench/harness.rs:236-239`.
- **Scenario:** with the flag on, `detect-bench run --jobs 8` serialises the per-Take resample (milliseconds per Take)
  and every classify call across threads. The bench's `cost.rule_ms` (the Cost table) then includes time spent
  waiting for the lock, and the run gets slower. It is not gated, so it fails nothing, but numbers read off that table
  with the flag on are inflated.
- **Fix:** resample before taking the lock. Pass a closure that builds `at_rate`, or do the resample in
  `verify_analysed` once a qualifying legato note is found, then lock only for classify. In the bench, a per-thread
  `TechModel` would remove the contention entirely.

---

## Nits

### N1. `rule_ms` now includes the technique pass
- **Where:** `src-tauri/src/score/verify.rs:349, 382, 394`.
- **Detail:** `started` is read after `check_techniques`. With the flag on, `VerifierReport::rule_ms` grows by
  `technique.ms`, so the reported time is counted twice. The claim that nothing else in the report changes is not
  quite true.
- **Fix:** take `rule_ms` before the technique call.

### N2. One log line per note on a runtime error, and `asked` counts failures
- **Where:** `src-tauri/src/score/verify.rs:244-253`.
- **Detail:** a model that errors on every window logs one line per legato note per Take. `asked` also counts notes
  whose classify failed.
- **Fix:** log the first error per Take, and add a `failed` count (or stop counting failures in `asked`).

### N3. The technique model loads lazily on the first Take, inside the note-model lock
- **Where:** `src-tauri/src/detect/technique.rs:93-101`.
- **Detail:** the first verifier grade pays for tract's load and optimise. The harmony worker is paused for that time.
  It is a dev-only flag, so this is cosmetic.
- **Fix:** warm the technique model next to `model::warm_in_background`, when the flag is set.

### N4. The flag-on path resamples twice
- **Where:** `src-tauri/src/detect/mod.rs:29-31`.
- **Detail:** `analyse` already ran `to_analysis_rate` over the same audio. A flag-on Take repeats it: about 20 MB of
  transient `f64` for 30 s at 48 kHz, plus the copy. The memory is bounded, but the work is wasted.
- **Fix:** keep `as_f32` in `Analysis` (or keep an `Option`, set only when the flag is on) and use it.

### N5. The tests miss a few things
- **Where:** `src-tauri/src/score/verify.rs:646-704`, `src-tauri/src/detect/technique.rs:179-182`. The tests that are
  there are meaningful: the timing test fails for `t - lag`, for a missing lag and for `PRE=0`, and the selection test
  covers kind, heard and missing start.
- **Gaps:**
  1. Nothing covers the wiring in `verify_analysed`. The `picked` tally loop, `technique: None` when off, and identical
     `kinds`/`notes` on and off are all untested.
  2. `without_the_variable_nothing_is_loaded` passes without checking anything when the variable is set. It also
     cannot tell "not asked" from "load failed", so it would not catch a load attempt on the off path.
  3. The timing test runs only at `MODEL_RATE`, so the 44.1/48 kHz resample path to sample positions is untested.
  4. Nothing ties `CLASSES` to `tools/ml/factory/takes.py:27`. I checked by hand and the order matches today. A test
     could `include_str!` that file and assert the tuple, so a re-ordered trainer fails the build.
  5. Under `npm run test:rust` (`--no-default-features`), `a_missing_file_does_not_load` passes trivially, because the
     stub `load` always errors.
- **Fix:** add a test that runs `verify_analysed` through an injectable model (for example a
  `check_techniques_with(model: Option<&mut dyn TechModel>)` seam) and compares the report with the model off against
  the report with a Fake that always says picked.

### N6. Small things in `detect-bench cost`
- **Where:** `src-tauri/src/bin/detect-bench/main.rs:535, 542, 558`.
- **Detail:** a load or classify error aborts the whole `cost` command (`?`), where the app falls back silently. With
  the flag off, the cost JSON now carries `"technique": null`, a new key that is harmless to readers that ignore
  unknown keys.
- **Fix:** turn the error into `{"error": …}` under `technique` instead of failing `cost`.

---

## Checked and fine
- **Flag off:**
  - `with_shared` returns `f(None)` before taking its lock.
  - `asked()` reads the environment with `std::env::var`. When the variable is unset that is a lookup with no heap
    allocation, and it runs on the post-Take thread only, never on the audio or onset threads.
  - Verdicts, tallies and grade are unchanged. The only extra work is one pass over `notes` that filters for
    `played_picked`.
  - Serialization is unchanged: all three fields are skipped when empty and have `serde(default)` on read.
  - The bench's new `picked_legato` Takes are excluded from every gated cell. All other arms need `style=="good"`, or
    `fault` set to omitted, wrong, weak, flat or noVibrato. Spurious onsets are skipped explicitly. Seeds are per
    Exercise (`cases.rs:389`), so no existing case moves.
- **Lock order:** always note model, then technique. Nothing takes them the other way round.
- **Threshold, classes and front end:** the threshold and the class indices match the trainer. Softmax is in the
  exported graph (`t1.py:111-125`). The log-mel front end is inside the archive, so Rust extracts no features that
  could drift from training.
- **TypeScript:** the new types are optional, and the one reader (`takeMeasures.ts` `legatoOf`) is unaffected.
  Rust's `is_legato` excludes tap while the TS `LEGATO_KINDS` includes it. That does not matter until a UI sums
  `picked`.
