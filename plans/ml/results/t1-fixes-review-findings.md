# T1-2 wiring fixes: review findings (independent, read-only)

Commit c86a091c (report be76e6a2, `t1-wiring-fixes.md`) on `mvp-ml-t1`, against the findings in
`t1-wiring-review-findings.md`. Read: the full diff of `detect/{technique,model,mod}.rs`, `score/verify.rs`,
`bin/detect-bench/{eval,main,harness}.rs`, `src/ipc.ts`, plus the callers (`timing.rs` `late_grade_staged` and the
`warm_in_background` call site at `timing.rs:621`), `model::with_slot`, `verifier.rs` lag handling, and the export
front end in `tools/ml/t1.py`.

**Verdict: MERGE.** B1, R2, R4/N1-N4 and N6 are fixed correctly. R1 is fixed for the case it named. I found no bug.
There are 2 risks and 4 nits, and none of them blocks a dev-flag feature. The flag-off path gives the same output as
before. It does a little more work than before (N1 below), and it writes no new logs.

**Counts:** 0 bugs, 2 risks, 4 nits.

---

## What I checked and found sound

### Panic safety (B1)
- `technique::with_slot` (`technique.rs:111-145`) catches panics in two places:
  - the load, inside `get_or_insert_with`;
  - `f`, which in production is only the classify calls (`verify.rs:252`).
- Both catches are inside the technique guard. The guard is never dropped while a panic unwinds, so the technique mutex
  is never poisoned. The `unwrap_or_else(into_inner)` stays as a belt and braces. No panic reaches
  `model::with_slot`, so that function's retire-and-resume path (`model.rs:234-248`) is not taken. The note mutex is
  also not poisoned: that path already does `drop(slot)` before `resume_unwind`, and it is not reached anyway.
- `slot.replace(None)` sets the slot to `Some(None)` (`Option::replace` wraps in `Some`), so a retired model is not
  reloaded. The tests confirm this: one load, one run.
- `AssertUnwindSafe` is sound here:
  - after a panic, the model is `mem::forget`-ed and never touched again;
  - the closure only reads `windows`;
  - the partly built `Vec<TechAnswer>` is dropped during the unwind.
- No `played_picked` is written until `run` returns `Some(answers)` (`verify.rs:252-269`). A panic midway therefore
  leaves every note as it was. The structure guarantees this, but the test does not prove it (see N3).
- Nothing in the app installs a panic hook (`grep set_hook` finds none). `Cargo.toml` sets no `panic = "abort"`. So
  unwinding is real in release builds too. A tract abort, stack overflow or OOM is not catchable, as before.
- Lock order:
  - the app takes the note lock, then the technique lock (`late_grade_staged` → `verify` → `with_shared`);
  - the warm thread takes them one after the other, never nested;
  - the bench takes only the technique lock.
  
  No code takes the note lock while holding the technique lock, so there is no ABBA deadlock.

### Probability check (R2)
- `is_probabilities` (`technique.rs:150-153`) is correct for NaN and inf: `is_finite` comes first, and a NaN sum fails
  `<= 1e-3`.
- The tolerances (each value in [-1e-4, 1+1e-4], sum within 1e-3) are about 1000x the float error of an f32 softmax
  over 7 values. A valid model cannot be refused on rounding.
- The load probe uses a zero window and noise. That is safe for the real front end (`t1.py:62-68`):
  - `log(mel + 1e-7)` stays finite on silence;
  - `db - amax` is 0;
  - there is no per-window std normalisation that a zero window would turn into NaN.
  
  A future front end that divides by the window's RMS would be refused at load. That would be loud, not silent, so it
  is acceptable.

### Lock scope, data and `Analysis::audio` (R4/N4)
- The windows are owned `Vec`s, cut before the lock. `analysis.audio` is borrowed immutably, and the model sits behind
  the mutex. There is no shared mutable state, so there is no data race.
- Memory: `Analysis::audio` is 22,050 x 4 B = 88 KB per second, about 2.6 MB for a 30 s Take.
  - In the app, `Analysis` is a local of `ScheduleRun::verify` (`verify.rs:429-444`). The same `Vec` was already alive
    for `model::posteriors`, and now it lives a few ms longer, through the rule. Peak memory does not rise: the f64
    `at_rate` is the larger buffer and still dies at the end of `analyse`.
  - In the bench, `Outcome::analysis` is dropped per Take (`main.rs:235-238`). It does not accumulate.

### Warm-up (N3)
- `technique::warm()` runs on the existing `yames-note-model-warm` thread. That thread runs at lowered priority and is
  spawned once, from the Exercise-load command (`timing.rs:621`). Nothing on the audio callback, the onset thread or
  the analyzer loop changed.
- With the flag unset, `warm()` is one `env::var` read and returns `None`, with no log.
- With the flag set, the warm thread holds the technique lock for the tract load. A Take that closes during that load
  waits inside the note lock. Before this commit, that Take paid for the whole load inside the note lock, so the
  change can only shorten the wait.
- If `YAMES_VERIFIER=0`, `warm_in_background` returns early, so the technique model is not warmed. That is correct:
  the verifier does not run then.

### Flag unset: identical output
- Every one of these is identical to before:
  - verdicts, kinds and tallies;
  - `technique: None`;
  - `failed` is skipped when 0, so the JSON is unchanged;
  - `rule_ms`: it used to include a no-op `with_shared` call, and now it is read before an equivalent no-op.
- The test `the_classifier_adds_its_picked_count_and_nothing_else` covers this end to end, through the production
  `verify_analysed`.
- Differences that are not output:
  - the window cutting in N1;
  - the bench `Cost` JSON gains a `technique_ms` field;
  - every bench run, flag on or off, gains Info cells `tech|…|window_offset_…_ms`. These are not gated.

---

## Risks

### R1. A technique model that dies partway through a bench run is graded on the Takes it survived
- **Where:**
  - `bin/detect-bench/eval.rs:507` (`tech|` cells only from rows with `tech_ran`);
  - `eval.rs:620-640` (`tolerance` widens as n shrinks);
  - `main.rs:265` (`about.techniqueModel` describes the file, not whether it ran);
  - `technique.rs:131-143` (a panic retires the shared slot for every later Take in the process).
- **Severity:** risk (bench gate only, flag on only).
- **Scenario:**
  1. Run `detect-bench run --check` with `YAMES_TECH_MODEL` set against a baseline made with the same model.
  2. A code change (in tract, the window, or a new kind of Take) makes the classifier panic on Take 200 of 357.
  3. The slot is retired. Takes 201-357 get `tech_ran = false` and drop out of every `tech|` cell. The cells still
     exist, so nothing is "missing".
  4. They are judged at a smaller n with a wider tolerance, and they can pass.
  5. The only signal is one stderr line among the progress output.
- A model that errors on some windows (`failed > 0`) has a related effect:
  - its unanswered notes count as "not picked", which can only lower `called_picked`, and the gate reads that as
    better;
  - `picked_caught` still catches it if enough notes fail.
- R1 asked for exactly this: when both runs are on and on the same model, nothing should be skipped quietly. The
  skip itself is correct. The weak points are what counts as "ran", and the missing record of failures.
- **Fix:** do either or both:
  - Record `about.techniqueRanTakes` / `techniqueFailedNotes` (sum `TechniquePass::failed` and count the Takes with
    `technique.is_some()`). In `check`, when `compare_tech` is true, fail if the run has fewer ran-Takes than the
    baseline, or if it has any failed notes.
  - Add a gated `tech|all|all|ran` share (`Better::Higher`) over Takes that have any legato.

### R2. Two different models are skipped without an exit code, and the summary counts the skipped cells as compared
- **Where:** `eval.rs:689` (`compare_tech`), `main.rs:325-345`.
- **Severity:** risk (low).
- **Scenario:**
  1. The baseline was made with `t1d.nnef.tar`.
  2. Someone retrains in place (same path, new bytes; training writes there while bench runs happen) or renames the
     file.
  3. Every gated `tech|` cell is skipped, and the check exits 0.
  4. The summary line still says `N gated metrics against …: 0 worse`, with the skipped cells counted in N (`gated`
     counts every non-Info baseline cell).
  
  A regression in the wiring that lands in the same commit as a retrain is invisible.
- Related: `describe_technique_model` hashes the file when the run ends, not when the model was loaded. A file that is
  overwritten during a 60 s run is described as the new bytes, though the old ones were measured. The run would then
  look like it matches a newer baseline.
- **Fix:**
  - Subtract `tech_skipped.len()` from `gated` in the summary.
  - Make "on, but a different model" a distinct, louder outcome: exit non-zero unless `--update-baseline` or a new
    `--tech-model-changed` flag is given. Skipping is right only when the run is off.
  - Hash the bytes `technique::load` actually read: call `describe` on the same buffer, or hash once in
    `technique::asked` and keep the hash.

---

## Nits

### N1. With the flag unset, every Take still cuts a 16 KB window per heard legato note
- **Where:** `score/verify.rs:244-251`.
- **Detail:** the windows are built before `run` is called, so they are built even when `with_shared` returns `None`
  at once. The cost is 4,096 floats copied per heard hammer, pull or slide, plus an `Instant::now`, then all of it is
  thrown away. That is microseconds, and it does not change the output. It breaks the "with it unset nothing here is
  … called" promise in `technique.rs:8-9`, and it puts `window_at` on every shipped Take's path. Inside the note lock,
  any panic in `window_at` would retire the note model. I found no panic path for finite `t`, but `t` = ±inf would
  overflow `start + k` in a debug build.
- **Fix:** return `None` early when `technique::asked().is_none()`. Pass that in through the `TechRunner` seam so the
  tests still work, for example as `run_if: bool`. Another option is to cut the windows inside the job, which costs a
  few µs under the lock.

### N2. Tests mutate the process environment while other tests run
- **Where:** `score/verify.rs` `without_the_variable_nothing_is_loaded` and `the_classifier_adds_its_picked_count_and_nothing_else` (`std::env::remove_var`).
- **Detail:** this is edition 2021, so it compiles. Rust's own `env::var` and `remove_var` share a lock, so Rust-only
  readers are safe. But:
  - Someone who runs the lib tests with `YAMES_TECH_MODEL` set on purpose, to exercise the flag-on path, gets it
    silently removed partway through the run for every other test.
  - Any C code calling `getenv` concurrently (libc, tract's deps) races `unsetenv`, which is UB.
- **Fix:** test `asked()` via a pure helper (`asked_from(Option<String>)`), and run the production-path assertion
  only when the variable is unset (the old shape, but asserting `with_slot` never loads, which is already covered).
  Alternatively, serialise these two tests with a test mutex.

### N3. The panic test does not show that partial answers are not applied
- **Where:** `score/verify.rs` `a_classifier_that_panics_costs_only_its_own_answers`, `detect/model.rs`
  `a_technique_model_that_panics_leaves_the_note_model_in`.
- **Detail:** both `Panics` models panic on the first `classify`, so no answer is ever produced. The guarantee the
  commit adds, that `played_picked` is applied "only once every answer is in", would also pass with apply-as-you-go
  code. An old-style loop that set `played_picked` before reaching the panicking call would still pass this test.
  The `model.rs` test does test the real B1 mechanism, with the nested `with_slot`s and the note slot still
  `Some(Some)`. Both tests would fail on the old code, where the panic propagates and the note slot is retired.
- **Fix:** use a model that answers `Picked` for the first two windows and panics on the third. Assert that no note
  has `played_picked == Some(true)` and that every `picked` tally is 0.

### N4. The bench tests are not in the lib run, and the new Info cells are on every run
- **Where:** `bin/detect-bench/eval.rs` `mod tests`, `eval.rs:528-553`.
- **Detail:**
  - The 4 `eval::tests` (the R1 fix) run only under `cargo test --bin detect-bench`, not `--lib` and not
    `npm run test:rust`. The report ran them by hand. Make sure CI, or whatever runs before merges, includes that
    target.
  - The `window_offset` cells carry the `tech|` prefix and are emitted with the flag off too. That is harmless,
    because they are Info. But it means the flag-off baseline has `tech|` keys, which somewhat blurs "`tech|` =
    classifier".
  - `window_t` rebuilds `v.t + lag` from `t_written + deviation_ms + lag_ms`. That is exact only while
    `Expected::t == t_written`. It holds for the bench (`start_ms: 0`), but no test ties it to the `check_techniques`
    formula.
- **Fix:**
  - Add `--bin detect-bench` to the test script.
  - Optionally rename the cells to `win|…`.
  - Optionally assert in a harness test that `window_t` equals the time `check_techniques` used for one note with a
    non-zero lag.

---

## Tests run

`cargo test --lib --features detect-tract` (flock'd, niced, `CARGO_TARGET_DIR=.target-w1`), `YAMES_TECH_MODEL` unset:
**1240 passed, 0 failed, 4 ignored** (359.7 s). That includes every new technique, verify and model test. I did not run
`--bin detect-bench` (eval tests), `--no-default-features` or the bench `--check`. The report says it ran those.
