# T1-2 wiring review: fixes

Branch `mvp-ml-t1`, fixes in c86a091c on top of b9ab1cd1. The findings are in `t1-wiring-review-findings.md`.

## What changed

- **B1 (bug).** `technique::with_shared` now catches panics, both while loading and while running. A panic retires only
  the technique slot (`Some(None)`, said once, the broken model leaked as `model.rs` does) and returns `None`. It never
  reaches `model::with_slot`, so the note model stays in. `check_techniques` cuts every window first, runs only the
  classify calls inside the lock, and writes `played_picked` only once every answer is in. A panic leaves every note as
  it was and `technique: None`. The new signature is `with_shared(f: FnOnce(&mut dyn TechModel) -> R) -> Option<R>`.
  `with_slot` is the seam the tests use.
- **R1.** The bench `about` now records `techniqueModel`: `off`, or `<file name> <bytes> bytes fnv1a <hash>`.
  `eval::check` compares gated `tech|` cells only when this run has a model and it is the baseline's model. Otherwise it
  skips them (`skipped N gated tech| cells: ...`). It never lists them as missing. A baseline older than this field
  counts as `off`. The result: a baseline made with the flag on cannot fail an ordinary `detect:check`, and one model's
  cells are never judged against another model's.
- **R2.** `is_probabilities`: all 7 values finite, each in [-1e-4, 1+1e-4], and the sum within 1e-3 of 1. It is checked
  on every `classify` (failing gives an error, not an answer). `from_nnef` also probes each archive on a zero window and
  a fixed noise window, so a logits archive is refused at load.
- **R3.** There is a new Info cell `tech|<chain>|<kind>|window_offset_<played>_<how>_ms`. It is the signed median of
  (verifier start + Take lag) minus the true attack, which is where the classifier's window is centred against the
  truth. `<played>` is good or picked_legato, and `<how>` is pick (flux start), soft (pitch rise) or all. It is computed
  whether or not a classifier runs. The bench `Row` gains `verifierHow` and `windowT`.
- **R4, N4.** `Analysis` keeps the audio it resampled (`Analysis::audio`, mono at 22,050 Hz). The technique pass reads
  that, so there is no second resample and nothing is resampled inside the lock. `detect::resample_for_model` is gone.
  There is still no per-thread model in the bench, so `--jobs` threads still queue on one lock for classify. That is
  only cost, and it is now reported apart.
- **N1.** `VerifierReport::rule_ms` is taken before the technique pass. `TechniquePass::ms` now includes the wait for
  the lock. In the bench, `Cost` has `technique_ms`, and `rule_ms`/`score_ms` exclude it. The Cost table gets a
  "technique classifier" row when the classifier is non-zero.
- **N2.** A runtime error logs one line on the first failure in a Take, then one "N more" line. `TechniquePass` has a
  `failed` count, which is skipped when 0. `src/ipc.ts` adds `failed?`.
- **N3.** `model::warm_in_background` also warms the technique model (`technique::warm()`) when the variable is set.
- **N6.** In `detect-bench cost`, a technique load or classify error now gives `"technique": {"model", "error"}` and the
  rest of `cost` still runs. It also uses `Analysis::audio`, so there is no resample of its own.

## Tests (all `--features detect-tract`, `YAMES_TECH_MODEL` unset)

New tests:
- `model::tests::a_technique_model_that_panics_leaves_the_note_model_in` runs the B1 shape: a panicking classify inside
  the note model's `with_slot`, twice. Neither call panics. The note model is still loaded after both, and only the
  technique slot is retired.
- `technique::tests`:
  - `a_panic_while_running_retires_the_classifier_and_stops_here`
  - `a_panic_while_loading_is_a_failed_load`
  - `not_asked_is_not_loaded`: the loader is never called and no failed load is remembered.
  - `probabilities_are_told_from_logits`
  - `an_archive_that_answers_logits_does_not_load`: a hand-built NNEF archive `slice(input)[0..7]` loads through
    `softmax` and is refused as `add(mul(s,3),2)`.
  - `the_classes_are_the_trainers_in_its_order`: `include_str!` of `tools/ml/factory/takes.py`.
- `verify::tests`:
  - `the_classifier_adds_its_picked_count_and_nothing_else`: `verify_analysed` on a painted Take of 8 eighths with 4
    hammer-ons. The classifier off, a Fake that always says picked, and the production path with the variable removed.
    The `picked` tally equals the hammer-ons heard, and everything else is identical.
  - `a_classifier_that_panics_costs_only_its_own_answers`: status `Ran`, the report identical to off, twice.
  - `at_48_khz_the_window_still_starts_46_ms_before_the_onset`: a 1 kHz burst through `analyse`'s resample, placed to
    ±1 ms.
  - `without_the_variable_nothing_is_loaded`: now removes the variable explicitly.
- `detect-bench` `eval::tests`, four tests covering the check in both directions:
  - a flag-on baseline against a flag-off run, both with `techniqueModel` recorded and from an old baseline without it;
  - a flag-on run against a flag-off baseline;
  - the same model gives a regression, and another model is skipped;
  - the hash naming.

Results:
- `cargo test --lib --features detect-tract`: 1240 passed, 0 failed, 4 ignored.
- `cargo test --lib --no-default-features` (`npm run test:rust`): 1236 passed, 0 failed.
- `cargo test --release --features detect-tract --bin detect-bench`: 4 passed.
- `detect-bench run --fast --check`, variable unset: **1704 gated metrics, 0 worse, 0 better, 0 missing**. That is 357
  Takes in 59 s.
- The same run with `YAMES_TECH_MODEL=t1d.nnef.tar` (about: `t1d.nnef.tar 1502720 bytes fnv1a d7ae18cff65193f8`): 0 worse, 0 better, 0 missing against the flag-off baseline. t1d passes the load-time probability probe, and no technique errors were logged. The tech cells are identical to `t1-bench.md`: called_picked 0% of 354, legato_answered 87%, picked_caught 26% of 84 (di 0/12, di_gain 0/12, laptop_mic 67%). The window_offset cells are identical with the flag on and off.

## window_offset_ms (fast bench, Basic Pitch, all legato kinds)

Signed median, in ms, of the window centre minus the true attack, with n in brackets. A negative value means the window
sits early, so the model sees more of what comes before the attack than it was trained on.

| played | start found on | all | di | di_gain | laptop_mic | laptop_noisy | laptop_reverb | phone_agc | phone_mic |
|---|---|---|---|---|---|---|---|---|---|
| good | pick (flux) | -4.6 (339) | -9.9 (52) | -9.5 (51) | -5.1 (48) | -2.0 (44) | -4.3 (48) | -3.1 (48) | -3.1 (48) |
| good | soft (pitch) | +55.4 (15) | - | +65.8 (1) | +64.8 (4) | +32.1 (2) | +54.0 (4) | +55.4 (3) | +53.7 (1) |
| picked_legato | pick (flux) | -5.7 (84) | **-11.2 (12)** | **-6.1 (12)** | -6.1 (12) | -5.2 (12) | -5.7 (12) | -5.2 (12) | -5.2 (12) |

By kind, over all chains:
- hammer: good/pick -4.0 (167); picked_legato/pick -5.7 (56).
- pull: good/pick -5.8 (165).
- slide_to: good/pick -2.6 (7); good/soft **+55.4 (14)**; picked_legato/pick -6.9 (28).

What it says:
- Every picked_legato note is found on its flux attack. So the clock that times the case we are trying to catch is the
  flux one.
- On the mics the window sits 5-6 ms early, well inside the trainer's ±12 ms jitter.
- On `di` it sits 11 ms early (the median), at the edge of the jitter, so about half those windows are outside what the
  model trained on. That fits `picked_caught` = 0/12 on `di`. It is not proof, though: `di_gain` is -6 ms, like the mics,
  and is also 0/12. So the offset alone does not explain the DI chains. The clean, uncompressed DI timbre is the other
  suspect, because the factory's chains are mostly mics.
- Legato notes the verifier finds on the pitch rise (soft) are almost all slid-to notes, and they sit about 55 ms
  *late*. That is far outside the ±12 ms jitter. Either the bench truth for a slid-to note is the slide's start and not
  its arrival, or the rise frame lags the arrival. This only touches slid-to notes heard as soft, 14 of 354, and none of
  the picked_legato Takes.

## Left open

- **Is the window offset the cause on the DI chains?** The next cheap test is a run with the window moved +10 ms on
  `di`/`di_gain`, or with a model trained with wider jitter (±20 ms), and a look at whether `picked_caught` moves. The
  offset cell is Info, not gated. Gate it like `lookup_bias_ms` only once T1 has a gate of its own.
- **Slid-to soft starts sit +55 ms late.** Check the bench truth against `takes.py`'s arrival onset before trusting
  `tech|...|slide_to` cells.
- **Bench `--jobs` threads still share one technique lock.** It costs time only, and it is now reported apart as
  `technique_ms`. A per-thread `TechModel` in the harness would remove the contention.
- **`a_missing_file_does_not_load` still passes trivially without `detect-tract` (N5.5).** The new logits test covers the
  real load under the feature.
- **Rust `is_legato` excludes tap while TS `LEGATO_KINDS` includes it.** This is unchanged, and it is noted in the review.
