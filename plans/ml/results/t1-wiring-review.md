# Review request: the technique classifier behind `YAMES_TECH_MODEL` (T1-2, card #117)

Branch `mvp-ml-t1` (worktree `~/projects/yames-mvp-ml-t1`), against `mvp-ml` 6542911d.
Diff to review: `git diff 6542911d7f HEAD -- src-tauri src` (7 files, about 430 lines added, 5 changed).
Python (trainer, factory) is not part of this request.

## What it does

With `YAMES_TECH_MODEL=<t1x.nnef.tar>` set, after the verifier's rule (`ScheduleRun::verify_analysed`), every
written hammer-on, pull-off or slid-to note (`NoteKind::is_legato`) that the verifier heard (`Heard::Yes`) and
found a start for (`Verdict::t`) gets one 4,096-sample window (22,050 Hz, 46 ms before the start + lag) through
the classifier on tract. p(picked) >= 0.9 sets `VerifiedNote::played_picked = Some(true)` and counts in the kind's
new `KindTally::picked`; the four legato classes together >= 0.9 set `Some(false)`; otherwise `None`. Nothing else
in the report, the verdicts or the grade changes. With the variable unset nothing is loaded or run
(`technique::with_shared` returns `f(None)` before touching its lock). No shipped build sets it.

## Files

| File | Change |
|---|---|
| `src-tauri/src/detect/technique.rs` (new) | `TechModel` trait, tract backend (checks 1 input `[1, 4096]`, 1 output `[1, 7]`, finite), `answer` (threshold), `window_at` (zero-padded cut), `asked`/`load`/`with_shared` (loaded once per process, a failed load said once and remembered). 3 tests. |
| `src-tauri/src/detect/mod.rs` | `pub mod technique`; `resample_for_model` (the same resample `analyse` does, as `f32`). |
| `src-tauri/src/score/verify.rs` | `VerifiedNote::played_picked`, `KindTally::picked` (serde skip when 0), `VerifierReport::technique: Option<TechniquePass { asked, ms }>`; `check_techniques` and the call from `verify_analysed`. 3 tests (only sounded legato notes asked, at the right sample, lag put back; nothing else moves; old JSON round-trips and new fields are absent when off). |
| `src/ipc.ts` | The three optional fields on the TS types. No UI reads them yet. |
| `src-tauri/src/bin/detect-bench/cases.rs` | New style `picked_legato` for the `legato` and `slides` categories (every legato note played with its own pick attack; the truth keeps the written technique). Seeds are per Exercise, so other cases do not move. |
| `src-tauri/src/bin/detect-bench/eval.rs` | `Row::tech_ran`, `Row::played_picked`; `tech|<chain>|<kind>|{called_picked, legato_answered, picked_caught, called_legato}` only when the classifier ran; `picked_legato` Takes kept out of `spurious_per_min` and of the existing fault arms. |
| `src-tauri/src/bin/detect-bench/main.rs` | `cost` reports the classifier (load, CPU ms an onset, resample) when the variable is set. |

## Points worth a hard look

1. **Time of the window.** `t + verified.lag`: `Verdict::t` is on the grid's clock with the lag taken out
   (`verifier.rs` line ~532 `t_est.map(|t| t - lag)`), and `Expected::t` is seconds from `TakeAudio::start_ms`,
   so this is seconds into `audio.samples`. Test `only_sounded_legato_notes_are_asked_...` pins it.
2. **Locks.** In the app, `verify_analysed` runs inside `detect::model::with_shared` (the note model's lock); the
   technique lock is taken inside it, always in that order, and never the other way round. A panic in
   `classify` while the technique lock is held poisons it; `with_shared` recovers with `into_inner`.
3. **Cost and tier.** Resample once per Take only when a legato note qualifies; 1.6 ms CPU an onset on an
   A725 core (taskset -c 3, tract, one thread). Post-Take thread only.
4. **Bench.** The new Takes add cases but no gated baseline cell can change: `detect:check` 0 worse / 0 better /
   0 missing of 1,704 with the flag off, and the same with t1b, t1c and t1d on.
5. **Serialization.** Every new field is skipped when empty, so a grade without the classifier serializes byte
   for byte as before (a test checks the three fields).

## Gates run

`npm run test:rust` (1,227 passed), `npm run test:rust:detect` (1,230 passed), `npx tsc --noEmit` clean,
`npm run detect:check` 0 worse with the flag off and on. Numbers: `results/t1-bench.md`, `results/t1cd.md`.
