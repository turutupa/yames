# ML track: handoff after leg 3 (2026-11-20, 02:30 PT)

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

## Leg 3 (card #116): the verifier's onset rule is in

`revamp` (80abba1c, M7) merged into `mvp-ml`. The verifier now asks whether a
note STARTED (ringing / strum-unclear / choked rules, `PROGRESS.md`, section
"Verifier onset rule"). Basic Pitch: `detect:check` 0 worse, baseline re-made
(only `omitted` cells moved, all toward less false credit). n1b-clean: every
false-credit cell to 0 (left-out chord tone 26 to 0%, dead chord tone 21 to
0%, phone AGC left-out 7 to 1%, noisy laptop 5 to 0%), gains kept (chord
tones 99%, slid-to 100%, GuitarSet chord tones 88.3% against 82.7%), but still
14 worse: 9 "left-out note caught" (it hears the ringing string and says
"couldn't tell"; unfixable under the rule), 4 slide timing scatter (n=4), 1
harmony precision. Not promoted.

## Waiting on others (not this track's to decide)

1. **Owner / orchestrator**: whether the gate should hold "left-out note
   caught" to Basic Pitch's level for a model that hears ringing strings (the
   9 worse cells above), and what to do with the slide scatter (n=4). Only
   then can n1b-clean pass `detect:check`.
2. **Owner corpus (card #85)**: the only second player on real legato, and
   the real phone/laptop test N1 lacks. `ingest_corpus.py` is not written.

## Next leg, in order (after hours only)

1. Write `tools/ml/factory/ingest_corpus.py` (PLAN.md A.4) so card #85 drops
   in; until then, ingest AG-PT-set (CC BY 4.0) as a second real player for T1.
2. Re-measure `t1b` on that second player: legato called "picked" at p >= 0.9
   must stay near 0 before T1 is offered to M4/M6.
3. Export `t1b` to NNEF and measure its cost through tract
   (`detect-bench cost`-style, one A725-class core); 1.5 MB ONNX today.
4. If the owner re-bases the caught cells: re-run
   `tools/ml/scripts/final_eval.sh n1b-clean` and write the promotion case.
5. Later: C1 (chord/key), M10 coach LoRA (needs a GPU slot with dgx-delgado).

## Reproduce

`tools/ml/reproduce.sh [env|data|baseline|n1|t1|fiveguitar|all]`; it skips
whatever is already there. Training runs through `guarded_train.sh` (after
hours, 20 GB free, pause under 8 GB).
