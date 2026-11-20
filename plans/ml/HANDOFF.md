# ML track: handoff after leg 2 (2026-11-20, 01:10 PT)

Branch `mvp-ml`, worktree `~/projects/yames-mvp-ml`, card #103. Not pushed.
State and numbers: `PROGRESS.md`; full tables: `results/`. Rules: `PLAN.md`.

## Where it stands

- **N1 (note model)**: five runs trained and measured through the production
  path. `n1b-clean` (uninterrupted, `reproduce.sh n1`) is the candidate. It
  beats Basic Pitch on every "played as written" cell on every chain, on
  GuitarSet player 05 and on Five guitar, with no rise in "a wrong pitch
  counted right". It fails `detect:check` (19 worse / 28 better) on "a note
  that was not played" counted heard: ringing strings plus the verifier's
  attack rule. **Promoted: nothing.**
- **T1 (technique)**: `t1b` (with EG-IPT) is right on 97.4% of held-out
  EG-IPT onsets; at p >= 0.9 it called 0 of 3,588 real legato onsets "picked" (0 of 1,482 synthetic phone/noisy). `t1`
  (no real legato) is not usable. It is not wired anywhere.
- **EG-IPT**: ingested (`egipt-v1`, CC BY 4.0, manifest in
  `tools/ml/manifests/egipt-v1.json`), T1 only.
- Checkpoints: `~/projects/.models/yames-ml/{n1a,n1a-p1,n1b,n1b-p1,n1b-clean,t1,t1b}`.
  `.detect-bench/` holds every measured run's bench output (not in git).

## Waiting on others (not this track's to decide)

1. **Verifier owners (M4/M6)**: may the attack rule ask "did it START here"
   (own onset fired, or not already sounding) of a pitch that was already
   ringing? The chord-tone version is `plans/ml/experiments/verifier-ringing-chord.patch`
   (not applied; Basic Pitch 0 metrics moved, N1b 16 to 13 worse). The
   single-note path needs the same idea. With it in: re-run
   `tools/ml/scripts/final_eval.sh n1b-clean`, and if only the not-played
   family moved, re-baseline `plans/detection/baselines/fast.json` with the
   candidate (owner's call).
2. **Owner corpus (card #85)**: the only second player on real legato, and
   the real phone/laptop test N1 lacks. `ingest_corpus.py` is not written.

## Next leg, in order (after hours only)

1. Write `tools/ml/factory/ingest_corpus.py` (PLAN.md A.4) so card #85 drops
   in; until then, ingest AG-PT-set (CC BY 4.0) as a second real player for T1.
2. Re-measure `t1b` on that second player: legato called "picked" at p >= 0.9
   must stay near 0 before T1 is offered to M4/M6.
3. Export `t1b` to NNEF and measure its cost through tract
   (`detect-bench cost`-style, one A725-class core); 1.5 MB ONNX today.
4. If the verifier rule lands: steps under "Waiting on others", item 1.
5. Later: C1 (chord/key), M10 coach LoRA (needs a GPU slot with dgx-delgado).

## Reproduce

`tools/ml/reproduce.sh [env|data|baseline|n1|t1|fiveguitar|all]`; it skips
whatever is already there. Training runs through `guarded_train.sh` (after
hours, 20 GB free, pause under 8 GB).
