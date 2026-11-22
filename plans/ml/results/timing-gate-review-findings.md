# Review: timing gate (commit 1f0221e6, branch mvp-ml)

Independent review of `src-tauri/src/bin/detect-bench/eval.rs` (`TIMING_MIN_N`, `is_timing`, `check`) and
`main.rs` (advisory printout, gated count). Reviewed 2026-11-20.

**Verdict: MERGE.** The change does what the owner decided: any `*_ms` cell with fewer than 10 notes (the paired count
when it is paired, otherwise the smaller count of the two runs) is advisory and never counts as worse or better, for
every model. I found no wrong count, no off-by-one at 10, and no share, cents or per-minute cell turned advisory. One
gap (F1) is a consequence of the owner's "smaller of the two" rule, not a coding bug; the owner should decide on it
before relying on the gate for a promotion. The rest are small.

## What is right

- Count used: `n = b.n.min(m.n)` is computed after the paired swap (eval.rs:622), so a paired
  `verifier_scatter_ms` cell uses the shared-note count (pb.n == pn.n by construction in `paired_scatter`). An
  unpaired cell uses min(baseline, now). This matches the spec.
- Boundary: `n < TIMING_MIN_N` means 10 is gated and 9 is advisory (test 2 covers 10; the paired test covers 8 and 12).
- Scope: `is_timing` is `ends_with("_ms")`. The only `_ms` keys the bench emits are `onset_scatter_ms`,
  `verifier_scatter_ms`, `lookup_bias_ms` and `cut_bias_ms`, all timing. No share, `_cents` or `_per_min` key ends in
  `_ms`, and the existing `tolerance()` already used the same suffix test.
- Exit code: advisory lines never reach `regressions`/`improvements`, and `missing` still fails (main.rs:342). A
  cell that vanishes completely (a Take under the 4-note per-Take floor) is still caught as `missing`.
- Baseline compatibility: `Baseline` and the file format are unchanged, and old baselines load as before. An old
  baseline without `verifierTimes` goes the unpaired route and uses the min count.
- Gated count: `advisory_cells` only counts non-Info base keys present in both runs, so the subtraction at
  main.rs:330 cannot underflow.

## Findings

### F1 (Medium, design gap): a small drop in note count turns a gated cell advisory while the count drop passes its own gate
eval.rs:622-630, together with `tolerance()` at eval.rs:563-572.

Scenario: a cell `good|<chain>|<kind>|onset_scatter_ms` has 10 or 11 notes in the baseline. The new model loses
1 or 2 onsets there (or keeps "hit" but loses the pitch look-up time). The timing count falls to 9, `min` = 9, and the
cell becomes advisory, so a big scatter blow-up in it is never WORSE. The count drop is supposed to be caught by
`good|<chain>|<kind>|onset_heard`, but that share's tolerance is "two notes of a small sample": with 11 present
notes, 11/11 to 9/11 is a drop of exactly 2/11, which equals the tolerance, and the test is strict (`> tol + 1e-9`),
so it passes. With 10 notes, losing 1 (10% drop against a 20% tolerance) also passes. Losing up to 2 notes from a
cell of 10 to 11 therefore makes the timing gate disappear, and nothing fails.
- `verifier_scatter_ms` (paired) has a wider version of this hole. The paired n is the notes BOTH models confirm. A
  model that confirms the same number of notes but different ones keeps `verifier_yes` flat, while the shared count
  can fall under 10 and the cell goes advisory.
- `cut_bias_ms` has no share gating its count at all (`cut_t` is None when no cut lies within 60 ms). It is pooled
  per chain over all kinds, so n is usually well over 10, so the risk is low.
- Mitigations already in place: the `good|all|<kind>|*` pooled cells usually stay at 10 or more and are still gated,
  and the advisory line is still printed whenever the move exceeds 1 ms.

Fix options (owner's call, because the rule says "smaller of the two"):
- (a) Fail, or at least print a separate `count-fell` line, when `b.n >= TIMING_MIN_N && m.n < TIMING_MIN_N` for an
  unpaired cell, so a cell can only become advisory because of the baseline, never because the candidate lost notes.
- (b) Decide eligibility on the baseline's n (paired: shared n against the baseline's own confirmed n).
- (c) Keep the rule, and state in MEASURE.md that the pooled `all` cells are the real timing gate for small chains.

### F2 (Low, printout honesty): the advisory line shows the run's n, not the n that made it advisory
eval.rs:629 (`n={}` is `m.n`) and main.rs:325.

When the baseline has 6 notes and this run has 25, the line reads `...(n=25, tolerance 1.0 ms): timing over fewer
than 10 notes, not gated`, which contradicts itself. Paired lines are fine, because there m.n is the shared n. The
same mismatch exists for `tolerance` on share lines, but it matters more here because the n is the reason for the
verdict. Fix: print `n` (the min), or `n=6->25` for unpaired cells.

### F3 (Low, docs): MEASURE.md does not describe the gate
plans/detection/MEASURE.md:103-104 still says "a time by 1 ms" with no 10-note floor. The summary line changed too
(new parenthetical). No script parses it (checked: no consumer in `scripts/` or `package.json`), but PROGRESS notes
quote the old format. Fix: one paragraph under "Tolerance of the check": the 10-note floor, paired vs min, `advisory`
lines, the new summary format, and (if F1 is accepted) the caveat.

### F4 (Nit): the summary still counts `missing` and `unpaired` cells as "gated"
main.rs:330. This was already the case before the commit. Unpaired cells are not compared, but they stay in the
`gated` number. Fix if wanted: also subtract `unpaired.len()`.

### F5 (Low, test gaps)
eval.rs:787-844. The four tests cover advisory both ways, gated at exactly 10, min with the baseline side larger, and
paired at 8 and 12. Missing:
- min with the baseline side smaller (baseline 6, now 25 gives advisory). This is the F2 case.
- the paired boundary at exactly 9 and 10. Only 8 and 12 are tested.
- a non-timing cell under 10 for `_cents` and `_per_min` staying gated (only a share is tested).
- an advisory cell that stays within tolerance: counted in `advisory_cells` but not listed.
- `missing` and `unpaired` unaffected for a small timing cell.
- Cosmetic: test 2 uses the key `cuts|di|all|cut_bias_ms` with value -1.5. The real key is `good|<chain>|all|cut_bias_ms`,
  and its value is `abs(median)`, never negative. The test still passes because only the suffix matters, but it
  models a cell that cannot exist.

## Tests
NOT RUN by this review. `cargo test --features detect-tract --bin detect-bench` waited more than 25 minutes on
`/tmp/yames-ml-heavy.lock`, which the training job holds (pid 2556448, its memory-yield loop), and was cancelled.
Another queued `cargo test --release ... --bin detect-bench` is also waiting on the lock. The four tests were read
by hand, and their assertions match the code.
